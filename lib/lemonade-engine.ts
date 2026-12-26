// ─────────────────────────────────────────────────────────────────
//  lemonade-engine.ts  —  Pure calculation functions for the
//  Lemonade IFP-driven DCF.  No React.
//
//  Primary interactive assumption: lossRatioStart (gross loss ratio
//  in the first forecast year).  The engine steps it down by
//  model.lossRatioStepDown per year.  WACC is fixed at model.waccDefault.
//  The value is a 2035 exit P/E (exit-value.ts) on net income, which
//  already includes the investment income on cash and float. So no cash
//  is added on top: the P/E on that income is what values it.
// ─────────────────────────────────────────────────────────────────

import type { LemonadeModelConfig } from "./lemonade-models"
import { exitValue, type ExitValue } from "./exit-value"

export interface LemonadeRow {
  year:             number

  // ── P&L waterfall ────────────────────────────────────────────
  ifp:              number   // In-Force Premium ($B)
  nep:              number   // Net Earned Premium ($B)
  lossAndLae:       number   // Net Loss & LAE ($B)
  lossRatio:        number   // lossAndLae / nep (decimal)
  gcCommission:     number   // GC synthetic commission ($B)
  opex:             number   // Operating expenses ($B)
  expenseRatio:     number   // (gcCommission + opex) / nep (decimal)
  combinedRatio:    number   // lossRatio + expenseRatio (decimal)
  investmentIncome: number   // Investment income on float ($B)
  ebit:             number   // EBIT ($B)
  ebitMargin:       number   // ebit / nep (decimal)

  // ── Cash flow ────────────────────────────────────────────────
  nopat:            number   // NOPAT ($B)
  fcf:              number   // FCF ($B)
  shares:           number   // Diluted shares ($B)

  // ── Cash build ───────────────────────────────────────────────
  cashBalance:      number   // Starting net cash + cumulative FCFs received ($B)

  // ── Book equity (balance sheet stockholders' equity) ─────────
  // bookEquity[i] = baseBookEquity + sum(nopat[0..i])
  // Increases each year by net income (NOPAT); no dividends paid.
  // Excludes SBC add-back and share-issuance proceeds.
  bookEquity:       number   // Stockholders' equity at year-end ($B)
  bookEquityPerShare: number // bookEquity / diluted shares ($/share)
}

export interface LemonadeResult {
  rows:         LemonadeRow[]
  exit:        ExitValue   // 2035 P/E, price and per-share build-up
  perShare:    number      // 2035 price discounted at WACC
  updown:      number      // % vs currentPrice
  impliedCAGR: number      // yearly return over 10 years
}

export function runLemonadeDCF(
  model:           LemonadeModelConfig,
  lossRatioStart:  number,   // user-chosen starting gross loss ratio (e.g. 0.68)
  exitPE:          number,
): LemonadeResult {
  const wacc = model.waccDefault   // WACC fixed; only loss ratio is user-adjustable

  const {
    nepSchedule,
    gcCommissionSchedule, opexSchedule, investmentIncomeSchedule,
    sharesSchedule,
    netCash, currentPrice, sharesOut,
    taxRate, lossRatioStepDown, daAddback,
  } = model

  const rows: LemonadeRow[] = []
  let cumFcf    = 0
  let bookEquity = model.baseBookEquity

  for (let i = 0; i < 10; i++) {
    const ifp    = model.ifpSchedule[i]
    const nep    = nepSchedule[i]
    const gcComm = gcCommissionSchedule[i]
    const opex   = opexSchedule[i]
    const invInc = investmentIncomeSchedule[i]
    const shares = sharesSchedule[i]

    // ── Dynamic loss ratio ────────────────────────────────────
    const lossRatio = Math.max(0, lossRatioStart - i * lossRatioStepDown)
    const lae       = nep * lossRatio

    // ── P&L waterfall ─────────────────────────────────────────
    const expenseRatio  = (gcComm + opex) / nep
    const combinedRatio = lossRatio + expenseRatio
    const ebit          = nep - lae - gcComm - opex + invInc
    const ebitMargin    = ebit / nep

    // NOPAT: full loss recognised when negative (no DTA benefit);
    // positive years: EBIT × (1 − tax)
    const nopat = ebit < 0 ? ebit : ebit * (1 - taxRate)

    // FCF: NOPAT + D&A add-back
    const fcf   = nopat + daAddback

    // ── Cash build ────────────────────────────────────────────
    cumFcf += fcf
    const cashBalance = netCash + cumFcf

    // ── Book equity ───────────────────────────────────────────
    bookEquity += nopat
    const bookEquityPerShare = bookEquity / shares

    rows.push({
      year: 2026 + i,
      ifp, nep,
      lossAndLae: lae, lossRatio,
      gcCommission: gcComm, opex,
      expenseRatio, combinedRatio,
      investmentIncome: invInc,
      ebit, ebitMargin,
      nopat, fcf, shares,
      cashBalance,
      bookEquity,
      bookEquityPerShare,
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].nopat,
    lastEarnings:  rows[9].nopat,
    endingShares:  rows[9].shares,
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}

export interface LemonadeSensResult {
  lossRatios: number[]
  pes:        number[]
  grid:       number[][]  // [lossRatio row][exit P/E col] → yearly return
}

export function buildLemonadeSensitivity(model: LemonadeModelConfig): LemonadeSensResult {
  // Rows: 5 starting loss ratios centred on lossRatioDefault
  const lossRatios = [0.58, 0.63, 0.68, 0.73, 0.78]
  const pes        = [15, 20, 25, 30, 35]
  const grid = lossRatios.map(lr => pes.map(pe => runLemonadeDCF(model, lr, pe).impliedCAGR))
  return { lossRatios, pes, grid }
}
