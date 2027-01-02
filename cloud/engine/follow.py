"""If someone had followed the experts: the raw material for "what $10,000 would have become". TEAM PREVIEW ONLY.

A what-if with pretend money, so two rules keep it honest:
- A call only counts from the first weekly check *after* the day it was published.
- The "top 10" for a period is picked from what was known when that period began, never from how they did during it.
  Picking today's best and showing their past would look wonderful and mean nothing.

The money itself is worked out in the browser (web/js/follow.js), so it can be done for any choice of experts."""
import json
from collections import defaultdict
from datetime import date

import insights
import prices
from . import record

STEP = 5                        # trading days between checks: about a week
PERIODS = (4, 13, 26, 52)       # weeks: 1, 3 and 6 months, a year
WINDOW = 30                     # days an opinion stays in force
HORIZON = 63                    # trading days before an opinion can be judged: about three months
MIN_JUDGED = 3                  # judged opinions before an expert can be ranked
TOP = 10
LIMIT = 900_000                 # characters: a database document holds about a million


def usable(calls):
    """Positive and negative opinions from a named person, one per person, stock and day, oldest first."""
    seen = {}
    for c in calls:
        if c.get("checked") and c.get("analyst") and c["view"] in (insights.BULL, insights.BEAR):
            seen[(c["day"], c["analyst"], c["ticker"])] = c
    return [seen[k] for k in sorted(seen)]


def best(calls, cache, cutoff):
    """The ten experts with the best record as it stood on `cutoff`: (names, or None with fewer than ten; how many
    had enough of a record to be ranked)."""
    sp = prices.series(prices.SP500, cache)
    days = [d for d, _ in sp]
    after = {}                  # call day -> the day three months of trading later
    scores = defaultdict(list)
    for c in calls:
        if c["day"] not in after:
            later = [d for d in days if d >= c["day"]]
            after[c["day"]] = later[HORIZON] if len(later) > HORIZON else None
        end = after[c["day"]]
        if not end or end > cutoff:
            continue
        got, market = record._move(prices.series(c["ticker"], cache), c["day"], end), record._move(sp, c["day"], end)
        if not got or not market:
            continue
        ahead = (got[0] - market[0]) * (1 if c["view"] == insights.BULL else -1)
        scores[c["analyst"]].append(ahead)
    ranked = sorted((name for name, xs in scores.items() if len(xs) >= MIN_JUDGED),
                    key=lambda n: (-sum(x > 0 for x in scores[n]) / len(scores[n]), -sum(scores[n]) / len(scores[n]), n))
    return (ranked[:TOP] if len(ranked) >= TOP else None), len(ranked)


def _on(rows, day):
    """The last close on or before a day; None before the first."""
    got = None
    for d, close in rows:
        if d > day:
            break
        got = close
    return got


def build(calls, cache, today, weeks=PERIODS[-1]):
    """The payload for the browser, or None without any price for the market."""
    sp = prices.series(prices.SP500, cache)
    if len(sp) <= STEP:
        return None
    days = [d for d, _ in sp][::-1][::STEP][:weeks + 1][::-1]      # counted back from the latest close
    good = usable(calls)
    first = date.fromisoformat(days[0]).toordinal() - WINDOW
    recent = [c for c in good if date.fromisoformat(c["day"]).toordinal() >= first]
    have = {t for t in {c["ticker"] for c in recent} if prices.series(t, cache)}
    analysts, tickers = sorted({c["analyst"] for c in recent}), sorted(have)
    a_at, t_at = {n: i for i, n in enumerate(analysts)}, {t: i for i, t in enumerate(tickers)}
    flat = []
    for c in recent:
        if c["ticker"] in t_at:
            flat += [(date.fromisoformat(c["day"]) - date(1970, 1, 1)).days, a_at[c["analyst"]], t_at[c["ticker"]],
                     1 if c["view"] == insights.BULL else -1]
    top = {}
    for w in PERIODS:
        if len(days) > w:
            names, ranked = best(good, cache, days[-1 - w])
            top[str(w)] = {"names": names, "ranked": ranked}
    return {"days": days, "sp": [_on(sp, d) for d in days], "since": good[0]["day"] if good else None,
            "analysts": analysts, "px": [[_on(prices.series(t, cache), d) for d in days] for t in tickers],
            "calls": flat, "top": top, "unpriced": len({c["ticker"] for c in recent} - have)}


def document(calls, cache, today):
    """What is stored (one text field, as the database has no lists of lists), made shorter if it would not fit."""
    for weeks in (52, 26, 13, 4):
        payload = build(calls, cache, today, weeks)
        text = json.dumps(payload, separators=(",", ":"))
        if len(text) <= LIMIT:
            break
    return {"json": text, "updated": today.isoformat()}
