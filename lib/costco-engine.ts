// ─────────────────────────────────────────────────────────────────
//  costco-engine.ts  —  Pure calculation, no React.
//
//  EBIT  = rev × opMargin
//  NOPAT = EBIT × (1 − tax)                  [proxy for net income —
//                                              Costco's net cash position
//                                              makes financing effects
//                                              immaterial, so NI ≈ NOPAT]
//  D&A   = rev × dnaRate                     [held flat, added back —
//                                              standard UFCF treatment]
//  Capex = rev × capexRate                   [held flat — "capex to
//                                              support 8% growth"]
//  NWC tailwind = (rev − prevRev) × nwcTailwindRate
//                                             [Costco's negative-working-
//                                              capital float: growth itself
//                                              throws off cash]
//  FCF   = NOPAT + D&A − Capex + NWC tailwind
//  DPS   = FCF / shares                      [100% of residual FCF paid
//                                              out — no buybacks, shares
//                                              and net cash held flat]
//
//  Value: dividends + (year-10 NOPAT × exit P/E + net cash) ÷ shares
//  (exit-value.ts)
// ─────────────────────────────────────────────────────────────────

import type { CostcoModelConfig, CostcoScenario } from "./costco-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export interface CostcoRow {
  year:      number
  rev:       number   // $B
  revGrowth: number
  grossM:    number
  gross:     number   // $B gross profit (display)
  opM:       number
  ebit:      number   // $B operating income
  nopat:     number   // $B unlevered after-tax (≈ net income proxy)
  eps:       number   // $/share (NOPAT / shares)
  dna:       number   // $B D&A add-back
  capexRate: number
  capex:     number   // $B
  nwcTailwind: number // $B working-capital cash inflow from revenue growth
  fcf:       number   // $B residual free cash flow
  dps:       number   // $/share (= fcf / shares — 100% payout)
  divGrowth: number
  payout:    number   // dps / eps
  priceAtPE:   number   // year-end share price at the exit P/E
}

export interface CostcoResult {
  rows:        CostcoRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
}

export function runCostcoDCF(
  model: CostcoModelConfig,
  sc:    CostcoScenario,
  wacc:  number,
  exitPE: number,
): CostcoResult {
  const { baseRevenue, netDebt, sharesOut, taxRate, capexRate, dnaRate, nwcTailwindRate, dps0, currentPrice } = model
  const { revGrowth, grossMargin, opMargin } = model.scenarios[sc]

  const rows: CostcoRow[] = []
  let prevDps = dps0
  let prevRev = baseRevenue

  for (let i = 0; i < 10; i++) {
    const year  = 2026 + i
    const rev   = baseRevenue * Math.pow(1 + revGrowth, i + 1)
    const gross = rev * grossMargin
    const ebit  = rev * opMargin

    const nopat = ebit * (1 - taxRate)
    const eps   = nopat / sharesOut

    const dna         = rev * dnaRate
    const capex       = rev * capexRate
    const nwcTailwind = (rev - prevRev) * nwcTailwindRate
    const fcf   = nopat + dna - capex + nwcTailwind

    const dps       = fcf / sharesOut          // 100% of residual FCF paid out
    const divGrowth = prevDps > 0 ? (dps - prevDps) / prevDps : 0
    const payout    = eps > 0 ? dps / eps : 0

    rows.push({
      year, rev, revGrowth, grossM: grossMargin, gross,
      opM: opMargin, ebit, nopat, eps, dna,
      capexRate, capex, nwcTailwind, fcf,
      dps, divGrowth, payout,
      priceAtPE: sharePrice(exitPE, nopat, -netDebt, sharesOut),
    })

    prevDps = dps
    prevRev = rev
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].nopat,
    lastEarnings:  rows[9].nopat,
    endingShares:  sharesOut,
    endingNetCash: -netDebt,
    dps:           rows.map(r => r.dps),
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}
