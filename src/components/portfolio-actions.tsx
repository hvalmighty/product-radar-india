import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Gauge, ListChecks, Scale } from "lucide-react";
import type { ClientPortfolio, FlatHolding } from "@/lib/analytics-data";
import { fmtMoney, useRegion } from "@/lib/region";
import { useModelPortfolios } from "@/hooks/use-model-portfolios";
import { MODEL_DEFAULTS, MODEL_PROFILES, TOLERANCE_PP, modelTargets, type ModelProfile, type RebalanceMode, type TradeAction } from "@/lib/model-rebalance";
import { compareClientToModel, riskAdjustedActions, suggestProfile, type ActionPriority, type RiskMetrics } from "@/lib/portfolio-actions";

const ACTION_STYLE: Record<TradeAction, string> = {
  Buy: "bg-positive/15 text-positive", Sell: "bg-destructive/15 text-destructive", Exit: "bg-destructive text-destructive-foreground", Hold: "bg-secondary text-muted-foreground",
};
const PRIORITY_STYLE: Record<ActionPriority, string> = {
  High: "bg-destructive/15 text-destructive", Medium: "bg-warning/20 text-warning-foreground", Low: "bg-secondary text-muted-foreground",
};
const ROWS_SHOWN = 12;
const pp = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)} pp`;

export function PortfolioActions({ portfolio: p, lookthrough, metrics, allClients }: { portfolio: ClientPortfolio; lookthrough: FlatHolding[]; metrics: RiskMetrics; allClients: boolean }) {
  const { region } = useRegion();
  const { models } = useModelPortfolios();
  const suggested = suggestProfile(p.ipsEquity);
  const [profile, setProfile] = useState<ModelProfile>(suggested);
  const [mode, setMode] = useState<RebalanceMode>("asset-class");
  const [showAll, setShowAll] = useState(false);

  // Portfolio values are held in crore (India) or million (other countries).
  const unit = region === "IN" ? 1e7 : 1e6;
  const cmp = useMemo(() => compareClientToModel(p, models[profile], mode, unit), [p, models, profile, mode, unit]);
  const trades = useMemo(() => cmp.securities.filter(s => s.action !== "Hold").sort((a, b) => b.amount - a.amount), [cmp]);
  const riskActions = useMemo(() => riskAdjustedActions(p, lookthrough, metrics, v => fmtMoney(v * unit)), [p, lookthrough, metrics, unit]);
  const shown = showAll ? trades : trades.slice(0, ROWS_SHOWN);

  const tiles = [
    { label: "Sharpe ratio", value: metrics.sharpe.toFixed(2), hint: `Benchmark ${metrics.benchSharpe.toFixed(2)}`, bad: metrics.sharpe < metrics.benchSharpe },
    { label: "Sortino ratio", value: metrics.sortino.toFixed(2), hint: "Return per unit of downside risk", bad: metrics.sortino < 0 },
    { label: "Information ratio", value: metrics.info.toFixed(2), hint: `Tracking error ${metrics.trackingErr.toFixed(1)}%`, bad: metrics.info < 0 },
    { label: "Beta", value: metrics.beta.toFixed(2), hint: "1.00 = moves with benchmark", bad: metrics.beta > 1.1 },
    { label: "Volatility", value: `${metrics.portVol.toFixed(1)}%`, hint: `Benchmark ${metrics.benchVol.toFixed(1)}%`, bad: metrics.portVol > metrics.benchVol * 1.1 },
  ];

  return (
    <div className="space-y-5">
      <section className="border-b border-border pb-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><ListChecks className="h-5 w-5 text-primary shrink-0" />Portfolio Actions</h2>
        <p className="mt-2 text-sm">
          Corrective actions for <strong>{allClients ? "the combined book of all clients" : p.client}</strong>: first to bring the portfolio in line with a model portfolio, then to improve its risk-adjusted performance.
        </p>
      </section>

      {/* 1. Model portfolio */}
      <section className="bg-card border border-border rounded-lg p-4 space-y-4">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Scale className="h-4 w-4 text-primary shrink-0" />Corrective actions against the model portfolio</h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Pick the model to compare with. Models and their securities are maintained under{" "}
            <Link to="/portfolio" className="underline text-primary">Held-Away Assets</Link>.
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Model portfolio">
          {MODEL_PROFILES.map(m => {
            const t = modelTargets(models[m]);
            return (
              <button
                key={m} type="button" role="radio" aria-checked={profile === m} onClick={() => setProfile(m)}
                className={`text-left rounded-md border p-3 transition-colors ${profile === m ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{m}</span>
                  {m === suggested && <span className="text-[10px] rounded px-1.5 py-0.5 bg-secondary text-muted-foreground whitespace-nowrap">Closest to client policy</span>}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">{MODEL_DEFAULTS[m].description}</div>
                <div className="text-[11px] mt-1 tabular-nums">Equity {t.Equity.toFixed(0)}% · Debt {t.Debt.toFixed(0)}% · Gold {t["Gold & Alternates"].toFixed(0)}% · Cash {t.Cash.toFixed(0)}%</div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">Method:</span>
          {([["asset-class", "Fix the asset mix, keep holdings"], ["securities", "Move to the exact model securities"]] as const).map(([k, label]) => (
            <button
              key={k} type="button" aria-pressed={mode === k} onClick={() => { setMode(k); setShowAll(false); }}
              className={`rounded-md border px-2.5 py-1 ${mode === k ? "bg-primary text-primary-foreground border-primary" : "border-border bg-card hover:bg-muted"}`}
            >{label}</button>
          ))}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "Portfolio value", value: fmtMoney(cmp.total) },
            { label: "Away from model", value: `${cmp.driftPct.toFixed(1)}%` },
            { label: "To sell", value: fmtMoney(cmp.sellTotal) },
            { label: "To buy", value: fmtMoney(cmp.buyTotal) },
          ].map(k => (
            <div key={k.label} className="border-l-2 border-primary pl-3 py-1">
              <div className="text-xs text-muted-foreground">{k.label}</div>
              <div className="text-lg font-semibold tabular-nums mt-1">{k.value}</div>
            </div>
          ))}
        </div>

        <div className={`flex items-start gap-2 rounded-md border p-3 text-xs ${cmp.needsRebalance ? "border-warning/50 bg-warning/10" : "border-positive/40 bg-positive/10"}`}>
          {cmp.needsRebalance ? <AlertTriangle className="h-4 w-4 shrink-0 text-warning-foreground" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-positive" />}
          <span>
            {cmp.needsRebalance
              ? `Rebalancing needed to match the ${profile} model: ${trades.length} trade${trades.length === 1 ? "" : "s"}, turning over ${cmp.turnoverPct.toFixed(1)}% of the portfolio.`
              : `The portfolio is in line with the ${profile} model (every asset class within ${TOLERANCE_PP} percentage points). No trades needed.`}
          </span>
        </div>

        <div>
          <h4 className="text-xs font-semibold mb-2">Deviation by asset class</h4>
          <div className="overflow-x-auto border-y border-border">
            <table className="w-full min-w-[560px] text-xs">
              <thead className="bg-muted text-muted-foreground">
                <tr><th className="p-2 text-left font-medium">Asset class</th><th className="p-2 text-right font-medium">Current</th><th className="p-2 text-right font-medium">Model</th><th className="p-2 text-right font-medium">Deviation</th><th className="p-2 text-left font-medium">Corrective action</th></tr>
              </thead>
              <tbody>
                {cmp.rows.map(r => (
                  <tr key={r.assetClass} className="border-t border-border">
                    <td className="p-2 font-medium">{r.assetClass}</td>
                    <td className="p-2 text-right tabular-nums">{r.currentPct.toFixed(1)}%</td>
                    <td className="p-2 text-right tabular-nums">{r.targetPct.toFixed(1)}%</td>
                    <td className={`p-2 text-right tabular-nums ${r.status === "In line" ? "" : r.deviationPp > 0 ? "text-negative" : "text-warning-foreground"}`}>{pp(r.deviationPp)}</td>
                    <td className="p-2">
                      {r.status === "In line" ? <span className="text-muted-foreground">In line — no action</span>
                        : r.status === "Overweight" ? <>Reduce by <span className="font-medium tabular-nums">{fmtMoney((r.deviationPp / 100) * cmp.total)}</span></>
                        : <>Add <span className="font-medium tabular-nums">{fmtMoney((-r.deviationPp / 100) * cmp.total)}</span></>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-semibold mb-2">Trades to make</h4>
          <div className="overflow-x-auto border-y border-border">
            <table className="w-full min-w-[640px] text-xs">
              <thead className="bg-muted text-muted-foreground">
                <tr><th className="p-2 text-left font-medium">Security</th><th className="p-2 text-left font-medium">Asset class</th><th className="p-2 text-right font-medium">Current</th><th className="p-2 text-right font-medium">Model</th><th className="p-2 text-left font-medium">Action</th><th className="p-2 text-right font-medium">Amount</th></tr>
              </thead>
              <tbody>
                {shown.map(s => (
                  <tr key={s.key} className="border-t border-border">
                    <td className="p-2">{s.name}{!s.inModel && <span className="ml-1.5 text-[10px] text-muted-foreground">not in model</span>}</td>
                    <td className="p-2 text-muted-foreground">{s.assetClass}</td>
                    <td className="p-2 text-right tabular-nums">{s.currentPct.toFixed(1)}%</td>
                    <td className="p-2 text-right tabular-nums">{s.targetPct.toFixed(1)}%</td>
                    <td className="p-2"><span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${ACTION_STYLE[s.action]}`}>{s.action}</span></td>
                    <td className="p-2 text-right tabular-nums font-medium">{fmtMoney(s.amount)}</td>
                  </tr>
                ))}
                {trades.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">No trades needed.</td></tr>}
              </tbody>
            </table>
          </div>
          {trades.length > ROWS_SHOWN && (
            <button type="button" onClick={() => setShowAll(v => !v)} className="mt-2 text-xs text-primary underline">
              {showAll ? "Show fewer trades" : `Show all ${trades.length} trades`}
            </button>
          )}
        </div>
      </section>

      {/* 2. Risk-adjusted performance */}
      <section className="bg-card border border-border rounded-lg p-4 space-y-4">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Gauge className="h-4 w-4 text-primary shrink-0" />Corrective actions to improve risk-adjusted performance</h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">Based on the ratios in Risk-Adjusted Ratios and on the portfolio's concentration, cost and liquidity.</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {tiles.map(t => (
            <div key={t.label} className="border border-border rounded-md p-3">
              <div className="text-[11px] text-muted-foreground">{t.label}</div>
              <div className={`text-lg font-semibold tabular-nums mt-0.5 ${t.bad ? "text-negative" : ""}`}>{t.value}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{t.hint}</div>
            </div>
          ))}
        </div>

        {riskActions.length === 0 ? (
          <div className="flex items-start gap-2 rounded-md border border-positive/40 bg-positive/10 p-3 text-xs">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-positive" />
            <span>No corrective action needed: return per unit of risk is at or above the benchmark and concentration, cost and liquidity are within limits.</span>
          </div>
        ) : (
          <ol className="space-y-2">
            {riskActions.map((a, i) => (
              <li key={a.id} className="border border-border rounded-md p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <h4 className="text-sm font-medium min-w-0">{i + 1}. {a.title}</h4>
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${PRIORITY_STYLE[a.priority]}`}>{a.priority} priority</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">{a.finding}</p>
                <p className="text-xs mt-1.5"><strong>Action:</strong> {a.action}</p>
                <p className="text-[11px] text-primary mt-1.5">Improves: {a.improves}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <p className="text-[11px] text-muted-foreground">
        Illustrative portfolio data. Risk ratios are modelled, not measured from the client's transaction history, and trade amounts ignore taxes, exit loads and lock-ins. Confirm suitability with the client before acting.
      </p>
    </div>
  );
}
