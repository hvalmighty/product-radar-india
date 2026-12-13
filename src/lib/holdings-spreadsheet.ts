// Reads an external holdings spreadsheet (CSV or Excel) into the same shape
// the CAS parser produces, so every held-away view works on either source.
import type { Holding, HoldingType, PortfolioParseResult } from "./ecas-parser";

export const HOLDINGS_TEMPLATE_CSV = [
  "Name,ISIN,Asset Class,Quantity,Price,Value",
  "HDFC Flexi Cap Fund - Direct Growth,INF179K01UT0,Mutual Fund - Equity,1200,1650,1980000",
  "Reliance Industries Ltd,INE002A01018,Equity,400,2900,1160000",
  "ICICI Prudential Corporate Bond Fund,INF109K01Z48,Mutual Fund - Debt,25000,28,700000",
  "Nippon India Gold ETF,INF204KB17I5,Gold,5000,62,310000",
  "SBI Liquid Fund,INF200K01UT4,Cash,60,3800,228000",
].join("\n");

type Cell = unknown;

/** Minimal CSV reader that understands quoted cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some(c => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some(c => c.trim())) rows.push(row);
  return rows;
}

const COLUMNS = {
  name: /^(security|scheme|fund|instrument|holding|stock|company)?\s*(name|description)$|^(security|scheme|instrument|holding|stock|fund)$/i,
  isin: /isin/i,
  assetClass: /asset\s*class|category|type|product/i,
  quantity: /^(quantity|qty|units?|shares|balance units)$/i,
  price: /^(price|nav|rate|market price|current price|cmp|ltp)$/i,
  value: /value|amount|valuation/i,
} as const;

function num(v: Cell): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function holdingType(assetClass: string, name: string): HoldingType {
  const t = `${assetClass} ${name}`.toUpperCase();
  if (/\bETF\b/.test(t)) return "ETF";
  if (/MUTUAL|\bMF\b|FUND|SCHEME/.test(t)) return "Mutual Fund";
  if (/BOND|DEBT|\bNCD\b|DEBENTURE|G-SEC|FIXED/.test(t)) return "Bond";
  if (/EQUITY|STOCK|SHARE/.test(t) || !assetClass) return "Equity";
  return "Other";
}

export function rowsToPortfolio(rows: Cell[][]): PortfolioParseResult {
  const headerIdx = rows.findIndex(r => r.some(c => COLUMNS.name.test(String(c ?? "").trim())));
  if (headerIdx < 0) throw new Error('No "Name" column found. Use the template: Name, ISIN, Asset Class, Quantity, Price, Value.');
  const header = (rows[headerIdx] ?? []).map(c => String(c ?? "").trim());
  const col = (re: RegExp) => header.findIndex(hd => re.test(hd));
  const idx = { name: col(COLUMNS.name), isin: col(COLUMNS.isin), assetClass: col(COLUMNS.assetClass), quantity: col(COLUMNS.quantity), price: col(COLUMNS.price), value: col(COLUMNS.value) };
  const at = (r: Cell[], i: number): Cell => (i >= 0 ? r[i] : undefined);

  const holdings: Holding[] = [];
  rows.slice(headerIdx + 1).forEach((r, n) => {
    const name = String(at(r, idx.name) ?? "").trim();
    if (!name || /^(grand\s*)?total$/i.test(name)) return;
    const quantity = num(at(r, idx.quantity));
    let price = num(at(r, idx.price));
    const value = num(at(r, idx.value)) || quantity * price;
    if (value <= 0) return;
    if (!price && quantity > 0) price = value / quantity;
    const assetClass = String(at(r, idx.assetClass) ?? "").trim();
    holdings.push({
      isin: String(at(r, idx.isin) ?? "").trim().toUpperCase() || `XL-${n + 1}`,
      name, type: holdingType(assetClass, name), quantity, price, value, source: "Spreadsheet",
      ...(assetClass ? { productCategory: assetClass } : {}),
    });
  });
  holdings.sort((a, b) => b.value - a.value);
  return { source: "Spreadsheet", holdings, totalValue: holdings.reduce((s, h) => s + h.value, 0), rawTextLength: 0 };
}

export async function parseHoldingsSpreadsheet(file: File): Promise<PortfolioParseResult> {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    return rowsToPortfolio(await readSheet(file));
  }
  if (/\.xls$/i.test(file.name)) throw new Error("Old .xls files are not supported — save the file as .xlsx or .csv and upload again.");
  return rowsToPortfolio(parseCsv(await file.text()));
}
