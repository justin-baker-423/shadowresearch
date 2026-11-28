"use client"
import AssetMap, { type MapOwner } from "@/components/maps/AssetMap"

type Extra = { tonsPerYear: number; wip: number; operated: number }
const mt = (t: number) => `${(t / 1e6).toFixed(1)}M`

const NOTES: Record<string, { tagline: string; points: string[] }> = {
  WM: {
    tagline: "The largest landfill network in North America",
    points: [
      "Landfills are the scarce asset in waste: collection routes can be copied, but a permitted landfill near a metro area can't.",
      "Integrated: trucks feed its own landfills, so it keeps the disposal margin.",
      "Many WM landfills also sell their landfill gas as renewable natural gas or power.",
    ],
  },
  RSG: {
    tagline: "#2, with the same integrated model",
    points: [
      "Strong in the Sun Belt and the West, where population growth drives tonnage.",
      "Many sites are run for cities and counties under long-term contracts (rings on the map).",
    ],
  },
  WCN: {
    tagline: "Fewer, bigger sites in less-contested markets",
    points: [
      "Targets exclusive franchise markets and secondary regions where it often owns the only landfill.",
      "Its Canadian landfills (ex-Progressive Waste) and E&P waste sites aren't in EPA's database, so the map undercounts it.",
    ],
  },
}

export default function LandfillsExplorer() {
  return (
    <AssetMap
      src="/data/maps/landfills.json"
      title="Landfill map · where the waste companies' disposal capacity sits"
      ownerOrder={["WM", "RSG", "WCN", "GFL", "CWST", "PRIV", "PUBLIC"]}
      legendValue={(o: MapOwner) => `${mt((o.extra as Extra).tonsPerYear)} t/yr`}
      intro={<>
        Every US municipal solid-waste landfill in EPA&apos;s database. <strong>Bubble area is the tons of waste the
        landfill accepts per year</strong> (its latest report to EPA, mostly 2022). Filled = owned; ring = run under
        contract for a city or county; small hollow dot = closed. Hover a landfill for its tonnage, waste in place
        and owner.
      </>}
    >
      {({ doc, focusOn }) => {
        const all = Object.values(doc.owners).reduce((s, o) => s + ((o.extra as Extra)?.tonsPerYear ?? 0), 0)
        return (
          <>
            <div className="section-label" style={{ marginTop: 26 }}>The three on your list</div>
            <div className="pipe-cards">
              {["WM", "RSG", "WCN"].map(id => {
                const o = doc.owners[id]
                const x = o.extra as Extra
                const n = NOTES[id]
                return (
                  <div key={id} className="assumption-card pipe-card">
                    <div className="pipe-card-head">
                      <span className="pipe-swatch lg" style={{ background: o.color }} />
                      <div>
                        <div className="pipe-card-name">{o.name} <em>{o.ticker}</em></div>
                        <div className="pipe-card-tag">{n.tagline}</div>
                      </div>
                      <button className="tab-btn" style={{ marginLeft: "auto" }} onClick={() => focusOn(id)}>Show on map</button>
                    </div>
                    <div className="map-stats">
                      <div><strong>{o.totals?.open}</strong><span>open landfills mapped ({x.operated} under contract)</span></div>
                      <div><strong>{mt(x.tonsPerYear)} t/yr</strong><span>{Math.round((x.tonsPerYear / all) * 100)}% of all reported US tonnage</span></div>
                      <div><strong>{(x.wip / 1e9).toFixed(1)}B t</strong><span>waste in place, open + closed</span></div>
                    </div>
                    <ul className="pipe-list" style={{ marginTop: 10 }}>{n.points.map(p => <li key={p}>{p}</li>)}</ul>
                  </div>
                )
              })}
            </div>
            <div className="section-label" style={{ marginTop: 22 }}>Who takes the rest</div>
            <div className="assumption-card">
              {["PUBLIC", "PRIV", "GFL", "CWST"].map(id => {
                const o = doc.owners[id]
                const x = o.extra as Extra
                return (
                  <div key={id} className="assumption-row" style={{ display: "flex", gap: 12, alignItems: "center" }}>
                    <span className="pipe-swatch lg" style={{ background: o.color }} />
                    <div style={{ flex: 1 }}>
                      <div className="assumption-key" style={{ color: "var(--text-1)" }}>{o.name}</div>
                      <div className="assumption-val">
                        {o.totals?.open} open landfills · {mt(x.tonsPerYear)} tons/yr · {Math.round((x.tonsPerYear / all) * 100)}% of reported tonnage
                      </div>
                    </div>
                    <button className="tab-btn" onClick={() => focusOn(id)}>Show</button>
                  </div>
                )
              })}
            </div>
          </>
        )
      }}
    </AssetMap>
  )
}
