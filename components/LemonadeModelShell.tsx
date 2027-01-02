"use client"
import { useState, useMemo } from "react"
import type { LemonadeModelConfig } from "@/lib/lemonade-models"
import { runLemonadeDCF, buildLemonadeSensitivity } from "@/lib/lemonade-engine"
import { ExitBridge, ExitPeSlider, exitKpis, fReturn, returnClass } from "@/components/ExitPeSections"

// ── Formatters ─────────────────────────────────────────────────
function f2(n: number) { return n.toFixed(2) }
function fPct(n: number) { return (n * 100).toFixed(1) + "%" }

// Sub-$1B → $M; $1B+ → $B; parentheses for negatives
function fB(n: number): string {
  const abs = Math.abs(n)
  const text = abs >= 1 ? "$" + abs.toFixed(1) + "B" : "$" + Math.round(abs * 1000) + "M"
  return n < 0 ? `(${text})` : text
}

// Combined ratio color: green <90%, accent <100%, amber <110%, red ≥110%
function combinedRatioColor(cr: number): string {
  if (cr < 0.90) return "var(--green)"
  if (cr < 1.00) return "var(--accent)"
  if (cr < 1.10) return "var(--amber)"
  return "var(--red)"
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.001

function Slider({ label, min, max, step, value, onChange, color, lo, hi }: {
  label: string; min: number; max: number; step: number; value: number
  onChange: (n: number) => void; color: string; lo: string; hi: string
}) {
  return (
    <div className="control-group">
      <div className="section-label">{label}</div>
      <input
        type="range" aria-label={label} min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        style={{ width: 180, accentColor: color }}
      />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-3)", width: 180 }}>
        <span>{lo}</span><span>{hi}</span>
      </div>
    </div>
  )
}

function ReturnTable({ corner, rows, cols, grid, rowSel, colSel, fRow, fCol, accent }: {
  corner: string; rows: number[]; cols: number[]; grid: number[][]
  rowSel: number; colSel: number
  fRow: (n: number) => string; fCol: (n: number) => string; accent: string
}) {
  const head = (on: boolean) => ({ color: on ? accent : "var(--text-3)", fontWeight: on ? 700 : 400 })
  return (
    <div style={{ overflowX: "auto", marginBottom: 24 }}>
      <table className="sens-table">
        <thead>
          <tr>
            <th style={{ textAlign: "left" }}>{corner}</th>
            {cols.map(c => <th key={c} style={head(near(c, colSel))}>{fCol(c)}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={r}>
              <td style={head(near(r, rowSel))}>{fRow(r)}</td>
              {cols.map((c, ci) => {
                const sel = near(r, rowSel) && near(c, colSel)
                return (
                  <td key={c} className={`${returnClass(grid[ri][ci])} ${sel ? "sens-cell-selected" : ""}`}
                    style={sel ? { borderColor: accent, color: accent } : {}}>
                    {fReturn(grid[ri][ci])}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function LemonadeModelShell({
  model,
  priceSource,
}: {
  model: LemonadeModelConfig
  priceSource?: string
}) {
  const [lossRatio, setLossRatio] = useState(model.lossRatioDefault)
  const [perDollar, setPerDollar] = useState(model.premiumPerDollar)
  const [retention, setRetention] = useState(model.retention)
  const [exitPE,    setExitPE]    = useState(model.exitPE)
  const [tab,       setTab]       = useState<"model" | "sensitivity" | "assumptions">("model")

  const M = useMemo(
    () => runLemonadeDCF(model, lossRatio, exitPE, { premiumPerDollar: perDollar, retention }),
    [model, lossRatio, exitPE, perDollar, retention])
  const SENS = useMemo(
    () => buildLemonadeSensitivity(model, lossRatio, exitPE, { premiumPerDollar: perDollar, retention }),
    [model, lossRatio, exitPE, perDollar, retention])

  const accent = model.accentColor ?? "var(--accent)"
  const upCol  = M.updown > 0 ? "var(--green)" : "var(--red)"
  const first  = M.rows[0]
  const last   = M.rows[M.rows.length - 1]

  const kpis = [
    {
      label: "Intrinsic Value / Share",
      value: "$" + Math.round(M.perShare),
      sub:   `vs $${model.currentPrice} · ${M.updown > 0 ? "+" : ""}${M.updown.toFixed(1)}% implied`,
      color: upCol,
    },
    {
      label: "10-yr Implied CAGR",
      value: fReturn(M.impliedCAGR),
      sub:   `from $${model.currentPrice} today`,
      color: upCol,
    },
    ...exitKpis(M.exit, last.year),
    {
      label: `${last.year}E Cost Ratio`,
      value: fPct(last.costRatio),
      sub:   `Everything except claims · ${fPct(first.costRatio)} in ${first.year}E`,
      color: "var(--text-1)",
    },
    {
      label: `${last.year}E Combined Ratio`,
      value: fPct(last.combinedRatio),
      sub:   `Claims ${fPct(last.lossRatio)} + Costs ${fPct(last.costRatio)}`,
      color: combinedRatioColor(last.combinedRatio),
    },
  ]

  return (
    <div>
      {/* header */}
      <div className="model-header">
        <div className="model-header-row">
          <div className="model-ticker-badge" style={{ background: "#c94f1a" }}>
            {model.ticker}
          </div>
          <div className="model-header-label">
            {model.name} · {model.exchange} · IFP-Driven Model
          </div>
        </div>
        <div className="model-subline">
          Base year FY{model.baseYear}E · In-force premium (IFP) ${model.baseIfp.toFixed(3)}B ·{" "}
          {(model.sharesOut * 1000).toFixed(1)}M shares · Price ref ${model.currentPrice}{" "}
          {priceSource && (
            <span style={{ color: priceSource.startsWith("Live") ? "var(--green)" : "var(--text-3)", fontWeight: 500 }}>
              ({priceSource})
            </span>
          )}
        </div>
        <div className="model-subline">
          Claims {fPct(first.lossRatio)} → {fPct(last.lossRatio)} · $1 of marketing wins ${f2(perDollar)} of premium ·{" "}
          {fPct(retention)} of premium kept each year · WACC {fPct(model.waccDefault)} · Exit P/E {exitPE}×
        </div>
      </div>

      {/* controls */}
      <div className="controls-row">
        <Slider label={`Claims ratio in ${last.year}: ${fPct(lossRatio)}`} min={55} max={80} step={0.5}
          value={+(lossRatio * 100).toFixed(1)} onChange={n => setLossRatio(n / 100)} color={accent} lo="55%" hi="80%" />
        <Slider label={`Premium won per $1 of marketing: $${f2(perDollar)}`} min={1.5} max={5} step={0.1}
          value={perDollar} onChange={setPerDollar} color={accent} lo="$1.50" hi="$5.00" />
        <Slider label={`Premium kept each year: ${fPct(retention)}`} min={78} max={96} step={1}
          value={Math.round(retention * 100)} onChange={n => setRetention(n / 100)} color={accent} lo="78%" hi="96%" />
        <ExitPeSlider value={exitPE} onChange={setExitPE} color={accent} />

        <div className="control-group">
          <div className="section-label">View</div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["model", "sensitivity", "assumptions"] as const).map(t => (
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
          {/* ── SECTION 1: Where costs go ────────────────────── */}
          <div className="section-label">Costs Other Than Claims, % of Gross Earned Premium</div>
          <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 10 }}>
            Overhead shrinks as premium grows. Marketing does not: it pays for growth and replaces the {fPct(1 - retention)} of
            premium lost each year.
          </div>
          <div style={{ overflowX: "auto", marginBottom: 24 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Marketing</th>
                  <th>Taxes &amp; Commissions</th>
                  <th>Payment Fees</th>
                  <th>Policy Staff &amp; Data</th>
                  <th>Overhead</th>
                  <th>Total Costs</th>
                  <th>Claims</th>
                  <th>Combined</th>
                </tr>
              </thead>
              <tbody>
                {M.rows.map(r => (
                  <tr key={r.year}>
                    <td>{r.year}</td>
                    <td>{fPct(r.marketing / r.gep)}</td>
                    <td>{fPct(r.taxCommission / r.gep)}</td>
                    <td>{fPct(r.paymentFees / r.gep)}</td>
                    <td>{fPct(r.policyOps / r.gep)}</td>
                    <td>{fPct(r.overhead / r.gep)}</td>
                    <td style={{ color: "var(--amber)", fontWeight: 600 }}>{fPct(r.costRatio)}</td>
                    <td>{fPct(r.lossRatio)}</td>
                    <td style={{ color: combinedRatioColor(r.combinedRatio), fontWeight: 600 }}>{fPct(r.combinedRatio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* ── SECTION 2: Income statement ──────────────────── */}
          <div className="section-label">FY{first.year}–{last.year} Income Statement</div>
          <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 10 }}>
            Net premium − claims − marketing − selling costs − overhead + reinsurer commission + other income = pre-tax profit.
            Claims are a share of net premium; costs are a share of gross premium, as Lemonade reports them.
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>IFP</th>
                  <th>Gross Premium</th>
                  <th>Net Premium</th>
                  <th>Claims</th>
                  <th>Marketing</th>
                  <th>Selling Costs</th>
                  <th>Overhead</th>
                  <th>Reinsurer Comm</th>
                  <th>Other Income</th>
                  <th>Pre-tax</th>
                  <th>Net Income</th>
                  <th>Margin</th>
                  <th>Shares</th>
                  <th>EPS</th>
                  <th>Book Equity</th>
                </tr>
              </thead>
              <tbody>
                {M.rows.map(r => {
                  const eps = r.netIncome / r.shares
                  const col = r.netIncome < 0 ? "var(--red)" : "var(--text-1)"
                  return (
                    <tr key={r.year}>
                      <td>{r.year}</td>
                      <td style={{ color: accent }}>{fB(r.ifp)}</td>
                      <td>{fB(r.gep)}</td>
                      <td>{fB(r.nep)}</td>
                      <td style={{ color: "var(--red-dim)" }}>{fB(r.claims)}</td>
                      <td style={{ color: "var(--amber)" }}>{fB(r.marketing)}</td>
                      <td style={{ color: "var(--amber)" }}>{fB(r.sellingCosts)}</td>
                      <td style={{ color: "var(--amber)" }}>{fB(r.overhead)}</td>
                      <td style={{ color: "var(--green)" }}>{fB(r.reinsurerIncome)}</td>
                      <td style={{ color: "var(--green)" }}>{fB(r.otherIncome)}</td>
                      <td style={{ color: col }}>{fB(r.preTax)}</td>
                      <td style={{ color: col, fontWeight: 600 }}>{fB(r.netIncome)}</td>
                      <td style={{ color: r.netIncome < 0 ? "var(--red)" : "var(--text-3)" }}>{fPct(r.netMargin)}</td>
                      <td style={{ color: "var(--text-3)" }}>{Math.round(r.shares * 1000)}M</td>
                      <td style={{ color: col }}>{eps < 0 ? `($${f2(-eps)})` : `$${f2(eps)}`}</td>
                      <td style={{ color: "var(--purple)" }}>{fB(r.bookEquity)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* ── SECTION 3: Exit P/E bridge ─────────────────── */}
          <ExitBridge exit={M.exit} year={last.year} wacc={model.waccDefault} currentPrice={model.currentPrice} color={accent}
            note={`Net income already includes ${fB(last.gep * model.investmentIncomeRate)} of investment income, so cash is not added on top. Much of an insurer's cash also backs policyholder claims.`} />
        </div>
      )}

      {/* ── SENSITIVITY TAB ── */}
      {tab === "sensitivity" && (
        <div>
          <div className="section-label">10-yr Implied CAGR by Claims Ratio and Exit P/E</div>
          <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 14 }}>
            Rows = claims ratio in {last.year} · Columns = exit P/E · Highlighted = current sliders
          </div>
          <ReturnTable corner="Claims ↓ / Exit P/E →" rows={SENS.lossRatios} cols={SENS.pes} grid={SENS.claimsGrid}
            rowSel={lossRatio} colSel={exitPE} fRow={fPct} fCol={n => `${n}×`} accent={accent} />

          <div className="section-label">10-yr Implied CAGR by Marketing Efficiency and Retention</div>
          <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 14 }}>
            Rows = premium won per $1 of marketing · Columns = premium kept each year · Applied to all ten years
          </div>
          <ReturnTable corner="Won per $1 ↓ / Kept →" rows={SENS.yields} cols={SENS.retentions} grid={SENS.growthGrid}
            rowSel={perDollar} colSel={retention} fRow={n => `$${f2(n)}`} fCol={fPct} accent={accent} />

          <div className="sens-legend">
            {[
              ["var(--green)",  "var(--green-dim)",  "20% or more (hurdle)"],
              ["var(--accent)", "var(--accent-dim)", "10–20%"],
              ["var(--amber)",  "var(--amber-dim)",  "0–10%"],
              ["var(--red)",    "var(--red-dim)",    "Below 0%"],
            ].map(([col, bg, lbl]) => (
              <div key={lbl} className="sens-legend-item" style={{ color: col }}>
                <span className="sens-legend-swatch" style={{ background: bg, border: `1px solid ${col}66` }} />
                {lbl}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── ASSUMPTIONS TAB ── */}
      {tab === "assumptions" && (
        <div className="assumptions-grid">
          {[
            {
              title: "Growth",
              color: accent,
              rows: [
                [`In-force premium, end of ${model.baseYear}E`, `$${model.baseIfp.toFixed(3)}B — midpoint of company guidance`],
                ["Growth 2027–2030", fPct(model.ifpGrowth[0]) + "/yr"],
                ["Growth 2031–2036", fPct(model.ifpGrowth[4]) + "/yr"],
                [`In-force premium, ${last.year}E`, fB(last.ifp)],
              ],
            },
            {
              title: "Marketing",
              color: "var(--amber)",
              rows: [
                ["How it is built", "(Growth in premium + premium lost) ÷ premium won per $1, plus interest on General Catalyst funding"],
                ["Premium won per $1", `$${f2(model.premiumPerDollar)} — $2.41 in Q3 2026, about $2.50 a year since 2024`],
                ["Premium kept each year", `${fPct(model.retention)} — as reported for Q3 2026`],
              ],
            },
            {
              title: "Selling Costs",
              color: "var(--amber)",
              rows: [
                ["Taxes and commissions", `${(model.taxAndCommissionRate * 100).toFixed(2)}% of gross premium (2025 actual), less reinsurers' share`],
                ["Card and payment fees", `${fPct(model.paymentFeeStart)} → ${fPct(model.paymentFeeEnd)} of gross premium (estimate)`],
                ["Policy staff, data and services", `${fB(model.basePolicyOps)} in ${model.baseYear}E, +${fPct(model.policyOpsGrowth)}/yr (estimate)`],
                ["Selling costs in total", `${fPct(first.sellingCosts / first.gep)} in ${first.year}E → ${fPct(last.sellingCosts / last.gep)} in ${last.year}E`],
              ],
            },
            {
              title: "Overhead",
              color: "var(--amber)",
              rows: [
                ["What it covers", "Technology, general and administrative, and fixed marketing, including stock pay"],
                ["Path", `${fB(model.baseOverhead)} in ${model.baseYear}E, +${fPct(model.overheadGrowth)}/yr`],
              ],
            },
            {
              title: "Claims & Reinsurance",
              color: "var(--green)",
              rows: [
                ["Claims ratio", `${fPct(model.lossRatioStart)} in ${first.year} → ${fPct(model.lossRatioDefault)} in ${last.year}: savings are shared with customers`],
                ["Passed to reinsurers", `${fPct(model.cessionStart)} → ${fPct(model.cessionEnd)} of premium`],
                ["Commission from reinsurers", `${fPct(model.cedingCommission)} of premium passed on`],
                ["Investment income", `${fPct(model.investmentIncomeRate)} of gross premium`],
                ["Commission and other income", `${fPct(model.sideIncomeRate)} of gross premium`],
              ],
            },
            {
              title: "Tax, Shares & Valuation",
              color: "var(--purple)",
              rows: [
                ["Tax", `${fPct(model.taxRate)} federal on profits. Past losses are ignored, which is cautious`],
                ["Shares", `${(model.sharesOut * 1000).toFixed(1)}M → ${Math.round(last.shares * 1000)}M in ${last.year}`],
                ["Exit P/E", `${model.exitPE}× on ${last.year} net income`],
                ["Discount rate", fPct(model.waccDefault)],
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
        For informational and educational purposes only · Not investment advice · All figures in USD ·
        Forecasts are estimates · Updated {model.lastUpdated}
      </div>
    </div>
  )
}
