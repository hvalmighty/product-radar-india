import type { Holding, PortfolioParseResult } from "@/lib/ecas-parser";

type FamilyPortfolio = { id: string; name: string; data: PortfolioParseResult };

export type FamilyMember = {
  key: string;
  name: string;
  portfolioIds: string[];
  holdings: Holding[];
  value: number;
  /** Share of the consolidated family value, 0-100. */
  share: number;
  /** Value held in each asset class. */
  byClass: Record<string, number>;
};

export type FamilySplit = {
  members: FamilyMember[];
  total: number;
  /** Asset classes present anywhere in the family, largest first. */
  classes: string[];
  classTotals: Record<string, number>;
};

/**
 * Splits the selected portfolios into family members. Portfolios belonging to
 * the same investor are merged into one member, so the split is per person.
 */
export function splitFamilyMembers(
  portfolios: FamilyPortfolio[],
  classify: (h: Holding) => string,
): FamilySplit {
  const byKey = new Map<string, FamilyMember>();
  const classTotals: Record<string, number> = {};
  let total = 0;
  for (const p of portfolios) {
    const name = (p.data.investor || p.name).trim();
    const key = name.toLowerCase().replace(/\s+/g, " ");
    let member = byKey.get(key);
    if (!member) {
      member = { key, name, portfolioIds: [], holdings: [], value: 0, share: 0, byClass: {} };
      byKey.set(key, member);
    }
    member.portfolioIds.push(p.id);
    for (const h of p.data.holdings) {
      const cls = classify(h);
      member.holdings.push(h);
      member.value += h.value;
      member.byClass[cls] = (member.byClass[cls] ?? 0) + h.value;
      classTotals[cls] = (classTotals[cls] ?? 0) + h.value;
      total += h.value;
    }
  }
  const members = [...byKey.values()]
    .map(m => ({ ...m, share: total > 0 ? (m.value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
  const classes = Object.keys(classTotals).sort((a, b) => (classTotals[b] ?? 0) - (classTotals[a] ?? 0));
  return { members, total, classes, classTotals };
}
