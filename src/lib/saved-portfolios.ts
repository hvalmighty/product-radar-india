import { z } from "zod";

export const portfolioRegionSchema = z.enum(["IN", "AE", "PH", "SG", "TH"]);
const sourceSchema = z.enum(["NSDL", "CDSL", "DFM", "ADX", "DFM/ADX Custodian", "PSE", "PSE Custodian", "SGX", "SGX Custodian", "SET", "ThaiBMA", "TSD Custodian", "Spreadsheet"]);
export const portfolioDataSchema = z.object({
  source: z.union([sourceSchema, z.literal("Unknown")]),
  investor: z.string().max(500).optional(), pan: z.string().max(100).optional(), asOf: z.string().max(100).optional(),
  totalValue: z.number().finite().nonnegative(), rawTextLength: z.number().finite().nonnegative(),
  holdings: z.array(z.object({
    isin: z.string().max(100), name: z.string().max(1000),
    type: z.enum(["Equity", "Mutual Fund", "Bond", "ETF", "Other"]),
    quantity: z.number().finite().nonnegative(), price: z.number().finite().nonnegative(), value: z.number().finite().nonnegative(),
    source: sourceSchema, productCategory: z.string().max(200).optional(),
  })).min(1, "Import at least one holding before saving.").max(10000),
});
export const savePortfolioSchema = z.object({ region: portfolioRegionSchema, name: z.string().trim().min(1).max(80), data: portfolioDataSchema });
export const deletePortfolioSchema = z.object({ region: portfolioRegionSchema, id: z.string().uuid() });
