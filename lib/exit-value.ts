// ─────────────────────────────────────────────────────────────────
//  exit-value.ts  —  Returns from a year-10 exit P/E.
//
//  One multiple does two jobs, so a model cannot contradict itself:
//    1. It prices the shares each year, which sets what buybacks cost.
//    2. It prices them in year 10, which sets what the holder ends up with.
//
//    price(t)   = (exitPE × earnings(t) + net cash(t)) ÷ shares(t)
//    return     = the yearly rate that turns today's price into the
//                 dividends received plus the year-10 price
//    value now  = dividends and year-10 price, discounted at WACC
//
//  Every dollar of cash is counted once: it buys back shares, is paid as a
//  dividend, or stays in net cash. Net cash is only carried where earnings
//  are before interest, or where cash is left after dividends and buybacks.
// ─────────────────────────────────────────────────────────────────

export const STANDARD_EXIT_PE = 25   // wide-moat businesses
export const CYCLICAL_EXIT_PE = 15   // cyclical or no-moat businesses

export interface ExitValue {
  exitPE:      number
  exitPrice:   number   // $/share at the end of the last year
  years:       number   // years until the exit, 10 unless a case holds longer
  exitEps:     number   // year-10 earnings ÷ ending shares
  exitCashPerShare: number   // year-10 net cash ÷ ending shares
  endingShares: number  // billions
  pvExit:      number   // $/share, exit price discounted at WACC
  pvDps:       number   // $/share, dividends discounted at WACC
  perShare:    number   // value today: pvExit + pvDps
  updown:      number   // % vs current price
  impliedCAGR: number   // yearly return at today's price, dividends included
  currentPE:   number   // today's price ÷ year-1 model EPS
  divYield:    number   // year-1 dividend ÷ today's price; already inside impliedCAGR
}

export function sharePrice(pe: number, earnings: number, netCash: number, shares: number): number {
  return (pe * earnings + netCash) / shares
}

/** Rate at which the dividends and the exit price are worth today's price. */
function yearlyReturn(price: number, dps: number[], exitPrice: number, years: number): number {
  if (!(price > 0) || !(exitPrice > 0)) return -1
  const value = (r: number) =>
    dps.reduce((s, d, i) => s + d / Math.pow(1 + r, i + 1), 0) + exitPrice / Math.pow(1 + r, years)
  let lo = -0.99, hi = 10
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2
    if (value(mid) > price) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export function exitValue({ exitPE, wacc, currentPrice, firstEarnings, sharesOut, lastEarnings, endingShares, endingNetCash = 0, dps = [], years = 10 }: {
  exitPE:         number
  wacc:           number
  currentPrice:   number
  firstEarnings:  number     // $B, year 1
  sharesOut:      number     // billions, today
  lastEarnings:   number     // $B, year 10
  endingShares:   number     // billions, end of year 10
  endingNetCash?: number     // $B
  dps?:           number[]   // $/share paid each year
  years?:         number     // years until the exit
}): ExitValue {
  const exitPrice = sharePrice(exitPE, lastEarnings, endingNetCash, endingShares)
  const pvExit    = exitPrice / Math.pow(1 + wacc, years)
  const pvDps     = dps.reduce((s, d, i) => s + d / Math.pow(1 + wacc, i + 1), 0)
  const perShare  = pvExit + pvDps
  return {
    exitPE, exitPrice, years, endingShares, pvExit, pvDps, perShare,
    exitEps:          lastEarnings / endingShares,
    exitCashPerShare: endingNetCash / endingShares,
    updown:           (perShare / currentPrice - 1) * 100,
    impliedCAGR:      yearlyReturn(currentPrice, dps, exitPrice, years),
    currentPE:        currentPrice / (firstEarnings / sharesOut),
    divYield:         (dps[0] ?? 0) / currentPrice,
  }
}
