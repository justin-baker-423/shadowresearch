"use client"
import Link from "next/link"
import { Fragment, useMemo, useState, type ReactNode } from "react"
import ModelLogo from "@/components/ModelLogo"
import { STALWART_MAPS } from "@/components/Sidebar"
import {
  CATEGORY_COLORS, LATEST_FY, STALWARTS_AS_OF,
  type Stalwart,
} from "@/lib/stalwarts-data"
import {
  DEFAULT_ASSUMPTIONS, HORIZON, dcfMultiple, dcfReturn, normalizationGrid, runStalwart, windowFor,
  type Drawdown, type EpsBasis, type SeriesPoint, type StalwartAssumptions, type StalwartResult,
} from "@/lib/stalwarts-engine"

// ── formatting ───────────────────────────────────────────────────
const pct    = (n: number, d = 1) => `${(n * 100).toFixed(d)}%`.replace(/^-/, "−")
const sgnPct = (n: number, d = 1) => `${n >= 0 ? "+" : "−"}${Math.abs(n * 100).toFixed(d)}%`
const money  = (n: number, d = 2, sym = "$") =>
  `${n < 0 ? "−" : ""}${sym}${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`

function median(xs: number[]): number {
  if (xs.length === 0) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

type Row = { s: Stalwart; r: StalwartResult; dd?: Drawdown }
type SortKey = "ticker" | "pe" | "expReturn" | "buyGap" | "worstDD"
const DEFAULT_DIR: Record<SortKey, 1 | -1> = { ticker: 1, pe: 1, expReturn: -1, buyGap: -1, worstDD: 1 }

function sortValue(x: Row, k: SortKey): number | string {
  if (k === "ticker") return x.s.ticker
  if (k === "worstDD") return x.dd?.dd ?? NaN
  if (k === "buyGap") return !x.r.valid || x.r.buyGap == null ? NaN : x.r.buyGap
  const v = x.r[k]
  return typeof v === "number" ? v : NaN
}

/** Is the buy price within the stock's worst fall of the past 10 years? */
function reachable(x: Row): boolean {
  if (!x.r.valid || x.r.buyGap == null) return false
  if (x.r.buyGap >= 0) return true
  return x.dd != null && x.r.buyGap >= x.dd.dd
}

// ── small pieces ─────────────────────────────────────────────────
function Spark({ series, norm, color }: { series: SeriesPoint[]; norm: number; color: string }) {
  const W = 96, H = 28, pad = 1.5
  const vals = series.map(p => p.v)
  const max = Math.max(...vals, norm, 0)
  const min = Math.min(...vals, 0)
  const span = max - min || 1
  const y  = (v: number) => pad + ((max - v) / span) * (H - pad * 2)
  const y0 = y(0)
  const bw = (W - pad * 2) / series.length
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img"
         aria-label="Per-share earnings by year; dashed line is the normalized figure">
      {series.map((p, i) => {
        const top = Math.min(y(p.v), y0)
        const h   = Math.max(1, Math.abs(y(p.v) - y0))
        const fill = p.v < 0 ? "var(--red)"
          : p.inWindow ? color
          : p.isTtm    ? "var(--text-3)"
          :              "var(--border-light)"
        return (
          <rect key={p.label} x={pad + i * bw + 0.4} y={top} width={Math.max(1, bw - 1.6)} height={h} rx={0.6} fill={fill}>
            <title>{`${p.label}: ${money(p.v)}`}</title>
          </rect>
        )
      })}
      {norm > 0 && (
        <line x1={0} x2={W} y1={y(norm)} y2={y(norm)} stroke="var(--text-1)" strokeWidth={1}
              strokeDasharray="2.5 2" opacity={0.85} />
      )}
    </svg>
  )
}

function Slider({ label, value, min, max, step, onChange, fmt, hint }: {
  label: string; value: number; min: number; max: number; step: number
  onChange: (v: number) => void; fmt: (v: number) => string; hint?: string
}) {
  return (
    <div className="control-group">
      <div className="section-label" style={{ marginBottom: 0 }}>
        {label}: <span style={{ color: "var(--text-1)" }}>{fmt(value)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
             onChange={e => onChange(Number(e.target.value))}
             style={{ width: 140, accentColor: "var(--accent)" }} />
      <div className="stal-slider-ends"><span>{fmt(min)}</span><span>{fmt(max)}</span></div>
      {hint && <div className="stal-hint">{hint}</div>}
    </div>
  )
}

function Seg<T extends string | number>({ label, value, options, onChange, hint }: {
  label: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; hint?: string
}) {
  return (
    <div className="control-group">
      <div className="section-label" style={{ marginBottom: 0 }}>{label}</div>
      <div className="stal-seg">
        {options.map(o => (
          <button key={String(o.v)} onClick={() => onChange(o.v)}
                  className={`tab-btn ${value === o.v ? "active" : ""}`} aria-pressed={value === o.v}>
            {o.label}
          </button>
        ))}
      </div>
      {hint && <div className="stal-hint">{hint}</div>}
    </div>
  )
}

const WINDOW_OPTS = [3, 5, 7, 10].map(v => ({ v, label: `${v} yrs` }))
const span = (w: number) => `FY${LATEST_FY - w + 1}–FY${LATEST_FY}`
const pctTxt = (v: number) => `${v.toFixed(v % 1 ? (v * 4 % 1 ? 2 : 1) : 0)}%`

// ── main ─────────────────────────────────────────────────────────
interface Props {
  stalwarts:   Stalwart[]
  prices:      Record<string, number>
  dividends:   Record<string, number>
  drawdowns:   Record<string, Drawdown>
  cadUsd:      number
  fxLive:      boolean
  priceSource: string
}

export default function StalwartsShell({ stalwarts, prices, dividends, drawdowns, cadUsd, fxLive, priceSource }: Props) {
  const D = DEFAULT_ASSUMPTIONS
  const [gdp,      setGdp]      = useState(D.gdp * 100)
  const [premium,  setPremium]  = useState(D.premium * 100)
  const [termG,    setTermG]    = useState(D.termGrowth * 100)
  const [hurdle,   setHurdle]   = useState(D.hurdle * 100)
  const [winEnergy,   setWinEnergy]   = useState(D.windows.energy)
  const [winRefining, setWinRefining] = useState(D.windows.refining)
  const [basis,    setBasis]    = useState<EpsBasis>(D.basis)
  const [showCand, setShowCand] = useState(true)
  const [open,     setOpen]     = useState<string | null>(null)
  const [sort,     setSort]     = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "expReturn", dir: -1 })

  const A: StalwartAssumptions = useMemo(() => ({
    gdp: gdp / 100, premium: premium / 100, termGrowth: termG / 100, hurdle: hurdle / 100,
    windows: { energy: winEnergy, refining: winRefining }, basis,
  }), [gdp, premium, termG, hurdle, winEnergy, winRefining, basis])

  const rows: Row[] = useMemo(
    () => stalwarts.map(s => ({
      s, r: runStalwart(s, prices[s.ticker] ?? s.priceFallback, A, cadUsd), dd: drawdowns[s.ticker],
    })),
    [stalwarts, prices, drawdowns, A, cadUsd],
  )

  const sortRows = (xs: Row[]) => [...xs].sort((a, b) => {
    const va = sortValue(a, sort.key), vb = sortValue(b, sort.key)
    if (typeof va === "string" || typeof vb === "string") return String(va).localeCompare(String(vb)) * sort.dir
    const na = Number.isNaN(va), nb = Number.isNaN(vb)
    if (na || nb) return na === nb ? 0 : na ? 1 : -1      // n/m always last
    return (va === vb ? 0 : va < vb ? -1 : 1) * sort.dir
  })
  const listRows = sortRows(rows.filter(x => x.s.onList))
  const candRows = sortRows(rows.filter(x => !x.s.onList))

  const g       = A.gdp + A.premium
  const h       = A.hurdle
  const hTxt    = pctTxt(hurdle)
  const mult    = dcfMultiple(g, A.termGrowth, h)
  const allLive = Object.keys(prices).length === stalwarts.length

  // ── KPIs (your list) ──
  const validList = listRows.filter(x => x.r.valid)
  const validCand = candRows.filter(x => x.r.valid)
  const clears    = validList.filter(x => x.r.expReturn >= h).length
  const cClears   = validCand.filter(x => x.r.expReturn >= h).length
  const rets      = validList.map(x => x.r.expReturn)
  const closest   = validList.reduce<Row | null>((b, x) => {
    const gx = x.r.buyGap ?? -Infinity, gb = b ? b.r.buyGap ?? -Infinity : -Infinity
    return !b || gx > gb ? x : b
  }, null)
  const inReach   = validList.filter(reachable).length
  const cInReach  = validCand.filter(reachable).length

  const retColor  = (r: number) => r >= h ? "var(--green)" : r >= h - 0.02 ? "var(--amber)" : "var(--red)"
  const dropColor = (x: Row) => {
    if (reachable(x)) return "var(--green)"
    if (x.dd && x.r.buyGap != null && x.r.buyGap >= x.dd.dd - 0.10) return "var(--amber)"
    return "var(--red)"
  }

  const clickSort = (key: SortKey) =>
    setSort(s => s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: DEFAULT_DIR[key] })
  const sortTh = (k: SortKey, children: ReactNode, title?: string) => (
    <th className={sort.key === k ? "sorted" : ""} onClick={() => clickSort(k)} title={title}
        aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      {children}<span className="sort-arrow">{sort.key === k ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</span>
    </th>
  )
  const nCols = 8

  const reset = () => {
    setGdp(D.gdp * 100); setPremium(D.premium * 100); setTermG(D.termGrowth * 100); setHurdle(D.hurdle * 100)
    setWinEnergy(D.windows.energy); setWinRefining(D.windows.refining); setBasis(D.basis)
  }

  const renderRow = (x: Row) => {
    const { s, r, dd } = x
    const col    = CATEGORY_COLORS[s.category]
    const isOpen = open === s.ticker
    const toggle = () => setOpen(o => (o === s.ticker ? null : s.ticker))
    return (
      <Fragment key={s.ticker}>
        <tr className={`stal-row ${isOpen ? "open" : ""}`} onClick={toggle} tabIndex={0} aria-expanded={isOpen}
            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle() } }}>
          <td>
            <div className="port-ticker-cell">
              <span className="stal-caret">{isOpen ? "▾" : "▸"}</span>
              <ModelLogo ticker={s.ticker} accentColor={col} size={26} />
              <div className="port-ticker-info">
                <span className="port-ticker-symbol">
                  {s.ticker}
                  <span className="stal-chip" style={{ color: col, borderColor: col + "66" }}>{s.category}</span>
                </span>
                <span className="port-ticker-name">{s.name}</span>
              </div>
            </div>
          </td>
          <td style={{ color: "var(--text-1)" }}>
            {money(r.price)}
            {prices[s.ticker] == null && <div className="stal-sub">fallback</div>}
          </td>
          <td>
            <div className="stal-eps-cell">
              <Spark series={r.series} norm={r.normEps} color={col} />
              <div style={{ minWidth: 58 }}>
                <div style={{ color: "var(--text-1)", fontWeight: 600 }}>{r.valid ? money(r.normEps) : "n/m"}</div>
                <div className="stal-sub">{r.normLabel}{s.currency === "CAD" ? " · C$" : ""}</div>
              </div>
            </div>
          </td>
          <td>{r.valid ? `${r.pe.toFixed(1)}×` : "n/m"}</td>
          <td style={{ color: r.valid ? retColor(r.expReturn) : "var(--text-3)", fontWeight: 700, fontSize: 13 }}>
            {r.valid ? pct(r.expReturn) : "n/m"}
          </td>
          <td style={{ color: "var(--text-1)" }}>{r.buyBelow == null ? "n/m" : money(r.buyBelow, 0)}</td>
          <td style={{ color: dropColor(x), fontWeight: 600 }}>
            {r.buyGap == null ? "n/m" : r.buyGap >= 0 ? "in range" : sgnPct(r.buyGap, 0)}
          </td>
          <td>
            {dd ? (
              <>
                <div style={{ color: "var(--text-2)" }}>{pct(dd.dd, 0)}</div>
                <div className="stal-sub">{dd.trough.slice(0, 4)}</div>
              </>
            ) : "—"}
          </td>
        </tr>
        {isOpen && (
          <tr className="stal-detail">
            <td colSpan={nCols}>
              <Detail s={s} r={r} A={A} cadUsd={cadUsd} dividend={dividends[s.ticker]} dd={dd} color={col} />
            </td>
          </tr>
        )}
      </Fragment>
    )
  }

  return (
    <div className="stal-page">
      {/* header */}
      <div className="model-header">
        <div className="model-header-row">
          <div className="model-ticker-badge" style={{ background: "#2c5f8a" }}>GDP+</div>
          <div className="model-header-label">Stalwarts · one standard earnings DCF · panic shopping list</div>
          <div className="stal-maps">
            <span className="section-label" style={{ marginBottom: 0 }}>Maps</span>
            {STALWART_MAPS.map(m => (
              <Link key={m.href} href={m.href} className="tab-btn">{m.label.replace(" map", "")}</Link>
            ))}
          </div>
        </div>
        <div className="model-subline">
          Every name is valued the same way: normalized earnings grow at GDP + a premium for {HORIZON} years, then
          at {pct(A.termGrowth, 1)} forever, discounted back to today. The buy-below price is that value at your {hTxt} hurdle.
          No market multiples are used anywhere. Click a row for its history and DCF.
        </div>
        <div className="model-subline">
          Prices{" "}
          <span style={{ color: allLive ? "var(--green)" : "var(--amber)", fontWeight: 500 }}>({priceSource})</span>
          {" "}· CAD/USD {cadUsd.toFixed(4)}{fxLive ? "" : " (fallback)"} · Earnings: SEC filings through Q3 2026, pulled {STALWARTS_AS_OF}
        </div>
      </div>

      {/* controls */}
      <div className="stal-controls">
        <div className="stal-group">
          <div className="stal-group-title">Your threshold</div>
          <div className="stal-group-row">
            <Slider label="Hurdle" value={hurdle} min={6} max={25} step={0.5} onChange={setHurdle}
                    fmt={v => `${v.toFixed(1)}%`} hint="20% = your required return" />
          </div>
        </div>
        <div className="stal-group">
          <div className="stal-group-title">Growth · years 1–{HORIZON} at {pct(g)}, then {pct(A.termGrowth, 1)}</div>
          <div className="stal-group-row">
            <Slider label="Nominal GDP" value={gdp} min={2} max={6} step={0.25} onChange={setGdp} fmt={v => `${v.toFixed(2)}%`} />
            <Slider label="GDP+ premium" value={premium} min={0} max={3} step={0.25} onChange={setPremium} fmt={v => `${v.toFixed(2)}%`} />
            <Slider label="Terminal growth" value={termG} min={0} max={4} step={0.25} onChange={setTermG}
                    fmt={v => `${v.toFixed(2)}%`} hint={`from year ${HORIZON + 1} on`} />
          </div>
        </div>
        <div className="stal-group">
          <div className="stal-group-title">Normalized earnings · commodity names</div>
          <div className="stal-group-row">
            <Seg label="Oil, gas & LNG" value={winEnergy} onChange={setWinEnergy} options={WINDOW_OPTS} hint={span(winEnergy)} />
            <Seg label="Refiners" value={winRefining} onChange={setWinRefining} options={WINDOW_OPTS} hint={span(winRefining)} />
            <Seg label="Per-share basis" value={basis} onChange={setBasis}
                 options={[{ v: "today" as EpsBasis, label: "Today's shares" }, { v: "reported" as EpsBasis, label: "Reported EPS" }]}
                 hint={basis === "today" ? "avg net income ÷ today's diluted shares" : "simple average of reported EPS"} />
          </div>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-strip">
        <div className="kpi-card">
          <div className="kpi-label">Clear your {hTxt} hurdle today</div>
          <div className="kpi-value" style={{ color: clears > 0 ? "var(--green)" : "var(--amber)" }}>
            {clears} of {validList.length}
          </div>
          <div className="kpi-sub">on your list{validCand.length ? ` · candidates ${cClears} of ${validCand.length}` : ""}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Median expected return</div>
          <div className="kpi-value" style={{ color: retColor(median(rets)) }}>{pct(median(rets))}</div>
          <div className="kpi-sub">your list · range {pct(Math.min(...rets))}–{pct(Math.max(...rets))}</div>
        </div>
        {closest && closest.r.buyGap != null && (
          <div className="kpi-card">
            <div className="kpi-label">Closest to its buy price</div>
            <div className="kpi-value" style={{ color: dropColor(closest) }}>
              {closest.s.ticker} {closest.r.buyGap >= 0 ? "in range" : sgnPct(closest.r.buyGap, 0)}
            </div>
            <div className="kpi-sub">
              buy below {money(closest.r.buyBelow as number, 0)}
              {closest.dd ? ` · worst 10-yr drop ${pct(closest.dd.dd, 0)}` : ""}
            </div>
          </div>
        )}
        <div className="kpi-card">
          <div className="kpi-label">Within reach of a past panic</div>
          <div className="kpi-value" style={{ color: inReach > 0 ? "var(--green)" : "var(--red)" }}>
            {inReach} of {validList.length}
          </div>
          <div className="kpi-sub">drop needed ≤ the stock&apos;s worst fall since 2016{validCand.length ? ` · candidates ${cInReach} of ${validCand.length}` : ""}</div>
        </div>
      </div>

      {/* table */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 12, flexWrap: "wrap" }}>
        <div className="section-label" style={{ marginBottom: 0 }}>
          Buy below = DCF value at {hTxt} ({mult ? `${mult.total.toFixed(1)}×` : "n/m"} normalized EPS) ·
          expected return = the discount rate at which the DCF equals today&apos;s price
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {candRows.length > 0 && (
            <button className={`tab-btn ${showCand ? "active" : ""}`} onClick={() => setShowCand(v => !v)} aria-pressed={showCand}>
              {showCand ? "Hide candidates" : "Show candidates"}
            </button>
          )}
          <button className="tab-btn" onClick={reset}>Reset</button>
        </div>
      </div>
      <div className="port-table-card" style={{ overflowX: "auto" }}>
        <table className="port-table stal-table">
          <thead>
            <tr>
              {sortTh("ticker", "Company")}
              <th style={{ cursor: "default" }}>Price</th>
              <th style={{ cursor: "default" }} title="Bars: per-share earnings by year (coloured = averaged; grey = TTM reference). Dashed line: the normalized figure.">
                Normalized EPS
              </th>
              {sortTh("pe", "P/E", "Today's price ÷ normalized EPS — descriptive only, not used in the valuation")}
              {sortTh("expReturn", "Expected return", "The discount rate at which the DCF value equals today's price: your annual return from owning the earnings stream forever")}
              <th style={{ cursor: "default" }} title={`DCF value per share discounted at your ${hTxt} hurdle`}>Buy below</th>
              {sortTh("buyGap", "Drop needed", "Fall from today's price to the buy-below price. Green = no deeper than the stock's worst fall of the past 10 years")}
              {sortTh("worstDD", "Worst drop · 10 yrs", "Largest peak-to-trough fall since 2016 (weekly lows), and the year it bottomed. Context only — not part of the valuation")}
            </tr>
          </thead>
          <tbody>
            <tr className="stal-section"><td colSpan={nCols}>Your list · {listRows.length}</td></tr>
            {listRows.map(renderRow)}
            {showCand && candRows.length > 0 && (
              <>
                <tr className="stal-section">
                  <td colSpan={nCols}>Candidates · {candRows.length} — suggested additions, not on your list yet</td>
                </tr>
                {candRows.map(renderRow)}
              </>
            )}
          </tbody>
        </table>
      </div>

      <Methodology A={A} hTxt={hTxt} />

      <div className="disclaimer">
        For informational purposes only. Not investment advice. Values come from one simplified, uniform DCF applied
        to GAAP earnings; they ignore taxes, balance-sheet differences and company-specific growth, and will be wrong
        for any business whose future doesn&apos;t look like GDP + {pct(A.premium, 2)}.
      </div>
    </div>
  )
}

// ── detail panel ─────────────────────────────────────────────────
function Detail({ s, r, A, cadUsd, dividend, dd, color }: {
  s: Stalwart; r: StalwartResult; A: StalwartAssumptions; cadUsd: number
  dividend?: number; dd?: Drawdown; color: string
}) {
  const g      = A.gdp + A.premium
  const ccy    = s.currency === "CAD" ? "C$" : "$"
  const grid   = normalizationGrid(s, cadUsd)
  const win    = windowFor(s, A)
  const active = s.cyclical
    ? `${Math.min(win, r.windowFys.length || win)}-yr avg · ${A.basis === "today" ? "today's shares" : "reported EPS"}`
    : "Trailing 12 months"
  const hurdles = [0.10, 0.12, 0.15, 0.20, 0.25]
  const hist = s.history.filter(y => y.fy <= LATEST_FY)
  const total = (r.pvExplicit ?? 0) + (r.pvTerminal ?? 0)
  const needTxt =
    r.growthFlag === "ok"      ? pct(r.growthNeeded as number)
    : r.growthFlag === "below" ? "< −20%"
    : r.growthFlag === "above" ? "> 60% — not achievable"
    : "n/m"

  return (
    <div className="stal-detail-grid">
      <div>
        <div className="section-label" style={{ color }}>{s.name} · the moat</div>
        <div style={{ color: "var(--text-1)", fontSize: 12, lineHeight: 1.6 }}>{s.thesis}</div>
        <div className="stal-facts">
          <div>
            <span>Dividend (live)</span>
            <strong>{dividend ? `${money(dividend)} · ${pct(dividend / r.price)} yield` : "—"}</strong>
          </div>
          <div>
            <span>Trend EPS growth FY{hist[0]?.fy}–{LATEST_FY}</span>
            <strong>{r.trendGrowth == null ? "n/m (loss years)" : pct(r.trendGrowth)}</strong>
          </div>
          <div>
            <span>Yr 1–{HORIZON} growth today&apos;s price needs for {pct(A.hurdle, 0)}</span>
            <strong>{needTxt}</strong>
          </div>
          <div>
            <span>Worst drop since {dd?.since.slice(0, 4) ?? "—"}</span>
            <strong>{dd ? `${pct(dd.dd, 0)} (${dd.peak} → ${dd.trough})` : "—"}</strong>
          </div>
          <div>
            <span>Treated as</span>
            <strong>{s.cyclical ? `Commodity — ${win}-yr average` : "Steady compounder — TTM earnings"}</strong>
          </div>
        </div>
        {s.notes.length > 0 && (
          <ul className="stal-notes">{s.notes.map(n => <li key={n}>{n}</li>)}</ul>
        )}
        {s.category === "Midstream" && (
          <Link href="/stalwarts/pipelines" className="stal-link">See its network on the pipeline map →</Link>
        )}
      </div>

      <div>
        <div className="section-label">Earnings history ({s.currency === "CAD" ? "C$, reported" : "GAAP"})</div>
        <table className="stal-mini">
          <thead>
            <tr><th>FY</th><th>EPS</th><th>Net inc.</th><th title="Net income ÷ today's diluted shares">On today&apos;s sh.</th></tr>
          </thead>
          <tbody>
            {hist.map(y => {
              const used = r.windowFys.includes(y.fy)
              const excluded = s.historyStart != null && y.fy < s.historyStart
              return (
                <tr key={y.fy} className={used ? "used" : ""} style={excluded ? { opacity: 0.5 } : undefined}>
                  <td>{y.fy}{used ? " •" : ""}</td>
                  <td style={{ color: y.eps < 0 ? "var(--red)" : undefined }}>{money(y.eps, 2, ccy)}</td>
                  <td>{money(y.ni, 2, ccy)}B</td>
                  <td>{money(y.ni / s.sharesNow, 2, ccy)}</td>
                </tr>
              )
            })}
            <tr className={!s.cyclical ? "used" : ""}>
              <td>TTM{!s.cyclical ? " •" : ""}</td>
              <td>{money(s.ttm.eps, 2, ccy)}</td>
              <td>{s.ttm.ni != null ? `${money(s.ttm.ni, 2, ccy)}B` : "—"}</td>
              <td>{s.ttm.ni != null ? money(s.ttm.ni / s.sharesNow, 2, ccy) : "—"}</td>
            </tr>
          </tbody>
        </table>
        <div className="stal-sub" style={{ marginTop: 6 }}>
          • = in the normalized figure. Today&apos;s diluted shares: {(s.sharesNow * 1000).toFixed(0)}M.
          {s.historyStart ? ` Averaging starts FY${s.historyStart}.` : ""}
        </div>
      </div>

      <div>
        <div className="section-label">DCF at your {pct(A.hurdle, 0)} hurdle (US$ / share)</div>
        {r.valid && r.buyBelow != null ? (
          <table className="stal-mini">
            <tbody>
              <tr><td>Normalized EPS today</td><td>{money(r.normEps)}</td></tr>
              <tr><td>Years 1–{HORIZON} at {pct(g)} — present value</td><td>{money(r.pvExplicit as number)}</td></tr>
              <tr><td>Year {HORIZON} on at {pct(A.termGrowth, 1)} — present value</td><td>{money(r.pvTerminal as number)}</td></tr>
              <tr className="used"><td>Value = buy-below price</td><td>{money(r.buyBelow)}</td></tr>
              <tr><td>Terminal share of value</td><td>{pct((r.pvTerminal as number) / total, 0)}</td></tr>
            </tbody>
          </table>
        ) : <div className="stal-sub">n/m — normalized earnings ≤ 0 or hurdle ≤ terminal growth.</div>}

        <div className="section-label" style={{ marginTop: 14 }}>Normalization check</div>
        <table className="stal-mini">
          <thead><tr><th>Method</th><th>EPS</th><th>P/E</th><th>Exp. return</th></tr></thead>
          <tbody>
            {grid.map(m => {
              const ret = m.eps > 0 ? dcfReturn(r.price, m.eps, g, A.termGrowth) : NaN
              const isActive = m.label === active
              return (
                <tr key={m.label} className={isActive ? "used" : ""}>
                  <td>{m.label}{isActive ? " •" : ""}</td>
                  <td>{money(m.eps)}</td>
                  <td>{m.eps > 0 ? `${(r.price / m.eps).toFixed(1)}×` : "n/m"}</td>
                  <td style={{ color: Number.isNaN(ret) ? "var(--text-3)" : ret >= A.hurdle ? "var(--green)" : "var(--text-2)" }}>
                    {Number.isNaN(ret) ? "n/m" : pct(ret)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        <div className="section-label" style={{ marginTop: 14 }}>Buy-below price by hurdle</div>
        <table className="stal-mini">
          <thead><tr><th>Hurdle</th><th>Price</th><th>vs today</th><th>× EPS</th></tr></thead>
          <tbody>
            {hurdles.map(hh => {
              const m = r.valid ? dcfMultiple(g, A.termGrowth, hh) : null
              const p = m ? m.total * r.normEps : null
              return (
                <tr key={hh} className={Math.abs(hh - A.hurdle) < 1e-9 ? "used" : ""}>
                  <td>{pct(hh, 0)}</td>
                  <td>{p == null ? "n/m" : money(p, 0)}</td>
                  <td style={{ color: p == null ? "var(--text-3)" : p >= r.price ? "var(--green)" : "var(--text-2)" }}>
                    {p == null ? "—" : sgnPct(p / r.price - 1, 0)}
                  </td>
                  <td>{m ? `${m.total.toFixed(1)}×` : "—"}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── methodology ──────────────────────────────────────────────────
function Methodology({ A, hTxt }: { A: StalwartAssumptions; hTxt: string }) {
  const g    = A.gdp + A.premium
  const mult = dcfMultiple(g, A.termGrowth, A.hurdle)
  return (
    <div style={{ marginTop: 26 }}>
      <div className="section-label">How the framework works</div>
      <div className="assumptions-grid">
        <div className="assumption-card">
          <div className="assumption-card-title" style={{ color: "var(--accent)" }}>The DCF</div>
          <div className="assumption-row">
            <div className="assumption-key">Value</div>
            <div className="assumption-val">
              Normalized EPS grows at {pct(g)} (nominal GDP {pct(A.gdp, 2)} + premium {pct(A.premium, 2)}) for
              {" "}{HORIZON} years, then at {pct(A.termGrowth, 1)} forever. Each year&apos;s earnings — and the
              terminal value E₁₀ × (1 + {pct(A.termGrowth, 1)}) ÷ (r − {pct(A.termGrowth, 1)}) — are discounted
              back to today.
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">Buy below</div>
            <div className="assumption-val">
              The value discounted at your {hTxt} hurdle. With today&apos;s settings that works out
              to {mult ? `${mult.total.toFixed(1)}×` : "n/m"} normalized EPS for every name. Pay that and own the
              earnings forever, and you earn {hTxt} a year.
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">Expected return</div>
            <div className="assumption-val">
              The discount rate at which the same DCF equals today&apos;s price. It&apos;s the internal rate of
              return on the earnings you buy. Nothing is ever sold, so no exit multiple or future market price
              enters it.
            </div>
          </div>
        </div>

        <div className="assumption-card">
          <div className="assumption-card-title" style={{ color: "var(--amber)" }}>Normalizing earnings</div>
          <div className="assumption-row">
            <div className="assumption-key">Oil, gas &amp; LNG · {A.windows.energy}-year average</div>
            <div className="assumption-val">
              On &ldquo;today&apos;s shares&rdquo; (the default), average net income ÷ today&apos;s diluted share
              count, so buybacks are credited. Slightly conservative for names that issued stock in acquisitions
              (XOM–Pioneer, CVX–Hess, COP–Marathon Oil).
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">Refiners · {A.windows.refining}-year average</div>
            <div className="assumption-val">
              FY2016–25 spans the 2020 bust and the 2022–23 boom. A 5-year window holds two super-peak years today and
              will hold three once 2026 (Brent ~$97, record margins) reports in February.
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">Steady compounders (rail, waste, pipelines, aggregates)</div>
            <div className="assumption-val">
              Trailing-12-month EPS. Averaging a business that compounds every year would understate it by about
              half the window&apos;s growth.
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">Accounting rules</div>
            <div className="assumption-val">
              GAAP diluted EPS from continuing operations, split-adjusted, with no &ldquo;adjusted&rdquo; figures;
              known distortions are in each row&apos;s notes. CAD reporters convert at the live rate.
            </div>
          </div>
        </div>

        <div className="assumption-card">
          <div className="assumption-card-title" style={{ color: "var(--green)" }}>Reading the table</div>
          <div className="assumption-row">
            <div className="assumption-key">Drop needed · worst drop</div>
            <div className="assumption-val">
              Drop needed is the fall from today&apos;s price to the buy-below price. Worst drop is the stock&apos;s
              largest peak-to-trough fall since 2016 (for most names, March 2020). They&apos;re shown side by side as
              context for a panic-buying plan; neither feeds the valuation.
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">Colours</div>
            <div className="assumption-val">
              Expected return: green ≥ hurdle, amber within 2 points, red below. Drop needed: green when a fall the
              size of the stock&apos;s worst would reach the buy price, amber within 10 points.
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">P/E column</div>
            <div className="assumption-val">
              Today&apos;s price ÷ normalized EPS, shown for orientation only.
            </div>
          </div>
        </div>

        <div className="assumption-card">
          <div className="assumption-card-title" style={{ color: "var(--red)" }}>Known limits</div>
          <div className="assumption-row">
            <div className="assumption-key">Earnings are treated as cash</div>
            <div className="assumption-val">
              Discounting full earnings assumes growth needs no reinvestment beyond depreciation. That&apos;s
              generous for capital-heavy growers (rails, pipelines, waste all spend more than depreciation).
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">One growth rate for everyone</div>
            <div className="assumption-val">
              That is the point of the exercise, but it flatters some names. Refiners&apos; per-share earnings grew
              through buybacks, not volume (Valero&apos;s 2025 net income roughly matched 2016&apos;s), and Exxon
              averaged ~$22B a year of earnings over 2016–25 versus ~$34B over 2006–15.
            </div>
          </div>
          <div className="assumption-row">
            <div className="assumption-key">Upkeep</div>
            <div className="assumption-val">
              Earnings are static (lib/stalwarts-data.ts). After each February 10-K season, append the new fiscal year
              and refresh TTM and share counts. Prices, dividends and drawdowns update live.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
