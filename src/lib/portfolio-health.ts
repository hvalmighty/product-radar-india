import type { ClientPortfolio, FlatHolding } from "./analytics-data";

export function scopePortfolioData(clientId: string, portfolios: ClientPortfolio[], direct: FlatHolding[], underlying: FlatHolding[]) {
  const selected = portfolios.find(p => p.id === clientId) ?? portfolios[0];
  return {
    selected,
    clientPortfolios: selected ? [selected] : [],
    flatHoldings: direct.filter(h => h.clientId === selected?.id),
    lookthroughHoldings: underlying.filter(h => h.clientId === selected?.id),
  };
}

export function portfolioHealth(p: ClientPortfolio, lookthrough: FlatHolding[]) {
  const share = (value: number) => p.aum > 0 ? value / p.aum * 100 : 0;
  const allocation = (["Equity", "Fixed Income", "Alternates", "Cash"] as const).map(assetClass => {
    const targets = { Equity: p.ipsEquity, "Fixed Income": p.ipsFI, Alternates: p.ipsAlt, Cash: p.ipsCash };
    const actual = share(p.holdings.filter(h => h.assetClass === assetClass).reduce((sum, h) => sum + h.value, 0));
    return { assetClass, actual, target: targets[assetClass], drift: actual - targets[assetClass] };
  });
  const sectors = new Map<string, number>();
  const issuers = new Map<string, number>();
  for (const h of lookthrough.filter(h => h.clientId === p.id)) {
    sectors.set(h.sector, (sectors.get(h.sector) ?? 0) + h.value);
    if (h.issuer !== "Others") issuers.set(h.issuer, (issuers.get(h.issuer) ?? 0) + h.value);
  }
  const rank = (m: Map<string, number>) => [...m].map(([name, value]) => ({ name, value, share: share(value) })).sort((a, b) => b.value - a.value);
  return {
    alpha: p.ytdReturn - p.benchmarkReturn,
    allocation,
    fee: p.aum > 0 ? p.holdings.reduce((s, h) => s + h.value * h.fee, 0) / p.aum : 0,
    illiquid: share(p.holdings.filter(h => h.liquidity === "Locked" || h.liquidity === "T+30").reduce((s, h) => s + h.value, 0)),
    sectors: rank(sectors), issuers: rank(issuers),
    holdings: [...p.holdings].sort((a, b) => b.value - a.value).map(h => ({ ...h, share: share(h.value) })),
  };
}