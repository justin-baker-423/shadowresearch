// ─────────────────────────────────────────────────────────────────
//  anthropic-engine.ts  —  Pure calculation, no React.
//
//  Revenue: firstRevenue in year 1 (2027), growing evenly to capRevenue
//  in year 10 (2036); then extGrowth for extYears (bull case only).
//
//  Each year (% of revenue):
//    serving  = rev × servingRate                (cost of revenue)
//    people   = rev × peopleRate                 (people, other R&D, SG&A)
//    NI_u     = rev × netMargin, or 0 in a breakeven year   (underlying)
//    EBIT_u   = NI_u / (1 − tax)
//    training = rev − serving − people − EBIT_u  (the plug, set BEFORE fees)
//    channel  = rev × channelPct(year)           (cloud marketplace fees)
//    EBIT     = EBIT_u − channel                 (fees come out of margin)
//    NI       = EBIT × (1 − tax)                 (symmetric: a loss year
//                                                 earns a tax shield, a
//                                                 stand-in for NOLs used later)
//    FCF      ≈ NI
//
//  channelPct = start through flatThrough, straight line to end by
//  endYear, end thereafter.
//
//  Value = an exit P/E (exit-value.ts) in the last year modeled:
//    price  = (exitPE × net income + net cash) ÷ fully diluted shares
//    net cash = today's net cash + every year's net income (≈ FCF).
//    Earnings leave out interest on that cash, so it is counted once.
//  Bear and base exit in 2036 (10 years). Bull holds through its growth
//  decade and exits in 2046 (20 years), so its return is a 20-year rate.
// ─────────────────────────────────────────────────────────────────

import type { AnthropicModelConfig, AnthropicScenario } from "./anthropic-models"
import { exitValue, type ExitValue } from "./exit-value"

export interface AnthropicRow {
  year:        number
  stage:       1 | 2         // 1 = 2027–36 build-out · 2 = growth decade (bull)
  rev:         number        // $B
  revGrowth:   number
  serving:     number        // $B serving compute (cost of revenue)
  people:      number        // $B people, other R&D, SG&A
  training:    number        // $B training / R&D compute (plug)
  trainingPct: number        // training / revenue
  compute:     number        // $B total compute (serving + training)
  gw:          number        // total compute ÷ $/GW-year
  ebitU:       number        // $B underlying operating profit (before channel fees)
  channel:     number        // $B cloud channel fees (in S,M&P)
  channelPct:  number        // channel / revenue
  ebit:        number        // $B operating profit after channel fees
  opM:         number
  ni:          number        // $B net income ≈ FCF
  netM:        number
  eps:         number        // $/share (fully diluted)
  netCash:     number        // $B, today's net cash plus net income to date
  breakeven:   boolean
}

export interface AnthropicResult {
  rows:          AnthropicRow[]
  stage1Growth:  number      // implied even growth 2027→2036
  exit:          ExitValue   // last-year P/E, price and per-share build-up
  netCashStart:  number      // $B today
  keptEarnings:  number      // $B net income added to cash by the exit
  perShare:      number      // $, exit price discounted at WACC ← headline
  updown:        number      // % vs current price
  impliedCAGR:   number      // yearly return to the exit (10 or 20 years)
  hurdlePrice:   number      // buy price that earns the hurdle
  moatCost:      number      // $/share today: profits forgone to extra training
  lastYear:      number
  channelCost:   number      // $/share today: channel fees, after tax (the margin given to the clouds)
}

/** Channel fee as % of total revenue in a given year. */
export function channelPctFor(model: AnthropicModelConfig, year: number, endOverride?: number): number {
  const { start, flatThrough, endYear } = model.channelFee
  const end = endOverride ?? model.channelFee.end
  if (year <= flatThrough) return start
  if (year >= endYear) return end
  return start + (end - start) * (year - flatThrough) / (endYear - flatThrough)
}

export function runAnthropicDCF(
  model:     AnthropicModelConfig,
  sc:        AnthropicScenario,
  wacc:      number,
  exitPE:    number,
  netMargin: number = model.netMarginDefault,
  extGrowthOverride?: number,
  channelEndOverride?: number,
): AnthropicResult {
  const { baseYear, baseRevenue, firstRevenue, capRevenue, servingRate, peopleRate,
          taxRate, usdPerGwYear, netDebt, sharesOut, currentPrice, hurdle } = model
  const A         = model.scenarios[sc]
  const extGrowth = extGrowthOverride ?? A.extGrowth

  const g1 = Math.pow(capRevenue / firstRevenue, 1 / 9) - 1

  const rows: AnthropicRow[] = []
  const nYears = 10 + A.extYears
  let prevRev = baseRevenue
  let rev = firstRevenue
  let netCash = -netDebt
  let channelKept = 0

  for (let i = 0; i < nYears; i++) {
    const year  = baseYear + 1 + i
    const stage = (i < 10 ? 1 : 2) as 1 | 2
    if (i > 0) rev = stage === 1 ? rev * (1 + g1) : rev * (1 + extGrowth)

    const breakeven = A.breakevenUntil > 0 && year <= A.breakevenUntil
    const niU      = breakeven ? 0 : rev * netMargin
    const ebitU    = niU / (1 - taxRate)
    const serving  = rev * servingRate
    const people   = rev * peopleRate
    const training = rev - serving - people - ebitU
    const compute  = serving + training
    const channelPct = channelPctFor(model, year, channelEndOverride)
    const channel  = rev * channelPct
    const ebit     = ebitU - channel
    const ni       = ebit * (1 - taxRate)
    netCash       += ni
    channelKept   += channel * (1 - taxRate)

    rows.push({
      year, stage, rev, revGrowth: rev / prevRev - 1,
      serving, people, training, trainingPct: training / rev,
      compute, gw: compute / usdPerGwYear,
      ebitU, channel, channelPct,
      ebit, opM: ebit / rev, ni, netM: ni / rev,
      eps: ni / sharesOut, netCash, breakeven,
    })
    prevRev = rev
  }

  const last    = rows[rows.length - 1]
  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    years:         nYears,
    firstEarnings: rows[0].ni,
    lastEarnings:  last.ni,
    endingShares:  sharesOut,
    endingNetCash: netCash,
  })
  // $B at the exit → $/share today
  const today = (x: number) => x / sharesOut / Math.pow(1 + wacc, nYears)

  return {
    rows, stage1Growth: g1, exit,
    netCashStart: -netDebt,
    keptEarnings: netCash + netDebt,
    perShare:     exit.perShare,
    updown:       exit.updown,
    impliedCAGR:  exit.impliedCAGR,
    hurdlePrice:  exit.exitPrice / Math.pow(1 + hurdle, nYears),
    moatCost:     today(rows.filter(r => r.breakeven).reduce((s, r) => s + r.rev * netMargin, 0)),
    lastYear:     last.year,
    channelCost:  today(channelKept + exitPE * last.channel * (1 - taxRate)),
  }
}

export interface AnthropicSensResult {
  pes:     number[]
  margins: number[]
  grid:    number[][]   // [margin row][exit P/E col] → yearly return
}

export function buildAnthropicSensitivity(
  model: AnthropicModelConfig,
  sc:    AnthropicScenario,
  extGrowth?: number,
  channelEnd?: number,
): AnthropicSensResult {
  const pes     = [15, 20, 25, 30, 35]
  const margins = [0.20, 0.237, 0.25, 0.30, 0.35]
  const grid    = margins.map(nm =>
    pes.map(pe => runAnthropicDCF(model, sc, model.waccDefault, pe, nm, extGrowth, channelEnd).impliedCAGR),
  )
  return { pes, margins, grid }
}

/** Bull-case growth-decade sensitivity (ANT.md §10C). */
export function buildAnthropicGrowthSens(
  model: AnthropicModelConfig,
  wacc:  number,
  exitPE: number,
  netMargin: number,
  channelEnd?: number,
): { growth: number; perShare: number; cagr: number }[] {
  return [0.05, 0.10, 0.15, 0.20].map(g => {
    const r = runAnthropicDCF(model, "bull", wacc, exitPE, netMargin, g, channelEnd)
    return { growth: g, perShare: r.perShare, cagr: r.impliedCAGR }
  })
}

/** Where the cloud fee lands in 2036: value per share across 2036 channel-fee levels. */
export function buildAnthropicChannelSens(
  model: AnthropicModelConfig,
  sc:    AnthropicScenario,
  wacc:  number,
  exitPE: number,
  netMargin: number,
  extGrowth?: number,
): { end: number; perShare: number; cagr: number; netM2036: number }[] {
  return [0, 0.05, 0.08, 0.14].map(end => {
    const r = runAnthropicDCF(model, sc, wacc, exitPE, netMargin, extGrowth, end)
    return { end, perShare: r.perShare, cagr: r.impliedCAGR, netM2036: r.rows[9].netM }
  })
}
