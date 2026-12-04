// ─────────────────────────────────────────────────────────────────
//  berkshire-models.ts  —  Book-value compounding model for
//  Berkshire Hathaway, valued per Class B share (BRK-B).
//
//  The thesis (user brief, Dec 2026):
//    Berkshire is worth its book value today (cash included) plus the
//    value of compounding that book at 15% a year. 15% is Berkshire's
//    true compounding capacity: cash is only spent when ≥15% is on
//    offer, and the next panic lets them deploy the pile at well above
//    15%, which smooths out to a simple 15% compound rate.
//
//  Valuation = residual income ("excess return") form, NO terminal:
//    Value = Book₀ + Σ PV[(return on book − r) × opening book]   t = 1..N
//          ≡ PV(Book_N)          (Berkshire pays no dividend)
//  i.e. book today plus the PV of every dollar earned ABOVE the 10%
//  discount rate, for N years; after year N Berkshire is worth exactly
//  its book (no further excess return). Counting the full annual
//  increase in book on top of book would double-count: the same
//  retained dollar would be valued once when earned and again via the
//  compounding it funds. Chosen by the user over the terminal variant.
//
//  ── Baselines, Q3 2026 10-Q (Sep 30, 2026) ────────────────────────
//    Berkshire shareholders' equity ......... $761,368M
//    Insurance & other cash + T-bills ....... $372.8B gross
//      less unsettled T-bill purchases ...... $20.5B
//      → net cash & T-bills ................. $352.3B  (used here)
//    Railroad/utility/energy cash ........... $4.7B (left inside
//                                             operating book — needed
//                                             by those subsidiaries)
//    Class A equivalent shares .............. 1,418,900
//      → Class B equivalents (×1,500) ....... 2,128.35M
//    Book value / B share ................... $357.73
//    Equity portfolio at market ............. $335.5B
//    YTD buybacks ........................... ~$14.4B
// ─────────────────────────────────────────────────────────────────

export type BerkshireScenario = "bear" | "base" | "bull"

export interface BerkshireScenarioAssumptions {
  bookReturn:   number   // annual return on (operating) book — the compounding rate
  cashDeployed: boolean  // true → cash is part of the compounding book
                         // false → cash sits in T-bills earning cashYield
  label:        string
}

export interface BerkshireModelConfig {
  slug:        string
  ticker:      string    // Yahoo symbol
  exchange:    string
  name:        string
  sector:      string
  description: string
  lastUpdated: string

  // ── base (Q3 2026 10-Q, $B) ───────────────────────────────────
  baseDate:    string
  baseYear:    number    // forecast year 1 ends Sep 30 of baseYear + 1
  book0:       number    // $B Berkshire shareholders' equity
  cash0:       number    // $B insurance & other cash + T-bills, net of unsettled purchases
  sharesOutB:  number    // billions of Class B equivalents (A × 1,500)
  classARatio: number

  // ── valuation ─────────────────────────────────────────────────
  cashYield:      number   // after-tax T-bill yield on idle cash (bear)
  waccDefault:    number
  horizonDefault: number   // years of excess return before book = value
  currentPrice:   number   // $ fallback — replaced by live quote

  // ── history: year-end book value per B share (derived, intrinsicvaluepershare.com)
  bookHistory: { year: number; bvps: number }[]

  scenarios:   Record<BerkshireScenario, BerkshireScenarioAssumptions>
  accentColor?: string
}

const BERKSHIRE_MODEL: BerkshireModelConfig = {
  slug:        "berkshire",
  ticker:      "BRK-B",
  exchange:    "NYSE",
  name:        "Berkshire Hathaway",
  sector:      "Financials · Conglomerate",
  description: "Book-value compounding model · book today + PV of 15% compounding above a 10% hurdle for 10 years · bear = $352B cash never deployed",
  lastUpdated: "December 2026",

  baseDate:    "Sep 30, 2026",
  baseYear:    2026,
  book0:       761.368,
  cash0:       352.3,
  sharesOutB:  2.12835,
  classARatio: 1500,

  cashYield:      0.033,   // ~4.2% T-bill × (1 − 21%)
  waccDefault:    0.10,
  horizonDefault: 10,
  currentPrice:   581.33,

  accentColor: "#4a3f8c",   // Berkshire indigo

  bookHistory: [
    { year: 1999, bvps: 24.55 },  { year: 2000, bvps: 26.21 },  { year: 2001, bvps: 24.87 },
    { year: 2002, bvps: 27.37 },  { year: 2003, bvps: 33.41 },  { year: 2004, bvps: 36.82 },
    { year: 2005, bvps: 39.37 },  { year: 2006, bvps: 45.80 },  { year: 2007, bvps: 50.82 },
    { year: 2008, bvps: 45.19 },  { year: 2009, bvps: 56.27 },  { year: 2010, bvps: 63.51 },
    { year: 2011, bvps: 66.63 },  { year: 2012, bvps: 76.28 },  { year: 2013, bvps: 90.02 },
    { year: 2014, bvps: 97.38 },  { year: 2015, bvps: 103.88 }, { year: 2016, bvps: 114.36 },
    { year: 2017, bvps: 141.03 }, { year: 2018, bvps: 141.78 }, { year: 2019, bvps: 174.36 },
    { year: 2020, bvps: 191.28 }, { year: 2021, bvps: 228.32 }, { year: 2022, bvps: 216.02 },
    { year: 2023, bvps: 259.46 }, { year: 2024, bvps: 300.83 }, { year: 2025, bvps: 332.35 },
  ],

  scenarios: {
    // Operating book (book − cash) compounds at 15%, but the cash is
    // never redeployed — it sits in T-bills at the after-tax yield.
    bear: { bookReturn: 0.15, cashDeployed: false, label: "Op. book 15% · cash idle in T-bills" },
    // User thesis: the whole book, cash included, compounds at 15%.
    base: { bookReturn: 0.15, cashDeployed: true,  label: "Whole book (incl. cash) 15%" },
    // Panic deployment at well above 15% lifts the blended rate toward
    // the 18.7% 1965–2018 record.
    bull: { bookReturn: 0.18, cashDeployed: true,  label: "Whole book 18% (crisis deployment)" },
  },
}

export const BERKSHIRE_MODELS: BerkshireModelConfig[] = [BERKSHIRE_MODEL]

export function getBerkshireModel(slug: string): BerkshireModelConfig | undefined {
  return BERKSHIRE_MODELS.find(m => m.slug === slug)
}
