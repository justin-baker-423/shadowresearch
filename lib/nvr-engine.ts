// ─────────────────────────────────────────────────────────────────
//  nvr-engine.ts  —  Pure calculation, no React.
//
//  Gross profit = rev × gross margin
//  EBIT         = gross profit − SG&A + mortgage banking income
//  Net income   = EBIT × (1 − tax)        [net cash is small, so ≈ NOPAT]
//  FCF          = net income × fcfConversion
//
//  EPS(t)       = net income ÷ beginning-of-year shares
//  Buybacks       100% of FCF at the exit P/E × EPS, net cash included
//  Value          year-10 net income × exit P/E + net cash, ÷ ending shares
//                 (exit-value.ts)
// ─────────────────────────────────────────────────────────────────

import type { NvrModelConfig } from "./nvr-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export interface NvrInputs {
  grossMargin:   number
  revGrowth:     number
  wacc:          number
  exitPE:        number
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
  sharesStart:   number   // billions
  eps:           number   // $
  buybackPrice:  number   // $
  sharesRetired: number   // billions
  sharesEnd:     number   // billions
  priceAtPE:   number   // year-end share price at the exit P/E
}

export interface NvrResult {
  rows:        NvrRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
}

export function nvrInputs(model: NvrModelConfig, grossMargin = model.scenarios.base.grossMargin): NvrInputs {
  return {
    grossMargin,
    revGrowth:     model.revGrowth,
    wacc:          model.waccDefault,
    exitPE:        model.exitPE,
    fcfConversion: model.fcfConversion,
  }
}

export function runNvrDCF(model: NvrModelConfig, inp: NvrInputs): NvrResult {
  const { grossMargin, revGrowth, wacc, exitPE, fcfConversion } = inp
  const { currentPrice, sharesOut, netCash } = model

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
    const buybackPrice  = sharePrice(exitPE, ni, netCash, sharesStart)
    const sharesRetired = buybackPrice > 0 ? fcf / buybackPrice : 0
    shares = sharesStart - sharesRetired

    rows.push({
      year: model.baseYear + t, rev, gross, sga, mortgage, ebit, ni, fcf,
      priceAtPE: sharePrice(exitPE, ni, netCash, shares),
      sharesStart, eps, buybackPrice, sharesRetired, sharesEnd: shares,
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].ni,
    lastEarnings:  rows[9].ni,
    endingShares:  shares,
    endingNetCash: netCash,
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}

// Highest price today that still returns `hurdle` a year.
export function nvrPriceForReturn(exitPrice: number, hurdle: number): number {
  return exitPrice / Math.pow(1 + hurdle, 10)
}
