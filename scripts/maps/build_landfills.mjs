// Build public/data/maps/landfills.json for /stalwarts/landfills.
// Usage: node build_landfills.mjs <work_dir> <out_json>
//   <work>/prep/landfills.json — EPA LMOP Landfill and LFG Energy Project Database (prep_sheets.py)
// Volume: annual waste acceptance (tons/yr) as reported to EPA LMOP.

import fs from "fs"
import { loadD3, fitBox, basemap, place, r1 } from "./maplib.mjs"

const WORK = process.argv[2]
const OUT  = process.argv[3]
const d3 = await loadD3(WORK)
const W = 1100, H = 700
const BOX = [[-124.8, 24.4], [-66.8, 49.4]]
const mk = () => d3.geoConicConformal().rotate([96, 0]).parallels([33, 45])
const proj = fitBox(mk(), W, H, BOX)
const projClip = fitBox(mk(), W, H, BOX).clipExtent([[-2, -2], [W + 2, H + 2]])

const OWNERS = {
  WM:     { name: "WM (Waste Management)", ticker: "WM",   onList: true,  color: "#34d399", re: /^WM\b|Waste Management/i },
  RSG:    { name: "Republic Services",      ticker: "RSG",  onList: true,  color: "#60a5fa", re: /Republic Services|Allied Waste|Browning|\bBFI\b/i },
  WCN:    { name: "Waste Connections",      ticker: "WCN",  onList: true,  color: "#fbbf24", re: /Waste Connections|Progressive Waste|\bIESI\b/i },
  GFL:    { name: "GFL Environmental",      ticker: "GFL",  onList: false, color: "#f472b6", re: /\bGFL\b/i },
  CWST:   { name: "Casella",                ticker: "CWST", onList: false, color: "#a78bfa", re: /Casella/i },
  PRIV:   { name: "Other private owners",   ticker: null,   onList: false, color: "#8b93a5" },
  PUBLIC: { name: "Cities, counties & other public", ticker: null, onList: false, color: "#5b6478" },
}
const COMPANIES = ["WM", "RSG", "WCN", "GFL", "CWST"]
const match = s => COMPANIES.find(id => s && OWNERS[id].re.test(s))

const raw = JSON.parse(fs.readFileSync(`${WORK}/prep/landfills.json`, "utf8"))
const pts = []
const totals = Object.fromEntries(Object.keys(OWNERS).map(k => [k, { open: 0, closed: 0, tons: 0, wip: 0, operated: 0 }]))
const fmtT = t => t >= 1e6 ? `${(t / 1e6).toFixed(1)}M` : `${Math.round(t / 1e3)}k`

for (const l of raw) {
  if (l.lon < -125 || l.lon > -66 || l.lat < 24 || l.lat > 50) continue   // lower 48 only
  const ownMatch = match(l.owner)
  const opMatch = match(l.operator)
  let w = ownMatch ?? opMatch
  let st = ownMatch ? "owned" : opMatch ? "operated" : null
  if (!w) w = (l.ownType === "Private") ? "PRIV" : "PUBLIC"
  const open = l.status === "Open"
  const recent = (l.acceptYear ?? 0) >= 2015
  const accept = open && recent && l.accept > 0 ? l.accept : 0
  const t = totals[w]
  if (open) t.open++; else t.closed++
  t.tons += accept; t.wip += l.wip ?? 0
  if (st === "operated" && open) t.operated++
  const [x, y] = proj([l.lon, l.lat])
  const bits = []
  if (accept) bits.push(`${fmtT(accept)} tons/yr accepted (${l.acceptYear})`)
  else if (open) bits.push("open — no recent tonnage reported")
  else bits.push(`closed${l.closes ? ` (${l.closes})` : ""}`)
  if (l.wip) bits.push(`${fmtT(l.wip)} tons in place`)
  const who = st === "operated" ? `Operated for ${l.owner ?? "a public owner"}` : (l.owner ?? "Owner not reported")
  pts.push({
    id: l.id, w, c: open ? "open" : "closed", n: l.name ?? "Landfill",
    x: r1(x), y: r1(y), v: accept / 1e6, vt: bits.join(" · "),
    sub: `${l.city ? l.city + ", " : ""}${l.state ?? ""} · ${who}`,
    st: open ? (st === "operated" ? "ring" : "fill") : "hollow",
  })
}

const owners = Object.fromEntries(Object.entries(OWNERS).map(([id, o]) => [id, {
  name: o.name, ticker: o.ticker, color: o.color, onList: o.onList,
  totals: { open: totals[id].open, closed: totals[id].closed },
  extra: { tonsPerYear: Math.round(totals[id].tons), wip: Math.round(totals[id].wip), operated: totals[id].operated },
}]))

const places = place(proj, [
  ["New York", -74.0, 40.71, "city"], ["Chicago", -87.63, 41.88, "city"], ["Los Angeles", -118.24, 34.05, "city"],
  ["Houston", -95.37, 29.76, "city"], ["Phoenix", -112.07, 33.45, "city"], ["Atlanta", -84.39, 33.75, "city"],
  ["Dallas", -96.80, 32.78, "city"], ["Denver", -104.99, 39.74, "city"], ["Seattle", -122.33, 47.61, "city"],
  ["Miami", -80.19, 25.76, "city"], ["Las Vegas", -115.14, 36.17, "city"], ["San Francisco", -122.42, 37.77, "city"],
])
const base = basemap(d3, projClip, WORK, "na")
const doc = {
  w: W, h: H, built: new Date().toISOString().slice(0, 10),
  source: "EPA Landfill Methane Outreach Program (LMOP) Landfill and LFG Energy Project Database, Sept 2024 release. Tonnage is each landfill's most recent annual waste acceptance reported to EPA (mostly 2022; older than 2015 is treated as unknown). Lower 48 only; Canada not covered.",
  base, places, owners,
  categories: [{ id: "open", label: "Open landfills" }, { id: "closed", label: "Closed" }],
  points: pts.sort((a, b) => b.v - a.v),
  scale: { kind: "point", unit: "tons/yr", max: 4, transform: "sqrt", minPx: 1.6, maxPx: 15,
           legend: [{ v: 0.25, label: "250k t/yr" }, { v: 1, label: "1M" }, { v: 3, label: "3M" }] },
  totalsUnit: "open",
}
fs.writeFileSync(OUT, JSON.stringify(doc))
console.log("points:", pts.length, "bytes:", fs.statSync(OUT).size, "max t/yr:", Math.max(...pts.map(p => p.v)).toFixed(2), "M")
for (const id of Object.keys(OWNERS)) console.log(id, totals[id].open, "open,", totals[id].closed, "closed,", (totals[id].tons / 1e6).toFixed(1), "Mt/yr,", totals[id].operated, "operated")
