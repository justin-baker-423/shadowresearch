// ─────────────────────────────────────────────────────────────────
//  lemonade-models.ts  —  IFP-driven model for Lemonade, Inc.
//
//  Rebuilt January 2, 2027. The old version grew one cost line from
//  $415M to $571M while premium grew 7.5×, so costs fell to 6.8% of
//  premium. Costs are now built from what drives them:
//    1. Marketing = premium won ÷ premium won per $1 of marketing
//    2. Premium taxes and agent commissions = % of premium kept
//    3. Card and payment fees = % of premium
//    4. Policy staff, data and services = dollars, growing each year
//    5. Overhead (technology, G&A, fixed marketing) = dollars, growing
//  Claims rise over time because savings are shared with customers.
//
//  Ten forecast years, 2027–2036, from a 2026 base (nine months
//  reported, Q4 at the company's guidance). Value = 25× exit P/E on
//  2036 net income. All money in $B.
// ─────────────────────────────────────────────────────────────────

import { STANDARD_EXIT_PE } from "./exit-value"

export interface LemonadeModelConfig {
  slug:        string
  ticker:      string
  exchange:    string
  name:        string
  sector:      string
  description: string
  lastUpdated: string
  engine:      "lemonade-ifp"
  currency:    "USD"
  accentColor?: string

  currentPrice: number       // fallback; replaced at runtime
  waccDefault:  number
  exitPE:       number       // P/E in the last year, on net income

  // ── Base year (2026E) ─────────────────────────────────────────
  baseYear:       number
  baseIfp:        number     // in-force premium at year-end
  sharesOut:      number     // billions, year-end
  baseBookEquity: number     // last reported stockholders' equity
  baseOverhead:   number     // technology, G&A and fixed marketing
  basePolicyOps:  number     // policy staff, data and services

  // ── Growth ────────────────────────────────────────────────────
  ifpGrowth:      number[]   // 10 values
  earnedRatio:    number     // gross earned premium ÷ average IFP

  // ── Marketing ─────────────────────────────────────────────────
  premiumPerDollar: number   // new premium won per $1 of growth spending
  retention:        number   // share of premium kept each year
  financingCost:    number[] // interest on General Catalyst funding

  // ── Costs of selling and running policies ─────────────────────
  taxAndCommissionRate: number   // % of gross earned premium, before reinsurers' share
  paymentFeeStart:      number   // % of gross earned premium, first year
  paymentFeeEnd:        number   // same, last year
  policyOpsGrowth:      number
  overheadGrowth:       number

  // ── Claims and reinsurance ────────────────────────────────────
  lossRatioStart:   number   // net claims ÷ net earned premium, first year
  lossRatioDefault: number   // same, last year
  cessionStart:     number   // share of premium passed to reinsurers, first year
  cessionEnd:       number
  cedingCommission: number   // paid by reinsurers, % of premium passed on

  // ── Other income, tax, shares ─────────────────────────────────
  investmentIncomeRate: number   // % of gross earned premium
  sideIncomeRate:       number   // commission and other income, % of gross earned premium
  taxRate:              number
  dilution:             number[] // yearly growth in share count
}

export const LEMONADE_MODELS: LemonadeModelConfig[] = [
  {
    slug:        "lmnd",
    ticker:      "LMND",
    exchange:    "NYSE",
    name:        "Lemonade, Inc.",
    sector:      "InsureTech",
    description: "IFP growth · marketing priced per dollar of premium won · rising claims ratio · 25× exit P/E",
    lastUpdated: "January 2, 2027",
    engine:      "lemonade-ifp",
    currency:    "USD",
    accentColor: "#ff6b35",

    currentPrice: 41.93,      // close, Dec 31, 2026
    waccDefault:  0.10,
    exitPE:       STANDARD_EXIT_PE,

    baseYear:       2026,
    baseIfp:        1.635,    // midpoint of Q4 2026 guidance, $1,632–1,639M
    sharesOut:      0.0784,   // 77.9M outstanding Sep 30, 2026, plus Q4 issuance
    baseBookEquity: 0.472,    // Sep 30, 2026 (10-Q)
    baseOverhead:   0.326,    // $242.7M in 9M 2026, plus Q4 estimate
    basePolicyOps:  0.050,    // about $12.5M in Q3 2026, annualized

    // 27.5% to 2030, then 17.5% (unchanged from the earlier model; 2036 added)
    ifpGrowth:   [0.275, 0.275, 0.275, 0.275, 0.175, 0.175, 0.175, 0.175, 0.175, 0.175],
    earnedRatio: 0.97,

    premiumPerDollar: 2.40,   // $2.41 in Q3 2026; about $2.50 a year since 2024
    retention:        0.86,   // reported annual dollar retention, Q3 2026
    // General Catalyst interest, estimated to run off as Lemonade funds its own growth
    financingCost: [0.0375, 0.0378, 0.0279, 0.0164, 0.0096, 0.0056, 0.0033, 0.0019, 0.0011, 0.0007],

    taxAndCommissionRate: 0.0305,  // $32.1M in 2025 (10-K)
    paymentFeeStart:      0.022,   // about $8.0M in Q3 2026
    paymentFeeEnd:        0.018,   // estimate: larger bills as car and home grow
    policyOpsGrowth:      0.10,    // estimate; roughly flat in the last year
    overheadGrowth:       0.065,   // middle of 5–8%; 2022–2026 averaged about 6.6%

    lossRatioStart:   0.63,   // 62.5% in 9M 2026
    lossRatioDefault: 0.69,   // savings shared with customers
    cessionStart:     0.18,   // rate from July 1, 2026
    cessionEnd:       0.10,
    cedingCommission: 0.25,   // about 25% in 2026

    investmentIncomeRate: 0.032,
    sideIncomeRate:       0.038,  // 3.8% in 9M 2026
    // Federal rate only: in most states insurers pay premium tax instead of income tax.
    // Past losses are ignored, which is cautious.
    taxRate:  0.21,
    dilution: [0.0398, 0.0332, 0.0266, 0.0244, 0.0237, 0.0230, 0.0222, 0.0215, 0.0207, 0.0200],
  },
]

export function getLemonadeModel(slug: string): LemonadeModelConfig | undefined {
  return LEMONADE_MODELS.find(m => m.slug === slug)
}
