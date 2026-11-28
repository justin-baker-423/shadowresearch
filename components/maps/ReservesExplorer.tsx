"use client"
import AssetMap from "@/components/maps/AssetMap"

type Extra = {
  reservesMMboe: number; reserveLifeYrs: number
  reservesByArea?: Record<string, number>; reservesShares?: Record<string, number>
}

const NOTES: Record<string, string[]> = {
  XOM: [
    "Only regions are disclosed, so most of its bubbles are regional totals (dashed). Guyana and the Permian are its two growth engines.",
    "About 14% of proved reserves sit in equity companies (Qatar LNG, Tengiz and others) rather than on its own books.",
  ],
  CVX: [
    "Hess (closed July 2025) added a 30% stake in Guyana's Stabroek block — the same field as ExxonMobil — plus the Bakken.",
    "Tengizchevroil in Kazakhstan, its largest affiliate, sits inside the 538k 'affiliates' bubble.",
  ],
  COP: [
    "The most US-concentrated of the three: the Lower 48 is 62% of production, led by the Delaware Basin.",
    "Its Norway business is being sold to Vår Energi (announced Nov 2026).",
  ],
}

export default function ReservesExplorer() {
  return (
    <AssetMap
      src="/data/maps/reserves.json"
      title="Oil & gas map · where ExxonMobil, Chevron and ConocoPhillips produce"
      ownerOrder={["XOM", "CVX", "COP"]}
      intro={<>
        <strong>Bubble area is 2025 net production</strong> (thousand barrels of oil equivalent per day) from each
        company&apos;s 10-K. Use the zoom buttons for the Permian and the Middle East, where bubbles overlap. Overlap is
        real: ExxonMobil and Chevron both own pieces of Guyana&apos;s Stabroek block and Kazakhstan&apos;s Tengiz field.
        Proved reserves are only disclosed by region, so they&apos;re in the cards below.
      </>}
    >
      {({ doc, focusOn }) => (
        <>
          <div className="section-label" style={{ marginTop: 26 }}>Production, reserves and reserve life</div>
          <div className="pipe-cards three">
            {["XOM", "CVX", "COP"].map(id => {
              const o = doc.owners[id]
              const x = o.extra as Extra
              const top = (doc.points ?? []).filter(p => p.w === id).sort((a, b) => b.v - a.v).slice(0, 5)
              return (
                <div key={id} className="assumption-card pipe-card">
                  <div className="pipe-card-head">
                    <span className="pipe-swatch lg" style={{ background: o.color }} />
                    <div>
                      <div className="pipe-card-name">{o.name} <em>{o.ticker}</em></div>
                    </div>
                    <button className="tab-btn" style={{ marginLeft: "auto" }} onClick={() => focusOn(id)}>Show on map</button>
                  </div>
                  <div className="map-stats">
                    <div><strong>{(o.totals?.prod ?? 0).toLocaleString()}k</strong><span>boe/d net production, 2025</span></div>
                    <div><strong>{(x.reservesMMboe / 1000).toFixed(1)}B</strong><span>boe proved reserves, YE2025</span></div>
                    <div><strong>{x.reserveLifeYrs.toFixed(1)} yrs</strong><span>reserve life at 2025 output</span></div>
                  </div>
                  <div className="assumption-key" style={{ marginTop: 12 }}>Largest producing areas</div>
                  <ul className="pipe-list">
                    {top.map(p => <li key={p.id}><strong>{p.n}</strong> — {p.v.toLocaleString()}k boe/d</li>)}
                  </ul>
                  <div className="assumption-key" style={{ marginTop: 10 }}>Where the proved reserves are</div>
                  <ul className="pipe-list">
                    {x.reservesByArea
                      ? Object.entries(x.reservesByArea).map(([k, v]) => <li key={k}>{k}: {(v / 1000).toFixed(1)}B boe ({Math.round((v / x.reservesMMboe) * 100)}%)</li>)
                      : Object.entries(x.reservesShares ?? {}).map(([k, v]) => <li key={k}>{k}: {Math.round(v * 100)}%</li>)}
                  </ul>
                  <ul className="pipe-list" style={{ marginTop: 10 }}>{NOTES[id].map(t => <li key={t}>{t}</li>)}</ul>
                </div>
              )
            })}
          </div>
          <div className="assumption-card" style={{ marginTop: 14 }}>
            <div className="assumption-key">Reading reserve life</div>
            <div className="assumption-val">
              Proved reserves cover only 8–11 years of current output for all three. That&apos;s normal: SEC rules count
              only what is economic to produce with today&apos;s prices and approved plans, and companies replace
              reserves by drilling. The vast resource base you&apos;re paying for is mostly the unproved inventory
              behind these numbers, which isn&apos;t disclosed on a comparable basis.
            </div>
          </div>
        </>
      )}
    </AssetMap>
  )
}
