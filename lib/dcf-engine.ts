// ─────────────────────────────────────────────────────────────────
//  dcf-engine.ts  —  Pure calculation functions, no React.
//  Works with any ModelConfig from models.ts.
//
//  earnings = rev × (margin − SBC) × (1 − tax)
//  Value and return come from a year-10 exit P/E (see exit-value.ts).
//  Cash is used one of three ways, and is never counted twice:
//    buybackAllFcf  every dollar buys back stock at the exit P/E
//    buybackRate    a set % of shares is retired at the exit P/E; the
//                   cash left over stays in net cash
//    dps0           dividends grow with EPS; the cash left stays in net cash
// ─────────────────────────────────────────────────────────────────

import type { ModelConfig, Scenario } from "./models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export interface DCFRow {
  year:        number
  rev:         number
  revGrowth:   number
  niM:         number   // non-IFRS margin
  oeM:         number   // owner-earnings margin (post SBC haircut)
  fcfM:        number   // earnings margin (post tax)
  fcf:         number   // owner earnings
  eps:         number   // on beginning-of-year shares
  dps:         number
  buyback:     number   // cash spent on buybacks
  sharesBought: number  // billions
  shares:      number   // year-end, billions
  netCash:     number   // year-end
  priceAtPE:   number   // year-end share price at the exit P/E
}

export interface DCFResult {
  rows:        DCFRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
}

export function runDCF(
  model:  ModelConfig,
  sc:     Scenario,
  wacc:   number,
  exitPE: number,
): DCFResult {
  const { baseRevenue, sharesOut, currentPrice, taxRate, sbcHaircut,
          buybackRate, buybackAllFcf, growthCapex = 0, dps0 = 0 } = model
  const { revGrowth, niMargin } = model.scenarios[sc]

  let rev     = baseRevenue
  let shares  = sharesOut
  let netCash = model.earningsAfterInterest ? 0 : model.netCash
  const rows: DCFRow[] = []

  for (let i = 0; i < 10; i++) {
    rev = rev * (1 + revGrowth[i])
    const niM  = niMargin[i]
    const oeM  = niM - sbcHaircut
    const fcfM = oeM * (1 - taxRate)
    const fcf  = rev * fcfM

    const eps      = fcf / shares
    const dps      = i === 0 ? dps0 : dps0 * eps / rows[0].eps
    const price    = sharePrice(exitPE, fcf, netCash, shares)
    const cashFlow = fcf - rev * growthCapex
    const buyback  = buybackAllFcf ? cashFlow : shares * buybackRate * price
    const sharesBought = buyback / price

    netCash += cashFlow - buyback - dps * shares
    shares  -= sharesBought

    rows.push({
      year:      2026 + i,
      rev,
      revGrowth: revGrowth[i],
      niM, oeM, fcfM, fcf, eps, dps, buyback, sharesBought, shares, netCash,
      priceAtPE: sharePrice(exitPE, fcf, netCash, shares),
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].fcf,
    lastEarnings:  rows[9].fcf,
    endingShares:  shares,
    endingNetCash: netCash,
    dps:           rows.map(r => r.dps),
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}
