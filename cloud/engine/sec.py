"""What the companies themselves filed with the US regulator, the SEC: their yearly figures and their news filings.

Free and public, no key: data.sec.gov. Two things are read:
  - companyfacts: the figures in every annual and quarterly report, each with the day it was filed. From them: sales and
    how they changed, profit, cash coming in, debt and cash. Refreshed weekly (reports come once a quarter).
  - submissions: the list of filings. The 8-K ones are a company's "something happened" notices, each with item
    numbers that say what; they become one plain line each, with a link to the filing.

The SEC asks every automated reader to say who it is (https://www.sec.gov/os/accessing-edgar-data): set SEC_CONTACT
(a name and an email address) for the engine. Without it a plain product name is sent, which the SEC may turn away;
the run then says so and carries on without these figures. Never raises: company figures are extra."""
import json
import os
import re
import time
import urllib.error
import urllib.request
from datetime import date, timedelta

TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"
FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json"
SUBMISSIONS_URL = "https://data.sec.gov/submissions/CIK{cik:010d}.json"
US_TICKER = re.compile(r"^[A-Z]{1,5}(-[A-Z])?$")

FACTS_DAYS = 7          # a company's figures are asked for again after this long
FACTS_PER_RUN = 60      # and at most this many a run (each answer is a few megabytes)
FILINGS_PER_RUN = 80
KEEP_FILING_DAYS = 30
STALE_PERIOD_DAYS = 500   # figures for a period that ended longer ago than this say nothing about the company now

# What each 8-K item means, in plain words. Items not here (exhibits, voting results, presentations) are left out.
ITEMS = {
    "1.01": "signed an important agreement", "1.02": "ended an important agreement", "1.03": "filed for bankruptcy",
    "2.01": "completed buying or selling a business", "2.02": "published its results", "2.03": "took on new debt",
    "2.05": "announced cost cuts", "2.06": "lowered the value of something it owns", "3.01": "was warned about keeping its stock market listing",
    "4.01": "changed its auditor", "4.02": "said earlier financial results cannot be relied on", "5.02": "had a change of leaders or board members",
    "8.01": "announced other news",
}
RED_ITEMS = ("1.03", "3.01", "4.02")   # serious enough to change a view by themselves

# The names a figure can be filed under; companies switch between them, so the newest one wins.
REVENUE = ("RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet",
           "RevenueFromContractWithCustomerIncludingAssessedTax", "RevenuesNetOfInterestExpense")
PROFIT = ("NetIncomeLoss", "ProfitLoss")
CASH_IN = ("NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations")
DEBT_WHOLE = ("LongTermDebt", "LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities", "DebtLongtermAndShorttermCombinedAmount")
# the long-term part and what falls due within a year, added together. The long-term part is required: the short
# part alone is a sliver of the debt, and calling it the total would call a heavy borrower debt-free
DEBT_LONG = ("LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations", "LongTermNotesPayable")
DEBT_SOON = ("LongTermDebtCurrent", "DebtCurrent", "NotesPayableCurrent")
CASH = ("CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents")


class SecError(RuntimeError):
    pass


def user_agent():
    return os.environ.get("SEC_CONTACT", "").strip() or "Econova research engine"


def get_json(url, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": user_agent(), "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        if err.code == 404:
            return None   # a company with no XBRL figures (some funds and foreign filers)
        raise SecError(f"SEC answered {err.code}" + ("; set SEC_CONTACT (a name and email), the SEC requires it" if err.code == 403 else ""))
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as err:
        raise SecError(f"SEC not reached ({type(err).__name__})")


def ciks(data):
    """{ticker: company number} from company_tickers.json."""
    return {str(v["ticker"]).upper().replace(".", "-"): int(v["cik_str"]) for v in (data or {}).values() if v.get("ticker")}


# ---------------------------------------------------------------- the figures

def _day(text):
    return date.fromisoformat(text)


def _facts(gaap, tag, as_of):
    """This figure's values as they were known on `as_of`: {(start, end): value}, the latest filing of each period."""
    out = {}
    for row in (((gaap.get(tag) or {}).get("units") or {}).get("USD")) or []:
        end, filed, val = row.get("end"), row.get("filed") or "", row.get("val")
        if not end or val is None or (as_of and filed > as_of):
            continue
        key = (row.get("start"), end)
        if key not in out or filed >= out[key][1]:
            out[key] = (val, filed)
    return {k: v for k, (v, _) in out.items()}


def _spans(periods):
    return [(s, e, (_day(e) - _day(s)).days, v) for (s, e), v in periods.items() if s]


def _years(spans):
    """The full years, newest first."""
    return sorted((x for x in spans if 350 <= x[2] <= 380), key=lambda x: x[1], reverse=True)


def _year_total(spans, latest_end=None):
    """The twelve months to the newest reported period: (total, end). The last full year, plus the months reported
    since, minus the same months a year before. `latest_end` caps how recent it may be (for "a year earlier")."""
    spans = [x for x in spans if not latest_end or x[1] <= latest_end]
    years = _years(spans)
    if not years:
        return None, None
    start, end, _, total = years[0]
    since = [x for x in spans if x[1] > end and x[2] < 350 and -5 <= (_day(x[0]) - _day(end)).days <= 10]
    if since:
        s, e, days, value = max(since, key=lambda x: (x[1], x[2]))
        before = [x for x in spans if abs(x[2] - days) <= 12 and abs((_day(e) - _day(x[1])).days - 365) <= 15]
        if before:
            return total + value - before[0][3], e
    return total, end


def _flow(gaap, tags, as_of):
    """Money that flows (sales, profit, cash): (the latest twelve months, end of that period, growth pair). The pair is
    (a year, the year before it), exactly a year apart, or None: comparing anything else would mislead."""
    best = (None, None, None)
    for tag in tags:
        spans = _spans(_facts(gaap, tag, as_of))
        total, end = _year_total(spans)
        if not end or (best[1] is not None and end <= best[1]):
            continue
        earlier, earlier_end = _year_total(spans, (_day(end) - timedelta(days=345)).isoformat())
        years = _years(spans)
        apart = lambda a, b: abs((_day(a) - _day(b)).days - 365) <= 20
        pair = ((total, earlier) if earlier_end and apart(end, earlier_end)
                else (years[0][3], years[1][3]) if len(years) > 1 and apart(years[0][1], years[1][1]) else None)
        best = (total, end, pair)
    return best


def _level(gaap, tags, as_of):
    """The newest value of a balance (debt, cash): (value, date)."""
    best = (None, None)
    for tag in tags:
        for (_, end), value in _facts(gaap, tag, as_of).items():
            if best[1] is None or end > best[1]:
                best = (value, end)
    return best


def _at(gaap, tags, as_of, end):
    """A balance on one particular date: (value, date), or (None, None)."""
    for tag in tags:
        for (_, day), value in _facts(gaap, tag, as_of).items():
            if day == end:
                return value, day
    return None, None


def fundamentals(data, as_of=None):
    """A company's condition from its filings, as it was known on `as_of` (YYYY-MM-DD; default: now). None when there
    is too little to say anything, or only old figures."""
    gaap = ((data or {}).get("facts") or {}).get("us-gaap") or {}
    sales, end, pair = _flow(gaap, REVENUE, as_of)
    profit, profit_end, _ = _flow(gaap, PROFIT, as_of)
    cash_in = _flow(gaap, CASH_IN, as_of)[0]
    end = max(filter(None, (end, profit_end)), default=None)
    today = _day(as_of) if as_of else date.today()
    if not end or (today - _day(end)).days > STALE_PERIOD_DAYS:
        return None
    debt, debt_end = _level(gaap, DEBT_WHOLE, as_of)
    long_part, long_end = _level(gaap, DEBT_LONG, as_of)
    if long_end and (debt_end is None or long_end > debt_end):
        soon, soon_end = _at(gaap, DEBT_SOON, as_of, long_end)
        debt, debt_end = long_part + (soon or 0), long_end
    if debt_end and (today - _day(debt_end)).days > STALE_PERIOD_DAYS:
        debt = None
    cash, _ = _level(gaap, CASH, as_of)
    out = {"period_end": end,
           "sales": sales,
           "sales_growth_pct": round((pair[0] / pair[1] - 1) * 100, 1) if pair and pair[1] and pair[1] > 0 else None,
           "margin_pct": round(profit / sales * 100, 1) if profit is not None and sales and sales > 0 else None,
           "profit": profit, "cash_in": cash_in, "debt": debt, "cash": cash}
    return out if sales is not None or profit is not None else None


# ---------------------------------------------------------------- the news filings

def filings(data, cik, today, days=KEEP_FILING_DAYS):
    """The company's recent 8-K filings that mean something: [{d, items, what, link, red}], newest first."""
    recent = ((data or {}).get("filings") or {}).get("recent") or {}
    since = (today - timedelta(days=days)).isoformat()
    out = []
    for form, day, items, number, doc in zip(*(recent.get(k) or [] for k in ("form", "filingDate", "items", "accessionNumber", "primaryDocument"))):
        if form != "8-K" or day < since or day > today.isoformat():
            continue
        codes = [c.strip() for c in str(items or "").split(",") if c.strip() in ITEMS]
        if not codes:
            continue
        codes.sort(key=lambda c: (c not in RED_ITEMS, c == "8.01", c))   # the one that matters most first
        out.append({"d": day, "items": codes, "what": ITEMS[codes[0]], "red": any(c in RED_ITEMS for c in codes),
                    "link": f"https://www.sec.gov/Archives/edgar/data/{cik}/{str(number).replace('-', '')}/{doc}"})
    out.sort(key=lambda f: f["d"], reverse=True)
    return out[:8]


# ---------------------------------------------------------------- the engine's step

def _due(tickers, seen, today, every):
    def stale(t):
        try:
            return (today - _day(seen[t])).days >= every
        except (KeyError, TypeError, ValueError):
            return True
    return [t for t in tickers if stale(t)]


def refresh(state, company, news, wanted, first, movers, today, work, log=print, getter=None, pause=0.12):
    """Bring some of `company` ({ticker: figures}) and `news` ({ticker: filings}) up to date, users' stocks first.
    `movers` (stocks that moved a lot today) get their filings checked today too. Both are returned; never raises."""
    fetch = getter or get_json
    try:
        saved = work.json("ciks.json", None)
        if not saved or (today - _day(saved.get("at") or "2000-01-01")).days >= 30:
            found = ciks(fetch(TICKERS_URL))
            if not found:
                raise SecError("the SEC's list of companies came back empty")
            saved = {"at": today.isoformat(), "by": found}
            work.put("ciks.json", saved)
        numbers = saved["by"]
        us = [t for t in dict.fromkeys(wanted) if US_TICKER.match(t) and t in numbers]
        order = sorted(us, key=lambda t: t not in set(first))
        seen = state.setdefault("sec", {"facts": {}, "filings": {}})
        done, failed = [0, 0], []

        def one(kind, t, url, keep):
            seen[kind][t] = today.isoformat()
            try:
                got = fetch(url.format(cik=numbers[t]))
                keep(got)
                done[kind == "filings"] += 1
            except SecError as err:
                failed.append(str(err))
                if len(failed) >= 3 and not any(done):
                    raise   # the SEC is not answering at all: stop asking this run
            if not getter:
                time.sleep(pause)

        for t in _due(order, seen["facts"], today, FACTS_DAYS)[:FACTS_PER_RUN]:
            def keep(got, t=t):
                figures = fundamentals(got, today.isoformat())
                if figures:
                    company[t] = figures
                else:
                    company.pop(t, None)
            one("facts", t, FACTS_URL, keep)
        watch = [t for t in order if t in set(first) or t in set(movers)]
        for t in _due(watch, seen["filings"], today, 1)[:FILINGS_PER_RUN]:
            def keep(got, t=t):
                news[t] = filings(got, numbers[t], today)
            one("filings", t, SUBMISSIONS_URL, keep)
        log(f"SEC: {done[0]} companies' figures and {done[1]} filing lists read" + (f"; {len(failed)} failed ({failed[0]})" if failed else ""))
    except Exception as err:
        log(f"SEC: not read ({type(err).__name__}: {str(err)[:200]})")
    return company, news
