// ─────────────────────────────────────────────────────────────────
//  stalwarts-engine.ts  —  One standard earnings DCF for every GDP+
//  stalwart. Pure calculation, no React. No market multiples anywhere.
//
//  1. Normalized EPS (E₀)
//       commodity names → average of the last N fiscal years
//                          ("today's shares" basis: avg net income ÷
//                           today's diluted shares, so buybacks count)
//       steady compounders → trailing-twelve-month EPS (averaging a
//                          steady grower would understate it)
//  2. Earnings grow at g = nominal GDP + GDP+ premium for 10 years,
//     then at the terminal growth rate (2%) forever.
//  3. Value = Σ PV(earnings, years 1–10) + PV(terminal value at year 10),
//     terminal value = E₁₀ × (1 + tg) / (r − tg).
//  4. Buy-below price = that value discounted at your hurdle.
//     Expected return  = the discount rate at which the value equals
//                        today's price — what you earn by owning the
//                        earnings stream forever. Nothing is ever sold,
//                        so no exit multiple is needed.
// ─────────────────────────────────────────────────────────────────

import { LATEST_FY, type Stalwart, type StalwartYear } from "./stalwarts-data"

export type EpsBasis = "today" | "reported"

/** Commodity names are averaged over a window set per group. */
export type SmoothGroup = "energy" | "refining"

export interface StalwartAssumptions {
  gdp:        number          // nominal GDP growth (decimal), years 1–10
  premium:    number          // GDP+ premium (decimal), years 1–10
  termGrowth: number          // perpetual growth after year 10
  hurdle:     number          // required annual return = discount rate for the buy-below price
  windows:    Record<SmoothGroup, number>   // fiscal years averaged, per group
  basis:      EpsBasis        // per-share basis for the average
}

export const HORIZON = 10

// Justin's settings (Nov 28, 2026): 20% hurdle — these are 40–50% positions
// bought only in panics — a 10-year average for the refiners, and a plain
// earnings DCF with 2% terminal growth (no exit multiples).
export const DEFAULT_ASSUMPTIONS: StalwartAssumptions = {
  gdp: 0.04, premium: 0.015, termGrowth: 0.02, hurdle: 0.20,
  windows: { energy: 5, refining: 10 }, basis: "today",
}

export const smoothGroupOf = (s: Stalwart): SmoothGroup =>
  s.category === "Refining" ? "refining" : "energy"

export const windowFor = (s: Stalwart, a: StalwartAssumptions): number =>
  a.windows[smoothGroupOf(s)]

/** Worst 10-yr drawdown (fetched live on the page; context only, not a valuation input). */
export interface Drawdown {
  dd:     number   // worst peak-to-trough fall (weekly lows vs running closing high), e.g. −0.62
  peak:   string   // YYYY-MM of the high before the fall
  trough: string   // YYYY-MM of the low
  since:  string   // YYYY-MM of the first data point
}

export interface SeriesPoint {
  label:    string    // "2016" … "2025", "TTM"
  v:        number    // per-share earnings, USD, on the active basis
  inWindow: boolean   // used in the normalized figure
  isTtm:    boolean
}

export interface StalwartResult {
  ticker:       string
  price:        number
  fxToUsd:      number
  normEps:      number          // USD per share
  normLabel:    string          // "5-yr avg" | "TTM"
  windowFys:    number[]        // fiscal years averaged (empty when TTM-based)
  pe:           number          // price ÷ normalized EPS (descriptive only)
  g:            number          // growth, years 1–10
  expReturn:    number          // DCF return at today's price
  buyBelow:     number | null   // DCF value at the hurdle (null if hurdle ≤ terminal growth)
  buyGap:       number | null   // buyBelow ÷ price − 1
  pvExplicit:   number | null   // $/share: PV of years 1–10 at the hurdle
  pvTerminal:   number | null   // $/share: PV of the terminal value at the hurdle
  growthNeeded: number | null   // years 1–10 growth at which today's price earns the hurdle
  growthFlag:   "ok" | "below" | "above" | "nm"
  series:       SeriesPoint[]
  trendGrowth:  number | null   // log-linear FY EPS growth over the history (all-positive only)
  valid:        boolean         // false when normalized earnings ≤ 0
}

// ── the DCF ──────────────────────────────────────────────────────

/**
 * Present value of $1 of normalized EPS: grows at g for HORIZON years,
 * then at tg forever, discounted at r. Null when r ≤ tg (no finite value).
 */
export function dcfMultiple(g: number, tg: number, r: number):
  { explicit: number; terminal: number; total: number } | null {
  if (r <= tg) return null
  let explicit = 0
  for (let t = 1; t <= HORIZON; t++) explicit += Math.pow((1 + g) / (1 + r), t)
  const eN = Math.pow(1 + g, HORIZON)
  const terminal = (eN * (1 + tg) / (r - tg)) / Math.pow(1 + r, HORIZON)
  return { explicit, terminal, total: explicit + terminal }
}

/** Discount rate at which the DCF value equals the price. */
export function dcfReturn(price: number, E0: number, g: number, tg: number): number {
  const target = price / E0
  let lo = tg + 1e-7, hi = 5
  for (let i = 0; i < 100; i++) {           // value is decreasing in r
    const mid = (lo + hi) / 2
    if ((dcfMultiple(g, tg, mid) as { total: number }).total > target) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Years 1–10 growth at which today's price earns exactly the hurdle. */
function solveGrowth(
  price: number, E0: number, a: StalwartAssumptions,
): { g: number | null; flag: StalwartResult["growthFlag"] } {
  if (a.hurdle <= a.termGrowth) return { g: null, flag: "nm" }
  const value = (g: number) => (dcfMultiple(g, a.termGrowth, a.hurdle) as { total: number }).total * E0
  const LO = -0.20, HI = 0.60
  if (value(LO) >= price) return { g: LO, flag: "below" }
  if (value(HI) < price)  return { g: null, flag: "above" }
  let lo = LO, hi = HI
  for (let i = 0; i < 70; i++) {            // value is increasing in g
    const mid = (lo + hi) / 2
    if (value(mid) >= price) hi = mid; else lo = mid
  }
  return { g: (lo + hi) / 2, flag: "ok" }
}

// ── normalization ────────────────────────────────────────────────

function eligibleYears(s: Stalwart): StalwartYear[] {
  return s.history.filter(y => y.fy <= LATEST_FY && y.fy >= (s.historyStart ?? 0))
}

/** Per-share earnings for one fiscal year, reporting currency. */
function perShare(s: Stalwart, y: StalwartYear, basis: EpsBasis): number {
  return basis === "today" ? y.ni / s.sharesNow : y.eps
}

function ttmPerShare(s: Stalwart, basis: EpsBasis): number {
  return basis === "today" && s.ttm.ni != null ? s.ttm.ni / s.sharesNow : s.ttm.eps
}

export function normalizedEps(
  s: Stalwart, a: { window: number; basis: EpsBasis }, fxToUsd: number,
): { eps: number; label: string; fys: number[] } {
  if (!s.cyclical) return { eps: s.ttm.eps * fxToUsd, label: "TTM", fys: [] }
  const used = eligibleYears(s).slice(-a.window)
  if (used.length === 0) return { eps: 0, label: "n/a", fys: [] }
  const avg = used.reduce((t, y) => t + perShare(s, y, a.basis), 0) / used.length
  return {
    eps:   avg * fxToUsd,
    label: `${used.length}-yr avg${used.length < a.window ? "*" : ""}`,
    fys:   used.map(y => y.fy),
  }
}

/** Log-linear growth of reported EPS across the history; null if any year ≤ 0. */
export function trendGrowth(s: Stalwart): number | null {
  const pts = s.history.filter(y => y.fy <= LATEST_FY)
  if (pts.length < 4 || pts.some(p => p.eps <= 0)) return null
  const xs = pts.map(p => p.fy), ys = pts.map(p => Math.log(p.eps))
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length
  const my = ys.reduce((a, b) => a + b, 0) / ys.length
  let num = 0, den = 0
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2 })
  return Math.exp(num / den) - 1
}

// ── one company ──────────────────────────────────────────────────

export function runStalwart(
  s: Stalwart, price: number, a: StalwartAssumptions, cadUsd: number,
): StalwartResult {
  const fxToUsd = s.currency === "CAD" ? cadUsd : 1
  const norm    = normalizedEps(s, { window: windowFor(s, a), basis: a.basis }, fxToUsd)
  const E0      = norm.eps
  const g       = a.gdp + a.premium
  const valid   = E0 > 0 && price > 0
  const atHurdle = valid ? dcfMultiple(g, a.termGrowth, a.hurdle) : null
  const growth   = valid ? solveGrowth(price, E0, a) : { g: null, flag: "nm" as const }
  const buyBelow = atHurdle ? atHurdle.total * E0 : null

  const series: SeriesPoint[] = s.history
    .filter(y => y.fy <= LATEST_FY)
    .map(y => ({
      label:    String(y.fy),
      v:        perShare(s, y, a.basis) * fxToUsd,
      inWindow: norm.fys.includes(y.fy),
      isTtm:    false,
    }))
  series.push({ label: "TTM", v: ttmPerShare(s, a.basis) * fxToUsd, inWindow: !s.cyclical, isTtm: true })

  return {
    ticker:       s.ticker,
    price,
    fxToUsd,
    normEps:      E0,
    normLabel:    norm.label,
    windowFys:    norm.fys,
    pe:           valid ? price / E0 : NaN,
    g,
    expReturn:    valid ? dcfReturn(price, E0, g, a.termGrowth) : NaN,
    buyBelow,
    buyGap:       buyBelow != null ? buyBelow / price - 1 : null,
    pvExplicit:   atHurdle ? atHurdle.explicit * E0 : null,
    pvTerminal:   atHurdle ? atHurdle.terminal * E0 : null,
    growthNeeded: growth.g,
    growthFlag:   growth.flag,
    series,
    trendGrowth:  trendGrowth(s),
    valid,
  }
}

/** Normalized EPS (USD) under each method — for the detail panel. */
export function normalizationGrid(s: Stalwart, cadUsd: number) {
  const fx  = s.currency === "CAD" ? cadUsd : 1
  const cyc = { ...s, cyclical: true }
  const n   = eligibleYears(s).length
  const rows: { label: string; eps: number }[] = [
    { label: "Trailing 12 months", eps: s.ttm.eps * fx },
  ]
  const spans = [...new Set([5, 10].map(w => Math.min(w, n)))].filter(sp => sp >= 3)
  for (const span of spans) {
    rows.push({ label: `${span}-yr avg · reported EPS`,  eps: normalizedEps(cyc, { window: span, basis: "reported" }, fx).eps })
    rows.push({ label: `${span}-yr avg · today's shares`, eps: normalizedEps(cyc, { window: span, basis: "today" }, fx).eps })
  }
  return rows
}
