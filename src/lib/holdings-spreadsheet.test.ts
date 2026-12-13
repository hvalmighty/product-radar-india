import { test } from "node:test";
import assert from "node:assert/strict";
import { HOLDINGS_TEMPLATE_CSV, parseCsv, rowsToPortfolio } from "./holdings-spreadsheet";

test("the template spreadsheet loads as five holdings", () => {
  const r = rowsToPortfolio(parseCsv(HOLDINGS_TEMPLATE_CSV));
  assert.equal(r.holdings.length, 5);
  assert.equal(r.totalValue, 4378000);
  assert.equal(r.holdings[0]!.name, "HDFC Flexi Cap Fund - Direct Growth");
  assert.equal(r.holdings[0]!.type, "Mutual Fund");
});

test("value falls back to quantity x price, and total rows and quoted names are handled", () => {
  const r = rowsToPortfolio(parseCsv('Prospect: A\nScheme Name,Units,NAV\n"Fund, One",10,25\nTotal,,\n'));
  assert.deepEqual(r.holdings.map(h => [h.name, h.value, h.isin]), [["Fund, One", 250, "XL-1"]]);
});

test("a sheet without a name column is rejected", () => {
  assert.throws(() => rowsToPortfolio([["a", "b"], [1, 2]]));
});
