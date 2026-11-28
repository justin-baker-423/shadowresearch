// Shared helpers for the /stalwarts map builders (projection, basemap,
// simplification, SVG path strings). Node ESM; needs d3-geo installed at
// <work>/mapbuild/node_modules/d3-geo.

import fs from "fs"

export async function loadD3(work) {
  return import(`file://${work}/mapbuild/node_modules/d3-geo/dist/d3-geo.mjs`)
}

export const r1 = v => Math.round(v * 10) / 10

/** Fit a projection to a lon/lat box given as [[lonW, latS], [lonE, latN]] (sampled edges). */
export function fitBox(proj, W, H, [[w, s], [e, n]], pad = 6) {
  const pts = []
  for (let lon = w; lon <= e + 1e-9; lon += (e - w) / 24) pts.push([lon, s], [lon, n])
  for (let lat = s; lat <= n + 1e-9; lat += (n - s) / 24) pts.push([w, lat], [e, lat])
  return proj.fitExtent([[pad, pad], [W - pad, H - pad]], { type: "MultiPoint", coordinates: pts })
}

/** Douglas–Peucker on projected points. */
export function dp(pts, eps) {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const [ax, ay] = pts[a], [bx, by] = pts[b]
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1e-12
    let maxD = -1, idx = -1
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
      const ex = ax + t * dx - px, ey = ay + t * dy - py
      const d = ex * ex + ey * ey
      if (d > maxD) { maxD = d; idx = i }
    }
    if (maxD > eps * eps) { keep[idx] = 1; stack.push([a, idx], [idx, b]) }
  }
  return pts.filter((_, i) => keep[i])
}

/** Projected, simplified SVG path for one lon/lat polyline ("" when off-frame). */
export function lineToPath(proj, coords, W, H, eps = 0.35) {
  const pts = coords.map(c => proj(c)).filter(Boolean)
  if (!pts.some(([x, y]) => x > -20 && x < W + 20 && y > -20 && y < H + 20)) return ""
  const s = dp(pts, eps)
  if (s.length < 2) return ""
  return "M" + s.map(([x, y]) => `${r1(x)},${r1(y)}`).join("L")
}

export function miles(coords) {
  let t = 0
  for (let i = 1; i < coords.length; i++) {
    const [x1, y1] = coords[i - 1], [x2, y2] = coords[i]
    const p1 = y1 * Math.PI / 180, p2 = y2 * Math.PI / 180, dl = (x2 - x1) * Math.PI / 180
    const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2
    t += 3958.8 * 2 * Math.asin(Math.sqrt(Math.min(1, a)))
  }
  return t
}

export const linesOf = g => !g ? [] : g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : []

/** Basemap paths. scope: "na" (USA/CAN/MEX + state borders) or "world". */
export function basemap(d3, projClip, work, scope = "na") {
  const path = d3.geoPath(projClip).digits(1)
  const read = f => JSON.parse(fs.readFileSync(`${work}/ne_raw/${f}.geojson`, "utf8"))
  const countries = read("ne_50m_admin_0_countries")
  const lakes = read("ne_50m_lakes")
  const lakePaths = lakes.features.filter(f => (f.properties.scalerank ?? 9) <= (scope === "world" ? 1 : 2))
    .map(f => path(f) ?? "").join("")
  if (scope === "world") {
    const land = countries.features.filter(f => f.properties.ADM0_A3 !== "ATA").map(f => path(f) ?? "").join("")
    return { land, borders: "", lakes: lakePaths, otherLand: "" }
  }
  const NA = new Set(["USA", "CAN", "MEX"])
  const land = countries.features.filter(f => NA.has(f.properties.ADM0_A3)).map(f => path(f) ?? "").join("")
  const otherLand = countries.features.filter(f => !NA.has(f.properties.ADM0_A3) && f.properties.ADM0_A3 !== "ATA")
    .map(f => path(f) ?? "").join("")
  const admin1 = read("ne_50m_admin_1_states_provinces")
  const borders = admin1.features
    .filter(f => ["USA", "CAN"].includes(f.properties.adm0_a3) && !["Alaska", "Hawaii", "Nunavut"].includes(f.properties.name))
    .map(f => path(f) ?? "").join("")
  return { land, otherLand, borders, lakes: lakePaths }
}

export function place(proj, list) {
  return list.map(([n, lon, lat, k]) => { const [x, y] = proj([lon, lat]); return { n, x: r1(x), y: r1(y), k } })
}
