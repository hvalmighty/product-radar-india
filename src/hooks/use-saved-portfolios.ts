import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listSavedPortfolios } from "@/lib/saved-portfolios.functions";
import { storageKeyForRegion, type SavedPortfolio } from "@/lib/sample-portfolios";
import type { Region } from "@/lib/region";

export const savedPortfoliosKey = (region: Region) => ["saved-portfolios", region] as const;
export function useSavedPortfolios(region: Region) {
  const [hydrated, setHydrated] = useState(false);
  const [legacy, setLegacy] = useState<{ region: Region; list: SavedPortfolio[] }>({ region, list: [] });
  useEffect(() => {
    let list: SavedPortfolio[] = [];
    try { const raw: unknown = JSON.parse(localStorage.getItem(storageKeyForRegion(region)) || "[]"); if (Array.isArray(raw)) list = raw; } catch { /* Cloud records remain available when browser storage is blocked. */ }
    setLegacy({ region, list }); setHydrated(true);
  }, [region]);
  const list = useServerFn(listSavedPortfolios);
  const query = useQuery({ queryKey: savedPortfoliosKey(region), queryFn: () => list({ data: region }), enabled: hydrated });
  const saved = useMemo(() => [...(query.data ?? []), ...(legacy.region === region ? legacy.list : [])], [query.data, legacy, region]);
  return { saved, setSaved: (list: SavedPortfolio[]) => setLegacy({ region, list }), query };
}
