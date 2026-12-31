"""Wall Street's view (TipRanks), inside the key's monthly allowance.

A free TipRanks key gives 50 calls a month, and one call can ask about many stocks. So the engine makes a few calls a
weekday, each for a batch of stocks: the ones users hold first, then whichever was looked up longest ago. Ratings move
slowly, so a stock refreshed every few days is current enough; every card says when its rating was read."""
import re
from datetime import date, timedelta

from . import ROOT  # noqa: F401
import tipranks


# Rows read since the dividend fix carry units=2: dividend_yield_pct is the percent TipRanks gives. Rows kept from
# before were multiplied by 100 once too often (NVDA 34.5%); `upgrade` puts each of those right, once.
UNITS = 2


def upgrade(row):
    if row.get("units") == UNITS:
        return row
    row = dict(row)
    if isinstance(row.get("dividend_yield_pct"), (int, float)):
        row["dividend_yield_pct"] = round(row["dividend_yield_pct"] / 100, 4)
    row["units"] = UNITS
    return row


def weekdays_left(day):
    """Weekdays from this day to the end of its month, this day included."""
    n, d = 0, day
    while d.month == day.month:
        n += d.weekday() < 5
        d += timedelta(days=1)
    return max(n, 1)


def allowance(usage, state, today, limits):
    """How many calls may still be made today."""
    use = state.setdefault("tipranks", {})
    if use.get("day") != today.isoformat():
        use.update(day=today.isoformat(), today=0)
    if today.weekday() >= 5:
        return 0
    left = (usage or {}).get("remaining")
    if left is None:
        return 0   # TipRanks did not say what is left: do not guess with someone's monthly allowance
    per_day = max(1, (left - limits["tipranks_reserve"]) // weekdays_left(today)) if left > limits["tipranks_reserve"] else 0
    return max(0, min(limits["tipranks_calls_per_day"], per_day) - use["today"])


UNKNOWN_DAYS = 30       # a name TipRanks does not know is asked about again after this long
HELD_DAYS = 3           # users' own stocks jump the queue again once their rating is this old


def askable(ticker):
    """US listings only: not indexes, not other countries' exchanges."""
    return bool(re.fullmatch(r"[A-Z]{1,5}(-[A-Z])?", ticker) and not tipranks.NON_US.search(ticker))


def order(wanted, first, street, today=None, unknown=None):
    """Every stock worth asking about now: users' stocks that are due first, then whichever has waited longest.
    Names TipRanks did not know are left alone for a while, or they would fill every batch for ever."""
    first, unknown = set(first), unknown or {}
    recent = (today - timedelta(days=UNKNOWN_DAYS)).isoformat() if today else ""
    due = (today - timedelta(days=HELD_DAYS)).isoformat() if today else "9999"
    known = [t for t in dict.fromkeys(str(t).upper() for t in wanted if t) if askable(t) and not (today and unknown.get(t, "") > recent)]
    at = lambda t: (street.get(t) or {}).get("at") or ""
    return sorted(known, key=lambda t: (not (t in first and at(t) <= due), at(t), t))


def refresh(key, state, street, wanted, first, today, limits, log=print, client=None, keep=0):
    """Bring some of `street` ({ticker: row}) up to date. Never raises: Wall Street's view is extra. `keep` calls of
    the day's allowance are left for the analysts' own ratings (ratings.py)."""
    if not key and client is None:
        return street
    try:
        tr = client or tipranks.Client(key)
        tr.start()
        tools = tr.tools()
        tool = next((t for t in tools if t.get("name") == tipranks.TOOL), None)
        if tool is None:
            raise tipranks.TipRanksError(f"TipRanks has no {tipranks.TOOL} tool any more")
        usage = tipranks.usage_now(tr, tools)
        calls = allowance(usage, state, today, limits)
        calls = calls - keep if calls > keep else calls
        unknown = state.setdefault("tipranks_unknown", {})
        queue = [t for t in order(wanted, first, street, today, unknown) if (street.get(t) or {}).get("at") != today.isoformat()]
        arg, is_list = tipranks.ticker_argument(tool)
        state["tipranks"].update(limit=(usage or {}).get("limit"), remaining=(usage or {}).get("remaining"))
        done = 0
        while calls > 0 and queue:
            batch, queue = queue[:limits["tipranks_batch"]], queue[limits["tipranks_batch"]:]
            state["tipranks"]["today"] += 1   # counted before the call: a call that fails is still charged
            calls -= 1
            asked = [t.replace("-", ".") for t in batch]   # TipRanks writes share classes BRK.B
            data = tipranks.payload(tr.call(tipranks.TOOL, {arg: asked if is_list else ",".join(asked)}))
            got = set()
            for r in tipranks.rows(data):
                ticker = r["ticker"].replace(".", "-")
                street[ticker] = {**r, "ticker": ticker, "at": today.isoformat(), "units": UNITS}
                unknown.pop(ticker, None)
                got.add(ticker)
                done += 1
            if got or (isinstance(data, dict) and data.get("notFound")):   # an answer we understand: the rest are unknown
                unknown.update({t: today.isoformat() for t in batch if t not in got})
            else:
                log(f"TipRanks: nothing could be read from the answer for {len(batch)} stocks: {str(data)[:120]}")
        log(f"TipRanks: {done} stocks refreshed in {state['tipranks']['today']} call(s) today; {len(queue)} waiting their turn")
    except Exception as err:
        log(f"TipRanks: not refreshed ({type(err).__name__}: {str(err)[:160]})")
    return street
