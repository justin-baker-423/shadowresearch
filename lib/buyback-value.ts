// ─────────────────────────────────────────────────────────────────
//  buyback-value.ts  —  Per-share value when a model buys back stock.
//
//  Cash spent on buybacks goes to the shareholders who sell. The ones who
//  stay get a bigger slice of what is left, so that cash comes out of the
//  equity value before it is divided by the smaller share count:
//
//    value / share = (equity − PV(buyback cash) − PV(total dividends))
//                      ÷ ending shares
//                    + PV(dividends received on one share)
//
//  Dividing the full equity value by the ending share count would count
//  the buyback cash twice: once as cash, and again as fewer shares.
// ─────────────────────────────────────────────────────────────────

export interface HolderValue {
  perShare:       number
  pvBuybacks:     number   // $B, PV of cash paid to selling shareholders
  pvDividends:    number   // $B, PV of all dividends paid
  pvDps:          number   // $/share, PV of dividends on one share held throughout
  holderEquity:   number   // $B, equity left for the ending shares
}

/** Cash flows are end-of-year: index 0 is discounted one year. */
const presentValue = (flows: number[], wacc: number) =>
  flows.reduce((s, x, i) => s + x / Math.pow(1 + wacc, i + 1), 0)

export function holderValue({ equity, wacc, endingShares, buybacks, totalDividends = [], dps = [] }: {
  equity:          number     // $B, full DCF equity value
  wacc:            number
  endingShares:    number     // billions
  buybacks:        number[]   // $B spent each year
  totalDividends?: number[]   // $B paid each year
  dps?:            number[]   // $/share paid each year
}): HolderValue {
  const pvBuybacks   = presentValue(buybacks, wacc)
  const pvDividends  = presentValue(totalDividends, wacc)
  const pvDps        = presentValue(dps, wacc)
  const holderEquity = equity - pvBuybacks - pvDividends
  return { perShare: holderEquity / endingShares + pvDps, pvBuybacks, pvDividends, pvDps, holderEquity }
}
