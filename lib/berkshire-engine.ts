// ─────────────────────────────────────────────────────────────────
//  berkshire-engine.ts  —  Pure calculation, no React.
//
//  Per forecast year t (12 months from the Sep 30 base date):
//    opening book   = operating book + cash
//    earnings (ΔBV) = opBook × bookReturn + cash × cashYield
//                     (base/bull: cash is folded into opBook)
//    hurdle charge  = r × opening book
//    excess return  = earnings − hurdle charge
//    PV excess      = excess / (1+r)^t
//
//    Value = Book₀ + Σ PV excess (t = 1..N)   ≡ PV(Book_N)
//  No terminal value: after year N Berkshire is worth its book.
//  Shares are held flat (no dividends; buybacks ignored).
// ─────────────────────────────────────────────────────────────────

import type { BerkshireModelConfig, BerkshireScenario } from "./berkshire-models"

export interface BerkshireRow {
  t:          number
  year:       number   // fiscal label: 12 months ending Sep 30 of this year
  openBook:   number   // $B
  openCash:   number   // $B (0 when cash is deployed)
  roe:        number   // blended return on opening book
  earnings:   number   // $B increase in book
  hurdle:     number   // $B r × opening book
  excess:     number   // $B earnings − hurdle
  pvExcess:   number   // $B
  closeBook:  number   // $B
  closeBvps:  number   // $/B share
}

export interface BerkshireResult {
  rows:          BerkshireRow[]
  book0:         number   // $B
  bvps0:         number   // $/B share
  sumPvExcess:   number   // $B
  equity:        number   // $B intrinsic value
  pvBookN:       number   // $B check: PV of year-N book (≡ equity)
  perShare:      number   // $/B share  ← headline
  bookN:         number   // $B
  bvpsN:         number   // $/B share
  blendedCagr:   number   // book CAGR over the horizon
  impliedPB:     number   // intrinsic value / book today
  marketPB:      number   // price / book today
  updown:        number   // % vs current price
  impliedCAGR:   number   // 10-yr CAGR off current price (house formula)
}

export function runBerkshireDCF(
  model:   BerkshireModelConfig,
  sc:      BerkshireScenario,
  wacc:    number,
  horizon: number,
  bookReturnOverride?: number,
): BerkshireResult {
  const { book0, cash0, sharesOutB, cashYield, currentPrice, baseYear } = model
  const A = model.scenarios[sc]
  const bookReturn = bookReturnOverride ?? A.bookReturn

  let opBook = A.cashDeployed ? book0 : book0 - cash0
  let cash   = A.cashDeployed ? 0 : cash0

  const rows: BerkshireRow[] = []
  let sumPvExcess = 0

  for (let t = 1; t <= horizon; t++) {
    const openBook = opBook + cash
    const opEarn   = opBook * bookReturn
    const cashEarn = cash * cashYield
    const earnings = opEarn + cashEarn
    const hurdle   = openBook * wacc
    const excess   = earnings - hurdle
    const pvExcess = excess / Math.pow(1 + wacc, t)
    sumPvExcess += pvExcess

    opBook += opEarn
    cash   += cashEarn
    const closeBook = opBook + cash

    rows.push({
      t, year: baseYear + t,
      openBook, openCash: cash - cashEarn,
      roe: openBook > 0 ? earnings / openBook : 0,
      earnings, hurdle, excess, pvExcess,
      closeBook, closeBvps: closeBook / sharesOutB,
    })
  }

  const bookN    = opBook + cash
  const equity   = book0 + sumPvExcess
  const pvBookN  = bookN / Math.pow(1 + wacc, horizon)
  const perShare = equity / sharesOutB
  const bvps0    = book0 / sharesOutB

  const fvYear10    = perShare * Math.pow(1 + wacc, 10)
  const impliedCAGR = perShare > 0 && currentPrice > 0
    ? Math.pow(fvYear10 / currentPrice, 0.1) - 1
    : 0

  return {
    rows, book0, bvps0, sumPvExcess, equity, pvBookN, perShare,
    bookN, bvpsN: bookN / sharesOutB,
    blendedCagr: Math.pow(bookN / book0, 1 / horizon) - 1,
    impliedPB:   perShare / bvps0,
    marketPB:    currentPrice / bvps0,
    updown:      (perShare / currentPrice - 1) * 100,
    impliedCAGR,
  }
}

export interface BerkshireSensResult {
  waccs:   number[]
  returns: number[]
  grid:    number[][]   // [bookReturn row][wacc col] → per-share value
}

export function buildBerkshireSensitivity(
  model:   BerkshireModelConfig,
  sc:      BerkshireScenario,
  horizon: number,
): BerkshireSensResult {
  const waccs   = [0.08, 0.09, 0.10, 0.11, 0.12]
  const returns = [0.10, 0.12, 0.15, 0.18, 0.20]
  const grid    = returns.map(br =>
    waccs.map(w => Math.round(runBerkshireDCF(model, sc, w, horizon, br).perShare)),
  )
  return { waccs, returns, grid }
}

/** Book-value-per-share CAGR between two history years. */
export function historyCagr(model: BerkshireModelConfig, from: number, to: number): number {
  const a = model.bookHistory.find(h => h.year === from)
  const b = model.bookHistory.find(h => h.year === to)
  if (!a || !b || to <= from) return 0
  return Math.pow(b.bvps / a.bvps, 1 / (to - from)) - 1
}
