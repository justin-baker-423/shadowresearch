import StalwartsShell from "@/components/StalwartsShell"
import { STALWARTS } from "@/lib/stalwarts-data"
import type { Drawdown } from "@/lib/stalwarts-engine"
import { fetchDividendRates } from "@/lib/portfolio/prices"

export const revalidate = 300 // refresh prices every 5 minutes

export const metadata = { title: "GDP+ Stalwarts · Shadow Research" }

async function yahooPrice(ticker: string): Promise<number | null> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=1d`,
      {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
        next: { revalidate: 300 },
      }
    )
    if (!res.ok) return null
    const json = await res.json()
    const price = json?.chart?.result?.[0]?.meta?.regularMarketPrice
    return typeof price === "number" ? price : null
  } catch {
    return null
  }
}

const ym = (sec: number) => new Date(sec * 1000).toISOString().slice(0, 7)

/** Worst drawdown over the last 10 years, from weekly bars (split-adjusted). */
async function yahooDrawdown(ticker: string): Promise<Drawdown | null> {
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1wk&range=10y`,
      {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
        next: { revalidate: 86400 },
      }
    )
    if (!res.ok) return null
    const r = (await res.json())?.chart?.result?.[0]
    const ts: number[] = r?.timestamp ?? []
    const q = r?.indicators?.quote?.[0] ?? {}
    const closes: (number | null)[] = q.close ?? []
    const lows:   (number | null)[] = q.low ?? []
    if (ts.length < 50) return null
    let peak = -Infinity, peakT = ts[0], dd = 0, ddPeakT = ts[0], ddTroughT = ts[0]
    ts.forEach((t, i) => {
      const c = closes[i]
      if (c == null) return
      if (c > peak) { peak = c; peakT = t }
      const fall = (lows[i] ?? c) / peak - 1
      if (fall < dd) { dd = fall; ddPeakT = peakT; ddTroughT = t }
    })
    return { dd, peak: ym(ddPeakT), trough: ym(ddTroughT), since: ym(ts[0]) }
  } catch {
    return null
  }
}

export default async function StalwartsPage() {
  const tickers = STALWARTS.map(s => s.ticker)

  const [quotes, cadUsd, divRates, dds] = await Promise.all([
    Promise.all(tickers.map(t => yahooPrice(t))),
    yahooPrice("CADUSD=X"),
    fetchDividendRates(tickers).catch(() => new Map<string, number>()),
    Promise.all(tickers.map(t => yahooDrawdown(t))),
  ])
  const drawdowns: Record<string, Drawdown> = {}
  tickers.forEach((t, i) => { const d = dds[i]; if (d) drawdowns[t] = d })

  const prices: Record<string, number> = {}
  tickers.forEach((t, i) => { const q = quotes[i]; if (q) prices[t] = q })
  const live = Object.keys(prices).length

  const priceSource =
    live === tickers.length ? "Live · Yahoo Finance"
    : live > 0              ? `Live for ${live} of ${tickers.length} · rest use fallback prices`
    :                         "Fallback prices (live quotes unavailable)"

  return (
    <StalwartsShell
      stalwarts={STALWARTS}
      prices={prices}
      dividends={Object.fromEntries(divRates)}
      drawdowns={drawdowns}
      cadUsd={cadUsd ?? 0.72}
      fxLive={cadUsd != null}
      priceSource={priceSource}
    />
  )
}
