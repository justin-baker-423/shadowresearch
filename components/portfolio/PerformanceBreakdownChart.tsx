'use client'

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import { PERFORMANCE_YEARS as YEARS, PerformanceYear } from '@/lib/portfolio/performance-breakdown'

ChartJS.register(CategoryScale, LinearScale, LineElement, PointElement, Filler, Tooltip)

// `actual` chains the yearly returns from $100. `exValuation` is the same money less every
// valuation gain or loss so far, so the gap between the two lines is exactly valuation.
// It starts where the first split year starts.
const FIRST_SPLIT = YEARS.findIndex(y => y.split)
const actual: number[] = [100]
const exValuation: (number | null)[] = [null]
let valuationGap = 0
YEARS.forEach((y, i) => {
  const start = actual[i]
  actual.push(start * (1 + y.totalReturn / 100))
  if (y.split) valuationGap += (start * y.split.valuation) / 100
  exValuation.push(i >= FIRST_SPLIT - 1 ? actual[i + 1] - valuationGap : null)
})

const endActual      = actual[actual.length - 1]
const endExValuation = endActual - valuationGap

// ── Helpers ───────────────────────────────────────────────────────────────────

function signed(n: number) {
  const r = Math.round(n)
  return r > 0 ? `+${r}` : r < 0 ? `${r}` : '0'
}

function retColor(n: number) {
  const r = Math.round(n)
  return r > 0 ? 'var(--green)' : r < 0 ? 'var(--red)' : 'var(--text-1)'
}

const yearLabel = (y: PerformanceYear) => (y.estimate ? `${y.year}(E)` : `${y.year}`)

function yearDetail(y: PerformanceYear): string[] {
  const lines: string[] = []
  if (y.split) {
    lines.push(`Earnings growth: ${signed(y.split.earningsGrowth)}%`)
    if (y.split.earningsGrowthExMeta != null) {
      lines.push(`Without Meta one-offs: ${signed(y.split.earningsGrowthExMeta)}%`)
    }
    lines.push(`P/E: ${Math.round(y.split.peStart)} to ${Math.round(y.split.peEnd)}`)
  }
  return [...lines, '', 'Biggest movers (price while held)', ...y.movers.map(([name, v]) => `${name}: ${signed(v)}%`)]
}

// ── Layout ────────────────────────────────────────────────────────────────────
// The chart's slots and the split's columns share one grid, so each year's split sits
// directly under its point. The first slot ("Start") is the split's label column.

const AXIS_W  = 40
const GRID    = {
  display: 'grid',
  gridTemplateColumns: `calc(${AXIS_W}px + (100% - ${AXIS_W}px) / ${YEARS.length + 1}) repeat(${YEARS.length}, minmax(0, 1fr))`,
  alignItems: 'center',
  padding: '8px 0',
  borderTop: '1px solid var(--border)',
}

const ROWS: { label: string; value: (y: PerformanceYear) => string }[] = [
  { label: 'Earnings growth', value: y => (y.split ? signed(y.split.growth) : 'n.m.') },
  { label: 'Valuation',       value: y => (y.split ? signed(y.split.valuation) : 'n.m.') },
  { label: 'ETFs, other',     value: y => signed(y.totalReturn - y.stocks) },
]

// ── Component ─────────────────────────────────────────────────────────────────

export default function PerformanceBreakdownChart() {
  const line = {
    borderWidth:      2,
    pointRadius:      3,
    pointHoverRadius: 5,
    segment: {
      borderDash: (ctx: { p1DataIndex: number }) => (YEARS[ctx.p1DataIndex - 1]?.estimate ? [4, 3] : undefined),
    },
  }

  const chartData = {
    labels: ['Start', ...YEARS.map(yearLabel)],
    datasets: [
      {
        ...line,
        label:           'Portfolio',
        data:            actual,
        borderColor:     '#4f8ef7',
        backgroundColor: '#4f8ef7',
        fill: { target: 1, above: 'rgba(245,166,35,0.22)', below: 'rgba(245,166,35,0.22)' },
      },
      {
        ...line,
        label:           'Without valuation changes',
        data:            exValuation,
        borderColor:     '#3ecf8e',
        backgroundColor: '#3ecf8e',
        fill:            false,
      },
    ],
  }

  const options: Parameters<typeof Line>[0]['options'] = {
    responsive:          true,
    maintainAspectRatio: false,
    animation:           { duration: 400 },
    interaction:         { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#181c27',
        borderColor:     '#252b3b',
        borderWidth:     1,
        titleColor:      '#e8eaf0',
        bodyColor:       '#8892a4',
        padding:         10,
        displayColors:   false,
        callbacks: {
          title: items => (items[0]?.dataIndex ? items[0].label : 'Start of 2021'),
          label: ctx => `${ctx.dataset.label}: $${Math.round(ctx.parsed.y ?? 0)}`,
          afterBody: items => {
            const year = YEARS[(items[0]?.dataIndex ?? 0) - 1]
            return year ? yearDetail(year) : []
          },
        },
      },
    },
    scales: {
      x: {
        offset: true,
        grid:   { color: 'rgba(37,43,59,0.6)', offset: false },
        border: { display: false },
        ticks:  { color: '#505a6e', font: { size: 10 }, maxRotation: 0, autoSkip: false },
      },
      y: {
        afterFit: axis => { axis.width = AXIS_W },
        grid:   { color: 'rgba(37,43,59,0.6)' },
        border: { display: false },
        ticks:  { color: '#505a6e', font: { size: 10 }, callback: (v: unknown) => `$${Number(v)}` },
      },
    },
  }

  return (
    <div>
      {/* Legend */}
      <div className="port-chart-legend" style={{ flexWrap: 'wrap', rowGap: 4 }}>
        <div className="port-chart-legend-item">
          <div className="port-chart-legend-dot" style={{ background: '#4f8ef7' }} />
          Portfolio
        </div>
        <div className="port-chart-legend-item">
          <div className="port-chart-legend-dot" style={{ background: '#3ecf8e' }} />
          Without valuation changes
        </div>
        <div className="port-chart-legend-item">
          <div className="port-chart-legend-dot" style={{ background: 'rgba(245,166,35,0.35)', height: 8 }} />
          Valuation
        </div>
      </div>

      {/* Chart */}
      <div className="port-chart-wrap" style={{ height: 260 }}>
        <Line data={chartData} options={options} />
      </div>

      {/* Yearly split, in points of return */}
      <div role="table" style={{ marginTop: 10, fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
        <div role="row" style={{ ...GRID, fontWeight: 600 }}>
          <span role="rowheader" style={{ color: 'var(--text-1)' }}>Return</span>
          {YEARS.map(y => (
            <span key={y.year} role="cell" style={{ textAlign: 'center', color: retColor(y.totalReturn) }}>
              {signed(y.totalReturn)}%
            </span>
          ))}
        </div>
        {ROWS.map(row => (
          <div key={row.label} role="row" style={{ ...GRID, color: 'var(--text-2)' }}>
            <span role="rowheader">{row.label}</span>
            {YEARS.map(y => (
              <span key={y.year} role="cell" style={{ textAlign: 'center' }}>{row.value(y)}</span>
            ))}
          </div>
        ))}
      </div>

      {/* Summary row */}
      <div className="port-chart-summary" style={{ marginTop: 0 }}>
        <div className="port-chart-stat">
          <span className="port-chart-stat-label">$100 became</span>
          <span className="port-chart-stat-value">${Math.round(endActual)}</span>
        </div>
        <div className="port-chart-stat">
          <span className="port-chart-stat-label">Without valuation changes</span>
          <span className="port-chart-stat-value">${Math.round(endExValuation)}</span>
        </div>
      </div>

      <p className="disclaimer" style={{ marginTop: 12 }}>
        $100 invested at the start of 2021 · Yearly split in points of return · n.m. = profits and losses nearly
        cancelled out · 2025 includes Meta&apos;s one-time tax charge; without it, earnings added 9 points and
        valuation 19 · 2026(E) uses prices on Dec 21, 2026 and consensus for the last quarter
      </p>
    </div>
  )
}
