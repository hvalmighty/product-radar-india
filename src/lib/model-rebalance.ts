// Compares a prospect's held-away portfolio with a house model portfolio and
// derives the trades that bring it back to the model's target mix.
import type { Holding } from "./ecas-parser";

export const ASSET_CLASSES = ["Equity", "Debt", "Gold & Alternates", "Cash"] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];
export const MODEL_PROFILES = ["Conservative", "Moderate", "Aggressive"] as const;
export type ModelProfile = (typeof MODEL_PROFILES)[number];

export type Mix = Record<AssetClass, number>;

/** One security in a model portfolio with its target weight in percent. */
export interface ModelLine { id: string; name: string; isin?: string; assetClass: AssetClass; weight: number }

/** Default models as slots: the screen fills each slot with a real security from the region's catalogue. */
export interface ModelSlot { assetClass: AssetClass; label: string; weight: number }
const slot = (assetClass: AssetClass, label: string, weight: number): ModelSlot => ({ assetClass, label, weight });

export const MODEL_DEFAULTS: Record<ModelProfile, { description: string; slots: ModelSlot[] }> = {
  Conservative: {
    description: "Capital protection first; equity kept to a quarter of the portfolio.",
    slots: [
      slot("Equity", "Large-cap index fund", 17.5), slot("Equity", "Flexi-cap fund", 7.5),
      slot("Debt", "Corporate bond fund", 33), slot("Debt", "Gilt fund", 22),
      slot("Gold & Alternates", "Gold ETF", 10), slot("Cash", "Liquid fund", 10),
    ],
  },
  Moderate: {
    description: "Balanced growth and stability; half the portfolio in equity.",
    slots: [
      slot("Equity", "Large-cap index fund", 25), slot("Equity", "Flexi-cap fund", 15), slot("Equity", "Mid-cap fund", 10),
      slot("Debt", "Corporate bond fund", 21), slot("Debt", "Gilt fund", 14),
      slot("Gold & Alternates", "Gold ETF", 10), slot("Cash", "Liquid fund", 5),
    ],
  },
  Aggressive: {
    description: "Long-term growth; three quarters in equity with a small-cap tilt.",
    slots: [
      slot("Equity", "Large-cap index fund", 30), slot("Equity", "Flexi-cap fund", 19), slot("Equity", "Mid-cap fund", 15), slot("Equity", "Small-cap fund", 11),
      slot("Debt", "Corporate bond fund", 9), slot("Debt", "Gilt fund", 6),
      slot("Gold & Alternates", "Gold ETF", 5), slot("Cash", "Liquid fund", 5),
    ],
  },
};

export const slotsToLines = (slots: ModelSlot[]): ModelLine[] =>
  slots.map((s, i) => ({ id: `default-${i}`, name: s.label, assetClass: s.assetClass, weight: s.weight }));

/** Asset-class targets in percent, derived from the model's securities (scaled so they add up to 100). */
export function modelTargets(lines: ModelLine[]): Mix {
  const sum = lines.reduce((s, l) => s + Math.max(0, l.weight), 0);
  const out: Mix = { Equity: 0, Debt: 0, "Gold & Alternates": 0, Cash: 0 };
  if (sum > 0) for (const l of lines) out[l.assetClass] += (Math.max(0, l.weight) / sum) * 100;
  return out;
}

/** A class is "in line" while it sits within this many percentage points of target. */
export const TOLERANCE_PP = 2.5;
/** In exact-model mode a security is traded once it is this far from its model weight. */
export const SECURITY_TOLERANCE_PP = 0.5;
/** A single holding above this share of the portfolio is flagged as concentrated. */
export const SINGLE_HOLDING_CAP_PCT = 10;

const mix = (equity: number, debt: number, alt = 0, cash = 0): Mix =>
  ({ Equity: equity, Debt: debt, "Gold & Alternates": alt, Cash: cash });

/** Share of a holding's value that belongs to each asset class (adds up to 1). */
export function assetMix(h: Pick<Holding, "name" | "type" | "productCategory">): Mix {
  const t = `${h.productCategory ?? ""} ${h.name}`.toUpperCase();
  if (/CONSERVATIVE HYBRID/.test(t)) return mix(0.25, 0.75);
  if (/BALANCED ADVANTAGE|DYNAMIC ASSET|MULTI[- ]ASSET/.test(t)) return mix(0.5, 0.5);
  if (/HYBRID|BALANCED|EQUITY SAVINGS/.test(t)) return mix(0.65, 0.35);
  if (/LIQUID|OVERNIGHT|MONEY MARKET|\bCASH\b|SAVINGS ACCOUNT|T-?BILL|TREASURY BILL/.test(t)) return mix(0, 0, 0, 1);
  if (/\bGOLD\b|\bSILVER\b|\bREIT\b|\bINVIT\b|REAL ESTATE|PRIVATE EQUITY|\bAIF\b|COMMODIT|ALTERNAT/.test(t)) return mix(0, 0, 1);
  if (h.type === "Bond" || /\bDEBT\b|BOND|GILT|G-SEC|\bNCD\b|DEBENTURE|CREDIT RISK|DURATION|BANKING (AND|&) PSU|FIXED (INCOME|DEPOSIT|MATURITY)|\bSDL\b|FLOATER|ULTRA SHORT|SHORT TERM/.test(t)) return mix(0, 1);
  return mix(1, 0);
}

function dominantClass(m: Mix): AssetClass {
  return ASSET_CLASSES.reduce((best, c) => (m[c] > m[best] ? c : best), ASSET_CLASSES[0]);
}

const nameKey = (n: string) => n.toUpperCase().replace(/\b(DIRECT|REGULAR|GROWTH|PLAN|OPTION|IDCW|DIVIDEND|LTD|LIMITED|THE)\b/g, "").replace(/[^A-Z0-9]/g, "");

/** Does a prospect holding correspond to a model security? ISIN first, then name. */
export function matchesLine(h: Pick<Holding, "isin" | "name">, l: Pick<ModelLine, "isin" | "name">): boolean {
  if (l.isin && h.isin && l.isin.toUpperCase() === h.isin.toUpperCase()) return true;
  const a = nameKey(h.name), b = nameKey(l.name);
  if (!a || !b) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short === long || (short.length >= 7 && long.includes(short));
}

export interface AllocationRow {
  assetClass: AssetClass;
  currentValue: number;
  currentPct: number;
  targetPct: number;
  /** Current minus target, in percentage points. Positive = overweight. */
  deviationPp: number;
  status: "Overweight" | "Underweight" | "In line";
}
export type TradeAction = "Buy" | "Sell" | "Exit" | "Hold";
export interface SecurityRow {
  key: string;
  name: string;
  isin?: string;
  assetClass: AssetClass;
  inModel: boolean;
  currentValue: number;
  currentPct: number;
  targetPct: number;
  deviationPp: number;
  action: TradeAction;
  /** Amount to buy or sell; 0 for Hold. */
  amount: number;
  /** Units to sell, when the holding's price is known. */
  units: number;
}
export type RebalanceMode = "securities" | "asset-class";

export interface ModelComparison {
  mode: RebalanceMode;
  total: number;
  rows: AllocationRow[];
  /** Every model security plus every prospect holding, with its action. */
  securities: SecurityRow[];
  needsRebalance: boolean;
  /** Share of the portfolio sitting in the wrong asset class, in percent. */
  driftPct: number;
  /** Value sold as a share of the portfolio, in percent. */
  turnoverPct: number;
  sellTotal: number;
  buyTotal: number;
  concentrated: { name: string; pct: number }[];
}

/**
 * "securities": move to the exact model — match each model security's weight and exit everything else.
 * "asset-class": keep existing holdings, trim overweight classes pro rata and buy model securities for the shortfall.
 */
export function compareToModel(
  holdings: Holding[], lines: ModelLine[], mode: RebalanceMode = "securities",
  /** Asset-class split of a holding when the caller already knows it; otherwise it is read from the name and category. */
  mixOf?: (h: Holding, index: number) => Mix,
): ModelComparison {
  const total = holdings.reduce((s, h) => s + h.value, 0);
  const pct = (v: number) => (total > 0 ? (v / total) * 100 : 0);
  const targets = modelTargets(lines);
  const weightSum = lines.reduce((s, l) => s + Math.max(0, l.weight), 0);
  const linePct = (l: ModelLine) => (weightSum > 0 ? (Math.max(0, l.weight) / weightSum) * 100 : 0);

  const mixes = holdings.map((h, i) => mixOf?.(h, i) ?? assetMix(h));
  const current = mix(0, 0);
  holdings.forEach((h, i) => { for (const c of ASSET_CLASSES) current[c] += h.value * (mixes[i]?.[c] ?? 0); });
  const rows: AllocationRow[] = ASSET_CLASSES.map(c => {
    const deviationPp = pct(current[c]) - targets[c];
    return {
      assetClass: c, currentValue: current[c], currentPct: pct(current[c]), targetPct: targets[c], deviationPp,
      status: Math.abs(deviationPp) <= TOLERANCE_PP ? "In line" : deviationPp > 0 ? "Overweight" : "Underweight",
    };
  });
  const classBreach = rows.some(r => r.status !== "In line");

  // Which model security (if any) each holding belongs to.
  const lineOf = holdings.map(h => lines.findIndex(l => matchesLine(h, l)));
  const heldByLine = lines.map((_, li) => holdings.filter((__, hi) => lineOf[hi] === li));
  const securities: SecurityRow[] = [];

  if (mode === "securities") {
    lines.forEach((l, li) => {
      const held = heldByLine[li] ?? [];
      const currentValue = held.reduce((s, h) => s + h.value, 0);
      const targetPct = linePct(l);
      const deviationPp = pct(currentValue) - targetPct;
      const trade = total > 0 && Math.abs(deviationPp) > SECURITY_TOLERANCE_PP;
      const amount = trade ? Math.abs(deviationPp / 100) * total : 0;
      const price = held[0]?.price ?? 0;
      securities.push({
        key: `m-${l.id}`, name: held[0]?.name ?? l.name, ...(l.isin ?? held[0]?.isin ? { isin: l.isin ?? held[0]?.isin } : {}), assetClass: l.assetClass, inModel: true,
        currentValue, currentPct: pct(currentValue), targetPct, deviationPp,
        action: !trade ? "Hold" : deviationPp > 0 ? "Sell" : "Buy", amount,
        units: trade && deviationPp > 0 && price > 0 ? amount / price : 0,
      });
    });
    holdings.forEach((h, hi) => {
      if ((lineOf[hi] ?? -1) >= 0 || h.value <= 0) return;
      const m = mixes[hi];
      securities.push({
        key: `h-${hi}`, name: h.name, isin: h.isin, assetClass: m ? dominantClass(m) : "Equity", inModel: false,
        currentValue: h.value, currentPct: pct(h.value), targetPct: 0, deviationPp: pct(h.value),
        action: "Exit", amount: h.value, units: h.quantity,
      });
    });
  } else {
    const sellFraction = mix(0, 0);
    const members = (c: AssetClass) => holdings.filter((_, i) => { const m = mixes[i]; return m ? dominantClass(m) === c : false; });
    for (const r of rows) {
      if (!classBreach || r.deviationPp <= 0) continue;
      const pool = members(r.assetClass).reduce((s, h) => s + h.value, 0);
      sellFraction[r.assetClass] = pool > 0 ? Math.min(1, ((r.deviationPp / 100) * total) / pool) : 0;
    }
    const usedHolding = new Set<number>();
    lines.forEach((l, li) => {
      const row = rows.find(r => r.assetClass === l.assetClass);
      const classTarget = targets[l.assetClass];
      const shortfall = classBreach && row && row.deviationPp < 0 ? (-row.deviationPp / 100) * total : 0;
      const buy = classTarget > 0 ? shortfall * (linePct(l) / classTarget) : 0;
      const held = heldByLine[li] ?? [];
      held.forEach(h => usedHolding.add(holdings.indexOf(h)));
      const currentValue = held.reduce((s, h) => s + h.value, 0);
      const sell = held.reduce((s, h) => { const m = mixes[holdings.indexOf(h)] ?? assetMix(h); return s + h.value * sellFraction[dominantClass(m)]; }, 0);
      const net = buy - sell;
      const price = held[0]?.price ?? 0;
      securities.push({
        key: `m-${l.id}`, name: held[0]?.name ?? l.name, ...(l.isin ?? held[0]?.isin ? { isin: l.isin ?? held[0]?.isin } : {}), assetClass: l.assetClass, inModel: true,
        currentValue, currentPct: pct(currentValue), targetPct: linePct(l), deviationPp: pct(currentValue) - linePct(l),
        action: Math.abs(net) < 1 ? "Hold" : net > 0 ? "Buy" : "Sell", amount: Math.abs(net) < 1 ? 0 : Math.abs(net),
        units: net < -1 && price > 0 ? -net / price : 0,
      });
    });
    holdings.forEach((h, hi) => {
      if (usedHolding.has(hi) || h.value <= 0) return;
      const m = mixes[hi];
      const c = m ? dominantClass(m) : "Equity";
      const amount = h.value * sellFraction[c];
      securities.push({
        key: `h-${hi}`, name: h.name, isin: h.isin, assetClass: c, inModel: false,
        currentValue: h.value, currentPct: pct(h.value), targetPct: 0, deviationPp: pct(h.value),
        action: amount < 1 ? "Hold" : "Sell", amount: amount < 1 ? 0 : amount, units: amount >= 1 && h.price > 0 ? amount / h.price : 0,
      });
    });
  }

  const sum = (pred: (r: SecurityRow) => boolean) => securities.filter(pred).reduce((s, r) => s + r.amount, 0);
  const sellTotal = sum(r => r.action === "Sell" || r.action === "Exit");
  return {
    mode, total, rows, securities, sellTotal, buyTotal: sum(r => r.action === "Buy"),
    needsRebalance: securities.some(r => r.action !== "Hold"),
    driftPct: rows.reduce((s, r) => s + Math.abs(r.deviationPp), 0) / 2,
    turnoverPct: pct(sellTotal),
    concentrated: holdings.map(h => ({ name: h.name, pct: pct(h.value) })).filter(h => h.pct > SINGLE_HOLDING_CAP_PCT).sort((a, b) => b.pct - a.pct),
  };
}
