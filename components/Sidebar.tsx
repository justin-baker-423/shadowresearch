"use client"
import Link from "next/link"
import { useState } from "react"
import { usePathname } from "next/navigation"
type SidebarEntry = {
  slug: string; ticker: string; name: string; sector: string
  accentColor?: string; cagr?: number
  divYield?: number   // already inside cagr; shown, never added
}

export const STALWART_MAPS = [
  { href: '/stalwarts/pipelines', label: 'Pipeline map' },
  { href: '/stalwarts/railroads', label: 'Railroad map' },
  { href: '/stalwarts/landfills', label: 'Landfill map' },
  { href: '/stalwarts/reserves',  label: 'Oil & gas map' },
]

// Tickers whose logos are dark/black and need a white pill behind them
const LIGHT_BG_TICKERS = new Set(['NKE'])

function TickerLogo({ ticker, accentColor }: { ticker: string; accentColor?: string }) {
  const [failed, setFailed] = useState(false)
  const needsLightBg = LIGHT_BG_TICKERS.has(ticker)
  if (!failed) {
    return (
      <span style={{
        width: 20, height: 20, borderRadius: 4, flexShrink: 0,
        background: needsLightBg ? '#fff' : 'transparent',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        padding: needsLightBg ? 2 : 0,
        boxSizing: 'border-box',
      }}>
        <img
          src={`/api/logo/${ticker}`}
          alt={ticker}
          width={needsLightBg ? 16 : 20}
          height={needsLightBg ? 16 : 20}
          onError={() => setFailed(true)}
          style={{ borderRadius: needsLightBg ? 0 : 4, objectFit: 'contain', display: 'block' }}
        />
      </span>
    )
  }
  return (
    <span
      style={{
        width: 20, height: 20, borderRadius: 4, flexShrink: 0,
        background: accentColor ?? 'var(--accent)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 8, fontWeight: 700, color: '#fff',
      }}
    >
      {ticker.slice(0, 2)}
    </span>
  )
}

export default function Sidebar({ models }: { models: SidebarEntry[] }) {
  const pathname = usePathname()
  const [modelsOpen, setModelsOpen] = useState(false)

  const perfActive = pathname.startsWith('/performance') && !pathname.startsWith('/performance/login')
  const stalActive = pathname === '/stalwarts'

  return (
    <nav className="sidebar">
      <Link href="/performance" className="sidebar-logo">
        Shadow <span>Research</span>
      </Link>

      <Link
        href="/performance"
        className={`sidebar-section-link ${perfActive ? 'sidebar-section-active' : ''}`}
      >
        Performance
      </Link>

      <Link
        href="/stalwarts"
        className={`sidebar-section-link ${stalActive ? 'sidebar-section-active' : ''}`}
      >
        GDP+ Stalwarts
      </Link>
      {STALWART_MAPS.map(m => (
        <Link key={m.href} href={m.href} className={`sidebar-sublink ${pathname.startsWith(m.href) ? 'active' : ''}`}>
          ↳ {m.label}
        </Link>
      ))}

      <button
        className="sidebar-section-toggle"
        onClick={() => setModelsOpen(o => !o)}
      >
        <span>Models</span>
        <span className="sidebar-toggle-icon">{modelsOpen ? '▾' : '▸'}</span>
      </button>

      {modelsOpen && models.map(m => {
        const href = `/models/${m.slug}`
        const active = pathname === href || pathname.startsWith(href + "/")
        return (
          <Link
            key={m.slug}
            href={href}
            className={`sidebar-item ${active ? "active" : ""}`}
            style={active ? { borderLeftColor: m.accentColor ?? "var(--accent)" } : {}}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 2 }}>
              <TickerLogo ticker={m.ticker} accentColor={m.accentColor} />
              <span
                className="sidebar-item-ticker"
                style={active ? { color: m.accentColor ?? "var(--accent)" } : {}}
              >
                {m.ticker}
              </span>
            </div>
            <span className="sidebar-item-name">{m.name}</span>
            <span className="sidebar-item-sector">{m.sector}</span>
            {m.cagr !== undefined && (
              <span style={{
                fontSize: 10, marginTop: 3,
                color: m.cagr >= 0 ? 'var(--green)' : 'var(--red)',
                fontVariantNumeric: 'tabular-nums',
              }}>
                {m.cagr >= 0 ? '+' : ''}{(m.cagr * 100).toFixed(1)}% CAGR{m.divYield ? `, incl. ${(m.divYield * 100).toFixed(1)}% div` : ''}
              </span>
            )}
          </Link>
        )
      })}

      <div className="sidebar-footer">
        For informational purposes only.<br />
        Not investment advice.
      </div>
    </nav>
  )
}
