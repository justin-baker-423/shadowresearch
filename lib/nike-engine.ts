// ─────────────────────────────────────────────────────────────────
//  nike-engine.ts  —  Two-segment DCF engine for Nike Inc.
//
//  Architecture differs from standard dcf-engine.ts:
//    • Revenue split: Ex-China + China (separate growth trajectories)
//    • Explicit FCF bridge: NOPAT + D&A − CapEx ± Working Capital
//    • Capital return waterfall: FCF → Dividends → Buyback capacity
//    • Phase labels: Turnaround (FY26-27) · Recovery (FY28-29) · Compounding (FY30+)
//    • Buybacks, and the year-10 share price, use the exit P/E (exit-value.ts)
// ─────────────────────────────────────────────────────────────────

import type { NikeModelConfig, NikeScenarioConfig } from "./nike-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export type NikeScenario = "bear" | "base" | "bull"

export type NikePhase = "Turnaround" | "Recovery" | "Compounding"

export interface NikeRow {
  year:             number
  phase:            NikePhase

  // Revenue
  exChinaRev:       number   // $B
  chinaRev:         number   // $B
  totalRev:         number   // $B

  // Margins
  grossMargin:      number   // fraction
  grossProfit:      number   // $B
  sga:              number   // $B
  ebit:             number   // $B
  ebitMargin:       number   // fraction

  // FCF bridge
  nopat:            number   // $B  (ebit × (1−taxRate))
  dna:              number   // $B
  capex:            number   // $B
  wcDelta:          number   // $B  (positive = cash source)
  fcf:              number   // $B

  // Capital return
  dps:              number   // $/share
  totalDiv:         number   // $B  (dps × shares at start of year)
  fcfAfterDiv:      number   // $B  (may be negative — covered by balance sheet)
  buybackCapacity:  number   // $B  (max(0, fcfAfterDiv))
  buybackPrice:     number   // $ (exit P/E × EPS, net cash included)
  sharesRetired:    number   // billions
  netCash:          number   // $B, year-end
  priceAtPE:   number   // year-end share price at the exit P/E
  shares:           number   // billions (end of year)
}

export interface NikeResult {
  rows:        NikeRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
}

export function runNikeDCF(
  model: NikeModelConfig,
  sc:    NikeScenario,
  wacc:  number,
  exitPE: number,
): NikeResult {
  const cfg: NikeScenarioConfig = model.scenarios[sc]
  const rows: NikeRow[] = []

  let shares  = model.sharesOut   // billions — tracks retirements each year
  let netCash = model.netCash     // falls when FCF does not cover the dividend

  for (let i = 0; i < 10; i++) {
    const year = 2026 + i

    // ── Revenue ──────────────────────────────────────────────────
    const exChinaRev = cfg.exChinaRev[i]
    const chinaRev   = cfg.chinaRev[i]
    const totalRev   = exChinaRev + chinaRev

    // ── P&L ──────────────────────────────────────────────────────
    const grossMargin = cfg.grossMargin[i]
    const grossProfit = totalRev * grossMargin
    const sga         = cfg.sga[i]
    const ebit        = grossProfit - sga
    const ebitMargin  = ebit / totalRev
    const nopat       = ebit * (1 - model.taxRate)

    // ── FCF bridge ───────────────────────────────────────────────
    const dna         = cfg.dna[i]
    const capex       = cfg.capex[i]
    const wcDelta     = cfg.wcDelta[i]
    const fcf         = nopat + dna - capex + wcDelta

    // ── Capital return ────────────────────────────────────────────
    const dps         = cfg.dps[i]
    const totalDiv    = dps * shares            // shares at start of year
    const fcfAfterDiv = fcf - totalDiv
    const buybackCapacity = Math.max(0, fcfAfterDiv)

    // Buybacks are priced at the exit P/E on this year's earnings
    const buybackPrice  = sharePrice(exitPE, nopat, netCash, shares)
    const sharesRetired = buybackCapacity / buybackPrice
    netCash += fcfAfterDiv - buybackCapacity
    shares   = Math.max(shares - sharesRetired, 0.001)

    // ── Phase ─────────────────────────────────────────────────────
    const phase: NikePhase =
      year <= 2027 ? "Turnaround" :
      year <= 2029 ? "Recovery"   : "Compounding"

    rows.push({
      year, phase,
      exChinaRev, chinaRev, totalRev,
      grossMargin, grossProfit, sga, ebit, ebitMargin,
      nopat, dna, capex, wcDelta, fcf,
      dps, totalDiv, fcfAfterDiv, buybackCapacity, buybackPrice, sharesRetired, shares, netCash,
      priceAtPE: sharePrice(exitPE, nopat, netCash, shares),
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice: model.currentPrice, sharesOut: model.sharesOut,
    firstEarnings: rows[0].nopat,
    lastEarnings:  rows[9].nopat,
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
