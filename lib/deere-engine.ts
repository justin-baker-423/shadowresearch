// ─────────────────────────────────────────────────────────────────
//  deere-engine.ts  —  Ag Cycle + Services Mix-Shift DCF engine
//
//  FCF proxy = Net Income (EO D&A $1,280M ≈ EO capex $1,358M;
//  FS lease originations are FS-funded and embedded in FS revenue
//  and consolidated net debt — NOT deducted separately).
//
//  Capital return waterfall (order of priority):
//    1. Interest expense  — already deducted from NI in P&L
//    2. Debt principal    — $2.8B consolidated net debt assumed
//                          refinanced at maturity (EO is ~net-cash;
//                          FS debt is self-funded by fin. receivables)
//    3. Dividends         — grow at scenario divGrowthRate
//    4. Buybacks          — scenario buybackRate, priced at the exit P/E
//    5. Earnings left over stay in cash
//
//  Value: dividends + (year-10 NI × exit P/E + retained cash) ÷ ending
//  shares (exit-value.ts). NI is after interest, so net debt is not
//  subtracted again.
// ─────────────────────────────────────────────────────────────────

import type { DeereModelConfig, Scenario } from "./deere-models"
import { gmFromSubPct } from "./deere-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

const RD_PCT        = 0.05  // R&D as % of equipment sales (FY2025A ≈4.5%, held at 5%)

export interface DeereDCFRow {
  year:             number
  equipRev:         number  // $B
  subRev:           number  // $B
  fsRev:            number  // $B
  otherRev:         number  // $B
  totalRev:         number  // $B
  subPct:           number  // subscription fraction of (equip+sub)
  gmPct:            number  // blended gross margin %
  grossProfit:      number  // $B
  rd:               number  // $B
  sga:              number  // $B
  interestExp:      number  // $B
  otherOpEx:        number  // $B
  preTaxIncome:     number  // $B
  netIncome:        number  // $B
  shares:           number  // diluted shares ($B)
  sharesBoughtBack: number  // shares retired this year ($B); 0 in Year 1
  eps:              number  // $/share
  divPerShare:      number  // $/share
  totalDiv:         number  // $B
  fcfSurplus:       number  // $B (NI − dividends; pays for buybacks, the rest is kept)
  buybackPrice:     number  // $/share
  buybackCost:      number  // $B
  netCash:          number  // $B retained since today, year-end
  priceAtPE:   number   // year-end share price at the exit P/E
}

export interface DeereDCFResult {
  rows:        DeereDCFRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
}

export function runDeereDCF(
  model:      DeereModelConfig,
  scenario:   Scenario,
  subPct10:   number,   // Year 10 subscription target (slider value)
  wacc:       number,
  exitPE:     number,
): DeereDCFResult {
  const s = model.scenarios[scenario]
  const rows: DeereDCFRow[] = []

  let equipRev    = model.y1EquipRev
  let fsRev       = model.y1FsRev
  let shares      = model.sharesOut
  let divPerShare = model.divPerShare
  let netCash     = 0

  for (let i = 0; i < 10; i++) {
    const year = model.baseYear + 1 + i  // FY2026 .. FY2035

    // Equipment revenue: Year 1 = guidance anchor; Years 2–10 grow at cycle rates
    if (i > 0) {
      equipRev = equipRev * (1 + s.equipGrowth[i - 1])
    }

    // Subscription % ramp: 5% at Year 1 → slider target at Year 9 → holds Year 10
    const subPct = 0.05 + Math.min(1, i / 8) * (subPct10 - 0.05)

    // Subscription revenue: subPct = sub / (equip + sub) → sub = equip × subPct/(1−subPct)
    const subRev = equipRev * subPct / (1 - subPct)

    // FS revenue grows smoothly at scenario-specific rate
    if (i > 0) {
      fsRev = fsRev * (1 + s.fsGrowthRate)
    }

    const otherRev    = model.y1OtherRev
    const totalRev    = equipRev + subRev + fsRev + otherRev

    // Gross margin: applied to total revenue; calibrated: 5%→36.7%, 14%→40.8%
    const gmPct       = gmFromSubPct(subPct)
    const grossProfit = totalRev * gmPct

    // Operating expenses (interest already captured here — priority 1 of waterfall)
    const rd          = equipRev * RD_PCT
    const sga         = equipRev * model.sgaPct[i]
    const interestExp = model.y1InterestExp * (fsRev / model.y1FsRev)
    const otherOpEx   = model.otherOpEx

    // Net income (after interest and tax — priorities 1 & 2 of waterfall already satisfied)
    const preTaxIncome = grossProfit - rd - sga - interestExp - otherOpEx
    const netIncome    = Math.max(0, preTaxIncome * (1 - model.taxRate))

    // Share count: capture shares before buyback to compute retirement
    // No buyback in Year 1 (Deere suspended buybacks at cycle trough, Q4 FY2025: $0)
    const sharesStart = shares
    if (i > 0) {
      shares = shares * (1 - s.buybackRate)
    }
    const sharesBoughtBack = sharesStart - shares  // $B; 0 in Year 1

    const eps = netIncome / shares

    // Dividends: grow at scenario rate from Year 2 (priority 3 of waterfall)
    if (i > 0) {
      divPerShare = divPerShare * (1 + s.divGrowthRate)
    }
    const totalDiv   = divPerShare * shares
    const fcfSurplus = netIncome - totalDiv

    // The scheduled reduction is bought at the exit P/E; the rest stays in cash
    const buybackPrice = sharePrice(exitPE, netIncome, netCash, sharesStart)
    const buybackCost  = sharesBoughtBack * buybackPrice
    netCash += fcfSurplus - buybackCost

    rows.push({
      year, equipRev, subRev, fsRev, otherRev, totalRev,
      subPct, gmPct, grossProfit, rd, sga, interestExp, otherOpEx,
      preTaxIncome, netIncome, shares, sharesBoughtBack, eps,
      divPerShare, totalDiv, fcfSurplus, buybackPrice, buybackCost, netCash,
      priceAtPE: sharePrice(exitPE, netIncome, netCash, shares),
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice: model.currentPrice, sharesOut: model.sharesOut,
    firstEarnings: rows[0].netIncome,
    lastEarnings:  rows[9].netIncome,
    endingShares:  shares,
    endingNetCash: netCash,
    dps:           rows.map(r => r.divPerShare),
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}

// ── Sensitivity grid: Sub% Year 10 (rows) × exit P/E (cols) → value ──
export const SENS_SUB_PCTS = [0.05, 0.08, 0.11, 0.14, 0.17, 0.20, 0.25]
export const SENS_EXIT_PES = [10, 12, 15, 18, 20]

export function buildDeereSensitivity(
  model:    DeereModelConfig,
  scenario: Scenario,
  wacc:     number,
): { subPcts: number[]; exitPEs: number[]; grid: number[][] } {
  const grid = SENS_SUB_PCTS.map(sp =>
    SENS_EXIT_PES.map(pe => Math.round(runDeereDCF(model, scenario, sp, wacc, pe).perShare))
  )
  return { subPcts: SENS_SUB_PCTS, exitPEs: SENS_EXIT_PES, grid }
}
