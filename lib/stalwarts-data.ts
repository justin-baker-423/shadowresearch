// ─────────────────────────────────────────────────────────────────
//  stalwarts-data.ts  —  The GDP+ stalwarts list: irreplaceable
//  heavy-industry franchises valued on ONE standard framework
//  (see stalwarts-engine.ts) instead of a bespoke model each.
//
//  Data rules
//    • GAAP diluted EPS (continuing operations where reported) and the
//      matching net income attributable to common, FY2016–FY2025, from
//      SEC XBRL company facts (10-K / 10-Q), pulled Nov 28, 2026.
//    • Pre-split years restated (CP 5-for-1 May 2021, CSX 3-for-1 Jun 2021).
//    • CP / CNI / ENB report in CAD — eps and ni stay in CAD here and are
//      converted at the live CAD/USD rate on the page.
//    • TTM = FY2025 + Q1–Q3 2026 − Q1–Q3 2025 (through Sep 30, 2026).
//      XOM Q2/Q3 2026, WMB Q3 2026 and CNI come from the companies'
//      releases (not yet in XBRL company facts).
//    • sharesNow = latest-quarter (Q3 2026) diluted weighted-average shares.
//    • Anything unusual is written into the company's `notes`.
//
//  Upkeep, after each 10-K season (February): append the new FY row,
//  refresh `ttm` and `sharesNow`, bump LATEST_FY. The averaging window
//  rolls forward on its own.
// ─────────────────────────────────────────────────────────────────

export type StalwartCategory =
  | "Integrated oil" | "E&P" | "Refining" | "LNG export"
  | "Rail" | "Waste" | "Midstream" | "Aggregates"

export interface StalwartYear {
  fy:  number   // fiscal year (all December year-ends)
  eps: number   // GAAP diluted EPS, reporting currency
  ni:  number   // net income attributable to common, $B, reporting currency
}

export interface Stalwart {
  ticker:        string
  name:          string
  category:      StalwartCategory
  onList:        boolean   // true = Justin's list · false = suggested candidate
  cyclical:      boolean   // commodity-driven → earnings averaged over the window
  currency:      "USD" | "CAD"
  historyStart?: number    // first FY eligible for averaging (default: all)
  history:       StalwartYear[]
  ttm:           { eps: number; ni?: number; through: string }
  sharesNow:     number    // billions — Q3 2026 diluted weighted average
  priceFallback: number    // USD listing price, used only if the live quote fails
  thesis:        string
  notes:         string[]
}

export const STALWARTS_AS_OF = "Nov 28, 2026"
export const LATEST_FY = 2025

export const CATEGORY_COLORS: Record<StalwartCategory, string> = {
  "Integrated oil": "#f5a623",
  "E&P":            "#e8913a",
  "Refining":       "#e8735a",
  "LNG export":     "#4fc3d0",
  "Rail":           "#a78bfa",
  "Waste":          "#3ecf8e",
  "Midstream":      "#4f8ef7",
  "Aggregates":     "#b9a58a",
}

const h = (rows: [number, number, number][]): StalwartYear[] =>
  rows.map(([fy, eps, ni]) => ({ fy, eps, ni }))

export const STALWARTS: Stalwart[] = [
  {
    ticker: "XOM", name: "Exxon Mobil", category: "Integrated oil",
    onList: true, cyclical: true, currency: "USD",
    history: h([[2016, 1.88, 7.84], [2017, 4.63, 19.71], [2018, 4.88, 20.84], [2019, 3.36, 14.34], [2020, -5.25, -22.44], [2021, 5.39, 23.04], [2022, 13.26, 55.74], [2023, 8.89, 36.01], [2024, 7.84, 33.68], [2025, 6.7, 28.844]]),
    ttm: { eps: 9.72, through: "2026-09-30" },
    sharesNow: 4.14, priceFallback: 160.18,
    thesis: "Largest Western oil major. Guyana, the Permian (Pioneer, 2024) and LNG give decades of low-cost reserves; refining and chemicals partly hedge the upstream cycle.",
    notes: [
      "2020 includes ~$20B of impairments (EPS −$5.25).",
      "Pioneer was bought with stock in May 2024, so earlier years exclude its earnings — the today's-shares basis is slightly conservative.",
      "Q1–Q3 2026 GAAP EPS is $8.18 on ~$97 Brent — a windfall that enters the window once FY2026 is reported."
    ],
  },
  {
    ticker: "CVX", name: "Chevron", category: "Integrated oil",
    onList: true, cyclical: true, currency: "USD",
    history: h([[2016, -0.27, -0.497], [2017, 4.85, 9.195], [2018, 7.74, 14.824], [2019, 1.54, 2.924], [2020, -2.96, -5.543], [2021, 8.14, 15.625], [2022, 18.28, 35.465], [2023, 11.36, 21.369], [2024, 9.72, 17.661], [2025, 6.63, 12.299]]),
    ttm: { eps: 13.62, ni: 26.977, through: "2026-09-30" },
    sharesNow: 1.9629, priceFallback: 212.45,
    thesis: "Permian, Tengiz and — since the 2025 Hess deal — 30% of Guyana's Stabroek block. Integrated, with a long record of raising the dividend through the cycle.",
    notes: [
      "Hess was bought with stock in July 2025, so earlier years exclude its earnings.",
      "Q1–Q3 2026 EPS is $12.26 — a windfall year that enters the window after the FY2026 10-K."
    ],
  },
  {
    ticker: "VLO", name: "Valero Energy", category: "Refining",
    onList: true, cyclical: true, currency: "USD",
    history: h([[2016, 4.94, 2.289], [2017, 9.16, 4.065], [2018, 7.29, 3.122], [2019, 5.84, 2.422], [2020, -3.5, -1.421], [2021, 2.27, 0.93], [2022, 29.04, 11.528], [2023, 24.92, 8.835], [2024, 8.58, 2.77], [2025, 7.57, 2.348]]),
    ttm: { eps: 43.97, ni: 12.945, through: "2026-09-30" },
    sharesNow: 0.285, priceFallback: 329.39,
    thesis: "About 3 million barrels/day of complex refining, concentrated on the Gulf Coast and able to run cheap heavy crude. No major new US refinery has been built since the 1970s.",
    notes: [
      "2025 includes a ~$1.1B impairment of West Coast refining assets.",
      "Diluted shares fell from 464M (2016) to 285M; the today's-shares basis credits those buybacks.",
      "Q1–Q3 2026 EPS is $40.29 — roughly 4× a normal year — and is not yet in the window."
    ],
  },
  {
    ticker: "MPC", name: "Marathon Petroleum", category: "Refining",
    onList: true, cyclical: true, currency: "USD",
    history: h([[2016, 2.21, 1.174], [2017, 6.7, 3.432], [2018, 4, 2.104], [2019, 2.76, 1.8326], [2020, -16.99, -11.0265], [2021, 2.02, 1.2888], [2022, 27.98, 14.4377], [2023, 23.63, 9.681], [2024, 10.08, 3.445], [2025, 13.22, 4.047]]),
    ttm: { eps: 50.47, ni: 14.631, through: "2026-09-30" },
    sharesNow: 0.28, priceFallback: 359.8,
    thesis: "The largest US refining system (~3 million barrels/day across 13 refineries) plus control of MPLX, whose fee-based pipeline distributions cover MPC's dividend.",
    notes: [
      "Continuing operations: 2021 excludes the Speedway sale gain; 2016–17 still include Speedway retail.",
      "Diluted shares fell from 638M (2021) to 280M; the today's-shares basis credits those buybacks.",
      "2020 includes large goodwill and refinery impairments.",
      "Q1–Q3 2026 EPS is $45.40, a record, and is not yet in the window."
    ],
  },
  {
    ticker: "LNG", name: "Cheniere Energy", category: "LNG export",
    onList: true, cyclical: true, currency: "USD", historyStart: 2019,
    history: h([[2016, -2.67, -0.61], [2017, -1.68, -0.393], [2018, 1.9, 0.471], [2019, 2.51, 0.648], [2020, -0.34, -0.085], [2021, -9.25, -2.343], [2022, 5.64, 1.428], [2023, 40.72, 9.881], [2024, 14.2, 3.252], [2025, 24.13, 5.33]]),
    ttm: { eps: 14.05, ni: 4.502, through: "2026-09-30" },
    sharesNow: 0.2069, priceFallback: 305.04,
    thesis: "Largest US LNG exporter (Sabine Pass and Corpus Christi). Most capacity is sold under 15–20-year contracts with fixed liquefaction fees, so volume risk sits with the buyers.",
    notes: [
      "GAAP swings with non-cash derivative marks (−$4.5B pre-tax in 2021, +$8.0B in 2023). Over 2021–25 they net to about +$2.7B, so the 5-yr GAAP average runs ~10% high.",
      "Cheniere's own 'distributable cash flow' (~$25/share averaged on today's shares) is higher because it adds back depreciation; GAAP is the like-for-like measure here.",
      "Averaging starts in 2019; earlier years were the construction and ramp-up era.",
      "2026 is a windfall: FY2026 distributable-cash-flow guidance was raised to $6.05–6.55B in the Q3 release."
    ],
  },
  {
    ticker: "CP", name: "Canadian Pacific Kansas City", category: "Rail",
    onList: true, cyclical: false, currency: "CAD",
    history: h([[2016, 2.126, 1.599], [2017, 3.288, 2.405], [2018, 2.722, 1.951], [2019, 3.5, 2.44], [2020, 3.59, 2.444], [2021, 4.18, 2.852], [2022, 3.77, 3.517], [2023, 4.21, 3.927], [2024, 3.98, 3.718], [2025, 4.51, 4.141]]),
    ttm: { eps: 4.33, ni: 3.864, through: "2026-09-30" },
    sharesNow: 0.8776, priceFallback: 93.94,
    thesis: "The only single-line railroad linking Canada, the US and Mexico (Kansas City Southern, 2023). A continuous continental right-of-way can't be rebuilt at any price.",
    notes: [
      "Reports in Canadian dollars; converted at the live CAD/USD rate.",
      "Kansas City Southern shares were issued in Dec 2021 (683M → 933M shares); KCS was consolidated from April 2023.",
      "2016–18 restated for the 2021 5-for-1 split."
    ],
  },
  {
    ticker: "UNP", name: "Union Pacific", category: "Rail",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 5.07, 4.233], [2017, 13.36, 10.712], [2018, 7.91, 5.966], [2019, 8.38, 5.919], [2020, 7.88, 5.349], [2021, 9.95, 6.523], [2022, 11.21, 6.998], [2023, 10.45, 6.379], [2024, 11.09, 6.747], [2025, 11.98, 7.138]]),
    ttm: { eps: 12.82, ni: 7.618, through: "2026-09-30" },
    sharesNow: 0.5945, priceFallback: 297.89,
    thesis: "Half of the western US rail duopoly with BNSF. The pending ~$85B Norfolk Southern merger (still under STB review) would create the first coast-to-coast US railroad.",
    notes: [
      "Valued standalone. The Norfolk Southern deal (1 UNP share + $88.82 cash per NSC share) would issue ~225M shares and add ~$20B of debt.",
      "2017 includes the one-time US tax-reform gain."
    ],
  },
  {
    ticker: "WM", name: "Waste Management", category: "Waste",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 2.65, 1.182], [2017, 4.41, 1.949], [2018, 4.45, 1.925], [2019, 3.91, 1.67], [2020, 3.52, 1.496], [2021, 4.29, 1.816], [2022, 5.39, 2.238], [2023, 5.66, 2.304], [2024, 6.81, 2.746], [2025, 6.7, 2.708]]),
    ttm: { eps: 7.62, ni: 3.07, through: "2026-09-30" },
    sharesNow: 0.3998, priceFallback: 246.49,
    thesis: "North America's largest landfill network. New landfill permits near major cities are close to impossible to get, which keeps pricing ahead of inflation.",
    notes: [
      "GAAP includes Stericycle (acquired Nov 2024) integration costs and other recurring 'special items'."
    ],
  },
  {
    ticker: "RSG", name: "Republic Services", category: "Waste",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 1.78, 0.6126], [2017, 3.77, 1.2784], [2018, 3.16, 1.0369], [2019, 3.33, 1.0733], [2020, 3.02, 0.9672], [2021, 4.04, 1.2904], [2022, 4.69, 1.4876], [2023, 5.47, 1.731], [2024, 6.49, 2.0432], [2025, 6.85, 2.1392]]),
    ttm: { eps: 7.22, ni: 2.2276, through: "2026-09-30" },
    sharesNow: 0.30648, priceFallback: 253.26,
    thesis: "The #2 US solid-waste company, with ~200 active landfills and a long record of price increases ahead of cost inflation.",
    notes: [],
  },
  {
    ticker: "WCN", name: "Waste Connections", category: "Waste",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 1.07, 0.2465], [2017, 2.18, 0.5768], [2018, 2.07, 0.5469], [2019, 2.14, 0.5668], [2020, 0.78, 0.2047], [2021, 2.36, 0.618], [2022, 3.24, 0.8357], [2023, 2.95, 0.7628], [2024, 2.39, 0.6176], [2025, 4.17, 1.0766]]),
    ttm: { eps: 4.46, through: "2026-09-30" },
    sharesNow: 0.25187, priceFallback: 186.24,
    thesis: "#3 in North American solid waste, focused on exclusive franchise markets and secondary regions where it often owns the only landfill — industry-leading margins.",
    notes: [
      "GAAP, unadjusted: 2020 and 2024 include large impairment and remediation charges."
    ],
  },
  {
    ticker: "CSX", name: "CSX", category: "Rail",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 0.603, 1.714], [2017, 1.997, 5.471], [2018, 1.28, 3.309], [2019, 1.39, 3.331], [2020, 1.2, 2.765], [2021, 1.68, 3.781], [2022, 1.92, 4.114], [2023, 1.82, 3.668], [2024, 1.79, 3.47], [2025, 1.54, 2.889]]),
    ttm: { eps: 1.92, ni: 3.581, through: "2026-09-30" },
    sharesNow: 1.853, priceFallback: 51.38,
    thesis: "One of only two Class I railroads in the eastern US. If UNP–NSC closes, CSX is the last independent eastern network.",
    notes: [
      "2016–18 restated for the 2021 3-for-1 split.",
      "2025 was depressed by network disruptions; 2026 is recovering (Q1–Q3 EPS $1.54 vs $1.16)."
    ],
  },
  {
    ticker: "CNI", name: "Canadian National Railway", category: "Rail",
    onList: true, cyclical: false, currency: "CAD",
    history: h([[2022, 7.44, 5.118], [2023, 8.53, 5.625], [2024, 7.01, 4.448], [2025, 7.57, 4.72]]),
    ttm: { eps: 7.96, ni: 4.852, through: "2026-09-30" },
    sharesNow: 0.6045, priceFallback: 126.04,
    thesis: "The only North American railroad reaching three coasts — Atlantic, Pacific and the Gulf via the Illinois Central — and one of two Canadian Class Is.",
    notes: [
      "Reports in Canadian dollars; converted at the live CAD/USD rate.",
      "Annual history shown from 2022 (CN's statements aren't in SEC XBRL).",
      "Q3 2026 GAAP included a C$0.14/share asset impairment."
    ],
  },
  {
    ticker: "WMB", name: "Williams Companies", category: "Midstream",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, -0.57, -0.424], [2017, 2.62, 2.174], [2018, -0.16, -0.155], [2019, 0.71, 0.8619], [2020, 0.17, 0.211], [2021, 1.24, 1.517], [2022, 1.67, 2.049], [2023, 2.68, 3.2776], [2024, 1.82, 2.225], [2025, 2.14, 2.618]]),
    ttm: { eps: 2.54, through: "2026-09-30" },
    sharesNow: 1.225, priceFallback: 67.13,
    thesis: "Owns Transco, the largest-volume interstate gas pipeline in the US (Gulf Coast to New York). New interstate pipe now takes most of a decade to permit.",
    notes: [
      "TTM includes Q3 2026 GAAP EPS of $0.56, which contains an $83M gain on a Permian gathering sale."
    ],
  },
  {
    ticker: "KMI", name: "Kinder Morgan", category: "Midstream",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 0.25, 0.708], [2017, 0.01, 0.183], [2018, 0.66, 1.609], [2019, 0.96, 2.19], [2020, 0.05, 0.119], [2021, 0.78, 1.784], [2022, 1.12, 2.548], [2023, 1.06, 2.391], [2024, 1.17, 2.613], [2025, 1.37, 3.056]]),
    ttm: { eps: 1.62, ni: 3.603, through: "2026-09-30" },
    sharesNow: 2.227, priceFallback: 32.07,
    thesis: "The largest US natural-gas pipeline network — roughly 40% of US gas moves through it — mostly under take-or-pay and fee-based contracts.",
    notes: [
      "2017 includes a large tax-reform charge."
    ],
  },
  {
    ticker: "EPD", name: "Enterprise Products Partners", category: "Midstream",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 1.203, 2.5131], [2017, 1.299, 2.7993], [2018, 1.908, 4.1724], [2019, 2.085, 4.5913], [2020, 1.714, 3.775], [2021, 2.103, 4.634], [2022, 2.495, 5.487], [2023, 2.52, 5.529], [2024, 2.69, 5.897], [2025, 2.655, 5.81]]),
    ttm: { eps: 3.022, ni: 6.59, through: "2026-09-30" },
    sharesNow: 2.181, priceFallback: 36.28,
    thesis: "The largest US natural-gas-liquids system — pipelines, fractionation and Gulf Coast export docks — with a quarter-century of consecutive distribution increases.",
    notes: [
      "Partnership: per-unit earnings = net income ÷ diluted units.",
      "Issues a K-1; inside an IRA, partnership income can create UBTI."
    ],
  },
  {
    ticker: "ENB", name: "Enbridge", category: "Midstream",
    onList: true, cyclical: false, currency: "CAD",
    history: h([[2016, 1.93, 2.069], [2017, 1.65, 2.859], [2018, 1.46, 2.882], [2019, 2.63, 5.705], [2020, 1.48, 3.363], [2021, 2.87, 6.189], [2022, 1.28, 3.003], [2023, 2.84, 6.191], [2024, 2.34, 5.441], [2025, 3.22, 7.491]]),
    ttm: { eps: 2.88, ni: 6.734, through: "2026-09-30" },
    sharesNow: 2.198, priceFallback: 47.03,
    thesis: "Its Mainline carries most Canadian crude exports into the US; since 2024 it also owns three US gas utilities. ~98% of EBITDA is regulated or contracted.",
    notes: [
      "Reports in Canadian dollars; converted at the live CAD/USD rate.",
      "GAAP includes mark-to-market on FX and interest-rate hedges, so it swings more than the business does."
    ],
  },
  {
    ticker: "VMC", name: "Vulcan Materials", category: "Aggregates",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 3.11, 0.4223], [2017, 4.4, 0.5935], [2018, 3.87, 0.5183], [2019, 4.67, 0.623], [2020, 4.41, 0.5874], [2021, 5.05, 0.6742], [2022, 4.45, 0.5945], [2023, 7.06, 0.9439], [2024, 6.91, 0.9197], [2025, 8.15, 1.0815]]),
    ttm: { eps: 8.45, ni: 1.1032, through: "2026-09-30" },
    sharesNow: 0.1295, priceFallback: 295.05,
    thesis: "The largest US aggregates producer. Crushed stone is too heavy to truck far, so each quarry is a local monopoly — and new quarries near growing cities rarely get permitted.",
    notes: [],
  },
  {
    ticker: "MLM", name: "Martin Marietta Materials", category: "Aggregates",
    onList: true, cyclical: false, currency: "USD",
    history: h([[2016, 6.63, 0.4254], [2017, 11.25, 0.7133], [2018, 7.43, 0.47], [2019, 9.74, 0.6119], [2020, 11.54, 0.721], [2021, 11.21, 0.7017], [2022, 13.7, 0.8562], [2023, 15.96, 0.9911], [2024, 29.5, 1.8172], [2025, 16.34, 0.9902]]),
    ttm: { eps: 13.4, ni: 2.2996, through: "2026-09-30" },
    sharesNow: 0.0651, priceFallback: 542.57,
    thesis: "The #2 US aggregates producer with the same local-quarry moat; combined with Lhoist North America's lime business in August 2026.",
    notes: [
      "2024 includes a gain on the South Texas cement divestiture (EPS $29.50).",
      "2026 GAAP absorbed Lhoist acquisition and integration costs (Q3 alone ~$1.53/share)."
    ],
  },
  {
    ticker: "COP", name: "ConocoPhillips", category: "E&P",
    onList: true, cyclical: true, currency: "USD",
    history: h([[2016, -2.91, -3.615], [2017, -0.7, -0.855], [2018, 5.32, 6.257], [2019, 6.4, 7.189], [2020, -2.51, -2.701], [2021, 6.07, 8.079], [2022, 14.57, 18.68], [2023, 9.06, 10.957], [2024, 7.81, 9.245], [2025, 6.35, 7.988]]),
    ttm: { eps: 9.49, ni: 11.557, through: "2026-09-30" },
    sharesNow: 1.19586, priceFallback: 136.8,
    thesis: "The largest US independent oil & gas producer (Permian, Alaska, LNG) with decades of low-cost inventory — but no refining hedge, so more commodity exposure than the majors.",
    notes: [
      "Marathon Oil (Nov 2024) and Concho (Jan 2021) were bought with stock, so earlier years exclude their earnings."
    ],
  },
]
