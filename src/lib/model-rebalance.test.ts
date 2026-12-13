import { test } from "node:test";
import assert from "node:assert/strict";
import { assetMix, compareToModel, matchesLine, modelTargets, slotsToLines, MODEL_DEFAULTS, MODEL_PROFILES, type ModelLine } from "./model-rebalance";
import type { Holding } from "./ecas-parser";

const h = (name: string, value: number, type: Holding["type"] = "Equity", productCategory?: string): Holding =>
  ({ isin: name, name, type, quantity: value / 100, price: 100, value, source: "NSDL", ...(productCategory ? { productCategory } : {}) });
const line = (name: string, assetClass: ModelLine["assetClass"], weight: number): ModelLine => ({ id: name, name, assetClass, weight });
const moderate = slotsToLines(MODEL_DEFAULTS.Moderate.slots);
const row = (r: ReturnType<typeof compareToModel>, name: string) => r.securities.find(s => s.name === name)!;

test("default models hold 25 / 50 / 75 percent equity and add up to 100%", () => {
  const eq = MODEL_PROFILES.map(p => modelTargets(slotsToLines(MODEL_DEFAULTS[p].slots)));
  assert.deepEqual(eq.map(t => t.Equity), [25, 50, 75]);
  for (const t of eq) assert.equal(t.Equity + t.Debt + t["Gold & Alternates"] + t.Cash, 100);
});

test("holdings are bucketed into asset classes", () => {
  assert.equal(assetMix(h("Reliance Industries Ltd", 1)).Equity, 1);
  assert.equal(assetMix(h("HDFC Corporate Bond Fund", 1, "Mutual Fund")).Debt, 1);
  assert.equal(assetMix(h("SBI Liquid Fund", 1, "Mutual Fund")).Cash, 1);
  assert.equal(assetMix(h("Nippon Gold ETF", 1, "ETF"))["Gold & Alternates"], 1);
  assert.equal(assetMix(h("Fund X", 1, "Other", "Private Equity"))["Gold & Alternates"], 1);
  assert.deepEqual(assetMix(h("ICICI Balanced Advantage Fund", 1, "Mutual Fund")), { Equity: 0.5, Debt: 0.5, "Gold & Alternates": 0, Cash: 0 });
});

test("a holding matches a model security by ISIN or by name ignoring plan wording", () => {
  assert.ok(matchesLine({ isin: "INF1", name: "x" }, { isin: "inf1", name: "y" }));
  assert.ok(matchesLine({ isin: "A", name: "HDFC Flexi Cap Fund - Direct Plan - Growth" }, { name: "HDFC Flexi Cap Fund" }));
  assert.ok(!matchesLine({ isin: "A", name: "HDFC Mid Cap Fund" }, { name: "HDFC Flexi Cap Fund" }));
});

test("exact-model rebalance trims, tops up and exits at security level", () => {
  const model = [line("Stock A", "Equity", 40), line("HDFC Corporate Bond Fund", "Debt", 60)];
  const r = compareToModel([h("Stock A", 600), h("Stock B", 400)], model, "securities");
  assert.deepEqual([row(r, "Stock A").action, row(r, "Stock A").amount, row(r, "Stock A").units], ["Sell", 200, 2]);
  assert.deepEqual([row(r, "Stock B").action, row(r, "Stock B").amount, row(r, "Stock B").inModel], ["Exit", 400, false]);
  assert.deepEqual([row(r, "HDFC Corporate Bond Fund").action, row(r, "HDFC Corporate Bond Fund").amount], ["Buy", 600]);
  assert.equal(r.sellTotal, r.buyTotal);
  assert.equal(r.turnoverPct, 60);
  const eq = r.rows.find(x => x.assetClass === "Equity")!;
  assert.deepEqual([eq.deviationPp, eq.status], [60, "Overweight"]);
});

test("a portfolio that already equals the model needs no trades", () => {
  const model = [line("Stock A", "Equity", 50), line("HDFC Corporate Bond Fund", "Debt", 50)];
  const r = compareToModel([h("Stock A", 502), h("HDFC Corporate Bond Fund", 498, "Mutual Fund")], model, "securities");
  assert.equal(r.needsRebalance, false);
  assert.ok(r.securities.every(s => s.action === "Hold"));
});

test("asset-class rebalance keeps holdings and trims each overweight holding by the same share", () => {
  const r = compareToModel([h("Stock A", 600), h("Stock B", 400)], moderate, "asset-class");
  assert.deepEqual([row(r, "Stock A").action, row(r, "Stock A").amount], ["Sell", 300]);
  assert.deepEqual([row(r, "Stock B").action, row(r, "Stock B").amount], ["Sell", 200]);
  assert.equal(row(r, "Corporate bond fund").amount, 210);
  assert.equal(row(r, "Large-cap index fund").action, "Hold");
  assert.equal(Math.round(r.buyTotal), 500);
});

test("the same portfolio needs opposite actions under conservative and aggressive models", () => {
  const pf = [h("Stock A", 500), h("HDFC Corporate Bond Fund", 500, "Mutual Fund")];
  const cons = compareToModel(pf, slotsToLines(MODEL_DEFAULTS.Conservative.slots), "asset-class");
  const aggr = compareToModel(pf, slotsToLines(MODEL_DEFAULTS.Aggressive.slots), "asset-class");
  assert.equal(row(cons, "Stock A").action, "Sell");
  assert.equal(row(aggr, "Stock A").action, "Hold");
  assert.equal(row(aggr, "HDFC Corporate Bond Fund").action, "Sell");
  assert.equal(row(aggr, "Large-cap index fund").action, "Buy");
});
