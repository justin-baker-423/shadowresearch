"use client"
import { useState, useMemo } from "react"
import type { ModelConfig, Scenario } from "@/lib/models"
import { runDCF } from "@/lib/dcf-engine"
import { ExitBridge, ExitPeSlider, ExitReturnGrid, exitKpis, fPrice, fReturn } from "@/components/ExitPeSections"

const SC_COLORS: Record<Scenario, { color: string; dim: string }> = {
  bear: { color: "var(--red)",    dim: "var(--red-dim)"    },
  base: { color: "var(--accent)", dim: "var(--accent-dim)" },
  bull: { color: "var(--green)",  dim: "var(--green-dim)"  },
}

function f1(n: number) { return n.toFixed(1) }
function fPct(n: number) { return f1(n * 100) + "%" }
function fB(n: number, curr: string) { return curr + f1(n) + "B" }
function fShare(n: number, curr: string) { return curr + Math.round(n) }

export default function ModelShell({ model, priceSource }: { model: ModelConfig; priceSource?: string }) {
  const curr = model.currency === "EUR" ? "€" : model.currency === "GBP" ? "£" : "$"

  const [sc,    setSc]    = useState<Scenario>("base")
  const [wacc,  setWacc]  = useState(model.waccDefault)
  const [exitPE, setExitPE] = useState(model.exitPE)
  const [tab,   setTab]   = useState<"model" | "sensitivity" | "assumptions">("model")

  const M    = useMemo(() => runDCF(model, sc, wacc, exitPE), [model, sc, wacc, exitPE])

  const scColors = SC_COLORS[sc]
  const accent   = model.accentColor ?? "var(--accent)"
  const upCol    = M.updown > 0 ? "var(--green)" : "var(--red)"

  // ── KPI data ──────────────────────────────────────────────────
  const kpis = [
    {
      label: "Intrinsic Value / Share",
      value: fShare(M.perShare, curr),
      sub:   `vs ${curr}${model.currentPrice} · ${M.updown > 0 ? "+" : ""}${f1(M.updown)}% implied`,
      color: upCol,
    },
    {
      label: "10-yr Implied CAGR",
      value: `${M.impliedCAGR > 0 ? "+" : ""}${f1(M.impliedCAGR * 100)}%`,
      sub:   `from ${curr}${model.currentPrice} today`,
      color: upCol,
    },
    ...exitKpis(M.exit, M.rows[9].year, curr),
    {
      label: `${model.baseYear + 10}E Revenue`,
      value: fB(M.rows[9].rev, curr),
      sub:   `${f1(M.rows[9].rev / model.baseRevenue)}× ${model.baseYear} base`,
      color: "var(--text-1)",
    },
    {
      label: `${model.baseYear + 10}E FCF Margin`,
      value: fPct(M.rows[9].fcfM),
      sub:   "Post-tax owner earnings",
      color: scColors.color,
    },
    {
      label: `${model.baseYear + 10}E Shares`,
      value: f1(M.rows[9].shares) + "B",
      sub:   `−${f1((1 - M.rows[9].shares / model.sharesOut) * 100)}% vs today`,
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
          <div className="model-header-label">{model.name} · {model.exchange} · DCF Model</div>
        </div>
        <div className="model-subline">
          Base year FY{model.baseYear}A · Revenue {fB(model.baseRevenue, curr)} ·{" "}
          {model.sharesOut}B diluted shares · Net cash {curr}{model.netCash}B · Price ref {curr}{model.currentPrice}{" "}
          {priceSource && (
            <span style={{ color: priceSource.startsWith("Live") ? "var(--green)" : "var(--text-3)", fontWeight: 500 }}>
              ({priceSource})
            </span>
          )}
        </div>
        <div className="model-subline">
          Owner earnings = (Non-IFRS margin − {fPct(model.sbcHaircut)} SBC) × (1 − {fPct(model.taxRate)} tax) ·{" "}
          {model.buybackAllFcf ? "100% FCF buybacks at the exit P/E" : `${fPct(model.buybackRate)}/yr share reduction`} · WACC {fPct(wacc)} · Exit P/E {exitPE}×
        </div>
      </div>

      {/* controls */}
      <div className="controls-row">
        {/* scenario */}
        <div className="control-group">
          <div className="section-label">Scenario</div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["bear", "base", "bull"] as Scenario[]).map(s => (
              <button
                key={s}
                onClick={() => setSc(s)}
                className={`sc-btn ${sc === s ? `active-${s}` : ""}`}
              >
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* wacc */}
        <div className="control-group">
          <div className="section-label">WACC: {fPct(wacc)}</div>
          <input
            type="range" min={7} max={14} step={0.5} value={wacc * 100}
            onChange={e => setWacc(Number(e.target.value) / 100)}
            style={{ width: 180, accentColor: scColors.color }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-3)", width: 180 }}>
            <span>7%</span><span>14%</span>
          </div>
        </div>

        <ExitPeSlider value={exitPE} onChange={setExitPE} color={scColors.color} />

        {/* tabs */}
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
          <div className="section-label">{model.baseYear + 1}–{model.baseYear + 10} Explicit Forecast — {sc.charAt(0).toUpperCase() + sc.slice(1)} Case</div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Revenue</th>
                  <th>Rev Δ</th>
                  <th>Non-IFRS Margin</th>
                  <th>Owner-Earnings Margin</th>
                  <th>FCF Margin</th>
                  <th>FCF</th>
                  {model.buybackAllFcf && <th style={{ color: "var(--purple)" }}>Shares Bought</th>}
                  <th>Shares Out</th>
                  <th>Price at {exitPE}× P/E</th>
                </tr>
              </thead>
              <tbody>
                {M.rows.map((r, i) => {
                  const star = r.year === model.baseYear + 5
                  const p2   = r.year > model.baseYear + 5
                  return (
                    <tr key={r.year} style={{ borderBottom: `1px solid ${star ? scColors.color + "55" : "rgba(37,43,59,0.88)"}` }}>
                      <td style={{ color: star ? scColors.color : p2 ? "var(--purple)" : "var(--text-1)", fontWeight: star ? 700 : 400 }}>
                        {r.year}{star ? " ★" : ""}
                      </td>
                      <td>{fB(r.rev, curr)}</td>
                      <td style={{ color: "var(--text-2)" }}>{fPct(r.revGrowth)}</td>
                      <td style={{ color: scColors.color }}>{fPct(r.niM)}</td>
                      <td style={{ color: "var(--text-2)" }}>{fPct(r.oeM)}</td>
                      <td style={{ color: "var(--text-2)" }}>{fPct(r.fcfM)}</td>
                      <td>{fB(r.fcf, curr)}</td>
                      {model.buybackAllFcf && (
                        <td style={{ color: "var(--purple)" }}>
                          {r.sharesBought !== undefined ? f1(r.sharesBought * 1000) + "M" : "—"}
                        </td>
                      )}
                      <td style={{ color: "var(--text-2)" }}>{f1(r.shares * 1000)}M</td>
                      <td style={{ color: "var(--accent)" }}>{fPrice(r.priceAtPE, curr)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* bridge */}
          <ExitBridge exit={M.exit} year={M.rows[9].year} wacc={wacc} currentPrice={model.currentPrice} color={scColors.color} curr={curr}
            note={model.buybackAllFcf
              ? "All FCF buys back stock at the exit P/E, so you are paid through a bigger slice of the company. Net cash or debt today is carried to year 10 and counted there once."
              : "Buybacks are priced at the exit P/E. Cash left after them stays in net cash and is added in year 10, with no interest earned on it."} />

          {/* legend */}
          <div className="phase-legend">
            <div className="phase-item">
              <span className="phase-dot" style={{ background: scColors.color + "33", border: `1px solid ${scColors.color}66` }} />
              {model.baseYear + 1}–{model.baseYear + 5}: Phase 1 growth
            </div>
            <div className="phase-item">
              <span className="phase-dot" style={{ background: "var(--purple-dim)", border: "1px solid rgba(167,139,250,.4)" }} />
              {model.baseYear + 6}–{model.baseYear + 10}: Phase 2
            </div>
            <span style={{ fontSize: 11, color: scColors.color }}>★ = mid-period milestone year</span>
          </div>
        </div>
      )}

      {/* ── SENSITIVITY TAB ── */}
      {tab === "sensitivity" && (
        <div>
          <ExitReturnGrid exitPE={exitPE} defaultPE={model.exitPE} scenario={sc}
            run={(s, pe) => runDCF(model, s, wacc, pe).exit} />

          {/* scenario compare */}
          <div className="section-label" style={{ marginTop: 24 }}>
            All Three Scenarios at {fPct(model.waccDefault)} WACC / {model.exitPE}× Exit P/E
          </div>
          <div className="sc-compare">
            {(["bear", "base", "bull"] as Scenario[]).map(s => {
              const m2  = runDCF(model, s, model.waccDefault, model.exitPE)
              const mt  = SC_COLORS[s]
              return (
                <div key={s} className="sc-card" style={{ background: mt.dim + "88", border: `1px solid ${mt.color}44` }}>
                  <div className="sc-card-label" style={{ color: mt.color }}>{s.charAt(0).toUpperCase() + s.slice(1)} Case</div>
                  <div className="sc-card-value" style={{ color: mt.color }}>{fShare(m2.perShare, curr)}</div>
                  <div className="sc-card-updown" style={{ color: "var(--text-2)" }}>
                    {m2.updown > 0 ? "+" : ""}{f1(m2.updown)}% vs {curr}{model.currentPrice}
                  </div>
                  <div className="sc-card-stat">2035E Rev: {fB(m2.rows[9].rev, curr)}</div>
                  <div className="sc-card-stat">2035E FCF Margin: {fPct(m2.rows[9].fcfM)}</div>
                  <div className="sc-card-stat">10-yr CAGR: {fReturn(m2.impliedCAGR)}</div>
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
              title: "Revenue Model",
              color: "var(--accent)",
              rows: [
                ["Base year", `${model.baseYear}A · ${fB(model.baseRevenue, curr)} total revenue`],
                ["Bear growth (Phase 1)", model.scenarios.bear.revGrowth.slice(0, 5).map(g => fPct(g)).join(" → ")],
                ["Base growth (Phase 1)", model.scenarios.base.revGrowth.slice(0, 5).map(g => fPct(g)).join(" → ")],
                ["Bull growth (Phase 1)", model.scenarios.bull.revGrowth.slice(0, 5).map(g => fPct(g)).join(" → ")],
                ["Phase 2 (2031–2035)", model.scenarios.base.revGrowth.slice(5).map(g => fPct(g)).join(" → ") + " — post-conversion, pricing-led"],
              ],
            },
            {
              title: "Margin Path",
              color: "var(--green)",
              rows: [
                ["Bear margin path (2026→2030)", model.scenarios.bear.niMargin.slice(0, 5).map(m => fPct(m)).join(" → ")],
                ["Base margin path (2026→2030)", model.scenarios.base.niMargin.slice(0, 5).map(m => fPct(m)).join(" → ")],
                ["Bull margin path (2026→2030)", model.scenarios.bull.niMargin.slice(0, 5).map(m => fPct(m)).join(" → ")],
                ["SBC haircut", fPct(model.sbcHaircut) + " deducted from non-IFRS margin to arrive at owner-earnings margin"],
                ["Tax rate", fPct(model.taxRate) + " effective (non-IFRS basis, held constant)"],
                ["FCF approach", "Direct: FCF margin = (Non-IFRS − SBC) × (1 − tax)"],
              ],
            },
            {
              title: "Capital Allocation",
              color: "var(--purple)",
              rows: [
                ["Shares outstanding", model.sharesOut + "B diluted"],
                ...(model.buybackAllFcf
                  ? [
                      ["Buyback method", "100% of annual FCF returned as share repurchases"],
                      ["Repurchase price", "Exit P/E × that year's owner earnings, plus net cash, per share"],
                    ]
                  : [
                      ["Annual buyback rate", fPct(model.buybackRate) + "/yr share count reduction"],
                      ["Repurchase price", "Exit P/E × that year's owner earnings, plus net cash, per share"],
                      ["Cash left over", "Stays in net cash and is added at year 10, with no interest earned on it"],
                    ]
                ),
                [`${model.baseYear + 10}E shares`, f1(runDCF(model, "base", model.waccDefault, model.exitPE).rows[9].shares) + "B"],
                ["Net cash / (debt)", `${curr}${f1(model.netCash)}B today — carried to year 10 and added there`],
              ],
            },
            {
              title: "Valuation",
              color: "var(--amber)",
              rows: [
                ["Default WACC", fPct(model.waccDefault)],
                ["Exit P/E", `${model.exitPE}× year-10 earnings`],
                ["Current price reference", `${curr}${model.currentPrice}/share`],
                ["Currency", model.currency],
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
        For informational and educational purposes only · Not investment advice · All figures in {model.currency} ·
        Owner earnings = (Non-IFRS op. margin − {fPct(model.sbcHaircut)} SBC) × (1 − {fPct(model.taxRate)} tax) ·
        {model.buybackAllFcf ? "100% FCF buybacks at the exit P/E" : `${model.buybackRate * 100}%/yr share reduction`} · Updated {model.lastUpdated}
      </div>
    </div>
  )
}
