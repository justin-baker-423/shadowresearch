// ─────────────────────────────────────────────────────────────────
//  nvr-models.ts  —  Gross-margin-driven DCF for NVR, Inc. (NVR).
//
//  The brief:
//    • Revenue and SG&A both grow 4%/yr for 10 years, 3% terminal
//    • 20% homebuilding gross margin — a mid-cycle number, on the view
//      that the 22–26% margins of 2021–24 were boom over-earning
//    • 100% of free cash flow repurchases stock at 15× the model
//      year's EPS
//
//  Revenue and SG&A growing together holds the SG&A ratio flat, so
//  gross margin drives nearly everything. All three scenarios share the
//  same growth rate and differ ONLY in gross margin.
//
//  ── Baseline: trailing 12 months to Sep 30, 2026 ($M) ──────────────
//  (FY2025 − 9M 2025 + 9M 2026, from the Q4 2025 and Q3 2026 releases)
//    Homebuilding revenue ............ 10,094.3 − 7,459.1 + 6,463.9 = 9,099.1
//    Cost of sales ...................  7,953.4 − 5,856.8 + 5,235.8 = 7,332.5  (GM 19.4%)
//    SG&A ............................    599.7 −   457.0 +   442.7 =   585.4  (6.4%)
//    Mortgage banking pre-tax ........    152.0 −    94.9 +    87.5 =   144.7  (1.6%)
//    Tax rate ........................ 23.8%  (24.5% in 9M 2026)
//    Net income / diluted EPS ........ 1,047.2 / $361.76
//
//  ── Balance sheet, Sep 30, 2026 ─────────────────────────────────────
//    Cash ............ 1,091.3 homebuilding + 34.1 mortgage = $1,125.4M
//    Senior notes .... $907.7M   → net cash $217.7M
//    Diluted shares .. 2,644,276 outstanding + 120,265 option dilution
//                      (Q3 treasury-stock method) = 2.765M
//
//  ── Free cash flow = 88% of net income ──────────────────────────────
//    2017–25: (CFO $10.19B − capex $0.19B − SBC $0.63B) ÷ NI $10.69B = 88%.
//    Stock comp is deducted because CFO adds it back while NVR still pays
//    for it in new shares; without that deduction the ratio is ~94%.
//    Cross-check: growing 4% on ~$3.2B of operating capital (equity +
//    notes − cash) needs ~$130M a year, ~12% of net income.
//
//  Excluded: homebuilding "other income" ($75M TTM, mostly interest on
//  cash) and note interest ($27M). Net cash is added on the balance
//  sheet instead, so counting its income as well would double-count.
// ─────────────────────────────────────────────────────────────────

export type NvrScenario = "bear" | "base" | "bull"

export interface NvrModelConfig {
  slug:        string
  ticker:      string
  exchange:    string
  name:        string
  sector:      string
  description: string
  lastUpdated: string

  // ── base: TTM to Sep 30, 2026 ($B) ────────────────────────────
  baseLabel:    string
  baseYear:     number    // forecast year 1 = baseYear + 1
  baseRevenue:  number    // homebuilding revenue
  baseCogs:     number
  baseSga:      number
  baseMortgage: number    // mortgage banking pre-tax income
  baseEps:      number    // reported TTM diluted EPS
  netCash:      number
  sharesOut:    number    // billions, diluted

  // ── drivers ───────────────────────────────────────────────────
  revGrowth:     number   // revenue, SG&A and mortgage income all grow at this rate
  taxRate:       number
  fcfConversion: number   // FCF / net income, after stock comp and growth reinvestment
  buybackPE:     number   // repurchase price = buybackPE × model-year EPS
  exitPE:        number   // year-10 multiple, exit-multiple cross-check only

  // ── valuation ─────────────────────────────────────────────────
  termGrowth:   number
  waccDefault:  number
  currentPrice: number    // fallback, replaced by live quote at runtime

  scenarios:    Record<NvrScenario, { grossMargin: number; note: string }>
  grossMarginHistory: { label: string; pct: number }[]
  accentColor?: string
}

const NVR_MODEL: NvrModelConfig = {
  slug:        "nvr",
  ticker:      "NVR",
  exchange:    "NYSE",
  name:        "NVR, Inc.",
  sector:      "Homebuilding",
  description: "Gross-margin-driven DCF · 20% mid-cycle gross margin · revenue and SG&A both +4%/yr · 100% of FCF into buybacks at 15× earnings",
  lastUpdated: "December 2026",

  baseLabel:    "TTM Sep 30, 2026",
  baseYear:     2026,
  baseRevenue:  9.099148,
  baseCogs:     7.332469,
  baseSga:      0.585353,
  baseMortgage: 0.144707,
  baseEps:      361.76,
  netCash:      0.2177,
  sharesOut:    0.002764541,

  revGrowth:     0.04,
  taxRate:       0.24,
  fcfConversion: 0.88,
  buybackPE:     15,
  exitPE:        15,

  termGrowth:   0.03,
  waccDefault:  0.09,
  currentPrice: 4828.59,   // Dec 23, 2026 close

  accentColor:  "#2f9e8f",

  scenarios: {
    bear: { grossMargin: 0.18, note: "2009–20 average (18.3%); Q3 2026 was 18.3%" },
    base: { grossMargin: 0.20, note: "Mid-cycle; 2002–25 average is 20.4%" },
    bull: { grossMargin: 0.25, note: "Mid-20s of 2021–24 sustained for good" },
  },

  // Homebuilding gross margin, NVR 10-Ks; 9M26 from the Q3 2026 release
  grossMarginHistory: [
    ["2002", 23.7], ["2003", 24.7], ["2004", 25.7], ["2005", 27.8], ["2006", 22.1],
    ["2007", 16.3], ["2008", 12.6], ["2009", 18.5], ["2010", 18.2], ["2011", 17.1],
    ["2012", 17.5], ["2013", 17.2], ["2014", 18.4], ["2015", 18.7], ["2016", 17.5],
    ["2017", 19.2], ["2018", 18.7], ["2019", 19.0], ["2020", 19.0], ["2021", 22.3],
    ["2022", 25.8], ["2023", 24.3], ["2024", 23.7], ["2025", 21.2], ["9M26", 19.0],
  ].map(([label, pct]) => ({ label: label as string, pct: pct as number })),
}

export const NVR_MODELS: NvrModelConfig[] = [NVR_MODEL]

export function getNvrModel(slug: string): NvrModelConfig | undefined {
  return NVR_MODELS.find(m => m.slug === slug)
}
