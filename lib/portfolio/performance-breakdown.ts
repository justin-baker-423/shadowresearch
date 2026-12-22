// Yearly return of the combined Schwab Roth and Robinhood accounts, split into
// earnings growth and valuation. Static: rebuild from the fact table when a year closes.
//
// Method: earnings are shares held x trailing 12-month GAAP EPS, interpolated between
// quarter-ends, so only growth while a position was held counts. Return is Modified Dietz.
//   growth    = change in earnings x average P/E, over Dietz capital
//   valuation = change in P/E x average earnings, over Dietz capital
// 2021 and 2022 have no split because profits and losses nearly cancelled out.
// 2026 uses prices on Dec 21, 2026 and consensus EPS for the last quarter.

export interface PerformanceYear {
  year: number
  estimate: boolean
  /** Percent. */
  totalReturn: number
  /** Points of return from individual stocks. The rest is ETFs, dividends and other. */
  stocks: number
  split: {
    growth: number
    valuation: number
    earningsGrowth: number
    /** Without Meta's one-time items, for the years they affect. */
    earningsGrowthExMeta?: number
    peStart: number
    peEnd: number
  } | null
  /** Largest gains, then largest losses, by dollars. Percent price change while held. */
  movers: [name: string, priceChange: number][]
}

export const PERFORMANCE_YEARS: PerformanceYear[] = [
  {
    year: 2021, estimate: false, totalReturn: -0.16, stocks: 6.92,
    split: null,
    movers: [['Snowflake', 33.58], ['AMD', 37.2], ['Microsoft', 15.37], ['Lemonade', -41.56], ['Nu', -5.16]],
  },
  {
    year: 2022, estimate: false, totalReturn: -47.04, stocks: -34.38,
    split: null,
    movers: [['Coinbase', 69.61], ['Nvidia', 16.72], ['TSMC', 0.13], ['Meta', -46.99], ['Alphabet', -35.33]],
  },
  {
    year: 2023, estimate: false, totalReturn: 63.25, stocks: 55.9,
    split: { growth: 77.87, valuation: -21.96, earningsGrowth: 105.81, peStart: 67.1, peEnd: 55.2 },
    movers: [['Meta', 194.13], ['Alphabet', 58.32], ['Tesla', 101.72], ['VF Corp', -13.8], ['Diageo', -4.28]],
  },
  {
    year: 2024, estimate: false, totalReturn: 40.19, stocks: 38.2,
    split: { growth: 33.0, valuation: 5.2, earningsGrowth: 30.53, peStart: 39.5, peEnd: 41.2 },
    movers: [['Tesla', 97.19], ['Meta', 59.69], ['TSMC', 89.89], ['Nike', -13.33], ['Celsius', -22.88]],
  },
  {
    year: 2025, estimate: false, totalReturn: 28.74, stocks: 27.96,
    split: { growth: -2.99, valuation: 30.96, earningsGrowth: -2.27, earningsGrowthExMeta: 7.19, peStart: 36.7, peEnd: 46.6 },
    movers: [['TSMC', 70.85], ['Meta', 17.04], ['Snowflake', 42.06], ['Nike', -12.36], ['Coinbase', -8.92]],
  },
  {
    year: 2026, estimate: true, totalReturn: 7.12, stocks: 5.91,
    split: { growth: 31.87, valuation: -25.96, earningsGrowth: 27.76, earningsGrowthExMeta: 20.23, peStart: 39.9, peEnd: 32.7 },
    movers: [['Meta', 14.71], ['TSMC', 14.42], ['Snowflake', 35.36], ['Celsius', -25.6], ['Lemonade', -32.74]],
  },
]
