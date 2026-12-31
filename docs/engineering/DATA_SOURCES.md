# Data sources and their terms

Every outside source Econova uses, what for, how often, and what must change before charging money.

| Source | What we take | How | How often | Today | Before charging money |
|---|---|---|---|---|---|
| **YouTube** (6 finance channels, `cloud/sources.json`) | New videos on each channel | Public uploads feed (RSS) | Hourly | Free | Check YouTube's and each channel's terms for commercial summarising; we keep short notes and link to the moment |
| **YouTube Data API** | The list of each channel's older uploads and their lengths | `YOUTUBE_API_KEY` | A few pages a run, until a year back is covered | Free | Its rules limit how long data from the API may be kept (30 days for most of it); we keep titles and dates for a year. Settle this before launch |
| **Google Gemini** | Reads each video once: calls, speakers, reasons, moments | Gemini API (`GEMINI_API_KEY`) | Once per video | Free tier | Paid key (the free tier may use inputs to improve Google's products; low daily limits) |
| **Yahoo Finance** | Month-end prices since listing (with dividends), SPY and INR=X, for the time machine | Public chart endpoint | Weekly a stock | No contract | The same licensed feed, with history and dividends; `app/history.py` |
| **Yahoo Finance**, Stooq fallback | Daily closes, a year per stock | Public chart endpoints | Until the day's close is in, at most every 2 hours | No contract | A licensed price feed with display rights (Polygon, Twelve Data, Finnhub, EODHD); one function in `app/prices.py` |
| **TipRanks** | Consensus, price target, Smart Score, sentiment, insider and hedge-fund scores, results date; named analysts' ratings (team preview) | TipRanks MCP (`TIPRANKS_API_KEY`) | A batch and one stock's analysts a weekday, within 50 calls a month | Free developer key | A commercial licence to show their data to customers |
| **SEC EDGAR** | Each company's filed sales, profit, cash and debt; its 8-K notices | data.sec.gov, no key; `SEC_CONTACT` says who is asking | Figures weekly a stock, notices daily for members' stocks | Free, public | Fine; stay under 10 requests a second |
| **Kalshi** | Odds: Fed decision, CPI, jobs, recession | Public market-data API, no key | Once a day | Free | Check Kalshi's terms for commercial display |
| **Nasdaq Trader** | The US symbol list for search | Public symbol files (FTP mirrors) | When `make_symbols.py` is run | Free | Fine |
| **Google Finance** | Nothing read; a link from each stock page | Link only | — | — | — |

**Reviewed 18 December 2026** (from search summaries of each provider's terms, not a legal opinion): Yahoo's data is
for personal use, Stooq is reported as non-commercial, TipRanks' programmatic licence is narrow, and YouTube's terms
restrict automated and commercial use. **Decision: nothing is charged for until price and rating data are licensed and a
lawyer has given an opinion** ([issue 28](https://github.com/Uma-mahesh69/market-video-digest/issues/28)). Price feeds
to get quotes from: Intrinio, Twelve Data, EODHD, marketstack.

Looked at and **not used**: S&P 500 MCP servers (no data of their own; licence and security problems), Robinhood and
Public trading APIs (personal use only; would make us a broker), Polymarket (crypto-settled; Kalshi covers what moves
stocks). Details: [../product/EXPLORATIONS.md](../product/EXPLORATIONS.md).
