// ─────────────────────────────────────────────────────────────────
//  fico-engine.ts  —  Two-segment SOTP DCF engine for Fair Isaac
//
//  Per-year integrated FCF:
//    ScoresRev(t)      = scoresBaseRev × (1+scoresPriceGrowth)^t × (1+scoresVolumeGrowth)^t
//    ScoresFixedCosts(t) = scoresFixedCosts × (1+scoresFixedCostGrowth)^t
//    ScoresOpIncome(t) = ScoresRev(t) − ScoresFixedCosts(t)
//
//    SoftwareRev(t)    = softwareBaseRev × (1+softwareGrowth)^t
//    SoftwareMargin(t) = lerp(softwareMarginStart → softwareMarginTarget, t/10)
//    SoftwareOpIncome(t) = SoftwareRev(t) × SoftwareMargin(t)
//
//    CorpG&A(t)        = corpGandABase × (1+corpGrowthRate)^t
//    SBC(t)            = sbcAnnual × (1+sbcGrowthRate)^t
//
//    EBIT              = ScoresOpIncome + SoftwareOpIncome − CorpG&A
//    PreTaxIncome      = EBIT − interestExpense
//    NetIncome         = PreTaxIncome × (1−taxRate)
//    FCF               = NetIncome + dnaAnnual + SBC(t) − capexAnnual
//
//  Net buybacks (SBC add-back in FCF does not represent real cash):
//    BuybackCapacity   = FCF − SBC(t)
//    BuybackPrice(t)   = exitPE × EPS(t)  [EPS = NetIncome / beginning-of-year shares]
//    NetSharesRetired  = BuybackCapacity / BuybackPrice(t)
//
//  Value: year-10 net income × exit P/E ÷ ending shares (exit-value.ts).
//  Net income is after stock comp and interest, so neither SBC nor net
//  debt enters the value a second time.
//
//  Segment view: each segment's year-10 post-tax income at the exit P/E.
//    Corporate items = −(CorpG&A + interest) × (1 − tax), at the same P/E
// ─────────────────────────────────────────────────────────────────

import type { FicoModelConfig, FicoScenario } from "./fico-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export interface FicoRow {
  year: number

  // Scores segment
  scoresRev:             number
  scoresFixedCostsYear:  number
  scoresOpIncome:        number
  scoresOpMargin:        number
  scoresPostTax:         number   // ScoresOpIncome × (1−tax) — segment standalone FCF proxy

  // Software segment
  softwareRev:           number
  softwareMargin:        number
  softwareOpIncome:      number
  softwarePostTax:       number

  // Corporate
  corpGandA:             number
  sbcYear:               number

  // Integrated P&L
  ebit:                  number
  ebitMargin:            number
  preTaxIncome:          number
  netIncome:             number
  totalFcf:              number

  // Buybacks (net of SBC)
  buybackCapacity:       number
  buybackPrice:          number
  netSharesRetired:      number
  shares:                number
  cumulRetired:          number
  priceAtPE:   number   // year-end share price at the exit P/E

  // Total
  totalRev:              number
}

export interface FicoSotpResult {
  rows:        FicoRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included

  // Year-10 value by segment ($B): sums to net income × exit P/E
  scoresExitValue:    number
  softwareExitValue:  number
  corpExitValue:      number   // negative drag
  impliedScoresGrowth: number  // Scores price growth at which value = today's price
}

// ── Inner calculation (no reverse DCF) ───────────────────────────
function calcFicoSotp(
  model:                  FicoModelConfig,
  scoresPriceGrowth:      number,
  scoresVolumeGrowth:     number,
  softwareGrowth:         number,
  softwareMarginTarget:   number,
  wacc:                   number,
  exitPE:                 number,
): { rows: FicoRow[]; exit: ExitValue } {
  const {
    scoresBaseRev, scoresFixedCosts, scoresFixedCostGrowth,
    softwareBaseRev, softwareMarginStart,
    corpGandABase, corpGrowthRate,
    interestExpense, dnaAnnual, capexAnnual,
    sbcAnnual, sbcGrowthRate,
    taxRate, currentPrice, sharesOut,
  } = model

  const rows: FicoRow[] = []
  let shares       = sharesOut
  let cumulRetired = 0

  for (let i = 0; i < 10; i++) {
    const t    = i + 1
    const year = 2025 + t

    // ── Scores ──────────────────────────────────────────────────
    const scoresRev            = scoresBaseRev * Math.pow(1 + scoresPriceGrowth, t) * Math.pow(1 + scoresVolumeGrowth, t)
    const scoresFixedCostsYear = scoresFixedCosts * Math.pow(1 + scoresFixedCostGrowth, t)
    const scoresOpIncome       = scoresRev - scoresFixedCostsYear
    const scoresOpMargin       = scoresOpIncome / scoresRev
    const scoresPostTax        = scoresOpIncome * (1 - taxRate)

    // ── Software ─────────────────────────────────────────────────
    const softwareRev       = softwareBaseRev * Math.pow(1 + softwareGrowth, t)
    const rampFraction      = Math.min(t / 10, 1.0)
    const softwareMargin    = softwareMarginStart + (softwareMarginTarget - softwareMarginStart) * rampFraction
    const softwareOpIncome  = softwareRev * softwareMargin
    const softwarePostTax   = softwareOpIncome * (1 - taxRate)

    // ── Corporate ────────────────────────────────────────────────
    const corpGandA = corpGandABase * Math.pow(1 + corpGrowthRate, t)
    const sbcYear   = sbcAnnual * Math.pow(1 + sbcGrowthRate, t)

    // ── Integrated P&L ───────────────────────────────────────────
    const ebit         = scoresOpIncome + softwareOpIncome - corpGandA
    const totalRev     = scoresRev + softwareRev
    const ebitMargin   = ebit / totalRev
    const preTaxIncome = ebit - interestExpense
    const netIncome    = preTaxIncome * (1 - taxRate)
    const totalFcf     = netIncome + dnaAnnual + sbcYear - capexAnnual

    // ── Net buybacks (FCF net of SBC so new shares cancel add-back)
    // Buyback price = exit P/E × EPS on beginning-of-year shares
    const buybackCapacity  = totalFcf - sbcYear
    const eps              = netIncome / shares   // shares = beginning-of-year count
    const buybackPrice     = exitPE * eps
    const netSharesRetired = Math.max(buybackCapacity / buybackPrice, 0)
    cumulRetired          += netSharesRetired
    shares                 = Math.max(shares - netSharesRetired, 0.0001)

    rows.push({
      year,
      scoresRev, scoresFixedCostsYear, scoresOpIncome, scoresOpMargin, scoresPostTax,
      softwareRev, softwareMargin, softwareOpIncome, softwarePostTax,
      corpGandA, sbcYear,
      ebit, ebitMargin, preTaxIncome, netIncome, totalFcf,
      buybackCapacity, buybackPrice, netSharesRetired, shares, cumulRetired,
      totalRev,
      priceAtPE: sharePrice(exitPE, netIncome, 0, shares),
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].netIncome,
    lastEarnings:  rows[9].netIncome,
    endingShares:  shares,
  })
  return { rows, exit }
}

// ── Reverse DCF: Scores price CAGR implied by current market price ─
function solveImpliedScoresGrowth(
  model:                FicoModelConfig,
  scoresVolumeGrowth:   number,
  softwareGrowth:       number,
  softwareMarginTarget: number,
  wacc:                 number,
  exitPE:                number,
): number {
  let lo = -0.50, hi = 0.50
  for (let iter = 0; iter < 60; iter++) {
    const mid = (lo + hi) / 2
    const ps  = calcFicoSotp(model, mid, scoresVolumeGrowth, softwareGrowth, softwareMarginTarget, wacc, exitPE).exit.perShare
    if (ps < model.currentPrice) lo = mid
    else                          hi = mid
    if (hi - lo < 0.00005) break
  }
  return (lo + hi) / 2
}

// ── Public API ────────────────────────────────────────────────────
export function runFicoSotp(
  model:                FicoModelConfig,
  scoresPriceGrowth:    number,
  scoresVolumeGrowth:   number,
  softwareGrowth:       number,
  softwareMarginTarget: number,
  wacc:                 number,
  exitPE:                number,
): FicoSotpResult {
  const { rows, exit } = calcFicoSotp(model, scoresPriceGrowth, scoresVolumeGrowth, softwareGrowth, softwareMarginTarget, wacc, exitPE)
  const last = rows[9]

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
    scoresExitValue:   exitPE * last.scoresPostTax,
    softwareExitValue: exitPE * last.softwarePostTax,
    corpExitValue:     exitPE * (last.netIncome - last.scoresPostTax - last.softwarePostTax),
    impliedScoresGrowth: solveImpliedScoresGrowth(
      model, scoresVolumeGrowth, softwareGrowth, softwareMarginTarget, wacc, exitPE,
    ),
  }
}

// ── Sensitivity: Scores Price Growth × Software Growth → per-share ─
export interface FicoSensGrid {
  rowLabels: number[]
  colLabels: number[]
  grid:      number[][]
}

export function buildFicoSensScoresSoftware(
  model:                FicoModelConfig,
  scoresVolumeGrowth:   number,
  softwareMarginTarget: number,
  wacc:                 number,
  exitPE:                number,
): FicoSensGrid {
  const rowLabels = [0.06, 0.08, 0.10, 0.12, 0.15, 0.18, 0.20]  // Scores price growth
  const colLabels = [0.05, 0.07, 0.10, 0.12, 0.14, 0.16, 0.18]  // Software ARR growth
  const grid = rowLabels.map(sg =>
    colLabels.map(sw =>
      Math.round(calcFicoSotp(model, sg, scoresVolumeGrowth, sw, softwareMarginTarget, wacc, exitPE).exit.perShare)
    )
  )
  return { rowLabels, colLabels, grid }
}
