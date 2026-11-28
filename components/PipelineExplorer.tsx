"use client"
import AssetMap from "@/components/maps/AssetMap"
import { OTHER_OWNERS, PIPELINE_COMPANIES } from "@/lib/pipeline-companies"

const GREY = "#4f586c"

export default function PipelineExplorer() {
  return (
    <AssetMap
      src="/data/maps/pipelines.json"
      title="Pipeline map · who owns North America's energy arteries"
      ownerOrder={["KMI", "WMB", "EPD", "ENB", "ET", "OKE", "TRP", "BHE", "PSX", "BWP", "SUN", "PAA", "MPLX", "TALL", "SOBO", "PBA", "TMC", "OTHER"]}
      intro={<>
        Pipelines are the toll roads of energy. They get paid per unit moved, mostly under long-term contracts,
        along corridors that can no longer be permitted. <strong>Line width is capacity</strong>, put on one scale as
        barrels of oil equivalent per day: gas from EIA&apos;s state-line capacity data, liquids from EIA&apos;s
        pipeline-projects database. Thin faint lines have no published capacity. Hover a line for its name, owner and
        capacity; click an owner to isolate its network.
      </>}
    >
      {({ doc, focusOn }) => (
        <>
          <div className="section-label" style={{ marginTop: 26 }}>What the four pipeline names own — and what else they do</div>
          <div className="pipe-cards">
            {PIPELINE_COMPANIES.map(co => {
              const color = doc.owners[co.id]?.color ?? "var(--accent)"
              return (
                <div key={co.id} className="assumption-card pipe-card">
                  <div className="pipe-card-head">
                    <span className="pipe-swatch lg" style={{ background: color }} />
                    <div>
                      <div className="pipe-card-name">{co.name} <em>{co.id}</em></div>
                      <div className="pipe-card-tag">{co.tagline}</div>
                    </div>
                    <button className="tab-btn" style={{ marginLeft: "auto" }} onClick={() => focusOn(co.id)}>Show on map</button>
                  </div>
                  <div className="pipe-card-text">{co.footprint}</div>
                  <div className="pipe-mix" aria-label="Earnings mix">
                    {co.mix.map((m, i) => (
                      <div key={m.label} style={{ width: `${m.pct}%`, background: color, opacity: 1 - i * 0.22 }} title={`${m.label}: ${m.pct}%`} />
                    ))}
                  </div>
                  <div className="pipe-mix-legend">
                    {co.mix.map((m, i) => (
                      <span key={m.label}><i style={{ background: color, opacity: 1 - i * 0.22 }} />{m.label} {m.pct}%</span>
                    ))}
                  </div>
                  <div className="stal-sub">{co.mixBasis}</div>
                  <div className="assumption-key" style={{ marginTop: 12 }}>Key pipelines</div>
                  <ul className="pipe-list">
                    {co.systems.map(s => <li key={s.name}><strong>{s.name}</strong> — {s.desc}</li>)}
                  </ul>
                  <div className="assumption-key" style={{ marginTop: 10 }}>Not just pipelines</div>
                  <ul className="pipe-list">
                    {co.otherBusinesses.map(b => <li key={b}>{b}</li>)}
                  </ul>
                  <div className="pipe-watch">⚑ {co.watch}</div>
                </div>
              )
            })}
          </div>

          <div className="section-label" style={{ marginTop: 22 }}>The big owners that aren&apos;t on the list</div>
          <div className="assumption-card">
            {OTHER_OWNERS.map(o => (
              <div key={o.id} className="assumption-row" style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                <span className="pipe-swatch lg" style={{ background: doc.owners[o.id]?.color ?? GREY, marginTop: 3 }} />
                <div style={{ flex: 1 }}>
                  <div className="assumption-key" style={{ color: "var(--text-1)" }}>{o.name}</div>
                  <div className="assumption-val">{o.desc}</div>
                </div>
                <button className="tab-btn" onClick={() => focusOn(o.id)}>Show</button>
              </div>
            ))}
          </div>
        </>
      )}
    </AssetMap>
  )
}
