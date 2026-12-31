"""What each named Wall Street analyst says about a stock (TipRanks), kept with its date.

TipRanks only gives an analyst's latest rating, so anything older has been written over by what they said next. A
simulation run on it would be using hindsight. So a rating counts only if it was made around or after the day we first
read that stock, and the record builds up from there: true, and slow at first. TEAM PREVIEW ONLY (the follow view)."""
from datetime import date, timedelta

from . import ROOT, street  # noqa: F401
import insights
import tipranks

TOOL = "get_recent_analyst_ratings"
FRESH_DAYS = 14         # a stock is not read again sooner than this
GRACE_DAYS = 7          # ratings this recent on the first reading still stand unchanged, near enough
KEEP_DAYS = 400
VIEWS = {"strong buy": insights.BULL, "buy": insights.BULL, "hold": "mixed", "sell": insights.BEAR, "strong sell": insights.BEAR}


def _day(text):
    """TipRanks writes 12/22/2026."""
    try:
        m, d, y = (int(x) for x in str(text).split("/"))
        return date(y, m, d).isoformat()
    except (ValueError, TypeError):
        return None


def rows(data):
    out = []
    for r in (data.get("ratings") or []) if isinstance(data, dict) else []:
        name, when = str(r.get("analystName") or "").strip(), _day(r.get("recommendationDate"))
        view = VIEWS.get(str(r.get("recommendation") or "").strip().lower())
        if name and when and view:
            out.append({"a": name, "f": str(r.get("firmName") or "").strip(), "v": view, "d": when})
    return out


def merge(doc, ticker, new, today):
    """The stock's document with the new reading added: nothing from before we started watching, nothing too old."""
    since = (doc or {}).get("since") or today.isoformat()
    floor = max((date.fromisoformat(since) - timedelta(days=GRACE_DAYS)).isoformat(), (today - timedelta(days=KEEP_DAYS)).isoformat())
    kept = {(r["a"], r["f"], r["d"]): r for r in [*((doc or {}).get("rows") or []), *new] if floor <= r["d"] <= today.isoformat()}
    return {"ticker": ticker, "since": since, "read": today.isoformat(), "rows": [kept[k] for k in sorted(kept, key=lambda k: (k[2], k[0]))]}


def refresh(key, state, docs, wanted, today, limits, log=print, client=None):
    """Read one stock (or what the day's allowance leaves) into `docs` ({ticker: document}). Returns the tickers read.
    `wanted` is in order of importance. Never raises."""
    if (not key and client is None) or not limits.get("tipranks_analyst_calls_per_day"):
        return []
    used = state.setdefault("ratings_used", {})   # the engine runs hourly: the limit is for the day, not the run
    if used.get("day") != today.isoformat():
        used.update(day=today.isoformat(), count=0)
    if used["count"] >= limits["tipranks_analyst_calls_per_day"]:
        return []
    done = []
    try:
        unknown = state.get("tipranks_unknown") or {}
        stale = (today - timedelta(days=FRESH_DAYS)).isoformat()
        queue = [t for t in dict.fromkeys(wanted) if street.askable(t) and t not in unknown and (docs.get(t) or {}).get("read", "") <= stale]
        queue.sort(key=lambda t: (docs.get(t) or {}).get("read", ""))   # never read first, in the order of importance
        if not queue:
            return []
        tr = client or tipranks.Client(key)
        tr.start()
        tools = tr.tools()
        if not any(t.get("name") == TOOL for t in tools):
            raise tipranks.TipRanksError(f"TipRanks has no {TOOL} tool on this key")
        calls = min(limits["tipranks_analyst_calls_per_day"] - used["count"], street.allowance(tipranks.usage_now(tr, tools), state, today, limits))
        for ticker in queue[:max(calls, 0)]:
            state["tipranks"]["today"] += 1
            used["count"] += 1
            data = tipranks.payload(tr.call(TOOL, {"ticker": ticker.replace("-", ".")}))
            docs[ticker] = merge(docs.get(ticker), ticker, rows(data), today)
            done.append(ticker)
            log(f"Analyst ratings: {ticker}, {len(docs[ticker]['rows'])} kept")
    except Exception as err:
        log(f"Analyst ratings: not read ({type(err).__name__}: {str(err)[:160]})")
    return done


def calls(docs):
    """The ratings as calls, in the shape insights.calls_in gives, for the follow view."""
    return [{"ticker": t, "analyst": f"{r['a']} ({r['f']})" if r["f"] else r["a"], "view": r["v"], "day": r["d"], "checked": True}
            for t, doc in docs.items() for r in doc.get("rows") or []]
