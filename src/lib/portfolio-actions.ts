// Corrective actions for a client portfolio: against a house model portfolio,
// and to improve risk-adjusted performance. Rules only; the screen formats them.
import type { ClientPortfolio, FlatHolding, Holding as BookHolding } from "./analytics-data";
import type { Holding } from "./ecas-parser";
import {
  MODEL_DEFAULTS, MODEL_PROFILES, SINGLE_HOLDING_CAP_PCT, compareToModel, modelTargets, slotsToLines,
  type AssetClass, type Mix, type ModelComparison, type ModelLine, type ModelProfile, type RebalanceMode,
} from "./model-rebalance";
import { portfolioHealth } from "./portfolio-health";

const MODEL_CLASS: Record<BookHolding["assetClass"], AssetClass> = {
  Equity: "Equity", "Fixed Income": "Debt", Alternates: "Gold & Alternates", Cash: "Cash",
};
const PRODUCT_TYPE: Record<BookHolding["product"], Holding["type"]> = {
  MF: "Mutual Fund", PMS: "Other", AIF: "Other", Equity: "Equity", Bond: "Bond", Cash: "Other",
};

/** One row per security: the same security held by several clients is added up. */
export function mergeBySecurity(holdings: BookHolding[]): BookHolding[] {
  const out = new Map<string, BookHolding>();
  for (const h of holdings) {
    const prev = out.get(h.security);
    if (!prev) { out.set(h.security, { ...h }); continue; }
    const value = prev.value + h.value;
    out.set(h.security, { ...prev, value, fee: value > 0 ? (prev.fee * prev.value + h.fee * h.value) / value : prev.fee });
  }
  return [...out.values()];
}

/** The model profile whose default equity share is closest to the client's policy equity share. */
export function suggestProfile(ipsEquityPct: number): ModelProfile {
  const gap = (p: ModelProfile) => Math.abs(modelTargets(slotsToLines(MODEL_DEFAULTS[p].slots)).Equity - ipsEquityPct);
  return MODEL_PROFILES.reduce((best, p) => (gap(p) < gap(best) ? p : best), MODEL_PROFILES[0]);
}

/**
 * Compares a client portfolio with a model. `unit` converts portfolio values (crore / million)
 * into currency units so trade amounts are real money.
 */
export function compareClientToModel(p: ClientPortfolio, lines: ModelLine[], mode: RebalanceMode, unit: number): ModelComparison {
  const merged = mergeBySecurity(p.holdings);
  const holdings: Holding[] = merged.map(h => ({
    isin: "", name: h.security, type: PRODUCT_TYPE[h.product], quantity: 0, price: 0, value: h.value * unit, source: "Spreadsheet",
  }));
  const mixOf = (_h: Holding, i: number): Mix => {
    const mix: Mix = { Equity: 0, Debt: 0, "Gold & Alternates": 0, Cash: 0 };
    mix[MODEL_CLASS[merged[i]?.assetClass ?? "Equity"]] = 1;
    return mix;
  };
  return compareToModel(holdings, lines, mode, mixOf);
}

/** Annualised risk and return ratios of the portfolio and its benchmark. */
export interface RiskMetrics {
  sharpe: number; benchSharpe: number; sortino: number; info: number; beta: number;
  /** Annualised, in percent. */
  portVol: number; benchVol: number; trackingErr: number;
}
export type ActionPriority = "High" | "Medium" | "Low";
export interface RiskAction {
  id: string;
  priority: ActionPriority;
  title: string;
  finding: string;
  action: string;
  /** What the action is expected to improve. */
  improves: string;
}

/** Thresholds beyond which a corrective action is raised. */
export const RISK_RULES = {
  /** Portfolio volatility above this multiple of benchmark volatility is "too volatile". */
  volRatio: 1.1,
  betaHigh: 1.1,
  issuerCapPct: 15,
  sectorCapPct: 30,
  /** Weighted annual fee above this is worth reducing. */
  feeCapPct: 1.0,
  /** A holding charging at least this much is a switch candidate. */
  highFeePct: 1.5,
  cashGapPp: 5,
  illiquidCapPct: 25,
  driftPp: 5,
} as const;

const ORDER: Record<ActionPriority, number> = { High: 0, Medium: 1, Low: 2 };
const pc = (n: number, d = 1) => `${n.toFixed(d)}%`;

/**
 * Actions that should raise return per unit of risk. `money` formats a value expressed
 * in the portfolio's own units (the same units as `p.aum`).
 */
export function riskAdjustedActions(p: ClientPortfolio, lookthrough: FlatHolding[], m: RiskMetrics, money: (value: number) => string): RiskAction[] {
  const R = RISK_RULES;
  const h = portfolioHealth(p, lookthrough);
  const share = (v: number) => (p.aum > 0 ? (v / p.aum) * 100 : 0);
  const amount = (pp: number) => money((pp / 100) * p.aum);
  const merged = mergeBySecurity(p.holdings).sort((a, b) => b.value - a.value);
  const alloc = (c: BookHolding["assetClass"]) => h.allocation.find(a => a.assetClass === c);
  const out: RiskAction[] = [];

  if (m.sharpe < m.benchSharpe) {
    if (m.benchVol > 0 && m.portVol > m.benchVol * R.volRatio) {
      const equity = alloc("Equity")?.actual ?? 0;
      const shift = equity * (1 - m.benchVol / m.portVol);
      out.push({
        id: "volatility", priority: "High", title: "Bring volatility back towards the benchmark",
        finding: `Sharpe ${m.sharpe.toFixed(2)} against ${m.benchSharpe.toFixed(2)} for the benchmark, with volatility of ${pc(m.portVol)} against ${pc(m.benchVol)}.`,
        action: shift >= 1
          ? `Move about ${pc(shift, 0)} of the portfolio (${amount(shift)}) from the most volatile equity positions into fixed income or gold. This assumes equity drives the extra volatility.`
          : "Replace the most volatile positions with broader, lower-volatility holdings of the same asset class.",
        improves: "Sharpe and Sortino ratios, drawdown",
      });
    } else {
      out.push({
        id: "return-per-risk", priority: "High", title: "Return earned per unit of risk trails the benchmark",
        finding: `Sharpe ${m.sharpe.toFixed(2)} against ${m.benchSharpe.toFixed(2)} for the benchmark at similar volatility (${pc(m.portVol)} against ${pc(m.benchVol)}).`,
        action: "Risk is not the problem; returns are. Review the largest active positions and replace persistent laggards with low-cost index exposure to the same asset class.",
        improves: "Sharpe ratio, active return",
      });
    }
  }
  if (m.beta > R.betaHigh) {
    out.push({
      id: "beta", priority: "Medium", title: "Reduce market sensitivity",
      finding: `Beta of ${m.beta.toFixed(2)}: the portfolio moves about ${pc((m.beta - 1) * 100, 0)} more than its benchmark.`,
      action: "Swap part of the mid/small-cap and sector-heavy equity for large-cap or index funds, or add fixed income, to bring beta towards 1.0.",
      improves: "Treynor ratio, downside in falling markets",
    });
  }
  if (m.info < 0 && m.trackingErr > 0) {
    const active = merged.filter(x => x.product !== "Cash" && x.product !== "Bond" && x.fee >= 1).slice(0, 2).map(x => x.security);
    out.push({
      id: "active-risk", priority: "Medium", title: "Active risk is not being rewarded",
      finding: `Information ratio ${m.info.toFixed(2)} with a tracking error of ${pc(m.trackingErr)}: deviating from the benchmark has cost return.`,
      action: `Move part of the actively managed holdings${active.length ? ` (starting with ${active.join(" and ")})` : ""} into index funds until the managers show sustained outperformance.`,
      improves: "Information ratio, tracking error",
    });
  }

  merged.filter(x => share(x.value) > SINGLE_HOLDING_CAP_PCT).slice(0, 3).forEach((x, i) => {
    const s = share(x.value);
    out.push({
      id: `concentration-${i}`, priority: s > SINGLE_HOLDING_CAP_PCT * 2 ? "High" : "Medium", title: `Trim ${x.security}`,
      finding: `${pc(s)} of the portfolio sits in one position, above the ${SINGLE_HOLDING_CAP_PCT}% single-holding limit.`,
      action: `Sell ${amount(s - SINGLE_HOLDING_CAP_PCT)} to bring it to ${SINGLE_HOLDING_CAP_PCT}% and spread the proceeds across the model securities.`,
      improves: "Volatility from single-security risk",
    });
  });
  const issuer = h.issuers[0];
  if (issuer && issuer.share > R.issuerCapPct) {
    out.push({
      id: "issuer", priority: "Medium", title: `Reduce look-through exposure to ${issuer.name}`,
      finding: `${pc(issuer.share)} of the portfolio is exposed to ${issuer.name} once fund holdings are looked through (limit ${R.issuerCapPct}%).`,
      action: `Cut direct holdings or overlapping funds by about ${amount(issuer.share - R.issuerCapPct)} of ${issuer.name} exposure.`,
      improves: "Diversification, issuer-event risk",
    });
  }
  const sector = h.sectors.find(s => !/Mixed|Diversified|Cash/i.test(s.name));
  if (sector && sector.share > R.sectorCapPct) {
    out.push({
      id: "sector", priority: "Medium", title: `Diversify away from ${sector.name}`,
      finding: `${pc(sector.share)} look-through exposure to ${sector.name} (limit ${R.sectorCapPct}%).`,
      action: `Redirect about ${amount(sector.share - R.sectorCapPct)} into under-represented sectors or a broad-market fund.`,
      improves: "Volatility, sector-shock risk",
    });
  }

  if (h.fee > R.feeCapPct) {
    const costly = merged.filter(x => x.fee >= R.highFeePct);
    const saved = share(costly.reduce((s, x) => s + x.value * (x.fee - R.feeCapPct) / 100, 0));
    const uplift = m.portVol > 0 ? saved / m.portVol : 0;
    out.push({
      id: "fees", priority: "Medium", title: "Lower the cost of holding the portfolio",
      finding: `Weighted annual fee of ${pc(h.fee, 2)}, above ${pc(R.feeCapPct, 1)}.${costly.length ? ` Costliest: ${costly.slice(0, 3).map(x => `${x.security} (${pc(x.fee, 2)})`).join(", ")}.` : ""}`,
      action: saved > 0
        ? `Switching these to direct or index alternatives at around ${pc(R.feeCapPct, 1)} would add about ${pc(saved, 2)} a year to net return (roughly +${uplift.toFixed(2)} on the Sharpe ratio at current volatility), if gross returns are unchanged.`
        : "Move regular plans to direct plans and negotiate advisory fees.",
      improves: "Net return at the same risk",
    });
  }

  const cash = alloc("Cash");
  if (cash && cash.drift > R.cashGapPp) {
    out.push({
      id: "cash-drag", priority: "Low", title: "Deploy idle cash",
      finding: `Cash is ${pc(cash.actual)} against a policy weight of ${pc(cash.target)}.`,
      action: `Invest ${amount(cash.drift)} into the underweight asset classes, in stages if markets are volatile.`,
      improves: "Return (cash drag)",
    });
  } else if (cash && cash.drift < -R.cashGapPp) {
    out.push({
      id: "cash-buffer", priority: "Low", title: "Rebuild the liquidity buffer",
      finding: `Cash is ${pc(cash.actual)} against a policy weight of ${pc(cash.target)}.`,
      action: `Raise ${amount(-cash.drift)} from overweight positions so withdrawals do not force sales in a falling market.`,
      improves: "Drawdown, forced-sale risk",
    });
  }
  if (h.illiquid > R.illiquidCapPct) {
    out.push({
      id: "illiquid", priority: "Medium", title: "Limit locked-in positions",
      finding: `${pc(h.illiquid)} of the portfolio redeems in 30 days or more, or is locked (limit ${R.illiquidCapPct}%).`,
      action: "Add no new money to locked products and route maturities into liquid holdings, so the portfolio can be rebalanced when it drifts.",
      improves: "Ability to rebalance, drawdown control",
    });
  }
  const drift = h.allocation.filter(a => a.assetClass !== "Cash").reduce((a, b) => (Math.abs(a.drift) >= Math.abs(b.drift) ? a : b));
  if (Math.abs(drift.drift) >= R.driftPp) {
    const over = drift.drift > 0;
    out.push({
      id: "ips-drift", priority: Math.abs(drift.drift) >= R.driftPp * 2 ? "High" : "Medium",
      title: `Bring ${drift.assetClass.toLowerCase()} back to the client's policy weight`,
      finding: `${drift.assetClass} is ${pc(drift.actual)} against a policy weight of ${pc(drift.target)} (${over ? "over" : "under"} by ${Math.abs(drift.drift).toFixed(1)} percentage points).`,
      action: `${over ? "Reduce" : "Add"} ${amount(Math.abs(drift.drift))} so the portfolio carries the risk the client agreed to.`,
      improves: "Risk in line with mandate",
    });
  }
  return out.sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
}
