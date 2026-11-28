// Build public/data/maps/railroads.json for /stalwarts/railroads.
// Usage: node build_railroads.mjs <work_dir> <out_json>
//   <work>/rail_raw/rail_p*.json — BTS NTAD North American Rail Network Lines, Class I view
// Volume proxy: number of main tracks (railroads add track where traffic demands it).

import fs from "fs"
import { loadD3, fitBox, lineToPath, linesOf, basemap, place, r1 } from "./maplib.mjs"

const WORK = process.argv[2]
const OUT  = process.argv[3]
const d3 = await loadD3(WORK)
const W = 1100, H = 860
const BOX = [[-127, 15.5], [-60, 58]]
const mk = () => d3.geoConicConformal().rotate([96, 0]).parallels([25, 50])
const proj = fitBox(mk(), W, H, BOX)
const projClip = fitBox(mk(), W, H, BOX).clipExtent([[-2, -2], [W + 2, H + 2]])

const OWNERS = {
  UP:   { name: "Union Pacific",                 ticker: "UNP", onList: true,  color: "#fbbf24" },
  CSXT: { name: "CSX",                           ticker: "CSX", onList: true,  color: "#60a5fa" },
  CN:   { name: "Canadian National",             ticker: "CNI", onList: true,  color: "#f87171" },
  CPKC: { name: "Canadian Pacific Kansas City",  ticker: "CP",  onList: true,  color: "#34d399" },
  BNSF: { name: "BNSF (Berkshire Hathaway)",     ticker: "BRK", onList: false, color: "#fb923c" },
  NS:   { name: "Norfolk Southern (UNP merger pending)", ticker: "NSC", onList: false, color: "#c4b5fd" },
}

const files = fs.readdirSync(`${WORK}/rail_raw`).filter(f => f.startsWith("rail_p")).sort()
const groups = new Map()
const stats = Object.fromEntries(Object.keys(OWNERS).map(k => [k, { main: 0, branch: 0, multi: 0, byCountry: {} }]))
const titleCase = s => (s ?? "").toLowerCase().replace(/\b\w/g, c => c.toUpperCase())

for (const fn of files) {
  for (const f of JSON.parse(fs.readFileSync(`${WORK}/rail_raw/${fn}`, "utf8")).features) {
    const p = f.properties
    const owner = p.RROWNER1
    if (!OWNERS[owner]) continue
    const main = p.NET === "M"
    const tracks = Math.max(1, Math.min(p.TRACKS ?? 1, 4))
    const cls = main ? Math.min(tracks, 3) : 0            // 0 = branch / industrial
    const st = stats[owner]
    const mi = p.MILES ?? 0
    if (main) { st.main += mi; if (tracks >= 2) st.multi += mi } else st.branch += mi
    st.byCountry[p.COUNTRY] = (st.byCountry[p.COUNTRY] ?? 0) + mi
    const div = titleCase(p.DIVISION) || "—"
    const key = `${owner}|${div}|${cls}`
    let g = groups.get(key)
    if (!g) {
      g = { w: owner, c: main ? "main" : "branch", div, cls, mi: 0, parts: [], subs: new Map() }
      groups.set(key, g)
    }
    g.mi += mi
    if (p.SUBDIV) g.subs.set(titleCase(p.SUBDIV), (g.subs.get(titleCase(p.SUBDIV)) ?? 0) + mi)
    for (const c of linesOf(f.geometry)) {
      const d = lineToPath(proj, c, W, H, 0.45)
      if (d) g.parts.push(d)
    }
  }
}

const CLS_TXT = ["Branch / industrial track", "Single-track main line", "Double-track main line", "Triple-track or more"]
const lines = [...groups.values()].filter(g => g.parts.length).map((g, i) => {
  const subs = [...g.subs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => s)
  return {
    id: i, w: g.w, c: g.c, n: `${g.div} Division`, o: subs.length ? `Subdivisions: ${subs.join(", ")}${g.subs.size > 3 ? "…" : ""}` : undefined,
    mi: Math.round(g.mi), v: g.cls, vt: CLS_TXT[g.cls], d: g.parts.join(""),
  }
})

const owners = Object.fromEntries(Object.entries(OWNERS).map(([id, o]) => {
  const st = stats[id]
  return [id, {
    ...o,
    totals: { main: Math.round(st.main), branch: Math.round(st.branch) },
    extra: {
      multiShare: st.main ? st.multi / st.main : 0,
      byCountry: Object.fromEntries(Object.entries(st.byCountry).map(([k, v]) => [k, Math.round(v)])),
    },
  }]
}))

const places = place(proj, [
  ["Chicago", -87.63, 41.88, "hub"], ["Kansas City", -94.58, 39.10, "hub"], ["Memphis", -90.05, 35.15, "city"],
  ["New Orleans", -90.07, 29.95, "city"], ["Houston", -95.37, 29.76, "city"], ["Laredo (Mexico gateway)", -99.51, 27.53, "hub"],
  ["LA / Long Beach ports", -118.22, 33.75, "hub"], ["Seattle / Tacoma", -122.33, 47.45, "city"], ["Vancouver", -123.12, 49.28, "hub"],
  ["Prince Rupert", -130.32, 54.31, "hub"], ["Winnipeg", -97.14, 49.90, "city"], ["Calgary", -114.07, 51.05, "city"],
  ["Toronto", -79.38, 43.65, "city"], ["Montreal", -73.57, 45.50, "city"], ["Halifax", -63.57, 44.65, "hub"],
  ["Mexico City", -99.13, 19.43, "city"], ["Lázaro Cárdenas port", -102.19, 17.96, "hub"], ["Atlanta", -84.39, 33.75, "city"],
  ["Jacksonville", -81.66, 30.33, "city"], ["Norfolk port", -76.29, 36.85, "hub"], ["New York / NJ", -74.0, 40.71, "city"],
  ["Denver", -104.99, 39.74, "city"], ["Salt Lake City", -111.89, 40.76, "city"], ["Omaha", -95.94, 41.26, "city"],
])
const base = basemap(d3, projClip, WORK, "na")
const doc = {
  w: W, h: H, built: new Date().toISOString().slice(0, 10),
  source: "Routes and track counts: BTS / FRA North American Rail Network (NTAD), Class I view, 2026. Lines are coloured by owner of record (trackage rights not shown).",
  base, places, owners,
  categories: [{ id: "main", label: "Main lines" }, { id: "branch", label: "Branch & industrial" }],
  lines,
  scale: { kind: "line", unit: "tracks", max: 3, transform: "linear", minPx: 0.7, maxPx: 3.6,
           legend: [{ v: 1, label: "1 main track" }, { v: 2, label: "2 tracks" }, { v: 3, label: "3+ tracks" }] },
  totalsUnit: "mi",
}
fs.writeFileSync(OUT, JSON.stringify(doc))
console.log("lines:", lines.length, "bytes:", fs.statSync(OUT).size)
for (const [id, o] of Object.entries(owners)) console.log(id, o.totals, `multi ${(o.extra.multiShare * 100).toFixed(0)}%`, o.extra.byCountry)
