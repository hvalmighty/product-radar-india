// Sample portfolios + families for demo / onboarding.
// Region-aware: India samples live under one storage key, UAE samples under another,
// keyed off the active region in src/lib/region.tsx.

import type { Holding, PortfolioParseResult } from "@/lib/ecas-parser";
import { getCurrentRegion, type Region } from "@/lib/region";

const STORAGE_KEY_BASE = "mpower.savedPortfolios.v1";
export function storageKeyForRegion(r: Region): string {
  return r === "IN" ? STORAGE_KEY_BASE : `${STORAGE_KEY_BASE}.${r}`;
}
/** Back-compat default export — points at India storage. New code should
 * prefer storageKeyForRegion(getCurrentRegion()). */
export const STORAGE_KEY = STORAGE_KEY_BASE;

export type SavedPortfolio = {
  id: string;
  name: string;
  savedAt: number;
  family?: string;
  isSample?: boolean;
  data: PortfolioParseResult;
};

// ---------- Holding factory helpers ---------------------------------------

let _isinCounter = 1000;
function isin(prefix: string = "INE") {
  _isinCounter += 1;
  const suffix = (_isinCounter.toString(36).toUpperCase() + "AAAAAAAA").slice(0, 9);
  return `${prefix}${suffix}`;
}

type Mk = (name: string, value: number, opts?: Partial<Holding>) => Holding;

const mkMfEquity: Mk = (name, value, opts) => ({
  isin: isin("INF"), name, type: "Mutual Fund",
  quantity: Math.round(value / 100), price: 100, value,
  source: "NSDL", productCategory: "Mutual Fund - Equity", ...opts,
});
const mkMfDebt: Mk = (name, value, opts) => ({
  isin: isin("INF"), name, type: "Mutual Fund",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "NSDL", productCategory: "Mutual Fund - Debt", ...opts,
});
const mkMfHybrid: Mk = (name, value, opts) => ({
  isin: isin("INF"), name, type: "Mutual Fund",
  quantity: Math.round(value / 50), price: 50, value,
  source: "NSDL", productCategory: "Mutual Fund - Hybrid", ...opts,
});
const mkEquity: Mk = (name, value, opts) => ({
  isin: isin("INE"), name, type: "Equity",
  quantity: Math.round(value / 500), price: 500, value,
  source: "NSDL", productCategory: "Direct Equity", ...opts,
});
const mkBond: Mk = (name, value, opts) => ({
  isin: isin("INE"), name, type: "Bond",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "NSDL", productCategory: "Direct Debt", ...opts,
});
const mkPms: Mk = (name, value, opts) => ({
  isin: isin("INE"), name: `${name} PMS`, type: "Other",
  quantity: 1, price: value, value,
  source: "NSDL", productCategory: "PMS", ...opts,
});
const mkAif: Mk = (name, value, opts) => ({
  isin: isin("INE"), name: `${name} AIF`, type: "Other",
  quantity: 1, price: value, value,
  source: "NSDL", productCategory: "AIF", ...opts,
});
const mkReit: Mk = (name, value, opts) => ({
  isin: isin("INE"), name: `${name} REIT`, type: "Equity",
  quantity: Math.round(value / 350), price: 350, value,
  source: "NSDL", productCategory: "REIT", ...opts,
});
const mkInvit: Mk = (name, value, opts) => ({
  isin: isin("INE"), name: `${name} InvIT`, type: "Equity",
  quantity: Math.round(value / 120), price: 120, value,
  source: "NSDL", productCategory: "InvIT", ...opts,
});
const mkPe: Mk = (name, value, opts) => ({
  isin: isin("INE"), name: `${name} Private Equity Fund`, type: "Other",
  quantity: 1, price: value, value,
  source: "NSDL", productCategory: "Private Equity", ...opts,
});
const mkRe: Mk = (name, value, opts) => ({
  isin: isin("INE"), name: `${name} Real Estate`, type: "Other",
  quantity: 1, price: value, value,
  source: "NSDL", productCategory: "Real Estate", ...opts,
});

// --- UAE factory helpers (AED) -------------------------------------------
const mkAeEquity: Mk = (name, value, opts) => ({
  isin: isin("AED"), name, type: "Equity",
  quantity: Math.round(value / 100), price: 100, value,
  source: "DFM", productCategory: "Direct Equity", ...opts,
});
const mkAeSukuk: Mk = (name, value, opts) => ({
  isin: isin("AED"), name, type: "Bond",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "DFM", productCategory: "Direct Debt", ...opts,
});
const mkAeMfEquity: Mk = (name, value, opts) => ({
  isin: isin("AED"), name, type: "Mutual Fund",
  quantity: Math.round(value / 100), price: 100, value,
  source: "DFM", productCategory: "Mutual Fund - Equity", ...opts,
});
const mkAeMfDebt: Mk = (name, value, opts) => ({
  isin: isin("AED"), name, type: "Mutual Fund",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "DFM", productCategory: "Mutual Fund - Debt", ...opts,
});
const mkAeReit: Mk = (name, value, opts) => ({
  isin: isin("AED"), name: `${name} REIT`, type: "Equity",
  quantity: Math.round(value / 350), price: 350, value,
  source: "DFM", productCategory: "REIT", ...opts,
});
const mkAeRe: Mk = (name, value, opts) => ({
  isin: isin("AED"), name: `${name} Real Estate`, type: "Other",
  quantity: 1, price: value, value,
  source: "DFM", productCategory: "Real Estate", ...opts,
});

function pkg(investor: string, pan: string, holdings: Holding[], opts?: { source?: PortfolioParseResult["source"]; asOf?: string }): PortfolioParseResult {
  const totalValue = holdings.reduce((s, h) => s + h.value, 0);
  return {
    source: opts?.source ?? "NSDL", asOf: opts?.asOf ?? "31-May-2026", investor, pan,
    holdings, totalValue, rawTextLength: 0,
  };
}

// ============================================================================
// INDIA portfolios
// ============================================================================
function buildPortfoliosIN(): SavedPortfolio[] {
  const now = Date.now();
  const list: Array<Omit<SavedPortfolio, "savedAt" | "isSample">> = [
    {
      id: "sample-sharma-rajesh", name: "Rajesh Sharma — HUF", family: "Sharma Family",
      data: pkg("Rajesh Sharma (HUF)", "AAAPS1234R", [
        mkEquity("Reliance Industries", 4200000),
        mkEquity("HDFC Bank", 3100000),
        mkEquity("Infosys", 2400000),
        mkMfEquity("Mirae Asset Large Cap Fund - Direct Growth", 5800000),
        mkMfEquity("Parag Parikh Flexi Cap Fund - Direct Growth", 4200000),
        mkMfHybrid("ICICI Pru Balanced Advantage - Direct Growth", 2800000),
        mkMfDebt("HDFC Corporate Bond Fund - Direct Growth", 3500000),
        mkBond("8.05% HDFC Ltd NCD 2028 AAA", 2500000),
        mkBond("7.42% GOI 2033 G-Sec", 1800000),
        mkPms("Marcellus Consistent Compounders", 9000000),
        mkAif("Edelweiss Crossover Opportunities Fund III CAT-II", 7500000),
        mkReit("Embassy Office Parks", 1400000),
        mkInvit("PowerGrid InvIT", 900000),
        mkPe("Kotak India Growth Fund IV", 6000000),
        mkRe("Bengaluru Whitefield Commercial Unit", 12000000),
      ]),
    },
    {
      id: "sample-sharma-priya", name: "Priya Sharma", family: "Sharma Family",
      data: pkg("Priya Sharma", "AAAPS5678P", [
        mkEquity("TCS", 1200000), mkEquity("Asian Paints", 800000),
        mkMfEquity("Axis Mid Cap Fund - Direct Growth", 2400000),
        mkMfEquity("Nippon India Small Cap Fund - Direct Growth", 1800000),
        mkMfHybrid("HDFC Balanced Advantage - Direct Growth", 1500000),
        mkMfDebt("ICICI Pru Short Term Debt Fund - Direct Growth", 1200000),
        mkBond("7.65% PFC Bond 2029 AAA", 1000000),
        mkPms("ASK India Select Portfolio", 5000000),
        mkReit("Mindspace Business Parks", 600000),
      ]),
    },
    {
      id: "sample-sharma-aarav", name: "Aarav Sharma (Minor)", family: "Sharma Family",
      data: pkg("Aarav Sharma (Minor) U/G Rajesh Sharma", "AAAPS9999A", [
        mkMfEquity("UTI Nifty 50 Index Fund - Direct Growth", 600000),
        mkMfEquity("Quant Small Cap Fund - Direct Growth", 400000),
        mkMfDebt("SBI Magnum Gilt Fund - Direct Growth", 300000),
        mkEquity("Bharti Airtel", 250000),
      ]),
    },
    {
      id: "sample-patel-arun", name: "Arun Patel", family: "Patel Family",
      data: pkg("Arun Patel", "AAEPP4321A", [
        mkEquity("ICICI Bank", 2800000), mkEquity("Larsen & Toubro", 2100000),
        mkEquity("Sun Pharma", 1500000), mkEquity("Maruti Suzuki", 1700000),
        mkMfEquity("SBI Bluechip Fund - Direct Growth", 4500000),
        mkMfEquity("Kotak Emerging Equity - Direct Growth", 3200000),
        mkMfDebt("Aditya Birla SL Corporate Bond - Direct Growth", 2500000),
        mkMfDebt("Bandhan Banking & PSU Debt - Direct Growth", 2000000),
        mkBond("7.95% NHAI Bond 2030 AAA", 3000000),
        mkBond("8.30% NABARD 2032 AAA", 2200000),
        mkBond("7.26% GOI 2033 G-Sec", 1500000),
        mkPms("Motilal Oswal Value Strategy", 7500000),
        mkAif("ICICI Pru Real Estate AIF CAT-II", 5000000),
        mkInvit("IndiGrid InvIT", 1100000),
        mkReit("Brookfield India REIT", 800000),
        mkPe("Chiratae Ventures Fund IV", 4500000),
        mkRe("Ahmedabad SG Highway Office", 9500000),
      ]),
    },
    {
      id: "sample-patel-meera", name: "Meera Patel", family: "Patel Family",
      data: pkg("Meera Patel", "AAEPP8765M", [
        mkEquity("Nestle India", 900000),
        mkMfEquity("Canara Robeco Bluechip - Direct Growth", 1800000),
        mkMfEquity("DSP Mid Cap Fund - Direct Growth", 1400000),
        mkMfHybrid("ICICI Pru Equity & Debt - Direct Growth", 1200000),
        mkMfDebt("HDFC Short Term Debt - Direct Growth", 1000000),
        mkBond("7.50% REC Ltd 2028 AAA", 800000),
        mkPms("White Oak India Pioneers Equity", 4000000),
        mkReit("Embassy Office Parks", 500000),
      ]),
    },
    {
      id: "sample-patel-karan", name: "Karan Patel", family: "Patel Family",
      data: pkg("Karan Patel", "AAEPP1111K", [
        mkEquity("Adani Ports", 700000), mkEquity("Titan Company", 600000),
        mkMfEquity("Parag Parikh Flexi Cap - Direct Growth", 1500000),
        mkMfEquity("Quant Active Fund - Direct Growth", 1100000),
        mkAif("True North Fund VII CAT-II", 3500000),
        mkInvit("PowerGrid InvIT", 400000),
      ]),
    },
    {
      id: "sample-mehta-vikram", name: "Vikram Mehta", family: "Mehta Family",
      data: pkg("Vikram Mehta", "AABCM2345V", [
        mkEquity("HUL", 1800000), mkEquity("Bajaj Finance", 2200000), mkEquity("UltraTech Cement", 1600000),
        mkMfEquity("HDFC Top 100 Fund - Direct Growth", 3000000),
        mkMfEquity("Mirae Asset Emerging Bluechip - Direct Growth", 2500000),
        mkMfHybrid("Edelweiss Balanced Advantage - Direct Growth", 1500000),
        mkMfDebt("Kotak Corporate Bond Fund - Direct Growth", 2000000),
        mkBond("7.75% IRFC Bond 2031 AAA", 2500000),
        mkBond("8.10% LIC Housing Finance 2029 AAA", 1800000),
        mkPms("Sundaram India Secular Opportunities", 5500000),
        mkAif("Avendus Absolute Return Fund CAT-III", 6000000),
        mkReit("Mindspace Business Parks", 700000),
        mkInvit("IndiGrid InvIT", 600000),
        mkRe("Mumbai BKC Commercial Office Fraction", 8000000),
      ]),
    },
    {
      id: "sample-mehta-anita", name: "Anita Mehta", family: "Mehta Family",
      data: pkg("Anita Mehta", "AABCM6789N", [
        mkMfEquity("ICICI Pru Bluechip - Direct Growth", 2000000),
        mkMfEquity("Tata Digital India Fund - Direct Growth", 1100000),
        mkMfDebt("Axis Banking & PSU Debt - Direct Growth", 1500000),
        mkBond("7.42% GOI 2033 G-Sec", 1200000),
        mkPms("ASK Lifestyle Portfolio", 3500000),
        mkReit("Brookfield India REIT", 450000),
      ]),
    },
    {
      id: "sample-singh-harpreet", name: "Harpreet Singh — Family Office", family: "Singh Family Office",
      data: pkg("Harpreet Singh", "AAGPS3456H", [
        mkEquity("Reliance Industries", 6500000), mkEquity("HDFC Bank", 4200000),
        mkEquity("Tata Consultancy Services", 3800000), mkEquity("Bharti Airtel", 2400000),
        mkEquity("Pidilite Industries", 1800000),
        mkMfEquity("Parag Parikh Flexi Cap - Direct Growth", 7000000),
        mkMfEquity("Mirae Asset Large Cap Fund - Direct Growth", 5500000),
        mkMfDebt("HDFC Corporate Bond Fund - Direct Growth", 6000000),
        mkBond("7.95% NHAI 2030 AAA", 4500000),
        mkBond("8.05% HDFC Ltd NCD 2028 AAA", 3500000),
        mkBond("7.26% GOI 2033 G-Sec", 5500000),
        mkPms("Marcellus Consistent Compounders", 15000000),
        mkPms("White Oak India Pioneers", 12000000),
        mkAif("Edelweiss Crossover Fund IV CAT-II", 18000000),
        mkAif("Avendus Absolute Return CAT-III", 12000000),
        mkReit("Embassy Office Parks", 3200000), mkReit("Mindspace Business Parks", 1800000),
        mkInvit("PowerGrid InvIT", 2200000), mkInvit("IndiGrid InvIT", 1600000),
        mkPe("Kotak India Growth IV", 14000000), mkPe("ChrysCapital IX", 10000000),
        mkRe("Gurgaon Cyber City Office Floor", 35000000),
        mkRe("Goa Beachfront Villa", 18000000),
      ]),
    },
    {
      id: "sample-iyer-ramesh", name: "Ramesh Iyer — Retiree",
      data: pkg("Ramesh Iyer", "AAAPI7890R", [
        mkMfDebt("HDFC Corporate Bond - Direct Growth", 4500000),
        mkMfDebt("ICICI Pru All Seasons Bond - Direct Growth", 3500000),
        mkMfDebt("SBI Magnum Gilt - Direct Growth", 2800000),
        mkMfHybrid("ICICI Pru Equity & Debt - Direct Growth", 2200000),
        mkMfEquity("UTI Nifty 50 Index Fund - Direct Growth", 1500000),
        mkBond("7.95% NHAI Bond 2030 AAA", 3000000),
        mkBond("8.10% LIC Housing Finance 2029 AAA", 2500000),
        mkBond("7.42% GOI 2033 G-Sec", 2200000),
        mkBond("7.26% GOI 2033 G-Sec", 1800000),
        mkReit("Embassy Office Parks", 900000),
        mkInvit("PowerGrid InvIT", 700000),
      ]),
    },
    // ---- Additional India sample portfolios (mutual-fund heavy) -----------
    {
      id: "sample-desai-nikhil", name: "Nikhil Desai — MF Focused", family: "Desai Family",
      data: pkg("Nikhil Desai", "AADPD1234N", [
        mkMfEquity("Parag Parikh Flexi Cap Fund - Direct Growth", 4200000),
        mkMfEquity("HDFC Flexi Cap Fund - Direct Growth", 3100000),
        mkMfEquity("Nippon India Small Cap Fund - Direct Growth", 2600000),
        mkMfEquity("Axis Mid Cap Fund - Direct Growth", 2200000),
        mkMfEquity("Mirae Asset Large Cap Fund - Direct Growth", 1900000),
        mkMfEquity("Kotak Emerging Equity Fund - Direct Growth", 1750000),
        mkMfEquity("UTI Nifty 50 Index Fund - Direct Growth", 1600000),
        mkMfEquity("Motilal Oswal Nasdaq 100 FOF - Direct Growth", 1200000),
        mkMfHybrid("HDFC Balanced Advantage Fund - Direct Growth", 1800000),
        mkMfHybrid("ICICI Pru Equity & Debt Fund - Direct Growth", 1400000),
        mkMfDebt("ICICI Pru Corporate Bond Fund - Direct Growth", 2100000),
        mkMfDebt("Axis Banking & PSU Debt Fund - Direct Growth", 1500000),
        mkMfDebt("SBI Magnum Gilt Fund - Direct Growth", 1100000),
        mkEquity("Infosys", 900000),
      ]),
    },
    {
      id: "sample-desai-sneha", name: "Sneha Desai", family: "Desai Family",
      data: pkg("Sneha Desai", "AADPD5678S", [
        mkMfEquity("Canara Robeco Bluechip Fund - Direct Growth", 1800000),
        mkMfEquity("Quant Active Fund - Direct Growth", 1300000),
        mkMfEquity("SBI Small Cap Fund - Direct Growth", 1250000),
        mkMfEquity("Tata Digital India Fund - Direct Growth", 950000),
        mkMfEquity("ICICI Pru Bluechip Fund - Direct Growth", 1600000),
        mkMfEquity("Edelweiss US Technology Equity FOF - Direct Growth", 700000),
        mkMfHybrid("Edelweiss Balanced Advantage Fund - Direct Growth", 1100000),
        mkMfDebt("HDFC Short Term Debt Fund - Direct Growth", 1200000),
        mkMfDebt("Bandhan Banking & PSU Debt Fund - Direct Growth", 800000),
        mkMfDebt("Aditya Birla SL Money Manager Fund - Direct Growth", 600000),
      ]),
    },
    {
      id: "sample-reddy-srinivas", name: "Srinivas Reddy", family: "Reddy Family",
      data: pkg("Srinivas Reddy", "AAJPR2345S", [
        mkMfEquity("SBI Bluechip Fund - Direct Growth", 3400000),
        mkMfEquity("HDFC Mid-Cap Opportunities Fund - Direct Growth", 2900000),
        mkMfEquity("Nippon India Growth Fund - Direct Growth", 2300000),
        mkMfEquity("Franklin India Focused Equity Fund - Direct Growth", 1700000),
        mkMfEquity("DSP Mid Cap Fund - Direct Growth", 1500000),
        mkMfEquity("Quant Small Cap Fund - Direct Growth", 1350000),
        mkMfEquity("ICICI Pru Value Discovery Fund - Direct Growth", 1900000),
        mkMfHybrid("SBI Equity Hybrid Fund - Direct Growth", 1600000),
        mkMfDebt("Kotak Corporate Bond Fund - Direct Growth", 2200000),
        mkMfDebt("HDFC Corporate Bond Fund - Direct Growth", 1800000),
        mkMfDebt("ICICI Pru Short Term Fund - Direct Growth", 1400000),
        mkBond("7.26% GOI 2033 G-Sec", 1500000),
        mkEquity("HDFC Bank", 1200000),
      ]),
    },
    {
      id: "sample-reddy-lakshmi", name: "Lakshmi Reddy", family: "Reddy Family",
      data: pkg("Lakshmi Reddy", "AAJPR6789L", [
        mkMfEquity("Mirae Asset Emerging Bluechip Fund - Direct Growth", 2100000),
        mkMfEquity("Axis Bluechip Fund - Direct Growth", 1500000),
        mkMfEquity("UTI Flexi Cap Fund - Direct Growth", 1250000),
        mkMfEquity("HDFC Index Fund Nifty 50 Plan - Direct Growth", 1100000),
        mkMfEquity("Motilal Oswal Midcap Fund - Direct Growth", 950000),
        mkMfHybrid("Kotak Equity Hybrid Fund - Direct Growth", 900000),
        mkMfDebt("SBI Corporate Bond Fund - Direct Growth", 1300000),
        mkMfDebt("Nippon India Low Duration Fund - Direct Growth", 750000),
        mkMfDebt("Axis Gilt Fund - Direct Growth", 650000),
        mkReit("Mindspace Business Parks", 400000),
      ]),
    },
    {
      id: "sample-nair-arjun", name: "Arjun Nair — SIP Investor",
      data: pkg("Arjun Nair", "AAKPN3456A", [
        mkMfEquity("Parag Parikh Flexi Cap Fund - Direct Growth", 1450000),
        mkMfEquity("Quant Active Fund - Direct Growth", 780000),
        mkMfEquity("Nippon India Small Cap Fund - Direct Growth", 690000),
        mkMfEquity("UTI Nifty Next 50 Index Fund - Direct Growth", 520000),
        mkMfEquity("Kotak Nifty Midcap 150 Index Fund - Direct Growth", 480000),
        mkMfEquity("Tata Small Cap Fund - Direct Growth", 430000),
        mkMfHybrid("HDFC Balanced Advantage Fund - Direct Growth", 620000),
        mkMfDebt("ICICI Pru Liquid Fund - Direct Growth", 350000),
        mkMfDebt("HDFC Ultra Short Term Fund - Direct Growth", 280000),
      ]),
    },
    {
      id: "sample-kulkarni-shalini", name: "Shalini Kulkarni", family: "Kulkarni Family",
      data: pkg("Shalini Kulkarni", "AALPK7890S", [
        mkMfEquity("ICICI Pru Bluechip Fund - Direct Growth", 2600000),
        mkMfEquity("HDFC Top 100 Fund - Direct Growth", 2200000),
        mkMfEquity("SBI Focused Equity Fund - Direct Growth", 1800000),
        mkMfEquity("Axis Small Cap Fund - Direct Growth", 1450000),
        mkMfEquity("Invesco India Contra Fund - Direct Growth", 1250000),
        mkMfEquity("Sundaram Large & Mid Cap Fund - Direct Growth", 1050000),
        mkMfHybrid("ICICI Pru Multi Asset Fund - Direct Growth", 1700000),
        mkMfHybrid("Nippon India Balanced Advantage - Direct Growth", 1200000),
        mkMfDebt("Aditya Birla SL Corporate Bond Fund - Direct Growth", 1900000),
        mkMfDebt("Kotak Bond Short Term Fund - Direct Growth", 1300000),
        mkMfDebt("SBI Magnum Medium Duration Fund - Direct Growth", 1000000),
        mkPms("ASK India Select Portfolio", 3500000),
      ]),
    },
    {
      id: "sample-kulkarni-devang", name: "Devang Kulkarni", family: "Kulkarni Family",
      data: pkg("Devang Kulkarni", "AALPK1234D", [
        mkMfEquity("Mirae Asset Large Cap Fund - Direct Growth", 1400000),
        mkMfEquity("Motilal Oswal Nasdaq 100 FOF - Direct Growth", 900000),
        mkMfEquity("HDFC Flexi Cap Fund - Direct Growth", 1150000),
        mkMfEquity("DSP Small Cap Fund - Direct Growth", 800000),
        mkMfDebt("ICICI Pru All Seasons Bond Fund - Direct Growth", 1000000),
        mkMfDebt("HDFC Money Market Fund - Direct Growth", 700000),
        mkEquity("Titan Company", 550000),
        mkEquity("Bajaj Finance", 620000),
      ]),
    },
    {
      id: "sample-bose-anirban", name: "Anirban Bose — NRI Repatriable",
      data: pkg("Anirban Bose", "AAMPB4567A", [
        mkMfEquity("Parag Parikh Flexi Cap Fund - Direct Growth", 3300000),
        mkMfEquity("Mirae Asset Large Cap Fund - Direct Growth", 2400000),
        mkMfEquity("Franklin India Feeder US Opportunities - Direct Growth", 1600000),
        mkMfEquity("ICICI Pru US Bluechip Equity Fund - Direct Growth", 1350000),
        mkMfEquity("Nippon India Index Fund Nifty 50 - Direct Growth", 1200000),
        mkMfEquity("Kotak Emerging Equity Fund - Direct Growth", 1500000),
        mkMfHybrid("HDFC Balanced Advantage Fund - Direct Growth", 1750000),
        mkMfDebt("HDFC Corporate Bond Fund - Direct Growth", 2100000),
        mkMfDebt("ICICI Pru Short Term Fund - Direct Growth", 1600000),
        mkMfDebt("SBI Magnum Gilt Fund - Direct Growth", 1250000),
        mkReit("Embassy Office Parks", 800000),
      ]),
    },
    {
      id: "sample-gupta-sanjay", name: "Sanjay Gupta HUF",
      data: pkg("Sanjay Gupta HUF", "AAHHG8901S", [
        mkMfEquity("HDFC Top 100 Fund - Direct Growth", 2800000),
        mkMfEquity("SBI Bluechip Fund - Direct Growth", 2400000),
        mkMfEquity("Kotak Flexicap Fund - Direct Growth", 2000000),
        mkMfEquity("Nippon India Multi Cap Fund - Direct Growth", 1700000),
        mkMfEquity("Axis Mid Cap Fund - Direct Growth", 1500000),
        mkMfEquity("Quant Small Cap Fund - Direct Growth", 1100000),
        mkMfHybrid("ICICI Pru Equity & Debt Fund - Direct Growth", 2200000),
        mkMfDebt("Aditya Birla SL Corporate Bond Fund - Direct Growth", 2500000),
        mkMfDebt("Bandhan Banking & PSU Debt Fund - Direct Growth", 1800000),
        mkMfDebt("Kotak Gilt Fund - Direct Growth", 1200000),
        mkBond("7.95% NHAI Bond 2030 AAA", 1500000),
        mkInvit("IndiGrid InvIT", 500000),
      ]),
    },
    {
      id: "sample-verma-anushka", name: "Anushka Verma — Young Professional",
      data: pkg("Anushka Verma", "AANPV2345A", [
        mkMfEquity("UTI Nifty 50 Index Fund - Direct Growth", 420000),
        mkMfEquity("Parag Parikh Flexi Cap Fund - Direct Growth", 560000),
        mkMfEquity("Quant Small Cap Fund - Direct Growth", 310000),
        mkMfEquity("Motilal Oswal Midcap Fund - Direct Growth", 280000),
        mkMfEquity("Mirae Asset ELSS Tax Saver Fund - Direct Growth", 350000),
        mkMfEquity("Axis ELSS Tax Saver Fund - Direct Growth", 240000),
        mkMfHybrid("HDFC Balanced Advantage Fund - Direct Growth", 300000),
        mkMfDebt("ICICI Pru Liquid Fund - Direct Growth", 180000),
      ]),
    },
  ];

  return list.map(p => ({ ...p, savedAt: now, isSample: true }));
}

// ============================================================================
// UAE portfolios (AED, DFM/ADX securities, DIFC funds)
// ============================================================================
function buildPortfoliosAE(): SavedPortfolio[] {
  const now = Date.now();
  const ae = (investor: string, pan: string, holdings: Holding[]) =>
    pkg(investor, pan, holdings, { source: "DFM/ADX Custodian", asOf: "31-May-2026" });
  const list: Array<Omit<SavedPortfolio, "savedAt" | "isSample">> = [
    {
      id: "sample-ae-almaktoum-rashid", name: "Sheikh Rashid Al Maktoum", family: "Al Maktoum Family Office",
      data: ae("Sheikh Rashid Al Maktoum", "EID-784-1980-1234567-1", [
        mkAeEquity("Emaar Properties", 4_200_000),
        mkAeEquity("Emirates NBD Bank", 3_100_000),
        mkAeEquity("DEWA", 2_400_000),
        mkAeEquity("Salik Company", 1_800_000),
        mkAeMfEquity("Emirates NBD GCC Equity Fund", 2_800_000),
        mkAeMfEquity("FAB UAE Equity Fund", 2_100_000),
        mkAeMfDebt("Mashreq Sukuk Fund", 3_500_000),
        mkAeSukuk("Dubai Govt Sukuk 4.95% 2034", 5_000_000),
        mkAeSukuk("DEWA Sukuk 4.85% 2034 AA-", 2_500_000),
        mkAeSukuk("Emirates NBD AT1 7.85%", 2_000_000),
        mkAeReit("Emirates REIT", 900_000),
        mkAeRe("Downtown Dubai Office Floor", 18_000_000),
        mkAeRe("Palm Jumeirah Villa", 22_000_000),
      ]),
    },
    {
      id: "sample-ae-almaktoum-maryam", name: "Sheikha Maryam Al Maktoum", family: "Al Maktoum Family Office",
      data: ae("Sheikha Maryam Al Maktoum", "EID-784-1992-2345678-2", [
        mkAeEquity("Aldar Properties", 1_500_000),
        mkAeEquity("ADCB", 1_200_000),
        mkAeMfEquity("ADIB Capital Sharia Equity Fund", 1_800_000),
        mkAeMfEquity("Lunate Global Equity Fund", 1_400_000),
        mkAeMfDebt("Rasmala MENA Bond Fund", 1_200_000),
        mkAeSukuk("Mubadala 4.95% 2034 AA", 1_500_000),
        mkAeReit("ENBD REIT", 450_000),
      ]),
    },
    {
      id: "sample-ae-alnahyan-hamdan", name: "Sheikh Hamdan Al Nahyan", family: "Al Nahyan Family Office",
      data: ae("Sheikh Hamdan Al Nahyan", "EID-784-1975-3456789-3", [
        mkAeEquity("International Holding Co", 6_500_000),
        mkAeEquity("FAB", 4_200_000),
        mkAeEquity("ADNOC Gas", 3_800_000),
        mkAeEquity("ADNOC Drilling", 2_400_000),
        mkAeEquity("e& (Etisalat Group)", 1_800_000),
        mkAeEquity("TAQA", 1_500_000),
        mkAeMfEquity("Chimera UAE Equity Fund", 4_500_000),
        mkAeMfDebt("FAB Sukuk Income Fund", 3_500_000),
        mkAeSukuk("Abu Dhabi Govt Sukuk 4.65% 2034", 6_000_000),
        mkAeSukuk("ADNOC Murban 4.85% 2034 AA", 4_500_000),
        mkAeSukuk("UAE Federal Govt 4.85% 2034", 5_500_000),
        mkAeSukuk("FAB AT1 7.45% Perp BBB", 3_500_000),
        mkAeRe("Saadiyat Island Beachfront Villa", 28_000_000),
        mkAeRe("Yas Island Hospitality Asset", 15_000_000),
      ]),
    },
    {
      id: "sample-ae-alnahyan-sara", name: "Sara Al Nahyan", family: "Al Nahyan Family Office",
      data: ae("Sara Al Nahyan", "EID-784-1995-4567890-4", [
        mkAeEquity("Multiply Group", 800_000),
        mkAeEquity("Pure Health Holding", 700_000),
        mkAeMfEquity("Daman GCC Equity Fund", 1_200_000),
        mkAeMfDebt("Mashreq Money Market Fund", 900_000),
        mkAeSukuk("Sharjah Islamic Sukuk 5.15% 2031", 1_000_000),
      ]),
    },
    {
      id: "sample-ae-kapoor-vivek", name: "Vivek Kapoor — Indian Expat HNI",
      data: ae("Vivek Kapoor (UAE Resident)", "EID-784-1982-5678901-5", [
        mkAeEquity("Emaar Properties", 1_500_000),
        mkAeEquity("Air Arabia", 600_000),
        mkAeEquity("Salik Company", 800_000),
        mkAeMfEquity("Mashreq Capital Global Equity Fund", 1_800_000),
        mkAeMfDebt("Emirates NBD Sukuk Fund", 1_200_000),
        mkAeSukuk("Emaar Sukuk 5.95% 2032 BBB+", 1_500_000),
        mkAeSukuk("DEWA Sukuk 4.85% 2034 AA-", 1_000_000),
        mkAeReit("Emirates REIT", 400_000),
        mkAeRe("Business Bay Apartment", 4_500_000),
      ]),
    },
  ];
  return list.map(p => ({ ...p, savedAt: now, isSample: true }));
}

// ============================================================================
// PHILIPPINES portfolios (PHP, PSE securities, BSP/BTr bonds)
// ============================================================================
const mkPhEquity: Mk = (name, value, opts) => ({
  isin: isin("PHP"), name, type: "Equity",
  quantity: Math.round(value / 100), price: 100, value,
  source: "PSE", productCategory: "Direct Equity", ...opts,
});
const mkPhBond: Mk = (name, value, opts) => ({
  isin: isin("PHP"), name, type: "Bond",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "PSE", productCategory: "Direct Debt", ...opts,
});
const mkPhMfEquity: Mk = (name, value, opts) => ({
  isin: isin("PHP"), name, type: "Mutual Fund",
  quantity: Math.round(value / 10), price: 10, value,
  source: "PSE", productCategory: "Mutual Fund - Equity", ...opts,
});
const mkPhMfDebt: Mk = (name, value, opts) => ({
  isin: isin("PHP"), name, type: "Mutual Fund",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "PSE", productCategory: "Mutual Fund - Debt", ...opts,
});
const mkPhReit: Mk = (name, value, opts) => ({
  isin: isin("PHP"), name: `${name}`, type: "Equity",
  quantity: Math.round(value / 38), price: 38, value,
  source: "PSE", productCategory: "REIT", ...opts,
});
const mkPhRe: Mk = (name, value, opts) => ({
  isin: isin("PHP"), name: `${name} Real Estate`, type: "Other",
  quantity: 1, price: value, value,
  source: "PSE", productCategory: "Real Estate", ...opts,
});

// --- Singapore factory helpers (SGD) -------------------------------------------
const mkSgEquity: Mk = (name, value, opts) => ({
  isin: isin("SGD"), name, type: "Equity",
  quantity: Math.round(value / 100), price: 100, value,
  source: "SGX", productCategory: "Direct Equity", ...opts,
});
const mkSgBond: Mk = (name, value, opts) => ({
  isin: isin("SGD"), name, type: "Bond",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "SGX", productCategory: "Direct Debt", ...opts,
});
const mkSgMfEquity: Mk = (name, value, opts) => ({
  isin: isin("SGD"), name, type: "Mutual Fund",
  quantity: Math.round(value / 10), price: 10, value,
  source: "SGX", productCategory: "Mutual Fund - Equity", ...opts,
});
const mkSgMfDebt: Mk = (name, value, opts) => ({
  isin: isin("SGD"), name, type: "Mutual Fund",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "SGX", productCategory: "Mutual Fund - Debt", ...opts,
});
const mkSgReit: Mk = (name, value, opts) => ({
  isin: isin("SGD"), name: `${name}`, type: "Equity",
  quantity: Math.round(value / 38), price: 38, value,
  source: "SGX", productCategory: "REIT", ...opts,
});
const mkSgRe: Mk = (name, value, opts) => ({
  isin: isin("SGD"), name: `${name} Real Estate`, type: "Other",
  quantity: 1, price: value, value,
  source: "SGX", productCategory: "Real Estate", ...opts,
});

function buildPortfoliosPH(): SavedPortfolio[] {
  const now = Date.now();
  const ph = (investor: string, pan: string, holdings: Holding[]) =>
    pkg(investor, pan, holdings, { source: "PSE Custodian", asOf: "31-May-2026" });
  const list: Array<Omit<SavedPortfolio, "savedAt" | "isSample">> = [
    {
      id: "sample-ph-santos-miguel", name: "Miguel Santos — Patriarch", family: "Santos Family",
      data: ph("Miguel Santos", "TIN-123-456-789-000", [
        mkPhEquity("SM Investments", 4_200_000),
        mkPhEquity("BDO Unibank", 3_100_000),
        mkPhEquity("Ayala Land", 2_400_000),
        mkPhEquity("PLDT", 1_800_000),
        mkPhMfEquity("BPI Philippine Equity Fund", 2_800_000),
        mkPhMfEquity("ALFM Growth Fund", 2_100_000),
        mkPhMfDebt("ATRAM Total Return Peso Bond Fund", 3_500_000),
        mkPhBond("BTr 6.25% RTB 2034", 5_000_000),
        mkPhBond("Ayala Corp 6.85% 2031 AAA", 2_500_000),
        mkPhBond("BDO Tier 2 8.25% 2029", 2_000_000),
        mkPhReit("AREIT", 900_000),
        mkPhRe("BGC Bonifacio Global City Office", 18_000_000),
        mkPhRe("Tagaytay Residential Villa", 12_000_000),
      ]),
    },
    {
      id: "sample-ph-santos-isabella", name: "Isabella Santos", family: "Santos Family",
      data: ph("Isabella Santos", "TIN-234-567-890-000", [
        mkPhEquity("Ayala Corporation", 1_500_000),
        mkPhEquity("Jollibee Foods Corp", 1_200_000),
        mkPhMfEquity("Sun Life Philippine Equity Fund", 1_800_000),
        mkPhMfEquity("Philequity Fund", 1_400_000),
        mkPhMfDebt("BPI Premium Bond Fund", 1_200_000),
        mkPhBond("BTr 5.95% FXTN 2030", 1_500_000),
        mkPhReit("RL Commercial REIT", 450_000),
      ]),
    },
    {
      id: "sample-ph-reyes-antonio", name: "Antonio Reyes — Family Office", family: "Reyes Family Office",
      data: ph("Antonio Reyes", "TIN-345-678-901-000", [
        mkPhEquity("SM Prime Holdings", 6_500_000),
        mkPhEquity("BPI", 4_200_000),
        mkPhEquity("Metrobank", 3_800_000),
        mkPhEquity("Globe Telecom", 2_400_000),
        mkPhEquity("Manila Electric Co", 1_800_000),
        mkPhEquity("Aboitiz Power", 1_500_000),
        mkPhMfEquity("Manulife Equity Wealth Fund", 4_500_000),
        mkPhMfDebt("First Metro Save and Learn Fixed Income", 3_500_000),
        mkPhBond("BTr 6.85% 25Y FXTN", 6_000_000),
        mkPhBond("PLDT 6.85% 2034 AAA", 4_500_000),
        mkPhBond("Meralco 6.85% 2034 AAA", 5_500_000),
        mkPhBond("Metrobank Tier 2 8.35% 2029", 3_500_000),
        mkPhRe("Makati CBD Office Floor", 28_000_000),
        mkPhRe("Boracay Resort Asset", 15_000_000),
      ]),
    },
    {
      id: "sample-ph-reyes-sofia", name: "Sofia Reyes", family: "Reyes Family Office",
      data: ph("Sofia Reyes", "TIN-456-789-012-000", [
        mkPhEquity("Converge ICT", 800_000),
        mkPhEquity("Monde Nissin", 700_000),
        mkPhMfEquity("BDO Equity Fund", 1_200_000),
        mkPhMfDebt("BPI Short Term Fund", 900_000),
        mkPhBond("BTr RTB 6.45% 2030", 1_000_000),
      ]),
    },
    {
      id: "sample-ph-cruz-rafael", name: "Rafael Cruz — Returning OFW HNI",
      data: ph("Rafael Cruz (Returning OFW)", "TIN-567-890-123-000", [
        mkPhEquity("Ayala Land", 1_500_000),
        mkPhEquity("ACEN Corporation", 600_000),
        mkPhEquity("Cebu Air", 800_000),
        mkPhMfEquity("BPI Global Equity Feeder Fund", 1_800_000),
        mkPhMfDebt("Sun Life Prosperity Bond Fund", 1_200_000),
        mkPhBond("BTr 6.25% 10Y FXTN", 1_500_000),
        mkPhBond("Ayala Land 6.75% 2030 AAA", 1_000_000),
        mkPhReit("Megaworld REIT", 400_000),
        mkPhRe("Quezon City Condominium", 4_500_000),
      ]),
    },
  ];
  return list.map(p => ({ ...p, savedAt: now, isSample: true }));
}

// ============================================================================
// SINGAPORE portfolios (SGD, SGX securities, CPF/SRS, SGS bonds)
// ============================================================================
function buildPortfoliosSG(): SavedPortfolio[] {
  const now = Date.now();
  const sg = (investor: string, pan: string, holdings: Holding[]) =>
    pkg(investor, pan, holdings, { source: "SGX Custodian", asOf: "31-May-2026" });
  const list: Array<Omit<SavedPortfolio, "savedAt" | "isSample">> = [
    {
      id: "sample-sg-lee-wei", name: "Lee Wei Ling — Patriarch", family: "Lee Family",
      data: sg("Lee Wei Ling", "S1234567A", [
        mkSgEquity("DBS Group", 4_200_000),
        mkSgEquity("OCBC Bank", 3_100_000),
        mkSgEquity("UOB", 2_400_000),
        mkSgEquity("Singtel", 1_800_000),
        mkSgMfEquity("LionGlobal Infinity Global Stock Index Fund", 2_800_000),
        mkSgMfEquity("ABF Singapore Bond Index Fund", 2_100_000),
        mkSgMfDebt("Fullerton SGD Cash Fund", 3_500_000),
        mkSgBond("SGS 10Y 2.75% 2034", 5_000_000),
        mkSgBond("Temasek Bond 3.25% 2031 AAA", 2_500_000),
        mkSgBond("Mapletree Treasury 4.0% 2029", 2_000_000),
        mkSgReit("CapitaLand Integrated Commercial Trust", 900_000),
        mkSgReit("Ascendas REIT", 700_000),
        mkSgRe("Sentosa Cove Bungalow", 28_000_000),
        mkSgRe("Orchard Road Commercial Unit", 18_000_000),
      ]),
    },
    {
      id: "sample-sg-lee-sarah", name: "Sarah Lee", family: "Lee Family",
      data: sg("Sarah Lee", "S2345678B", [
        mkSgEquity("CapitaLand Integrated Commercial Trust", 1_500_000),
        mkSgEquity("Keppel Corp", 1_200_000),
        mkSgMfEquity("Nikko AM Singapore STI ETF", 1_800_000),
        mkSgMfEquity("LionGlobal Infinity US 500 Stock Index", 1_400_000),
        mkSgMfDebt("Fullerton Short Term Interest Rate Fund", 1_200_000),
        mkSgBond("SGS 2Y T-bill 3.15%", 1_500_000),
        mkSgReit("Mapletree Industrial Trust", 450_000),
      ]),
    },
    {
      id: "sample-sg-tan-marcus", name: "Marcus Tan — Family Office", family: "Tan Family Office",
      data: sg("Marcus Tan", "S3456789C", [
        mkSgEquity("Singapore Exchange", 6_500_000),
        mkSgEquity("ComfortDelGro", 4_200_000),
        mkSgEquity("Singapore Airlines", 3_800_000),
        mkSgEquity("Wilmar International", 2_400_000),
        mkSgEquity("Venture Corporation", 1_800_000),
        mkSgEquity("ST Engineering", 1_500_000),
        mkSgMfEquity("Phillip SING Income ETF", 4_500_000),
        mkSgMfDebt("Nikko AM SGD Investment Grade Corporate Bond ETF", 3_500_000),
        mkSgBond("SGS 30Y 2.625% 2054", 6_000_000),
        mkSgBond("HDB Bond 3.1% 2034 AAA", 4_500_000),
        mkSgBond("JTC Corporation 3.35% 2034", 5_500_000),
        mkSgBond("UOB AT1 4.75% Perp", 3_500_000),
        mkSgRe("Marina Bay Financial District Office", 32_000_000),
        mkSgRe("Sentosa Cove Villa", 16_000_000),
      ]),
    },
    {
      id: "sample-sg-tan-chloe", name: "Chloe Tan", family: "Tan Family Office",
      data: sg("Chloe Tan", "S4567890D", [
        mkSgEquity("Sea Ltd", 800_000),
        mkSgEquity("Grab Holdings", 700_000),
        mkSgMfEquity("LionGlobal India Fund", 1_200_000),
        mkSgMfDebt("Fullerton SGD Cash Fund", 900_000),
        mkSgBond("SGS 6M T-bill 3.45%", 1_000_000),
      ]),
    },
    {
      id: "sample-sg-ong-alex", name: "Alex Ong — PR Professional", family: "Ong Family",
      data: sg("Alex Ong (Singapore PR)", "S5678901E", [
        mkSgEquity("DBS Group", 1_500_000),
        mkSgEquity("Ascott Residence Trust", 600_000),
        mkSgEquity("NetLink NBN Trust", 800_000),
        mkSgMfEquity("Nikko AM Singapore STI ETF", 1_800_000),
        mkSgMfDebt("ABF Singapore Bond Index Fund", 1_200_000),
        mkSgBond("SGS 10Y 2.75% 2034", 1_500_000),
        mkSgBond("CapitaLand Treasury 3.5% 2030", 1_000_000),
        mkSgReit("Frasers Centrepoint Trust", 400_000),
        mkSgRe("Tampines Condo Unit", 4_500_000),
      ]),
    },
  ];
  return list.map(p => ({ ...p, savedAt: now, isSample: true }));
}

// ============================================================================
// THAILAND portfolios (THB, SET securities, Thai govt bonds, SSF/RMF)
// ============================================================================
const mkThEquity: Mk = (name, value, opts) => ({
  isin: isin("TH0"), name, type: "Equity",
  quantity: Math.round(value / 50), price: 50, value,
  source: "SET", productCategory: "Direct Equity", ...opts,
});
const mkThBond: Mk = (name, value, opts) => ({
  isin: isin("TH0"), name, type: "Bond",
  quantity: Math.round(value / 1000), price: 1000, value,
  source: "ThaiBMA", productCategory: "Direct Debt", ...opts,
});
const mkThMfEquity: Mk = (name, value, opts) => ({
  isin: isin("TH0"), name, type: "Mutual Fund",
  quantity: Math.round(value / 10), price: 10, value,
  source: "SET", productCategory: "Mutual Fund - Equity", ...opts,
});
const mkThMfDebt: Mk = (name, value, opts) => ({
  isin: isin("TH0"), name, type: "Mutual Fund",
  quantity: Math.round(value / 10), price: 10, value,
  source: "SET", productCategory: "Mutual Fund - Debt", ...opts,
});
const mkThReit: Mk = (name, value, opts) => ({
  isin: isin("TH0"), name, type: "Equity",
  quantity: Math.round(value / 10), price: 10, value,
  source: "SET", productCategory: "REIT", ...opts,
});
const mkThRe: Mk = (name, value, opts) => ({
  isin: isin("TH0"), name: `${name} Real Estate`, type: "Other",
  quantity: 1, price: value, value,
  source: "SET", productCategory: "Real Estate", ...opts,
});

function buildPortfoliosTH(): SavedPortfolio[] {
  const now = Date.now();
  const th = (investor: string, id: string, holdings: Holding[]) =>
    pkg(investor, id, holdings, { source: "TSD Custodian", asOf: "31-May-2026" });
  const list: Array<Omit<SavedPortfolio, "savedAt" | "isSample">> = [
    {
      id: "sample-th-chirathivat-somchai", name: "Somchai Chirathivat — Patriarch", family: "Chirathivat Family",
      data: th("Somchai Chirathivat", "3101700123451", [
        mkThEquity("PTT", 18_000_000), mkThEquity("CP ALL", 14_500_000), mkThEquity("Kasikornbank", 12_000_000),
        mkThEquity("Airports of Thailand", 9_500_000), mkThEquity("Central Pattana", 8_000_000),
        mkThMfEquity("K-SET50 Index Fund", 15_000_000), mkThMfEquity("SCBAM Global Equity (SCBGEQ)", 11_000_000),
        mkThMfEquity("KFLTFDIV Thai ESG Fund", 6_000_000), mkThMfDebt("K-Fixed Income Fund", 12_000_000),
        mkThBond("Thai Government Bond LB34 2.65%", 20_000_000), mkThBond("EGAT 2.85% 2031", 10_000_000),
        mkThReit("CPN Retail Growth REIT", 5_000_000), mkThRe("Sukhumvit Commercial Building", 85_000_000),
      ]),
    },
    {
      id: "sample-th-chirathivat-ploy", name: "Ploy Chirathivat", family: "Chirathivat Family",
      data: th("Ploy Chirathivat", "1101700234562", [
        mkThEquity("Delta Electronics Thailand", 3_500_000), mkThEquity("Bangkok Dusit Medical Services", 2_800_000),
        mkThMfEquity("SCBAM SSF Thai Equity", 2_000_000), mkThMfEquity("KKP US Equity RMF", 2_500_000),
        mkThMfDebt("Krungsri Money Market Fund", 3_000_000), mkThBond("Thai Savings Bond 2.7% 2030", 2_000_000),
      ]),
    },
    {
      id: "sample-th-sirivadhana-anan", name: "Anan Sirivadhana — Family Office", family: "Sirivadhana Family Office",
      data: th("Anan Sirivadhana", "3100500345673", [
        mkThEquity("Gulf Energy Development", 22_000_000), mkThEquity("Advanced Info Service", 16_000_000),
        mkThEquity("SCB X", 12_000_000), mkThEquity("Siam Cement", 9_000_000), mkThEquity("Minor International", 6_500_000),
        mkThMfEquity("K-SET50 Index Fund", 14_000_000), mkThMfEquity("Principal Vietnam Equity", 6_000_000),
        mkThMfDebt("K-Fixed Income Fund", 10_000_000), mkThBond("Thai Government Bond LB54 3.2%", 25_000_000),
        mkThBond("CP ALL 3.6% 2030 A+", 12_000_000), mkThBond("Kasikornbank AT1 4.85% Perp", 8_000_000),
        mkThReit("WHA Premium Growth REIT", 6_000_000), mkThRe("Phuket Beachfront Villa", 60_000_000),
      ]),
    },
    {
      id: "sample-th-sirivadhana-nida", name: "Nida Sirivadhana", family: "Sirivadhana Family Office",
      data: th("Nida Sirivadhana", "1100500456784", [
        mkThEquity("Bumrungrad Hospital", 2_500_000), mkThMfEquity("SCBAM Global Equity (SCBGEQ)", 3_000_000),
        mkThMfEquity("KFLTFDIV Thai ESG Fund", 1_500_000), mkThMfDebt("Krungsri Money Market Fund", 2_500_000),
      ]),
    },
    {
      id: "sample-th-wongsawat-krit", name: "Krit Wongsawat — Professional", family: "Wongsawat Family",
      data: th("Krit Wongsawat", "1103700567895", [
        mkThEquity("Kasikornbank", 2_000_000), mkThEquity("CP ALL", 1_500_000),
        mkThMfEquity("K-SET50 Index Fund", 2_500_000), mkThMfEquity("SCBAM SSF Thai Equity", 1_800_000),
        mkThMfEquity("KKP US Equity RMF", 1_500_000), mkThMfDebt("K-Fixed Income Fund", 2_000_000),
        mkThBond("Thai Government Bond LB29 2.4%", 2_500_000), mkThRe("Bangkok Riverside Condo", 9_000_000),
      ]),
    },
  ];
  return list.map(p => ({ ...p, savedAt: now, isSample: true }));
}

// ============================================================================
// Region-keyed registries
// ============================================================================
export const SAMPLE_PORTFOLIOS_BY_REGION: Record<Region, SavedPortfolio[]> = {
  IN: buildPortfoliosIN(),
  AE: buildPortfoliosAE(),
  PH: buildPortfoliosPH(),
  SG: buildPortfoliosSG(),
  TH: buildPortfoliosTH(),
};

export const SAMPLE_FAMILIES_BY_REGION: Record<Region, { name: string; portfolioIds: string[] }[]> = {
  IN: [
    { name: "Sharma Family",       portfolioIds: ["sample-sharma-rajesh", "sample-sharma-priya", "sample-sharma-aarav"] },
    { name: "Patel Family",        portfolioIds: ["sample-patel-arun", "sample-patel-meera", "sample-patel-karan"] },
    { name: "Mehta Family",        portfolioIds: ["sample-mehta-vikram", "sample-mehta-anita"] },
    { name: "Singh Family Office", portfolioIds: ["sample-singh-harpreet"] },
  ],
  AE: [
    { name: "Al Maktoum Family Office", portfolioIds: ["sample-ae-almaktoum-rashid", "sample-ae-almaktoum-maryam"] },
    { name: "Al Nahyan Family Office",  portfolioIds: ["sample-ae-alnahyan-hamdan", "sample-ae-alnahyan-sara"] },
  ],
  PH: [
    { name: "Santos Family",       portfolioIds: ["sample-ph-santos-miguel", "sample-ph-santos-isabella"] },
    { name: "Reyes Family Office", portfolioIds: ["sample-ph-reyes-antonio", "sample-ph-reyes-sofia"] },
  ],
  SG: [
    { name: "Lee Family", portfolioIds: ["sample-sg-lee-wei", "sample-sg-lee-sarah"] },
    { name: "Tan Family Office", portfolioIds: ["sample-sg-tan-marcus", "sample-sg-tan-chloe"] },
  ],
  TH: [
    { name: "Chirathivat Family", portfolioIds: ["sample-th-chirathivat-somchai", "sample-th-chirathivat-ploy"] },
    { name: "Sirivadhana Family Office", portfolioIds: ["sample-th-sirivadhana-anan", "sample-th-sirivadhana-nida"] },
  ],
};

/** Reactive accessors that switch with the active region. */
export const SAMPLE_PORTFOLIOS: SavedPortfolio[] = new Proxy([] as SavedPortfolio[], {
  get(_t, prop) {
    const arr = SAMPLE_PORTFOLIOS_BY_REGION[getCurrentRegion()];
    const v: any = (arr as any)[prop as any];
    return typeof v === "function" ? v.bind(arr) : v;
  },
  ownKeys() { return Reflect.ownKeys(SAMPLE_PORTFOLIOS_BY_REGION[getCurrentRegion()]); },
}) as SavedPortfolio[];

export const SAMPLE_FAMILIES: { name: string; portfolioIds: string[] }[] = new Proxy([] as any[], {
  get(_t, prop) {
    const arr = SAMPLE_FAMILIES_BY_REGION[getCurrentRegion()];
    const v: any = (arr as any)[prop as any];
    return typeof v === "function" ? v.bind(arr) : v;
  },
  ownKeys() { return Reflect.ownKeys(SAMPLE_FAMILIES_BY_REGION[getCurrentRegion()]); },
}) as { name: string; portfolioIds: string[] }[];

// ============================================================================
// Seed / remove helpers — region-aware
// ============================================================================
function readSavedFor(r: Region): SavedPortfolio[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(window.localStorage.getItem(storageKeyForRegion(r)) || "[]"); } catch { return []; }
}
function writeSavedFor(r: Region, list: SavedPortfolio[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKeyForRegion(r), JSON.stringify(list));
}

/** Merge sample portfolios for the active region into the saved list (idempotent — keyed by id). */
export function seedSamplePortfolios(): SavedPortfolio[] {
  const r = getCurrentRegion();
  const existing = readSavedFor(r);
  const haveIds = new Set(existing.map(s => s.id));
  const samples = SAMPLE_PORTFOLIOS_BY_REGION[r];
  const toAdd = samples.filter(s => !haveIds.has(s.id));
  const next = [...toAdd, ...existing];
  writeSavedFor(r, next);
  return next;
}

export function removeSamplePortfolios(): SavedPortfolio[] {
  const r = getCurrentRegion();
  const existing = readSavedFor(r);
  const sampleIds = new Set(SAMPLE_PORTFOLIOS_BY_REGION[r].map(s => s.id));
  const next = existing.filter(s => !sampleIds.has(s.id) && !s.isSample);
  writeSavedFor(r, next);
  return next;
}
