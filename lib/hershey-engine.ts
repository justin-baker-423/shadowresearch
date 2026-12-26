// ─────────────────────────────────────────────────────────────────
//  hershey-engine.ts  —  Pure calculation, no React.
//
//  EBIT = rev × opMargin
//  NI   = (EBIT − net interest) × (1 − tax)
//  EPS  = NI / shares
//  DPS  = prevDPS × (1 + EPS growth)
//  Earnings not paid out stay in net cash (Σ NI − dividends).
//
//  Value: dividends + (year-10 NI × exit P/E + retained cash) ÷ shares
//  (exit-value.ts). NI is after interest, so today's debt is not
//  subtracted again.
//
//  Shares are held flat (no buyback assumption — keeping it simple).
//  Gross profit is carried only as a display line.
// ─────────────────────────────────────────────────────────────────

import type { HersheyModelConfig, HersheyScenario } from "./hershey-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export interface HersheyRow {
  year:      number
  rev:       number   // $B
  revGrowth: number
  grossM:    number
  gross:     number   // $B gross profit
  opM:       number
  ebit:      number   // $B operating income
  ni:        number   // $B net income (levered)
  eps:       number   // $/share
  dps:       number   // $/share
  divGrowth: number
  payout:    number   // dps / eps
  netCash:   number   // $B retained since today, year-end
  priceAtPE:   number   // year-end share price at the exit P/E
}

export interface HersheyResult {
  rows:        HersheyRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
  baseEps:     number   // normalized FY base EPS (the dividend-growth seed)
}

export function runHersheyDCF(
  model: HersheyModelConfig,
  sc:    HersheyScenario,
  wacc:  number,
  exitPE: number,
): HersheyResult {
  const { baseRevenue, netInterest, sharesOut, dps0,
          taxRate, currentPrice } = model
  const { revGrowth, grossMargin, opMargin } = model.scenarios[sc]

  // Seed for the EPS-linked dividend: the normalized base-year (FY base)
  // EPS computed on the SAME margins/tax so year-1 growth is consistent.
  const baseEbit  = baseRevenue * opMargin
  const baseNi    = (baseEbit - netInterest) * (1 - taxRate)
  const baseEps   = baseNi / sharesOut

  const rows: HersheyRow[] = []
  let prevEps = baseEps
  let prevDps = dps0
  let netCash = 0

  for (let i = 0; i < 10; i++) {
    const year  = 2026 + i
    const rev   = baseRevenue * Math.pow(1 + revGrowth, i + 1)
    const gross = rev * grossMargin
    const ebit  = rev * opMargin

    const ni  = (ebit - netInterest) * (1 - taxRate)
    const eps = ni / sharesOut

    const epsGrowth = prevEps > 0 ? (eps - prevEps) / prevEps : 0
    const dps       = prevDps * (1 + epsGrowth)      // grows in line with EPS
    const divGrowth = prevDps > 0 ? (dps - prevDps) / prevDps : 0
    const payout    = eps > 0 ? dps / eps : 0

    netCash += ni - dps * sharesOut

    rows.push({
      year, rev, revGrowth, grossM: grossMargin, gross,
      opM: opMargin, ebit,
      ni, eps, dps, divGrowth, payout, netCash,
      priceAtPE: sharePrice(exitPE, ni, netCash, sharesOut),
    })

    prevEps = eps
    prevDps = dps
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].ni,
    lastEarnings:  rows[9].ni,
    endingShares:  sharesOut,
    endingNetCash: netCash,
    dps:           rows.map(r => r.dps),
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
    baseEps,
  }
}
