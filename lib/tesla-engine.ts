// ─────────────────────────────────────────────────────────────────
//  tesla-engine.ts  —  Pure calculation functions for the
//  Tesla multi-segment DCF.  No React.
//
//  FCF per year is stored in the model config (pre-computed from
//  Excel). Earnings are EBIT (segment revenues × segment margins) after
//  tax. The value is a 2035 exit P/E (exit-value.ts):
//    2035 price = (exitPE × earnings + today's net cash + 2026–35 FCF)
//                 ÷ shares
//  Earnings exclude interest on the cash, so the cash is added once.
// ─────────────────────────────────────────────────────────────────

import type { TeslaModelConfig } from "./tesla-models"
import { exitValue, type ExitValue } from "./exit-value"

export interface TeslaRow {
  year:           number
  // Segment revenues ($B)
  coreAutoRev:    number
  energyRev:      number
  cybercabRev:    number
  fsdOemRev:      number
  fsdTeslaRev:    number
  pvnRev:         number
  totalRev:       number
  revGrowth:      number
  // Consolidated P&L (display)
  ebit:           number    // sum of segment EBITs ($B)
  ebitMargin:     number    // EBIT / totalRev
  nopat:          number    // EBIT after tax ($B), the earnings the exit P/E applies to
  // Cash flow
  fcf:            number    // pre-computed from Excel ($B)
  netCash:        number    // today's net cash plus FCF to date ($B)
}

export interface TeslaResult {
  rows:        TeslaRow[]
  exit:        ExitValue    // 2035 P/E, price and per-share build-up
  perShare:    number       // 2035 price discounted at WACC
  updown:      number       // % vs currentPrice
  impliedCAGR: number       // yearly return over 10 years
}

export function runTeslaDCF(
  model:  TeslaModelConfig,
  wacc:   number,
  exitPE: number,
): TeslaResult {
  const { segmentRevenue: seg, totalRevenue, fcfSchedule,
          ebitMargins: em, sharesOut, taxRate, currentPrice } = model

  // Derive base total revenue (implied FY2025) for first-year growth calc
  // FY2025 total ≈ Core Auto $97B + Energy $10B = $107B per Excel assumptions sheet
  const baseTotal = 107.0

  const rows: TeslaRow[] = []
  let netCash = model.netCash

  for (let i = 0; i < 10; i++) {
    const coreAutoRev    = seg.coreAuto[i]
    const energyRev      = seg.energy[i]
    const cybercabRev    = seg.cybercab[i]
    const fsdOemRev      = seg.fsdOem[i]
    const fsdTeslaRev    = seg.fsdTeslaOwners[i]
    const pvnRev         = seg.pvn[i]
    const totalRev       = totalRevenue[i]

    const prevTotal      = i === 0 ? baseTotal : totalRevenue[i - 1]
    const revGrowth      = (totalRev - prevTotal) / prevTotal

    // Consolidated EBIT from segment revenues × constant EBIT margins
    const ebit =
      coreAutoRev    * em.coreAuto       +
      energyRev      * em.energy         +
      cybercabRev    * em.cybercab       +
      fsdOemRev      * em.fsdOem         +
      fsdTeslaRev    * em.fsdTeslaOwners +
      pvnRev         * em.pvn

    const fcf   = fcfSchedule[i]
    netCash += fcf

    rows.push({
      year: 2026 + i,
      coreAutoRev, energyRev, cybercabRev, fsdOemRev, fsdTeslaRev, pvnRev,
      totalRev, revGrowth, ebit,
      ebitMargin: totalRev > 0 ? ebit / totalRev : 0,
      nopat: ebit * (1 - taxRate), fcf, netCash,
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].nopat,
    lastEarnings:  rows[9].nopat,
    endingShares:  sharesOut,
    endingNetCash: netCash,
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}

export interface TeslaSensResult {
  waccs: number[]
  pes:   number[]
  grid:  number[][]   // [exit P/E row][wacc col] → value per share today
  cagrs: number[]     // yearly return for each exit P/E (WACC does not change it)
}

export function buildTeslaSensitivity(model: TeslaModelConfig): TeslaSensResult {
  const waccs  = [0.08, 0.09, 0.10, 0.11, 0.12]
  const pes    = [15, 20, 25, 30, 35]
  const grid   = pes.map(pe => waccs.map(w => Math.round(runTeslaDCF(model, w, pe).perShare)))
  const cagrs  = pes.map(pe => runTeslaDCF(model, model.waccDefault, pe).impliedCAGR)
  return { waccs, pes, grid, cagrs }
}
