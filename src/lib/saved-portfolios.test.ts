import { test } from "node:test";
import assert from "node:assert/strict";
import { savePortfolioSchema, deletePortfolioSchema } from "./saved-portfolios";
const data = { source: "NSDL", totalValue: 1000, rawTextLength: 100, investor: "Test investor", holdings: [{ isin: "INE002A01018", name: "Reliance", type: "Equity", quantity: 1, price: 1000, value: 1000, source: "NSDL" }] };
test("saved CAS keeps its investor and complete holdings", () => {
  const parsed = savePortfolioSchema.parse({ region: "IN", name: " My prospect ", data });
  assert.equal(parsed.name, "My prospect"); assert.deepEqual(parsed.data, data);
});
test("empty portfolios cannot be saved", () => {
  assert.equal(savePortfolioSchema.safeParse({ region: "IN", name: "Empty", data: { ...data, holdings: [] } }).success, false);
});
test("saved portfolios require a valid region and deletion identifier", () => {
  assert.equal(savePortfolioSchema.safeParse({ region: "OTHER", name: "Test", data }).success, false);
  assert.equal(deletePortfolioSchema.safeParse({ region: "IN", id: "someone-elses-record" }).success, false);
});
