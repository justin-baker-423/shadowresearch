"use client"
import { useState, useMemo } from "react"
import type { NetflixModelConfig, Scenario } from "@/lib/netflix-models"
import { runNetflixDCF } from "@/lib/netflix-engine"
import { ExitBridge, ExitPeSlider, ExitReturnGrid, exitKpis, fPrice, fReturn } from "@/components/ExitPeSections"

const SC_COLORS: Record<Scenario, { color: string; dim: string }> = {
  bear: { color: "var(--red)",    dim: "var(--red-dim)"    },
  base: { color: "var(--accent)", dim: "var(--accent-dim)" },
  bull: { color: "var(--green)",  dim: "var(--green-dim)"  },
}

function f1(n: number) { return n.toFixed(1) }
function f2(n: number) { return n.toFixed(2) }
function fPct(n: number) { return f1(n * 100) + "%" }
function fB(n: number) { return "$" + f1(n) + "B" }
function fShare(n: number) { return "$" + Math.round(n) }

export default function NetflixModelShell({
  model,
  priceSource,
}: {
  model: NetflixModelConfig
  priceSource?: string
}) {
  const [sc,    setSc]    = useState<Scenario>("base")
  const [wacc,  setWacc]  = useState(model.waccDefault)
  const [exitPE, setExitPE] = useState(model.exitPE)
  const [tab,   setTab]   = useState<"model" | "content" | "sensitivity" | "assumptions">("model")

  const M    = useMemo(() => runNetflixDCF(model, sc, wacc, exitPE), [model, sc, wacc, exitPE])

  const scColors = SC_COLORS[sc]
  const accent   = model.accentColor ?? "var(--accent)"
  const upCol    = M.updown > 0 ? "var(--green)" : "var(--red)"
  const finalRow = M.rows[9]

  // margin expansion (FY2025A → 2035E)
  const grossExp = finalRow.grossMargin - model.baseGrossMargin
  const ebitExp  = finalRow.ebitMargin  - model.baseEbitMargin

  // capital allocation
  const cumBuyback   = M.rows.reduce((s, r) => s + r.buyback, 0)
  const sharesRetired = (1 - finalRow.shares / model.sharesOut) * 100

  // describes how content spend is driven in a given scenario
  function spendDriver(s: Scenario) {
    const pp = model.scenarios[s].contentSpendGrowthSpread * 100
    return `grows ${pp > 0 ? "+" : ""}${pp.toFixed(0)}pp vs revenue`
  }

  // describes how non-content COGS grows in a given scenario
  function nccDriver(s: Scenario) {
    const a = model.scenarios[s]
    if (a.nonContentCOGSGrowthSpread !== undefined) {
      const pp = a.nonContentCOGSGrowthSpread * 100
      return `rev ${pp > 0 ? "+" : ""}${pp.toFixed(0)}pp`
    }
    return `+${fPct(a.nonContentCOGSGrowth ?? 0)}`
  }

  const kpis = [
    {
      label: "Intrinsic Value / Share",
      value: fShare(M.perShare),
      sub:   `vs $${model.currentPrice} · ${M.updown > 0 ? "+" : ""}${f1(M.updown)}% implied`,
      color: upCol,
    },
    {
      label: "10-yr Implied CAGR",
      value: `${M.impliedCAGR > 0 ? "+" : ""}${f1(M.impliedCAGR * 100)}%`,
      sub:   `from $${model.currentPrice} today`,
      color: upCol,
    },
    {
      label: "2035E Gross Margin",
      value: fPct(finalRow.grossMargin),
      sub:   `+${f1(grossExp * 100)} pts vs ${fPct(model.baseGrossMargin)} FY${model.baseYear}A`,
      color: "var(--green)",
    },
    {
      label: "2035E Operating Margin",
      value: fPct(finalRow.ebitMargin),
      sub:   `+${f1(ebitExp * 100)} pts vs ${fPct(model.baseEbitMargin)} FY${model.baseYear}A`,
      color: scColors.color,
    },
    ...exitKpis(M.exit, M.rows[9].year),
    {
      label: "2035E Revenue",
      value: fB(finalRow.rev),
      sub:   `${f2(finalRow.rev / model.baseRevenue)}× FY${model.baseYear} base`,
      color: "var(--text-1)",
    },
    {
      label: "2035E Shares",
      value: f1(finalRow.shares) + "B",
      sub:   `−${f1((1 - finalRow.shares / model.sharesOut) * 100)}% via buybacks · ${exitPE}× EPS`,
      color: "var(--purple)",
    },
  ]

  return (
    <div>
      {/* header */}
      <div className="model-header">
        <div className="model-header-row">
          <div className="model-ticker-badge" style={{ background: accent }}>
            {model.ticker}
          </div>
          <div className="model-header-label">
            {model.name} · {model.exchange} · DCF Model
          </div>
        </div>
        <div className="model-subline">
          Base year FY{model.baseYear}A · Revenue ${model.baseRevenue}B ·{" "}
          {model.sharesOut}B diluted shares · Net debt ${Math.abs(model.netCash)}B · Price ref ${model.currentPrice}{" "}
          {priceSource && (
            <span style={{ color: priceSource.startsWith("Live") ? "var(--green)" : "var(--text-3)", fontWeight: 500 }}>
              ({priceSource})
            </span>
          )}
        </div>
        <div className="model-subline">
          Content-amortization engine · FY2026 spend ${model.content2026Spend}B (guidance) → amort = spend ÷ {f2(model.contentSpendRatio)} · cash spend {spendDriver(sc)} ·
          non-content COGS {nccDriver(sc)} · opex flat at {fPct(model.marketingPct + model.techDevPct + model.gaPct)} of revenue · {model.cashMonthsTarget}-mo revenue cash floor, excess → buybacks at {exitPE}× EPS · WACC {fPct(wacc)} · Exit P/E {exitPE}×
        </div>
      </div>

      {/* controls */}
      <div className="controls-row">
        <div className="control-group">
          <div className="section-label">Scenario</div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["bear", "base", "bull"] as Scenario[]).map(s => (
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
            style={{ width: 180, accentColor: scColors.color }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-3)", width: 180 }}>
            <span>7%</span><span>14%</span>
          </div>
        </div>

        <ExitPeSlider value={exitPE} onChange={setExitPE} color={scColors.color} />

        <div className="control-group">
          <div className="section-label">View</div>
          <div style={{ display: "flex", gap: 6 }}>
            {(["model", "content", "sensitivity", "assumptions"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)} className={`tab-btn ${tab === t ? "active" : ""}`}>
                {t}
              </button>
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
          {/* margin expansion banner */}
          <div className="bridge-card" style={{ marginBottom: 18 }}>
            <div className="section-label">
              Margin Expansion — Content Amortization Compounds Slower Than Revenue
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 6 }}>
              <MarginStat
                label="Gross margin"
                from={model.baseGrossMargin} to={finalRow.grossMargin}
                color="var(--green)"
              />
              <MarginStat
                label="Operating margin"
                from={model.baseEbitMargin} to={finalRow.ebitMargin}
                color={scColors.color}
              />
              <div>
                <div className="kpi-label">Content amort CAGR</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "var(--purple)" }}>
                  {fPct(Math.pow(finalRow.contentAmort / M.rows[0].contentAmort, 1 / 9) - 1)}
                </div>
                <div className="kpi-sub">vs revenue CAGR {fPct(Math.pow(finalRow.rev / model.baseRevenue, 0.1) - 1)}</div>
              </div>
              <div>
                <div className="kpi-label">Content assets 2035E</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-1)" }}>
                  {fB(finalRow.contentAsset)}
                </div>
                <div className="kpi-sub">from ${model.contentAssetBase}B · spend {spendDriver(sc)}</div>
              </div>
            </div>
          </div>

          {/* capital allocation banner */}
          <div className="bridge-card" style={{ marginBottom: 18 }}>
            <div className="section-label">
              Capital Allocation — {model.cashMonthsTarget}-Month Revenue Cash Floor, Excess Swept to Buybacks
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 6 }}>
              <div>
                <div className="kpi-label">Cash on hand</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-1)" }}>
                  ${model.cashBase}B <span style={{ color: "var(--text-3)" }}>→</span> {fB(finalRow.cashEnd)}
                </div>
                <div className="kpi-sub">held at {model.cashMonthsTarget} mo of revenue (2035E floor {fB(finalRow.cashTarget)})</div>
              </div>
              <div>
                <div className="kpi-label">Cumulative buybacks</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "var(--purple)" }}>
                  {fB(cumBuyback)}
                </div>
                <div className="kpi-sub">2026–2035 · at {exitPE}× EPS</div>
              </div>
              <div>
                <div className="kpi-label">Shares retired</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "var(--purple)" }}>
                  −{f1(sharesRetired)}%
                </div>
                <div className="kpi-sub">{model.sharesOut}B <span style={{ color: "var(--text-3)" }}>→</span> {f2(finalRow.shares)}B shares</div>
              </div>
              <div>
                <div className="kpi-label">Cash build</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-1)" }}>
                  Levered FCF
                </div>
                <div className="kpi-sub">UFCF − after-tax net interest (${model.netInterestBase}B)</div>
              </div>
            </div>
          </div>

          <div className="section-label">
            FY2026–2035 Explicit Forecast — {sc.charAt(0).toUpperCase() + sc.slice(1)} Case
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Revenue</th>
                  <th>Rev Δ</th>
                  <th>Content Amort</th>
                  <th>COGS</th>
                  <th>Gross M%</th>
                  <th>Op M%</th>
                  <th>FCF</th>
                  <th>Buyback</th>
                  <th>Cash EOY</th>
                  <th>Shares</th>
                  <th>Price at {exitPE}× P/E</th>
                </tr>
              </thead>
              <tbody>
                {M.rows.map(r => (
                  <tr key={r.year} style={{ borderBottom: "1px solid rgba(37,43,59,0.88)" }}>
                    <td>{r.year}</td>
                    <td>{fB(r.rev)}</td>
                    <td style={{ color: "var(--text-2)" }}>{fPct(r.revGrowth)}</td>
                    <td style={{ color: "var(--purple)" }}>{fB(r.contentAmort)}</td>
                    <td style={{ color: "var(--text-2)" }}>{fB(r.cogs)}</td>
                    <td style={{ color: "var(--green)" }}>{fPct(r.grossMargin)}</td>
                    <td style={{ color: scColors.color }}>{fPct(r.ebitMargin)}</td>
                    <td>{fB(r.fcf)}</td>
                    <td style={{ color: "var(--purple)" }}>{fB(r.buyback)}</td>
                    <td style={{ color: "var(--text-2)" }} title={`2-mo revenue floor = ${fB(r.cashTarget)}`}>{fB(r.cashEnd)}</td>
                    <td style={{ color: "var(--text-2)" }}>{f2(r.shares)}B</td>
                    <td style={{ color: "var(--accent)" }}>{fPrice(r.priceAtPE)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* bridge */}
          <ExitBridge exit={M.exit} year={M.rows[9].year} wacc={wacc} currentPrice={model.currentPrice} color={scColors.color}
            note="Earnings are after interest, so debt is not subtracted again. Cash above the floor buys back stock at the exit P/E, and you are paid through a bigger slice of the company." />
        </div>
      )}

      {/* ── CONTENT TAB ── */}
      {tab === "content" && (
        <div>
          {/* how the model drives content spend & amortization */}
          <div className="bridge-card" style={{ marginBottom: 18 }}>
            <div className="section-label">Content Spend → Amortization — How This Model Works</div>
            <div style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.65, marginTop: 6 }}>
              Cash content spend is the driver. <strong style={{ color: "var(--text-1)" }}>FY2026 is anchored to
              management&apos;s ${model.content2026Spend}B guidance</strong>, then {spendDriver(sc)} off that base.
              Amortization tracks Netflix&apos;s guided steady-state ratio —{" "}
              <strong style={{ color: "var(--text-1)" }}>amortization = spend ÷ {f2(model.contentSpendRatio)}</strong> —
              so FY2026 content amort = ${model.content2026Spend}B ÷ {f2(model.contentSpendRatio)} ={" "}
              <strong style={{ color: "var(--purple)" }}>{fB(M.rows[0].contentAmort)}</strong> (up from ${model.contentAmortBase}B
              in FY2025; content amortization has never declined in Netflix&apos;s history). Because content spend grows{" "}
              <em>below</em> revenue, amortization compounds slower than revenue — which is exactly what drives the
              gross-margin expansion.
            </div>
          </div>

          {/* 10-K reference: accelerated curve + FY2025 balance composition */}
          <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.4 }}>
            10-K reference — how Netflix actually accounts for content (context, not model inputs)
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
            <div className="bridge-card">
              <div className="section-label">Accelerated Amortization Curve (FY2025 10-K)</div>
              <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 10 }}>
                Disclosed run-off of a title from first availability — accelerated, &gt;90% within 4 years, film faster than series
              </div>
              {model.amortSchedule.map((w, k) => (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 7 }}>
                  <span style={{ width: 52, fontSize: 11, color: "var(--text-3)" }}>Year {k + 1}</span>
                  <div style={{ flex: 1, background: "var(--bg-2, rgba(255,255,255,0.04))", borderRadius: 4, height: 18, overflow: "hidden" }}>
                    <div style={{ width: `${w * 100 / model.amortSchedule[0] * 0.95}%`, height: "100%", background: "var(--purple)", borderRadius: 4 }} />
                  </div>
                  <span style={{ width: 42, textAlign: "right", fontSize: 12, fontWeight: 600, color: "var(--purple)" }}>{fPct(w)}</span>
                </div>
              ))}
              <div className="kpi-sub" style={{ marginTop: 8 }}>
                {fPct(model.amortSchedule.slice(0, 4).reduce((s, w) => s + w, 0))} within 4 years · context for the spend ÷ {f2(model.contentSpendRatio)} ratio
              </div>
            </div>

            <div className="bridge-card">
              <div className="section-label">FY2025 Content Library — $32.8B Net (10-K Note 5)</div>
              <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 10 }}>
                Only released content amortizes; the pipeline is capitalized but not yet expensing
              </div>
              {([
                ["Licensed content, net",        12.139, "var(--green)",  "amortizing"],
                ["Produced — released",          10.687, "var(--green)",  "amortizing"],
                ["Produced — in production",      9.211, "var(--amber)",  "not yet"],
                ["Produced — in development",     0.742, "var(--amber)",  "not yet"],
              ] as [string, number, string, string][]).map(([lbl, v, col, tag]) => (
                <div key={lbl} className="bridge-row">
                  <span className="bridge-label">{lbl} <span style={{ color: "var(--text-3)", fontSize: 10 }}>· {tag}</span></span>
                  <span className="bridge-value" style={{ color: col }}>{fB(v)}</span>
                </div>
              ))}
              <div className="bridge-row" style={{ borderTop: "1px solid rgba(255,255,255,0.08)", marginTop: 4, paddingTop: 6 }}>
                <span className="bridge-label" style={{ fontWeight: 600 }}>Amortizing pool / annual amort</span>
                <span className="bridge-value" style={{ color: "var(--text-1)" }}>$22.8B ÷ $16.4B ≈ 1.4×</span>
              </div>
            </div>
          </div>

          {/* per-year content spend & amortization */}
          <div className="section-label">
            Content Spend &amp; Amortization — {sc.charAt(0).toUpperCase() + sc.slice(1)} Case
          </div>
          <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 8 }}>
            FY2026 spend anchored to ${model.content2026Spend}B guidance; amortization = spend ÷ {f2(model.contentSpendRatio)}
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Cash Spend</th>
                  <th>Spend Δ</th>
                  <th>Content Amort</th>
                  <th>Amort Δ</th>
                  <th>Spend / Amort</th>
                  <th>Library Balance</th>
                  <th>Amort % of Rev</th>
                </tr>
              </thead>
              <tbody>
                {M.rows.map((r, idx) => (
                  <tr key={r.year} style={{ borderBottom: "1px solid rgba(37,43,59,0.88)" }}>
                    <td>{r.year}</td>
                    <td style={{ color: "var(--text-1)" }}>{fB(r.contentSpend)}</td>
                    <td style={{ color: "var(--text-2)" }}>{fPct(r.contentSpend / (idx === 0 ? model.contentSpendBase : M.rows[idx - 1].contentSpend) - 1)}</td>
                    <td style={{ color: "var(--purple)" }}>{fB(r.contentAmort)}</td>
                    <td style={{ color: "var(--green)" }}>+{fPct(r.amortYoY)}</td>
                    <td style={{ color: scColors.color }}>{f2(r.spendToAmort)}×</td>
                    <td style={{ color: "var(--text-2)" }}>{fB(r.contentAsset)}</td>
                    <td style={{ color: "var(--green)" }}>{fPct(r.contentAmort / r.rev)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={8} style={{ color: "var(--text-3)", fontSize: 11, textAlign: "left" }}>
                    Content amort CAGR {fPct(Math.pow(finalRow.contentAmort / M.rows[0].contentAmort, 1 / 9) - 1)} vs revenue CAGR {fPct(Math.pow(finalRow.rev / model.baseRevenue, 0.1) - 1)} ·
                    amort eases from {fPct(M.rows[0].contentAmort / M.rows[0].rev)} to {fPct(finalRow.contentAmort / finalRow.rev)} of revenue — the engine of margin expansion
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* ── SENSITIVITY TAB ── */}
      {tab === "sensitivity" && (
        <div>
          <ExitReturnGrid exitPE={exitPE} defaultPE={model.exitPE} scenario={sc}
            run={(s, pe) => runNetflixDCF(model, s, wacc, pe).exit} />

          <div className="section-label" style={{ marginTop: 24 }}>
            All Three Scenarios at {fPct(model.waccDefault)} WACC / {model.exitPE}× Exit P/E
          </div>
          <div className="sc-compare">
            {(["bear", "base", "bull"] as Scenario[]).map(s => {
              const m2 = runNetflixDCF(model, s, model.waccDefault, model.exitPE)
              const mt = SC_COLORS[s]
              return (
                <div key={s} className="sc-card" style={{ background: mt.dim + "88", border: `1px solid ${mt.color}44` }}>
                  <div className="sc-card-label" style={{ color: mt.color }}>{s.charAt(0).toUpperCase() + s.slice(1)} Case</div>
                  <div className="sc-card-value" style={{ color: mt.color }}>{fShare(m2.perShare)}</div>
                  <div className="sc-card-updown" style={{ color: "var(--text-2)" }}>
                    {m2.updown > 0 ? "+" : ""}{f1(m2.updown)}% vs ${model.currentPrice}
                  </div>
                  <div className="sc-card-stat">2035E Rev: {fB(m2.rows[9].rev)}</div>
                  <div className="sc-card-stat">2035E Gross M: {fPct(m2.rows[9].grossMargin)}</div>
                  <div className="sc-card-stat">2035E Op M: {fPct(m2.rows[9].ebitMargin)}</div>
                  <div className="sc-card-stat">2035E FCF: {fB(m2.rows[9].fcf)}</div>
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
              title: "Content Spend & Amortization",
              color: "var(--purple)",
              rows: [
                ["FY2026 spend anchor",     `$${model.content2026Spend}B (management guidance)`],
                ["Spend growth",            `bear ${spendDriver("bear")} · base ${spendDriver("base")} · bull ${spendDriver("bull")}`],
                ["Amortization",            `spend ÷ ${f2(model.contentSpendRatio)} (guided steady-state ratio)`],
                ["FY2026 amort",            `$${model.content2026Spend}B ÷ ${f2(model.contentSpendRatio)} = ${fB(model.content2026Spend / model.contentSpendRatio)} (+${fPct(model.content2026Spend / model.contentSpendRatio / model.contentAmortBase - 1)} YoY)`],
                ["Library balance",         "ContentAsset(t) = ContentAsset(t−1) + spend − amort"],
                ["10-K reference",          `accelerated curve ${model.amortSchedule.map(w => Math.round(w * 100)).join("/")}% — context, not a model input`],
                ["FY2025A reference",       `amort $${model.contentAmortBase}B · spend $${model.contentSpendBase}B (1.04×)`],
              ],
            },
            {
              title: "Cost & Margin Structure",
              color: "var(--green)",
              rows: [
                ["COGS",                    "content amortization + non-content COGS"],
                ["Non-content COGS base",   `$${model.nonContentCOGSBase}B (FY${model.baseYear})`],
                ["Non-content COGS growth", `bear ${nccDriver("bear")} · base ${nccDriver("base")} · bull ${nccDriver("bull")}`],
                ["Marketing",               `${fPct(model.marketingPct)} of revenue (flat at FY${model.baseYear})`],
                ["Technology & development", `${fPct(model.techDevPct)} of revenue (flat)`],
                ["General & administrative", `${fPct(model.gaPct)} of revenue (flat)`],
                [`FY${model.baseYear}A gross margin`, fPct(model.baseGrossMargin)],
                [`FY${model.baseYear}A operating margin`, fPct(model.baseEbitMargin)],
              ],
            },
            {
              title: "Revenue Growth",
              color: "var(--accent)",
              rows: [
                ["Bear (2026→2035)", model.scenarios.bear.revGrowth.map(g => fPct(g)).join(" → ")],
                ["Base (2026→2035)", model.scenarios.base.revGrowth.map(g => fPct(g)).join(" → ")],
                ["Bull (2026→2035)", model.scenarios.bull.revGrowth.map(g => fPct(g)).join(" → ")],
              ],
            },
            {
              title: "Free Cash Flow & Capital Allocation",
              color: "var(--amber)",
              rows: [
                ["FCF formula",         "NOPAT + other D&A − (content spend − amort) − capex"],
                ["NOPAT",               `EBIT × (1 − ${fPct(model.taxRate)} tax)`],
                ["Capex",               `$${model.capexBase}B base · grows with revenue`],
                ["Other D&A",           `$${model.otherDABase}B base · grows with revenue`],
                ["Working capital",     "assumed neutral (deferred revenue ≈ offsets)"],
                ["SBC",                 "treated as cash cost (inside EBIT, not added back)"],
                ["Cash floor",          `hold ${model.cashMonthsTarget} months of revenue (rev ÷ ${12 / model.cashMonthsTarget}) as cash on hand`],
                ["Opening cash",        `$${model.cashBase}B (FY${model.baseYear}A cash & equivalents)`],
                ["Buybacks",            `all cash above the floor → repurchases at the exit P/E × current-year EPS`],
                ["Cash build",          "levered FCF = UFCF − after-tax net interest"],
                ["Net interest",        `$${model.netInterestBase}B (bridges EBIT→net income & UFCF→levered FCF)`],
              ],
            },
            {
              title: "Valuation",
              color: "var(--text-1)",
              rows: [
                ["Default WACC",           fPct(model.waccDefault)],
                ["Exit P/E", `${model.exitPE}× year-10 earnings`],
                ["Net debt (FY2025A)",     `$${Math.abs(model.netCash)}B — not subtracted, because net income is already after interest`],
                ["Shares outstanding",     `${model.sharesOut}B diluted (post 10-for-1 split)`],
                ["WBD acquisition",        "excluded — standalone Netflix"],
                ["Current price reference", `$${model.currentPrice}/share`],
                ["Model last updated",     model.lastUpdated],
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
        Content-Amortization Engine · FY2026 spend ${model.content2026Spend}B → amort ÷ {f2(model.contentSpendRatio)} · FCF = NOPAT + D&amp;A − (content spend − amort) − capex ·
        accelerated cohort curve calibrated to the FY2025 10-K · {model.cashMonthsTarget}-mo revenue cash floor, excess → buybacks at {exitPE}× EPS ·
        WBD acquisition excluded · Updated {model.lastUpdated}
      </div>
    </div>
  )
}

function MarginStat({ label, from, to, color }: { label: string; from: number; to: number; color: string }) {
  return (
    <div>
      <div className="kpi-label">{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color }}>
        {fPct(from)} <span style={{ color: "var(--text-3)" }}>→</span> {fPct(to)}
      </div>
      <div className="kpi-sub" style={{ color }}>+{f1((to - from) * 100)} pts</div>
    </div>
  )
}
