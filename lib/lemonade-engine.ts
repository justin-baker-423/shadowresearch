// ─────────────────────────────────────────────────────────────────
//  lemonade-engine.ts  —  Pure calculation for the Lemonade model.
//  No React. Ten forecast years after model.baseYear.
//
//  Interactive: claims ratio in the last year, exit P/E, premium won
//  per $1 of marketing, and the share of premium kept each year.
//  Net income includes investment income, so cash is not added to the
//  exit value: the P/E on that income is what values it.
// ─────────────────────────────────────────────────────────────────

import type { LemonadeModelConfig } from "./lemonade-models"
import { exitValue, type ExitValue } from "./exit-value"

export interface LemonadeRow {
  year:             number
  ifp:              number   // in-force premium, year-end ($B)
  gep:              number   // gross earned premium
  nep:              number   // net earned premium, after reinsurers
  claims:           number   // net claims
  lossRatio:        number   // claims ÷ nep

  premiumWon:       number   // new premium needed: growth plus replacing lost premium
  marketing:        number   // premiumWon ÷ premium per dollar, plus financing cost
  taxCommission:    number   // premium taxes and agent commissions, net of reinsurers' share
  paymentFees:      number
  policyOps:        number   // policy staff, data and services
  sellingCosts:     number   // the three lines above
  overhead:         number
  totalCosts:       number   // marketing + sellingCosts + overhead
  costRatio:        number   // totalCosts ÷ gep
  combinedRatio:    number   // lossRatio + costRatio

  reinsurerIncome:  number   // ceding commission
  otherIncome:      number   // investment income plus commission and other income
  preTax:           number
  netIncome:        number
  netMargin:        number   // netIncome ÷ gep
  shares:           number   // billions
  bookEquity:       number   // last reported equity plus net income; excludes stock pay
}

export interface LemonadeResult {
  rows:        LemonadeRow[]
  exit:        ExitValue
  perShare:    number      // exit price discounted at WACC
  updown:      number      // % vs currentPrice
  impliedCAGR: number      // yearly return over 10 years
}

export interface LemonadeOverrides {
  premiumPerDollar?: number
  retention?:        number
}

export function runLemonadeDCF(
  model:    LemonadeModelConfig,
  lossRatioEnd: number,    // claims ratio in the last year
  exitPE:   number,
  { premiumPerDollar = model.premiumPerDollar, retention = model.retention }: LemonadeOverrides = {},
): LemonadeResult {
  const n    = model.ifpGrowth.length
  const glide = (from: number, to: number, i: number) => from + (to - from) * i / (n - 1)

  const rows: LemonadeRow[] = []
  let ifp        = model.baseIfp
  let overhead   = model.baseOverhead
  let policyOps  = model.basePolicyOps
  let shares     = model.sharesOut
  let bookEquity = model.baseBookEquity

  for (let i = 0; i < n; i++) {
    const opening = ifp
    ifp = opening * (1 + model.ifpGrowth[i])
    const gep     = model.earnedRatio * (opening + ifp) / 2
    const cession = glide(model.cessionStart, model.cessionEnd, i)
    const nep     = gep * (1 - cession)

    const lossRatio = glide(model.lossRatioStart, lossRatioEnd, i)
    const claims    = nep * lossRatio

    const premiumWon    = Math.max(0, ifp - opening * retention)
    const marketing     = premiumWon / premiumPerDollar + model.financingCost[i]
    const taxCommission = gep * (1 - cession) * model.taxAndCommissionRate
    const paymentFees   = gep * glide(model.paymentFeeStart, model.paymentFeeEnd, i)
    policyOps *= 1 + model.policyOpsGrowth
    overhead  *= 1 + model.overheadGrowth
    const sellingCosts  = taxCommission + paymentFees + policyOps
    const totalCosts    = marketing + sellingCosts + overhead
    const costRatio     = totalCosts / gep

    const reinsurerIncome = gep * cession * model.cedingCommission
    const otherIncome     = gep * (model.investmentIncomeRate + model.sideIncomeRate)
    const preTax    = nep + reinsurerIncome + otherIncome - claims - totalCosts
    const netIncome = preTax > 0 ? preTax * (1 - model.taxRate) : preTax

    shares     *= 1 + model.dilution[i]
    bookEquity += netIncome

    rows.push({
      year: model.baseYear + 1 + i,
      ifp, gep, nep, claims, lossRatio,
      premiumWon, marketing, taxCommission, paymentFees, policyOps, sellingCosts,
      overhead, totalCosts, costRatio, combinedRatio: lossRatio + costRatio,
      reinsurerIncome, otherIncome, preTax, netIncome, netMargin: netIncome / gep,
      shares, bookEquity,
    })
  }

  const last = rows[n - 1]
  const exit = exitValue({
    exitPE,
    wacc:          model.waccDefault,
    currentPrice:  model.currentPrice,
    sharesOut:     model.sharesOut,
    firstEarnings: rows[0].netIncome,
    lastEarnings:  last.netIncome,
    endingShares:  last.shares,
    years:         n,
  })

  return { rows, exit, perShare: exit.perShare, updown: exit.updown, impliedCAGR: exit.impliedCAGR }
}

export interface LemonadeSensResult {
  lossRatios: number[]
  pes:        number[]
  claimsGrid: number[][]   // [loss ratio][exit P/E] → yearly return
  yields:     number[]
  retentions: number[]
  growthGrid: number[][]   // [premium per $1][retention] → yearly return
}

/** claimsGrid moves with the marketing sliders, growthGrid with the claims and P/E sliders. */
export function buildLemonadeSensitivity(
  model: LemonadeModelConfig, lossRatioEnd: number, exitPE: number, overrides: LemonadeOverrides = {},
): LemonadeSensResult {
  const lossRatios = [0.63, 0.66, 0.69, 0.72, 0.75]
  const pes        = [15, 20, 25, 30, 35]
  const yields     = [2.0, 2.4, 3.0, 3.5, 4.0]
  const retentions = [0.82, 0.86, 0.90, 0.94]
  return {
    lossRatios, pes, yields, retentions,
    claimsGrid: lossRatios.map(lr => pes.map(pe => runLemonadeDCF(model, lr, pe, overrides).impliedCAGR)),
    growthGrid: yields.map(y => retentions.map(r =>
      runLemonadeDCF(model, lossRatioEnd, exitPE, { premiumPerDollar: y, retention: r }).impliedCAGR)),
  }
}
