import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Download, Minus, Pencil, Plus, RotateCcw, Scale, Search, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { PortfolioParseResult } from "@/lib/ecas-parser";
import { fmtMoney, useRegion, type Region } from "@/lib/region";
import { mutualFunds, equityStocks, bonds } from "@/lib/research-data";
import {
  ASSET_CLASSES, MODEL_DEFAULTS, MODEL_PROFILES, SINGLE_HOLDING_CAP_PCT, TOLERANCE_PP, compareToModel, modelTargets,
  type AssetClass, type ModelLine, type ModelProfile, type ModelSlot, type RebalanceMode, type TradeAction,
} from "@/lib/model-rebalance";

type Models = Record<ModelProfile, ModelLine[]>;
type CatalogItem = { name: string; assetClass: AssetClass; kind: string; sub: string };

const CLASS_COLORS: Record<AssetClass, string> = { Equity: "bg-mf", Debt: "bg-fd", "Gold & Alternates": "bg-ins", Cash: "bg-positive" };
const storageKey = (r: Region) => `mpower.modelPortfolios.v1.${r}`;

/** Securities of the active region's screener that can be put in a model. */
function buildCatalog(): CatalogItem[] {
  const fundClass = (f: { assetClass: string; subCategory: string }): AssetClass =>
    f.assetClass === "Commodity" ? "Gold & Alternates"
      : f.assetClass === "Debt" ? (/liquid|money market|overnight/i.test(f.subCategory) ? "Cash" : "Debt")
      : "Equity";
  return [
    ...mutualFunds.map(f => ({ name: f.name, assetClass: fundClass(f), kind: "Fund", sub: f.subCategory })),
    ...equityStocks.map(s => ({ name: s.name, assetClass: "Equity" as const, kind: "Stock", sub: s.sector })),
    ...bonds.map(b => ({ name: b.name, assetClass: "Debt" as const, kind: "Bond", sub: b.bondType })),
  ];
}

const SLOT_MATCH: Record<string, RegExp> = {
  "Large-cap index fund": /index|large/i, "Flexi-cap fund": /flexi|multi/i, "Mid-cap fund": /mid/i, "Small-cap fund": /small/i,
  "Corporate bond fund": /corporate|credit|bond/i, "Gilt fund": /gilt|gov/i, "Gold ETF": /gold/i, "Liquid fund": /liquid|money market/i,
};

/** Default models: each slot is filled with the best-rated matching fund of the region, or left as a generic line. */
function defaultModels(): Models {
  const funds = [...mutualFunds].sort((a, b) => b.rating - a.rating || b.returns3y - a.returns3y);
  const fill = (slots: ModelSlot[], profile: string): ModelLine[] => {
    const used = new Set<string>();
    return slots.map((s, i) => {
      const re = SLOT_MATCH[s.label];
      const pick = re ? funds.find(f => re.test(f.subCategory) && !used.has(f.name)) : undefined;
      if (pick) used.add(pick.name);
      return { id: `${profile}-${i}`, name: pick?.name ?? s.label, assetClass: s.assetClass, weight: s.weight };
    });
  };
  return {
    Conservative: fill(MODEL_DEFAULTS.Conservative.slots, "c"),
    Moderate: fill(MODEL_DEFAULTS.Moderate.slots, "m"),
    Aggressive: fill(MODEL_DEFAULTS.Aggressive.slots, "a"),
  };
}

const ACTION_STYLE: Record<TradeAction, string> = {
  Buy: "bg-positive/15 text-positive", Sell: "bg-destructive/15 text-destructive", Exit: "bg-destructive text-destructive-foreground", Hold: "bg-secondary text-muted-foreground",
};

export function ModelComparison({ result }: { result: PortfolioParseResult }) {
  const { region } = useRegion();
  const [profile, setProfile] = useState<ModelProfile>("Moderate");
  const [mode, setMode] = useState<RebalanceMode>("securities");
  const [models, setModels] = useState<Models>(() => defaultModels());
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState("");

  // Saved models are per region; loaded after mount because they live in the browser.
  useEffect(() => {
    let next = defaultModels();
    try {
      const raw = localStorage.getItem(storageKey(region));
      if (raw) next = { ...next, ...(JSON.parse(raw) as Partial<Models>) };
    } catch { /* keep defaults */ }
    setModels(next);
  }, [region]);

  function updateLines(fn: (lines: ModelLine[]) => ModelLine[]) {
    setModels(prev => {
      const next = { ...prev, [profile]: fn(prev[profile]) };
      try { localStorage.setItem(storageKey(region), JSON.stringify(next)); } catch { /* noop */ }
      return next;
    });
  }
  const addLine = (name: string, assetClass: AssetClass) => {
    updateLines(ls => [...ls, { id: `${Date.now()}-${ls.length}`, name, assetClass, weight: 0 }]);
    setSearch("");
  };

  const lines = models[profile];
  const weightSum = lines.reduce((s, l) => s + (Number.isFinite(l.weight) ? l.weight : 0), 0);
  const cmp = useMemo(() => compareToModel(result.holdings, lines, mode), [result, lines, mode]);
  const catalog = useMemo(() => buildCatalog(), [region]); // eslint-disable-line react-hooks/exhaustive-deps
  const hits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    return catalog.filter(c => c.name.toLowerCase().includes(q) && !lines.some(l => l.name === c.name)).slice(0, 8);
  }, [search, catalog, lines]);

  const trades = cmp.securities.filter(s => s.action !== "Hold");
  const sells = trades.filter(s => s.action !== "Buy").sort((a, b) => b.amount - a.amount);
  const buys = trades.filter(s => s.action === "Buy").sort((a, b) => b.amount - a.amount);

  function exportPlan() {
    const q = (s: string) => `"${s.replace(/"/g, "'")}"`;
    const rows = [["Security", "ISIN", "Asset class", "In model", "Current %", "Model %", "Deviation (pp)", "Action", "Amount", "Units"]];
    for (const s of cmp.securities) rows.push([q(s.name), s.isin ?? "", s.assetClass, s.inModel ? "Yes" : "No", s.currentPct.toFixed(2), s.targetPct.toFixed(2), s.deviationPp.toFixed(2), s.action, s.amount.toFixed(0), s.units ? s.units.toFixed(3) : ""]);
    const url = URL.createObjectURL(new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `rebalance-${profile.toLowerCase()}-${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="border border-border rounded-md bg-surface" data-testid="model-comparison">
      <div className="px-4 py-2.5 border-b border-border flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <Scale className="w-3.5 h-3.5" /> Compare with model portfolio & rebalance
        <button onClick={exportPlan} className="ml-auto normal-case tracking-normal text-[11px] inline-flex items-center gap-1.5 px-2.5 py-1 border border-border rounded-sm hover:bg-secondary">
          <Download className="w-3 h-3" /> Rebalancing plan (CSV)
        </button>
      </div>

      <div className="p-4 space-y-5">
        {/* Model picker */}
        <div className="grid sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Model portfolio">
          {MODEL_PROFILES.map(p => {
            const t = modelTargets(models[p]);
            return (
              <button key={p} role="radio" aria-checked={profile === p} onClick={() => setProfile(p)}
                className={`text-left p-3 border rounded-md transition-colors ${profile === p ? "border-primary bg-primary/10" : "border-border hover:bg-secondary/50"}`}>
                <div className="text-sm font-semibold">{p}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{MODEL_DEFAULTS[p].description}</div>
                <div className="text-[10px] mono-num text-muted-foreground mt-1.5">
                  {ASSET_CLASSES.map(c => `${c.split(" ")[0]} ${t[c].toFixed(0)}%`).join(" · ")} · {models[p].length} securities
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-muted-foreground">Rebalance by</span>
          <div className="inline-flex border border-border rounded-sm overflow-hidden" role="radiogroup" aria-label="Rebalance method">
            {([["securities", "Exact model securities"], ["asset-class", "Asset-class mix only"]] as const).map(([m, label]) => (
              <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                className={`px-3 py-1.5 ${mode === m ? "bg-foreground text-background" : "hover:bg-secondary"}`}>{label}</button>
            ))}
          </div>
          <span className="text-[11px] text-muted-foreground">
            {mode === "securities"
              ? "Moves the prospect into the model's securities at their weights and exits everything else."
              : "Keeps existing holdings, trims overweight asset classes and buys model securities for the shortfall."}
          </span>
          <button onClick={() => setEditing(e => !e)} className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-border rounded-sm hover:bg-secondary">
            <Pencil className="w-3 h-3" /> {editing ? "Done editing" : `Edit ${profile} model`}
          </button>
        </div>

        {/* Model editor */}
        {editing && (
          <div className="border border-border rounded-md" data-testid="model-editor">
            <div className="px-3 py-2 border-b border-border flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold">{profile} model — securities and target weights</span>
              <span className={`mono-num px-1.5 py-0.5 rounded-sm ${Math.abs(weightSum - 100) < 0.01 ? "bg-positive/15 text-positive" : "bg-warning/20 text-foreground"}`}>
                Total {weightSum.toFixed(1)}%
              </span>
              {Math.abs(weightSum - 100) >= 0.01 && <span className="text-[11px] text-muted-foreground">Weights should add up to 100%; until then they are scaled proportionally.</span>}
              <button onClick={() => updateLines(() => defaultModels()[profile])} className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
                <RotateCcw className="w-3 h-3" /> Reset to default
              </button>
            </div>
            <table className="w-full text-xs">
              <thead className="bg-secondary/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr><th className="text-left px-3 py-1.5">Security</th><th className="text-left px-3 py-1.5 w-28">ISIN (optional)</th><th className="text-left px-3 py-1.5 w-40">Asset class</th><th className="text-right px-3 py-1.5 w-24">Weight %</th><th className="w-8" /></tr>
              </thead>
              <tbody>
                {lines.map(l => (
                  <tr key={l.id} className="border-t border-border/50">
                    <td className="px-3 py-1">
                      <input aria-label="Security name" value={l.name} onChange={e => updateLines(ls => ls.map(x => x.id === l.id ? { ...x, name: e.target.value } : x))}
                        className="w-full bg-transparent px-1 py-1 border border-transparent hover:border-border focus:border-foreground/50 rounded-sm focus:outline-hidden" />
                    </td>
                    <td className="px-3 py-1">
                      <input aria-label={`ISIN for ${l.name}`} value={l.isin ?? ""} placeholder="—"
                        onChange={e => updateLines(ls => ls.map(x => { if (x.id !== l.id) return x; const { isin: _drop, ...rest } = x; const v = e.target.value.trim().toUpperCase(); return v ? { ...rest, isin: v } : rest; }))}
                        className="w-full bg-transparent px-1 py-1 border border-transparent hover:border-border focus:border-foreground/50 rounded-sm focus:outline-hidden mono-num" />
                    </td>
                    <td className="px-3 py-1">
                      <select aria-label={`Asset class for ${l.name}`} value={l.assetClass} onChange={e => updateLines(ls => ls.map(x => x.id === l.id ? { ...x, assetClass: e.target.value as AssetClass } : x))}
                        className="w-full bg-background border border-border rounded-sm px-1 py-1">
                        {ASSET_CLASSES.map(c => <option key={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-1">
                      <input aria-label={`Weight for ${l.name}`} type="number" min={0} max={100} step={0.5} value={Number.isFinite(l.weight) ? l.weight : 0}
                        onChange={e => updateLines(ls => ls.map(x => x.id === l.id ? { ...x, weight: Math.max(0, parseFloat(e.target.value) || 0) } : x))}
                        className="w-full text-right bg-background border border-border rounded-sm px-1 py-1 mono-num" />
                    </td>
                    <td className="pr-2 text-right">
                      <button aria-label={`Remove ${l.name}`} onClick={() => updateLines(ls => ls.filter(x => x.id !== l.id))} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
                {lines.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-muted-foreground">No securities yet — add some below.</td></tr>}
              </tbody>
            </table>
            <div className="p-3 border-t border-border">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-2 py-1.5 border border-border rounded-sm bg-background flex-1 max-w-md">
                  <Search className="w-3.5 h-3.5 text-muted-foreground" />
                  <input aria-label="Add security to model" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search funds, stocks and bonds, or type any security name"
                    className="bg-transparent text-xs flex-1 focus:outline-hidden" />
                </div>
                <button disabled={search.trim().length < 2} onClick={() => addLine(search.trim(), "Equity")}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-border rounded-sm hover:bg-secondary disabled:opacity-50">
                  <Plus className="w-3 h-3" /> Add as typed
                </button>
              </div>
              {hits.length > 0 && (
                <ul className="mt-2 border border-border rounded-sm divide-y divide-border/50 max-w-2xl">
                  {hits.map(c => (
                    <li key={c.kind + c.name}>
                      <button onClick={() => addLine(c.name, c.assetClass)} className="w-full text-left px-3 py-1.5 text-xs hover:bg-secondary/60 flex items-center gap-2">
                        <Plus className="w-3 h-3 text-muted-foreground shrink-0" />
                        <span className="font-medium truncate">{c.name}</span>
                        <span className="ml-auto text-[10px] text-muted-foreground shrink-0">{c.kind} · {c.sub} · {c.assetClass}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi label="Prospect portfolio" value={fmtMoney(cmp.total)} sub={`${result.holdings.length} holdings`} />
          <Kpi label="Away from model" value={`${cmp.driftPct.toFixed(1)}%`} sub="of value in the wrong asset class" />
          <Kpi label="To sell" value={fmtMoney(cmp.sellTotal)} sub={`${cmp.turnoverPct.toFixed(1)}% turnover · ${sells.length} trades`} />
          <Kpi label="To buy" value={fmtMoney(cmp.buyTotal)} sub={`${buys.length} trades`} />
        </div>

        <div className={`flex items-start gap-2 p-3 rounded-md text-xs border ${cmp.needsRebalance ? "border-warning/50 bg-warning/10" : "border-positive/40 bg-positive/10"}`}>
          {cmp.needsRebalance ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0 text-positive" />}
          <span>
            {cmp.needsRebalance
              ? `Rebalancing needed to reach the ${profile} model: sell ${fmtMoney(cmp.sellTotal)} and reinvest ${fmtMoney(cmp.buyTotal)}.`
              : `This portfolio is already in line with the ${profile} model — no trades needed.`}
          </span>
        </div>

        {/* Asset-class deviation */}
        <div>
          <h3 className="text-xs font-semibold mb-2">Deviation by asset class <span className="font-normal text-muted-foreground">· in line within ±{TOLERANCE_PP} percentage points</span></h3>
          <div className="overflow-auto border border-border rounded-sm">
            <table className="w-full text-xs">
              <thead className="bg-secondary/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="text-left px-3 py-2">Asset class</th><th className="text-left px-3 py-2 w-[30%]">Prospect vs model</th>
                  <th className="text-right px-3 py-2">Prospect</th><th className="text-right px-3 py-2">Model</th>
                  <th className="text-right px-3 py-2">Deviation</th><th className="text-right px-3 py-2">Amount off</th><th className="text-left px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {cmp.rows.map(r => (
                  <tr key={r.assetClass} className="border-t border-border/50">
                    <td className="px-3 py-2 font-medium"><span className={`inline-block w-2 h-2 rounded-full mr-2 ${CLASS_COLORS[r.assetClass]}`} />{r.assetClass}</td>
                    <td className="px-3 py-2">
                      <div className="relative h-3 bg-secondary rounded-sm">
                        <div className={`absolute inset-y-0 left-0 rounded-sm ${CLASS_COLORS[r.assetClass]}`} style={{ width: `${Math.min(100, r.currentPct)}%` }} />
                        <div className="absolute -inset-y-0.5 w-0.5 bg-foreground" style={{ left: `${Math.min(100, r.targetPct)}%` }} title={`Model ${r.targetPct.toFixed(1)}%`} />
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right mono-num">{r.currentPct.toFixed(1)}%</td>
                    <td className="px-3 py-2 text-right mono-num">{r.targetPct.toFixed(1)}%</td>
                    <td className={`px-3 py-2 text-right mono-num font-medium ${r.status === "In line" ? "text-muted-foreground" : r.deviationPp > 0 ? "text-destructive" : "text-positive"}`}>
                      {r.deviationPp > 0 ? "+" : "−"}{Math.abs(r.deviationPp).toFixed(1)} pp
                    </td>
                    <td className="px-3 py-2 text-right mono-num">{fmtMoney(Math.abs(r.deviationPp / 100) * cmp.total)}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-medium ${r.status === "In line" ? "bg-secondary text-muted-foreground" : r.status === "Overweight" ? "bg-destructive/15 text-destructive" : "bg-positive/15 text-positive"}`}>
                        {r.status === "Overweight" ? <ArrowUpRight className="w-3 h-3" /> : r.status === "Underweight" ? <ArrowDownRight className="w-3 h-3" /> : <Minus className="w-3 h-3" />}{r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Security-level deviation and action */}
        <div>
          <h3 className="text-xs font-semibold mb-2">Deviation and action by security</h3>
          <div className="overflow-auto border border-border rounded-sm max-h-[520px]">
            <table className="w-full text-xs" data-testid="security-actions">
              <thead className="bg-secondary text-[10px] uppercase tracking-wider text-muted-foreground sticky top-0">
                <tr>
                  <th className="text-left px-3 py-2">Security</th><th className="text-left px-3 py-2">Asset class</th>
                  <th className="text-right px-3 py-2">Prospect</th><th className="text-right px-3 py-2">Model</th><th className="text-right px-3 py-2">Deviation</th>
                  <th className="text-left px-3 py-2">Action</th><th className="text-right px-3 py-2">Amount</th><th className="text-right px-3 py-2">Units</th>
                </tr>
              </thead>
              <tbody>
                {[...cmp.securities].sort((a, b) => b.amount - a.amount || b.currentValue - a.currentValue).map(s => (
                  <tr key={s.key} className="border-t border-border/50 hover:bg-secondary/30">
                    <td className="px-3 py-2 max-w-[320px]">
                      <div className="font-medium truncate">{s.name}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {s.inModel ? (s.currentValue > 0 ? "In model · already held" : "In model · not held") : "Not in model"}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{s.assetClass}</td>
                    <td className="px-3 py-2 text-right mono-num">{s.currentPct.toFixed(1)}%</td>
                    <td className="px-3 py-2 text-right mono-num">{s.targetPct.toFixed(1)}%</td>
                    <td className={`px-3 py-2 text-right mono-num ${Math.abs(s.deviationPp) < 0.05 ? "text-muted-foreground" : s.deviationPp > 0 ? "text-destructive" : "text-positive"}`}>
                      {s.deviationPp > 0 ? "+" : "−"}{Math.abs(s.deviationPp).toFixed(1)} pp
                    </td>
                    <td className="px-3 py-2"><span className={`px-1.5 py-0.5 rounded-sm text-[10px] font-semibold ${ACTION_STYLE[s.action]}`}>{s.action}</span></td>
                    <td className="px-3 py-2 text-right mono-num font-medium">{s.amount > 0 ? fmtMoney(s.amount) : "—"}</td>
                    <td className="px-3 py-2 text-right mono-num text-muted-foreground">{s.units > 0 ? s.units.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"}</td>
                  </tr>
                ))}
                {cmp.securities.length === 0 && <tr><td colSpan={8} className="text-center text-muted-foreground py-6">Add securities to the model to see actions.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {cmp.concentrated.length > 0 && (
          <div className="text-[11px] text-muted-foreground">
            <strong className="text-foreground">Concentration:</strong> {cmp.concentrated.length} holding{cmp.concentrated.length > 1 ? "s are" : " is"} above {SINGLE_HOLDING_CAP_PCT}% of the portfolio today — {cmp.concentrated.slice(0, 4).map(c => `${c.name} (${c.pct.toFixed(1)}%)`).join(", ")}.
          </div>
        )}
        <p className="text-[11px] text-muted-foreground">
          Indicative plan from the uploaded values. Holdings are matched to model securities by ISIN, then by name. Amounts are before taxes, exit loads and transaction costs; hybrid funds are split between equity and debt by their category.
        </p>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="border border-border rounded-md p-3">
      <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold mono-num mt-0.5">{value}</div>
      <div className="text-[11px] text-muted-foreground">{sub}</div>
    </div>
  );
}
