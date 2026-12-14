import { test } from "node:test";
import assert from "node:assert/strict";
import { compareClientToModel, mergeBySecurity, riskAdjustedActions, suggestProfile, type RiskMetrics } from "./portfolio-actions";
import type { ClientPortfolio, Holding } from "./analytics-data";
import type { ModelLine } from "./model-rebalance";

const hold = (security: string, assetClass: Holding["assetClass"], value: number, fee = 0.2): Holding =>
  ({ security, issuer: security, product: assetClass === "Cash" ? "Cash" : "MF", assetClass, sector: "Diversified", liquidity: "T+1", value, fee });
const client = (holdings: Holding[], ips = { e: 50, f: 35, a: 10, c: 5 }): ClientPortfolio => ({
  id: "x", client: "X", segment: "HNI", rm: "RM", benchmark: "Index", ytdReturn: 10, benchmarkReturn: 10,
  aum: holdings.reduce((s, h) => s + h.value, 0), ipsEquity: ips.e, ipsFI: ips.f, ipsAlt: ips.a, ipsCash: ips.c, holdings,
});
const model: ModelLine[] = [
  { id: "1", name: "Index Fund", assetClass: "Equity", weight: 50 },
  { id: "2", name: "Bond Fund", assetClass: "Debt", weight: 40 },
  { id: "3", name: "Liquid Fund", assetClass: "Cash", weight: 10 },
];
const calm: RiskMetrics = { sharpe: 1.2, benchSharpe: 1, sortino: 1.5, info: 0.4, beta: 0.95, portVol: 10, benchVol: 10, trackingErr: 3 };
const money = (v: number) => `$${v.toFixed(1)}`;

test("client holdings are compared with the model using their own asset class and real money amounts", () => {
  // "Gold Savings" is tagged Fixed Income in the client book, so it must count as debt, not gold.
  const p = client([hold("Index Fund", "Equity", 80), hold("Gold Savings", "Fixed Income", 20)]);
  const c = compareClientToModel(p, model, "asset-class", 1_000_000);
  const row = (n: string) => c.rows.find(r => r.assetClass === n);
  assert.equal(c.total, 100_000_000);
  assert.equal(row("Equity")?.currentPct, 80);
  assert.equal(row("Equity")?.status, "Overweight");
  assert.equal(row("Debt")?.currentPct, 20);
  assert.equal(row("Gold & Alternates")?.currentPct, 0);
  // 30 pp of equity sold; 20 pp bought in debt and 10 pp in cash.
  assert.equal(Math.round(c.sellTotal), 30_000_000);
  assert.equal(Math.round(c.buyTotal), 30_000_000);
  assert.equal(c.securities.find(s => s.name === "Bond Fund")?.action, "Buy");
});

test("exact-model mode exits securities that are not in the model", () => {
  const p = client([hold("Index Fund", "Equity", 50), hold("Other Stock", "Equity", 50)]);
  const c = compareClientToModel(p, model, "securities", 1);
  assert.equal(c.securities.find(s => s.name === "Other Stock")?.action, "Exit");
  assert.equal(c.securities.find(s => s.name === "Index Fund")?.action, "Hold");
});

test("the same security held by several clients is one position", () => {
  const merged = mergeBySecurity([hold("A", "Equity", 10, 1), hold("A", "Equity", 30, 2), hold("B", "Equity", 5)]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.value, 40);
  assert.equal(merged[0]?.fee, 1.75);
});

test("the suggested model follows the client's policy equity share", () => {
  assert.equal(suggestProfile(20), "Conservative");
  assert.equal(suggestProfile(55), "Moderate");
  assert.equal(suggestProfile(80), "Aggressive");
});

test("a diversified, on-policy portfolio with healthy ratios needs no corrective action", () => {
  const p = client([
    ...[1, 2, 3, 4, 5].map(i => hold(`Eq ${i}`, "Equity", 10)), ...[1, 2, 3, 4].map(i => hold(`Debt ${i}`, "Fixed Income", 8.75)),
    hold("Gold", "Alternates", 10), hold("Cash", "Cash", 5),
  ]);
  assert.deepEqual(riskAdjustedActions(p, [], calm, money), []);
});

test("a position above the 10% limit is trimmed back to 10%", () => {
  const p = client([hold("Big Stock", "Equity", 30), ...[1, 2].map(i => hold(`Eq ${i}`, "Equity", 10)), ...[1, 2, 3, 4].map(i => hold(`Debt ${i}`, "Fixed Income", 8.75)), hold("Gold", "Alternates", 10), hold("Cash", "Cash", 5)]);
  const a = riskAdjustedActions(p, [], calm, money).find(x => x.id === "concentration-0");
  assert.equal(a?.title, "Trim Big Stock");
  assert.equal(a?.priority, "High");
  assert.match(a?.action ?? "", /Sell \$20\.0 /);
});

test("a Sharpe ratio below the benchmark with excess volatility leads with a de-risking action", () => {
  const p = client([...[1, 2, 3, 4, 5].map(i => hold(`Eq ${i}`, "Equity", 10)), ...[1, 2, 3, 4].map(i => hold(`Debt ${i}`, "Fixed Income", 8.75)), hold("Gold", "Alternates", 10), hold("Cash", "Cash", 5)]);
  const acts = riskAdjustedActions(p, [], { ...calm, sharpe: 0.4, benchSharpe: 0.9, portVol: 20, benchVol: 10, beta: 1.3, info: -0.2 }, money);
  assert.deepEqual(acts.map(a => a.id), ["volatility", "beta", "active-risk"]);
  // Equity 50% scaled by 10/20 volatility => shift 25% of a 100 portfolio.
  assert.match(acts[0]?.action ?? "", /25% of the portfolio \(\$25\.0\)/);
});

test("high fees and idle cash are flagged with the amounts involved", () => {
  const p = client([...[1, 2, 3, 4].map(i => hold(`Eq ${i}`, "Equity", 10, 2.5)), hold("Eq 5", "Equity", 3), ...[1, 2, 3, 4].map(i => hold(`Debt ${i}`, "Fixed Income", 8.75)), hold("Gold", "Alternates", 10), hold("Cash", "Cash", 12)]);
  const acts = riskAdjustedActions(p, [], calm, money);
  // 40 at 2.5% moved to 1% saves 0.60% of the portfolio a year.
  assert.match(acts.find(a => a.id === "fees")?.action ?? "", /about 0\.60% a year/);
  assert.match(acts.find(a => a.id === "cash-drag")?.action ?? "", /Invest \$7\.0 /);
});
