// ─────────────────────────────────────────────────────────────────
//  amazon-engine.ts  —  Pure calculation, no React.
//  Segment forecasts port amazon-sotp-reference.ts (spec v1.1); the
//  valuation is a year-10 exit P/E (lib/exit-value.ts).
//
//  2036 price = (exitPE × 2036 NOPAT + 2036 net cash) ÷ diluted shares
//    NOPAT    = AWS + Advertising + Commerce − other bets after tax
//    net cash = −(debt − cash) today + every segment's 2027–36 FCF
//               − other bets after tax + Anthropic stake in 2036
//  value now  = 2036 price discounted at WACC. No interest is earned on
//  cash or charged on debt; no buybacks or dividends; share count flat.
//
//  AWS (capital-driven rate base)
//    revPerNetCapex: start through 2028, linear to end by 2032, flat after
//    Revenue_y = Revenue_y−1 + revPerNetCapex × max(0, capex − D&A)_y−1
//    Core grows at coreGrowth; AI = Revenue − Core; training 40% of AI
//      through 2028, linear to trainingShareEnd by 2036
//    NOPAT = blended ROIC × beginning capital;  IC += capex − D&A
//    D&A = legacy (217 × 5 yr, 145 × 28 yr) + vintages from the year after
//      spend (60% at 5.5 yr, 40% at 30 yr; half year in the final partial year)
//    Capex: +25%, +10%, flat to 2030, then lerp to D&A + g × IC by 2036
//      (g = aws.capitalGrowthEnd)
//    FCF = NOPAT − (capex − D&A)
//  Advertising
//    Growth 17% → 5%; EBIT = rev × ad margin; FCF = NOPAT × (1 − 10%)
//  Commerce (ex-ads, ex-other bets)
//    m0 = (NA+Intl OI − ad margin × ad revenue + other-bets add-back) ÷ rev
//    margin = m0 + automation + leverage
//      automation = (warehouse 10.2% × whShare + driver 2.98% × drvShare)
//                   × 59% net capture × share kept
//    Reinvestment = Δrevenue ÷ sales-to-capital
//  Other bets: −cost × (1 − tax), $7B to 2030 fading to 0 by 2035
//    (perpetual toggle: $7B every year, so it also lowers 2036 NOPAT)
//  Anthropic: 15% × dcf-site ANT equity in the matching ANT scenario,
//    grown to 2036 at ANT's own WACC; no exit P/E on it, no tax haircut
//
//  impliedCAGR = (2036 price / price)^(1/10) − 1
// ─────────────────────────────────────────────────────────────────

import type { AmazonModelConfig, AmazonScenario, StakeBasis, OtherBetsMode } from "./amazon-models"
import { runAnthropicDCF } from "./anthropic-engine"
import { ANTHROPIC_MODELS } from "./anthropic-models"
import { exitValue, type ExitValue } from "./exit-value"

/** What one piece adds to Amazon's value at the end of 2036, and today ($B). */
export interface PieceValue {
  nopat:  number   // 2036 NOPAT, the part the exit P/E applies to
  cash:   number   // cash it has added by the end of 2036
  value:  number   // exitPE × nopat + cash
  pv:     number   // value discounted to today at WACC
}

export interface AwsRow {
  year:        number
  rev:         number
  revGrowth:   number
  core:        number
  inference:   number
  training:    number
  aiShare:     number
  trainingShareOfAi: number
  revPerNetCapex: number
  capex:       number
  da:          number
  netCapex:    number
  icBegin:     number
  icEnd:       number
  blendedRoic: number   // on beginning capital (the driver)
  roicAvg:     number   // on average capital (display)
  nopat:       number
  ebit:        number
  opMargin:    number
  fcf:         number
}

export interface AwsResult extends PieceValue {
  rows: AwsRow[]
}

export interface AdsRow {
  year: number; rev: number; growth: number; ebit: number; nopat: number
  reinvest: number; fcf: number
}

export interface AdsResult extends PieceValue {
  rows: AdsRow[]; margin: number
}

export interface CommerceRow {
  year: number; rev: number; growth: number
  margin: number; baseMargin: number; automation: number; leverage: number
  warehouseShare: number; driverShare: number
  ebit: number; nopat: number; reinvest: number; fcf: number
}

export interface CommerceResult extends PieceValue {
  rows: CommerceRow[]
  baseRev: number; baseOI: number; baseMargin: number
}

export interface StakeResult {
  basis:       StakeBasis
  antScenario: "bear" | "base" | "bull"
  value:       number   // $B today
  growth:      number   // yearly growth to 2036 (ANT's own WACC)
  value2036:   number   // $B at the end of 2036, the line used in the SOTP
  antEquity:   number   // ANT equity in the matching scenario ($B)
  antPerShare: number   // ANT value per share in that scenario ($)
  options:     Record<StakeBasis, number>
}

export interface AmazonOverrides {
  adsMargin?:        number
  commerceKept?:     number
  commerceS2C?:      number
  warehouseAutoEnd?: number
  stakeBasis?:       StakeBasis
  otherBetsMode?:    OtherBetsMode
}

export interface AmazonResult {
  aws:          AwsResult
  ads:          AdsResult
  commerce:     CommerceResult
  otherBets:    PieceValue   // negative
  stake:        StakeResult
  netDebt:      number       // $B today
  exit:         ExitValue
  value2036:    number       // $B, all pieces at the end of 2036
  equity:       number       // $B, value2036 discounted to today
  perShare:     number
  updown:       number
  impliedCAGR:  number
  hurdlePrice:  number
  marketCap:    number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t))
/** Share of cost depreciated in service year k (1-based) for a given life; partial final year. */
const depFrac = (k: number, life: number) => { const r = life - (k - 1); return r <= 0 ? 0 : Math.min(1, r) / life }
/** A piece's 2036 value: the exit P/E on its last-year NOPAT, plus the cash it added on the way. */
const pieceValue = (nopat: number, cash: number, exitPE: number, w: number): PieceValue => {
  const value = exitPE * nopat + cash
  return { nopat, cash, value, pv: value / Math.pow(1 + w, 10) }
}
const totalFcf = (rows: { fcf: number }[]) => rows.reduce((t, r) => t + r.fcf, 0)

// ── AWS ──────────────────────────────────────────────────────────
export function runAws(model: AmazonModelConfig, sc: AmazonScenario, w: number, exitPE: number): AwsResult {
  const B = model.aws, s = model.scenarios[sc].aws, y0 = model.baseYear, yN = model.lastYear
  const vint: Record<number, number> = {}
  const daFor = (y: number) => {
    const k = y - y0
    let d = B.legacyShortLived * depFrac(k, B.legacyShortLife) + B.legacyLongLived * depFrac(k, B.legacyLongLife)
    for (const v of Object.keys(vint).map(Number)) if (v < y) {
      const c = vint[v], kk = y - v
      d += c * B.shortLivedShare * depFrac(kk, B.shortLife) + c * (1 - B.shortLivedShare) * depFrac(kk, B.longLife)
    }
    return d
  }

  const rows: AwsRow[] = []
  let rev = B.baseRevenue, core = B.baseRevenue * (1 - B.baseAiShare)
  let prevCapex = B.baseCapex, prevDA = B.baseDA, ic = B.baseIC, capex = B.baseCapex
  for (let y = y0 + 1; y <= yN; y++) {
    const i = y - y0
    const r = y <= B.buildoutEnd ? s.revPerNetCapexStart
      : lerp(s.revPerNetCapexStart, s.revPerNetCapexEnd, (y - B.buildoutEnd) / (B.rampEndYear - B.buildoutEnd))
    const prevRev = rev
    rev = prevRev + r * Math.max(0, prevCapex - prevDA)
    core *= 1 + s.coreGrowth
    const ai = Math.max(0, rev - core)
    const tShare = y <= B.buildoutEnd ? B.trainingShareBuildout
      : lerp(B.trainingShareBuildout, s.trainingShareEnd, (y - B.buildoutEnd) / (yN - B.buildoutEnd))
    const training = ai * tShare, inference = ai - training
    const blended = (core * s.coreRoic + inference * s.inferenceRoic + training * s.trainingRoic) / rev
    const icBegin = ic, nopat = blended * icBegin
    const da = daFor(y)
    if (i <= B.capexGrowth.length) capex *= 1 + B.capexGrowth[i - 1]
    else if (y > B.capexFlatUntil) {
      const c2030 = rows.find(rw => rw.year === B.capexFlatUntil)!.capex
      capex = lerp(c2030, da + B.capitalGrowthEnd * icBegin, (y - B.capexFlatUntil) / (yN - B.capexFlatUntil))
    }
    vint[y] = capex
    const netCapex = capex - da
    ic = icBegin + netCapex
    const fcf = nopat - netCapex
    const ebit = nopat / (1 - model.taxRate)
    rows.push({
      year: y, rev, revGrowth: rev / prevRev - 1,
      core: Math.min(core, rev), inference, training, aiShare: ai / rev, trainingShareOfAi: tShare,
      revPerNetCapex: r, capex, da, netCapex, icBegin, icEnd: ic,
      blendedRoic: blended, roicAvg: nopat / ((icBegin + ic) / 2),
      nopat, ebit, opMargin: ebit / rev, fcf,
    })
    prevCapex = capex; prevDA = da
  }
  return { rows, ...pieceValue(rows[rows.length - 1].nopat, totalFcf(rows), exitPE, w) }
}

// ── Advertising ──────────────────────────────────────────────────
export function runAds(model: AmazonModelConfig, margin: number, w: number, exitPE: number): AdsResult {
  const A = model.ads
  let rev = A.baseRevenue
  const rows: AdsRow[] = []
  for (let i = 1; i <= 10; i++) {
    const growth = A.growthStart + (A.growthEnd - A.growthStart) * (i - 1) / 9
    rev *= 1 + growth
    const ebit = rev * margin, nopat = ebit * (1 - model.taxRate)
    const reinvest = nopat * A.reinvestRate, fcf = nopat - reinvest
    rows.push({ year: model.baseYear + i, rev, growth, ebit, nopat, reinvest, fcf })
  }
  return { rows, margin, ...pieceValue(rows[9].nopat, totalFcf(rows), exitPE, w) }
}

// ── Commerce (ex-ads, ex-other bets) ─────────────────────────────
export function runCommerce(
  model: AmazonModelConfig, adsMargin: number, kept: number, s2c: number, warehouseAutoEnd: number,
  w: number, exitPE: number,
): CommerceResult {
  const C = model.commerce
  const baseRev = C.naIntlRevenue - model.ads.baseRevenue
  const baseOI  = C.naIntlOpIncome - adsMargin * model.ads.baseRevenue + C.otherBetsAddBack
  const m0      = baseOI / baseRev
  let rev = baseRev
  const rows: CommerceRow[] = []
  for (let i = 1; i <= 10; i++) {
    const y = model.baseYear + i
    const growth = C.growthStart + (C.growthEnd - C.growthStart) * (i - 1) / 9
    const prev = rev
    rev *= 1 + growth
    const wh = warehouseAutoEnd * i / 10
    const dv = C.driverAutoEnd * Math.max(0, y - C.driverAutoStart) / (model.lastYear - C.driverAutoStart)
    const automation = (C.warehouseLaborPct * wh + C.driverLaborPct * dv) * C.netCapture * kept
    const leverage   = C.leverageEnd * i / 10
    const margin     = m0 + automation + leverage
    const ebit = rev * margin, nopat = ebit * (1 - model.taxRate)
    const reinvest = (rev - prev) / s2c
    const fcf = nopat - reinvest
    rows.push({ year: y, rev, growth, margin, baseMargin: m0, automation, leverage,
                warehouseShare: wh, driverShare: dv, ebit, nopat, reinvest, fcf })
  }
  return { rows, baseRev, baseOI, baseMargin: m0, ...pieceValue(rows[9].nopat, totalFcf(rows), exitPE, w) }
}

// ── Other bets (Leo, Zoox): costs only ───────────────────────────
export function runOtherBets(
  model: AmazonModelConfig, w: number, exitPE: number, mode: OtherBetsMode = "fade",
): PieceValue & { firstNopat: number } {
  const O = model.otherBets
  const nopats = Array.from({ length: 10 }, (_, i) => {
    const y = model.baseYear + i + 1
    const c = mode === "perpetual" || y <= O.flatThrough ? O.annualCost
      : O.annualCost * Math.max(0, O.zeroBy - y) / (O.zeroBy - O.flatThrough)
    return -c * (1 - model.taxRate)
  })
  return { firstNopat: nopats[0], ...pieceValue(nopats[9], nopats.reduce((t, n) => t + n, 0), exitPE, w) }
}

// ── Anthropic stake (scenario-matched, ANT's own WACC, no tax haircut) ──
export function amazonStake(model: AmazonModelConfig, sc: AmazonScenario, basis: StakeBasis = "pct15"): StakeResult {
  const antSc = model.scenarios[sc].ant
  const m = ANTHROPIC_MODELS[0]
  const ant = runAnthropicDCF(m, antSc, m.waccDefault, m.termGrowth, m.netMarginDefault, m.scenarios[antSc].extGrowth)
  const S = model.anthropic
  const options: Record<StakeBasis, number> = {
    pct15:       S.stakePct * ant.equity,
    classN:      S.classNShares * ant.perShare,
    classNNotes: (S.classNShares + S.noteShares) * ant.perShare,
    market:      S.classNShares * S.antPrice,
  }
  const value = options[basis], growth = m.waccDefault
  return { basis, antScenario: antSc, value, growth, value2036: value * Math.pow(1 + growth, 10), antEquity: ant.equity, antPerShare: ant.perShare, options }
}

// ── SOTP ─────────────────────────────────────────────────────────
export function runAmazonSotp(
  model:  AmazonModelConfig,
  sc:     AmazonScenario,
  wacc:   number,
  exitPE: number,
  ov:     AmazonOverrides = {},
): AmazonResult {
  const S = model.scenarios[sc]
  const adsMargin = ov.adsMargin ?? S.adsMargin

  const aws       = runAws(model, sc, wacc, exitPE)
  const ads       = runAds(model, adsMargin, wacc, exitPE)
  const commerce  = runCommerce(model, adsMargin, ov.commerceKept ?? S.commerceKept, ov.commerceS2C ?? S.commerceS2C,
                                ov.warehouseAutoEnd ?? model.commerce.warehouseAutoEnd, wacc, exitPE)
  const otherBets = runOtherBets(model, wacc, exitPE, ov.otherBetsMode ?? "fade")
  const stake     = amazonStake(model, sc, ov.stakeBasis ?? "pct15")
  const netDebt   = model.debt - model.cash

  const exit = exitValue({
    exitPE, wacc,
    currentPrice:  model.currentPrice,
    sharesOut:     model.sharesOut,
    endingShares:  model.sharesOut,
    firstEarnings: aws.rows[0].nopat + ads.rows[0].nopat + commerce.rows[0].nopat + otherBets.firstNopat,
    lastEarnings:  aws.nopat + ads.nopat + commerce.nopat + otherBets.nopat,
    endingNetCash: aws.cash + ads.cash + commerce.cash + otherBets.cash + stake.value2036 - netDebt,
  })

  return {
    aws, ads, commerce, otherBets, stake, netDebt, exit,
    value2036:   exit.exitPrice * model.sharesOut,
    equity:      exit.perShare * model.sharesOut,
    perShare:    exit.perShare,
    updown:      exit.updown,
    impliedCAGR: exit.impliedCAGR,
    hurdlePrice: exit.exitPrice / Math.pow(1 + model.hurdle, 10),
    marketCap:   model.currentPrice * model.sharesOut,
  }
}

// ── Sensitivity: exit P/E × share of Commerce automation savings kept ─
export function buildAmazonSensitivity(
  model: AmazonModelConfig, sc: AmazonScenario, wacc: number, ov: AmazonOverrides = {},
): { pes: number[]; kept: number[]; grid: number[][] } {
  const pes  = [15, 20, 25, 30, 35]
  const kept = [0, 0.25, 0.50, 0.75, 1.00]
  const grid = kept.map(k =>
    pes.map(pe => runAmazonSotp(model, sc, wacc, pe, { ...ov, commerceKept: k }).impliedCAGR))
  return { pes, kept, grid }
}
