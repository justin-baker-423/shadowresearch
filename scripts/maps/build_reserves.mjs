// Build public/data/maps/reserves.json for /stalwarts/reserves (XOM, CVX, COP).
// Usage: node build_reserves.mjs <work_dir> <out_json>
// Volume: 2025 net production, thousand barrels of oil equivalent per day (kboe/d).
// Sources (FY2025 10-Ks and Q4 2025 supplements) are written into each point.

import fs from "fs"
import { loadD3, fitBox, basemap, r1 } from "./maplib.mjs"

const WORK = process.argv[2]
const OUT  = process.argv[3]
const d3 = await loadD3(WORK)
const W = 1100, H = 560
const BOX = [[-170, -50], [180, 80]]
const mk = () => d3.geoNaturalEarth1()
const proj = fitBox(mk(), W, H, BOX)
const projClip = fitBox(mk(), W, H, BOX).clipExtent([[-2, -2], [W + 2, H + 2]])

const OWNERS = {
  XOM: { name: "Exxon Mobil",     ticker: "XOM", onList: true, color: "#f87171" },
  CVX: { name: "Chevron",         ticker: "CVX", onList: true, color: "#60a5fa" },
  COP: { name: "ConocoPhillips",  ticker: "COP", onList: true, color: "#fbbf24" },
}

const XOM_SRC = "XOM FY2025 10-K / Q4 2025 release"
const CVX_SRC = "CVX FY2025 10-K production table"
const COP_SRC = "COP Q4 2025 supplemental & FY2025 10-K"

// [owner, name, lon, lat, kboe/d, category, note, regional?]
const ASSETS = [
  // ── ExxonMobil — the 10-K only discloses regions; Permian from the Q4 release
  ["XOM", "Permian Basin", -103.2, 31.9, 1600, "us", `${XOM_SRC}: "1.6 million oil-equivalent barrels per day"`],
  ["XOM", "Rest of US (regional total)", -95.0, 36.5, 480, "us", `${XOM_SRC}: US 2,080k boe/d less Permian — Bakken, Gulf Coast, Haynesville, Appalachia, Alaska`, true],
  ["XOM", "Canada oil sands (Kearl, Cold Lake, Syncrude)", -111.4, 56.6, 458, "am", `${XOM_SRC}: bitumen 385 + synthetic 68 kb/d (Imperial Oil, 69.6%)`],
  ["XOM", "Guyana (+ Argentina)", -57.9, 8.7, 381, "am", `${XOM_SRC}: Canada/Other Americas crude 381 kb/d — mostly Stabroek (45%)`],
  ["XOM", "Asia (regional total)", 57.0, 30.0, 961, "me", `${XOM_SRC}: liquids 800 kb/d + gas — Kazakhstan (Tengiz 25%, Kashagan), UAE (Upper Zakum), Malaysia, Indonesia`, true],
  ["XOM", "Equity-company gas (mostly Qatar LNG)", 51.6, 25.5, 431, "me", `${XOM_SRC}: equity companies' gas 2,587 MMcf/d, not split by region`, true],
  ["XOM", "Australia & Papua New Guinea (regional total)", 136.0, -14.0, 239, "ap", `${XOM_SRC}: Gorgon (25%), Gippsland, PNG LNG (33%)`, true],
  ["XOM", "Africa (regional total)", 5.0, 1.5, 142, "af", `${XOM_SRC}: Nigeria, Angola, Mozambique`, true],
  ["XOM", "Europe (regional total)", 6.0, 53.5, 41, "af", `${XOM_SRC}: mostly gas`, true],
  // ── Chevron — country-level in the 10-K; US basins from 10-K "key areas"
  ["CVX", "Permian Basin", -102.4, 32.4, 1015, "us", `${CVX_SRC}: crude 435 + NGL 280 kb/d + gas 1.8 Bcf/d ("one million barrels")`],
  ["CVX", "DJ Basin (Colorado)", -104.5, 40.4, 383, "us", `${CVX_SRC}: crude 125 + NGL 100 kb/d + gas 945 MMcf/d`],
  ["CVX", "Gulf of America (deepwater)", -90.5, 27.4, 279, "us", `${CVX_SRC}: crude 235 + NGL 19 kb/d + gas 150 MMcf/d`],
  ["CVX", "Bakken (from Hess)", -102.7, 48.1, 204, "us", `${CVX_SRC}: second-half 2025 rate — owned since July 2025`],
  ["CVX", "California (San Joaquin)", -119.4, 35.4, 63, "us", CVX_SRC],
  ["CVX", "Guyana — Stabroek 30% (from Hess)", -57.2, 7.8, 262, "am", `${CVX_SRC}: 120k boe/d 2025 average for ~5.5 months owned → ~262k run-rate`],
  ["CVX", "Argentina (Vaca Muerta)", -69.0, -38.5, 65, "am", CVX_SRC],
  ["CVX", "Canada", -116.5, 54.5, 48, "am", `${CVX_SRC} (down from 132k in 2024 after divestments)`],
  ["CVX", "Tengizchevroil 50% + other affiliates", 53.4, 46.2, 538, "me", `${CVX_SRC}: affiliates line — mostly TCO (Tengiz, Kazakhstan), also Angola LNG`],
  ["CVX", "Kazakhstan — Karachaganak", 53.0, 51.3, 46, "me", CVX_SRC],
  ["CVX", "Israel (Leviathan, Tamar)", 33.9, 32.9, 98, "me", `${CVX_SRC}: gas 581 MMcf/d`],
  ["CVX", "Partitioned Zone (Saudi–Kuwait)", 48.3, 28.6, 65, "me", CVX_SRC],
  ["CVX", "Nigeria", 5.5, 4.4, 134, "af", CVX_SRC],
  ["CVX", "Angola", 11.6, -6.0, 58, "af", CVX_SRC],
  ["CVX", "Equatorial Guinea", 8.9, 3.3, 37, "af", CVX_SRC],
  ["CVX", "United Kingdom", -2.2, 60.5, 12, "af", CVX_SRC],
  ["CVX", "Australia (Gorgon, Wheatstone)", 115.3, -20.6, 472, "ap", `${CVX_SRC}: gas 2.6 Bcf/d`],
  ["CVX", "Bangladesh", 91.6, 24.5, 85, "ap", CVX_SRC],
  ["CVX", "Thailand", 101.5, 8.6, 47, "ap", CVX_SRC],
  ["CVX", "Malaysia/Thailand JDA (from Hess)", 103.4, 7.2, 37, "ap", `${CVX_SRC}: 17k 2025 average for ~5.5 months owned → ~37k run-rate`],
  ["CVX", "China", 108.5, 31.0, 23, "ap", CVX_SRC],
  // ── ConocoPhillips — segment/country from the Q4 supplement; Lower 48 basins from the 10-K
  ["COP", "Delaware Basin", -103.7, 31.6, 661, "us", `${COP_SRC}`],
  ["COP", "Midland Basin", -101.8, 32.1, 192, "us", COP_SRC],
  ["COP", "Eagle Ford", -98.3, 28.7, 390, "us", COP_SRC],
  ["COP", "Bakken", -103.4, 47.7, 204, "us", COP_SRC],
  ["COP", "Alaska (North Slope)", -150.0, 70.2, 199, "us", COP_SRC],
  ["COP", "Canada — Surmont oil sands", -110.9, 56.0, 133, "am", `${COP_SRC}: bitumen 133 kb/d`],
  ["COP", "Canada — Montney", -121.0, 55.9, 44, "am", `${COP_SRC}: Canada 177k less Surmont bitumen`],
  ["COP", "Norway (Greater Ekofisk)", 3.2, 56.5, 121, "af", `${COP_SRC} — sale to Vår Energi announced Nov 2026`],
  ["COP", "Libya (Waha)", 18.5, 29.0, 65, "af", COP_SRC],
  ["COP", "Equatorial Guinea (Alba)", 8.6, 3.9, 38, "af", COP_SRC],
  ["COP", "Qatar LNG (equity)", 51.5, 26.1, 82, "me", COP_SRC],
  ["COP", "Australia Pacific LNG (equity)", 149.5, -26.8, 139, "ap", COP_SRC],
  ["COP", "Malaysia (Sabah)", 115.5, 6.5, 36, "ap", COP_SRC],
  ["COP", "China (Bohai Bay)", 120.3, 38.4, 34, "ap", COP_SRC],
]

const points = ASSETS.map(([w, n, lon, lat, v, c, note, regional], i) => {
  const [x, y] = proj([lon, lat])
  return {
    id: i, w, c: "all", region: c, n, x: r1(x), y: r1(y), v,
    vt: `${v.toLocaleString()}k boe/d net, 2025`, sub: note,
    st: regional ? "dashed" : "fill",
  }
})

// Reserves & totals (FY2025 10-Ks)
const owners = {
  XOM: { ...OWNERS.XOM, totals: { prod: 4736 }, extra: { reservesMMboe: 19311, reserveLifeYrs: 19311 / (4736 * 0.365),
    reservesByArea: { "United States": 7971, "Canada/Other Americas": 3901, "Asia": 3394, "Australia/Oceania": 1020, "Africa": 236, "Europe": 60, "Equity companies": 2729 } } },
  CVX: { ...OWNERS.CVX, totals: { prod: 3723 }, extra: { reservesMMboe: 10591, reserveLifeYrs: 10591 / (3723 * 0.365),
    reservesShares: { "United States": 0.43, "Australia": 0.15, "Kazakhstan": 0.11 } } },
  COP: { ...OWNERS.COP, totals: { prod: 2375 }, extra: { reservesMMboe: 7637, reserveLifeYrs: 7637 / (2375 * 0.365),
    reservesShares: { "United States": 0.69, "Outside the US": 0.31 } } },
}

const box = (w, s, e, n) => {
  const pts = [[w, s], [e, s], [e, n], [w, n], [(w + e) / 2, s], [(w + e) / 2, n]].map(p => proj(p))
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys)
  return [r1(x0), r1(y0), r1(x1 - x0), r1(y1 - y0)]
}
const base = basemap(d3, projClip, WORK, "world")
const doc = {
  w: W, h: H, built: new Date().toISOString().slice(0, 10),
  source: "FY2025 Form 10-Ks and Q4 2025 supplements for XOM, CVX and COP. Bubble area = 2025 net production. ExxonMobil discloses regions, not countries, so its non-Permian bubbles are regional totals (dashed). Locations are approximate asset centres.",
  base, places: [], owners,
  categories: [{ id: "all", label: "All producing areas" }],
  points: points.sort((a, b) => b.v - a.v),
  scale: { kind: "point", unit: "kboe/d", max: 1600, transform: "sqrt", minPx: 2.5, maxPx: 26,
           legend: [{ v: 100, label: "100k boe/d" }, { v: 500, label: "500k" }, { v: 1500, label: "1.5M" }] },
  zooms: [
    { id: "world", label: "World", box: [0, 0, W, H] },
    { id: "na", label: "North America", box: box(-160, 15, -50, 72) },
    { id: "me", label: "Middle East & Caspian", box: box(20, 15, 70, 55) },
    { id: "ap", label: "Asia-Pacific", box: box(85, -40, 160, 42) },
  ],
  totalsUnit: "kboe/d",
}
fs.writeFileSync(OUT, JSON.stringify(doc))
console.log("points:", points.length, "bytes:", fs.statSync(OUT).size)
for (const [id, o] of Object.entries(owners)) console.log(id, "prod", o.totals.prod, "reserves", o.extra.reservesMMboe, "life", o.extra.reserveLifeYrs.toFixed(1), "yrs")
console.log("zooms", doc.zooms.map(z => z.id + ":" + z.box.join(",")).join(" | "))
