// ─────────────────────────────────────────────────────────────────
//  pipeline-companies.ts  —  Profiles for the four midstream
//  candidates on the GDP+ stalwarts page, plus the major owners
//  that are NOT on the list. Feeds /stalwarts/pipelines.
//
//  Mixes are full-year 2025 segment earnings:
//    ENB — adjusted EBITDA by segment, company release (Feb 2026), exact.
//    KMI — adjusted segment EBDA, company release (Jan 2026), rounded.
//    EPD — gross operating margin by segment, secondary summary, rounded.
//    WMB — only the Transmission, Power & Gulf total was confirmed
//          (secondary summary); the rest is shown as one block.
// ─────────────────────────────────────────────────────────────────

export type PipelineOwnerId = "WMB" | "KMI" | "EPD" | "ENB"

export interface PipelineCompany {
  id:        PipelineOwnerId
  name:      string
  tagline:   string
  footprint: string
  systems:   { name: string; desc: string }[]
  otherBusinesses: string[]
  mix:       { label: string; pct: number }[]
  mixBasis:  string
  watch:     string
}

export const PIPELINE_COMPANIES: PipelineCompany[] = [
  {
    id: "KMI", name: "Kinder Morgan",
    tagline: "The largest natural-gas network in the US",
    footprint: "About 78,000 miles of pipelines, 136 terminals and 700+ Bcf of gas storage; delivers more than 40% of the gas feeding US LNG export plants.",
    systems: [
      { name: "Tennessee Gas Pipeline", desc: "Gulf Coast and Marcellus to the Northeast; a key LNG feed line." },
      { name: "El Paso Natural Gas", desc: "Permian and San Juan gas to Arizona, Southern California and Mexico." },
      { name: "NGPL (operated JV)", desc: "Permian and Midcontinent gas to Chicago." },
      { name: "Southern Natural Gas (50%)", desc: "Gulf Coast to Georgia, Alabama and the Southeast." },
      { name: "Texas intrastate + Permian Highway / Gulf Coast Express", desc: "Permian gas to Houston, Corpus Christi and the LNG plants." },
      { name: "Colorado Interstate / Wyoming Interstate", desc: "Rockies gas." },
    ],
    otherBusinesses: [
      "Products pipelines (~13% of segment earnings): gasoline, diesel and jet fuel — the Pacific (SFPP) system, Calnev, Plantation (51%) and Central Florida lines.",
      "Terminals (~13%): one of the largest independent operators of liquids and bulk storage terminals, plus Jones Act tankers.",
      "CO2 (~7%): CO2 pipelines and enhanced oil recovery in the Permian plus renewable natural gas — the one piece with real commodity-price exposure.",
    ],
    mix: [
      { label: "Natural gas pipelines", pct: 67 },
      { label: "Products pipelines", pct: 13 },
      { label: "Terminals", pct: 13 },
      { label: "CO2 & energy transition", pct: 7 },
    ],
    mixBasis: "2025 adjusted segment EBDA (company release, rounded)",
    watch: "Sold Trans Mountain to Canada's government in 2018 — what's left is almost entirely US.",
  },
  {
    id: "WMB", name: "Williams",
    tagline: "Transco — the gas main for the East Coast",
    footprint: "Interstate gas lines from the Gulf Coast and Rockies to both coasts, plus a large gathering business in the Marcellus/Utica, Haynesville and Rockies.",
    systems: [
      { name: "Transco", desc: "South Texas to New York City, ~10,000 miles with loops — the largest-volume interstate gas pipeline in the US. Feeds Southeast power plants, Gulf Coast LNG and the Mid-Atlantic." },
      { name: "Northwest Pipeline", desc: "Rockies and Canadian gas to the Pacific Northwest." },
      { name: "MountainWest", desc: "Utah/Wyoming interstate system, bought in 2023." },
      { name: "Gulfstream (50%, with Enbridge)", desc: "Mobile Bay across the Gulf to Florida." },
    ],
    otherBusinesses: [
      "Gathering & processing: collecting gas at the wellhead in the Marcellus/Utica, Haynesville, Rockies and Eagle Ford — paid on volume, so it moves with drilling. This is the least toll-road-like part of the business.",
      "Offshore Gulf of Mexico pipelines and platforms, gas storage, and gas/NGL marketing.",
      "Power innovation: building gas-fired power plants dedicated to data centers — a new, contracted, utility-like line.",
    ],
    mix: [
      { label: "Transmission, power & Gulf", pct: 48 },
      { label: "Gathering, processing & marketing", pct: 52 },
    ],
    mixBasis: "2025 adjusted EBITDA $7.75B; split from a secondary summary, approximate",
    watch: "About half of earnings is wellhead gathering, which depends on drilling activity.",
  },
  {
    id: "EPD", name: "Enterprise Products",
    tagline: "The NGL machine on the Gulf Coast",
    footprint: "The largest US network for natural-gas liquids — ethane, propane, butanes — feeding Mont Belvieu, the world's biggest NGL hub, and Gulf Coast export docks.",
    systems: [
      { name: "Mid-America (MAPL) & Seminole", desc: "Rockies, Midcontinent and Permian NGLs to Mont Belvieu." },
      { name: "ATEX & Aegis", desc: "Ethane from Appalachia and the Permian to Gulf Coast petrochemical plants." },
      { name: "Shin Oak & Chaparral", desc: "Permian NGLs to Mont Belvieu." },
      { name: "Dixie", desc: "Propane to the Southeast." },
      { name: "Midland-to-ECHO & Seaway (50%, with Enbridge)", desc: "Permian and Cushing crude to Houston." },
      { name: "TEPPCO", desc: "Refined products from the Gulf Coast to the Midwest." },
    ],
    otherBusinesses: [
      "Fractionators at Mont Belvieu that split raw NGLs into ethane, propane and butanes.",
      "Export terminals for LPG, ethane, propylene and crude on the Houston Ship Channel and Neches River.",
      "Petrochemical plants (propylene, octane enhancement) where margins move with spreads.",
      "Natural gas: a large Texas intrastate system and Acadian Gas in Louisiana.",
    ],
    mix: [
      { label: "NGL pipelines & services", pct: 55 },
      { label: "Natural gas", pct: 16 },
      { label: "Crude oil", pct: 15 },
      { label: "Petrochemical & refined products", pct: 14 },
    ],
    mixBasis: "2025 gross operating margin ~$10.0B (secondary summary, rounded)",
    watch: "A partnership: issues a K-1, and inside an IRA its income can create UBTI.",
  },
  {
    id: "ENB", name: "Enbridge",
    tagline: "Canada's crude conveyor belt — plus a gas utility",
    footprint: "Its Mainline carries the majority of Canadian crude exports into the US (3.1 million barrels a day in 2025). It also owns major US gas pipelines and, since 2024, gas utilities in Ontario, Ohio, Utah and North Carolina.",
    systems: [
      { name: "Mainline + Lakehead", desc: "Alberta → Superior, WI → Chicago and Sarnia (Lines 3, 5, 61, 67, 78…) — the world's longest crude oil system." },
      { name: "Express–Platte", desc: "Alberta → Wyoming → Illinois." },
      { name: "Flanagan South, Spearhead & Seaway (50%)", desc: "Chicago → Cushing → Houston." },
      { name: "Gray Oak (stake) & Ingleside terminal", desc: "Permian crude to Corpus Christi for export." },
      { name: "Texas Eastern & Algonquin", desc: "Gulf Coast and Appalachian gas to New York and New England." },
      { name: "Westcoast (BC)", desc: "Northern BC gas to Vancouver and the US border." },
      { name: "Sabal Trail, NEXUS, Vector, SESH (JVs)", desc: "Florida, Ohio–Michigan, Chicago–Ontario and Gulf Coast links." },
    ],
    otherBusinesses: [
      "Gas utilities (21% of EBITDA): Enbridge Gas Ontario, plus the Ohio, Utah/Wyoming/Idaho and North Carolina utilities bought from Dominion in 2024.",
      "Renewable power (3%): onshore wind and solar in North America, offshore wind in Europe.",
    ],
    mix: [
      { label: "Liquids pipelines", pct: 49 },
      { label: "Gas transmission", pct: 27 },
      { label: "Gas distribution & storage", pct: 21 },
      { label: "Renewable power", pct: 3 },
    ],
    mixBasis: "2025 adjusted EBITDA C$19.95B (company release)",
    watch: "Reports in C$. The most utility-like of the four: nearly all EBITDA is cost-of-service or contracted.",
  },
]

/** The big owners that are NOT on the list. */
export const OTHER_OWNERS: { id: string; name: string; desc: string }[] = [
  { id: "ET",   name: "Energy Transfer", desc: "The other giant: Rover, Panhandle, Transwestern, Florida Gas (50%), Dakota Access, Mariner East. A partnership with a history of aggressive financing." },
  { id: "TRP",  name: "TC Energy", desc: "Columbia and ANR in the US; NGTL and the Canadian Mainline in Canada. Spun off the Keystone oil line as South Bow in 2024." },
  { id: "OKE",  name: "ONEOK", desc: "Bakken and Midcontinent NGL lines, plus Magellan's refined-products network (2023) and EnLink (2025)." },
  { id: "BHE",  name: "Berkshire Hathaway Energy", desc: "Northern Natural Gas — the longest single system on the map — plus Kern River and Eastern Gas Transmission. Only ownable through Berkshire." },
  { id: "BWP",  name: "Boardwalk (Loews)", desc: "Gulf South and Texas Gas Transmission." },
  { id: "PAA",  name: "Plains, Phillips 66, MPLX", desc: "Crude and refined-products systems tied to the Permian, Cushing and their refineries." },
]
