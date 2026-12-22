'use client'

import { useEffect, useRef, useState } from 'react'
import { PERFORMANCE_YEARS as YEARS, PerformanceYear } from '@/lib/portfolio/performance-breakdown'

const EARNINGS  = '#4f8ef7'
const VALUATION = '#d98a1f'
const OTHER     = '#8892a4'
const INK       = '#e8eaf0'
const MUTED     = '#a3acbd'

const FIRST_SPLIT = YEARS.findIndex(y => y.split)
const LAST        = YEARS.length

// `actual` chains the yearly returns from $100. `exValuation` is the same money less every
// valuation gain or loss so far, so the gap between the two lines is exactly valuation.
const actual: number[] = [100]
const exValuation: number[] = []
let valuationGap = 0
YEARS.forEach((y, i) => {
  const start = actual[i]
  actual.push(start * (1 + y.totalReturn / 100))
  if (!y.split) return
  if (i === FIRST_SPLIT) exValuation[i] = start
  valuationGap += (start * y.split.valuation) / 100
  exValuation[i + 1] = actual[i + 1] - valuationGap
})

function signed(n: number) {
  const r = Math.round(n)
  return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : '0'
}

const yearLabel = (y: PerformanceYear) => (y.estimate ? `${y.year}(E)` : `${y.year}`)

const ROWS: { label: string; color?: string; value: (y: PerformanceYear) => string }[] = [
  { label: 'Total return',          value: y => `${signed(y.totalReturn)}%` },
  { label: 'From earnings growth',  color: EARNINGS,  value: y => (y.split ? signed(y.split.growth) : 'n.m.') },
  { label: 'From valuation',        color: VALUATION, value: y => (y.split ? signed(y.split.valuation) : 'n.m.') },
  { label: 'ETFs, dividends, other', color: OTHER,    value: y => signed(y.totalReturn - y.stocks) },
]

function TipRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
      <span>{label}</span>
      <b style={{ color: INK, fontWeight: 600, whiteSpace: 'nowrap' }}>{value}</b>
    </div>
  )
}

export default function PerformanceBreakdownChart() {
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth]   = useState(0)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const narrow = width < 640
  const left   = narrow ? 4 : 160
  const right  = narrow ? 14 : 176
  const plotH  = narrow ? 260 : 300
  const top    = narrow ? 56 : 28
  const colW   = Math.max(0, (width - left - right) / LAST)
  const x = (i: number) => left + colW * i
  const y = (v: number) => top + plotH - ((v - 40) / 145) * plotH
  const mid = (i: number) => x(i) + colW / 2

  const points = (line: number[], from: number, to: number) => {
    const out: string[] = []
    for (let i = from; i <= to; i++) out.push(`${x(i)},${y(line[i])}`)
    return out
  }
  const line = (values: number[], from: number, to: number, stroke: string, dashed = false) => (
    <polyline
      points={points(values, from, to).join(' ')}
      fill="none" stroke={stroke} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
      strokeDasharray={dashed ? '7 7' : undefined}
    />
  )

  const yearY  = top + plotH + 28
  const rowY   = (k: number) => yearY + (narrow ? 44 : 32) + k * (narrow ? 42 : 28)
  const height = rowY(ROWS.length - 1) + 16

  const endActual = `$${Math.round(actual[LAST])}`
  const endExVal  = `$${Math.round(exValuation[LAST])}`
  const endY      = (y(actual[LAST]) + y(exValuation[LAST])) / 2
  const text      = { fill: MUTED, fontSize: 13 }
  const strong    = { fill: INK, fontSize: 13, fontWeight: 600 }

  const tipW = 250
  const tipX = active == null ? 0
    : Math.min(Math.max(0, active > 2 ? x(active) - tipW - 8 : x(active + 1) + 8), Math.max(0, width - tipW))
  const tip = active == null ? null : YEARS[active]

  return (
    <div>
      <div ref={wrap} style={{ position: 'relative', minHeight: 440 }}>
        {width > 0 && (
          <svg
            width={width} height={height} role="group"
            aria-label="Value of $100 invested at the start of 2021, with and without valuation changes"
            style={{ display: 'block', overflow: 'visible', fontVariantNumeric: 'tabular-nums' }}
          >
            {actual.map((_, i) => (
              <line key={i} x1={x(i)} x2={x(i)} y1={top} y2={top + plotH} stroke="#252b3b" />
            ))}
            <line x1={x(0)} x2={x(LAST)} y1={y(100)} y2={y(100)} stroke="#3a4359" strokeDasharray="2 5" />

            <polygon
              points={[...points(actual, FIRST_SPLIT, LAST), ...points(exValuation, FIRST_SPLIT, LAST).reverse()].join(' ')}
              fill={VALUATION} opacity={0.48}
            />
            {line(exValuation, FIRST_SPLIT, LAST - 1, EARNINGS)}
            {line(exValuation, LAST - 1, LAST, EARNINGS, true)}
            {line(actual, 0, LAST - 1, INK)}
            {line(actual, LAST - 1, LAST, INK, true)}
            {actual.map((v, i) => (
              <g key={i} stroke="#181c27" strokeWidth={2}>
                {i > FIRST_SPLIT && <circle cx={x(i)} cy={y(exValuation[i])} r={5} fill={EARNINGS} />}
                <circle cx={x(i)} cy={y(v)} r={5} fill={INK} />
              </g>
            ))}

            <text x={x(0)} y={y(100) - 12} style={strong}>$100</text>
            <text x={x(2)} y={y(actual[2]) + 24} textAnchor="middle" style={strong}>${Math.round(actual[2])}</text>

            {narrow ? (
              <>
                <circle cx={6} cy={10} r={5} fill={EARNINGS} />
                <text x={18} y={15} style={strong}>{endExVal} without valuation changes</text>
                <circle cx={6} cy={30} r={5} fill={INK} />
                <text x={18} y={35} style={strong}>{endActual} actual</text>
              </>
            ) : (
              <>
                <text x={x(3) + 14} y={y(actual[3]) + 24} style={strong}>Prices lagged earnings</text>
                <text x={x(5) - 14} y={y(actual[5]) - 20} textAnchor="end" style={strong}>Prices ran ahead of earnings</text>
                <text x={x(LAST) + 16} y={endY - 20} style={{ ...strong, fontSize: 22, fontWeight: 700 }}>{endExVal}</text>
                <text x={x(LAST) + 16} y={endY - 3} style={text}>without valuation changes</text>
                <text x={x(LAST) + 16} y={endY + 27} style={{ ...strong, fontSize: 22, fontWeight: 700 }}>{endActual}</text>
                <text x={x(LAST) + 16} y={endY + 44} style={text}>actual</text>
              </>
            )}

            {YEARS.map((yr, i) => (
              <text key={yr.year} x={mid(i)} y={yearY} textAnchor="middle" style={strong}>
                {narrow ? `’${yearLabel(yr).slice(2)}` : yearLabel(yr)}
              </text>
            ))}
            {ROWS.map((row, k) => {
              const labelY = narrow ? rowY(k) - 18 : rowY(k)
              return (
                <g key={row.label}>
                  {row.color && <rect x={0} y={labelY - 10} width={10} height={10} rx={3} fill={row.color} />}
                  <text x={row.color ? 16 : 0} y={labelY} style={k === 0 ? strong : text}>{row.label}</text>
                  {YEARS.map((yr, i) => (
                    <text
                      key={yr.year} x={mid(i)} y={rowY(k)} textAnchor="middle"
                      style={{ fill: INK, fontSize: k === 0 && !narrow ? 18 : 14, fontWeight: k === 0 ? 700 : 500 }}
                    >
                      {row.value(yr)}
                    </text>
                  ))}
                </g>
              )
            })}

            {YEARS.map((yr, i) => (
              <rect
                key={yr.year} data-year={yr.year} x={x(i)} y={top} width={colW} height={height - top} rx={6}
                fill="#fff" fillOpacity={active === i ? 0.05 : 0} tabIndex={0} role="img"
                aria-label={`${yearLabel(yr)}: ${ROWS.map(r => `${r.label} ${r.value(yr)}`).join(', ')}`}
                style={{ outline: 'none' }}
                onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)}
                onClick={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              />
            ))}
          </svg>
        )}

        {tip && (
          <div
            style={{
              position: 'absolute', left: tipX, top: top + 8, width: tipW, pointerEvents: 'none', zIndex: 5,
              background: '#0d0f14', border: '1px solid #2e364a', borderRadius: 8, padding: '10px 12px',
              fontSize: 13, lineHeight: 1.55, color: MUTED,
            }}
          >
            <b style={{ color: INK }}>{yearLabel(tip)}</b>
            {tip.split ? (
              <>
                <TipRow label="Earnings growth" value={`${signed(tip.split.earningsGrowth)}%`} />
                {tip.split.earningsGrowthExMeta != null && (
                  <TipRow label="Without Meta’s one-offs" value={`${signed(tip.split.earningsGrowthExMeta)}%`} />
                )}
                <TipRow label="P/E" value={`${Math.round(tip.split.peStart)} to ${Math.round(tip.split.peEnd)}`} />
              </>
            ) : (
              <div>Profits and losses nearly cancelled out, so growth and valuation can’t be separated.</div>
            )}
            <b style={{ color: INK, display: 'block', marginTop: 6 }}>Biggest movers, price while held</b>
            {tip.movers.map(([name, change]) => (
              <TipRow key={name} label={name} value={`${signed(change)}%`} />
            ))}
          </div>
        )}
      </div>

      <p className="disclaimer" style={{ marginTop: 12 }}>
        Value of $100 invested at the start of 2021. 2025 includes Meta&apos;s one-time tax charge; without it, earnings
        added 9 points and valuation 19. 2026(E) uses prices on Dec 21, 2026 and consensus for the last quarter.
      </p>
    </div>
  )
}
