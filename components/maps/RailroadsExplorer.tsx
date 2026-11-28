"use client"
import AssetMap, { type MapOwner } from "@/components/maps/AssetMap"

const NOTES: Record<string, { tagline: string; corridors: string[]; watch?: string }> = {
  UP: {
    tagline: "The western US network",
    corridors: [
      "Overland Route: Chicago / Omaha – Ogden – Oakland",
      "Sunset Route: Los Angeles – El Paso – Houston – New Orleans",
      "Golden State Route: Kansas City – El Paso",
      "Serves all six major rail gateways to Mexico",
      "Powder River Basin coal (the Joint Line with BNSF)",
    ],
    watch: "Norfolk Southern merger still under STB review — it would add NS's eastern network.",
  },
  CSXT: {
    tagline: "The eastern seaboard network",
    corridors: [
      "I-95 corridor: New York / New Jersey – Baltimore – Jacksonville – Miami",
      "Water Level Route: Chicago – Cleveland – Albany – New York",
      "Southeast ports: Jacksonville, Savannah, Charleston",
      "Appalachian coal to Baltimore and the Ohio River",
    ],
  },
  CN: {
    tagline: "Three coasts",
    corridors: [
      "Prince Rupert / Vancouver – Edmonton – Winnipeg – Toronto – Montreal – Halifax",
      "Chicago – Memphis – New Orleans and Mobile (the former Illinois Central)",
      "The only North American railroad reaching the Pacific, Atlantic and Gulf coasts",
    ],
  },
  CPKC: {
    tagline: "The only Canada–US–Mexico single-line railroad",
    corridors: [
      "Vancouver – Calgary – Winnipeg – Toronto – Montreal",
      "Minneapolis – Chicago – Kansas City",
      "Kansas City – Laredo – Monterrey – Mexico City / Lázaro Cárdenas (ex-Kansas City Southern)",
    ],
  },
  BNSF: {
    tagline: "UP's western rival — owned by Berkshire Hathaway",
    corridors: [
      "Transcon: Los Angeles / Long Beach – Chicago",
      "Northern Transcon: Seattle / Tacoma – Chicago",
      "Powder River Basin coal",
    ],
    watch: "Not separately investable — only through Berkshire.",
  },
  NS: {
    tagline: "CSX's eastern rival — being bought by Union Pacific",
    corridors: [
      "Crescent Corridor: New Jersey – Harrisburg – Atlanta – Memphis / New Orleans",
      "Heartland Corridor: Norfolk – Columbus – Chicago",
      "Pittsburgh – Chicago main line",
    ],
    watch: "If the merger closes, each NSC share becomes 1 UNP share + $88.82 cash.",
  },
}

const ORDER = ["UP", "CSXT", "CN", "CPKC", "BNSF", "NS"]
const COUNTRY = { US: "US", CA: "Canada", MX: "Mexico" } as Record<string, string>

export default function RailroadsExplorer() {
  return (
    <AssetMap
      src="/data/maps/railroads.json"
      title="Railroad map · the North American Class I network"
      ownerOrder={ORDER}
      intro={<>
        Every Class I main line in the US, Canada and Mexico, coloured by owner. A continuous right-of-way across a
        continent can&apos;t be assembled again at any price. <strong>Line width is the number of main tracks</strong>:
        railroads only pay to double- or triple-track where traffic demands it, so the thick lines are the busiest
        corridors. Segment-level traffic counts aren&apos;t published, so track count is the volume measure here.
      </>}
    >
      {({ doc, focusOn }) => (
        <>
          <div className="section-label" style={{ marginTop: 26 }}>The six Class I railroads</div>
          <div className="pipe-cards">
            {ORDER.map(id => {
              const o = doc.owners[id] as MapOwner
              if (!o) return null
              const n = NOTES[id]
              const main = o.totals?.main ?? 0, branch = o.totals?.branch ?? 0
              const extra = o.extra as { multiShare: number; byCountry: Record<string, number> }
              const countries = Object.entries(extra.byCountry).filter(([, v]) => v > 100).sort((a, b) => b[1] - a[1])
              return (
                <div key={id} className="assumption-card pipe-card">
                  <div className="pipe-card-head">
                    <span className="pipe-swatch lg" style={{ background: o.color }} />
                    <div>
                      <div className="pipe-card-name">{o.name} <em>{o.ticker}</em></div>
                      <div className="pipe-card-tag">{n.tagline}{o.onList ? "" : " · not on your list"}</div>
                    </div>
                    <button className="tab-btn" style={{ marginLeft: "auto" }} onClick={() => focusOn(id)}>Show on map</button>
                  </div>
                  <div className="map-stats">
                    <div><strong>{Math.round(main + branch).toLocaleString()}</strong><span>route miles</span></div>
                    <div><strong>{Math.round(extra.multiShare * 100)}%</strong><span>of main line double-tracked or more</span></div>
                    <div><strong>{countries.map(([c]) => COUNTRY[c] ?? c).join(" · ")}</strong><span>{countries.map(([, v]) => v.toLocaleString()).join(" · ")} mi</span></div>
                  </div>
                  <div className="assumption-key" style={{ marginTop: 12 }}>Key corridors</div>
                  <ul className="pipe-list">{n.corridors.map(c => <li key={c}>{c}</li>)}</ul>
                  {n.watch && <div className="pipe-watch">⚑ {n.watch}</div>}
                </div>
              )
            })}
          </div>
        </>
      )}
    </AssetMap>
  )
}
