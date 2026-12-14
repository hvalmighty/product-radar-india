import { test } from "node:test";
import assert from "node:assert/strict";
import { splitFamilyMembers } from "./family-split";
import type { Holding, PortfolioParseResult } from "./ecas-parser";

const h = (name: string, type: Holding["type"], value: number): Holding =>
  ({ isin: `INE${name}`, name, type, quantity: 1, price: value, value }) as Holding;
const pf = (id: string, investor: string, holdings: Holding[]) => ({
  id, name: id,
  data: { investor, holdings, totalValue: holdings.reduce((s, x) => s + x.value, 0) } as PortfolioParseResult,
});
const classify = (x: Holding) => x.type;

test("family report splits the consolidated value by member", () => {
  const split = splitFamilyMembers([
    pf("a", "Rajesh Sharma", [h("A", "Equity", 600), h("B", "Bond", 200)]),
    pf("b", "Priya Sharma", [h("C", "Equity", 200)]),
  ], classify);
  assert.equal(split.total, 1000);
  assert.deepEqual(split.members.map(m => [m.name, m.value, m.share]), [
    ["Rajesh Sharma", 800, 80], ["Priya Sharma", 200, 20],
  ]);
  assert.deepEqual(split.members[0]?.byClass, { Equity: 600, Bond: 200 });
  assert.deepEqual(split.classTotals, { Equity: 800, Bond: 200 });
  assert.deepEqual(split.classes, ["Equity", "Bond"]);
});

test("two portfolios of the same person count as one member", () => {
  const split = splitFamilyMembers([
    pf("a", "Rajesh Sharma", [h("A", "Equity", 100)]),
    pf("b", "rajesh  sharma", [h("B", "Bond", 300)]),
    pf("c", "Priya Sharma", [h("C", "Equity", 100)]),
  ], classify);
  assert.equal(split.members.length, 2);
  assert.deepEqual(split.members[0]?.portfolioIds, ["a", "b"]);
  assert.equal(split.members[0]?.holdings.length, 2);
  assert.ok(Math.abs(split.members.reduce((s, m) => s + m.share, 0) - 100) < 1e-9);
});
