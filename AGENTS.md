# Architecture
- Portfolio analytics views consume one client-scoped context; keep business analytics unfiltered so a client selection cannot alter firm-wide reporting.
- Portfolio health derives exposures from holdings and labels economic drivers as hypotheses; do not manufacture historical returns or causal attribution from exposure data.
- Each market region (IN, AE, PH, SG, TH) has its own dataset entry in every Record<Region, …> registry and its own onboarding component when its KYC rules differ; adding a region means extending all of them so no page falls back to another country's data.
- Thai KYC validation rules (ID checksum, suitability bands, SEC investor tiers) live in src/lib/thai-kyc.ts with tests, so the onboarding UI stays free of rule logic.
- Held-away comparison rules (asset-class bucketing, holding-to-model matching, rebalance trades) live in src/lib/model-rebalance.ts with tests; models are lists of securities with weights and asset-class targets are derived from them, so there is one source of truth.
- External holdings files are converted to the CAS parser's PortfolioParseResult shape in src/lib/holdings-spreadsheet.ts, so every held-away view works on either source.

- Saved uploads live in Lovable Cloud; server functions scope every read/write/delete by a server-issued HTTP-only capability digest and region, with direct table access denied, because portfolios are private and this app has no advisor accounts.
- Saved portfolio lists share useSavedPortfolios across Held-Away Assets, Reports and Tax; legacy browser records remain readable but new uploads never persist in browser storage.
- Family report member grouping and shares live in src/lib/family-split.ts with tests; the report renders one member or the consolidated family by scoping the portfolios passed to ReportView, so every section stays consistent in both views.
- Portfolio Actions rules (client-vs-model comparison, risk-adjusted action thresholds) live in src/lib/portfolio-actions.ts with tests and reuse compareToModel; house models load through useModelPortfolios so Held-Away Assets and Analytics always share the same models.
