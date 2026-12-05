"""Stock prices for your stocks and the stocks the analysts called, kept on this computer in prices.json.

Two sources, used together:
  - Google Finance, through your own "My portfolio" Google Sheet when Google is connected (google_link.py): today's
    price, change, 52-week range and P/E. Google does not let apps read its price history, so each day's price is
    recorded here, building a history of its own.
  - Yahoo Finance's public chart data (Stooq when Yahoo does not answer): a year of daily closes, no key needed.
    It fills in the history from before you installed, and everything when Google is not connected.
The dashboard and the digests read prices.json, so they never wait for the internet. Prices can be delayed and are for
information only.

    python prices.py NVDA AAPL      fetch these now and print the latest close
Standard library only.
"""
import bisect
import calendar
import csv
import io
import json
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = HERE / "prices.json"
SP500 = "^GSPC"
US10Y = "^TNX"
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"}
MAX_SYMBOLS = 80          # a day's refresh never asks for more than this many
SOURCE = "Google Finance (your portfolio sheet) and Yahoo Finance or Stooq daily closes. Prices can be delayed and are for information only, not for trading."
SYMBOL = re.compile(r"^\^?[A-Z0-9][A-Z0-9.\-]{0,14}$")
_lock = threading.Lock()


class PriceError(RuntimeError):
    pass


def clean(symbol):
    s = str(symbol or "").strip().upper().replace(" ", "")
    return s if SYMBOL.match(s) else ""


# ---------------------------------------------------------------- fetching

def get(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def from_yahoo(symbol, text=None):
    """{"name", "currency", "closes": [[YYYY-MM-DD, close], ...]} from Yahoo's chart data (a year of daily closes)."""
    if text is None:
        text = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}?range=1y&interval=1d")
    data = json.loads(text)
    chart = data.get("chart") or {}
    if chart.get("error") or not chart.get("result"):
        raise PriceError(f"Yahoo has no prices for {symbol}")
    res = chart["result"][0]
    meta = res.get("meta") or {}
    offset = int(meta.get("gmtoffset") or 0)
    closes = (res.get("indicators", {}).get("quote") or [{}])[0].get("close") or []
    rows = []
    for ts, c in zip(res.get("timestamp") or [], closes):
        if c is None:
            continue
        day = datetime.fromtimestamp(int(ts) + offset, timezone.utc).date().isoformat()
        if rows and rows[-1][0] == day:
            rows[-1][1] = round(float(c), 4)
        else:
            rows.append([day, round(float(c), 4)])
    if not rows:
        raise PriceError(f"Yahoo sent no closing prices for {symbol}")
    return {"name": meta.get("longName") or meta.get("shortName") or "", "currency": meta.get("currency") or "", "closes": rows}


def stooq_symbol(symbol):
    if symbol == SP500:
        return "^spx"
    if symbol.startswith("^"):
        return symbol.lower()
    return symbol.lower() + ("" if "." in symbol else ".us")


def from_stooq(symbol, text=None):
    if text is None:
        text = get(f"https://stooq.com/q/d/l/?s={urllib.parse.quote(stooq_symbol(symbol))}&i=d")
    rows = []
    for r in csv.DictReader(io.StringIO(text)):
        try:
            rows.append([r["Date"], round(float(r["Close"]), 4)])
        except (KeyError, TypeError, ValueError):
            continue
    if not rows:
        raise PriceError(f"Stooq has no prices for {symbol}")
    cutoff = (date.today() - timedelta(days=370)).isoformat()
    return {"name": "", "currency": "", "closes": [r for r in rows if r[0] >= cutoff]}


def fetch(symbol):
    errors = []
    for source in (from_yahoo, from_stooq):
        try:
            return source(symbol)
        except (urllib.error.URLError, TimeoutError, OSError, ValueError, PriceError) as err:
            errors.append(f"{source.__name__[5:]}: {err}")
    raise PriceError(f"no prices for {symbol} ({'; '.join(errors)})")


# ---------------------------------------------------------------- the cache

def load():
    try:
        return json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save(cache):
    tmp = CACHE.with_suffix(".tmp")
    tmp.write_text(json.dumps(cache, separators=(",", ":")), encoding="utf-8")
    tmp.replace(CACHE)


def last_session(now=None):
    """The latest US trading day whose close is in: today after 21:15 UTC (the close is 20:00 or 21:00 UTC with
    daylight saving), else the weekday before. Holidays are not known; on one, a stock is simply asked again later."""
    now = now or datetime.now(timezone.utc)
    d = now.date() if now.hour * 60 + now.minute >= 21 * 60 + 15 else now.date() - timedelta(days=1)
    while d.weekday() >= 5:
        d -= timedelta(days=1)
    return d.isoformat()


RETRY_HOURS = 2   # a stock still missing the latest close is asked again after this long, not on every run


def needs_fetch(entry, today, session, now):
    """Fetched today is not enough: the closes must reach the latest finished session. A fetch made before the data
    was out (Friday's close missing on Saturday morning) is tried again, at most every RETRY_HOURS."""
    if not entry or entry.get("day") != today:
        return True
    if ((entry.get("closes") or [[""]])[-1][0] or "") >= session:
        return False
    try:
        return (now - datetime.fromisoformat(entry["checked"])).total_seconds() >= RETRY_HOURS * 3600
    except (KeyError, TypeError, ValueError):
        return True


def refresh(symbols, log=print, fetcher=None, pause=0.3, now=None, limit=MAX_SYMBOLS):
    """Fetch what is not up to date: not fetched today, or still without the latest close. At most `limit` a run,
    in the order given. Returns (fetched, failed). Never raises: prices are extra."""
    fetcher = fetcher or fetch
    today = (now.date() if now else date.today()).isoformat()
    now = now or datetime.now(timezone.utc)
    session = last_session(now)
    wanted = list(dict.fromkeys(s for s in (clean(x) for x in [SP500, *symbols]) if s))
    with _lock:
        cache = load()
        todo = [s for s in wanted if needs_fetch(cache.get(s), today, session, now)][:limit]
        fetched, failed = [], []
        for s in todo:
            try:
                got = fetcher(s)
                old = cache.get(s) or {}
                theirs = {d: c for d, c in got["closes"]}
                mine = [[d, c] for d, c in old.get("closes") or [] if d not in theirs]   # days only recorded here (Google Finance)
                cache[s] = {**old, **got, "name": got.get("name") or old.get("name", ""), "currency": got.get("currency") or old.get("currency", ""),
                            "closes": sorted([[d, c] for d, c in theirs.items()] + mine), "day": today,
                            "checked": now.isoformat(timespec="seconds")}
                fetched.append(s)
            except Exception as err:
                failed.append(s)
                if s == SP500 or len(failed) <= 3:
                    log(f"Prices: {err}")
            if pause:
                time.sleep(pause)
        if fetched:
            save(cache)
    if todo:
        log(f"Prices: {len(fetched)} of {len(todo)} updated" + (f"; not found: {', '.join(failed[:8])}" if failed else ""))
    return fetched, failed


def record_google(quotes, day=None, log=print):
    """Keep today's Google Finance quotes ({ticker: {"price", "change_pct_day", ...}}) and add each price to the
    stock's own daily history (the latest price of the day wins)."""
    day = day or date.today().isoformat()
    with _lock:
        cache = load()
        n = 0
        for t, q in quotes.items():
            t = clean(t)
            if not t or q.get("price") is None:
                continue
            entry = cache.setdefault(t, {"name": "", "currency": "", "closes": []})
            entry["google"] = {**{k: v for k, v in q.items() if v not in (None, "")}, "as_of": day}
            entry["name"] = entry.get("name") or q.get("name") or ""
            entry["currency"] = entry.get("currency") or q.get("currency") or ""
            rows = entry.setdefault("closes", [])
            if q.get("close_prev") is not None and rows and rows[-1][0] < day and len(rows) >= 1:
                rows[-1][1] = round(float(q["close_prev"]), 4)   # the previous session's real close
            if rows and rows[-1][0] == day:
                rows[-1][1] = round(float(q["price"]), 4)
            elif not rows or rows[-1][0] < day:
                rows.append([day, round(float(q["price"]), 4)])
            n += 1
        save(cache)
    log(f"Prices: {n} from Google Finance recorded")
    return n


# ---------------------------------------------------------------- reading

def series(symbol, cache=None):
    return ((cache if cache is not None else load()).get(clean(symbol)) or {}).get("closes") or []


def close_on(rows, day):
    """The first close on or after a day (YYYY-MM-DD): the price right after something was said. None if none yet."""
    for d, c in rows:
        if d >= day:
            return d, c
    return None


def latest(rows):
    return rows[-1] if rows else None


def change(rows, sessions):
    """% change over the last N trading sessions, or None."""
    if len(rows) <= sessions:
        return None
    return round((rows[-1][1] / rows[-1 - sessions][1] - 1) * 100, 2)


def months_before(day, months):
    """The same day of the month that many months earlier; the month's last day when it is shorter."""
    y, m = divmod(day.year * 12 + day.month - 1 - months, 12)
    return date(y, m + 1, min(day.day, calendar.monthrange(y, m + 1)[1]))


MAX_GAP_DAYS = 7   # history that starts, or skips, further than this from the wanted day gives no figure


def performance(rows):
    """% change up to the latest close since an earlier close: {"wtd", "m1", "m3", "ytd", "m12"}, None where the history
    does not reach. wtd and ytd count from the last close of the week and the year before; m1, m3 and m12 from the last
    close on or before the same date that many months back."""
    out = dict.fromkeys(("wtd", "m1", "m3", "ytd", "m12"))
    if not rows:
        return out
    end = date.fromisoformat(rows[-1][0])
    since = {"wtd": end - timedelta(days=end.weekday() + 1), "m1": months_before(end, 1), "m3": months_before(end, 3),
             "ytd": date(end.year - 1, 12, 31), "m12": months_before(end, 12)}
    for key, day in since.items():
        i = bisect.bisect_right(rows, day.isoformat(), key=lambda r: r[0])
        base = rows[i - 1] if i else None
        # a year of history can begin a day or two after the date a year ago: its first close stands in
        if base is None and key == "m12" and (date.fromisoformat(rows[0][0]) - day).days <= MAX_GAP_DAYS:
            base = rows[0]
        if base and base[1] and (day - date.fromisoformat(base[0])).days <= MAX_GAP_DAYS:
            out[key] = round((rows[-1][1] / base[1] - 1) * 100, 2)
    return out


def rsi(rows, period=14):
    """Wilder's relative strength index of the daily closes, 0 to 100, or None with too little history."""
    steps = [b[1] - a[1] for a, b in zip(rows, rows[1:])]
    if len(steps) < period:
        return None
    gain = sum(max(x, 0) for x in steps[:period]) / period
    loss = sum(max(-x, 0) for x in steps[:period]) / period
    for x in steps[period:]:
        gain = (gain * (period - 1) + max(x, 0)) / period
        loss = (loss * (period - 1) + max(-x, 0)) / period
    return round(100 * gain / (gain + loss), 1) if gain + loss else 50.0


def quote(symbol, cache=None):
    """The latest price and its changes, or None when this symbol has no prices yet."""
    cache = cache if cache is not None else load()
    entry = cache.get(clean(symbol)) or {}
    rows = entry.get("closes") or []
    if not rows:
        return None
    year = [c for _, c in rows[-252:]]
    g = entry.get("google") or {}
    fresh = g if g.get("as_of") == rows[-1][0] else {}   # Google Finance's own figures, when they are today's
    price = fresh.get("price", rows[-1][1])
    high = fresh.get("high_52w") or max(year)
    return {"ticker": clean(symbol), "name": entry.get("name") or g.get("name") or "", "currency": entry.get("currency") or g.get("currency") or "",
            "price": price, "as_of": rows[-1][0], "source": "Google Finance" if fresh else "Yahoo Finance",
            "change_pct_day": fresh.get("change_pct_day", change(rows, 1)), "change_pct_week": change(rows, 5),
            "change_pct_month": change(rows, 21), "close_week_ago": rows[-6][1] if len(rows) > 5 else None,
            "high_52w": high, "low_52w": fresh.get("low_52w") or min(year), "pe": fresh.get("pe"),
            "from_high_pct": round((price / high - 1) * 100, 2) if high else None}


def as_watchlist(tickers, cache=None):
    """The same shape market_data.read_watchlist() returns from a sheet, so the digest's watchlist section works the
    same either way: {"watchlist": [rows], "benchmarks": {"sp500": ...}}."""
    cache = cache if cache is not None else load()
    rows = []
    for t in tickers:
        q = quote(t, cache)
        rows.append({"ticker": clean(t), "name": (q or {}).get("name", ""), "currency": (q or {}).get("currency", ""), "role": "watch",
                     **{k: (q or {}).get(k) for k in ("price", "change_pct_day", "close_week_ago", "change_pct_week", "high_52w", "low_52w")},
                     "pe": None, "market_cap": None})
    out = {"watchlist": rows, "benchmarks": {}}
    sp = quote(SP500, cache)
    if sp:
        out["benchmarks"]["sp500"] = {"value": sp["price"], "change_pct_day": sp["change_pct_day"], "change_pct_week": sp["change_pct_week"]}
    return out


def main():
    syms = [clean(s) for s in sys.argv[1:]] or ["NVDA"]
    refresh(syms, pause=0)
    for s in [SP500, *syms]:
        q = quote(s)
        print(f"{s}: " + (f"{q['price']} on {q['as_of']} ({q['change_pct_day']}% on the day)" if q else "no prices"))


if __name__ == "__main__":
    main()
