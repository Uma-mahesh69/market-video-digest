"""The long run: decades of month-end prices for a stock, and what they say.

Yahoo Finance's public chart data gives every month since a stock listed: the close (split-adjusted) and the
adjusted close (dividends reinvested too). Kept as {"m0": "YYYY-MM", "c": [...], "a": [...]} with one value a month
from m0, the last one being the latest price. The engine stores one such document a stock (cloud/engine/longrun.py);
the web app's time machine replays them, and the stock page shows the summary worked out here.

    python history.py NVDA      fetch and print the long-run summary
Standard library only.
"""
import json
import math
import sys
import urllib.parse
from datetime import datetime, timezone

import prices

BENCHMARK = "SPY"     # an S&P 500 index fund: with its dividends it is what "the market" really returned
FX_INR = "INR=X"      # rupees for one dollar, for investors buying US stocks from India


class HistoryError(RuntimeError):
    pass


def _sig(x):
    return float(f"{x:.6g}")


def month_of(day):
    return str(day)[:7]


def add_months(month, n):
    y, m = divmod(int(month[:4]) * 12 + int(month[5:7]) - 1 + n, 12)
    return f"{y:04d}-{m + 1:02d}"


def months_between(a, b):
    return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])


def from_yahoo(text):
    """{"m0", "c", "a", "name", "currency"} from Yahoo's monthly chart data. A month with no price repeats the one
    before; a month listed twice (the running month often is) keeps the later price."""
    res = (json.loads(text).get("chart") or {}).get("result")
    if not res:
        raise HistoryError("no data")
    res = res[0]
    meta = res.get("meta") or {}
    quote = (res.get("indicators", {}).get("quote") or [{}])[0].get("close") or []
    adj = ((res.get("indicators", {}).get("adjclose") or [{}])[0].get("adjclose")) or quote
    by = {}
    # A month's bar is stamped at local midnight on the 1st in that month's own time (summer or winter), while the
    # offset Yahoo gives is today's: up to an hour off, which would push a summer month into the month before. Two
    # hours more lands every bar safely on its 1st, and still puts the running price (stamped with the time of the
    # last trade, usually the last row) on its own day.
    shift = int(meta.get("gmtoffset") or 0) + 2 * 3600
    for ts, c, a in zip(res.get("timestamp") or [], quote, adj):
        if c is None:
            continue
        m = datetime.fromtimestamp(int(ts) + shift, timezone.utc).strftime("%Y-%m")
        by[m] = (float(c), float(a if a is not None else c))
    if not by:
        raise HistoryError("no prices")
    months = sorted(by)
    c, a, last = [], [], None
    for i in range(months_between(months[0], months[-1]) + 1):
        last = by.get(add_months(months[0], i), last)
        c.append(_sig(last[0]))
        a.append(_sig(last[1]))
    return {"m0": months[0], "c": c, "a": a, "name": meta.get("longName") or meta.get("shortName") or "", "currency": meta.get("currency") or ""}


def fetch(symbol):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}?range=max&interval=1mo&events=div,split"
    return from_yahoo(prices.get(url, timeout=30))


# ---------------------------------------------------------------- what the history says

def _at(h, month):
    """Index of a month in a history, or None outside it."""
    i = months_between(h["m0"], month)
    return i if 0 <= i < len(h["a"]) else None


def growth(h, months, key="a"):
    """Return per year over the last `months` months (plain return under a year), or None without that much history."""
    v = h[key]
    # a zero or negative price (Yahoo's dividend-adjusted closes can go below zero after very large payouts) has no
    # meaningful return, and a negative ratio to a fractional power is a complex number: no figure then
    if len(v) <= months or not (v[-1 - months] > 0 and v[-1] > 0):
        return None
    total = v[-1] / v[-1 - months]
    return round((total ** (12 / months) - 1) * 100 if months >= 12 else (total - 1) * 100, 1)


def worst_fall(values, months0):
    """The deepest fall from a high to a later low: {"pct", "peak", "low", "back"} with months as YYYY-MM; back is
    when it was above the old high again (None if not yet). None when it never fell."""
    best = (0, None, None)
    peak_i = 0
    for i, v in enumerate(values):
        if v > values[peak_i]:
            peak_i = i
        fall = v / values[peak_i] - 1 if values[peak_i] else 0
        if fall < best[0]:
            best = (fall, peak_i, i)
    if best[1] is None:
        return None
    _, p, lo = best
    back = next((j for j in range(lo + 1, len(values)) if values[j] >= values[p]), None)
    return {"pct": round(best[0] * 100, 1), "peak": add_months(months0, p), "low": add_months(months0, lo),
            "back": add_months(months0, back) if back is not None else None}


def years(h, bench=None, n=10):
    """Calendar-year returns with dividends, newest first, this year so far first: [{"y", "s": stock %, "m": S&P 500 %}]
    (records, not pairs: Firestore cannot store a list inside a list)."""
    last = add_months(h["m0"], len(h["a"]) - 1)
    out = []
    for y in range(int(last[:4]), int(last[:4]) - n, -1):
        end = last if y == int(last[:4]) else f"{y}-12"
        row = [y]
        for s in (h, bench):
            i, j = (_at(s, f"{y - 1}-12"), _at(s, end)) if s else (None, None)
            row.append(round((s["a"][j] / s["a"][i] - 1) * 100, 1) if i is not None and j is not None and s["a"][i] else None)
        if row[1] is None:
            break
        out.append({"y": row[0], "s": row[1], "m": row[2]})
    return out


def long_run(h, bench=None):
    """The stock page's "long run" card: returns per year with dividends over 1, 3, 5 and 10 years and since it
    listed, next to the S&P 500's; the worst fall of the last 5 years; calendar years. None without a year of history."""
    if not h or len(h.get("a") or []) < 13:
        return None
    spans = {"1y": 12, "3y": 36, "5y": 60, "10y": 120}
    since = len(h["a"]) - 1
    out = {"since": h["m0"], "r": {k: growth(h, n) for k, n in spans.items()}, "r_max": growth(h, since)}
    if bench and bench.get("a"):
        out["sp"] = {k: growth(bench, n) for k, n in spans.items()}
        # the market over the same span as "since it listed", where the benchmark reaches that far back
        i = _at(bench, h["m0"])
        out["sp_max"] = growth(bench, len(bench["a"]) - 1 - i) if i is not None and i < len(bench["a"]) - 1 else None
    recent = h["a"][-61:]
    out["fall5"] = worst_fall(recent, add_months(h["m0"], len(h["a"]) - len(recent)))
    out["years"] = years(h, bench)
    return out


def _steps(closes):
    return {d: math.log(b / a) for (_, a), (d, b) in zip(closes, closes[1:]) if a and b and a > 0 and b > 0}


def risk(closes, market):
    """How bumpy the past year was, from daily closes ([[day, close], ...]) and the S&P 500's: yearly volatility of
    both, and beta (how much it has tended to move when the market moves 1%). None with under ~6 months of closes."""
    mine, mkt = _steps(closes[-253:]), _steps(market[-253:])
    days = sorted(set(mine) & set(mkt))
    if len(days) < 120:
        return None
    x, y = [mkt[d] for d in days], [mine[d] for d in days]
    mx, my = sum(x) / len(x), sum(y) / len(y)   # plain floats: the statistics module's exact fractions are slow
    vx, vy = sum((a - mx) ** 2 for a in x) / len(x), sum((b - my) ** 2 for b in y) / len(y)
    cov = sum((a - mx) * (b - my) for a, b in zip(x, y)) / len(x)
    return {"vol": round(math.sqrt(vy * 252) * 100, 1), "vol_sp": round(math.sqrt(vx * 252) * 100, 1),
            "beta": round(cov / vx, 2) if vx else None}


def main():
    sym = (sys.argv[1:] or ["NVDA"])[0].upper()
    h, b = fetch(sym), fetch(BENCHMARK)
    print(f"{sym}: {len(h['a'])} months from {h['m0']}")
    print(json.dumps(long_run(h, b), indent=1))


if __name__ == "__main__":
    main()
