import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_CLIENTS_ID, portfolioHealth, scopePortfolioData } from "./portfolio-health";
import type { ClientPortfolio, FlatHolding } from "./analytics-data";

const p: ClientPortfolio = { id: "a", client: "Client A", segment: "HNI", rm: "RM", benchmark: "Index", ytdReturn: 8, benchmarkReturn: 10, aum: 100, ipsEquity: 60, ipsFI: 30, ipsAlt: 0, ipsCash: 10, holdings: [
  { security: "Fund", issuer: "Fund", product: "MF", assetClass: "Equity", sector: "Financials", liquidity: "T+3", value: 70, fee: 1 },
  { security: "Bond", issuer: "Bond", product: "Bond", assetClass: "Fixed Income", sector: "Credit", liquidity: "Locked", value: 20, fee: 0.5 },
  { security: "Cash", issuer: "Cash", product: "Cash", assetClass: "Cash", sector: "Cash", liquidity: "T+1", value: 10, fee: 0 },
] };
const row: FlatHolding = { clientId: "a", client: "Client A", segment: "HNI", rm: "RM", product: "MF", assetClass: "Equity", issuer: "Bank", amc: "AMC", sector: "Financials", liquidity: "T+3", value: 70, fee: 1, isUnderlying: true };
test("client selection scopes portfolios, direct holdings and look-through holdings together", () => {
  const b = { ...p, id: "b", client: "Client B" };
  const data = [row, { ...row, clientId: "b" }];
  const scoped = scopePortfolioData("b", [p, b], data, data);
  assert.deepEqual(scoped.clientPortfolios.map(x => x.id), ["b"]);
  assert.deepEqual(scoped.flatHoldings.map(x => x.clientId), ["b"]);
  assert.deepEqual(scoped.lookthroughHoldings.map(x => x.clientId), ["b"]);
});
test("all clients includes every portfolio and holding with AUM-weighted summary values", () => {
  const b: ClientPortfolio = {
    ...p,
    id: "b",
    client: "Client B",
    aum: 300,
    ytdReturn: 14,
    benchmarkReturn: 11,
    ipsEquity: 30,
    ipsFI: 60,
    holdings: p.holdings.map(h => ({ ...h, value: h.value * 3 })),
  };
  const data = [row, { ...row, clientId: "b", value: 210 }];
  const scoped = scopePortfolioData(ALL_CLIENTS_ID, [p, b], data, data);
  assert.deepEqual(scoped.clientPortfolios.map(x => x.id), ["a", "b"]);
  assert.deepEqual(scoped.flatHoldings, data);
  assert.deepEqual(scoped.lookthroughHoldings, data);
  assert.equal(scoped.selected?.aum, 400);
  assert.equal(scoped.selected?.holdings.length, 6);
  assert.equal(scoped.selected?.ytdReturn, 12.5);
  assert.equal(scoped.selected?.benchmarkReturn, 10.75);
  assert.equal(scoped.selected?.ipsEquity, 37.5);
  assert.equal(scoped.selected?.ipsFI, 52.5);
});

test("combined portfolio health uses look-through holdings from every client", () => {
  const b: ClientPortfolio = { ...p, id: "b", client: "Client B", aum: 300, holdings: p.holdings.map(h => ({ ...h, value: h.value * 3 })) };
  const scoped = scopePortfolioData(ALL_CLIENTS_ID, [p, b], [], [row, { ...row, clientId: "b", value: 210 }]);
  const health = portfolioHealth(scoped.selected!, scoped.lookthroughHoldings);
  assert.equal(health.sectors[0]?.value, 280);
  assert.equal(health.sectors[0]?.share, 70);
});

test("health explains benchmark gap, allocation, fees and illiquidity from the selected holdings", () => {
  const health = portfolioHealth(p, [row, { ...row, clientId: "b", value: 500 }]);
  assert.equal(health.alpha, -2);
  assert.equal(health.allocation.find(x => x.assetClass === "Equity")?.drift, 10);
  assert.equal(health.fee, 0.8);
  assert.equal(health.illiquid, 20);
  assert.equal(health.sectors[0]?.share, 70);
});