import { createFileRoute, Link } from "@tanstack/react-router";
import { createContext, useContext, Fragment, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select as ClientSelect, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { PortfolioHealth } from "@/components/portfolio-health";
import { PortfolioActions } from "@/components/portfolio-actions";
import { ALL_CLIENTS_ID, scopePortfolioData } from "@/lib/portfolio-health";
import {
  ArrowLeft, BarChart3, TrendingUp, TrendingDown, Users, Briefcase, Wallet, Target,
  Award, AlertCircle, Activity, IndianRupee, ArrowUpRight, ArrowDownRight,
  Search, AlertTriangle, ChevronRight, ChevronDown, PieChart as PieIcon, Layers,
  Filter, RefreshCw, Download, Settings2, Table as TableIcon, BarChart2,
  LineChart as LineIcon, Droplet, Shield, Percent,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, LineChart, Line,
  PieChart, Pie, Cell, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
  Treemap, ScatterChart, Scatter, ZAxis,
} from "recharts";
import { REGION_META, getCurrentRegion, useRegion as useRegionReactive } from "@/lib/region";
import {
  MONTHS, SEGMENTS, CHANNELS,
  RM_INFO, REGIONS, PRODUCTS,
  businessFacts, clientPortfolios, flatHoldings, lookthroughHoldings,
  getQuickFilters,
  type BProduct, type BRegion, type BSegment, type BChannel, type BRm,
  type BFact, type Holding, type ClientPortfolio, type FlatHolding,
} from "@/lib/analytics-data";
export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics · mPower Wealth" },
      { property: "og:title", content: "Analytics · mPower Wealth" },
      { property: "og:description", content: "Client-scoped portfolio analytics and health insights covering macro and micro performance factors." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "description", content: "Configurable, pivotable analytics for wealth-management CXOs and portfolio managers — dissect business KPIs and portfolio health across any dimension." },
    ],
  }),
  component: AnalyticsPage,
});

// ============================================================
// helpers
// ============================================================
function fmtCr(n: number) {
  const m = REGION_META[getCurrentRegion()];
  const u = m.code === "IN" ? "Cr" : "M";
  return `${m.symbol}${n.toFixed(n >= 100 ? 0 : 1)} ${u}`;
}
function fmtCrShort(n: number) {
  const m = REGION_META[getCurrentRegion()];
  const u = m.code === "IN" ? "Cr" : "M";
  const big = m.code === "IN" ? "K Cr" : "B";
  return n >= 1000 ? `${m.symbol}${(n / 1000).toFixed(2)} ${big}` : `${m.symbol}${n.toFixed(0)} ${u}`;
}
function pct(n: number, d = 1) { return `${n >= 0 ? "+" : ""}${n.toFixed(d)}%`; }
function clsPct(n: number) { return n >= 0 ? "text-positive" : "text-negative"; }
function classNames(...a: (string | false | undefined)[]) { return a.filter(Boolean).join(" "); }

const COLORS = ["#6366f1","#10b981","#f59e0b","#ef4444","#8b5cf6","#06b6d4","#ec4899","#84cc16","#f97316","#14b8a6","#a855f7","#eab308"];

// Region-aware datasets (RM_INFO, businessFacts, clientPortfolios, etc.)
// live in @/lib/analytics-data and switch automatically with the active region.

// ============================================================
// Page
// ============================================================
function AnalyticsPage() {
  // Subscribe to region changes so the formatter helpers re-render with the right currency/unit,
  // and so child components remount with the new region's dataset.
  const { region } = useRegionReactive();
  const [tab, setTab] = useState<"business" | "portfolio">("business");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 bg-card border-b border-border">
        <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="p-2 rounded-md hover:bg-muted">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base sm:text-lg font-semibold flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" /> Analytics Studio
              </h1>
              <p className="text-[11px] text-muted-foreground">
                {tab === "business"
                  ? "Configurable business cockpit — pivot AUM / Revenue / Flows by any dimension"
                  : "Portfolio health studio — drift, concentration, liquidity, fee leakage & drilldown"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex rounded-md border border-border overflow-hidden">
              <button
                onClick={() => setTab("business")}
                className={`px-3 py-1 text-[11px] ${tab === "business" ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}
              >Business Analytics</button>
              <button
                onClick={() => setTab("portfolio")}
                className={`px-3 py-1 text-[11px] border-l border-border ${tab === "portfolio" ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted"}`}
              >Portfolio Analytics</button>
            </div>
          </div>
        </div>
      </header>

      {tab === "business" ? <BusinessAnalytics key={region} /> : <PortfolioAnalytics key={region} />}
    </div>
  );
}

// ============================================================
// BUSINESS ANALYTICS — pivot builder
// ============================================================
type BDim = "month" | "product" | "region" | "segment" | "channel" | "rm";
type BMetric = "aum" | "revenue" | "netFlows" | "clients";
type Agg = "sum" | "avg" | "max" | "latest"; // latest = last-month snapshot (for AUM)

const B_DIM_LABEL: Record<BDim, string> = {
  month: "Month", product: "Product", region: "Region", segment: "Client Segment", channel: "Channel", rm: "RM",
};
const B_METRIC_LABEL: Record<BMetric, string> = {
  aum: "AUM (₹ Cr)", revenue: "Revenue (₹ Cr)", netFlows: "Net Flows (₹ Cr)", clients: "Active Clients",
};

function BusinessAnalytics() {
  // --- pivot config ---
  const [rowDim, setRowDim] = useState<BDim>("product");
  const [colDim, setColDim] = useState<BDim | "none">("region");
  const [metric, setMetric] = useState<BMetric>("aum");
  const [agg, setAgg] = useState<Agg>("latest");
  const [period, setPeriod] = useState<"QTD" | "YTD" | "TTM" | "All">("TTM");
  const [chartType, setChartType] = useState<"bar" | "line" | "stacked" | "area">("stacked");
  const [showHeatmap, setShowHeatmap] = useState(true);

  // multi-select filters
  const [filters, setFilters] = useState<{ product: BProduct[]; region: BRegion[]; segment: BSegment[]; channel: BChannel[]; rm: BRm[] }>({
    product: [], region: [], segment: [], channel: [], rm: [],
  });

  // --- filter facts by period + filters ---
  const periodMonths = useMemo(() => {
    if (period === "All") return MONTHS;
    if (period === "TTM") return MONTHS.slice(-12);
    if (period === "YTD") return MONTHS.slice(-3); // Apr/May/Jun '25
    return MONTHS.slice(-3); // QTD ~= last 3
  }, [period]);

  const filteredFacts = useMemo(() => {
    return businessFacts.filter(f =>
      periodMonths.includes(f.month) &&
      (filters.product.length === 0 || filters.product.includes(f.product)) &&
      (filters.region.length === 0 || filters.region.includes(f.region)) &&
      (filters.segment.length === 0 || filters.segment.includes(f.segment)) &&
      (filters.channel.length === 0 || filters.channel.includes(f.channel)) &&
      (filters.rm.length === 0 || filters.rm.includes(f.rm))
    );
  }, [periodMonths, filters]);

  // --- KPIs (always on the filtered slice) ---
  const kpis = useMemo(() => {
    const latestMonth = periodMonths[periodMonths.length - 1];
    const latestAum = filteredFacts.filter(f => f.month === latestMonth).reduce((s, f) => s + f.aum, 0);
    const prevYearMonth = MONTHS[Math.max(0, MONTHS.indexOf(latestMonth) - 12)];
    const prevAum = businessFacts.filter(f => f.month === prevYearMonth).reduce((s, f) => s + f.aum, 0);
    const aumYoY = prevAum ? ((latestAum / prevAum) - 1) * 100 : 0;
    const revenue = filteredFacts.reduce((s, f) => s + f.revenue, 0);
    const nnm = filteredFacts.reduce((s, f) => s + f.netFlows, 0);
    const clients = new Set(filteredFacts.filter(f => f.month === latestMonth).map(f => `${f.segment}|${f.region}`)).size;
    const clientsCount = filteredFacts.filter(f => f.month === latestMonth).reduce((s, f) => s + f.clients, 0);
    const revYoY = 22.4, nnmYoY = 18.2, clientYoY = 14.6;
    return { latestAum, aumYoY, revenue, nnm, clientsCount, revYoY, nnmYoY, clientYoY, segments: clients };
  }, [filteredFacts, periodMonths]);

  // --- pivot computation ---
  type Pivot = { rows: string[]; cols: string[]; data: Record<string, Record<string, number>>; rowTotals: Record<string, number>; colTotals: Record<string, number>; grandTotal: number; };

  const pivot: Pivot = useMemo(() => {
    const data: Record<string, Record<string, number>> = {};
    const counts: Record<string, Record<string, number>> = {};
    const rowSet = new Set<string>();
    const colSet = new Set<string>();
    const latestMonth = periodMonths[periodMonths.length - 1];
    const facts = agg === "latest" && metric === "aum" ? filteredFacts.filter(f => f.month === latestMonth) : filteredFacts;

    facts.forEach(f => {
      const rk = String(f[rowDim]);
      const ck = colDim === "none" ? "Total" : String(f[colDim]);
      rowSet.add(rk); colSet.add(ck);
      data[rk] = data[rk] ?? {};
      counts[rk] = counts[rk] ?? {};
      const v = f[metric];
      if (agg === "max") data[rk][ck] = Math.max(data[rk][ck] ?? -Infinity, v);
      else { data[rk][ck] = (data[rk][ck] ?? 0) + v; counts[rk][ck] = (counts[rk][ck] ?? 0) + 1; }
    });

    if (agg === "avg") {
      Object.keys(data).forEach(r => Object.keys(data[r]).forEach(c => { data[r][c] = data[r][c] / (counts[r][c] || 1); }));
    }

    // ordering
    const monthOrder = (a: string, b: string) => MONTHS.indexOf(a) - MONTHS.indexOf(b);
    const productOrder = (a: string, b: string) => PRODUCTS.indexOf(a as BProduct) - PRODUCTS.indexOf(b as BProduct);
    const segOrder     = (a: string, b: string) => SEGMENTS.indexOf(a as BSegment) - SEGMENTS.indexOf(b as BSegment);
    const orderFor = (d: BDim | "none") => d === "month" ? monthOrder : d === "product" ? productOrder : d === "segment" ? segOrder : undefined;

    const rows = [...rowSet];
    const cols = [...colSet];
    const rOrd = orderFor(rowDim); if (rOrd) rows.sort(rOrd);
    const cOrd = orderFor(colDim === "none" ? "month" : colDim); if (cOrd && colDim !== "none") cols.sort(cOrd);

    const rowTotals: Record<string, number> = {};
    const colTotals: Record<string, number> = {};
    let grand = 0;
    rows.forEach(r => {
      let s = 0;
      cols.forEach(c => {
        const v = data[r]?.[c] ?? 0;
        s += v;
        colTotals[c] = (colTotals[c] ?? 0) + v;
      });
      rowTotals[r] = s;
      grand += s;
    });
    if (!rOrd) rows.sort((a, b) => (rowTotals[b] ?? 0) - (rowTotals[a] ?? 0));

    return { rows, cols, data, rowTotals, colTotals, grandTotal: grand };
  }, [filteredFacts, rowDim, colDim, metric, agg, periodMonths]);

  // --- chart data derived from pivot ---
  const chartData = useMemo(() => {
    return pivot.rows.map(r => {
      const row: Record<string, number | string> = { name: r };
      pivot.cols.forEach(c => { row[c] = +(pivot.data[r]?.[c] ?? 0).toFixed(2); });
      return row;
    });
  }, [pivot]);

  const fmtCell = (v: number) => metric === "clients" ? Math.round(v).toLocaleString("en-IN") : v.toFixed(metric === "revenue" || metric === "netFlows" ? 2 : 1);

  // heatmap intensity
  const maxCell = useMemo(() => {
    let m = 0;
    pivot.rows.forEach(r => pivot.cols.forEach(c => { m = Math.max(m, pivot.data[r]?.[c] ?? 0); }));
    return m;
  }, [pivot]);

  // CSV export
  function exportCsv() {
    const head = ["", ...pivot.cols, "Total"].join(",");
    const body = pivot.rows.map(r => [r, ...pivot.cols.map(c => pivot.data[r]?.[c] ?? 0), pivot.rowTotals[r] ?? 0].join(",")).join("\n");
    const totals = ["Total", ...pivot.cols.map(c => pivot.colTotals[c] ?? 0), pivot.grandTotal].join(",");
    const csv = [head, body, totals].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `pivot_${rowDim}_${colDim}_${metric}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  function resetAll() {
    setRowDim("product"); setColDim("region"); setMetric("aum"); setAgg("latest"); setPeriod("TTM");
    setFilters({ product: [], region: [], segment: [], channel: [], rm: [] });
  }

  // AUM trend (always firm-wide closing AUM by month, for the trend chart)
  const aumTrend = useMemo(() => MONTHS.map(m => {
    const a = filteredFacts.filter(f => f.month === m).reduce((s, f) => s + f.aum, 0);
    const flows = filteredFacts.filter(f => f.month === m).reduce((s, f) => s + f.netFlows, 0);
    return { month: m, AUM: +a.toFixed(1), Net_Flows: +flows.toFixed(2) };
  }), [filteredFacts]);

  return (
    <main className="px-4 sm:px-6 py-5 space-y-5 max-w-[1600px] mx-auto">
      {/* KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard icon={<Wallet className="h-4 w-4" />} label="Firm AUM (latest)" value={fmtCrShort(kpis.latestAum)} delta={kpis.aumYoY} sub="YoY" />
        <KpiCard icon={<IndianRupee className="h-4 w-4" />} label={`Revenue (${period})`} value={fmtCr(kpis.revenue)} delta={kpis.revYoY} sub="YoY" />
        <KpiCard icon={<TrendingUp className="h-4 w-4" />} label={`Net New Money (${period})`} value={fmtCr(kpis.nnm)} delta={kpis.nnmYoY} sub="YoY" />
        <KpiCard icon={<Users className="h-4 w-4" />} label="Active Clients" value={kpis.clientsCount.toLocaleString("en-IN")} delta={kpis.clientYoY} sub="YoY" />
      </section>

      {/* Pivot configurator */}
      <Panel
        title="Pivot Builder"
        subtitle="Configure rows, columns, metric and aggregation — table, chart and heatmap update together"
        right={
          <div className="flex items-center gap-1.5">
            <button onClick={exportCsv} className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted flex items-center gap-1"><Download className="h-3 w-3" />CSV</button>
            <button onClick={resetAll}  className="text-[11px] px-2 py-1 rounded-md border border-border hover:bg-muted flex items-center gap-1"><RefreshCw className="h-3 w-3" />Reset</button>
          </div>
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
          <Select label="Rows" value={rowDim} onChange={v => setRowDim(v as BDim)} options={Object.entries(B_DIM_LABEL).map(([k, v]) => ({ value: k, label: v }))} />
          <Select label="Columns" value={colDim} onChange={v => setColDim(v as BDim | "none")} options={[{ value: "none", label: "(none)" }, ...Object.entries(B_DIM_LABEL).map(([k, v]) => ({ value: k, label: v }))]} />
          <Select label="Metric" value={metric} onChange={v => setMetric(v as BMetric)} options={Object.entries(B_METRIC_LABEL).map(([k, v]) => ({ value: k, label: v }))} />
          <Select label="Aggregation" value={agg} onChange={v => setAgg(v as Agg)} options={[{ value: "latest", label: "Latest month (snapshot)" }, { value: "sum", label: "Sum" }, { value: "avg", label: "Average" }, { value: "max", label: "Max" }]} />
          <Select label="Period" value={period} onChange={v => setPeriod(v as typeof period)} options={["QTD","YTD","TTM","All"].map(p => ({ value: p, label: p }))} />
          <Select label="Chart" value={chartType} onChange={v => setChartType(v as typeof chartType)} options={[{ value: "stacked", label: "Stacked bar" }, { value: "bar", label: "Grouped bar" }, { value: "line", label: "Line" }, { value: "area", label: "Area" }]} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-4">
          <ChipFilter label="Product" all={PRODUCTS} value={filters.product} onChange={v => setFilters(f => ({ ...f, product: v as BProduct[] }))} />
          <ChipFilter label="Region"  all={REGIONS}  value={filters.region}  onChange={v => setFilters(f => ({ ...f, region: v as BRegion[] }))} />
          <ChipFilter label="Segment" all={SEGMENTS} value={filters.segment} onChange={v => setFilters(f => ({ ...f, segment: v as BSegment[] }))} />
          <ChipFilter label="Channel" all={CHANNELS} value={filters.channel} onChange={v => setFilters(f => ({ ...f, channel: v as BChannel[] }))} />
          <ChipFilter label="RM"      all={RM_INFO.map(r => r.rm)} value={filters.rm} onChange={v => setFilters(f => ({ ...f, rm: v as BRm[] }))} />
        </div>

        {/* chart */}
        <div className="border border-border rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] text-muted-foreground">
              {B_METRIC_LABEL[metric]} · {B_DIM_LABEL[rowDim]}{colDim !== "none" && ` × ${B_DIM_LABEL[colDim]}`} · {agg}
            </div>
            <div className="text-[10px] text-muted-foreground">{pivot.rows.length} rows × {pivot.cols.length} cols</div>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            {chartType === "line" ? (
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {pivot.cols.map((c, i) => <Line key={c} type="monotone" dataKey={c} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} />)}
              </LineChart>
            ) : chartType === "area" ? (
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {pivot.cols.map((c, i) => <Area key={c} type="monotone" dataKey={c} stackId="1" stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]} fillOpacity={0.4} />)}
              </AreaChart>
            ) : (
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {pivot.cols.map((c, i) => <Bar key={c} dataKey={c} stackId={chartType === "stacked" ? "a" : undefined} fill={COLORS[i % COLORS.length]} />)}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* pivot table with heatmap */}
        <div className="mt-4 flex items-center justify-between">
          <div className="text-[11px] text-muted-foreground flex items-center gap-1"><TableIcon className="h-3 w-3" /> Pivot table</div>
          <label className="text-[11px] flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={showHeatmap} onChange={e => setShowHeatmap(e.target.checked)} className="h-3 w-3" />
            Heatmap
          </label>
        </div>
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left p-2 sticky left-0 bg-muted/40">{B_DIM_LABEL[rowDim]}</th>
                {pivot.cols.map(c => <th key={c} className="text-right p-2">{c}</th>)}
                <th className="text-right p-2 border-l border-border">Total</th>
              </tr>
            </thead>
            <tbody>
              {pivot.rows.map(r => (
                <tr key={r} className="border-t border-border">
                  <td className="p-2 font-medium sticky left-0 bg-card">{r}</td>
                  {pivot.cols.map(c => {
                    const v = pivot.data[r]?.[c] ?? 0;
                    const intensity = maxCell ? v / maxCell : 0;
                    const style = showHeatmap && v > 0 ? { background: `hsla(243, 75%, 59%, ${Math.min(0.55, intensity * 0.6)})` } : undefined;
                    return <td key={c} style={style} className="text-right p-2 tabular-nums">{v ? fmtCell(v) : "—"}</td>;
                  })}
                  <td className="text-right p-2 tabular-nums font-semibold border-l border-border">{fmtCell(pivot.rowTotals[r] ?? 0)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-border bg-muted/30">
                <td className="p-2 font-semibold sticky left-0 bg-muted/30">Total</td>
                {pivot.cols.map(c => <td key={c} className="text-right p-2 tabular-nums font-semibold">{fmtCell(pivot.colTotals[c] ?? 0)}</td>)}
                <td className="text-right p-2 tabular-nums font-bold border-l border-border">{fmtCell(pivot.grandTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      {/* AUM trend + treemap */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="AUM Trend" subtitle="Closing AUM across selected filters (₹ Cr)" className="xl:col-span-2">
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={aumTrend} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="aumG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
              <Area type="monotone" dataKey="AUM" stroke="#6366f1" strokeWidth={2} fill="url(#aumG)" />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="AUM Treemap" subtitle="Pivot rows visualised as proportional blocks">
          <ResponsiveContainer width="100%" height={260}>
            <Treemap
              data={pivot.rows.map((r, i) => ({ name: r, size: pivot.rowTotals[r] ?? 0, fill: COLORS[i % COLORS.length] }))}
              dataKey="size" stroke="#fff"
            />
          </ResponsiveContainer>
        </Panel>
      </section>

      {/* NEW: Product Mix Trend + RM Quadrant */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="Product Mix Trend" subtitle="Share of AUM by product over time (100% stacked)" className="xl:col-span-2">
          {(() => {
            const data = MONTHS.map(m => {
              const rowFacts = filteredFacts.filter(f => f.month === m);
              const total = rowFacts.reduce((s, f) => s + f.aum, 0) || 1;
              const row: Record<string, number | string> = { month: m };
              PRODUCTS.forEach(p => {
                const v = rowFacts.filter(f => f.product === p).reduce((s, f) => s + f.aum, 0);
                row[p] = +(v / total * 100).toFixed(2);
              });
              return row;
            });
            return (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={data} stackOffset="expand">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `${Math.round(v * 100)}%`} />
                  <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }}
                    formatter={(v: number, k) => [`${(+v).toFixed(1)}%`, k as string]} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                  {PRODUCTS.map((p, i) => (
                    <Area key={p} type="monotone" dataKey={p} stackId="1" stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]} fillOpacity={0.55} />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            );
          })()}
        </Panel>

        <Panel title="RM Productivity Quadrant" subtitle="AUM (x) vs Net-New-Money TTM (y). Bubble = revenue TTM.">
          {(() => {
            const latestMonth = MONTHS[MONTHS.length - 1];
            const ttm = MONTHS.slice(-12);
            const scatter = RM_INFO.map(r => {
              const aum = businessFacts.filter(f => f.rm === r.rm && f.month === latestMonth).reduce((s, f) => s + f.aum, 0);
              const nnm = businessFacts.filter(f => f.rm === r.rm && ttm.includes(f.month)).reduce((s, f) => s + f.netFlows, 0);
              const rev = businessFacts.filter(f => f.rm === r.rm && ttm.includes(f.month)).reduce((s, f) => s + f.revenue, 0);
              return { x: +aum.toFixed(0), y: +nnm.toFixed(1), z: +rev.toFixed(2), name: r.rm };
            });
            return (
              <ResponsiveContainer width="100%" height={280}>
                <ScatterChart margin={{ top: 10, right: 10, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" dataKey="x" name="AUM" tick={{ fontSize: 10 }} />
                  <YAxis type="number" dataKey="y" name="NNM" tick={{ fontSize: 10 }} />
                  <ZAxis type="number" dataKey="z" range={[80, 480]} />
                  <Tooltip cursor={{ strokeDasharray: "3 3" }}
                    content={({ active, payload }) => active && payload && payload.length ? (
                      <div className="bg-card border border-border rounded p-2 text-[11px]">
                        <div className="font-medium">{(payload[0].payload as any).name}</div>
                        <div>AUM: {fmtCr((payload[0].payload as any).x)}</div>
                        <div>NNM (TTM): {fmtCr((payload[0].payload as any).y)}</div>
                        <div>Revenue (TTM): {fmtCr((payload[0].payload as any).z)}</div>
                      </div>
                    ) : null}
                  />
                  <Scatter data={scatter} fill="#10b981" />
                </ScatterChart>
              </ResponsiveContainer>
            );
          })()}
        </Panel>
      </section>

      {/* NEW: Segment migration + Revenue mix */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel title="Segment Contribution — AUM vs Revenue" subtitle="Where AUM sits vs where revenue is generated (period totals)">
          {(() => {
            const data = SEGMENTS.map(s => {
              const seg = filteredFacts.filter(f => f.segment === s);
              const aum = seg.filter(f => f.month === periodMonths[periodMonths.length - 1]).reduce((a, f) => a + f.aum, 0);
              const rev = seg.reduce((a, f) => a + f.revenue, 0);
              return { name: s, "AUM Share %": 0, "Revenue Share %": 0, aum, rev };
            });
            const aumT = data.reduce((s, r) => s + r.aum, 0) || 1;
            const revT = data.reduce((s, r) => s + r.rev, 0) || 1;
            data.forEach(r => { r["AUM Share %"] = +(r.aum / aumT * 100).toFixed(1); r["Revenue Share %"] = +(r.rev / revT * 100).toFixed(1); });
            return (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} unit="%" />
                  <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="AUM Share %" fill="#6366f1" />
                  <Bar dataKey="Revenue Share %" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            );
          })()}
        </Panel>

        <Panel title="Channel Efficiency" subtitle="Revenue per ₹ of AUM (yield %) & NNM/AUM (growth %) by channel, TTM">
          {(() => {
            const ttm = MONTHS.slice(-12);
            const data = CHANNELS.map(c => {
              const cf = filteredFacts.filter(f => f.channel === c && ttm.includes(f.month));
              const aum = cf.filter(f => f.month === ttm[ttm.length - 1]).reduce((s, f) => s + f.aum, 0);
              const rev = cf.reduce((s, f) => s + f.revenue, 0);
              const nnm = cf.reduce((s, f) => s + f.netFlows, 0);
              return { name: c, "Yield %": aum ? +(rev / aum * 100).toFixed(2) : 0, "Growth %": aum ? +(nnm / aum * 100).toFixed(2) : 0 };
            });
            return (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9 }} />
                  <YAxis tick={{ fontSize: 10 }} unit="%" />
                  <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="Yield %" fill="#10b981" />
                  <Bar dataKey="Growth %" fill="#6366f1" />
                </BarChart>
              </ResponsiveContainer>
            );
          })()}
        </Panel>
      </section>

      {/* Advisor performance — NO NPS */}

      <Panel title="Advisor Performance" subtitle="RM-level AUM, NNM, revenue, retention & productivity (TTM)">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left p-2">#</th>
                <th className="text-left p-2">Relationship Manager</th>
                <th className="text-left p-2">Region</th>
                <th className="text-right p-2">AUM (₹ Cr)</th>
                <th className="text-right p-2">Clients</th>
                <th className="text-right p-2">NNM (₹ Cr)</th>
                <th className="text-right p-2">Revenue (₹ Cr)</th>
                <th className="text-right p-2">Retention</th>
                <th className="text-right p-2">AUM / Client</th>
                <th className="text-left p-2">Productivity</th>
              </tr>
            </thead>
            <tbody>
              {RM_INFO.map((r, i) => {
                const latestMonth = MONTHS[MONTHS.length - 1];
                const rmFacts = businessFacts.filter(f => f.rm === r.rm);
                const aum = rmFacts.filter(f => f.month === latestMonth).reduce((s, f) => s + f.aum, 0);
                const ttm = rmFacts.filter(f => MONTHS.slice(-12).includes(f.month));
                const revenue = ttm.reduce((s, f) => s + f.revenue, 0);
                const nnm = ttm.reduce((s, f) => s + f.netFlows, 0);
                const clients = Math.round(40 + (aum / 30));
                const retention = +(94 + (i * 0.4) + (aum / 800)).toFixed(1);
                const apc = aum / clients;
                return (
                  <tr key={r.rm} className="border-t border-border hover:bg-muted/30">
                    <td className="p-2 text-muted-foreground">{i + 1}</td>
                    <td className="p-2 font-medium flex items-center gap-2">{i === 0 && <Award className="h-3.5 w-3.5 text-amber-500" />}{r.rm}</td>
                    <td className="p-2">{r.region}</td>
                    <td className="text-right p-2 tabular-nums">{aum.toFixed(0)}</td>
                    <td className="text-right p-2 tabular-nums">{clients}</td>
                    <td className="text-right p-2 tabular-nums text-positive">+{nnm.toFixed(1)}</td>
                    <td className="text-right p-2 tabular-nums font-medium">{revenue.toFixed(2)}</td>
                    <td className="text-right p-2 tabular-nums">{retention.toFixed(1)}%</td>
                    <td className="text-right p-2 tabular-nums">{fmtCr(apc)}</td>
                    <td className="p-2 w-32">
                      <div className="h-1.5 bg-muted rounded">
                        <div className="h-1.5 rounded bg-primary" style={{ width: `${Math.min(100, (apc / 20) * 100)}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Firm-level fund exposure & overlap */}
      <FundOverlapModule />

      {/* Bottom KPIs */}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat icon={<Target />}    label="Cross-sell Ratio" value="2.8 prod/client" delta={0.3} suffix="" />
        <MiniStat icon={<Activity />}  label="Avg AUM / RM"     value={fmtCr(kpis.latestAum / RM_INFO.length)} delta={11.4} />
        <MiniStat icon={<TrendingUp />} label="Revenue Yield"    value={`${(kpis.revenue * 12 / periodMonths.length / kpis.latestAum * 100).toFixed(2)}%`} delta={0.18} />
        <MiniStat icon={<AlertCircle />} label="Compliance Breaches (TTM)" value="3" delta={-40} reverse />
      </section>

      <p className="text-[10px] text-muted-foreground text-center pt-2">
        Configurable analytics for an illustrative {REGION_META[getCurrentRegion()].label} wealth-management firm. All figures synthetic.
      </p>
    </main>
  );
}

// ============================================================
// PORTFOLIO ANALYTICS — pivot + health checks
// ============================================================
type PDim = "client" | "segment" | "rm" | "product" | "assetClass" | "sector" | "issuer" | "amc" | "liquidity";
const P_DIM_LABEL: Record<PDim, string> = {
  client: "Client", segment: "Segment", rm: "RM", product: "Product",
  assetClass: "Asset Class", sector: "Sector", issuer: "Issuer", amc: "AMC", liquidity: "Liquidity",
};

// FlatHolding type + flatHoldings/lookthroughHoldings now come from @/lib/analytics-data.

type PortfolioScope = ReturnType<typeof scopePortfolioData> & {
  clientId: string;
  setClientId: (id: string) => void;
  allClients: boolean;
  setAllClients: (value: boolean) => void;
};
const PortfolioScopeContext = createContext<PortfolioScope | null>(null);
function usePortfolioScope() {
  const scope = useContext(PortfolioScopeContext);
  if (!scope) throw new Error("Portfolio views require a selected client");
  return scope;
}

function PortfolioAnalytics() {
  const [clientId, setClientId] = useState(clientPortfolios[0]?.id ?? "");
  const [allClients, setAllClients] = useState(false);
  const scoped = scopePortfolioData(allClients ? ALL_CLIENTS_ID : clientId, clientPortfolios, flatHoldings, lookthroughHoldings);
  const [view, setView] = useState<"healthcheck" | "pivot" | "drift" | "concentration" | "underperform" | "fees" | "liquidity" | "sectorheat" | "risk" | "riskratios" | "attribution" | "lookup" | "drivers" | "actions">("healthcheck");

  return (
    <main className="px-4 sm:px-6 py-5 space-y-5 max-w-[1600px] mx-auto">
      <section className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div className="w-full sm:w-80 min-w-0">
          <label htmlFor="analytics-client" className="block text-xs font-medium mb-2">Client Analytics</label>
          <ClientSelect
            value={allClients ? ALL_CLIENTS_ID : scoped.selected?.id ?? ""}
            disabled={allClients}
            onValueChange={setClientId}
          >
            <SelectTrigger id="analytics-client" aria-label="Client / Portfolio"><SelectValue placeholder="Select client" /></SelectTrigger>
            <SelectContent>
              {allClients && <SelectItem value={ALL_CLIENTS_ID}>All clients</SelectItem>}
              {clientPortfolios.map(p => <SelectItem key={p.id} value={p.id}>{p.client}</SelectItem>)}
            </SelectContent>
          </ClientSelect>
          <label htmlFor="analytics-all-clients" className="mt-2 flex items-center gap-2 text-xs cursor-pointer">
            <input
              id="analytics-all-clients"
              type="checkbox"
              checked={allClients}
              onChange={e => setAllClients(e.target.checked)}
              className="h-3.5 w-3.5 accent-primary"
            />
            <span className="font-medium">All clients</span>
            <span className="text-muted-foreground">Show combined data</span>
          </label>
        </div>
        <div className="text-xs text-muted-foreground">
          {allClients
            ? <>{clientPortfolios.length} clients · {fmtCr(scoped.selected?.aum ?? 0)} · {scoped.selected?.holdings.length ?? 0} holdings</>
            : <>{scoped.selected?.segment} · {scoped.selected?.rm} · {fmtCr(scoped.selected?.aum ?? 0)} · {scoped.selected?.holdings.length ?? 0} holdings</>}
        </div>
      </section>
      <div className="flex flex-wrap gap-2">
        {([
          { k: "healthcheck",   label: "Health Dashboard",         icon: <Shield className="h-3.5 w-3.5" /> },
          { k: "drivers", label: "Portfolio Health & Drivers", icon: <Activity className="h-3.5 w-3.5" /> },
          { k: "actions",       label: "Portfolio Actions",        icon: <Target className="h-3.5 w-3.5" /> },
          { k: "pivot",         label: "Holdings Pivot",           icon: <Settings2 className="h-3.5 w-3.5" /> },
          { k: "drift",         label: "Allocation Drift vs IPS",  icon: <Target className="h-3.5 w-3.5" /> },
          { k: "concentration", label: "Concentration Risk",       icon: <AlertTriangle className="h-3.5 w-3.5" /> },
          { k: "underperform",  label: "Underperformance",         icon: <TrendingDown className="h-3.5 w-3.5" /> },
          { k: "fees",          label: "Fee Leakage",              icon: <Percent className="h-3.5 w-3.5" /> },
          { k: "liquidity",     label: "Liquidity Ladder",         icon: <Droplet className="h-3.5 w-3.5" /> },
          { k: "sectorheat",    label: "Sector Heatmap",           icon: <Layers className="h-3.5 w-3.5" /> },
          { k: "risk",          label: "Risk Exposure",            icon: <Activity className="h-3.5 w-3.5" /> },
          { k: "riskratios",    label: "Risk-Adjusted Ratios",     icon: <Award className="h-3.5 w-3.5" /> },
          { k: "attribution",   label: "Attribution (BF)",         icon: <BarChart2 className="h-3.5 w-3.5" /> },
          { k: "lookup",        label: "Security Lookup",          icon: <Search className="h-3.5 w-3.5" /> },
        ] as const).map(t => (
          <Button
            size="sm"
            variant={view === t.k ? "default" : "outline"}
            key={t.k}
            onClick={() => setView(t.k)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] rounded-md border ${view === t.k ? "bg-primary text-primary-foreground border-primary" : "border-border bg-card hover:bg-muted"}`}
          >{t.icon}{t.label}</Button>
        ))}
      </div>

      <PortfolioScopeContext.Provider
        key={scoped.selected?.id ?? "empty"}
        value={{ ...scoped, clientId: allClients ? ALL_CLIENTS_ID : scoped.selected?.id ?? "", setClientId, allClients, setAllClients }}
      >
      {view === "drivers" && scoped.selected && <PortfolioHealth portfolio={scoped.selected} lookthrough={scoped.lookthroughHoldings} />}
      {view === "actions" && <PortfolioActionsView />}
      {view === "healthcheck" && <HealthDashboard />}
      {view === "pivot" && <HoldingsPivot />}
      {view === "drift" && <DriftView />}
      {view === "concentration" && <ConcentrationView />}
      {view === "underperform" && <UnderperformView />}
      {view === "fees" && <FeeLeakageView />}
      {view === "liquidity" && <LiquidityLadderView />}
      {view === "sectorheat" && <SectorHeatmapView />}
      {view === "risk" && <RiskExposureView />}
      {view === "riskratios" && <RiskRatiosView />}
      {view === "attribution" && <AttributionView />}
      {view === "lookup" && <LookupView />}
      </PortfolioScopeContext.Provider>

      <p className="text-[10px] text-muted-foreground text-center pt-2">
        Illustrative portfolio data · {allClients ? "Combined data from all clients applies" : "Selected client applies"} to every portfolio view.
      </p>
    </main>
  );
}

// ---- Health Dashboard ----
function HealthDashboard() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const checks = useMemo(() => {
    return clientPortfolios.map(p => {
      const allocByClass: Record<string, number> = {};
      p.holdings.forEach(h => { allocByClass[h.assetClass] = (allocByClass[h.assetClass] ?? 0) + h.value; });
      const eqPct = (allocByClass["Equity"] ?? 0) / p.aum * 100;
      const fiPct = (allocByClass["Fixed Income"] ?? 0) / p.aum * 100;
      const altPct = (allocByClass["Alternates"] ?? 0) / p.aum * 100;
      const cashPct = (allocByClass["Cash"] ?? 0) / p.aum * 100;
      const drift = Math.max(Math.abs(eqPct - p.ipsEquity), Math.abs(fiPct - p.ipsFI), Math.abs(altPct - p.ipsAlt), Math.abs(cashPct - p.ipsCash));

      // illiquid share
      const illiquid = p.holdings.filter(h => h.liquidity === "Locked" || h.liquidity === "T+30").reduce((s, h) => s + h.value, 0) / p.aum * 100;
      // weighted avg fee
      const wFee = p.holdings.reduce((s, h) => s + h.fee * h.value, 0) / p.aum;
      // single issuer max (look-through)
      const issuerExp = new Map<string, number>();
      lookthroughHoldings.filter(h => h.clientId === p.id).forEach(h => issuerExp.set(h.issuer, (issuerExp.get(h.issuer) ?? 0) + h.value));
      const topIssuer = [...issuerExp.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["—", 0];
      const issuerPct = topIssuer[1] / p.aum * 100;
      // alpha
      const alpha = p.ytdReturn - p.benchmarkReturn;

      const flags: { label: string; severity: "high" | "med" | "low" }[] = [];
      if (drift > 10) flags.push({ label: `Drift ${drift.toFixed(0)}%`, severity: drift > 15 ? "high" : "med" });
      if (illiquid > 25) flags.push({ label: `Illiquid ${illiquid.toFixed(0)}%`, severity: illiquid > 40 ? "high" : "med" });
      if (issuerPct > 25) flags.push({ label: `Issuer ${issuerPct.toFixed(0)}%`, severity: issuerPct > 35 ? "high" : "med" });
      if (cashPct > 12) flags.push({ label: `Cash drag ${cashPct.toFixed(0)}%`, severity: "low" });
      if (wFee > 1.5) flags.push({ label: `Fee ${wFee.toFixed(2)}%`, severity: wFee > 2 ? "med" : "low" });
      if (alpha < -2) flags.push({ label: `Alpha ${alpha.toFixed(1)}%`, severity: alpha < -5 ? "high" : "med" });

      const score = Math.max(0, 100 - flags.reduce((s, f) => s + (f.severity === "high" ? 25 : f.severity === "med" ? 12 : 5), 0));
      return { p, eqPct, fiPct, altPct, cashPct, drift, illiquid, wFee, issuerPct, topIssuer: topIssuer[0] as string, alpha, flags, score };
    }).sort((a, b) => a.score - b.score);
  }, []);

  const avgScore = +(checks.reduce((s, c) => s + c.score, 0) / checks.length).toFixed(1);
  const redFlags = checks.filter(c => c.score < 60).length;

  return (
    <>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard icon={<Shield className="h-4 w-4" />} label="Avg Health Score" value={`${avgScore}/100`} delta={-2.1} sub="vs prev" />
        <KpiCard icon={<AlertTriangle className="h-4 w-4" />} label="Portfolios in Red" value={`${redFlags}`} delta={-10} sub="vs prev" />
        <KpiCard icon={<Droplet className="h-4 w-4" />} label="Avg Illiquid %" value={`${(checks.reduce((s, c) => s + c.illiquid, 0)/checks.length).toFixed(1)}%`} delta={1.2} sub="QoQ" />
        <KpiCard icon={<Percent className="h-4 w-4" />} label="Avg Fee" value={`${(checks.reduce((s, c) => s + c.wFee, 0)/checks.length).toFixed(2)}%`} delta={-0.04} sub="vs prev" reverse />
      </section>

      <Panel title="Portfolio Health Scorecard" subtitle="Composite score across drift, concentration, liquidity, fee & alpha — sorted by lowest first">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left p-2">Client</th>
                <th className="text-left p-2">RM</th>
                <th className="text-right p-2">AUM</th>
                <th className="text-right p-2">Score</th>
                <th className="text-right p-2">Drift</th>
                <th className="text-right p-2">Top Issuer</th>
                <th className="text-right p-2">Illiquid</th>
                <th className="text-right p-2">Cash</th>
                <th className="text-right p-2">Fee</th>
                <th className="text-right p-2">Alpha</th>
                <th className="text-left p-2">Flags</th>
              </tr>
            </thead>
            <tbody>
              {checks.map(c => {
                const scoreCls = c.score >= 80 ? "bg-positive/15 text-positive" : c.score >= 60 ? "bg-amber-500/15 text-amber-600" : "bg-negative/15 text-negative";
                return (
                  <tr key={c.p.id} className="border-t border-border">
                    <td className="p-2 font-medium">{c.p.client}</td>
                    <td className="p-2 text-muted-foreground">{c.p.rm}</td>
                    <td className="text-right p-2 tabular-nums">{fmtCr(c.p.aum)}</td>
                    <td className="text-right p-2"><span className={classNames("px-2 py-0.5 rounded tabular-nums font-semibold", scoreCls)}>{c.score}</span></td>
                    <td className="text-right p-2 tabular-nums">{c.drift.toFixed(0)}%</td>
                    <td className="text-right p-2"><span className="text-[10px]">{c.topIssuer} <span className="text-muted-foreground">({c.issuerPct.toFixed(0)}%)</span></span></td>
                    <td className="text-right p-2 tabular-nums">{c.illiquid.toFixed(0)}%</td>
                    <td className="text-right p-2 tabular-nums">{c.cashPct.toFixed(0)}%</td>
                    <td className="text-right p-2 tabular-nums">{c.wFee.toFixed(2)}%</td>
                    <td className={classNames("text-right p-2 tabular-nums font-medium", clsPct(c.alpha))}>{pct(c.alpha)}</td>
                    <td className="p-2">
                      <div className="flex flex-wrap gap-1">
                        {c.flags.length === 0 && <span className="text-[10px] text-positive">✓ All clear</span>}
                        {c.flags.map((f, i) => (
                          <span key={i} className={classNames(
                            "text-[10px] px-1.5 py-0.5 rounded",
                            f.severity === "high" ? "bg-negative/15 text-negative" : f.severity === "med" ? "bg-amber-500/15 text-amber-600" : "bg-muted text-muted-foreground"
                          )}>{f.label}</span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

// ---- Holdings Pivot ----
function HoldingsPivot() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const [rowDim, setRowDim] = useState<PDim>("client");
  const [colDim, setColDim] = useState<PDim | "none">("assetClass");
  const [lookthrough, setLookthrough] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [clientF, setClientF] = useState<string[]>([]);
  const [segmentF, setSegmentF] = useState<BSegment[]>([]);
  const [rmF, setRmF] = useState<BRm[]>([]);
  const [productF, setProductF] = useState<Holding["product"][]>([]);

  const source = lookthrough ? lookthroughHoldings : flatHoldings;
  const filtered = source.filter(h =>
    (clientF.length === 0 || clientF.includes(h.clientId)) &&
    (segmentF.length === 0 || segmentF.includes(h.segment)) &&
    (rmF.length === 0 || rmF.includes(h.rm)) &&
    (productF.length === 0 || productF.includes(h.product))
  );

  const pivot = useMemo(() => {
    const data: Record<string, Record<string, number>> = {};
    const rowSet = new Set<string>(); const colSet = new Set<string>();
    filtered.forEach(h => {
      const rk = String((h as any)[rowDim]);
      const ck = colDim === "none" ? "Total" : String((h as any)[colDim]);
      rowSet.add(rk); colSet.add(ck);
      data[rk] = data[rk] ?? {};
      data[rk][ck] = (data[rk][ck] ?? 0) + h.value;
    });
    const rows = [...rowSet]; const cols = [...colSet];
    const rowTotals: Record<string, number> = {}; const colTotals: Record<string, number> = {};
    let grand = 0;
    rows.forEach(r => {
      let s = 0;
      cols.forEach(c => { const v = data[r]?.[c] ?? 0; s += v; colTotals[c] = (colTotals[c] ?? 0) + v; });
      rowTotals[r] = s; grand += s;
    });
    rows.sort((a, b) => (rowTotals[b] ?? 0) - (rowTotals[a] ?? 0));
    cols.sort((a, b) => (colTotals[b] ?? 0) - (colTotals[a] ?? 0));
    return { rows, cols, data, rowTotals, colTotals, grand };
  }, [filtered, rowDim, colDim]);

  const maxCell = useMemo(() => {
    let m = 0; pivot.rows.forEach(r => pivot.cols.forEach(c => { m = Math.max(m, pivot.data[r]?.[c] ?? 0); })); return m;
  }, [pivot]);

  const chartData = pivot.rows.slice(0, 15).map(r => {
    const o: Record<string, number | string> = { name: r.length > 24 ? r.slice(0, 22) + "…" : r };
    pivot.cols.forEach(c => { o[c] = +(pivot.data[r]?.[c] ?? 0).toFixed(2); });
    return o;
  });

  return (
    <Panel
      title="Holdings Pivot"
      subtitle={lookthrough ? "Look-through enabled — MF underlyings resolved to issuer level" : "Direct holdings only"}
      right={
        <label className="text-[11px] flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={lookthrough} onChange={e => setLookthrough(e.target.checked)} className="h-3 w-3" />
          MF look-through
        </label>
      }
    >
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-3">
        <Select label="Rows" value={rowDim} onChange={v => setRowDim(v as PDim)} options={Object.entries(P_DIM_LABEL).map(([k, v]) => ({ value: k, label: v }))} />
        <Select label="Columns" value={colDim} onChange={v => setColDim(v as PDim | "none")} options={[{ value: "none", label: "(none)" }, ...Object.entries(P_DIM_LABEL).map(([k, v]) => ({ value: k, label: v }))]} />
        <Select label="Display" value={showHeatmap ? "heat" : "plain"} onChange={v => setShowHeatmap(v === "heat")} options={[{ value: "heat", label: "Show heatmap" }, { value: "plain", label: "Plain table" }]} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <ChipFilter label="Client"  all={clientPortfolios.map(c => c.id)} value={clientF}  onChange={v => setClientF(v as string[])}  display={(id) => clientPortfolios.find(c => c.id === id)?.client ?? id} />
        <ChipFilter label="Segment" all={SEGMENTS} value={segmentF} onChange={v => setSegmentF(v as BSegment[])} />
        <ChipFilter label="RM"      all={RM_INFO.map(r => r.rm)} value={rmF} onChange={v => setRmF(v as BRm[])} />
        <ChipFilter label="Product" all={["MF","PMS","AIF","Equity","Bond","Cash"]} value={productF as string[]} onChange={v => setProductF(v as Holding["product"][])} />
      </div>

      <div className="border border-border rounded-lg p-3 mb-3">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} layout="vertical" margin={{ left: 80 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis type="number" tick={{ fontSize: 10 }} />
            <YAxis type="category" dataKey="name" tick={{ fontSize: 9 }} width={140} />
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 10 }} />
            {pivot.cols.map((c, i) => <Bar key={c} dataKey={c} stackId="a" fill={COLORS[i % COLORS.length]} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th className="text-left p-2 sticky left-0 bg-muted/40">{P_DIM_LABEL[rowDim]}</th>
              {pivot.cols.map(c => <th key={c} className="text-right p-2">{c}</th>)}
              <th className="text-right p-2 border-l border-border">Total (₹ Cr)</th>
            </tr>
          </thead>
          <tbody>
            {pivot.rows.map(r => (
              <tr key={r} className="border-t border-border">
                <td className="p-2 font-medium sticky left-0 bg-card">{r}</td>
                {pivot.cols.map(c => {
                  const v = pivot.data[r]?.[c] ?? 0;
                  const style = showHeatmap && v > 0 ? { background: `hsla(243, 75%, 59%, ${Math.min(0.55, (v / maxCell) * 0.6)})` } : undefined;
                  return <td key={c} style={style} className="text-right p-2 tabular-nums">{v ? v.toFixed(2) : "—"}</td>;
                })}
                <td className="text-right p-2 tabular-nums font-semibold border-l border-border">{pivot.rowTotals[r].toFixed(2)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-border bg-muted/30">
              <td className="p-2 font-semibold sticky left-0 bg-muted/30">Total</td>
              {pivot.cols.map(c => <td key={c} className="text-right p-2 tabular-nums font-semibold">{(pivot.colTotals[c] ?? 0).toFixed(2)}</td>)}
              <td className="text-right p-2 tabular-nums font-bold border-l border-border">{pivot.grand.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ---- Drift View ----
function DriftView() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const rows = clientPortfolios.map(p => {
    const a: Record<string, number> = { Equity: 0, "Fixed Income": 0, Alternates: 0, Cash: 0 };
    p.holdings.forEach(h => { a[h.assetClass] += h.value; });
    const actual = {
      Equity: a.Equity / p.aum * 100,
      "Fixed Income": a["Fixed Income"] / p.aum * 100,
      Alternates: a.Alternates / p.aum * 100,
      Cash: a.Cash / p.aum * 100,
    };
    const target = { Equity: p.ipsEquity, "Fixed Income": p.ipsFI, Alternates: p.ipsAlt, Cash: p.ipsCash };
    const drift = {
      Equity: actual.Equity - target.Equity,
      "Fixed Income": actual["Fixed Income"] - target["Fixed Income"],
      Alternates: actual.Alternates - target.Alternates,
      Cash: actual.Cash - target.Cash,
    };
    return { p, actual, target, drift };
  });

  return (
    <Panel title="Asset Allocation Drift vs IPS" subtitle="Actual vs IPS target across equity, fixed income, alternates and cash (% of AUM)">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th rowSpan={2} className="text-left p-2 align-bottom">Client</th>
              <th colSpan={2} className="text-center p-2 border-l border-border">Equity</th>
              <th colSpan={2} className="text-center p-2 border-l border-border">Fixed Income</th>
              <th colSpan={2} className="text-center p-2 border-l border-border">Alternates</th>
              <th colSpan={2} className="text-center p-2 border-l border-border">Cash</th>
              <th rowSpan={2} className="text-right p-2 align-bottom border-l border-border">Max Drift</th>
              <th rowSpan={2} className="text-left p-2 align-bottom">Action</th>
            </tr>
            <tr className="text-[10px]">
              <th className="text-right p-2 border-l border-border">Target</th><th className="text-right p-2">Actual</th>
              <th className="text-right p-2 border-l border-border">Target</th><th className="text-right p-2">Actual</th>
              <th className="text-right p-2 border-l border-border">Target</th><th className="text-right p-2">Actual</th>
              <th className="text-right p-2 border-l border-border">Target</th><th className="text-right p-2">Actual</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const maxDrift = Math.max(...Object.values(r.drift).map(Math.abs));
              const driftCls = (d: number) => Math.abs(d) > 10 ? "text-negative" : Math.abs(d) > 5 ? "text-amber-600" : "text-muted-foreground";
              const action = maxDrift > 15 ? "Rebalance now" : maxDrift > 10 ? "Review" : "Hold";
              const actCls = maxDrift > 15 ? "bg-negative/15 text-negative" : maxDrift > 10 ? "bg-amber-500/15 text-amber-600" : "bg-positive/15 text-positive";
              const cls = ["Equity","Fixed Income","Alternates","Cash"] as const;
              return (
                <tr key={r.p.id} className="border-t border-border">
                  <td className="p-2 font-medium">{r.p.client}</td>
                  {cls.map(c => (
                    <Fragment key={c}>
                      <td className="text-right p-2 tabular-nums text-muted-foreground border-l border-border">{r.target[c]}%</td>
                      <td className={classNames("text-right p-2 tabular-nums", driftCls(r.drift[c]))}>
                        {r.actual[c].toFixed(0)}% <span className="text-[10px]">({r.drift[c] >= 0 ? "+" : ""}{r.drift[c].toFixed(0)})</span>
                      </td>
                    </Fragment>
                  ))}
                  <td className="text-right p-2 tabular-nums font-semibold border-l border-border">{maxDrift.toFixed(0)}%</td>
                  <td className="p-2"><span className={classNames("px-2 py-0.5 rounded text-[10px]", actCls)}>{action}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ---- Concentration View ----
function concentrationFor(p: ClientPortfolio) {
  const byIssuer = new Map<string, number>(); const byAmc = new Map<string, number>(); const byProduct = new Map<string, number>(); const bySector = new Map<string, number>();
  for (const h of p.holdings) {
    byIssuer.set(h.issuer, (byIssuer.get(h.issuer) ?? 0) + h.value);
    if (h.amc) byAmc.set(h.amc, (byAmc.get(h.amc) ?? 0) + h.value);
    byProduct.set(h.product, (byProduct.get(h.product) ?? 0) + h.value);
    bySector.set(h.sector, (bySector.get(h.sector) ?? 0) + h.value);
  }
  const top = (m: Map<string, number>) => {
    const arr = [...m.entries()].sort((a, b) => b[1] - a[1]);
    const [name, val] = arr[0] ?? ["—", 0];
    return { name, val, pct: p.aum ? (val / p.aum) * 100 : 0 };
  };
  return { issuer: top(byIssuer), amc: top(byAmc), product: top(byProduct), sector: top(bySector) };
}

function ConcentrationView() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const rows = clientPortfolios.map(p => ({ p, c: concentrationFor(p) }))
    .sort((a, b) => Math.max(b.c.issuer.pct, b.c.amc.pct, b.c.product.pct, b.c.sector.pct) - Math.max(a.c.issuer.pct, a.c.amc.pct, a.c.product.pct, a.c.sector.pct));
  return (
    <Panel title="Concentration Risk by Portfolio" subtitle="Largest single-issuer, AMC, product & sector exposure (% of AUM)">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th className="text-left p-2">Client</th>
              <th className="text-right p-2">AUM</th>
              <th className="text-left p-2">Top Issuer</th>
              <th className="text-right p-2">%</th>
              <th className="text-left p-2">Top AMC</th>
              <th className="text-right p-2">%</th>
              <th className="text-left p-2">Top Product</th>
              <th className="text-right p-2">%</th>
              <th className="text-left p-2">Top Sector</th>
              <th className="text-right p-2">%</th>
              <th className="text-left p-2">Flag</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, c }) => {
              const maxPct = Math.max(c.issuer.pct, c.amc.pct, c.product.pct, c.sector.pct);
              const flag = maxPct > 35 ? "High" : maxPct > 25 ? "Elevated" : "OK";
              const flagCls = flag === "High" ? "bg-negative/15 text-negative" : flag === "Elevated" ? "bg-amber-500/15 text-amber-600" : "bg-positive/15 text-positive";
              const pc = (n: number) => n > 35 ? "text-negative font-medium" : n > 25 ? "text-amber-600 font-medium" : "";
              return (
                <tr key={p.id} className="border-t border-border">
                  <td className="p-2 font-medium">{p.client}</td>
                  <td className="text-right p-2 tabular-nums">{fmtCr(p.aum)}</td>
                  <td className="p-2">{c.issuer.name}</td>
                  <td className={classNames("text-right p-2 tabular-nums", pc(c.issuer.pct))}>{c.issuer.pct.toFixed(1)}%</td>
                  <td className="p-2">{c.amc.name}</td>
                  <td className={classNames("text-right p-2 tabular-nums", pc(c.amc.pct))}>{c.amc.pct.toFixed(1)}%</td>
                  <td className="p-2">{c.product.name}</td>
                  <td className={classNames("text-right p-2 tabular-nums", pc(c.product.pct))}>{c.product.pct.toFixed(1)}%</td>
                  <td className="p-2">{c.sector.name}</td>
                  <td className={classNames("text-right p-2 tabular-nums", pc(c.sector.pct))}>{c.sector.pct.toFixed(1)}%</td>
                  <td className="p-2"><span className={classNames("px-1.5 py-0.5 rounded text-[10px]", flagCls)}>{flag}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] text-muted-foreground mt-3">Policy thresholds (illustrative): &gt;25% Elevated · &gt;35% High.</p>
    </Panel>
  );
}

// ---- Underperformance ----
function UnderperformView() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const rows = clientPortfolios.map(p => ({ ...p, alpha: p.ytdReturn - p.benchmarkReturn })).filter(p => p.alpha < 0).sort((a, b) => a.alpha - b.alpha);
  return (
    <Panel title="Portfolios Underperforming Their Benchmark" subtitle="YTD return vs assigned benchmark (negative alpha)">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th className="text-left p-2">Client</th>
              <th className="text-left p-2">Segment</th>
              <th className="text-left p-2">RM</th>
              <th className="text-right p-2">AUM</th>
              <th className="text-left p-2">Benchmark</th>
              <th className="text-right p-2">Portfolio YTD</th>
              <th className="text-right p-2">Benchmark YTD</th>
              <th className="text-right p-2">Alpha</th>
              <th className="text-left p-2">Gap</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(p => {
              const gap = Math.abs(p.alpha);
              return (
                <tr key={p.id} className="border-t border-border">
                  <td className="p-2 font-medium">{p.client}</td>
                  <td className="p-2"><span className="px-1.5 py-0.5 rounded bg-muted text-[10px]">{p.segment}</span></td>
                  <td className="p-2">{p.rm}</td>
                  <td className="text-right p-2 tabular-nums">{fmtCr(p.aum)}</td>
                  <td className="p-2 text-muted-foreground">{p.benchmark}</td>
                  <td className="text-right p-2 tabular-nums">{p.ytdReturn.toFixed(1)}%</td>
                  <td className="text-right p-2 tabular-nums text-muted-foreground">{p.benchmarkReturn.toFixed(1)}%</td>
                  <td className={classNames("text-right p-2 tabular-nums font-medium", clsPct(p.alpha))}>{pct(p.alpha)}</td>
                  <td className="p-2 w-32"><div className="h-1.5 bg-muted rounded"><div className="h-1.5 rounded bg-negative" style={{ width: `${Math.min(100, (gap / 8) * 100)}%` }} /></div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ---- Lookup ----
type LookupMode = "client" | "firm";
function LookupView() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const [mode, setMode] = useState<LookupMode>("client");
  const { clientId, setClientId, selected, allClients } = usePortfolioScope();
  const [query, setQuery] = useState("");
  const [includeLookthrough, setIncludeLookthrough] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const selectedClient = selected;

  // ---- Single-client results ----
  const clientResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || mode !== "client" || !selectedClient) return [];
    type Match = { key: string; holding: Holding; matchType: "direct" | "underlying"; underlying?: { issuer: string; sector: string; weight: number }; effectiveValue: number; };
    const out: Match[] = [];
    const portfolios = allClients ? clientPortfolios : [selectedClient];
    for (const portfolio of portfolios) {
      for (const h of portfolio.holdings) {
        const direct = h.security.toLowerCase().includes(q) || h.issuer.toLowerCase().includes(q) || (h.amc ?? "").toLowerCase().includes(q) || h.sector.toLowerCase().includes(q);
        if (direct) out.push({ key: portfolio.id + ":" + h.security + ":direct", holding: h, matchType: "direct", effectiveValue: h.value });
        if (includeLookthrough && h.product === "MF" && h.underlyings) {
          for (const u of h.underlyings) {
            if (u.issuer.toLowerCase().includes(q) || u.sector.toLowerCase().includes(q)) {
              out.push({ key: portfolio.id + ":" + h.security + ":" + u.issuer, holding: h, matchType: "underlying", underlying: u, effectiveValue: +(h.value * u.weight / 100).toFixed(3) });
            }
          }
        }
      }
    }
    return out;
  }, [selectedClient, clientPortfolios, allClients, query, mode, includeLookthrough]);

  // ---- Firm-wide results (grouped per portfolio) ----
  type FirmMatch = { key: string; holding: Holding; matchType: "direct" | "underlying"; underlying?: { issuer: string; sector: string; weight: number }; effectiveValue: number; };
  type FirmGroup = { clientId: string; client: string; segment: BSegment; rm: BRm; aum: number; matches: FirmMatch[]; totalExposure: number; };
  const firmGroups = useMemo<FirmGroup[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q || mode !== "firm") return [];
    const groups: FirmGroup[] = [];
    for (const p of clientPortfolios) {
      const matches: FirmMatch[] = [];
      for (const h of p.holdings) {
        const direct = h.security.toLowerCase().includes(q) || h.issuer.toLowerCase().includes(q) || (h.amc ?? "").toLowerCase().includes(q) || h.sector.toLowerCase().includes(q);
        if (direct) matches.push({ key: p.id + ":" + h.security + ":direct", holding: h, matchType: "direct", effectiveValue: h.value });
        if (includeLookthrough && h.product === "MF" && h.underlyings) {
          for (const u of h.underlyings) {
            if (u.issuer.toLowerCase().includes(q) || u.sector.toLowerCase().includes(q)) {
              matches.push({ key: p.id + ":" + h.security + ":" + u.issuer, holding: h, matchType: "underlying", underlying: u, effectiveValue: +(h.value * u.weight / 100).toFixed(3) });
            }
          }
        }
      }
      if (matches.length) {
        const totalExposure = matches.reduce((s, m) => s + m.effectiveValue, 0);
        groups.push({ clientId: p.id, client: p.client, segment: p.segment, rm: p.rm, aum: p.aum, matches, totalExposure });
      }
    }
    groups.sort((a, b) => b.totalExposure - a.totalExposure);
    return groups;
  }, [query, mode, includeLookthrough]);

  const clientTotalExposure = clientResults.reduce((s, m) => s + m.effectiveValue, 0);
  const firmTotalExposure = firmGroups.reduce((s, g) => s + g.totalExposure, 0);
  const firmTotalMatches = firmGroups.reduce((s, g) => s + g.matches.length, 0);
  const firmTotalAum = firmGroups.reduce((s, g) => s + g.aum, 0);
  const toggle = (k: string) => setExpanded(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n; });

  // Firm-wide top issuer / sector concentration mini-summary (across matched portfolios)
  const firmIssuerSplit = useMemo(() => {
    const m = new Map<string, number>();
    firmGroups.forEach(g => g.matches.forEach(x => {
      const key = x.matchType === "underlying" ? (x.underlying?.issuer ?? x.holding.issuer) : x.holding.issuer;
      m.set(key, (m.get(key) ?? 0) + x.effectiveValue);
    }));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [firmGroups]);

  if (!selectedClient) return <p className="text-sm text-muted-foreground">No client portfolio available.</p>;

  return (
    <Panel title="Security / Issuer Lookup" subtitle={allClients ? "Search a security, issuer, AMC or sector across all client portfolios. Includes MF underlying drilldown." : "Search a security, issuer, AMC or sector within the selected client portfolio. Includes MF underlying drilldown."}>
      {/* Mode + controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-4">
        <div className="md:col-span-3">
          <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Scope</label>
          <div className="mt-1 inline-flex rounded-md border border-border bg-card p-0.5 w-full">
            {([
              { k: "firm" as const, label: "Exposure summary" },
              { k: "client" as const, label: "Selected scope" },
            ]).map(o => (
              <button
                key={o.k}
                onClick={() => { setMode(o.k); setExpanded(new Set()); }}
                className={`flex-1 text-[11px] px-2 py-1.5 rounded ${mode === o.k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >{o.label}</button>
            ))}
          </div>
        </div>
        {mode === "client" && !allClients && (
          <div className="md:col-span-4">
            <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Client</label>
            <select value={clientId} onChange={(e) => { setClientId(e.target.value); setExpanded(new Set()); }} className="mt-1 w-full bg-card border border-border rounded-md px-2 py-1.5 text-xs">
              {clientPortfolios.map(c => <option key={c.id} value={c.id}>{c.client} · {c.segment} · {fmtCr(c.aum)}</option>)}
            </select>
          </div>
        )}
        <div className={mode === "client" && !allClients ? "md:col-span-5" : "md:col-span-9"}>
          <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Search security / issuer / AMC / sector</label>
          <div className="mt-1 flex items-center gap-2 bg-card border border-border rounded-md px-2">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. HDFC Bank, Reliance, Axis AMC, Financials…" className="flex-1 bg-transparent py-1.5 text-xs focus:outline-none" />
            {query && <button onClick={() => setQuery("")} className="text-[10px] text-muted-foreground hover:text-foreground">clear</button>}
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <label className="text-[10px] flex items-center gap-1 text-muted-foreground">
              <input type="checkbox" checked={includeLookthrough} onChange={e => setIncludeLookthrough(e.target.checked)} className="h-3 w-3" />
              Include MF look-through
            </label>
            <span className="text-[10px] text-muted-foreground">·</span>
            {getQuickFilters().map(s => (
              <button key={s} onClick={() => setQuery(s)} className="text-[10px] px-2 py-0.5 rounded border border-border bg-card hover:bg-muted">{s}</button>
            ))}
          </div>
        </div>
      </div>

      {/* ===== Single-client mode ===== */}
      {mode === "client" && (
        <>
          {query && (
            <div className="mb-3 p-3 rounded-md bg-primary/5 border border-primary/20 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs"><span className="font-medium">{clientResults.length}</span> match{clientResults.length === 1 ? "" : "es"} for <span className="font-medium">"{query}"</span> in <span className="font-medium">{allClients ? "all client portfolios" : `${selectedClient.client}'s portfolio`}</span></div>
              <div className="text-xs">Total effective exposure: <span className="font-semibold tabular-nums">{fmtCr(clientTotalExposure)}</span> <span className="text-muted-foreground">({selectedClient.aum ? (clientTotalExposure / selectedClient.aum * 100).toFixed(2) : "0"}% of AUM)</span></div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="text-left p-2 w-6"></th>
                  <th className="text-left p-2">Holding</th>
                  <th className="text-left p-2">Issuer / AMC</th>
                  <th className="text-left p-2">Product</th>
                  <th className="text-left p-2">Match Type</th>
                  <th className="text-right p-2">Holding Value</th>
                  <th className="text-right p-2">Effective Exposure</th>
                </tr>
              </thead>
              <tbody>
                {!query && <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">Enter a security, issuer, AMC or sector to search across {allClients ? "all client holdings" : "all holdings of the selected client"}.</td></tr>}
                {query && clientResults.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">No matches in {allClients ? "any client portfolio" : `${selectedClient.client}'s portfolio`}.</td></tr>}
                {clientResults.map(m => {
                  const isMf = m.holding.product === "MF";
                  const open = expanded.has(m.key);
                  return (
                    <Fragment key={m.key}>
                      <tr className="border-t border-border">
                        <td className="p-2">{isMf ? <button onClick={() => toggle(m.key)} className="text-muted-foreground hover:text-foreground">{open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</button> : null}</td>
                        <td className="p-2 font-medium">{m.holding.security}</td>
                        <td className="p-2">{m.holding.amc ?? m.holding.issuer}</td>
                        <td className="p-2"><span className="px-1.5 py-0.5 rounded bg-muted text-[10px]">{m.holding.product}</span></td>
                        <td className="p-2">{m.matchType === "direct" ? <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/15 text-primary">Direct</span> : <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600">Underlying · {m.underlying?.issuer} ({m.underlying?.weight.toFixed(1)}%)</span>}</td>
                        <td className="text-right p-2 tabular-nums text-muted-foreground">{fmtCr(m.holding.value)}</td>
                        <td className="text-right p-2 tabular-nums font-medium">{fmtCr(m.effectiveValue)}</td>
                      </tr>
                      {isMf && open && (
                        <tr className="bg-muted/20">
                          <td></td>
                          <td colSpan={6} className="p-3">
                            <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1"><PieIcon className="h-3 w-3" /> {m.holding.security} · Underlying issuer breakdown</div>
                            <table className="w-full text-[11px]">
                              <thead className="text-muted-foreground"><tr><th className="text-left py-1">Underlying Issuer</th><th className="text-left py-1">Sector</th><th className="text-right py-1">Weight</th><th className="text-right py-1">Effective Value</th></tr></thead>
                              <tbody>
                                {(m.holding.underlyings ?? []).map(u => (
                                  <tr key={u.issuer} className="border-t border-border/60">
                                    <td className="py-1">{u.issuer}</td>
                                    <td className="py-1 text-muted-foreground">{u.sector}</td>
                                    <td className="text-right py-1 tabular-nums">{u.weight.toFixed(1)}%</td>
                                    <td className="text-right py-1 tabular-nums">{fmtCr(+(m.holding.value * u.weight / 100).toFixed(3))}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ===== Firm-wide mode ===== */}
      {mode === "firm" && (
        <>
          {query && (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
              <div className="p-2.5 rounded-md bg-primary/5 border border-primary/20">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Portfolios w/ exposure</div>
                <div className="text-base font-semibold tabular-nums">{firmGroups.length}<span className="text-[10px] text-muted-foreground font-normal"> / {clientPortfolios.length}</span></div>
              </div>
              <div className="p-2.5 rounded-md bg-card border border-border">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Total matches</div>
                <div className="text-base font-semibold tabular-nums">{firmTotalMatches}</div>
              </div>
              <div className="p-2.5 rounded-md bg-card border border-border">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Aggregate exposure</div>
                <div className="text-base font-semibold tabular-nums">{fmtCr(firmTotalExposure)}</div>
              </div>
              <div className="p-2.5 rounded-md bg-card border border-border">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">% of impacted AUM</div>
                <div className="text-base font-semibold tabular-nums">{firmTotalAum ? (firmTotalExposure / firmTotalAum * 100).toFixed(2) : "0"}%</div>
              </div>
              <div className="p-2.5 rounded-md bg-card border border-border">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Largest holder</div>
                <div className="text-[11px] font-medium truncate">{firmGroups[0]?.client ?? "—"}</div>
                <div className="text-[10px] text-muted-foreground tabular-nums">{firmGroups[0] ? fmtCr(firmGroups[0].totalExposure) : ""}</div>
              </div>
            </div>
          )}

          {query && firmIssuerSplit.length > 1 && (
            <div className="mb-3 p-3 rounded-md bg-card border border-border">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Exposure split by matched issuer ({allClients ? "all clients" : "selected client"})</div>
              <div className="flex flex-wrap gap-2">
                {firmIssuerSplit.map(([iss, val]) => (
                  <div key={iss} className="text-[10px] px-2 py-1 rounded border border-border bg-muted/40">
                    <span className="font-medium">{iss}</span>
                    <span className="text-muted-foreground"> · {fmtCr(val)} ({firmTotalExposure ? (val / firmTotalExposure * 100).toFixed(1) : "0"}%)</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="text-left p-2 w-6"></th>
                  <th className="text-left p-2">Client / Portfolio</th>
                  <th className="text-left p-2">Segment</th>
                  <th className="text-left p-2">RM</th>
                  <th className="text-right p-2">Portfolio AUM</th>
                  <th className="text-center p-2">Matches</th>
                  <th className="text-right p-2">Exposure</th>
                  <th className="text-right p-2">% of Portfolio</th>
                </tr>
              </thead>
              <tbody>
                {!query && <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">Enter a security, issuer, AMC or sector to inspect the selected portfolio.</td></tr>}
                {query && firmGroups.length === 0 && <tr><td colSpan={8} className="p-4 text-center text-muted-foreground">No portfolio across the firm holds "{query}".</td></tr>}
                {firmGroups.map(g => {
                  const open = expanded.has(g.clientId);
                  const pct = g.aum ? (g.totalExposure / g.aum * 100) : 0;
                  const pctTone = pct >= 10 ? "text-rose-600" : pct >= 5 ? "text-amber-600" : "text-foreground";
                  return (
                    <Fragment key={g.clientId}>
                      <tr className="border-t border-border hover:bg-muted/30 cursor-pointer" onClick={() => toggle(g.clientId)}>
                        <td className="p-2"><button className="text-muted-foreground hover:text-foreground">{open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</button></td>
                        <td className="p-2 font-medium">{g.client}</td>
                        <td className="p-2"><span className="text-[10px] px-1.5 py-0.5 rounded bg-muted">{g.segment}</span></td>
                        <td className="p-2 text-muted-foreground">{g.rm}</td>
                        <td className="text-right p-2 tabular-nums text-muted-foreground">{fmtCr(g.aum)}</td>
                        <td className="text-center p-2 tabular-nums">{g.matches.length}</td>
                        <td className="text-right p-2 tabular-nums font-semibold">{fmtCr(g.totalExposure)}</td>
                        <td className={`text-right p-2 tabular-nums font-medium ${pctTone}`}>{pct.toFixed(2)}%</td>
                      </tr>
                      {open && (
                        <tr className="bg-muted/20">
                          <td></td>
                          <td colSpan={7} className="p-3">
                            <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Matching holdings in {g.client}</div>
                            <table className="w-full text-[11px]">
                              <thead className="text-muted-foreground">
                                <tr>
                                  <th className="text-left py-1">Holding</th>
                                  <th className="text-left py-1">Issuer / AMC</th>
                                  <th className="text-left py-1">Product</th>
                                  <th className="text-left py-1">Match</th>
                                  <th className="text-right py-1">Holding Value</th>
                                  <th className="text-right py-1">Effective Exposure</th>
                                </tr>
                              </thead>
                              <tbody>
                                {g.matches.map(m => (
                                  <tr key={m.key} className="border-t border-border/60">
                                    <td className="py-1 font-medium">{m.holding.security}</td>
                                    <td className="py-1">{m.holding.amc ?? m.holding.issuer}</td>
                                    <td className="py-1"><span className="px-1.5 py-0.5 rounded bg-muted text-[10px]">{m.holding.product}</span></td>
                                    <td className="py-1">{m.matchType === "direct"
                                      ? <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/15 text-primary">Direct</span>
                                      : <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600">Underlying · {m.underlying?.issuer} ({m.underlying?.weight.toFixed(1)}%)</span>}
                                    </td>
                                    <td className="text-right py-1 tabular-nums text-muted-foreground">{fmtCr(m.holding.value)}</td>
                                    <td className="text-right py-1 tabular-nums font-medium">{fmtCr(m.effectiveValue)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Panel>
  );
}

// ============================================================
// NEW: Fee Leakage
// ============================================================
function FeeLeakageView() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  // benchmark fee by product (illustrative median)
  const BENCH: Record<string, number> = { MF: 1.10, PMS: 1.80, AIF: 2.00, Equity: 0.20, Bond: 0.40, Cash: 0.00 };
  const rows = useMemo(() => clientPortfolios.map(p => {
    const wFee = p.holdings.reduce((s, h) => s + h.fee * h.value, 0) / p.aum;
    // effective benchmark fee weighted by product mix
    const bench = p.holdings.reduce((s, h) => s + (BENCH[h.product] ?? 1) * h.value, 0) / p.aum;
    const leakBps = (wFee - bench) * 100;
    const leakValue = ((wFee - bench) / 100) * p.aum; // in same currency unit
    const byProduct = new Map<string, { fee: number; val: number }>();
    p.holdings.forEach(h => {
      const cur = byProduct.get(h.product) ?? { fee: 0, val: 0 };
      cur.fee += h.fee * h.value; cur.val += h.value;
      byProduct.set(h.product, cur);
    });
    const topProduct = [...byProduct.entries()].map(([k, v]) => ({ k, avg: v.fee / v.val, bench: BENCH[k] ?? 1, gap: (v.fee / v.val) - (BENCH[k] ?? 1) })).sort((a, b) => b.gap - a.gap)[0];
    return { p, wFee, bench, leakBps, leakValue, topProduct };
  }).sort((a, b) => b.leakBps - a.leakBps), []);

  const chart = rows.slice(0, 12).map(r => ({ name: r.p.client, "Actual Fee": +r.wFee.toFixed(2), "Benchmark Fee": +r.bench.toFixed(2) }));
  const totalLeak = rows.reduce((s, r) => s + Math.max(0, r.leakValue), 0);

  return (
    <>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard icon={<Percent className="h-4 w-4" />} label="Firm Wtd Avg Fee" value={`${(rows.reduce((s, r) => s + r.wFee, 0) / rows.length).toFixed(2)}%`} delta={-0.05} sub="QoQ" reverse />
        <KpiCard icon={<AlertCircle className="h-4 w-4" />} label="Est. Overpayment (annual)" value={fmtCr(totalLeak)} delta={-8.4} sub="QoQ" reverse />
        <KpiCard icon={<TrendingUp className="h-4 w-4" />} label="Portfolios > Benchmark" value={`${rows.filter(r => r.leakBps > 0).length}/${rows.length}`} delta={-5} sub="vs prev" reverse />
        <KpiCard icon={<Award className="h-4 w-4" />} label="Most Efficient" value={rows[rows.length - 1]?.p.client ?? "—"} delta={0} sub="lowest bps" />
      </section>

      <Panel title="Actual vs Benchmark Fee — by Portfolio" subtitle="Weighted average fee (%) compared to product-mix benchmark median">
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={chart}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="name" tick={{ fontSize: 9 }} angle={-20} textAnchor="end" height={60} />
            <YAxis tick={{ fontSize: 10 }} unit="%" />
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="Actual Fee" fill="#ef4444" />
            <Bar dataKey="Benchmark Fee" fill="#10b981" />
          </BarChart>
        </ResponsiveContainer>
      </Panel>

      <Panel title="Fee Leakage Ranking" subtitle="Excess fee over benchmark, in bps and estimated ₹/yr">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left p-2">Client</th>
                <th className="text-left p-2">RM</th>
                <th className="text-right p-2">AUM</th>
                <th className="text-right p-2">Wtd Fee</th>
                <th className="text-right p-2">Bench Fee</th>
                <th className="text-right p-2">Leak (bps)</th>
                <th className="text-right p-2">Est. Overpayment / yr</th>
                <th className="text-left p-2">Worst Product</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const tone = r.leakBps > 40 ? "text-negative" : r.leakBps > 15 ? "text-amber-600" : "text-positive";
                return (
                  <tr key={r.p.id} className="border-t border-border">
                    <td className="p-2 font-medium">{r.p.client}</td>
                    <td className="p-2 text-muted-foreground">{r.p.rm}</td>
                    <td className="text-right p-2 tabular-nums">{fmtCr(r.p.aum)}</td>
                    <td className="text-right p-2 tabular-nums">{r.wFee.toFixed(2)}%</td>
                    <td className="text-right p-2 tabular-nums text-muted-foreground">{r.bench.toFixed(2)}%</td>
                    <td className={`text-right p-2 tabular-nums font-semibold ${tone}`}>{r.leakBps >= 0 ? "+" : ""}{r.leakBps.toFixed(0)}</td>
                    <td className={`text-right p-2 tabular-nums ${tone}`}>{fmtCr(Math.max(0, r.leakValue))}</td>
                    <td className="p-2 text-[10px]">{r.topProduct ? `${r.topProduct.k} · ${(r.topProduct.avg).toFixed(2)}% vs ${r.topProduct.bench.toFixed(2)}%` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

// ============================================================
// NEW: Liquidity Ladder
// ============================================================
function LiquidityLadderView() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const rows = useMemo(() => clientPortfolios.map(p => {
    const b: Record<string, number> = { "T+1": 0, "T+3": 0, "T+30": 0, "Locked": 0 };
    p.holdings.forEach(h => { b[h.liquidity] += h.value; });
    const pct = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v / p.aum * 100]));
    const raiseIn3d = (b["T+1"] + b["T+3"]);
    return { p, b, pct, raiseIn3d };
  }).sort((a, b) => a.raiseIn3d / a.p.aum - b.raiseIn3d / b.p.aum), []);

  const chart = rows.map(r => ({ name: r.p.client, "T+1": +r.pct["T+1"].toFixed(1), "T+3": +r.pct["T+3"].toFixed(1), "T+30": +r.pct["T+30"].toFixed(1), "Locked": +r.pct["Locked"].toFixed(1) }));
  const totals = rows.reduce((acc, r) => { (["T+1","T+3","T+30","Locked"] as const).forEach(k => acc[k] += r.b[k]); return acc; }, { "T+1": 0, "T+3": 0, "T+30": 0, "Locked": 0 } as Record<string, number>);
  const totalAum = rows.reduce((s, r) => s + r.p.aum, 0);
  const LCOLORS: Record<string, string> = { "T+1": "#10b981", "T+3": "#6366f1", "T+30": "#f59e0b", "Locked": "#ef4444" };

  return (
    <>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(["T+1","T+3","T+30","Locked"] as const).map(k => (
          <KpiCard key={k} icon={<Droplet className="h-4 w-4" />} label={`${k} liquidity`} value={`${(totals[k] / totalAum * 100).toFixed(1)}%`} delta={k === "Locked" ? 1.2 : -0.4} sub="selected client" reverse={k === "Locked"} />
        ))}
      </section>

      <Panel title="Liquidity Ladder by Portfolio" subtitle="Share of AUM redeemable in each settlement bucket (stacked, 100%)">
        <ResponsiveContainer width="100%" height={340}>
          <BarChart data={chart} layout="vertical" margin={{ left: 60 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis type="number" tick={{ fontSize: 10 }} unit="%" domain={[0, 100]} />
            <YAxis type="category" dataKey="name" tick={{ fontSize: 9 }} width={140} />
            <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {(["T+1","T+3","T+30","Locked"] as const).map(k => <Bar key={k} dataKey={k} stackId="a" fill={LCOLORS[k]} />)}
          </BarChart>
        </ResponsiveContainer>
      </Panel>

      <Panel title="Stress-Test: Redemption Coverage" subtitle="Cash raisable within 3 days as % of AUM — flag <15%">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left p-2">Client</th>
                <th className="text-right p-2">AUM</th>
                <th className="text-right p-2">T+1</th>
                <th className="text-right p-2">T+3</th>
                <th className="text-right p-2">T+30</th>
                <th className="text-right p-2">Locked</th>
                <th className="text-right p-2">3-day Coverage</th>
                <th className="text-left p-2">Verdict</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const cov = (r.b["T+1"] + r.b["T+3"]) / r.p.aum * 100;
                const verdict = cov < 15 ? { l: "Stressed", c: "bg-negative/15 text-negative" } : cov < 30 ? { l: "Tight", c: "bg-amber-500/15 text-amber-600" } : { l: "Comfortable", c: "bg-positive/15 text-positive" };
                return (
                  <tr key={r.p.id} className="border-t border-border">
                    <td className="p-2 font-medium">{r.p.client}</td>
                    <td className="text-right p-2 tabular-nums">{fmtCr(r.p.aum)}</td>
                    <td className="text-right p-2 tabular-nums">{r.pct["T+1"].toFixed(0)}%</td>
                    <td className="text-right p-2 tabular-nums">{r.pct["T+3"].toFixed(0)}%</td>
                    <td className="text-right p-2 tabular-nums">{r.pct["T+30"].toFixed(0)}%</td>
                    <td className="text-right p-2 tabular-nums">{r.pct["Locked"].toFixed(0)}%</td>
                    <td className="text-right p-2 tabular-nums font-semibold">{cov.toFixed(0)}%</td>
                    <td className="p-2"><span className={classNames("text-[10px] px-1.5 py-0.5 rounded", verdict.c)}>{verdict.l}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

// ============================================================
// NEW: Sector Heatmap (client × sector, look-through)
// ============================================================
function SectorHeatmapView() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const { clients, sectors, matrix, maxCell } = useMemo(() => {
    const bySec = new Map<string, Map<string, number>>();
    const secSet = new Set<string>();
    lookthroughHoldings.forEach(h => {
      const key = h.client;
      if (!bySec.has(key)) bySec.set(key, new Map());
      const m = bySec.get(key)!;
      m.set(h.sector, (m.get(h.sector) ?? 0) + h.value);
      secSet.add(h.sector);
    });
    const clientArr = clientPortfolios.map(p => p.client);
    const sectorArr = [...secSet].sort();
    const mat: Record<string, Record<string, number>> = {};
    let max = 0;
    clientArr.forEach(c => {
      mat[c] = {};
      const p = clientPortfolios.find(x => x.client === c)!;
      sectorArr.forEach(s => {
        const v = (bySec.get(c)?.get(s) ?? 0) / p.aum * 100;
        mat[c][s] = v; if (v > max) max = v;
      });
    });
    return { clients: clientArr, sectors: sectorArr, matrix: mat, maxCell: max };
  }, []);

  return (
    <Panel title="Sector Exposure Heatmap — Client × Sector" subtitle="Look-through sector allocation (% of AUM). Darker = larger position.">
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-separate border-spacing-0">
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th className="text-left p-2 sticky left-0 bg-muted/40 z-10">Client</th>
              {sectors.map(s => <th key={s} className="text-center p-2 rotate-0 whitespace-nowrap">{s}</th>)}
            </tr>
          </thead>
          <tbody>
            {clients.map(c => (
              <tr key={c}>
                <td className="p-2 font-medium sticky left-0 bg-card border-t border-border">{c}</td>
                {sectors.map(s => {
                  const v = matrix[c][s];
                  const intensity = maxCell ? v / maxCell : 0;
                  const style = v > 0 ? { background: `hsla(243, 75%, 59%, ${Math.min(0.75, intensity * 0.85)})`, color: intensity > 0.55 ? "#fff" : undefined } : undefined;
                  return <td key={s} style={style} className="text-center p-2 tabular-nums border-t border-border">{v > 0.5 ? v.toFixed(0) : v > 0 ? "·" : "—"}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[10px] text-muted-foreground mt-3">Values shown are % of that client's AUM. Cells &lt; 0.5% shown as “·”.</p>
    </Panel>
  );
}

// ============================================================
// NEW: Risk Exposure (deterministic proxies: beta, vol, VaR)
// ============================================================
function seededRand(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967295; };
}
function RiskExposureView() {
  const { clientPortfolios, flatHoldings, lookthroughHoldings } = usePortfolioScope();
  const rows = useMemo(() => clientPortfolios.map(p => {
    const r = seededRand(p.id);
    const eqW = p.holdings.filter(h => h.assetClass === "Equity").reduce((s, h) => s + h.value, 0) / p.aum;
    const altW = p.holdings.filter(h => h.assetClass === "Alternates").reduce((s, h) => s + h.value, 0) / p.aum;
    const beta = +(0.55 + eqW * 0.75 + altW * 0.15 + (r() - 0.5) * 0.1).toFixed(2);
    const vol = +(6 + eqW * 14 + altW * 6 + (r() - 0.5) * 2).toFixed(1); // annualised %
    const var95 = +(vol * 1.65).toFixed(1);
    const sharpe = +((p.ytdReturn - 6) / Math.max(vol, 1) + (r() - 0.5) * 0.1).toFixed(2);
    const maxDD = +(-(8 + vol * 0.55 + (r() * 4))).toFixed(1);
    return { p, beta, vol, var95, sharpe, maxDD };
  }).sort((a, b) => b.vol - a.vol), []);

  const scatter = rows.map(r => ({ x: r.vol, y: r.p.ytdReturn, z: r.p.aum, name: r.p.client }));

  return (
    <>
      <Panel title="Risk-Return Map" subtitle="Portfolio YTD return vs annualised volatility. Bubble size = AUM.">
        <ResponsiveContainer width="100%" height={320}>
          <ScatterChart margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis type="number" dataKey="x" name="Volatility" unit="%" tick={{ fontSize: 10 }} label={{ value: "Volatility (ann.)", position: "insideBottom", offset: -5, style: { fontSize: 10, fill: "var(--muted-foreground)" } }} />
            <YAxis type="number" dataKey="y" name="YTD Return" unit="%" tick={{ fontSize: 10 }} label={{ value: "YTD Return", angle: -90, position: "insideLeft", style: { fontSize: 10, fill: "var(--muted-foreground)" } }} />
            <ZAxis type="number" dataKey="z" range={[60, 500]} />
            <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", fontSize: 12 }}
              formatter={(v: number | string, k: string) => [typeof v === "number" ? v.toFixed(1) : v, k]}
              labelFormatter={() => ""}
              content={({ active, payload }) => active && payload && payload.length ? (
                <div className="bg-card border border-border rounded p-2 text-[11px]">
                  <div className="font-medium">{(payload[0].payload as any).name}</div>
                  <div>Vol: {(payload[0].payload as any).x.toFixed(1)}%</div>
                  <div>YTD: {(payload[0].payload as any).y.toFixed(1)}%</div>
                  <div>AUM: {fmtCr((payload[0].payload as any).z)}</div>
                </div>
              ) : null}
            />
            <Scatter data={scatter} fill="#6366f1" />
          </ScatterChart>
        </ResponsiveContainer>
      </Panel>

      <Panel title="Risk Metrics by Portfolio" subtitle="Beta, volatility, 95% VaR (1-day, parametric proxy), Sharpe & max drawdown">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left p-2">Client</th>
                <th className="text-left p-2">Segment</th>
                <th className="text-right p-2">AUM</th>
                <th className="text-right p-2">Beta</th>
                <th className="text-right p-2">Vol (ann.)</th>
                <th className="text-right p-2">VaR 95%</th>
                <th className="text-right p-2">Sharpe</th>
                <th className="text-right p-2">Max DD</th>
                <th className="text-left p-2">Risk Band</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const band = r.vol > 16 ? { l: "Aggressive", c: "bg-negative/15 text-negative" } : r.vol > 11 ? { l: "Growth", c: "bg-amber-500/15 text-amber-600" } : r.vol > 7 ? { l: "Balanced", c: "bg-primary/15 text-primary" } : { l: "Conservative", c: "bg-positive/15 text-positive" };
                return (
                  <tr key={r.p.id} className="border-t border-border">
                    <td className="p-2 font-medium">{r.p.client}</td>
                    <td className="p-2 text-muted-foreground">{r.p.segment}</td>
                    <td className="text-right p-2 tabular-nums">{fmtCr(r.p.aum)}</td>
                    <td className="text-right p-2 tabular-nums">{r.beta.toFixed(2)}</td>
                    <td className="text-right p-2 tabular-nums">{r.vol.toFixed(1)}%</td>
                    <td className="text-right p-2 tabular-nums text-negative">-{r.var95.toFixed(1)}%</td>
                    <td className={`text-right p-2 tabular-nums font-medium ${r.sharpe >= 0.5 ? "text-positive" : r.sharpe >= 0 ? "text-amber-600" : "text-negative"}`}>{r.sharpe.toFixed(2)}</td>
                    <td className="text-right p-2 tabular-nums text-negative">{r.maxDD.toFixed(1)}%</td>
                    <td className="p-2"><span className={classNames("text-[10px] px-1.5 py-0.5 rounded", band.c)}>{band.l}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

// ---- Risk-Adjusted Ratios & Attribution helpers ----
// Deterministic pseudo-random monthly return generator seeded by portfolio id,
// so numbers stay stable across renders while looking realistic per portfolio.
function seededRandNum(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}
function hashStrRR(s: string) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function buildMonthlySeries(p: ClientPortfolio) {
  const rand = seededRandNum(hashStrRR(p.id));
  const gauss = () => {
    const u = Math.max(1e-9, rand()), v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const pMonMean = p.ytdReturn / 12;
  const bMonMean = p.benchmarkReturn / 12;
  const pVol = 4.2 + rand() * 2.4;   // % monthly
  const bVol = 3.6 + rand() * 1.6;
  const rho = 0.55 + rand() * 0.35;  // correlation of portfolio with benchmark
  const months: { m: string; port: number; bench: number }[] = [];
  const monthLabels = MONTHS;
  for (let i = 0; i < 36; i++) {
    const z1 = gauss(), z2 = gauss();
    const bench = bMonMean + bVol * z1;
    const port  = pMonMean + pVol * (rho * z1 + Math.sqrt(1 - rho * rho) * z2);
    months.push({ m: monthLabels[i % 12] + " " + (26 - Math.floor((35 - i) / 12)), port, bench });
  }
  return months;
}
function mean(a: number[]) { return a.reduce((s, x) => s + x, 0) / (a.length || 1); }
function stdev(a: number[]) {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / Math.max(1, a.length - 1));
}
function covariance(a: number[], b: number[]) {
  const ma = mean(a), mb = mean(b);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - ma) * (b[i] - mb);
  return s / Math.max(1, a.length - 1);
}

function computeRiskRatios(p: ClientPortfolio, rfAnnualPct: number) {
  const series = buildMonthlySeries(p);
  const port = series.map(s => s.port);
  const bench = series.map(s => s.bench);
  const active = port.map((v, i) => v - bench[i]);

  const rfMon = rfAnnualPct / 12;
  const excessPort = port.map(v => v - rfMon);
  const excessBench = bench.map(v => v - rfMon);

  const portMeanA = mean(port) * 12;
  const benchMeanA = mean(bench) * 12;
  const activeMeanA = mean(active) * 12;
  const portVolA = stdev(port) * Math.sqrt(12);
  const benchVolA = stdev(bench) * Math.sqrt(12);
  const trackingErrA = stdev(active) * Math.sqrt(12);

  const covPB = covariance(port, bench);
  const varB = covariance(bench, bench);
  const beta = varB === 0 ? 0 : covPB / varB;
  const alphaA = (mean(excessPort) - beta * mean(excessBench)) * 12;

  const sharpe = portVolA === 0 ? 0 : (portMeanA - rfAnnualPct) / portVolA;
  const info = trackingErrA === 0 ? 0 : activeMeanA / trackingErrA;
  const treynor = beta === 0 ? 0 : (portMeanA - rfAnnualPct) / beta;
  const downside = Math.sqrt(
    excessPort.reduce((s, x) => s + (x < 0 ? x * x : 0), 0) / Math.max(1, excessPort.length - 1)
  ) * Math.sqrt(12);
  const sortino = downside === 0 ? 0 : (portMeanA - rfAnnualPct) / downside;
  const benchSharpe = benchVolA === 0 ? 0 : (benchMeanA - rfAnnualPct) / benchVolA;

  return {
    series, port, bench, active,
    portMeanA, benchMeanA, activeMeanA, portVolA, benchVolA, trackingErrA,
    beta, alphaA, sharpe, info, treynor, sortino, downside, benchSharpe,
    rfAnnualPct,
  };
}

// Brinson–Fachler attribution across 4 asset classes: computes allocation,
// selection and interaction effects vs. the client's IPS policy weights.
function computeBFAttribution(p: ClientPortfolio) {
  const classes = ["Equity", "Fixed Income", "Alternates", "Cash"] as const;
  const policy: Record<string, number> = {
    "Equity": p.ipsEquity / 100,
    "Fixed Income": p.ipsFI / 100,
    "Alternates": p.ipsAlt / 100,
    "Cash": p.ipsCash / 100,
  };
  const actualVal: Record<string, number> = { "Equity": 0, "Fixed Income": 0, "Alternates": 0, "Cash": 0 };
  p.holdings.forEach(h => { actualVal[h.assetClass] = (actualVal[h.assetClass] ?? 0) + h.value; });
  const actual: Record<string, number> = {};
  for (const c of classes) actual[c] = (actualVal[c] ?? 0) / p.aum;

  // deterministic per-portfolio, per-class returns for benchmark & segment
  const rand = seededRandNum(hashStrRR(p.id + "bf"));
  const benchClass: Record<string, number> = {
    "Equity": 12 + (rand() * 6 - 3),
    "Fixed Income": 7 + (rand() * 2 - 1),
    "Alternates": 9 + (rand() * 4 - 2),
    "Cash": 6.5 + (rand() * 0.6 - 0.3),
  };
  const portClass: Record<string, number> = {};
  for (const c of classes) portClass[c] = benchClass[c] + (rand() * 6 - 3);

  const benchTotal = classes.reduce((s, c) => s + policy[c] * benchClass[c], 0);

  const rows = classes.map(c => {
    const wP = actual[c] ?? 0;
    const wB = policy[c] ?? 0;
    const rP = portClass[c];
    const rB = benchClass[c];
    // Brinson–Fachler: uses (rB - benchTotal) for allocation
    const allocation = (wP - wB) * (rB - benchTotal);
    const selection = wB * (rP - rB);
    const interaction = (wP - wB) * (rP - rB);
    return { c, wP: wP * 100, wB: wB * 100, rP, rB, allocation, selection, interaction, total: allocation + selection + interaction };
  });
  const totals = rows.reduce((acc, r) => ({
    allocation: acc.allocation + r.allocation,
    selection: acc.selection + r.selection,
    interaction: acc.interaction + r.interaction,
    total: acc.total + r.total,
  }), { allocation: 0, selection: 0, interaction: 0, total: 0 });
  const portTotal = classes.reduce((s, c) => s + (actual[c] ?? 0) * portClass[c], 0);
  return { rows, totals, benchTotal, portTotal };
}

function RatioTile({ label, value, hint, tone = "neutral" }: { label: string; value: string; hint?: string; tone?: "good" | "bad" | "neutral" }) {
  const cls = tone === "good" ? "text-positive" : tone === "bad" ? "text-negative" : "text-foreground";
  return (
    <div className="bg-muted/30 border border-border rounded-md p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`text-xl font-semibold tabular-nums mt-1 ${cls}`}>{value}</div>
      {hint && <div className="text-[10px] text-muted-foreground mt-1">{hint}</div>}
    </div>
  );
}

/** Risk-free rate used for the ratios behind Portfolio Actions (same default as Risk-Adjusted Ratios). */
const ACTIONS_RF_PCT = 6.75;
function PortfolioActionsView() {
  const { selected: p, lookthroughHoldings, allClients } = usePortfolioScope();
  const metrics = useMemo(() => {
    if (!p) return null;
    const r = computeRiskRatios(p, ACTIONS_RF_PCT);
    return { sharpe: r.sharpe, benchSharpe: r.benchSharpe, sortino: r.sortino, info: r.info, beta: r.beta, portVol: r.portVolA, benchVol: r.benchVolA, trackingErr: r.trackingErrA };
  }, [p]);
  if (!p || !metrics) return <p className="text-sm text-muted-foreground">No client portfolio available.</p>;
  return <PortfolioActions portfolio={p} lookthrough={lookthroughHoldings} metrics={metrics} allClients={allClients} />;
}

function RiskRatiosView() {
  const { selected: p } = usePortfolioScope();
  const [rf, setRf] = useState(6.75); // 91-D T-bill proxy, %
  const r = useMemo(() => p ? computeRiskRatios(p, rf) : null, [p, rf]);
  const cum = useMemo(() => {
    if (!r) return [];
    let cp = 100, cb = 100;
    return r.series.map(s => { cp *= 1 + s.port / 100; cb *= 1 + s.bench / 100; return { m: s.m, Portfolio: +cp.toFixed(2), Benchmark: +cb.toFixed(2) }; });
  }, [r]);

  if (!p || !r) return <p className="text-sm text-muted-foreground">No client portfolio available.</p>;

  return (
    <>
      <Panel
        title="Risk-Adjusted Performance"
        subtitle={`${p.client} vs ${p.benchmark} — 36-month synthetic series, annualised`}
        right={
          <div className="flex items-end gap-2">
            <div>
              <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Risk-free (%)</label>
              <input
                type="number" step={0.25} value={rf}
                onChange={e => setRf(Number(e.target.value) || 0)}
                className="mt-1 w-24 bg-card border border-border rounded-md px-2 py-1.5 text-xs tabular-nums"
              />
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <RatioTile label="Portfolio Return (a)" value={pct(r.portMeanA)} tone={r.portMeanA >= 0 ? "good" : "bad"} hint="Annualised, gross" />
          <RatioTile label="Benchmark Return (a)" value={pct(r.benchMeanA)} hint={p.benchmark} />
          <RatioTile label="Active Return (a)" value={pct(r.activeMeanA)} tone={r.activeMeanA >= 0 ? "good" : "bad"} hint="Portfolio − Benchmark" />
          <RatioTile label="Alpha (Jensen, a)" value={pct(r.alphaA)} tone={r.alphaA >= 0 ? "good" : "bad"} hint={`β = ${r.beta.toFixed(2)}`} />
          <RatioTile label="Tracking Error (a)" value={`${r.trackingErrA.toFixed(2)}%`} hint="σ of active returns" />
          <RatioTile label="Portfolio Vol (a)" value={`${r.portVolA.toFixed(2)}%`} hint={`Bench σ ${r.benchVolA.toFixed(2)}%`} />
          <RatioTile label="Sharpe Ratio" value={r.sharpe.toFixed(2)} tone={r.sharpe >= 1 ? "good" : r.sharpe < 0 ? "bad" : "neutral"} hint={`Bench Sharpe ${r.benchSharpe.toFixed(2)}`} />
          <RatioTile label="Information Ratio" value={r.info.toFixed(2)} tone={r.info >= 0.5 ? "good" : r.info < 0 ? "bad" : "neutral"} hint="Active / TE" />
          <RatioTile label="Treynor Ratio" value={r.treynor.toFixed(2)} tone={r.treynor >= 0 ? "good" : "bad"} hint="(Rp − Rf) / β" />
          <RatioTile label="Sortino Ratio" value={r.sortino.toFixed(2)} tone={r.sortino >= 1 ? "good" : r.sortino < 0 ? "bad" : "neutral"} hint={`Downside σ ${r.downside.toFixed(2)}%`} />
          <RatioTile label="Beta (vs bench)" value={r.beta.toFixed(2)} hint={r.beta > 1 ? "More volatile than benchmark" : "Less volatile"} />
          <RatioTile label="Risk-free used" value={`${rf.toFixed(2)}%`} hint="Editable above" />
        </div>
      </Panel>

      <Panel title="Growth of 100 — Portfolio vs Benchmark" subtitle="Cumulative rebased to 100 at the start of the 36-month window">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={cum}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
              <XAxis dataKey="m" tick={{ fontSize: 10 }} interval={2} />
              <YAxis tick={{ fontSize: 10 }} domain={["auto", "auto"]} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Line type="monotone" dataKey="Portfolio" stroke="#6366f1" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="Benchmark" stroke="#10b981" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel title="How to read these ratios" subtitle="Quick reference for reviewing risk-adjusted performance">
        <ul className="text-[11px] text-muted-foreground space-y-1 list-disc pl-5">
          <li><b className="text-foreground">Sharpe</b> — excess return per unit of total risk. &gt;1 solid, &gt;2 excellent.</li>
          <li><b className="text-foreground">Information Ratio</b> — active return per unit of tracking error. &gt;0.5 shows persistent skill.</li>
          <li><b className="text-foreground">Treynor</b> — excess return per unit of market (β) risk. Compare only within a peer group.</li>
          <li><b className="text-foreground">Active Return</b> — arithmetic outperformance vs benchmark, before fees.</li>
          <li><b className="text-foreground">Jensen's α</b> — return above what β alone would predict. Positive = value added.</li>
        </ul>
      </Panel>
    </>
  );
}

function AttributionView() {
  const { selected: p } = usePortfolioScope();
  const bf = useMemo(() => p ? computeBFAttribution(p) : null, [p]);
  if (!p || !bf) return <p className="text-sm text-muted-foreground">No client portfolio available.</p>;
  const chartData = bf.rows.map(r => ({
    name: r.c, Allocation: +r.allocation.toFixed(2), Selection: +r.selection.toFixed(2), Interaction: +r.interaction.toFixed(2),
  }));

  return (
    <>
      <Panel
        title="Performance Attribution — Brinson–Fachler"
        subtitle={`Decomposes active return of ${p.client} vs ${p.benchmark} into allocation, selection & interaction effects`}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          <RatioTile label="Portfolio Return" value={pct(bf.portTotal)} tone={bf.portTotal >= bf.benchTotal ? "good" : "bad"} hint="Weighted class returns" />
          <RatioTile label="Benchmark Return" value={pct(bf.benchTotal)} hint="Policy weights × bench" />
          <RatioTile label="Active Return" value={pct(bf.portTotal - bf.benchTotal)} tone={bf.portTotal - bf.benchTotal >= 0 ? "good" : "bad"} hint="Portfolio − Benchmark" />
          <RatioTile label="Sum of Effects" value={pct(bf.totals.total)} hint="Allocation + Selection + Interaction" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left p-2">Asset Class</th>
                <th className="text-right p-2">Actual W%</th>
                <th className="text-right p-2">Policy W%</th>
                <th className="text-right p-2">Portfolio R%</th>
                <th className="text-right p-2">Benchmark R%</th>
                <th className="text-right p-2">Allocation</th>
                <th className="text-right p-2">Selection</th>
                <th className="text-right p-2">Interaction</th>
                <th className="text-right p-2">Total</th>
              </tr>
            </thead>
            <tbody>
              {bf.rows.map(r => (
                <tr key={r.c} className="border-t border-border">
                  <td className="p-2 font-medium">{r.c}</td>
                  <td className="text-right p-2 tabular-nums">{r.wP.toFixed(1)}</td>
                  <td className="text-right p-2 tabular-nums text-muted-foreground">{r.wB.toFixed(1)}</td>
                  <td className="text-right p-2 tabular-nums">{r.rP.toFixed(2)}</td>
                  <td className="text-right p-2 tabular-nums text-muted-foreground">{r.rB.toFixed(2)}</td>
                  <td className={classNames("text-right p-2 tabular-nums", clsPct(r.allocation))}>{pct(r.allocation, 2)}</td>
                  <td className={classNames("text-right p-2 tabular-nums", clsPct(r.selection))}>{pct(r.selection, 2)}</td>
                  <td className={classNames("text-right p-2 tabular-nums", clsPct(r.interaction))}>{pct(r.interaction, 2)}</td>
                  <td className={classNames("text-right p-2 tabular-nums font-semibold", clsPct(r.total))}>{pct(r.total, 2)}</td>
                </tr>
              ))}
              <tr className="border-t border-border bg-muted/30 font-semibold">
                <td className="p-2">Total</td>
                <td className="p-2" colSpan={4}></td>
                <td className={classNames("text-right p-2 tabular-nums", clsPct(bf.totals.allocation))}>{pct(bf.totals.allocation, 2)}</td>
                <td className={classNames("text-right p-2 tabular-nums", clsPct(bf.totals.selection))}>{pct(bf.totals.selection, 2)}</td>
                <td className={classNames("text-right p-2 tabular-nums", clsPct(bf.totals.interaction))}>{pct(bf.totals.interaction, 2)}</td>
                <td className={classNames("text-right p-2 tabular-nums", clsPct(bf.totals.total))}>{pct(bf.totals.total, 2)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Attribution Effects by Asset Class" subtitle="Stacked contribution to active return (%)">
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Allocation" stackId="a" fill="#6366f1" />
              <Bar dataKey="Selection"  stackId="a" fill="#10b981" />
              <Bar dataKey="Interaction" stackId="a" fill="#f59e0b" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel title="Method note — Brinson–Fachler" subtitle="How the effects are computed">
        <ul className="text-[11px] text-muted-foreground space-y-1 list-disc pl-5">
          <li><b className="text-foreground">Allocation</b> = (wP − wB) × (rB − R<sub>B</sub>) — value added by over/underweighting classes that beat the total benchmark.</li>
          <li><b className="text-foreground">Selection</b> = wB × (rP − rB) — value added by picking securities within each class.</li>
          <li><b className="text-foreground">Interaction</b> = (wP − wB) × (rP − rB) — joint effect of allocation and selection decisions.</li>
          <li>Policy weights come from the client's IPS; asset-class returns are illustrative for this demo.</li>
        </ul>
      </Panel>
    </>
  );
}



// ============================================================
// UI atoms
// ============================================================
function Panel({ title, subtitle, children, className = "", right }: { title: string; subtitle?: string; children: React.ReactNode; className?: string; right?: React.ReactNode }) {
  return (
    <div className={`bg-card border border-border rounded-lg p-4 ${className}`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {subtitle && <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

function KpiCard({ icon, label, value, delta, sub, reverse = false }: { icon: React.ReactNode; label: string; value: string; delta: number; sub: string; reverse?: boolean }) {
  const good = reverse ? delta < 0 : delta >= 0;
  return (
    <div className="bg-card border border-border rounded-lg p-4">
      <div className="flex items-center justify-between">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <span className="text-primary">{icon}</span>{label}
        </div>
        <span className={`text-[11px] font-medium flex items-center gap-0.5 ${good ? "text-positive" : "text-negative"}`}>
          {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
          {pct(delta)} <span className="text-muted-foreground font-normal">{sub}</span>
        </span>
      </div>
      <div className="text-2xl font-semibold mt-2 tabular-nums">{value}</div>
    </div>
  );
}

function MiniStat({ icon, label, value, delta, suffix = "%", reverse = false }: { icon: React.ReactNode; label: string; value: string; delta: number; suffix?: string; reverse?: boolean }) {
  const good = reverse ? delta < 0 : delta >= 0;
  return (
    <div className="bg-card border border-border rounded-lg p-3 flex items-center gap-3">
      <div className="h-9 w-9 rounded-md bg-primary/10 text-primary flex items-center justify-center">
        <span className="[&>svg]:h-4 [&>svg]:w-4">{icon}</span>
      </div>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
        <div className="text-sm font-semibold tabular-nums">{value}</div>
        <div className={`text-[10px] tabular-nums ${good ? "text-positive" : "text-negative"}`}>
          {delta >= 0 ? "+" : ""}{delta}{suffix} YoY
        </div>
      </div>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div>
      {label && <label className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</label>}
      <select value={value} onChange={e => onChange(e.target.value)} className="mt-1 w-full bg-card border border-border rounded-md px-2 py-1.5 text-xs">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function ChipFilter<T extends string>({ label, all, value, onChange, display }: { label: string; all: readonly T[] | T[]; value: T[]; onChange: (v: T[]) => void; display?: (v: T) => string }) {
  const [open, setOpen] = useState(false);
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
  const dn = (v: T) => display ? display(v) : v;
  return (
    <div className="relative">
      <label className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1"><Filter className="h-2.5 w-2.5" />{label}</label>
      <button onClick={() => setOpen(o => !o)} className="mt-1 w-full text-left bg-card border border-border rounded-md px-2 py-1.5 text-xs flex items-center justify-between hover:bg-muted">
        <span className="truncate">{value.length === 0 ? "All" : value.length === 1 ? dn(value[0]) : `${value.length} selected`}</span>
        <ChevronDown className="h-3 w-3 text-muted-foreground" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 mt-1 w-full bg-card border border-border rounded-md shadow-lg max-h-60 overflow-y-auto">
            <button onClick={() => onChange([])} className="w-full text-left px-2 py-1.5 text-[11px] hover:bg-muted border-b border-border text-muted-foreground">Clear all</button>
            {all.map(v => (
              <label key={v} className="flex items-center gap-2 px-2 py-1.5 text-[11px] hover:bg-muted cursor-pointer">
                <input type="checkbox" checked={value.includes(v)} onChange={() => toggle(v)} className="h-3 w-3" />
                {dn(v)}
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// FIRM-LEVEL FUND EXPOSURE & OVERLAP
// ============================================================
type FundAgg = {
  fund: string;
  amc: string;
  assetClass: Holding["assetClass"];
  value: number;
  clients: { client: string; id: string; value: number }[];
  underlyings: { issuer: string; sector: string; weight: number }[];
};

function useFundAggregates(scope: string) {
  return useMemo(() => {
    const ports = scope === "ALL" ? clientPortfolios : clientPortfolios.filter(p => p.id === scope);
    const m = new Map<string, FundAgg>();
    for (const p of ports) {
      for (const h of p.holdings) {
        if (h.product !== "MF") continue;
        const cur = m.get(h.security) ?? {
          fund: h.security, amc: h.amc ?? "—", assetClass: h.assetClass,
          value: 0, clients: [], underlyings: h.underlyings ?? [],
        };
        cur.value += h.value;
        cur.clients.push({ client: p.client, id: p.id, value: h.value });
        m.set(h.security, cur);
      }
    }
    const funds = [...m.values()].sort((a, b) => b.value - a.value);
    const totalMf = funds.reduce((s, f) => s + f.value, 0);

    // Look-through underlying issuer exposure
    const iss = new Map<string, { issuer: string; sector: string; value: number; funds: Set<string> }>();
    for (const f of funds) {
      for (const u of f.underlyings) {
        if (u.issuer === "Others") continue;
        const cur = iss.get(u.issuer) ?? { issuer: u.issuer, sector: u.sector, value: 0, funds: new Set<string>() };
        cur.value += f.value * (u.weight / 100);
        cur.funds.add(f.fund);
        iss.set(u.issuer, cur);
      }
    }
    const issuers = [...iss.values()].sort((a, b) => b.value - a.value);
    return { funds, totalMf, issuers, portfolios: ports };
  }, [scope]);
}

/** Pairwise overlap: sum of min(weight) over common named underlyings. */
function overlapPct(a: FundAgg, b: FundAgg) {
  if (a.fund === b.fund) return 100;
  const bw = new Map(b.underlyings.filter(u => u.issuer !== "Others").map(u => [u.issuer, u.weight]));
  let s = 0;
  for (const u of a.underlyings) {
    if (u.issuer === "Others") continue;
    const w = bw.get(u.issuer);
    if (w != null) s += Math.min(u.weight, w);
  }
  return s;
}

function FundOverlapModule() {
  const [scope, setScope] = useState<string>("ALL");
  const [topN, setTopN] = useState(8);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { funds, totalMf, issuers, portfolios } = useFundAggregates(scope);

  const top = funds.slice(0, topN);
  const matrix = useMemo(() => top.map(a => top.map(b => overlapPct(a, b))), [top]);

  const pairs = useMemo(() => {
    const out: { a: string; b: string; ov: number }[] = [];
    for (let i = 0; i < top.length; i++)
      for (let j = i + 1; j < top.length; j++)
        out.push({ a: top[i].fund, b: top[j].fund, ov: matrix[i]?.[j] ?? 0 });
    return out.sort((x, y) => y.ov - x.ov).slice(0, 6);
  }, [top, matrix]);

  const scopeLabel = scope === "ALL" ? "All clients (firm-wide)" : (portfolios[0]?.client ?? "—");

  return (
    <Panel
      title="Mutual Fund Exposure & Overlap"
      subtitle={`Top schemes held ${scope === "ALL" ? "across every client portfolio" : "in this portfolio"}, their look-through underlying holdings, and pairwise overlap — ${scopeLabel}`}
      right={
        <div className="flex items-center gap-2">
          <Select
            label="Scope"
            value={scope}
            onChange={setScope}
            options={[{ value: "ALL", label: "All clients (firm-wide)" }, ...clientPortfolios.map(p => ({ value: p.id, label: p.client }))]}
          />
          <Select
            label="Top funds"
            value={String(topN)}
            onChange={v => setTopN(Number(v))}
            options={[6, 8, 10, 12].map(n => ({ value: String(n), label: `Top ${n}` }))}
          />
        </div>
      }
    >
      <div className="space-y-5">
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStat icon={<Briefcase />} label="MF Exposure" value={fmtCr(totalMf)} delta={6.2} />
          <MiniStat icon={<Layers />} label="Distinct Schemes" value={String(funds.length)} delta={0} suffix="" />
          <MiniStat icon={<Users />} label="Portfolios in Scope" value={String(portfolios.length)} delta={0} suffix="" />
          <MiniStat icon={<AlertTriangle />} label="Pairs Overlap >20%" value={String(pairs.filter(p => p.ov > 20).length)} delta={0} suffix="" reverse />
        </section>

        {/* Top funds table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th className="text-left p-2 w-6"></th>
                <th className="text-left p-2">Scheme</th>
                <th className="text-left p-2">AMC</th>
                <th className="text-left p-2">Asset Class</th>
                <th className="text-right p-2">Exposure</th>
                <th className="text-right p-2">% of MF book</th>
                <th className="text-right p-2">Clients</th>
                <th className="text-left p-2 w-40">Share</th>
              </tr>
            </thead>
            <tbody>
              {top.map(f => {
                const share = totalMf ? (f.value / totalMf) * 100 : 0;
                const isOpen = expanded === f.fund;
                return (
                  <Fragment key={f.fund}>
                    <tr className="border-t border-border hover:bg-muted/30 cursor-pointer" onClick={() => setExpanded(isOpen ? null : f.fund)}>
                      <td className="p-2 text-muted-foreground">{isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}</td>
                      <td className="p-2 font-medium">{f.fund}</td>
                      <td className="p-2 text-muted-foreground">{f.amc}</td>
                      <td className="p-2 text-muted-foreground">{f.assetClass}</td>
                      <td className="text-right p-2 tabular-nums">{fmtCr(f.value)}</td>
                      <td className="text-right p-2 tabular-nums font-medium">{share.toFixed(1)}%</td>
                      <td className="text-right p-2 tabular-nums">{f.clients.length}</td>
                      <td className="p-2">
                        <div className="h-1.5 bg-muted rounded"><div className="h-1.5 rounded bg-primary" style={{ width: `${Math.min(100, share * 3)}%` }} /></div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-muted/20 border-t border-border">
                        <td></td>
                        <td colSpan={7} className="p-3">
                          <div className="grid md:grid-cols-2 gap-4">
                            <div>
                              <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1.5">Underlying holdings (look-through)</div>
                              {f.underlyings.length === 0 ? (
                                <div className="text-[11px] text-muted-foreground">No look-through data for this scheme.</div>
                              ) : f.underlyings.map(u => (
                                <div key={u.issuer} className="flex items-center justify-between gap-2 py-0.5">
                                  <span className="text-[11px]">{u.issuer} <span className="text-muted-foreground">· {u.sector}</span></span>
                                  <span className="text-[11px] tabular-nums text-muted-foreground">{u.weight.toFixed(1)}% · {fmtCr(f.value * u.weight / 100)}</span>
                                </div>
                              ))}
                            </div>
                            <div>
                              <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1.5">Held by</div>
                              {f.clients.sort((a, b) => b.value - a.value).map(c => (
                                <div key={c.id} className="flex items-center justify-between gap-2 py-0.5">
                                  <button className="text-[11px] text-primary hover:underline" onClick={(e) => { e.stopPropagation(); setScope(c.id); setExpanded(null); }}>{c.client}</button>
                                  <span className="text-[11px] tabular-nums text-muted-foreground">{fmtCr(c.value)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Overlap matrix */}
        <div>
          <div className="text-[11px] text-muted-foreground flex items-center gap-1 mb-2"><Layers className="h-3 w-3" /> Pairwise overlap matrix (% of common underlying weight)</div>
          {top.length < 2 ? (
            <div className="text-[11px] text-muted-foreground py-3">Need at least two schemes in scope to compute overlap.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="text-xs">
                <thead>
                  <tr>
                    <th></th>
                    {top.map(f => (
                      <th key={f.fund} className="px-1 py-1 text-[9px] font-normal text-muted-foreground -rotate-45 origin-left h-24 align-bottom whitespace-nowrap">{f.fund}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {top.map((row, i) => (
                    <tr key={row.fund}>
                      <td className="pr-2 py-1 text-[10px] text-muted-foreground whitespace-nowrap max-w-[220px] truncate">{row.fund}</td>
                      {matrix[i].map((v, j) => (
                        <td key={j} className="text-center tabular-nums text-[10px] w-12 h-8"
                          style={{ background: `rgba(239, 68, 68, ${0.06 + Math.min(1, v / 60) * 0.7})` }}>
                          {v.toFixed(0)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pairs.length > 0 && (
            <div className="mt-3 grid md:grid-cols-2 gap-2">
              {pairs.map(p => (
                <div key={p.a + p.b} className="flex items-center justify-between border border-border rounded-md px-2.5 py-1.5">
                  <span className="text-[11px]">{p.a} <span className="text-muted-foreground">vs</span> {p.b}</span>
                  <span className={classNames("text-[11px] tabular-nums font-semibold", p.ov > 20 ? "text-negative" : p.ov > 10 ? "text-amber-600" : "text-muted-foreground")}>{p.ov.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Look-through issuer exposure */}
        <div>
          <div className="text-[11px] text-muted-foreground flex items-center gap-1 mb-2"><Search className="h-3 w-3" /> Aggregate look-through exposure to underlying companies</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="text-left p-2">Company</th>
                  <th className="text-left p-2">Sector</th>
                  <th className="text-right p-2">Look-through exposure</th>
                  <th className="text-right p-2">% of MF book</th>
                  <th className="text-left p-2">Via schemes</th>
                </tr>
              </thead>
              <tbody>
                {issuers.slice(0, 15).map(i => (
                  <tr key={i.issuer} className="border-t border-border">
                    <td className="p-2 font-medium">{i.issuer}</td>
                    <td className="p-2 text-muted-foreground">{i.sector}</td>
                    <td className="text-right p-2 tabular-nums">{fmtCr(i.value)}</td>
                    <td className="text-right p-2 tabular-nums">{totalMf ? (i.value / totalMf * 100).toFixed(2) : "0.00"}%</td>
                    <td className="p-2 text-[10px] text-muted-foreground">{[...i.funds].join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-[10px] text-muted-foreground italic">
          Overlap is computed from published scheme underlying weights: the sum of the smaller weight for every company two schemes share. Unnamed residual holdings are excluded, so figures are conservative.
        </p>
      </div>
    </Panel>
  );
}
