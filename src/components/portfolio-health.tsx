import { Activity, Globe2, Microscope, TrendingUp, ClipboardCheck } from "lucide-react";
import type { ClientPortfolio, FlatHolding } from "@/lib/analytics-data";
import { portfolioHealth } from "@/lib/portfolio-health";
import { REGION_META, useRegion } from "@/lib/region";

const percent = (n: number) => `${n.toFixed(1)}%`;
const signed = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)} pp`;

export function PortfolioHealth({ portfolio: p, lookthrough }: { portfolio: ClientPortfolio; lookthrough: FlatHolding[] }) {
  const { region } = useRegion();
  const h = portfolioHealth(p, lookthrough);
  const equity = h.allocation.find(a => a.assetClass === "Equity");
  const debt = h.allocation.find(a => a.assetClass === "Fixed Income");
  const cash = h.allocation.find(a => a.assetClass === "Cash");
  const topSector = h.sectors.find(s => !/Mixed|Diversified|Cash/i.test(s.name));
  const topIssuer = h.issuers[0];
  const rateAuthority = { IN: "RBI policy and domestic bond yields", AE: "US Federal Reserve policy and AED interest rates", PH: "BSP policy and Philippine bond yields", SG: "MAS exchange-rate policy and SGD market rates", TH: "Bank of Thailand policy rate and Thai government bond yields" }[region];
  const macro = [
    { factor: "Rates & monetary policy", evidence: `${percent(debt?.actual ?? 0)} fixed income; ${percent(equity?.actual ?? 0)} equity`, mechanism: `${rateAuthority} influence funding costs, valuations and bond prices. Rising yields can hurt longer-duration bonds; falling yields can support them.`, verify: "Policy dates, duration, yield changes and fund NAV returns over the same period." },
    { factor: "Growth & earnings cycle", evidence: `${topSector?.name ?? "Equity"}: ${percent(topSector?.share ?? equity?.actual ?? 0)} look-through exposure`, mechanism: "Stronger demand and earnings revisions can lift exposed companies; slowing activity can weigh on cyclical sectors and credit quality.", verify: "Sector earnings revisions, GDP releases and sector-index returns." },
    { factor: "Inflation & commodities", evidence: h.sectors.slice(0, 3).map(s => `${s.name} ${percent(s.share)}`).join(" · ") || "No sector breakdown", mechanism: "Energy and input-cost changes can improve producer earnings while compressing consumer and industrial margins. Inflation also changes real returns and rate expectations.", verify: "CPI, oil and commodity moves, plus company margin disclosures." },
    { factor: "Currency & global flows", evidence: `${REGION_META[region].currency} reporting currency; foreign-currency exposure unavailable`, mechanism: "Currency moves affect unhedged overseas assets; global capital flows can move local equity valuations. AED's USD peg changes the currency channel for UAE portfolios.", verify: "Holding currencies, hedge ratios, FX returns and institutional flow data." },
  ];
  const micro = [
    { factor: "Asset allocation", evidence: h.allocation.map(a => `${a.assetClass} ${percent(a.actual)} (${signed(a.drift)} vs IPS)`).join(" · "), implication: "Overweights amplify the return of that asset class relative to policy; they help only when that class outperforms.", action: "Compare asset-class returns with IPS weights before rebalancing." },
    { factor: "Security & manager selection", evidence: `${p.holdings.length} positions; largest: ${h.holdings[0]?.security ?? "—"} (${percent(h.holdings[0]?.share ?? 0)})`, implication: "Large positions and fund-manager choices can drive relative performance. Security-level returns are not available, so winners and detractors cannot yet be ranked.", action: "Review fund factsheets, holdings changes and security-level total returns." },
    { factor: "Issuer & sector concentration", evidence: `${topIssuer?.name ?? "No issuer data"} ${percent(topIssuer?.share ?? 0)}; ${topSector?.name ?? "No sector data"} ${percent(topSector?.share ?? 0)}`, implication: "Repeated underlying exposures across funds can magnify company earnings surprises or sector shocks. Look-through data is illustrative.", action: "Inspect fund overlap and company earnings, leverage and governance." },
    { factor: "Fees & implementation", evidence: `${h.fee.toFixed(2)}% weighted annual fee`, implication: "Fees are a recurring cost. This is an annual fee estimate, not a measured YTD detractor; do not subtract it again without knowing whether returns are net of fees.", action: "Compare like-for-like plans and obtain transaction costs and fee basis." },
    { factor: "Cash & liquidity", evidence: `${percent(cash?.actual ?? 0)} cash; ${percent(h.illiquid)} in T+30 / locked positions`, implication: "Cash can dilute returns in rising markets and cushion losses in falling markets. Slow or locked redemptions constrain timely rebalancing.", action: "Check upcoming withdrawals and settlement dates before adjusting positions." },
  ];

  return (
    <div className="space-y-5">
      <section className="border-b border-border pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Activity className="h-5 w-5 text-primary" />Portfolio Health & Performance Drivers</h2>
          <span className="text-xs text-muted-foreground">YTD · Illustrative portfolio data</span>
        </div>
        <p className="mt-2 text-sm"><strong>{p.client}</strong> returned {percent(p.ytdReturn)} against {percent(p.benchmarkReturn)} for {p.benchmark}, {h.alpha >= 0 ? "ahead by" : "behind by"} <span className={h.alpha >= 0 ? "text-positive font-semibold" : "text-negative font-semibold"}>{Math.abs(h.alpha).toFixed(1)} percentage points</span>.</p>
        <p className="mt-2 text-xs text-muted-foreground">Exposure-based explanations below are hypotheses, not verified causes. Dated macro observations, transactions and security-level return history are not connected.</p>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Portfolio YTD", value: percent(p.ytdReturn) },
          { label: "Benchmark YTD", value: percent(p.benchmarkReturn) },
          { label: "Active return", value: signed(h.alpha) },
          { label: "Annual fee estimate", value: `${h.fee.toFixed(2)}%` },
        ].map(m => <div key={m.label} className="border-l-2 border-primary pl-3 py-1"><div className="text-xs text-muted-foreground">{m.label}</div><div className="text-xl font-semibold tabular-nums mt-1">{m.value}</div></div>)}
      </section>

      <section>
        <h3 className="flex items-center gap-2 text-sm font-semibold mb-3"><Globe2 className="h-4 w-4 text-primary" />Macro Factors <span className="text-xs font-normal text-muted-foreground">Potential transmission channels</span></h3>
        <div className="grid md:grid-cols-2 gap-3">
          {macro.map(f => <article key={f.factor} className="border border-border rounded-md p-4 space-y-2">
            <h4 className="font-medium text-sm">{f.factor}</h4>
            <p className="text-xs text-primary">{f.evidence}</p>
            <p className="text-xs leading-relaxed">{f.mechanism}</p>
            <p className="text-xs text-muted-foreground"><strong>Evidence needed:</strong> {f.verify}</p>
          </article>)}
        </div>
      </section>

      <section>
        <h3 className="flex items-center gap-2 text-sm font-semibold mb-3"><Microscope className="h-4 w-4 text-primary" />Micro Factors</h3>
        <div className="overflow-x-auto border-y border-border">
          <table className="w-full min-w-[760px] text-xs text-left">
            <thead className="bg-muted text-muted-foreground"><tr>{["Driver", "Portfolio evidence", "Performance mechanism", "Review priority"].map(t => <th key={t} className="p-3 font-medium">{t}</th>)}</tr></thead>
            <tbody>{micro.map(f => <tr key={f.factor} className="border-t border-border align-top"><td className="p-3 font-medium w-36">{f.factor}</td><td className="p-3 w-64 leading-relaxed">{f.evidence}</td><td className="p-3 leading-relaxed">{f.implication}</td><td className="p-3 leading-relaxed">{f.action}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="grid lg:grid-cols-2 gap-6">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold mb-3"><TrendingUp className="h-4 w-4 text-primary" />Largest Positions to Investigate</h3>
          <table className="w-full text-xs text-left"><thead className="text-muted-foreground border-b border-border"><tr><th className="py-2 font-medium">Security / Scheme</th><th className="py-2 text-right font-medium">Weight</th><th className="py-2 text-right font-medium">Annual fee</th></tr></thead>
            <tbody>{h.holdings.slice(0, 6).map((x, i) => <tr key={`${x.security}-${i}`} className="border-b border-border"><td className="py-2 pr-3">{x.security}</td><td className="text-right tabular-nums whitespace-nowrap">{percent(x.share)}</td><td className="text-right tabular-nums whitespace-nowrap">{x.fee.toFixed(2)}%</td></tr>)}</tbody>
          </table>
        </div>
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold mb-3"><ClipboardCheck className="h-4 w-4 text-primary" />Portfolio Review</h3>
          <ul className="space-y-3 text-xs leading-relaxed">
            <li><strong>Relative performance:</strong> {h.alpha < 0 ? "Investigate the benchmark shortfall using matched-period asset and security returns." : "Check whether the benchmark outperformance comes from repeatable selection or concentrated risk."}</li>
            <li><strong>Allocation:</strong> Review {h.allocation.reduce((a, b) => Math.abs(a.drift) >= Math.abs(b.drift) ? a : b).assetClass.toLowerCase()}, the largest deviation from IPS; confirm suitability before changing weights.</li>
            <li><strong>Liquidity:</strong> Reserve for planned withdrawals before rotating T+30 or locked holdings.</li>
            <li><strong>Validation:</strong> Reconcile the reporting period, benchmark, cashflows and gross/net fee basis. Quantified macro/micro contributions remain unavailable until matched return data is supplied.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}