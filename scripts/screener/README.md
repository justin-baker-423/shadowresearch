# Daily value screener

Builds the SEC fundamentals file behind the "Daily value screen" dashboard
(https://claude.ai/artifact/WJmfpHkNNQuMSCncJjYtBX).

    python3 -I scripts/screener/build_screener.py out.json

Screen: NYSE/Nasdaq/Cboe listing (no OTC), no banks (SIC 6021-6036, 6712),
positive operating income in each of the last 10 fiscal years (10-K), and
ROCE = operating income / (total assets - current liabilities) above 20% or
below 0%, and debt / equity under 0.8 (borrowings only; negative equity fails). The P/E < 15 test uses live TradingView prices on the dashboard,
against the trailing-12-month diluted EPS this script writes.

Data is SEC EDGAR only (needs data.sec.gov and www.sec.gov). A full run takes
about 8 minutes. A scheduled task reruns it each weekday morning and uploads
the result to the dashboard. `dashboard/index.html` is a copy of the page.
