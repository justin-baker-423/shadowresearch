#!/usr/bin/env python3
"""Build the fundamentals file for the daily value screener dashboard.

Screen (the price-dependent P/E < 15 test is applied live on the dashboard):
  * listed on NYSE, Nasdaq or Cboe (SEC ticker list; OTC excluded)
  * not a bank (SIC 6021-6036 or 6712)
  * positive operating income (us-gaap:OperatingIncomeLoss, 10-K) in each of
    the last 10 fiscal years
  * ROCE > 20% or < 0%, where ROCE = latest FY operating income /
    (total assets - current liabilities) at that fiscal year end
  * debt / equity < 0.8 at the latest balance sheet (borrowings only; negative
    equity fails)

Data: SEC EDGAR only (free). XBRL "frames" give a cheap pre-filter across all
filers; each candidate is then checked against its own 10-K history from
"companyfacts". Writes JSON {rows, meta} to the path given as argv[1].

Usage: python3 build_screener.py out.json
"""
import json
import sys
import time
import urllib.request
from datetime import date, datetime, timezone

UA = "ShadowResearch screener research-bot@example.com"
EXCHANGES = {"NYSE", "Nasdaq", "CBOE"}
BANK_SIC = {6021, 6022, 6029, 6035, 6036, 6712}
ROCE_HIGH = 0.20
YEARS = 10
DE_MAX = 0.8
_last = [0.0]


def get(url):
    # SEC fair access: stay under 10 requests per second.
    wait = 0.13 - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=60) as r:
                _last[0] = time.time()
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            time.sleep(2 ** attempt)
        except Exception:
            time.sleep(2 ** attempt)
    raise RuntimeError("failed: " + url)


def d(s):
    return date.fromisoformat(s)


def annual_10k(facts, tag, unit="USD"):
    """{fiscal year end: value} for ~12-month 10-K facts, latest filing wins."""
    try:
        items = facts["facts"]["us-gaap"][tag]["units"][unit]
    except KeyError:
        return {}
    out = {}
    for f in items:
        if not f.get("form", "").startswith("10-K") or "start" not in f:
            continue
        days = (d(f["end"]) - d(f["start"])).days
        if not 350 <= days <= 380:
            continue
        prev = out.get(f["end"])
        if prev is None or f["filed"] >= prev[1]:
            out[f["end"]] = (f["val"], f["filed"])
    return {k: v[0] for k, v in out.items()}


def instant(facts, tag, end):
    try:
        items = facts["facts"]["us-gaap"][tag]["units"]["USD"]
    except KeyError:
        return None
    vals = [f for f in items if f["end"] == end and "start" not in f]
    if not vals:
        return None
    return max(vals, key=lambda f: f["filed"])["val"]


def ttm(facts, tag, unit):
    """Trailing 12 months of a flow: last FY + current YTD - prior-year YTD.

    Returns (value, as-of date, "FY" or "TTM") or None.
    """
    try:
        items = facts["facts"]["us-gaap"][tag]["units"][unit]
    except KeyError:
        return None
    dur = {}
    for f in items:
        if "start" not in f:
            continue
        key = (f["start"], f["end"])
        if key not in dur or f["filed"] >= dur[key][1]:
            dur[key] = (f["val"], f["filed"])
    annual = {e: v for (s, e), (v, _) in dur.items() if 350 <= (d(e) - d(s)).days <= 380}
    if not annual:
        return None
    fy_end = max(annual)
    # Year-to-date periods that start the day after the last fiscal year.
    ytd = [(s, e, v) for (s, e), (v, _) in dur.items()
           if (d(s) - d(fy_end)).days in (0, 1) and 80 <= (d(e) - d(s)).days <= 300]
    if ytd:
        s, e, v = max(ytd, key=lambda x: x[1])
        n = (d(e) - d(s)).days
        prior = [pv for (ps, pe), (pv, _) in dur.items()
                 if abs((d(e) - d(pe)).days - 365) <= 10 and abs((d(pe) - d(ps)).days - n) <= 10]
        if prior:
            return annual[fy_end] + v - prior[0], e, "TTM"
    return annual[fy_end], fy_end, "FY"


def latest_shares(facts):
    for ns, tag in (("us-gaap", "WeightedAverageNumberOfDilutedSharesOutstanding"),
                    ("dei", "EntityCommonStockSharesOutstanding")):
        try:
            items = facts["facts"][ns][tag]["units"]["shares"]
        except KeyError:
            continue
        if items:
            f = max(items, key=lambda f: (f["end"], f["filed"]))
            # Some filers tag shares in millions (MCD: 711); skip implausible counts.
            if (date.today() - d(f["end"])).days <= 550 and f["val"] >= 1e5:
                return f["val"], f["end"]
    return None, None


def eps_consistent(facts, tag):
    """True if the last fiscal year's EPS is in line with its own 9-month YTD."""
    try:
        items = facts["facts"]["us-gaap"][tag]["units"]["USD/shares"]
    except KeyError:
        return False
    annual = [f for f in items if f.get("form", "").startswith("10-K") and "start" in f
              and 350 <= (d(f["end"]) - d(f["start"])).days <= 380]
    if not annual:
        return False
    fy = max(annual, key=lambda f: (f["end"], f["filed"]))
    ytd = [f for f in items if f.get("start") == fy["start"] and f["end"] < fy["end"]]
    if not ytd:
        return True
    part = max(ytd, key=lambda f: f["end"])["val"]
    if fy["val"] <= 0 or part <= 0:
        return True
    return 0.33 <= fy["val"] / part <= 3


def ttm_eps(facts):
    """Trailing-12-month diluted EPS and how it was found.

    Tries each EPS tag and keeps the most recent, since companies switch tags.
    Companies that tag EPS only by share class (Visa, Monster) have no plain
    EPS fact, so fall back to TTM net income / latest shares outstanding.
    """
    best = None
    for tag in ("EarningsPerShareDiluted", "EarningsPerShareBasicAndDiluted", "EarningsPerShareBasic"):
        r = ttm(facts, tag, "USD/shares")
        if r and (best is None or r[1] > best[1]):
            best = (r[0], r[1], r[2] + " EPS", tag)
    ni = ttm(facts, "NetIncomeLoss", "USD") or ttm(facts, "ProfitLoss", "USD")
    shares, _ = latest_shares(facts)
    alt = (ni[0] / shares, ni[1], ni[2] + " net income / shares") if ni and shares else None
    if best is None or (date.today() - d(best[1])).days > 550:
        best = alt
    elif alt and alt[0] > 0 and best[0] > 0 and not 0.5 <= best[0] / alt[0] <= 2 \
            and not eps_consistent(facts, best[3]):
        # A mistagged EPS fact (NRC filed 50 for $0.50) breaks its own series.
        best = alt
    if best is None or (date.today() - d(best[1])).days > 550:
        return None, None, None  # no recent EPS reported
    return round(best[0], 4), best[1], best[2]


def first_instant(facts, tags, end):
    for t in tags:
        v = instant(facts, t, end)
        if v is not None:
            return v
    return None


def debt_to_equity(facts):
    """Total debt / shareholders' equity at the latest balance sheet date.

    Debt is borrowings only (notes, loans, commercial paper), not leases or other
    liabilities. Returns (ratio, debt, equity, date); ratio is None if equity <= 0.
    """
    eq_tags = ("StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest")
    ends = []
    for t in eq_tags:
        try:
            ends += [f["end"] for f in facts["facts"]["us-gaap"][t]["units"]["USD"] if "start" not in f]
        except KeyError:
            pass
    if not ends:
        return None, None, None, None
    end = max(ends)
    equity = first_instant(facts, eq_tags, end)
    total = first_instant(facts, ("LongTermDebt", "DebtLongtermAndShorttermCombinedAmount"), end)
    if total is None:
        total = (first_instant(facts, ("LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations",
                                       "LongTermNotesPayable", "SeniorLongTermNotes", "ConvertibleNotesPayable"), end) or 0) \
              + (first_instant(facts, ("LongTermDebtCurrent", "LongTermDebtAndCapitalLeaseObligationsCurrent"), end) or 0)
    short = first_instant(facts, ("DebtCurrent",), end)
    if short is None:
        short = (first_instant(facts, ("ShortTermBorrowings",), end) or 0) + (first_instant(facts, ("CommercialPaper",), end) or 0)
    else:
        short = max(0, short - (first_instant(facts, ("LongTermDebtCurrent",), end) or 0))
    debt = total + short
    ratio = debt / equity if equity and equity > 0 else None
    return ratio, debt, equity, end


def main(out_path):
    today = date.today()
    tick = get("https://www.sec.gov/files/company_tickers_exchange.json")
    listed = {}
    for cik, name, ticker, exch in tick["data"]:
        if exch in EXCHANGES and cik not in listed:
            listed[cik] = (ticker, name, exch)

    # Pre-filter with frames: positive operating income in recent calendar years.
    cy = today.year - 1
    frames = {}
    for y in range(cy - YEARS, cy + 2):
        fr = get(f"https://data.sec.gov/api/xbrl/frames/us-gaap/OperatingIncomeLoss/USD/CY{y}.json")
        for row in (fr or {}).get("data", []):
            frames.setdefault(row["cik"], {})[y] = row["val"]
    cands = []
    for cik in listed:
        ys = frames.get(cik, {})
        window = [ys[y] for y in range(cy - YEARS + 1, cy + 1) if y in ys]
        if len(window) >= YEARS - 3 and all(v > 0 for v in ys.values()):
            cands.append(cik)
    print(f"{len(listed)} listed, {len(cands)} frame candidates", file=sys.stderr)

    rows, checked = [], 0
    for cik in cands:
        facts = get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json")
        checked += 1
        if not facts:
            continue
        op = annual_10k(facts, "OperatingIncomeLoss")
        ends = sorted(op)[-YEARS:]
        if len(ends) < YEARS:
            continue
        # Consecutive fiscal years, the latest within the last 18 months.
        gaps = [(d(b) - d(a)).days for a, b in zip(ends, ends[1:])]
        if any(not 330 <= g <= 400 for g in gaps) or (today - d(ends[-1])).days > 550:
            continue
        hist = [op[e] for e in ends]
        if min(hist) <= 0:
            continue
        assets = instant(facts, "Assets", ends[-1])
        cur_liab = instant(facts, "LiabilitiesCurrent", ends[-1])
        if assets is None or cur_liab is None:
            continue
        cap = assets - cur_liab
        roce = hist[-1] / cap if cap else None
        if roce is None or not (roce > ROCE_HIGH or roce < 0):
            continue
        de, debt, equity, bs_date = debt_to_equity(facts)
        if de is None or de >= DE_MAX:
            continue  # negative equity or too much debt
        sub = get(f"https://data.sec.gov/submissions/CIK{cik:010d}.json") or {}
        sic = int(sub.get("sic") or 0)
        if sic in BANK_SIC:
            continue
        eps, eps_asof, eps_basis = ttm_eps(facts)
        ticker, name, exch = listed[cik]
        rows.append({
            "ticker": ticker,
            "tvTicker": ticker.replace("-", "."),
            "name": sub.get("name") or name,
            "exchange": exch,
            "sic": sic,
            "industry": sub.get("sicDescription") or "",
            "fyEnd": ends[-1],
            "opIncomeLatest": hist[-1],
            "opIncomeMin10y": min(hist),
            "opIncome10y": json.dumps(hist),
            "capitalEmployed": cap,
            "roce": round(roce, 4),
            "epsTtm": eps,
            "epsAsOf": eps_asof,
            "epsBasis": eps_basis,
            "debtToEquity": round(de, 3),
            "debt": debt,
            "equity": equity,
            "balanceSheetDate": bs_date,
            "cik": cik,
        })
    rows.sort(key=lambda r: r["roce"], reverse=True)
    built = datetime.now(timezone.utc).isoformat(timespec="seconds")
    code = open(__file__).read()
    meta = [
        {"label": "build_screener.py", "value": code, "type": "code", "lang": "python"},
        {"label": "Input", "value": "SEC EDGAR: company_tickers_exchange.json, XBRL frames, companyfacts, submissions"},
        {"label": "Built", "value": built},
        {"label": "Universe", "value": f"{len(listed)} NYSE/Nasdaq/Cboe filers; {len(cands)} frame candidates; {checked} checked"},
    ]
    with open(out_path, "w") as fh:
        json.dump({"rows": rows, "meta": meta}, fh)
    print(f"{len(rows)} rows -> {out_path}", file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1])
