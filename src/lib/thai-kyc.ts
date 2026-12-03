// Thailand KYC rules used by the Thai onboarding journey.

/** Thai national ID: 13 digits, last digit is a mod-11 checksum of the first 12. */
export function isValidThaiId(raw: string): boolean {
  const id = raw.replace(/[\s-]/g, "");
  if (!/^\d{13}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(id[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(id[12]);
}

/** Laser code on the back of the Thai ID card, e.g. JT1-1234567-89. */
export function isValidLaserCode(raw: string): boolean {
  return /^[A-Z]{2}\d{10}$/.test(raw.replace(/[\s-]/g, "").toUpperCase());
}

/** Thai mobile: 10 digits starting 06, 08 or 09. */
export function isValidThaiMobile(raw: string): boolean {
  return /^0[689]\d{8}$/.test(raw.replace(/[\s-]/g, ""));
}

/**
 * SEC Thailand suitability test: total score of the questionnaire → risk level 1–5.
 * Bands follow the standard SEC form: <15, 15–21, 22–29, 30–36, 37+.
 */
export function suitabilityLevel(score: number): 1 | 2 | 3 | 4 | 5 {
  if (score < 15) return 1;
  if (score <= 21) return 2;
  if (score <= 29) return 3;
  if (score <= 36) return 4;
  return 5;
}

export const SUITABILITY_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Low risk",
  2: "Moderate-low risk",
  3: "Moderate-high risk",
  4: "High risk",
  5: "Very high risk",
};

/**
 * SEC investor type by net assets (excluding primary residence) or annual income, in THB.
 * UHNW: net assets ≥ 70M or income ≥ 10M; HNW: net assets ≥ 30M or income ≥ 3M.
 */
export function thaiInvestorType(netAssetsThb: number, incomeThb: number): "UHNW" | "HNW" | "Retail" {
  if (netAssetsThb >= 70_000_000 || incomeThb >= 10_000_000) return "UHNW";
  if (netAssetsThb >= 30_000_000 || incomeThb >= 3_000_000) return "HNW";
  return "Retail";
}
