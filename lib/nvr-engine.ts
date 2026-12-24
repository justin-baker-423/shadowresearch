// ─────────────────────────────────────────────────────────────────
//  nvr-engine.ts  —  Pure calculation, no React.
//
//  Gross profit = rev × gross margin
//  EBIT         = gross profit − SG&A + mortgage banking income
//  Net income   = EBIT × (1 − tax)        [net cash is small, so ≈ NOPAT]
//  FCF          = net income × fcfConversion
//
//  1. DCF (headline)
//     Equity   = Σ PV(FCF) + PV(TV) + net cash
//     EPS(t)   = net income ÷ beginning-of-year shares
//     price(t) = buybackPE × EPS(t)
//     retired  = FCF(t) ÷ price(t)
//     perShare = (Equity − Σ PV(FCF spent on buybacks)) ÷ ENDING shares
//     CAGR     = (perShare × (1+w)^10 ÷ price)^(1/10) − 1
//     The buyback cash comes out before dividing (see buyback-value.ts).
//
//  2. Exit-multiple cross-check
//     CAGR     = (exitPE × EPS(year 10) ÷ price)^(1/10) − 1
// ─────────────────────────────────────────────────────────────────

import type { NvrModelConfig } from "./nvr-models"
import { holderValue, type HolderValue } from "./buyback-value"

export interface NvrInputs {
  grossMargin:   number
  revGrowth:     number
  wacc:          number
  termG:         number
  buybackPE:     number
  fcfConversion: number
}

export interface NvrRow {
  year:          number
  rev:           number   // $B
  gross:         number   // $B
  sga:           number   // $B
  mortgage:      number   // $B
  ebit:          number   // $B
  ni:            number   // $B
  fcf:           number   // $B
  pvFcf:         number   // $B
  sharesStart:   number   // billions
  eps:           number   // $
  buybackPrice:  number   // $
  sharesRetired: number   // billions
  sharesEnd:     number   // billions
}

export interface NvrResult {
  rows:         NvrRow[]
  sumPvFcf:     number
  pvTv:         number
  ev:           number
  equity:       number
  perShare:     number
  holder:       HolderValue   // how equity becomes value per share, after buybacks
  gordon:       number
  tvWeight:     number
  updown:       number   // % vs current price
  impliedCAGR:  number   // WACC-accreted, 10 years
  exitPrice:    number   // exitPE × year-10 EPS
  buybackCAGR:  number
}

export function nvrInputs(model: NvrModelConfig, grossMargin = model.scenarios.base.grossMargin): NvrInputs {
  return {
    grossMargin,
    revGrowth:     model.revGrowth,
    wacc:          model.waccDefault,
    termG:         model.termGrowth,
    buybackPE:     model.buybackPE,
    fcfConversion: model.fcfConversion,
  }
}

export function runNvrDCF(model: NvrModelConfig, inp: NvrInputs): NvrResult {
  const { grossMargin, revGrowth, wacc, termG, buybackPE, fcfConversion } = inp
  const { currentPrice, sharesOut } = model

  const rows: NvrRow[] = []
  let shares = sharesOut

  for (let t = 1; t <= 10; t++) {
    const growth   = Math.pow(1 + revGrowth, t)
    const rev      = model.baseRevenue * growth
    const gross    = rev * grossMargin
    const sga      = model.baseSga * growth
    const mortgage = model.baseMortgage * growth
    const ebit     = gross - sga + mortgage
    const ni       = ebit * (1 - model.taxRate)
    const fcf      = ni * fcfConversion

    const sharesStart   = shares
    const eps           = ni / sharesStart
    const buybackPrice  = buybackPE * eps
    const sharesRetired = buybackPrice > 0 ? fcf / buybackPrice : 0
    shares = sharesStart - sharesRetired

    rows.push({
      year: model.baseYear + t, rev, gross, sga, mortgage, ebit, ni, fcf,
      pvFcf: fcf / Math.pow(1 + wacc, t),
      sharesStart, eps, buybackPrice, sharesRetired, sharesEnd: shares,
    })
  }

  const last     = rows[9]
  const gordon   = (1 + termG) / (wacc - termG)
  const pvTv     = last.fcf * gordon / Math.pow(1 + wacc, 10)
  const sumPvFcf = rows.reduce((s, r) => s + r.pvFcf, 0)
  const ev       = sumPvFcf + pvTv
  const equity   = ev + model.netCash
  const holder   = holderValue({
    equity, wacc, endingShares: last.sharesEnd,
    buybacks: rows.map(r => (r.sharesRetired > 0 ? r.fcf : 0)),
  })
  const perShare = holder.perShare

  const cagr = (end: number) =>
    end > 0 && currentPrice > 0 ? Math.pow(end / currentPrice, 0.1) - 1 : 0
  const exitPrice = model.exitPE * last.eps

  return {
    rows, sumPvFcf, pvTv, ev, equity, perShare, holder, gordon,
    tvWeight:    ev > 0 ? pvTv / ev : 0,
    updown:      (perShare / currentPrice - 1) * 100,
    impliedCAGR: cagr(perShare * Math.pow(1 + wacc, 10)),
    exitPrice,
    buybackCAGR: cagr(exitPrice),
  }
}

// Highest price today at which the DCF still returns `hurdle` a year.
export function nvrPriceForReturn(perShare: number, wacc: number, hurdle: number): number {
  return perShare * Math.pow((1 + wacc) / (1 + hurdle), 10)
}
