// Build public/data/maps/pipelines.json for /stalwarts/pipelines.
// Usage: node build_pipelines.mjs <work_dir> <out_json>
//   <work>/eia_raw/{gas,crude,ngl,products}_p*.json  HIFLD copies of EIA pipeline layers
//   <work>/prep/gas_capacity.json                    EIA state-to-state capacity (prep_capacity.py)
//   <work>/ne_raw/*.geojson                          Natural Earth basemap
// Line width = capacity (energy-equivalent, thousand boe/d; gas MMcf/d ÷ 6).

import fs from "fs"
import { loadD3, fitBox, lineToPath, miles, linesOf, basemap, place, r1 } from "./maplib.mjs"

const WORK = process.argv[2]
const OUT  = process.argv[3]
const d3 = await loadD3(WORK)
const W = 1100, H = 720
const BOX = [[-126.5, 24.6], [-64, 58.5]]
const proj = fitBox(d3.geoConicConformal().rotate([96, 0]).parallels([33, 47]), W, H, BOX)
const projClip = fitBox(d3.geoConicConformal().rotate([96, 0]).parallels([33, 47]), W, H, BOX).clipExtent([[-2, -2], [W + 2, H + 2]])

// ── owners ──────────────────────────────────────────────────────
const OWNERS = {
  WMB:  { name: "Williams",                   ticker: "WMB", candidate: true,  color: "#34d399" },
  KMI:  { name: "Kinder Morgan",              ticker: "KMI", candidate: true,  color: "#60a5fa" },
  EPD:  { name: "Enterprise Products",        ticker: "EPD", candidate: true,  color: "#fbbf24" },
  ENB:  { name: "Enbridge",                   ticker: "ENB", candidate: true,  color: "#f472b6" },
  ET:   { name: "Energy Transfer",            ticker: "ET",   color: "#a78bfa" },
  TRP:  { name: "TC Energy",                  ticker: "TRP",  color: "#fb923c" },
  OKE:  { name: "ONEOK",                      ticker: "OKE",  color: "#2dd4bf" },
  BHE:  { name: "Berkshire Hathaway Energy",  ticker: "BRK",  color: "#e2c08d" },
  BWP:  { name: "Boardwalk (Loews)",          ticker: "L",    color: "#c4b5fd" },
  PAA:  { name: "Plains All American",        ticker: "PAA",  color: "#fca5a5" },
  PSX:  { name: "Phillips 66",                ticker: "PSX",  color: "#f87171" },
  MPLX: { name: "MPLX (Marathon)",            ticker: "MPLX", color: "#93c5fd" },
  TALL: { name: "Tallgrass (Blackstone)",     ticker: null,   color: "#86efac" },
  SOBO: { name: "South Bow (Keystone)",       ticker: "SOBO", color: "#fdba74" },
  SUN:  { name: "Sunoco LP (ex-NuStar)",      ticker: "SUN",  color: "#d8b4fe" },
  PBA:  { name: "Pembina",                    ticker: "PBA",  color: "#5eead4" },
  TMC:  { name: "Trans Mountain (Govt of Canada)", ticker: null, color: "#fda4af" },
  OTHER:{ name: "Everyone else",              ticker: null,   color: "#5b6478" },
}

// [regex on operator, owner, pretty system name?, joint-venture note?]
const GAS_RULES = [
  [/^Transcontinental Gas/i, "WMB", "Transco"],
  [/^Northwest Pipeline/i, "WMB", "Northwest Pipeline"],
  [/^Gulfstream/i, "WMB", "Gulfstream", "JV: Williams 50% / Enbridge 50%"],
  [/^Questar Pipeline/i, "WMB", "MountainWest Pipeline (ex-Questar)"],
  [/^Overthrust/i, "WMB", "MountainWest Overthrust"],
  [/^Discovery/i, "WMB", "Discovery (offshore Gulf)"],
  [/^Gulf Connector/i, "WMB", "Transco — Gulf Connector"],
  [/^Pine Needle/i, "WMB", "Pine Needle"],
  [/^Tennessee Gas/i, "KMI", "Tennessee Gas Pipeline (TGP)"],
  [/^El Paso Natural Gas/i, "KMI", "El Paso Natural Gas (EPNG)"],
  [/^El Paso Texas/i, "KMI", "Kinder Morgan Texas intrastate"],
  [/^Natural Gas PL Co of Am/i, "KMI", "Natural Gas Pipeline Co. of America (NGPL)", "Joint venture operated by Kinder Morgan"],
  [/^Kinder Morgan/i, "KMI"],
  [/^Southern Natural Gas/i, "KMI", "Southern Natural Gas (SNG)", "JV: Kinder Morgan 50% / Southern Co. 50%"],
  [/^Colorado Interstate/i, "KMI", "Colorado Interstate Gas (CIG)"],
  [/^Wyoming Interstate/i, "KMI", "Wyoming Interstate (WIC)"],
  [/^Cheyenne Plains/i, "KMI", "Cheyenne Plains"],
  [/^Mojave/i, "KMI", "Mojave Pipeline"],
  [/^TransColorado/i, "KMI", "TransColorado"],
  [/^Elba Express/i, "KMI", "Elba Express"],
  [/^Midcontinent Express/i, "KMI", "Midcontinent Express (MEP)", "JV: Kinder Morgan 50% / Energy Transfer 50%"],
  [/^Fayetteville Express/i, "KMI", "Fayetteville Express (FEP)", "JV: Kinder Morgan 50% / Energy Transfer 50%"],
  [/^Gulf Coast Express/i, "KMI", "Gulf Coast Express (GCX)", "Joint venture operated by Kinder Morgan"],
  [/^Permian Highway/i, "KMI", "Permian Highway", "Joint venture operated by Kinder Morgan"],
  [/^Sierrita/i, "KMI", "Sierrita"],
  [/^Florida Gas/i, "ET", "Florida Gas Transmission", "JV (Citrus): Energy Transfer 50% / Kinder Morgan 50%"],
  [/^Texas Eastern/i, "ENB", "Texas Eastern (TETCO)"],
  [/^Algonquin/i, "ENB", "Algonquin Gas Transmission"],
  [/^East Tennessee/i, "ENB", "East Tennessee"],
  [/^Maritimes & Northeast/i, "ENB", "Maritimes & Northeast"],
  [/^East Ohio Gas/i, "ENB", "Enbridge Gas Ohio (ex-Dominion East Ohio, 2024)"],
  [/^Public Service Co of NC/i, "ENB", "Enbridge Gas North Carolina (ex-PSNC, 2024)"],
  [/^Vector Pipeline/i, "ENB", "Vector Pipeline", "JV: Enbridge 60% / DTE 40%"],
  [/^NEXUS/i, "ENB", "NEXUS", "JV: Enbridge 50% / DT Midstream 50%"],
  [/^Sabal Trail/i, "ENB", "Sabal Trail", "JV: Enbridge 50% / NextEra 42.5% / Duke 7.5%"],
  [/^Southeast Supply Header/i, "ENB", "Southeast Supply Header (SESH)", "JV: Enbridge 50% / Energy Transfer 50%"],
  [/^Valley Crossing/i, "ENB", "Valley Crossing"],
  [/^Enbridge Pipelines \((East Texas|AlaTenn)\)/i, "OTHER", "Midcoast system (sold by Enbridge to ArcLight, 2019)"],
  [/^Acadian/i, "EPD", "Acadian Gas"],
  [/^Enterprise/i, "EPD"],
  [/^(Energy Transfer|ETC |Houston Pipeline|Enable|Enogex|Panhandle Eastern|Trunkline|Transwestern|Southern Union|Oasis Pipeline|Rover|Sea Robin|Mississippi River Trans|Comanche Trail|Trans-Pecos|Regency|Lake Charles)/i, "ET"],
  [/^Columbia Gas Trans/i, "TRP", "Columbia Gas Transmission", "JV: TC Energy 60% / Global Infrastructure Partners 40%"],
  [/^Columbia Gulf/i, "TRP", "Columbia Gulf", "JV: TC Energy 60% / Global Infrastructure Partners 40%"],
  [/^ANR/i, "TRP", "ANR Pipeline"],
  [/^Great Lakes Gas/i, "TRP", "Great Lakes Gas Transmission"],
  [/^Northern Border/i, "TRP", "Northern Border", "JV: TC Energy 50% / ONEOK 50%"],
  [/^Gas Transmission - Northwest/i, "TRP", "Gas Transmission Northwest (GTN)"],
  [/^(Bison|Tuscarora|North Baja)/i, "TRP"],
  [/^Portland Natural Gas/i, "TRP", "Portland Natural Gas Transmission (PNGTS)"],
  [/^Iroquois/i, "TRP", "Iroquois", "Joint venture operated by TC Energy"],
  [/^(ONEOK|Viking Gas|Midwestern Gas|Guardian|Crosstex|EnLink|Louisiana Intrastate Gas|Bridgeline)/i, "OKE"],
  [/^Northern Natural Gas/i, "BHE", "Northern Natural Gas"],
  [/^Kern River/i, "BHE", "Kern River"],
  [/^Dominion Transmission/i, "BHE", "Eastern Gas Transmission (ex-Dominion)"],
  [/^(South Carolina PL|Carolina Gas Trans)/i, "BHE", "Carolina Gas Transmission"],
  [/^(Gulf South|Texas Gas Trans|Gulf Crossing)/i, "BWP"],
  [/^Rockies Express/i, "TALL", "Rockies Express (REX)", "JV: Tallgrass 75% / Phillips 66 25%"],
  [/^(Ruby Pipeline|Trailblazer|Pony Express|Tallgrass)/i, "TALL"],
  [/^Alliance Pipeline/i, "PBA", "Alliance Pipeline"],
]

const LIQ_RULES = [
  // [regex on Opername, owner, regex on Pipename (optional), JV note (optional)]
  [/^ENTERPRISE/i, "EPD", /Seaway/i, "JV: Enterprise 50% / Enbridge 50%"],
  [/^ENTERPRISE/i, "EPD"],
  [/^KINDER MORGAN/i, "TMC", /TransMountain|Trans Mountain/i],
  [/^KINDER MORGAN/i, "KMI", /Plantation/i, "JV: Kinder Morgan 51% / ExxonMobil 49%"],
  [/^KINDER MORGAN/i, "KMI"],
  [/^(ENBRIDGE|SPECTRA ENERGY)/i, "ENB"],
  [/^WILLIAMS/i, "WMB"],
  [/^(ENERGY TRANSFER|SUNOCO LOGISTICS|SUNOCO$)/i, "ET"],
  [/^PERMIAN EXPRESS/i, "ET", null, "JV: Energy Transfer / ExxonMobil"],
  [/^TRANSCANADA/i, "SOBO"],
  [/^(MAGELLAN|MIDSTREAM PARTNERS|ONEOK|ENLINK|MEDALLION)/i, "OKE"],
  [/^PLAINS/i, "PAA"],
  [/^(PHILLIPS\s+66|DCP MIDSTREAM)/i, "PSX"],
  [/^(MARATHON|MARKWEST|MPLX)/i, "MPLX"],
  [/^TALLGRASS/i, "TALL"],
  [/^NUSTAR/i, "SUN"],
  [/^(VANTAGE|VERESEN)/i, "PBA"],
]

const PRETTY_OTHER = {
  "COLONIALPIPELINE CO": "Colonial Pipeline", "EXPLORER PIPELINE": "Explorer Pipeline", "BUCKEYE PARTNERS": "Buckeye Partners",
  "KOCH PIPELINE": "Koch Pipeline", "ALYESKA PIPELINE": "Trans-Alaska Pipeline (TAPS)", "TARGA RESOURCES": "Targa Resources",
  "SHELL PIPELINE COMPANY": "Shell Pipeline", "CENTURION PIPELINE": "Centurion Pipeline", "CHS ENERGY": "CHS",
}

const titleCase = s => s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/\bLlc\b/g, "LLC").replace(/\bLp\b/g, "LP")

function classifyGas(op) {
  for (const [re, owner, pretty, jv] of GAS_RULES) if (re.test(op)) return { owner, name: pretty ?? op, jv }
  return { owner: "OTHER", name: op }
}
function classifyLiquid(op, pipe) {
  for (const [re, owner, pipeRe, jv] of LIQ_RULES) {
    if (!re.test(op)) continue
    if (pipeRe && !pipeRe.test(pipe ?? "")) continue
    return { owner, jv }
  }
  return { owner: "OTHER" }
}

// ── Canadian main lines (approximate: no open Canadian GIS layer) ─
const CANADA = [
  ["ENB", "crude", "Enbridge Mainline (Canada)", [[-113.36, 53.57], [-111.30, 52.67], [-109.13, 51.92], [-104.61, 50.45], [-101.24, 49.73], [-97.56, 49.00]]],
  ["ENB", "crude", "Enbridge Line 9 (Sarnia–Montreal)", [[-82.40, 42.97], [-81.25, 42.98], [-80.10, 43.33], [-79.38, 43.70], [-77.38, 44.16], [-76.48, 44.23], [-74.73, 45.02], [-73.55, 45.60]]],
  ["ENB", "crude", "Express Pipeline (Canada)", [[-111.30, 52.67], [-111.00, 51.20], [-110.70, 50.10], [-110.33, 49.00]]],
  ["ENB", "gas", "Westcoast / BC Pipeline", [[-122.69, 58.81], [-120.85, 56.25], [-121.63, 55.70], [-122.75, 53.92], [-122.14, 52.13], [-120.33, 50.67], [-120.79, 50.11], [-121.44, 49.38], [-122.27, 49.00]]],
  ["ENB", "gas", "Maritimes & Northeast (Canada)", [[-61.65, 45.18], [-63.28, 45.36], [-64.78, 46.09], [-66.06, 45.27], [-67.28, 45.19]]],
  ["TRP", "gas", "TC Canadian Mainline", [[-110.00, 50.95], [-107.79, 50.29], [-104.61, 50.45], [-99.95, 49.85], [-97.14, 49.90], [-94.49, 49.77], [-92.84, 49.78], [-89.25, 48.38], [-88.26, 49.01], [-86.53, 49.78], [-83.67, 49.69], [-82.43, 49.42], [-81.02, 49.06], [-79.46, 46.31], [-79.69, 44.39], [-79.38, 43.70]]],
  ["TRP", "gas", "TC Canadian Mainline (eastern leg)", [[-79.46, 46.31], [-75.70, 45.42], [-73.57, 45.50]]],
  ["TRP", "gas", "NGTL (Alberta) + Foothills", [[-118.80, 55.17], [-116.80, 54.40], [-115.69, 54.14], [-113.60, 53.60], [-113.81, 52.27], [-114.07, 51.05], [-114.45, 49.63], [-115.80, 49.40], [-116.18, 49.00]]],
  ["TRP", "gas", "NGTL / Foothills (Empress–Monchy)", [[-113.81, 52.27], [-110.00, 50.95], [-110.00, 50.60], [-107.85, 49.00]]],
  ["TRP", "gas", "Coastal GasLink → LNG Canada", [[-120.24, 55.76], [-121.63, 55.70], [-124.25, 54.44], [-124.01, 54.02], [-125.76, 54.23], [-126.65, 54.40], [-128.60, 54.50], [-128.65, 54.05]], "TC Energy 35% (operator)"],
  ["SOBO", "crude", "Keystone (Canada)", [[-111.30, 52.67], [-109.00, 51.90], [-104.60, 50.50], [-99.30, 49.95], [-98.30, 49.90], [-97.97, 49.00]]],
  ["TMC", "crude", "Trans Mountain (sold by Kinder Morgan in 2018)", [[-113.49, 53.54], [-116.44, 53.58], [-117.57, 53.40], [-118.08, 52.87], [-119.27, 52.83], [-119.30, 52.10], [-120.33, 50.67], [-120.79, 50.11], [-121.44, 49.38], [-122.95, 49.27]]],
  ["PBA", "gas", "Alliance Pipeline (Canada)", [[-119.68, 55.85], [-118.80, 55.20], [-115.70, 54.10], [-113.50, 53.40], [-111.30, 52.70], [-109.10, 51.90], [-106.00, 50.60], [-103.60, 49.50], [-102.95, 49.00]]],
]


// ── capacity: gas (EIA state-to-state, 2025) ─────────────────────
const gasCap = JSON.parse(fs.readFileSync(`${WORK}/prep/gas_capacity.json`, "utf8"))
const normGas = s => s.toLowerCase()
  .replace(/\(.*?\)/g, " ")
  .replace(/\bp\s*l\b|\bpl\b|\bpipeline\b|\bpipe line\b/g, " pl ")
  .replace(/\btransmission\b|\btrans\b/g, " trans ")
  .replace(/\bnatural\b|\bnat\b/g, " nat ")
  .replace(/\b(company|co|corp|corporation|llc|lp|inc|ltd|the)\b/g, " ")
  .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()
const gasIndex = Object.entries(gasCap.pipelines).map(([name, cap]) => ({ name, cap, n: normGas(name) }))
const GAS_ALIAS = {   // HIFLD operator → EIA pipeline name, where normalization doesn't line up
  "Natural Gas PL Co of Am": "Nat Gas P L Co Of America",
  "Gas Transmission - Northwest": "Gas Transmission Northwest",
  "Gulfstream Pipeline Co": "Gulfstream Natural Gas System",
  "Enable Gas Transmission": "Enable Gas Transmission, LLC",
  "Mississippi River Trans Corp": "Enable Mississippi River Transmission",
  "Alliance Pipeline System": "Alliance Pipeline Co",
  "Ozark Gas Transmission, LLC": "Ozark Gas Tranmission",
  "South Carolina PL Corp": "Dominion Carolina Gas Transmission",
}
const gasUnmatched = []
function gasCapacity(op) {
  if (GAS_ALIAS[op]) {
    const hit = gasIndex.find(g => g.name.toLowerCase().startsWith(GAS_ALIAS[op].toLowerCase().slice(0, 18)))
    if (hit) return hit
  }
  const n = normGas(op)
  let hit = gasIndex.find(g => g.n === n)
  if (!hit) {
    const toks = n.split(" ").filter(t => !["pl", "gas", "trans", "nat"].includes(t))
    const key = toks.slice(0, 2).join(" ")
    if (key.length >= 4) hit = gasIndex.find(g => {
      const gt = g.n.split(" ").filter(t => !["pl", "gas", "trans", "nat"].includes(t))
      return gt.slice(0, 2).join(" ") === key
    })
  }
  return hit ?? null
}

// ── capacity: liquids (EIA liquids projects DB unless noted) ──────
// [operator regex, pipename regex, b/d, source note]
const LIQ_CAP = [
  [/ENTERPRISE/i, /^ATEX/i, 190000, "EIA: ATEX 2014 + 2017/2022 expansions"],
  [/ENTERPRISE/i, /^Aegis/i, 400000, "EIA: Aegis ethane + 2018 expansion"],
  [/ENTERPRISE/i, /^Shin Oak/i, 550000, "EIA: Shin Oak + expansion"],
  [/ENTERPRISE/i, /^Texas Express/i, 370000, "EIA: Texas Express + 2020 expansion"],
  [/ENTERPRISE/i, /Midland to Sealy|Sealy to ECHO/i, 620000, "EIA: Midland-to-Sealy + expansion"],
  [/ENTERPRISE/i, /^Seaway/i, 950000, "EIA: Seaway reversal, expansions and twin"],
  [/ENTERPRISE/i, /Eagle Ford/i, 600000, "EIA: Eagle Ford JV pipeline + expansion"],
  [/ENTERPRISE/i, /^Rancho/i, 1000000, "EIA: Rancho II"],
  [/ENTERPRISE/i, /^Bahia/i, 600000, "EIA: Bahia (2025)"],
  [/ENBRIDGE|SPECTRA/i, /^Mainline/i, 3100000, "Enbridge: 2025 Mainline throughput"],
  [/ENBRIDGE|SPECTRA/i, /^Flanagan/i, 585000, "EIA: Flanagan South"],
  [/ENBRIDGE|SPECTRA/i, /^Spearhead/i, 190000, "EIA: Spearhead"],
  [/KINDER/i, /^Double H/i, 84000, "EIA: Double H"],
  [/KINDER/i, /^Cochin/i, 95000, "EIA: Cochin reversal"],
  [/KINDER/i, /^Utopia/i, 50000, "EIA: Utopia"],
  [/TRANSCANADA/i, /^Keystone/i, 591000, "EIA: Keystone + Cushing extension"],
  [/TRANSCANADA/i, /Gulf Coast/i, 700000, "EIA: Keystone Gulf Coast"],
  [/ENERGY TRANSFER/i, /Dakota Access/i, 705000, "EIA: Dakota Access + expansion"],
  [/ENERGY TRANSFER/i, /^ETCO/i, 525000, "EIA: Energy Transfer Crude Oil Pipeline"],
  [/ENERGY TRANSFER/i, /^Bayou Bridge/i, 480000, "EIA: Bayou Bridge"],
  [/PHILLIPS\s+66/i, /^Gray Oak/i, 900000, "EIA: Gray Oak"],
  [/PLAINS/i, /^Cactus/i, 1060000, "EIA: Cactus I (incl. expansions) + Cactus II"],
  [/PLAINS/i, /^Diamond/i, 200000, "EIA: Diamond"],
  [/PLAINS/i, /^CK Red River/i, 235000, "EIA: Red River"],
  [/EPIC/i, /^EPIC Crude/i, 600000, "EIA: EPIC Crude"],
  [/SHELL/i, /^Capline/i, 1300000, "EIA: Capline reversal (nameplate)"],
  [/TALLGRASS/i, /^Pony Express/i, 400000, "EIA: Pony Express conversion + pump upgrades"],
  [/MAGELLAN/i, /^Saddlehorn/i, 340000, "EIA: Saddlehorn/Grand Mesa"],
  [/MAGELLAN/i, /^BridgeTex/i, 300000, "EIA: BridgeTex"],
  [/MAGELLAN/i, /^Longhorn/i, 225000, "EIA: Longhorn"],
  [/TARGA/i, /^Grand Prix/i, 450000, "EIA: Grand Prix (North Texas–Mont Belvieu)"],
  [/ONEOK/i, /^Elk Creek/i, 480000, "EIA: Elk Creek phases 1–2"],
  [/DCP/i, /^Southern Hills/i, 150000, "EIA: Southern Hills"],
  [/SUNOCO LOGISTICS/i, /^Mariner East 2/i, 275000, "EIA: Mariner East 2"],
  [/SUNOCO LOGISTICS/i, /^Mariner West/i, 50000, "EIA: Mariner West"],
  [/VANTAGE/i, /^Vantage/i, 68000, "EIA: Vantage"],
  [/NGL LOGISTICS/i, /^Front Range/i, 250000, "EIA: Front Range + expansion"],
  [/COLONIAL/i, /^Colonial/i, 2500000, "Colonial Pipeline: ~2.5M b/d system capacity"],
]
function liqCapacity(op, pipe) {
  for (const [o, p, cap, note] of LIQ_CAP) if (o.test(op) && p.test(pipe ?? "")) return { cap, note }
  return null
}
const CANADA_CAP = {
  "Enbridge Mainline (Canada)": [3100000, "Enbridge: 2025 Mainline throughput"],
  "Trans Mountain (sold by Kinder Morgan in 2018)": [890000, "Trans Mountain: capacity after the 2024 expansion"],
  "Keystone (Canada)": [591000, "EIA: Keystone + Cushing extension"],
}

const fmtGas = mmcfd => mmcfd >= 1000 ? `${(mmcfd / 1000).toFixed(1)} Bcf/d` : `${Math.round(mmcfd)} MMcf/d`
const fmtLiq = bpd => bpd >= 1e6 ? `${(bpd / 1e6).toFixed(1)}M b/d` : `${Math.round(bpd / 1000)}k b/d`

// ── load & group ────────────────────────────────────────────────
function layer(key) {
  return fs.readdirSync(`${WORK}/eia_raw`).filter(f => f.startsWith(key + "_p")).sort()
    .flatMap(f => JSON.parse(fs.readFileSync(`${WORK}/eia_raw/${f}`, "utf8")).features)
}
const inFrame = c => c[0] > -130 && c[0] < -55 && c[1] > 22 && c[1] < 61
const groups = new Map()
function add(owner, commodity, name, operator, jv, coordsList, cap, approx = false) {
  const key = `${owner}|${commodity}|${name}`
  let g = groups.get(key)
  if (!g) { g = { owner, c: commodity, n: name, o: operator, jv, mi: 0, parts: [], ax: approx, cap }; groups.set(key, g) }
  else if (cap && (!g.cap || cap.v > g.cap.v)) { g.cap = cap; g.o = operator }   // keep the largest capacity in a merged system
  for (const c of coordsList) {
    if (!c.length || !c.some(inFrame)) continue
    g.mi += miles(c)
    const d = lineToPath(proj, c, W, H)
    if (d) g.parts.push(d)
  }
}

const seenGas = new Map()
for (const f of layer("gas")) {
  const p = f.properties
  const op = (p.Operator ?? "Unknown").trim()
  const { owner, name, jv } = classifyGas(op)
  if (!seenGas.has(op)) {
    const hit = gasCapacity(op)
    seenGas.set(op, hit ? { v: hit.cap / 6, vt: `${fmtGas(hit.cap)} peak capacity (EIA ${gasCap.year}, ${hit.name})` } : null)
  }
  add(owner, "gas", name, op, jv, linesOf(f.geometry), seenGas.get(op))
}
for (const [key, commodity] of [["crude", "crude"], ["ngl", "ngl"], ["products", "products"]]) {
  for (const f of layer(key)) {
    const p = f.properties
    const op = (p.Opername ?? "Unknown").trim()
    const pipe = (p.Pipename ?? "").trim()
    const { owner, jv } = classifyLiquid(op, pipe)
    const opName = PRETTY_OTHER[op] ?? titleCase(op)
    const lc = liqCapacity(op, pipe)
    add(owner, commodity, pipe || opName, opName, jv, linesOf(f.geometry),
        lc ? { v: lc.cap / 1000, vt: `${fmtLiq(lc.cap)} capacity (${lc.note})` } : null)
  }
}
for (const [owner, c, name, coords, jv] of CANADA) {
  const cc = CANADA_CAP[name]
  add(owner, c, name, name, jv, [coords], cc ? { v: cc[0] / 1000, vt: `${fmtLiq(cc[0])} (${cc[1]})` } : null, true)
}

// ── places, basemap, emit ───────────────────────────────────────
const places = place(proj, [
  ["Houston", -95.37, 29.76, "city"], ["Chicago", -87.63, 41.88, "city"], ["New York", -74.0, 40.71, "city"],
  ["Los Angeles", -118.24, 34.05, "city"], ["Denver", -104.99, 39.74, "city"], ["Calgary", -114.07, 51.05, "city"],
  ["Edmonton", -113.49, 53.54, "city"], ["Vancouver", -123.12, 49.28, "city"], ["Toronto", -79.38, 43.65, "city"],
  ["Atlanta", -84.39, 33.75, "city"], ["Seattle", -122.33, 47.61, "city"],
  ["Cushing (crude hub)", -96.77, 35.98, "hub"], ["Henry Hub (gas)", -92.17, 30.06, "hub"],
  ["Mont Belvieu (NGLs)", -94.89, 29.85, "hub"], ["Hardisty (Canadian crude)", -111.30, 52.67, "hub"],
  ["Permian (Midland)", -102.08, 31.99, "hub"], ["Marcellus/Utica", -80.3, 40.2, "hub"],
  ["Sabine Pass LNG", -93.87, 29.73, "lng"], ["Corpus Christi LNG", -97.40, 27.80, "lng"],
])
const base = basemap(d3, projClip, WORK, "na")
const lines = [...groups.values()].filter(g => g.parts.length).map((g, i) => ({
  id: i, w: g.owner, c: g.c, n: g.n, o: g.o, jv: g.jv, mi: Math.round(g.mi), ax: g.ax || undefined,
  v: g.cap ? r1(g.cap.v) : undefined, vt: g.cap?.vt, d: g.parts.join(""),
}))
const owners = Object.fromEntries(Object.entries(OWNERS).map(([id, o]) => {
  const totals = { gas: 0, crude: 0, ngl: 0, products: 0 }
  for (const l of lines) if (l.w === id && !l.ax) totals[l.c] += l.mi
  return [id, { name: o.name, ticker: o.ticker, color: o.color, onList: !!o.candidate, totals }]
}))
const doc = {
  w: W, h: H, built: new Date().toISOString().slice(0, 10),
  source: "Routes: EIA pipeline layers via HIFLD (gas Dec 2025, crude Nov 2025, NGL Apr 2026, products Jun 2026). Capacity: EIA U.S. State-to-State Capacity (Jan 2026) for gas; EIA Liquids Pipeline Projects database for liquids built or expanded since 2010; company figures for Enbridge's Mainline, Colonial and Trans Mountain. Canadian main lines drawn approximately.",
  base, places, owners,
  categories: [{ id: "gas", label: "Natural gas" }, { id: "crude", label: "Crude oil" }, { id: "ngl", label: "NGLs" }, { id: "products", label: "Refined products" }],
  lines,
  scale: { kind: "line", unit: "boe/d", max: 3100, transform: "sqrt", minPx: 0.8, maxPx: 6,
           legend: [{ v: 100, label: "100k boe/d" }, { v: 500, label: "500k" }, { v: 1000, label: "1M" }, { v: 3000, label: "3M" }],
           noData: "no published capacity" },
  totalsUnit: "mi",
}
fs.writeFileSync(OUT, JSON.stringify(doc))

const withCap = lines.filter(l => l.v != null)
console.log("lines:", lines.length, "with capacity:", withCap.length, "bytes:", fs.statSync(OUT).size)
const capMi = id => lines.filter(l => l.w === id && l.v != null && !l.ax).reduce((t, l) => t + l.mi, 0)
for (const id of ["KMI", "WMB", "EPD", "ENB", "ET", "TRP", "OKE", "BHE"]) {
  const tot = Object.values(owners[id].totals).reduce((a, b) => a + b, 0)
  console.log(`${id}: ${tot.toLocaleString()} mi, ${Math.round(100 * capMi(id) / tot)}% of miles have capacity`)
}
const bigNoCap = [...seenGas.entries()].filter(([, v]) => !v).map(([op]) => op)
const gasMi = op => lines.filter(l => l.o === op).reduce((t, l) => t + l.mi, 0)
console.log("largest gas operators without capacity:", bigNoCap.sort((a, b) => gasMi(b) - gasMi(a)).slice(0, 25).map(op => `${op} (${gasMi(op)})`).join("; "))
