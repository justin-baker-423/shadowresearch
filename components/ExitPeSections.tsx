"use client"
// Shared pieces for every model valued on a year-10 exit P/E (lib/exit-value.ts):
// the slider, the KPI cards, the value bridge and the return table.
import type { ExitValue } from "@/lib/exit-value"
import { CYCLICAL_EXIT_PE } from "@/lib/exit-value"

type Scenario = "bear" | "base" | "bull"
const SCENARIOS: Scenario[] = ["bear", "base", "bull"]
const SC_COLOR: Record<Scenario, string> = { bear: "var(--red)", base: "var(--accent)", bull: "var(--green)" }

export function fPrice(n: number, curr = "$") {
  const digits = Math.abs(n) >= 1000 ? 0 : 2
  return (n < 0 ? "−" : "") + curr + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
export function fReturn(n: number) { return `${n > 0 ? "+" : ""}${(n * 100).toFixed(1)}%` }

export function ExitPeSlider({ value, onChange, color, width = 180 }: {
  value: number; onChange: (pe: number) => void; color: string; width?: number
}) {
  return (
    <div className="control-group">
      <div className="section-label">Exit P/E: {value}×</div>
      <input
        type="range" min={8} max={35} step={1} value={value}
        onChange={e => onChange(Number(e.target.value))}
        style={{ width, accentColor: color }}
      />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-3)", width }}>
        <span>8×</span><span>35×</span>
      </div>
    </div>
  )
}

/** KPI cards: the exit multiple beside today's, and the year-10 share price it gives. */
export function exitKpis(exit: ExitValue, year: number, curr = "$") {
  const cash = exit.exitCashPerShare
  const first = year - exit.years + 1
  return [
    {
      label: "Exit P/E",
      value: `${exit.exitPE}×`,
      sub:   exit.currentPE > 0 ? `Today ${exit.currentPE.toFixed(1)}× ${first}E model earnings` : `Today: no earnings in ${first}E`,
      color: "var(--amber)",
    },
    {
      label: `${year}E Share Price`,
      value: fPrice(exit.exitPrice, curr),
      sub:   `${fPrice(exit.exitEps, curr)} EPS × ${exit.exitPE}` +
        (Math.abs(cash) >= 0.005 ? ` ${cash > 0 ? "+" : "−"} ${fPrice(Math.abs(cash), curr)} net ${cash > 0 ? "cash" : "debt"}` : ""),
      color: "var(--text-1)",
    },
  ]
}

export function ExitBridge({ exit, year, wacc, currentPrice, color, note, curr = "$", unit = "share" }: {
  exit: ExitValue; year: number; wacc: number; currentPrice: number; color: string
  note?: string; curr?: string; unit?: string
}) {
  const upCol = exit.updown > 0 ? "var(--green)" : "var(--red)"
  const cash  = exit.exitCashPerShare
  const rows: [string, string, string][] = [
    [`${year}E earnings / ${unit}`, fPrice(exit.exitEps, curr), "var(--text-1)"],
    ["× Exit P/E", `${exit.exitPE}×`, "var(--amber)"],
  ]
  if (Math.abs(cash) >= 0.005) {
    rows.push([`${cash > 0 ? "(+) Net cash" : "(−) Net debt"} / ${unit}, ${year}E`, fPrice(Math.abs(cash), curr), cash > 0 ? "var(--green)" : "var(--red)"])
  }
  rows.push(
    [`${year}E price / ${unit}`, fPrice(exit.exitPrice, curr), "var(--accent)"],
    [`Discounted to today at ${(wacc * 100).toFixed(1)}%`, fPrice(exit.pvExit, curr), "var(--text-2)"],
  )
  if (exit.pvDps > 0) rows.push(["(+) Dividends received, discounted to today", fPrice(exit.pvDps, curr), "var(--purple)"])
  rows.push(
    [`Intrinsic value / ${unit}`, fPrice(exit.perShare, curr), color],
    ["Current price", fPrice(currentPrice, curr), "var(--text-3)"],
    ["Implied upside / (downside)", `${exit.updown > 0 ? "+" : ""}${exit.updown.toFixed(1)}%`, upCol],
    [exit.pvDps > 0 ? `${exit.years}-yr implied CAGR (dividends included)` : `${exit.years}-yr implied CAGR`, fReturn(exit.impliedCAGR), exit.impliedCAGR > 0 ? "var(--green)" : "var(--red)"],
  )
  return (
    <div className="bridge-card">
      <div className="section-label">{year}E Earnings → Value per {unit === "ADR" ? "ADR" : "Share"}</div>
      {rows.map(([k, v, col]) => (
        <div key={k} className="bridge-row">
          <span className="bridge-label">{k}</span>
          <span className="bridge-value" style={{ color: col }}>{v}</span>
        </div>
      ))}
      {note && <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 10 }}>{note}</div>}
    </div>
  )
}

export function returnClass(r: number) {
  return r >= 0.20 ? "sens-cell-green" : r >= 0.10 ? "sens-cell-accent" : r >= 0 ? "sens-cell-amber" : "sens-cell-red"
}

/** 10-yr implied CAGR for each scenario over a range of exit multiples. */
export function ExitReturnGrid({ run, exitPE, defaultPE, scenario, columns, title = "10-yr Implied CAGR by Exit P/E", marginTop = 0 }: {
  run: (scenario: Scenario, exitPE: number) => ExitValue
  exitPE: number; defaultPE: number
  scenario?: Scenario                       // highlighted column, if one is selected
  columns?: Record<Scenario, string>        // column names, if not Bear / Base / Bull
  title?: string
  marginTop?: number
}) {
  const steps = defaultPE === CYCLICAL_EXIT_PE ? [10, 12, 15, 18, 20] : [15, 20, 25, 30, 35]
  const pes   = [...new Set([...steps, exitPE])].sort((a, b) => a - b)
  const name  = (s: Scenario) => columns?.[s] ?? s.charAt(0).toUpperCase() + s.slice(1)
  return (
    <div style={{ marginTop }}>
      <div className="section-label">{title}</div>
      <div style={{ fontSize: 11, color: "var(--text-3)", marginBottom: 14 }}>
        Rows = exit P/E · Columns = scenario · The exit P/E also prices the buybacks, where a model has them · Highlighted = current selection
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="sens-table">
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Exit P/E ↓</th>
              {SCENARIOS.map(s => (
                <th key={s} style={{ color: SC_COLOR[s], fontWeight: s === scenario ? 700 : 400 }}>{name(s)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pes.map(pe => (
              <tr key={pe}>
                <td style={{ color: pe === exitPE ? "var(--text-1)" : "var(--text-2)", fontWeight: pe === exitPE ? 700 : 400 }}>{pe}×</td>
                {SCENARIOS.map(s => {
                  const e   = run(s, pe)
                  const sel = pe === exitPE && s === scenario
                  return (
                    <td key={s} className={`${returnClass(e.impliedCAGR)} ${sel ? "sens-cell-selected" : ""}`}
                      style={sel ? { borderColor: SC_COLOR[s], color: SC_COLOR[s] } : {}}>
                      {fReturn(e.impliedCAGR)}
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
  )
}
