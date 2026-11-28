"use client"
// ─────────────────────────────────────────────────────────────────
//  AssetMap — one interactive SVG map for every /stalwarts map page.
//  Data comes from a prebuilt JSON (public/data/maps/*.json, built by
//  scripts/maps/*): projected basemap paths + owner-coloured lines
//  and/or points. Volume is encoded as line width or bubble area.
// ─────────────────────────────────────────────────────────────────
import Link from "next/link"
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react"

export interface MapOwner {
  name: string; ticker: string | null; color: string; onList?: boolean
  totals?: Record<string, number>
  extra?: Record<string, unknown>
}
export interface MapLine {
  id: number; w: string; c: string; n: string; o?: string; jv?: string
  mi?: number; ax?: boolean; v?: number; vt?: string; d: string
}
export interface MapPoint {
  id: number; w: string; c: string; n: string; x: number; y: number
  v: number; vt?: string; sub?: string; st?: "fill" | "ring" | "hollow" | "dashed"
}
export interface MapScale {
  kind: "line" | "point"; unit: string; max: number; transform: "sqrt" | "linear"
  minPx: number; maxPx: number; legend: { v: number; label: string }[]; noData?: string
}
export interface MapDoc {
  w: number; h: number; built: string; source: string
  base: { land: string; otherLand?: string; borders?: string; lakes?: string }
  places?: { n: string; x: number; y: number; k: string }[]
  owners: Record<string, MapOwner>
  categories: { id: string; label: string }[]
  lines?: MapLine[]
  points?: MapPoint[]
  scale: MapScale
  zooms?: { id: string; label: string; box: [number, number, number, number] }[]
  totalsUnit?: string
}

export interface MapContext {
  doc: MapDoc
  focusOn: (id: string) => void
  focus: string | null
}

interface Props {
  src: string
  title: string
  intro: ReactNode
  /** Legend figure for an owner given the selected categories (default: summed totals + unit). */
  legendValue?: (o: MapOwner, cats: Set<string>) => string
  /** Owner order in the legend (default: list owners first, then by legend figure). */
  ownerOrder?: string[]
  children?: (ctx: MapContext) => ReactNode
}

const GREY = "#4f586c"
const NO_DATA_PX = 0.6

export default function AssetMap({ src, title, intro, legendValue, ownerOrder, children }: Props) {
  const [doc, setDoc]     = useState<MapDoc | null>(null)
  const [error, setError] = useState(false)
  const [cats, setCats]   = useState<Set<string> | null>(null)
  const [colorAll, setColorAll] = useState(false)
  const [focus, setFocus] = useState<string | null>(null)
  const [zoom, setZoom]   = useState("world")
  const [hover, setHover] = useState<{ kind: "line" | "point"; id: number; x: number; y: number } | null>(null)
  const [pxWidth, setPxWidth] = useState(1000)
  const wrapRef = useRef<HTMLDivElement>(null)
  const mapRef  = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch(src)
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() })
      .then((d: MapDoc) => { setDoc(d); setCats(new Set(d.categories.map(c => c.id))) })
      .catch(() => setError(true))
  }, [src])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => setPxWidth(entries[0].contentRect.width || 1000))
    ro.observe(el)
    return () => ro.disconnect()
  }, [doc])

  const box: [number, number, number, number] = useMemo(() => {
    if (!doc) return [0, 0, 1, 1]
    return doc.zooms?.find(z => z.id === zoom)?.box ?? [0, 0, doc.w, doc.h]
  }, [doc, zoom])
  const unitPx = box[2] / Math.max(1, pxWidth)          // viewBox units per screen pixel

  const scale = doc?.scale
  const size = (v: number | undefined) => {
    if (!scale) return 1
    if (v == null) return NO_DATA_PX
    const t = Math.max(0, Math.min(1, v / scale.max))
    const f = scale.transform === "sqrt" ? Math.sqrt(t) : t
    return scale.minPx + (scale.maxPx - scale.minPx) * f
  }

  const isOn = (w: string) => !!doc?.owners[w]?.onList
  const colorOf = (w: string) => {
    const o = doc?.owners[w]
    if (!o) return GREY
    return o.onList || focus === w || colorAll ? o.color : GREY
  }
  const shown = (c: string) => !cats || cats.has(c)

  const lines = useMemo(() => {
    if (!doc?.lines) return []
    const rank = (l: MapLine) => (l.w === focus ? 3 : isOn(l.w) ? 2 : 1)
    return [...doc.lines].filter(l => shown(l.c)).sort((a, b) => rank(a) - rank(b) || (a.v ?? 0) - (b.v ?? 0))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, focus, cats])

  const points = useMemo(() => {
    if (!doc?.points) return []
    const rank = (p: MapPoint) => (p.w === focus ? 3 : isOn(p.w) ? 2 : 1)
    return [...doc.points].filter(p => shown(p.c)).sort((a, b) => rank(a) - rank(b) || b.v - a.v)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, focus, cats])

  const ownerIds = useMemo(() => {
    if (!doc) return []
    const ids = Object.keys(doc.owners)
    if (ownerOrder) return ownerOrder.filter(id => doc.owners[id])
    return ids
  }, [doc, ownerOrder])

  // Owner totals keyed by category id follow the category filter; any other keys always count.
  const catIds = useMemo(() => new Set(doc?.categories.map(c => c.id) ?? []), [doc])
  const defaultFigure = (o: MapOwner) => {
    const sum = Object.entries(o.totals ?? {})
      .reduce((s, [k, v]) => s + (!catIds.has(k) || !cats || cats.has(k) ? v : 0), 0)
    return `${Math.round(sum).toLocaleString()}${doc?.totalsUnit ? ` ${doc.totalsUnit}` : ""}`
  }

  const focusOn = (id: string) => {
    setFocus(f => (f === id ? null : id))
    mapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const onMove = (kind: "line" | "point", id: number) => (e: MouseEvent<SVGElement>) => {
    const r = wrapRef.current?.getBoundingClientRect()
    if (!r) return
    setHover({ kind, id, x: e.clientX - r.left, y: e.clientY - r.top })
  }

  const hoverLine  = hover?.kind === "line"  ? doc?.lines?.find(l => l.id === hover.id) : undefined
  const hoverPoint = hover?.kind === "point" ? doc?.points?.find(p => p.id === hover.id) : undefined
  const hoverItem  = hoverLine ?? hoverPoint
  const listIds  = ownerIds.filter(id => doc?.owners[id].onList)
  const otherIds = ownerIds.filter(id => !doc?.owners[id].onList)

  return (
    <div className="pipe-page">
      <div className="model-header">
        <div className="model-header-row">
          <Link href="/stalwarts" className="tab-btn" style={{ textDecoration: "none" }}>← Stalwarts</Link>
          <div className="model-header-label">{title}</div>
        </div>
        <div className="model-subline" style={{ maxWidth: 920 }}>{intro}</div>
      </div>

      {/* controls */}
      {doc && (
        <div className="pipe-controls">
          {doc.categories.length > 1 && (
            <div className="stal-seg">
              {doc.categories.map(c => (
                <button key={c.id} className={`tab-btn ${shown(c.id) ? "active" : ""}`} aria-pressed={shown(c.id)}
                        onClick={() => setCats(s => { const n = new Set(s ?? []); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n })}>
                  {c.label}
                </button>
              ))}
            </div>
          )}
          {doc.zooms && (
            <div className="stal-seg">
              {doc.zooms.map(z => (
                <button key={z.id} className={`tab-btn ${zoom === z.id ? "active" : ""}`} aria-pressed={zoom === z.id}
                        onClick={() => setZoom(z.id)}>{z.label}</button>
              ))}
            </div>
          )}
          {otherIds.length > 0 && (
            <div className="stal-seg">
              <button className={`tab-btn ${!colorAll ? "active" : ""}`} onClick={() => setColorAll(false)} aria-pressed={!colorAll}>
                Highlight your list
              </button>
              <button className={`tab-btn ${colorAll ? "active" : ""}`} onClick={() => setColorAll(true)} aria-pressed={colorAll}>
                Colour every owner
              </button>
            </div>
          )}
          {focus && (
            <button className="tab-btn" onClick={() => setFocus(null)}>
              Showing {doc.owners[focus]?.name} only · clear ✕
            </button>
          )}
        </div>
      )}

      <div className="pipe-layout" ref={mapRef}>
        <div className="pipe-map" ref={wrapRef} onMouseLeave={() => setHover(null)}>
          {error && <div className="pipe-empty">Couldn&apos;t load the map data.</div>}
          {!doc && !error && <div className="pipe-empty">Loading map…</div>}
          {doc && (
            <svg viewBox={box.join(" ")} role="img" aria-label={title}>
              <defs>
                {lines.map(l => <path key={l.id} id={`ln-${l.id}`} d={l.d} />)}
              </defs>
              <rect x={-5000} y={-5000} width={20000} height={20000} fill="#0b0e14" />
              {doc.base.otherLand && <path d={doc.base.otherLand} fill="#141925" />}
              <path d={doc.base.land} fill="#1a2030" />
              {doc.base.borders && <path d={doc.base.borders} fill="none" stroke="#2c3447" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />}
              {doc.base.lakes && <path d={doc.base.lakes} fill="#0b0e14" stroke="#2c3447" strokeWidth={0.5} vectorEffect="non-scaling-stroke" />}

              {/* lines */}
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                {lines.map(l => {
                  const focused = focus === l.w
                  const dim = focus && !focused
                  const hot = hover?.kind === "line" && hover.id === l.id
                  const wpx = size(l.v)
                  return (
                    <use key={l.id} href={`#ln-${l.id}`} stroke={colorOf(l.w)} vectorEffect="non-scaling-stroke"
                         strokeWidth={hot ? Math.max(wpx + 1.5, 3) : wpx}
                         strokeOpacity={dim ? 0.07 : l.v == null ? 0.45 : isOn(l.w) || focused ? 0.95 : 0.7}
                         strokeDasharray={l.ax ? "5 3" : undefined} pointerEvents="none" />
                  )
                })}
              </g>
              <g fill="none" stroke="transparent" strokeWidth={8}>
                {lines.filter(l => !focus || l.w === focus).map(l => (
                  <use key={l.id} href={`#ln-${l.id}`} vectorEffect="non-scaling-stroke" style={{ cursor: "crosshair" }}
                       onMouseMove={onMove("line", l.id)} onClick={() => setFocus(f => (f === l.w ? null : l.w))} />
                ))}
              </g>

              {/* points */}
              <g>
                {points.map(p => {
                  const focused = focus === p.w
                  const dim = focus && !focused
                  const col = colorOf(p.w)
                  const hollow = p.st === "hollow"
                  const r = (hollow ? Math.max(1.4, scale!.minPx * 0.8) : size(p.v)) * unitPx
                  const hot = hover?.kind === "point" && hover.id === p.id
                  return (
                    <circle key={p.id} cx={p.x} cy={p.y} r={r}
                            fill={hollow || p.st === "ring" ? "none" : col}
                            fillOpacity={p.st === "dashed" ? 0.22 : isOn(p.w) || focused ? 0.62 : 0.45}
                            stroke={hollow || p.st === "ring" || p.st === "dashed" ? col : "#0b0e14"}
                            strokeWidth={hot ? 2 : hollow ? 0.8 : p.st === "ring" ? 1.4 : p.st === "dashed" ? 1.2 : 0.6}
                            strokeDasharray={p.st === "dashed" ? "3 2" : undefined}
                            vectorEffect="non-scaling-stroke"
                            opacity={dim ? 0.08 : 1}
                            style={{ cursor: "crosshair" }}
                            onMouseMove={onMove("point", p.id)}
                            onClick={() => setFocus(f => (f === p.w ? null : p.w))} />
                  )
                })}
              </g>

              <g className="pipe-places">
                {(doc.places ?? []).map(pl => (
                  <g key={pl.n} transform={`translate(${pl.x},${pl.y}) scale(${unitPx * Math.max(0.7, Math.min(1, pxWidth / 900))})`}>
                    {pl.k === "city"
                      ? <circle r={2} fill="#8892a4" />
                      : <rect x={-3} y={-3} width={6} height={6} transform="rotate(45)" fill={pl.k === "lng" ? "#4fc3d0" : "#e8eaf0"} />}
                    <text x={6} y={3.5} className={`pipe-label pipe-label-${pl.k}`}>{pl.n}</text>
                  </g>
                ))}
              </g>
            </svg>
          )}

          {hover && doc && hoverItem && (
            <div className="pipe-tip" style={{ left: Math.min(hover.x + 14, (wrapRef.current?.clientWidth ?? 800) - 290), top: hover.y + 14 }}>
              <div className="pipe-tip-title">{hoverItem.n}</div>
              <div className="pipe-tip-row">
                <span className="pipe-swatch" style={{ background: doc.owners[hoverItem.w]?.color }} />
                {doc.owners[hoverItem.w]?.name}
                {doc.owners[hoverItem.w]?.ticker ? ` (${doc.owners[hoverItem.w].ticker})` : ""}
              </div>
              {hoverItem.vt
                ? <div className="pipe-tip-row" style={{ color: "var(--text-1)" }}>{hoverItem.vt}</div>
                : scale?.noData && <div className="pipe-tip-row muted">Volume: {scale.noData}</div>}
              {hoverLine?.mi != null && (
                <div className="pipe-tip-row muted">
                  {doc.categories.find(c => c.id === hoverLine.c)?.label} · {hoverLine.ax ? "approximate route (Canada)" : `${hoverLine.mi.toLocaleString()} mapped miles`}
                </div>
              )}
              {hoverLine?.jv && <div className="pipe-tip-row muted">{hoverLine.jv}</div>}
              {hoverLine?.o && hoverLine.o !== hoverLine.n && <div className="pipe-tip-row muted">{hoverLine.o}</div>}
              {hoverPoint?.sub && <div className="pipe-tip-row muted">{hoverPoint.sub}</div>}
            </div>
          )}
        </div>

        {/* legend */}
        {doc && (
          <div className="pipe-legend">
            <div className="section-label">Your list</div>
            {listIds.map(id => (
              <button key={id} className={`pipe-owner ${focus === id ? "on" : ""}`} onClick={() => focusOn(id)}>
                <span className="pipe-swatch lg" style={{ background: doc.owners[id].color }} />
                <span className="pipe-owner-name">{doc.owners[id].name}{doc.owners[id].ticker && <em>{doc.owners[id].ticker}</em>}</span>
                <span className="pipe-owner-mi">{legendValue ? legendValue(doc.owners[id], cats ?? new Set()) : defaultFigure(doc.owners[id])}</span>
              </button>
            ))}
            {otherIds.length > 0 && <div className="section-label" style={{ marginTop: 14 }}>Everyone else</div>}
            {otherIds.map(id => (
              <button key={id} className={`pipe-owner ${focus === id ? "on" : ""}`} onClick={() => focusOn(id)}>
                <span className="pipe-swatch" style={{ background: colorAll || focus === id ? doc.owners[id].color : GREY }} />
                <span className="pipe-owner-name small">{doc.owners[id].name}</span>
                <span className="pipe-owner-mi">{legendValue ? legendValue(doc.owners[id], cats ?? new Set()) : defaultFigure(doc.owners[id])}</span>
              </button>
            ))}

            <div className="section-label" style={{ marginTop: 14 }}>
              {doc.scale.kind === "line" ? "Line width" : "Bubble size"} = {doc.scale.unit}
            </div>
            <div className="map-size-legend">
              {doc.scale.legend.map(s => (
                <div key={s.label} className="map-size-row">
                  {doc.scale.kind === "line"
                    ? <svg width={34} height={12}><line x1={2} x2={32} y1={6} y2={6} stroke="#c8cdd8" strokeWidth={size(s.v)} strokeLinecap="round" /></svg>
                    : <svg width={2 * doc.scale.maxPx + 4} height={2 * size(s.v) + 4} style={{ overflow: "visible" }}>
                        <circle cx={doc.scale.maxPx + 2} cy={size(s.v) + 2} r={size(s.v)} fill="#c8cdd8" fillOpacity={0.35} stroke="#c8cdd8" strokeWidth={0.8} />
                      </svg>}
                  <span>{s.label}</span>
                </div>
              ))}
              {doc.scale.noData && (
                <div className="map-size-row">
                  <svg width={34} height={12}><line x1={2} x2={32} y1={6} y2={6} stroke="#c8cdd8" strokeOpacity={0.5} strokeWidth={NO_DATA_PX} /></svg>
                  <span>{doc.scale.noData}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {doc && children?.({ doc, focusOn, focus })}

      {doc && <div className="disclaimer">{doc.source} Built {doc.built}.</div>}
    </div>
  )
}
