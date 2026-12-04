"use client"
import { useState, useMemo } from "react"
import type { BerkshireModelConfig, BerkshireScenario } from "@/lib/berkshire-models"
import { runBerkshireDCF, buildBerkshireSensitivity, historyCagr } from "@/lib/berkshire-engine"

const SC_COLORS: Record<BerkshireScenario, { color: string; dim: string }> = {
  bear: { color: "var(--red)",    dim: "var(--red-dim)"    },
  base: { color: "var(--accent)", dim: "var(--accent-dim)" },
  bull: { color: "var(--green)",  dim: "var(--green-dim)"  },
}

function f1(n: number) { return n.toFixed(1) }
function fPct(n: number) { return f1(n * 100) + "%" }
function fUsdB(n: number) { return (n < 0 ? "−$" : "$") + f1(Math.abs(n)) + "B" }
function fUsd2(n: number) { return "$" + n.toFixed(2) }
function fUsd0(n: number) { return "$" + Math.round(n).toLocaleString() }

export default function BerkshireModelShell({ model, priceSource }: {
  model: BerkshireModelConfig; priceSource?: string
}) {
  const [sc,      setSc]      = useState<BerkshireScenario>("base")
  const [wacc,    setWacc]    = useState(model.waccDefault)
  const [horizon, setHorizon] = useState(model.horizonDefault)
  const [tab,     setTab]     = useState<"model" | "sensitivity" | "assumptions">("model")

  const M    = useMemo(() => runBerkshireDCF(model, sc, wacc, horizon), [model, sc, wacc, horizon])
  const SENS = useMemo(() => buildBerkshireSensitivity(model, sc, horizon), [model, sc, horizon])

  const scColors = SC_COLORS[sc]
  const accent   = model.accentColor ?? "var(--accent)"
  const upCol    = M.updown > 0 ? "var(--green)" : "var(--red)"
  const A        = model.scenarios[sc]
  const cap      = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  const lastYr   = model.baseYear + horizon

  const kpis = [
    {
      label: "Intrinsic Value / B Share",
      value: fUsd2(M.perShare),
      sub:   `vs $${model.currentPrice} · ${M.updown > 0 ? "+" : ""}${f1(M.updown)}% implied`,
      color: upCol,
    },
    {
      label: "10-yr Implied CAGR",
      value: `${M.impliedCAGR > 0 ? "+" : ""}${f1(M.impliedCAGR * 100)}%`,
      sub:   "no dividend · fair value accreted at hurdle",
      color: upCol,
    },
    {
      label: "Book Value Today",
      value: fUsd2(M.bvps0),
      sub:   `${fUsdB(model.book0)} incl. ${fUsdB(model.cash0)} cash · P/B ${M.marketPB.toFixed(2)}×`,
      color: "var(--text-1)",
    },
    {
      label: "PV of Excess Returns",
      value: fUsdB(M.sumPvExcess),
      sub:   `${fUsd2(M.sumPvExcess / model.sharesOutB)}/sh above the ${fPct(wacc)} hurdle`,
      color: scColors.color,
    },
    {
      label: `Book / Share Sep ${lastYr}`,
      value: fUsd0(M.bvpsN),
      sub:   `${fPct(M.blendedCagr)}/yr blended book CAGR`,
      color: "var(--text-1)",
    },
    {
      label: "Implied P/B",
      value: M.impliedPB.toFixed(2) + "×",
      sub:   `vs market ${M.marketPB.toFixed(2)}× book`,
      color: "var(--purple)",
    },
  ]

  return (
    <div>
      {/* header */}
      <div className="model-header">
        <div className="model-header-row">
          <div className="model-ticker-badge" style={{ background: accent === "var(--accent)" ? "#1457c8" : accent }}>
            {model.ticker}
          </div>
          <div className="model-header-label">{model.name} · {model.exchange} · Book-Value Compounding</div>
        </div>
        <div className="model-subline">
          Base {model.baseDate} (Q3 10-Q) · Book {fUsdB(model.book0)} · Cash & T-bills {fUsdB(model.cash0)} net ·{" "}
          {f1(model.sharesOutB * 1000)}M B-equivalent shares (A × {model.classARatio.toLocaleString()}) ·{" "}
          Price ref ${model.currentPrice}{" "}
          {priceSource && (
            <span style={{ color: priceSource.startsWith("Live") ? "var(--green)" : "var(--text-3)", fontWeight: 500 }}>
              ({priceSource})
            </span>
          )}
        </div>
        <div className="model-subline">
          {A.label} · Value = book today + PV of earnings above a {fPct(wacc)} hurdle for {horizon} years ·
          after year {horizon} Berkshire is worth its book (no terminal)
        </div>
      </div>

      {/* controls */}
      <div className="controls-row">
        <div className="control-group">
          <div className="section-label">Scenario</div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["bear", "base", "bull"] as BerkshireScenario[]).map(s => (
              <button key={s} onClick={() => setSc(s)} className={`sc-btn ${sc === s ? `active-${s}` : ""}`}>
                {cap(s)}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <div className="section-label">Discount rate: {fPct(wacc)}</div>
          <input
            type="range" min={7} max={14} step={0.5} value={wacc * 100}
            onChange={e => setWacc(Number(e.target.value) / 100)}
            style={{ width: 160, accentColor: scColors.color }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-3)", width: 160 }}>
            <span>7%</span><span>14%</span>
          </div>
        </div>

        <div className="control-group">
          <div className="section-label">Compounding years: {horizon}</div>
          <input
            type="range" min={5} max={20} step={1} value={horizon}
            onChange={e => setHorizon(Number(e.target.value))}
            style={{ width: 160, accentColor: scColors.color }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-3)", width: 160 }}>
            <span>5</span><span>20</span>
          </div>
        </div>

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
          <div className="section-label">
            Book-Value Compounding — {cap(sc)} Case ($B · years end Sep 30)
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Opening Book</th>
                  {!A.cashDeployed && <th>of which Idle Cash</th>}
                  <th>Return on Book</th>
                  <th>Δ Book (Earnings)</th>
                  <th>Hurdle ({fPct(wacc)} × Book)</th>
                  <th>Excess Return</th>
                  <th>PV of Excess</th>
                  <th>Book / B Share</th>
                </tr>
              </thead>
              <tbody>
                {M.rows.map(r => {
                  const star = r.t === 5
                  return (
                    <tr key={r.year} style={{ borderBottom: `1px solid ${star ? scColors.color + "55" : "rgba(37,43,59,0.88)"}` }}>
                      <td style={{ color: star ? scColors.color : "var(--text-1)", fontWeight: star ? 700 : 400 }}>
                        {r.year}{star ? " ★" : ""}
                      </td>
                      <td>{fUsdB(r.openBook)}</td>
                      {!A.cashDeployed && <td style={{ color: "var(--text-2)" }}>{fUsdB(r.openCash)}</td>}
                      <td style={{ color: "var(--text-2)" }}>{fPct(r.roe)}</td>
                      <td>{fUsdB(r.earnings)}</td>
                      <td style={{ color: "var(--text-3)" }}>{fUsdB(r.hurdle)}</td>
                      <td style={{ color: r.excess >= 0 ? scColors.color : "var(--red)" }}>{fUsdB(r.excess)}</td>
                      <td style={{ color: "var(--accent)" }}>{fUsdB(r.pvExcess)}</td>
                      <td style={{ color: "var(--text-1)" }}>{fUsd2(r.closeBvps)}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="ev-row">
                  <td colSpan={A.cashDeployed ? 6 : 7} style={{ color: "var(--accent)", fontWeight: 600, textAlign: "left" }}>
                    Σ PV of excess returns, years 1–{horizon}
                  </td>
                  <td style={{ color: "var(--accent)", fontWeight: 700, fontSize: 14 }}>{fUsdB(M.sumPvExcess)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* bridge */}
          <div className="bridge-card">
            <div className="section-label">Value Bridge → Per B Share</div>
            {[
              [`Book value today (${model.baseDate}, incl. cash)`, fUsdB(model.book0),           "var(--text-1)"],
              [`(+) PV of excess returns, ${horizon} yrs`,          fUsdB(M.sumPvExcess),         M.sumPvExcess >= 0 ? "var(--green)" : "var(--red)"],
              ["(=) Intrinsic equity value",                        fUsdB(M.equity),              "var(--accent)"],
              [`    check: PV of ${lastYr} book (${fUsdB(M.bookN)})`, fUsdB(M.pvBookN),            "var(--text-3)"],
              [`Intrinsic value / B share (÷ ${f1(model.sharesOutB * 1000)}M)`, fUsd2(M.perShare), scColors.color],
              ["Current price",                                     `$${model.currentPrice}`,     "var(--text-3)"],
              ["Implied upside / (downside)",                       `${M.updown > 0 ? "+" : ""}${f1(M.updown)}%`, upCol],
              ["10-yr implied CAGR",                                `${M.impliedCAGR > 0 ? "+" : ""}${f1(M.impliedCAGR * 100)}%`, upCol],
              ["Per A share (× 1,500)",                             fUsd0(M.perShare * model.classARatio), "var(--text-3)"],
            ].map(([k, v, col]) => (
              <div key={k} className="bridge-row">
                <span className="bridge-label">{k}</span>
                <span className="bridge-value" style={{ color: col }}>{v}</span>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 12, lineHeight: 1.6 }}>
            Why excess return and not the full increase in book: a dollar Berkshire retains is already counted
            inside next year&apos;s opening book. Adding every year&apos;s full Δ book on top of book would count that
            dollar twice — once when earned and again through the compounding it funds. Only the return
            <em> above</em> the {fPct(wacc)} hurdle creates value beyond book.
          </div>
        </div>
      )}

      {/* ── SENSITIVITY TAB ── */}
      {tab === "sensitivity" && (
        <div>
          <div className="section-label">
            Intrinsic Value / B Share ($) — {cap(sc)} Case · {horizon} compounding years
          </div>
          <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 14 }}>
            Rows = compounding rate on {A.cashDeployed ? "whole book" : "operating book (cash idle)"} · Columns = discount rate · Highlighted = current
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="sens-table">
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Return ↓ / Discount →</th>
                  {SENS.waccs.map(w => (
                    <th key={w} style={{ color: Math.abs(w - wacc) < 0.001 ? scColors.color : "var(--text-3)", fontWeight: Math.abs(w - wacc) < 0.001 ? 700 : 400 }}>
                      {fPct(w)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SENS.returns.map((br, ri) => (
                  <tr key={br}>
                    <td style={{ color: Math.abs(br - A.bookReturn) < 0.001 ? scColors.color : "var(--text-2)", fontWeight: Math.abs(br - A.bookReturn) < 0.001 ? 700 : 400 }}>
                      {fPct(br)}
                    </td>
                    {SENS.waccs.map((w, ci) => {
                      const val = SENS.grid[ri][ci]
                      const sel = Math.abs(w - wacc) < 0.001 && Math.abs(br - A.bookReturn) < 0.001
                      const ratio = val / model.currentPrice
                      const cls = ratio >= 1.3 ? "sens-cell-green" : ratio >= 1.0 ? "sens-cell-accent" : ratio >= 0.7 ? "sens-cell-amber" : "sens-cell-red"
                      return (
                        <td key={w} className={`${cls} ${sel ? "sens-cell-selected" : ""}`}
                          style={sel ? { borderColor: scColors.color, color: scColors.color } : {}}>
                          ${val}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="sens-legend">
            {[
              ["var(--green)",  "var(--green-dim)",  `>$${Math.round(model.currentPrice * 1.3)} (>30% upside)`],
              ["var(--accent)", "var(--accent-dim)", `$${Math.round(model.currentPrice)}–$${Math.round(model.currentPrice * 1.3)} (0–30%)`],
              ["var(--amber)",  "var(--amber-dim)",  `$${Math.round(model.currentPrice * 0.7)}–$${Math.round(model.currentPrice)} (−30%–0%)`],
              ["var(--red)",    "var(--red-dim)",    `<$${Math.round(model.currentPrice * 0.7)} (>30% down)`],
            ].map(([col, bg, lbl]) => (
              <div key={lbl} className="sens-legend-item" style={{ color: col }}>
                <span className="sens-legend-swatch" style={{ background: bg, border: `1px solid ${col}66` }} />
                {lbl}
              </div>
            ))}
          </div>

          {/* scenario compare */}
          <div className="section-label" style={{ marginTop: 24 }}>
            All Three Scenarios at {fPct(model.waccDefault)} Discount / {model.horizonDefault} Years
          </div>
          <div className="sc-compare">
            {(["bear", "base", "bull"] as BerkshireScenario[]).map(s => {
              const m2 = runBerkshireDCF(model, s, model.waccDefault, model.horizonDefault)
              const mt = SC_COLORS[s]
              return (
                <div key={s} className="sc-card" style={{ background: mt.dim + "88", border: `1px solid ${mt.color}44` }}>
                  <div className="sc-card-label" style={{ color: mt.color }}>{cap(s)} Case</div>
                  <div className="sc-card-value" style={{ color: mt.color }}>{fUsd2(m2.perShare)}</div>
                  <div className="sc-card-updown" style={{ color: "var(--text-2)" }}>
                    {m2.updown > 0 ? "+" : ""}{f1(m2.updown)}% vs ${model.currentPrice}
                  </div>
                  <div className="sc-card-stat">{model.scenarios[s].label}</div>
                  <div className="sc-card-stat">Blended book CAGR: {fPct(m2.blendedCagr)}</div>
                  <div className="sc-card-stat">Book/sh {model.baseYear + model.horizonDefault}: {fUsd0(m2.bvpsN)}</div>
                  <div className="sc-card-stat">Implied P/B: {m2.impliedPB.toFixed(2)}×</div>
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
              title: "Compounding Thesis",
              color: "var(--accent)",
              rows: [
                ["Base", `${fPct(model.scenarios.base.bookReturn)} on the whole book, cash included — cash spent only at ≥15%, crisis deployment smooths to 15%`],
                ["Bear", `${fPct(model.scenarios.bear.bookReturn)} on operating book (${fUsdB(model.book0 - model.cash0)}); ${fUsdB(model.cash0)} cash never deployed, earns ${fPct(model.cashYield)} after-tax T-bill yield`],
                ["Bull", `${fPct(model.scenarios.bull.bookReturn)} on the whole book — panic deployment well above 15%, toward the 18.7% 1965–2018 record`],
                ["Horizon", `${model.horizonDefault} years of excess return, then value = book (no terminal)`],
                ["Shares", "Held flat — no dividend; buybacks ignored"],
              ],
            },
            {
              title: "Q3 2026 Balance Sheet",
              color: "var(--purple)",
              rows: [
                ["Shareholders' equity", `${fUsdB(model.book0)} (${model.baseDate})`],
                ["Cash & T-bills", `${fUsdB(model.cash0)} insurance & other, net of $20.5B unsettled T-bill purchases ($372.8B gross)`],
                ["Operating book", `${fUsdB(model.book0 - model.cash0)} (book − cash; incl. $335.5B equity portfolio at market)`],
                ["Shares", `1,418,900 A-equivalent = ${f1(model.sharesOutB * 1000)}M B-equivalent`],
                ["Book / B share", fUsd2(model.book0 / model.sharesOutB)],
              ],
            },
            {
              title: "Book Value History (per B share)",
              color: "var(--amber)",
              rows: [
                ["1999 → 2025 (26 yrs)", `$24.55 → $332.35 · ${fPct(historyCagr(model, 1999, 2025))}/yr`],
                ["2015 → 2025 (10 yrs)", `$103.88 → $332.35 · ${fPct(historyCagr(model, 2015, 2025))}/yr`],
                ["2020 → 2025 (5 yrs)",  `$191.28 → $332.35 · ${fPct(historyCagr(model, 2020, 2025))}/yr`],
                ["1965 → 2018", "18.7%/yr (Berkshire's own published record)"],
                ["Source", "Derived BVPS, intrinsicvaluepershare.com; Berkshire stopped reporting BVPS in 2019"],
              ],
            },
            {
              title: "Valuation",
              color: "var(--green)",
              rows: [
                ["Method", "Value = Book₀ + Σ PV[(return on book − r) × opening book] ≡ PV(Book at year N)"],
                ["Default discount rate", fPct(model.waccDefault)],
                ["Terminal", "None — after year N, Berkshire is worth book (P/B = 1)"],
                ["Current price", `$${model.currentPrice}`],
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
        Value/B share = (book today + Σ PV of returns above the hurdle) ÷ B-equivalent shares ·
        Updated {model.lastUpdated}
      </div>
    </div>
  )
}
