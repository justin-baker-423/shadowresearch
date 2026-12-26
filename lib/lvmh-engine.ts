// ─────────────────────────────────────────────────────────────────
//  lvmh-engine.ts  —  Pure calculation, no React.
//
//  Standard earnings DCF (all internal math in EUR, output per-ADR USD):
//
//    earnings(t)   = rev(t) × niMargin(t)            [net income, group share]
//    dividend(t)   = trailing dividend, grown with earnings
//    retained cash = Σ (earnings − dividends)         [no buybacks]
//    price(10)     = (earnings(10) × exit P/E + retained cash) ÷ shares
//
//  Earnings are after interest, so today's net debt is not subtracted
//  again. See exit-value.ts. Every per-share figure in the result is per
//  ADR in USD (€ per ordinary × fx ÷ adrPerShare), so it compares directly
//  to the live LVMUY price.
// ─────────────────────────────────────────────────────────────────

import type { LvmhModelConfig, LvmhScenario } from "./lvmh-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export interface LvmhRow {
  year:      number
  rev:       number   // €B
  revGrowth: number
  niM:       number
  earnings:  number   // €B net income, group share
  epsAdr:    number   // $ per ADR
  dpsAdr:    number   // $ per ADR
  netCash:   number   // €B retained since today, year-end
  priceAtPE:   number   // year-end share price at the exit P/E
}

export interface LvmhResult {
  rows:        LvmhRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
}

export function runLvmhDCF(
  model: LvmhModelConfig,
  sc:    LvmhScenario,
  wacc:  number,
  exitPE: number,
  fx:    number,        // EUR→USD
): LvmhResult {
  const { baseRevenue, baseEarnings, sharesOut, adrPerShare,
          currentPrice, dps } = model
  const { revGrowth, niMargin } = model.scenarios[sc]

  const perAdr = fx / adrPerShare   // € per ordinary share → $ per ADR

  let rev     = baseRevenue
  let netCash = 0
  const rows: LvmhRow[] = []

  for (let i = 0; i < 10; i++) {
    rev = rev * (1 + revGrowth[i])
    const niM      = niMargin[i]
    const earnings = rev * niM
    const divs     = dps * sharesOut * earnings / baseEarnings
    netCash += earnings - divs
    rows.push({
      year:      2026 + i,
      rev,
      revGrowth: revGrowth[i],
      niM,
      earnings,
      epsAdr:    earnings / sharesOut * perAdr,
      dpsAdr:    divs / sharesOut * perAdr,
      netCash,
      priceAtPE: sharePrice(exitPE, earnings, netCash, sharesOut) * perAdr,
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].earnings * perAdr,
    lastEarnings:  rows[9].earnings * perAdr,
    endingShares:  sharesOut,
    endingNetCash: netCash * perAdr,
    dps:           rows.map(r => r.dpsAdr),
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}
