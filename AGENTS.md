# Architecture
- Portfolio analytics views consume one client-scoped context; keep business analytics unfiltered so a client selection cannot alter firm-wide reporting.
- Portfolio health derives exposures from holdings and labels economic drivers as hypotheses; do not manufacture historical returns or causal attribution from exposure data.
- Each market region (IN, AE, PH, SG, TH) has its own dataset entry in every Record<Region, …> registry and its own onboarding component when its KYC rules differ; adding a region means extending all of them so no page falls back to another country's data.
- Thai KYC validation rules (ID checksum, suitability bands, SEC investor tiers) live in src/lib/thai-kyc.ts with tests, so the onboarding UI stays free of rule logic.
