"use client"
import { useState, useMemo } from "react"
import type { LvmhModelConfig, LvmhScenario } from "@/lib/lvmh-models"
import { runLvmhDCF } from "@/lib/lvmh-engine"
import { ExitBridge, ExitPeSlider, ExitReturnGrid, exitKpis, fPrice, fReturn } from "@/components/ExitPeSections"

const SC_COLORS: Record<LvmhScenario, { color: string; dim: string }> = {
  bear: { color: "var(--red)",    dim: "var(--red-dim)"    },
  base: { color: "var(--accent)", dim: "var(--accent-dim)" },
  bull: { color: "var(--green)",  dim: "var(--green-dim)"  },
}

function f1(n: number) { return n.toFixed(1) }
function fPct(n: number) { return f1(n * 100) + "%" }
function fEur(n: number) { return "€" + f1(n) + "B" }
function fUsd2(n: number) { return "$" + n.toFixed(2) }

export default function LvmhModelShell({ model, priceSource, fx }: {
  model: LvmhModelConfig; priceSource?: string; fx: number
}) {
  const [sc,    setSc]    = useState<LvmhScenario>("base")
  const [wacc,  setWacc]  = useState(model.waccDefault)
  const [exitPE, setExitPE] = useState(model.exitPE)
  const [tab,   setTab]   = useState<"model" | "sensitivity" | "assumptions">("model")

  const M    = useMemo(() => runLvmhDCF(model, sc, wacc, exitPE, fx), [model, sc, wacc, exitPE, fx])

  const scColors = SC_COLORS[sc]
  const accent   = model.accentColor ?? "var(--accent)"
  const upCol    = M.updown > 0 ? "var(--green)" : "var(--red)"

  const kpis = [
    {
      label: "Intrinsic Value / ADR",
      value: fUsd2(M.perShare),
      sub:   `vs $${model.currentPrice} · ${M.updown > 0 ? "+" : ""}${f1(M.updown)}% implied`,
      color: upCol,
    },
    {
      label: "10-yr Implied CAGR",
      value: `${M.impliedCAGR > 0 ? "+" : ""}${f1(M.impliedCAGR * 100)}%`,
      sub:   `from $${model.currentPrice} today`,
      color: upCol,
    },
    ...exitKpis(M.exit, M.rows[9].year),
    {
      label: "ADR Dividend Yield",
      value: fPct(M.rows[0].dpsAdr / model.currentPrice),
      sub:   `${fPrice(M.rows[0].dpsAdr)} ${M.rows[0].year}E · already in the CAGR`,
      color: "var(--purple)",
    },
    {
      label: `${model.baseYear + 10}E Revenue`,
      value: fEur(M.rows[9].rev),
      sub:   `${f1(M.rows[9].rev / model.baseRevenue)}× ${model.baseYear} base`,
      color: "var(--text-1)",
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
          <div className="model-header-label">{model.name} · {model.exchange} · Exit P/E Model (ADR)</div>
        </div>
        <div className="model-subline">
          Base year FY{model.baseYear}A · Revenue {fEur(model.baseRevenue)} · Net income {fEur(model.baseEarnings)} ·{" "}
          {f1(model.sharesOut * 1000)}M ordinary shares ·{" "}
          Price ref ${model.currentPrice}{" "}
          {priceSource && (
            <span style={{ color: priceSource.startsWith("Live") ? "var(--green)" : "var(--text-3)", fontWeight: 500 }}>
              ({priceSource})
            </span>
          )}
        </div>
        <div className="model-subline">
          ADR bridge: € per ordinary share × EUR/USD {fx.toFixed(4)} ÷ {model.adrPerShare} ADRs/share ·{" "}
          Earnings = revenue × net margin (accretive price → net margin expands {fPct(M.rows[0].niM)}→{fPct(M.rows[9].niM)}) ·{" "}
          WACC {fPct(wacc)} · Exit P/E {exitPE}×
        </div>
      </div>

      {/* controls */}
      <div className="controls-row">
        <div className="control-group">
          <div className="section-label">Scenario</div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["bear", "base", "bull"] as LvmhScenario[]).map(s => (
              <button key={s} onClick={() => setSc(s)} className={`sc-btn ${sc === s ? `active-${s}` : ""}`}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <div className="section-label">WACC: {fPct(wacc)}</div>
          <input
            type="range" min={7} max={14} step={0.5} value={wacc * 100}
            onChange={e => setWacc(Number(e.target.value) / 100)}
            style={{ width: 160, accentColor: scColors.color }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-3)", width: 160 }}>
            <span>7%</span><span>14%</span>
          </div>
        </div>

        <ExitPeSlider value={exitPE} onChange={setExitPE} color={scColors.color} />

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
          <div className="section-label">{model.baseYear + 1}–{model.baseYear + 10} Explicit Forecast — {sc.charAt(0).toUpperCase() + sc.slice(1)} Case (€)</div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Revenue</th>
                  <th>Rev Δ</th>
                  <th>Net Margin</th>
                  <th>Net Income</th>
                  <th>Price at {exitPE}× P/E</th>
                </tr>
              </thead>
              <tbody>
                {M.rows.map(r => {
                  const star = r.year === model.baseYear + 5
                  const p2   = r.year > model.baseYear + 5
                  return (
                    <tr key={r.year} style={{ borderBottom: `1px solid ${star ? scColors.color + "55" : "rgba(37,43,59,0.88)"}` }}>
                      <td style={{ color: star ? scColors.color : p2 ? "var(--purple)" : "var(--text-1)", fontWeight: star ? 700 : 400 }}>
                        {r.year}{star ? " ★" : ""}
                      </td>
                      <td>{fEur(r.rev)}</td>
                      <td style={{ color: "var(--text-2)" }}>{fPct(r.revGrowth)}</td>
                      <td style={{ color: scColors.color }}>{fPct(r.niM)}</td>
                      <td>{fEur(r.earnings)}</td>
                      <td style={{ color: "var(--accent)" }}>{fPrice(r.priceAtPE)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* bridge */}
          <ExitBridge exit={M.exit} year={M.rows[9].year} wacc={wacc} currentPrice={model.currentPrice} color={scColors.color} unit="ADR"
            note="Dividends grow with earnings. Earnings not paid out stay in cash and are added in year 10." />

          {/* legend */}
          <div className="phase-legend">
            <div className="phase-item">
              <span className="phase-dot" style={{ background: scColors.color + "33", border: `1px solid ${scColors.color}66` }} />
              {model.baseYear + 1}–{model.baseYear + 5}: Phase 1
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
            run={(s, pe) => runLvmhDCF(model, s, wacc, pe, fx).exit} />

          {/* scenario compare */}
          <div className="section-label" style={{ marginTop: 24 }}>
            All Three Scenarios at {fPct(model.waccDefault)} WACC / {model.exitPE}× Exit P/E
          </div>
          <div className="sc-compare">
            {(["bear", "base", "bull"] as LvmhScenario[]).map(s => {
              const m2 = runLvmhDCF(model, s, model.waccDefault, model.exitPE, fx)
              const mt = SC_COLORS[s]
              return (
                <div key={s} className="sc-card" style={{ background: mt.dim + "88", border: `1px solid ${mt.color}44` }}>
                  <div className="sc-card-label" style={{ color: mt.color }}>{s.charAt(0).toUpperCase() + s.slice(1)} Case</div>
                  <div className="sc-card-value" style={{ color: mt.color }}>{fUsd2(m2.perShare)}</div>
                  <div className="sc-card-updown" style={{ color: "var(--text-2)" }}>
                    {m2.updown > 0 ? "+" : ""}{f1(m2.updown)}% vs ${model.currentPrice}
                  </div>
                  <div className="sc-card-stat">2035E Rev: {fEur(m2.rows[9].rev)}</div>
                  <div className="sc-card-stat">2035E Net Margin: {fPct(m2.rows[9].niM)}</div>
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
              title: "Earnings Engine",
              color: "var(--accent)",
              rows: [
                ["Base year", `${model.baseYear}A · ${fEur(model.baseRevenue)} revenue · ${fEur(model.baseEarnings)} net income`],
                ["Organic growth thesis", "8% = 1% volume (corporate margin) + 7% price"],
                ["Price treatment", `Accretive — beats cost inflation → net margin expands ${fPct(M.rows[0].niM)} → ${fPct(M.rows[9].niM)} over the period`],
                ["Bear growth", model.scenarios.bear.revGrowth.slice(0, 5).map(g => fPct(g)).join(" → ") + " …"],
                ["Base growth", model.scenarios.base.revGrowth.slice(0, 5).map(g => fPct(g)).join(" → ") + " …"],
                ["Bull growth", model.scenarios.bull.revGrowth.slice(0, 5).map(g => fPct(g)).join(" → ") + " …"],
              ],
            },
            {
              title: "ADR Conversion",
              color: "var(--purple)",
              rows: [
                ["ADR", `${model.ticker} · 1 ADR = 1/${model.adrPerShare} ordinary MC.PA share`],
                ["EUR/USD", fx.toFixed(4) + " (live)"],
                ["Bridge", `€/ordinary × ${fx.toFixed(4)} ÷ ${model.adrPerShare} = $/ADR`],
                ["Ordinary shares", f1(model.sharesOut * 1000) + "M"],
                ["Trailing DPS", `€${f1(model.dps)}/ordinary → $${(model.dps * fx / model.adrPerShare).toFixed(2)}/ADR`],
              ],
            },
            {
              title: "Valuation",
              color: "var(--amber)",
              rows: [
                ["Default WACC", fPct(model.waccDefault)],
                ["Exit P/E", `${model.exitPE}× year-10 earnings`],
                ["Net cash / (debt)", `${fEur(model.netCash)} — not subtracted, because net income is already after interest`],
                ["Current ADR price", `$${model.currentPrice}`],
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
        For informational and educational purposes only · Not investment advice · Earnings in EUR, value per ADR in USD ·
        Value/ADR = dividends + year-10 earnings × exit P/E + retained cash, discounted at WACC ·
        Updated {model.lastUpdated}
      </div>
    </div>
  )
}
