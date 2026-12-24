"use client"
import { useState, useMemo } from "react"
import type { NvrModelConfig, NvrScenario } from "@/lib/nvr-models"
import { runNvrDCF, nvrInputs, nvrPriceForReturn } from "@/lib/nvr-engine"
import { SegmentChart, C } from "@/components/AmazonCharts"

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
  const hurdlePx = nvrPriceForReturn(M.perShare, inp.wacc, HURDLE)
  const ttmPE    = model.currentPrice / model.baseEps

  const kpis = [
    {
      label: "Intrinsic Value / Share", value: fUsd(M.perShare), color: upCol,
      sub: `vs ${fUsd(model.currentPrice)} · ${M.updown > 0 ? "+" : ""}${f1(M.updown)}%`,
    },
    {
      label: "10-yr Implied CAGR", value: fSign(M.impliedCAGR),
      color: M.impliedCAGR >= HURDLE ? "var(--green)" : "var(--amber)",
      sub: `DCF · hurdle ${fPct(HURDLE)}`,
    },
    {
      label: "Exit Multiple CAGR", value: fSign(M.buybackCAGR), color: "var(--purple)",
      sub: `${model.exitPE}× ${last.year}E EPS of ${fUsd(last.eps)}`,
    },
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
          <div className="model-header-label">{model.name} · {model.exchange} · Gross-Margin DCF</div>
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
          100% of FCF buys back stock at {f1(inp.buybackPE)}× that year&apos;s EPS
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
        <Slider label="Terminal growth" value={inp.termG} min={1} max={4} step={0.5} fmt={fPct} color={color} onChange={termG => set({ termG })} />
        <Slider label="Buyback P/E" value={inp.buybackPE} min={8} max={25} step={0.5} scale={1} fmt={n => f1(n) + "×"} color={color} onChange={buybackPE => set({ buybackPE })} />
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
                  <th>Gross profit ({fPct(inp.grossMargin)})</th>
                  <th>− SG&amp;A ({fPct(sgaRatio)})</th>
                  <th>+ Mortgage</th>
                  <th>Operating profit</th>
                  <th>Net income</th>
                  <th>FCF ({fPct(inp.fcfConversion)})</th>
                  <th>PV of FCF</th>
                </tr>
              </thead>
              <tbody>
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
                    <td style={{ color: "var(--accent)" }}>{fB(r.pvFcf)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={8} style={{ color: "var(--text-3)", fontSize: 11, textAlign: "left" }}>
                    Terminal value · g={fPct(inp.termG)} · WACC={fPct(inp.wacc)} · {f1(M.gordon)}× FCF · {fPct(M.tvWeight)} of EV
                  </td>
                  <td style={{ color: "var(--accent)", fontWeight: 600 }}>{fB(M.pvTv)}</td>
                </tr>
                <tr className="ev-row">
                  <td colSpan={8} style={{ color: "var(--accent)", fontWeight: 600, textAlign: "left" }}>Enterprise Value (PV FCF + PV TV)</td>
                  <td style={{ color: "var(--accent)", fontWeight: 700, fontSize: 14 }}>{fB(M.ev)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="bridge-card">
            <div className="section-label">Value Bridge → Per Share</div>
            {[
              ["Enterprise value (PV FCF + PV TV)", fB(M.ev), "var(--text-1)"],
              ["(+) Net cash, Sep 30, 2026", fM(model.netCash), "var(--green)"],
              ["(=) Intrinsic equity value", fB(M.equity), "var(--accent)"],
              ["(−) PV of cash spent on buybacks", fB(M.holder.pvBuybacks), "var(--red)"],
              ["Equity left for remaining holders", fB(M.holder.holderEquity), "var(--accent)"],
              [`÷ Diluted shares left in ${last.year}`, fSh(last.sharesEnd), "var(--text-2)"],
              ["Intrinsic value / share", fUsd(M.perShare), color],
              ["Current price", fUsd(model.currentPrice), "var(--text-3)"],
              ["Implied upside / (downside)", `${M.updown > 0 ? "+" : ""}${f1(M.updown)}%`, upCol],
              ["10-yr implied CAGR", fSign(M.impliedCAGR), upCol],
            ].map(([k, v, col]) => (
              <div key={k} className="bridge-row">
                <span className="bridge-label">{k}</span>
                <span className="bridge-value" style={{ color: col }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── BUYBACKS TAB ── */}
      {tab === "buybacks" && (
        <div>
          <p style={{ fontSize: 12, color: "var(--text-2)", maxWidth: 720, marginBottom: 16, lineHeight: 1.6 }}>
            All free cash flow buys back stock, so remaining holders are paid through a bigger slice of the company. The DCF takes the
            cash spent ({fB(M.holder.pvBuybacks)} in today&apos;s money) out of equity value, then divides by the {fSh(last.sharesEnd)} shares left.
            The return at the bottom of this tab is a cross-check that skips the DCF: year-10 EPS at a {model.exitPE}× exit multiple.
            The stock trades at {f1(ttmPE)}× trailing EPS today.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 14, marginBottom: 22 }}>
            <SegmentChart title="EPS" years={M.rows.map(r => r.year)} unit="$" series={[{ label: "EPS", data: M.rows.map(r => r.eps), color: C.purple }]} />
            <SegmentChart title="Diluted shares at year-end (millions)" years={M.rows.map(r => r.year)} unit="M" series={[{ label: "Shares", data: M.rows.map(r => r.sharesEnd * 1000), color: accent }]} />
          </div>
          <div className="section-label">Repurchases at {f1(inp.buybackPE)}× model-year EPS — {caseName}</div>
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
                    <td style={{ color: "var(--green)" }}>{Math.round(r.sharesRetired * 1e9).toLocaleString("en-US")}</td>
                    <td>{fSh(r.sharesEnd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bridge-card">
            <div className="section-label">Exit Multiple → Return</div>
            {[
              [`${last.year}E EPS`, fUsd(last.eps), "var(--purple)"],
              [`× Exit multiple`, `${model.exitPE}×`, "var(--text-2)"],
              [`Price at end of ${last.year}`, fUsd(M.exitPrice), "var(--text-1)"],
              ["Current price", fUsd(model.currentPrice), "var(--text-3)"],
              ["10-yr CAGR", fSign(M.buybackCAGR), "var(--purple)"],
            ].map(([k, v, col]) => (
              <div key={k} className="bridge-row">
                <span className="bridge-label">{k}</span>
                <span className="bridge-value" style={{ color: col }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── SENSITIVITY TAB ── */}
      {tab === "sensitivity" && (
        <div>
          <ReturnGrid
            title="10-yr CAGR (DCF): Gross margin × growth" corner="Growth ↓ / Gross margin →"
            note="Other inputs follow the sliders. Green clears the 20% hurdle, blue is 12% or more, amber 9–12%, red below 9%."
            cols={[0.16, 0.18, 0.20, 0.22, 0.25]} rows={[0.02, 0.03, 0.04, 0.05, 0.06]}
            cell={(revGrowth, grossMargin) => runNvrDCF(model, { ...inp, revGrowth, grossMargin }).impliedCAGR}
            colSel={inp.grossMargin} rowSel={inp.revGrowth} colFmt={fPct} rowFmt={fPct} color={color}
          />
          <ReturnGrid
            title="10-yr CAGR (DCF): WACC × terminal growth" corner="Terminal g ↓ / WACC →"
            note={`${fPct(inp.grossMargin)} gross margin, ${fPct(inp.revGrowth)} growth.`}
            cols={[0.08, 0.085, 0.09, 0.095, 0.10]} rows={[0.02, 0.025, 0.03, 0.035, 0.04]}
            cell={(termG, wacc) => runNvrDCF(model, { ...inp, termG, wacc }).impliedCAGR}
            colSel={inp.wacc} rowSel={inp.termG} colFmt={fPct} rowFmt={fPct} color={color}
          />
          <ReturnGrid
            title="10-yr CAGR (exit multiple): Gross margin × buyback P/E" corner="Buyback P/E ↓ / Gross margin →"
            note={`Cheaper repurchases retire more shares. The exit multiple stays at ${model.exitPE}×.`}
            cols={[0.16, 0.18, 0.20, 0.22, 0.25]} rows={[10, 12.5, 15, 17.5, 20]}
            cell={(buybackPE, grossMargin) => runNvrDCF(model, { ...inp, buybackPE, grossMargin }).buybackCAGR}
            colSel={inp.grossMargin} rowSel={inp.buybackPE} colFmt={fPct} rowFmt={n => f1(n) + "×"} color={color}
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
                  <div className="sc-card-stat">10-yr CAGR: {fPct(r.impliedCAGR)} (DCF) · {fPct(r.buybackCAGR)} (exit multiple)</div>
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
                ["Revenue growth", `${fPct(model.revGrowth)} a year for 10 years, then ${fPct(model.termGrowth)}`],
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
                ["Buybacks", `100% of FCF, at ${model.buybackPE}× the model year's EPS (beginning-of-year shares)`],
                ["Exit multiple", `${model.exitPE}×, used only in the exit-multiple cross-check. Trailing P/E today is ${f1(ttmPE)}×`],
              ],
            },
            {
              title: "Valuation", color: "var(--amber)",
              rows: [
                ["Default WACC", fPct(model.waccDefault)],
                ["Implied CAGR", "(Value per share × (1 + WACC)^10 ÷ price)^(1/10) − 1"],
                ["Share count", `${fSh(model.sharesOut)}: 2,644,276 outstanding plus 120,265 of option dilution`],
                ["Net cash", `${fM(model.netCash)}: $1,125M cash less $908M senior notes`],
                ["Interest", "Left out of earnings, because net cash is added to value directly"],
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
        Value/share = (Σ PV FCF + PV terminal + net cash − PV of buyback cash) ÷ year-10 diluted shares ·
        Updated {model.lastUpdated}
      </div>
    </div>
  )
}
