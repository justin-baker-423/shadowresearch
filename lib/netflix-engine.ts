// ─────────────────────────────────────────────────────────────────
//  netflix-engine.ts  —  Content-Amortization DCF engine (spend-anchored).
//
//  Core idea: content amortization (the bulk of COGS) tracks cash content
//  SPEND at management's guided ratio. Spend is anchored to the $20B FY2026
//  guidance, then grows a fixed spread BELOW revenue — so amortization
//  compounds slower than revenue → gross- and operating-margin expansion.
//
//    spend(2026)     = content2026Spend                 ($20B guidance)
//    spend(t>2026)   = spend(t−1) · (1 + revGrowth + contentSpendGrowthSpread)
//    amort(t)        = spend(t) / contentSpendRatio      (ratio ≈ 1.1×)
//    ContentAsset(t) = ContentAsset(t−1) + spend(t) − amort(t)
//
//  (The earlier title-level cohort convolution under-counted near-term
//  amortization — wrongly showing it fall below the prior year — so the
//  model anchors to the guided spend/amort ratio instead. The disclosed
//  accelerated curve is retained as reference in the Content tab only.)
//
//    COGS(t)         = amort(t) + nonContentCOGS(t)
//    nonContentCOGS  grows at a fixed rate (base/bull) or a spread vs revenue (bear)
//    Marketing / Tech&Dev / G&A held flat as % of revenue (FY2025)
//
//    EBIT  = Revenue − COGS − Marketing − Tech&Dev − G&A
//    NOPAT = EBIT × (1 − tax)
//
//  Classical UFCF (content amort add-back nets cash additions to the drain):
//    FCF = NOPAT + otherD&A − (spend − amort) − capex
//
//  SBC is treated as a real (cash-equivalent) cost — already inside EBIT,
//  not added back. Working capital assumed neutral (streaming deferred
//  revenue ≈ offsets). WBD acquisition excluded.
//
//  Capital allocation (cash-floor buybacks): a cash balance is tracked
//  year-by-year, building by levered FCF (UFCF − after-tax net interest).
//  Netflix holds 2 months of revenue (rev ÷ 6) as cash; ALL cash above
//  that floor sweeps into repurchases at the exit P/E × that year's EPS.
//
//  Value: year-10 net income × exit P/E ÷ ending shares (exit-value.ts).
//  Net income is after interest, so net debt is not subtracted again, and
//  the cash floor is treated as operating cash and not added.
// ─────────────────────────────────────────────────────────────────

import type { NetflixModelConfig, Scenario } from "./netflix-models"
import { exitValue, sharePrice, type ExitValue } from "./exit-value"

export interface NetflixDCFRow {
  year:            number
  rev:             number
  revGrowth:       number
  contentAmort:    number   // content amortization this year (= spend / ratio)
  amortYoY:        number   // YoY growth in content amortization
  nonContentCOGS:  number
  cogs:            number
  grossProfit:     number
  grossMargin:     number
  marketing:       number
  techDev:         number
  ga:              number
  ebit:            number
  ebitMargin:      number
  nopat:           number
  netIncome:       number   // (EBIT − net interest) × (1 − tax) — for buyback P/E
  eps:             number   // netIncome / beginning shares
  contentSpend:    number   // cash additions to content this year (= multiple × amort)
  spendToAmort:    number   // contentSpend / contentAmort
  contentAsset:    number   // end-of-period library balance
  capex:           number
  otherDA:         number
  fcf:             number
  fcfM:            number
  priceAtPE:   number   // year-end share price at the exit P/E
  leveredFCF:      number   // UFCF − after-tax net interest (cash that lands on the balance sheet)
  cashTarget:      number   // 2 months of revenue held as cash
  cashEnd:         number   // cash & equivalents at END of period
  buyback:         number   // $ swept into repurchases (cash above the floor)
  sharesBought:    number   // shares retired this year ($B)
  shares:          number   // diluted shares at END of period ($B)
}

export interface NetflixDCFResult {
  rows:        NetflixDCFRow[]
  exit:        ExitValue   // year-10 P/E, price and per-share build-up
  perShare:    number   // dividends and exit price discounted at WACC
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return over 10 years, dividends included
}

export function runNetflixDCF(
  model: NetflixModelConfig,
  sc:    Scenario,
  wacc:  number,
  exitPE: number,
): NetflixDCFResult {
  const {
    baseRevenue, sharesOut, currentPrice, taxRate,
    contentAssetBase, content2026Spend, contentSpendRatio, contentAmortBase,
    nonContentCOGSBase,
    marketingPct, techDevPct, gaPct, capexBase, otherDABase,
    cashBase, cashMonthsTarget, netInterestBase,
  } = model
  const {
    revGrowth, contentSpendGrowthSpread,
    nonContentCOGSGrowth, nonContentCOGSGrowthSpread,
  } = model.scenarios[sc]

  let rev          = baseRevenue
  let contentAsset = contentAssetBase
  let nonContentCOGS = nonContentCOGSBase
  let capex        = capexBase
  let otherDA      = otherDABase
  let shares       = sharesOut
  let cash         = cashBase
  let contentSpend = content2026Spend   // FY2026 anchored to management's $20B guidance
  let prevAmort    = contentAmortBase   // FY2025A amortization — for YoY growth
  const rows: NetflixDCFRow[] = []

  for (let i = 0; i < 10; i++) {
    rev = rev * (1 + revGrowth[i])

    // ── Spend-anchored content amortization ─────────────────────
    // FY2026 spend is the $20B guidance anchor; thereafter it grows at
    // (revGrowth + spread). Amortization tracks the guided steady-state
    // ratio, so amort always rises with spend (never the false decline of
    // the old cohort convolution).
    if (i > 0) contentSpend = contentSpend * (1 + revGrowth[i] + contentSpendGrowthSpread)
    const contentAmort = contentSpend / contentSpendRatio
    const amortYoY     = contentAmort / prevAmort - 1
    prevAmort          = contentAmort
    contentAsset       = contentAsset + contentSpend - contentAmort

    // Non-content COGS compounds at a fixed rate (base/bull) or a spread
    // vs revenue growth (bear: 2pp below revenue)
    const nccGrowth = nonContentCOGSGrowthSpread !== undefined
      ? revGrowth[i] + nonContentCOGSGrowthSpread
      : (nonContentCOGSGrowth ?? 0)
    nonContentCOGS = nonContentCOGS * (1 + nccGrowth)
    const cogs        = contentAmort + nonContentCOGS
    const grossProfit = rev - cogs

    // Opex held flat as % of revenue
    const marketing = rev * marketingPct
    const techDev   = rev * techDevPct
    const ga        = rev * gaPct

    const ebit  = grossProfit - marketing - techDev - ga
    const nopat = ebit * (1 - taxRate)

    // Net income (levered) — drives EPS, the buyback price and the exit price.
    // Net interest held flat; the DCF's FCF itself stays unlevered.
    const netIncome = (ebit - netInterestBase) * (1 - taxRate)
    const eps       = netIncome / shares

    // Capex and other D&A scale with revenue
    capex   = capex   * (1 + revGrowth[i])
    otherDA = otherDA * (1 + revGrowth[i])

    // Classical UFCF — content amort add-back nets cash additions to the drain
    const fcf = nopat + otherDA - (contentSpend - contentAmort) - capex

    // Cash-floor buybacks: cash builds by levered FCF (UFCF less after-tax
    // net interest), Netflix holds 2 months of revenue, and ALL cash above
    // that floor sweeps into repurchases at the exit P/E × EPS.
    const leveredFCF   = fcf - netInterestBase * (1 - taxRate)
    const cashTarget   = rev * (cashMonthsTarget / 12)
    const cashAvail    = cash + leveredFCF
    const buyback      = Math.max(0, cashAvail - cashTarget)
    cash               = cashAvail - buyback   // = min(cashAvail, cashTarget)
    const buybackPrice = exitPE * eps
    const sharesBought = buybackPrice > 0 ? buyback / buybackPrice : 0
    shares = shares - sharesBought

    rows.push({
      year:           2026 + i,
      rev,
      revGrowth:      revGrowth[i],
      contentAmort,
      amortYoY,
      nonContentCOGS,
      cogs,
      grossProfit,
      grossMargin:    grossProfit / rev,
      marketing,
      techDev,
      ga,
      ebit,
      ebitMargin:     ebit / rev,
      nopat,
      netIncome,
      eps,
      contentSpend,
      spendToAmort:   contentSpend / contentAmort,
      contentAsset,
      capex,
      otherDA,
      fcf,
      fcfM:           fcf / rev,
      priceAtPE:      sharePrice(exitPE, netIncome, 0, shares),
      leveredFCF,
      cashTarget,
      cashEnd:        cash,
      buyback,
      sharesBought,
      shares,
    })
  }

  const exit = exitValue({
    exitPE, wacc, currentPrice, sharesOut,
    firstEarnings: rows[0].netIncome,
    lastEarnings:  rows[9].netIncome,
    endingShares:  shares,
  })

  return {
    rows, exit,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
  }
}
