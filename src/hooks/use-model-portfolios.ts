import { useCallback, useEffect, useState } from "react";
import { useRegion, type Region } from "@/lib/region";
import { mutualFunds } from "@/lib/research-data";
import { MODEL_DEFAULTS, type ModelLine, type ModelProfile, type ModelSlot } from "@/lib/model-rebalance";

export type Models = Record<ModelProfile, ModelLine[]>;

const storageKey = (r: Region) => `mpower.modelPortfolios.v1.${r}`;

const SLOT_MATCH: Record<string, RegExp> = {
  "Large-cap index fund": /index|large/i, "Flexi-cap fund": /flexi|multi/i, "Mid-cap fund": /mid/i, "Small-cap fund": /small/i,
  "Corporate bond fund": /corporate|credit|bond/i, "Gilt fund": /gilt|gov/i, "Gold ETF": /gold/i, "Liquid fund": /liquid|money market/i,
};

/** Default models: each slot is filled with the best-rated matching fund of the region, or left as a generic line. */
export function defaultModels(): Models {
  const funds = [...mutualFunds].sort((a, b) => b.rating - a.rating || b.returns3y - a.returns3y);
  const fill = (slots: ModelSlot[], profile: string): ModelLine[] => {
    const used = new Set<string>();
    return slots.map((s, i) => {
      const re = SLOT_MATCH[s.label];
      const pick = re ? funds.find(f => re.test(f.subCategory) && !used.has(f.name)) : undefined;
      if (pick) used.add(pick.name);
      return { id: `${profile}-${i}`, name: pick?.name ?? s.label, assetClass: s.assetClass, weight: s.weight };
    });
  };
  return {
    Conservative: fill(MODEL_DEFAULTS.Conservative.slots, "c"),
    Moderate: fill(MODEL_DEFAULTS.Moderate.slots, "m"),
    Aggressive: fill(MODEL_DEFAULTS.Aggressive.slots, "a"),
  };
}

/** The house model portfolios of the active region, shared by Held-Away Assets and Portfolio Actions. */
export function useModelPortfolios() {
  const { region } = useRegion();
  const [models, setModels] = useState<Models>(() => defaultModels());

  // Saved models are per region; loaded after mount because they live in the browser.
  useEffect(() => {
    let next = defaultModels();
    try {
      const raw = localStorage.getItem(storageKey(region));
      if (raw) next = { ...next, ...(JSON.parse(raw) as Partial<Models>) };
    } catch { /* keep defaults */ }
    setModels(next);
  }, [region]);

  const update = useCallback((fn: (prev: Models) => Models) => {
    setModels(prev => {
      const next = fn(prev);
      try { localStorage.setItem(storageKey(region), JSON.stringify(next)); } catch { /* noop */ }
      return next;
    });
  }, [region]);

  return { models, update };
}
