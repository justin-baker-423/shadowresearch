// ─────────────────────────────────────────────────────────────────
//  hd-engine.ts  —  UFCF-based DCF engine for Home Depot (HD)
//
//  Inputs:
//    • revGrowth  — uniform annual revenue growth (slider: 2–8%)
//    • opMargin   — uniform adj operating margin (slider: 11–16%)
//    • exitPE     — P/E in year 10; also prices the buybacks
//    • wacc       — discounts the year-10 price and dividends to today
//
//  Capital waterfall:
//    Net Income → Dividends → Debt paydown (until ND/EBITDA < trigger)
//    → Buybacks (residual FCF at exit P/E × EPS)
//
//  Value: dividends + year-10 net income × exit P/E ÷ ending shares
//  (exit-value.ts). Net income is after interest, so debt is not
//  subtracted again.
//
//  Dividend growth tied to EPS growth YoY (floored — HD won't cut)
// ─────────────────────────────────────────────────────────────────

import type { HDModelConfig } from "./hd-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export interface HDRow {
  year:           number
  revenue:        number   // $B
  ebit:           number   // $B (revenue × opMargin)
  ebitda:         number   // $B (ebit + D&A)
  nopat:          number   // $B (EBIT × (1−tax))
  dna:            number   // $B (revenue × dnaRate)
  capex:          number   // $B (revenue × capexRate)
  ufcf:           number   // $B (NOPAT + D&A − Capex)
  priceAtPE:   number   // year-end share price at the exit P/E

  // Capital waterfall (levered view, for display)
  interest:       number   // $B (start-of-year netDebt × avgIntRate)
  netIncome:      number   // $B ((EBIT − interest) × (1−tax))
  eps:            number   // $/share
  dps:            number   // $/share (grows with EPS, floored)
  divGrowth:      number   // YoY DPS growth fraction
  totalDiv:       number   // $B
  fcfAfterDiv:    number   // $B (levered FCF − dividends)
  debtRepaid:     number   // $B (when ND/EBITDA > trigger)
  buybacks:       number   // $B (when ND/EBITDA ≤ trigger)
  sharesRetired:  number   // billions
  shares:         number   // billions (start-of-year)
  netDebt:        number   // $B (start-of-year)
  netDebtEbitda:  number   // leverage ratio at start of year
}

export interface HDResult {
  rows:        HDRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
}

export function runHDDCF(
  model:     HDModelConfig,
  revGrowth: number,
  opMargin:  number,
  wacc:      number,
  exitPE:     number,
): HDResult {
  const rows: HDRow[] = []

  let shares  = model.sharesOut
  let netDebt = model.netDebt
  let prevEps = model.basePrevEps   // FY2025A adj EPS seeds year-1 DPS growth
  let prevDps = model.dps0

  for (let i = 0; i < 10; i++) {
    const year    = 2026 + i
    const revenue = model.baseRevenue * Math.pow(1 + revGrowth, i + 1)
    const ebit    = revenue * opMargin
    const dna     = revenue * model.dnaRate
    const ebitda  = ebit + dna
    const capex   = revenue * model.capexRate
    const nopat   = ebit * (1 - model.taxRate)
    const ufcf    = nopat + dna - capex

    const leverageRatio = ebitda > 0 ? netDebt / ebitda : 99
    const interest      = Math.max(0, netDebt) * model.avgIntRate
    const netIncome     = Math.max(0, (ebit - interest) * (1 - model.taxRate))
    const eps           = netIncome / shares

    // DPS grows with EPS YoY; never cut (floor at 0% growth)
    const epsGrowth = prevEps > 0 ? (eps - prevEps) / prevEps : 0
    const dps       = prevDps * (1 + Math.max(0, epsGrowth))
    const divGrowth = (dps - prevDps) / prevDps

    const totalDiv    = dps * shares
    const levFcf      = netIncome + dna - capex   // levered FCF (post-interest)
    const fcfAfterDiv = levFcf - totalDiv

    // Capital allocation: debt first, buybacks once leverage is comfortable
    let debtRepaid    = 0
    let buybacks      = 0
    let sharesRetired = 0

    if (leverageRatio > model.buybackTrigger) {
      debtRepaid = Math.max(0, fcfAfterDiv)
    } else {
      buybacks      = Math.max(0, fcfAfterDiv)
      const buyPrice = Math.max(1, eps * exitPE)
      sharesRetired  = buybacks / buyPrice
    }


    rows.push({
      year, revenue, ebit, ebitda, nopat, dna, capex, ufcf,
      interest, netIncome, eps, dps, divGrowth, totalDiv,
      fcfAfterDiv, debtRepaid, buybacks, sharesRetired,
      shares, netDebt, netDebtEbitda: leverageRatio,
      priceAtPE: sharePrice(exitPE, netIncome, 0, shares - sharesRetired),
    })

    prevEps = eps
    prevDps = dps
    shares  = Math.max(0.001, shares - sharesRetired)
    netDebt = Math.max(0, netDebt - debtRepaid)
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice: model.currentPrice, sharesOut: model.sharesOut,
    firstEarnings: rows[0].netIncome,
    lastEarnings:  rows[9].netIncome,
    endingShares:  shares,
    dps:           rows.map(r => r.dps),
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}

// ── Sensitivity: Revenue Growth × Op Margin → intrinsic value ──────
export interface HDSensRevMargin {
  revGrowths: number[]
  opMargins:  number[]
  grid:       number[][]   // [opMargin row][revGrowth col] → per share value
}

export function buildHDSensRevMargin(
  model: HDModelConfig,
  wacc:  number,
  exitPE: number,
): HDSensRevMargin {
  const revGrowths = [0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08]
  const opMargins  = [0.110, 0.120, 0.130, 0.135, 0.140, 0.150, 0.160]
  const grid = opMargins.map(om =>
    revGrowths.map(rg => Math.round(runHDDCF(model, rg, om, wacc, exitPE).perShare)),
  )
  return { revGrowths, opMargins, grid }
}
