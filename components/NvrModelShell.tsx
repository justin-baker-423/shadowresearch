"use client"
import { useState, useMemo } from "react"
import type { NvrModelConfig, NvrScenario } from "@/lib/nvr-models"
import { runNvrDCF, nvrInputs, nvrPriceForReturn } from "@/lib/nvr-engine"
import { SegmentChart, C } from "@/components/AmazonCharts"
import { ExitBridge, ExitPeSlider, exitKpis, fPrice } from "@/components/ExitPeSections"

const SCENARIOS: NvrScenario[] = ["bear", "base", "bull"]
const HURDLE = 0.20

const SC_COLORS: Record<NvrScenario, { color: string; dim: string }> = {
  bear: { color: "var(--red)",    dim: "var(--red-dim)"    },
  base: { color: "var(--accent)", dim: "var(--accent-dim)" },
  bull: { color: "var(--green)",  dim: "var(--green-dim)"  },
}

const f1    = (n: number) => n.toFixed(1)
const fPct  = (n: number) => f1(n * 100) + "%"
const fSign = (n: number) => (n > 0 ? "+" : "") + fPct(n)
const fB    = (n: number) => "$" + n.toFixed(2) + "B"
const fM    = (n: number) => "$" + Math.round(n * 1000).toLocaleString("en-US") + "M"
const fUsd  = (n: number) => "$" + Math.round(n).toLocaleString("en-US")
const fSh   = (n: number) => (n * 1000).toFixed(2) + "M"
const fCnt  = (n: number) => Math.round(n * 1e9).toLocaleString("en-US")
const cap   = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const near  = (a: number, b: number) => Math.abs(a - b) < 0.0005

function Slider({ label, value, min, max, step, fmt, scale = 100, color, onChange }: {
  label: string; value: number; min: number; max: number; step: number
  fmt: (n: number) => string; scale?: number; color: string; onChange: (n: number) => void
}) {
  return (
    <div className="control-group">
      <div className="section-label">{label}: {fmt(value)}</div>
      <input
        type="range" aria-label={label} min={min} max={max} step={step}
        value={Number((value * scale).toFixed(4))}
        onChange={e => onChange(Number(e.target.value) / scale)}
        style={{ width: 150, accentColor: color }}
      />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-3)", width: 150 }}>
        <span>{fmt(min / scale)}</span><span>{fmt(max / scale)}</span>
      </div>
    </div>
  )
}

function ReturnGrid({ title, note, corner, cols, rows, cell, colSel, rowSel, colFmt, rowFmt, color }: {
  title: string; note: string; corner: string
  cols: number[]; rows: number[]
  cell: (row: number, col: number) => number
  colSel: number; rowSel: number
  colFmt: (n: number) => string; rowFmt: (n: number) => string
  color: string
}) {
  return (
    <div style={{ marginBottom: 26 }}>
      <div className="section-label">{title}</div>
      <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 12 }}>{note}</div>
      <div style={{ overflowX: "auto" }}>
        <table className="sens-table">
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>{corner}</th>
              {cols.map(c => (
                <th key={c} style={near(c, colSel) ? { color, fontWeight: 700 } : { color: "var(--text-3)" }}>{colFmt(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r}>
                <td style={near(r, rowSel) ? { color, fontWeight: 700 } : { color: "var(--text-2)" }}>{rowFmt(r)}</td>
                {cols.map(c => {
                  const v   = cell(r, c)
                  const sel = near(c, colSel) && near(r, rowSel)
                  const cls = v >= HURDLE ? "sens-cell-green" : v >= 0.12 ? "sens-cell-accent" : v >= 0.09 ? "sens-cell-amber" : "sens-cell-red"
                  return (
                    <td key={c} className={`${cls} ${sel ? "sens-cell-selected" : ""}`} style={sel ? { borderColor: color, color } : {}}>
                      {fPct(v)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function NvrModelShell({ model, priceSource }: {
  model: NvrModelConfig; priceSource?: string
}) {
  const [inp, setInp] = useState(() => nvrInputs(model))
  const [tab, setTab] = useState<"model" | "buybacks" | "sensitivity" | "assumptions">("model")

  const M   = useMemo(() => runNvrDCF(model, inp), [model, inp])
  const set = (patch: Partial<typeof inp>) => setInp(prev => ({ ...prev, ...patch }))

  // A scenario is only a gross margin, so the margin slider picks the active button.
  const sc       = SCENARIOS.find(s => near(model.scenarios[s].grossMargin, inp.grossMargin))
  const color    = sc ? SC_COLORS[sc].color : "var(--purple)"
  const caseName = sc ? `${cap(sc)} Case` : "Custom Case"

  const accent   = model.accentColor ?? "var(--accent)"
  const upCol    = M.updown > 0 ? "var(--green)" : "var(--red)"
  const last     = M.rows[9]
  const sgaRatio = model.baseSga / model.baseRevenue
  const ttmGM    = 1 - model.baseCogs / model.baseRevenue
  const hurdlePx = nvrPriceForReturn(M.exit.exitPrice, HURDLE)
  const ttmPE    = model.currentPrice / model.baseEps

  const kpis = [
    {
      label: "Intrinsic Value / Share", value: fUsd(M.perShare), color: upCol,
      sub: `vs ${fUsd(model.currentPrice)} · ${M.updown > 0 ? "+" : ""}${f1(M.updown)}%`,
    },
    {
      label: "10-yr Implied CAGR", value: fSign(M.impliedCAGR),
      color: M.impliedCAGR >= HURDLE ? "var(--green)" : "var(--amber)",
      sub: `hurdle ${fPct(HURDLE)}`,
    },
    ...exitKpis(M.exit, last.year),
    {
      label: `Price for ${Math.round(HURDLE * 100)}% Return`, value: fUsd(hurdlePx), color: "var(--text-1)",
      sub: `${f1((hurdlePx / model.currentPrice - 1) * 100)}% vs current price`,
    },
    {
      label: "Operating Margin", value: fPct(last.ebit / last.rev), color,
      sub: `${fPct(inp.grossMargin)} GM − ${fPct(sgaRatio)} SG&A + ${fPct(model.baseMortgage / model.baseRevenue)} mortgage`,
    },
    {
      label: `Shares by ${last.year}`, value: fSh(last.sharesEnd), color: "var(--text-1)",
      sub: `from ${fSh(model.sharesOut)} · ${fPct(last.sharesRetired / last.sharesStart)} retired a year`,
    },
  ]

  return (
    <div>
      {/* header */}
      <div className="model-header">
        <div className="model-header-row">
          <div className="model-ticker-badge" style={{ background: accent }}>{model.ticker}</div>
          <div className="model-header-label">{model.name} · {model.exchange} · Gross-Margin Model</div>
        </div>
        <div className="model-subline">
          Base {model.baseLabel} · Homebuilding revenue {fB(model.baseRevenue)} · Gross margin {fPct(ttmGM)} ·{" "}
          {fSh(model.sharesOut)} diluted shares · Net cash {fM(model.netCash)} · Price ref {fUsd(model.currentPrice)}{" "}
          {priceSource && (
            <span style={{ color: priceSource.startsWith("Live") ? "var(--green)" : "var(--text-3)", fontWeight: 500 }}>
              ({priceSource})
            </span>
          )}
        </div>
        <div className="model-subline">
          Revenue and SG&amp;A both grow {fPct(inp.revGrowth)}/yr, so gross margin drives the result ·{" "}
          100% of FCF buys back stock at the exit P/E of {inp.exitPE}×
        </div>
      </div>

      {/* controls */}
      <div className="controls-row">
        <div className="control-group">
          <div className="section-label">Gross margin scenario</div>
          <div style={{ display: "flex", gap: 6 }}>
            {SCENARIOS.map(s => (
              <button key={s} onClick={() => set({ grossMargin: model.scenarios[s].grossMargin })} className={`sc-btn ${sc === s ? `active-${s}` : ""}`}>
                {cap(s)} {Math.round(model.scenarios[s].grossMargin * 100)}%
              </button>
            ))}
          </div>
        </div>
        <Slider label="Gross margin" value={inp.grossMargin} min={14} max={28} step={0.5} fmt={fPct} color={color} onChange={grossMargin => set({ grossMargin })} />
        <Slider label="Revenue + SG&A growth" value={inp.revGrowth} min={0} max={10} step={0.5} fmt={fPct} color={color} onChange={revGrowth => set({ revGrowth })} />
        <Slider label="WACC" value={inp.wacc} min={7} max={12} step={0.5} fmt={fPct} color={color} onChange={wacc => set({ wacc })} />
        <ExitPeSlider value={inp.exitPE} onChange={exitPE => set({ exitPE })} color={color} width={150} />
        <Slider label="FCF / net income" value={inp.fcfConversion} min={70} max={100} step={1} fmt={fPct} color={color} onChange={fcfConversion => set({ fcfConversion })} />
        <div className="control-group">
          <div className="section-label">View</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["model", "buybacks", "sensitivity", "assumptions"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)} className={`tab-btn ${tab === t ? "active" : ""}`}>{t}</button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI strip */}
      <div className="kpi-strip">
        {kpis.map(k => (
          <div key={k.label} className="kpi-card">
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value" style={{ color: k.color }}>{k.value}</div>
            <div className="kpi-sub">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* ── MODEL TAB ── */}
      {tab === "model" && (
        <div>
          <div style={{ marginBottom: 22 }}>
            <SegmentChart
              title={`Homebuilding gross margin: history vs the ${fPct(inp.grossMargin)} modeled`}
              years={model.grossMarginHistory.map(h => h.label)}
              unit="%"
              series={[
                { label: "Modeled margin", data: model.grossMarginHistory.map(() => inp.grossMargin * 100), color: C.amber, type: "line" },
                { label: "Actual gross margin", data: model.grossMarginHistory.map(h => h.pct), color: accent },
              ]}
            />
          </div>

          <div className="section-label">{model.baseYear + 1}–{last.year} Forecast — {caseName}</div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Revenue</th>
                  <th>Gross profit</th>
                  <th>− SG&amp;A</th>
                  <th>+ Mortgage</th>
                  <th>Op. profit</th>
                  <th>Net income</th>
                  <th>FCF</th>
                  <th>Shares repurchased</th>
                  <th>Shares outstanding</th>
                  <th>Price at {inp.exitPE}×</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ color: "var(--text-1)" }}>Today</td>
                  <td colSpan={8} />
                  <td>{fCnt(model.sharesOut)}</td>
                  <td style={{ color: "var(--accent)" }}>{fPrice(model.currentPrice)}</td>
                </tr>
                {M.rows.map(r => (
                  <tr key={r.year}>
                    <td style={{ color: "var(--text-1)" }}>{r.year}E</td>
                    <td>{fB(r.rev)}</td>
                    <td>{fB(r.gross)}</td>
                    <td style={{ color: "var(--text-2)" }}>{fM(r.sga)}</td>
                    <td style={{ color: "var(--text-2)" }}>{fM(r.mortgage)}</td>
                    <td style={{ color }}>{fB(r.ebit)}</td>
                    <td>{fB(r.ni)}</td>
                    <td style={{ color: "var(--purple)" }}>{fB(r.fcf)}</td>
                    <td style={{ color: "var(--green)" }}>{fCnt(r.sharesRetired)}</td>
                    <td>{fCnt(r.sharesEnd)}</td>
                    <td style={{ color: "var(--accent)" }}>{fPrice(r.priceAtPE)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 8 }}>
            Shares are diluted and shown at year-end. All FCF goes to repurchases, which retire {fPct(last.sharesRetired / last.sharesStart)} of
            the shares in {last.year}. From today to {last.year} the count falls {fPct(1 - last.sharesEnd / model.sharesOut)}.
          </div>

          <ExitBridge exit={M.exit} year={last.year} wacc={inp.wacc} currentPrice={model.currentPrice} color={color}
            note="All FCF buys back stock at the exit P/E, so you are paid through a bigger slice of the company. Interest is left out of earnings, so net cash is added once, in year 10." />
        </div>
      )}

      {/* ── BUYBACKS TAB ── */}
      {tab === "buybacks" && (
        <div>
          <p style={{ fontSize: 12, color: "var(--text-2)", maxWidth: 720, marginBottom: 16, lineHeight: 1.6 }}>
            All free cash flow buys back stock, so remaining holders are paid through a bigger slice of the company. Each year&apos;s
            repurchases are made at the {inp.exitPE}× exit P/E plus net cash per share, the same terms used for the {last.year} price.
            The stock trades at {f1(ttmPE)}× trailing EPS today.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14, marginBottom: 22 }}>
            <SegmentChart title="EPS" years={M.rows.map(r => r.year)} unit="$" series={[{ label: "EPS", data: M.rows.map(r => r.eps), color: C.purple }]} />
            <SegmentChart title="Diluted shares at year-end (millions)" years={M.rows.map(r => r.year)} unit="M" series={[{ label: "Shares", data: M.rows.map(r => r.sharesEnd * 1000), color: accent }]} />
          </div>
          <div className="section-label">Repurchases at {inp.exitPE}× model-year EPS plus net cash — {caseName}</div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th><th>Net income</th><th>Shares, start</th><th>EPS</th><th>EPS Δ</th>
                  <th>FCF spent</th><th>Buyback price</th><th>Shares retired</th><th>Shares, end</th>
                </tr>
              </thead>
              <tbody>
                {M.rows.map((r, i) => (
                  <tr key={r.year}>
                    <td style={{ color: "var(--text-1)" }}>{r.year}E</td>
                    <td>{fB(r.ni)}</td>
                    <td style={{ color: "var(--text-2)" }}>{fSh(r.sharesStart)}</td>
                    <td style={{ color: "var(--purple)" }}>{fUsd(r.eps)}</td>
                    <td style={{ color: "var(--text-2)" }}>{i === 0 ? "—" : fPct(r.eps / M.rows[i - 1].eps - 1)}</td>
                    <td>{fB(r.fcf)}</td>
                    <td>{fUsd(r.buybackPrice)}</td>
                    <td style={{ color: "var(--green)" }}>{fCnt(r.sharesRetired)}</td>
                    <td>{fSh(r.sharesEnd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── SENSITIVITY TAB ── */}
      {tab === "sensitivity" && (
        <div>
          <ReturnGrid
            title="10-yr CAGR: Gross margin × growth" corner="Growth ↓ / Gross margin →"
            note="Other inputs follow the sliders. Green clears the 20% hurdle, blue is 12% or more, amber 9–12%, red below 9%."
            cols={[0.16, 0.18, 0.20, 0.22, 0.25]} rows={[0.02, 0.03, 0.04, 0.05, 0.06]}
            cell={(revGrowth, grossMargin) => runNvrDCF(model, { ...inp, revGrowth, grossMargin }).impliedCAGR}
            colSel={inp.grossMargin} rowSel={inp.revGrowth} colFmt={fPct} rowFmt={fPct} color={color}
          />
          <ReturnGrid
            title="10-yr CAGR: Gross margin × exit P/E" corner="Exit P/E ↓ / Gross margin →"
            note="The exit P/E also prices the buybacks, so a higher multiple retires fewer shares."
            cols={[0.16, 0.18, 0.20, 0.22, 0.25]} rows={[10, 12, 15, 18, 20]}
            cell={(exitPE, grossMargin) => runNvrDCF(model, { ...inp, exitPE, grossMargin }).impliedCAGR}
            colSel={inp.grossMargin} rowSel={inp.exitPE} colFmt={fPct} rowFmt={n => n + "×"} color={color}
          />

          <div className="section-label">Three Gross Margins, Other Inputs at Defaults</div>
          <div className="sc-compare">
            {SCENARIOS.map(s => {
              const r  = runNvrDCF(model, nvrInputs(model, model.scenarios[s].grossMargin))
              const mt = SC_COLORS[s]
              return (
                <div key={s} className="sc-card" style={{ background: mt.dim, border: `1px solid ${mt.color}` }}>
                  <div className="sc-card-label" style={{ color: mt.color }}>{cap(s)} · {fPct(model.scenarios[s].grossMargin)} GM</div>
                  <div className="sc-card-value" style={{ color: mt.color }}>{fUsd(r.perShare)}</div>
                  <div className="sc-card-updown" style={{ color: "var(--text-2)" }}>{r.updown > 0 ? "+" : ""}{f1(r.updown)}% vs {fUsd(model.currentPrice)}</div>
                  <div className="sc-card-stat">10-yr CAGR: {fPct(r.impliedCAGR)}</div>
                  <div className="sc-card-stat">{r.rows[9].year}E EPS: {fUsd(r.rows[9].eps)}</div>
                  <div className="sc-card-stat">{model.scenarios[s].note}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── ASSUMPTIONS TAB ── */}
      {tab === "assumptions" && (
        <div className="assumptions-grid">
          {[
            {
              title: "Operating", color: "var(--accent)",
              rows: [
                ["Revenue growth", `${fPct(model.revGrowth)} a year for 10 years`],
                ["SG&A", `${fM(model.baseSga)} trailing, growing at the same rate as revenue, so it stays ${fPct(sgaRatio)} of revenue (5.9% in FY2025)`],
                ["Gross margin", SCENARIOS.map(s => fPct(model.scenarios[s].grossMargin)).join(" / ") + " (bear/base/bull), reached in year 1 and held flat"],
                ["Why 20%", "Mid-cycle: 20.4% average for 2002–25 and 18.3% for 2009–20. The 22–26% of 2021–24 is treated as boom over-earning"],
                ["Where it is now", `${fPct(ttmGM)} trailing, 18.3% in Q3 2026, so the base case assumes some recovery`],
                ["Mortgage banking", `${fM(model.baseMortgage)} trailing pre-tax income, grows with revenue`],
                ["Tax rate", `${fPct(model.taxRate)} (23.8% trailing, 24.5% in 9M 2026)`],
              ],
            },
            {
              title: "Cash Flow & Buybacks", color: "var(--purple)",
              rows: [
                ["FCF / net income", `${fPct(model.fcfConversion)}. For 2017–25, operating cash flow less capex and stock comp was 88% of net income`],
                ["Without the stock comp deduction", "About 94%. Stock comp is deducted because it is paid in new shares"],
                ["Buybacks", `100% of FCF, at the exit P/E × the model year's EPS, plus net cash per share (beginning-of-year shares)`],
                ["Exit P/E", `${model.exitPE}×, a cyclical multiple. It prices the buybacks and the year-10 shares. Trailing P/E today is ${f1(ttmPE)}×`],
              ],
            },
            {
              title: "Valuation", color: "var(--amber)",
              rows: [
                ["Default WACC", fPct(model.waccDefault)],
                ["Implied CAGR", "(Year-10 price ÷ today's price)^(1/10) − 1"],
                ["Share count", `${fSh(model.sharesOut)}: 2,644,276 outstanding plus 120,265 of option dilution`],
                ["Net cash", `${fM(model.netCash)}: $1,125M cash less $908M senior notes`],
                ["Interest", "Left out of earnings, because net cash is added in year 10"],
                ["Not modeled", "A housing downturn. The path is smooth, while actual gross margin fell to 12.6% in 2008"],
                ["Sources", "NVR Q4 2025 and Q3 2026 earnings releases, 10-Ks, SEC company facts"],
                ["Model last updated", model.lastUpdated],
              ],
            },
          ].map(sec => (
            <div key={sec.title} className="assumption-card">
              <div className="assumption-card-title" style={{ color: sec.color }}>{sec.title}</div>
              {sec.rows.map(([k, v]) => (
                <div key={k} className="assumption-row">
                  <div className="assumption-key">{k}</div>
                  <div className="assumption-val">{v}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="disclaimer">
        For informational and educational purposes only · Not investment advice ·
        Value/share = (year-10 earnings × exit P/E + net cash) ÷ year-10 diluted shares, discounted at WACC ·
        Updated {model.lastUpdated}
      </div>
    </div>
  )
}
