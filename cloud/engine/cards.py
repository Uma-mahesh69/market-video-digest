"""From the notes, prices and Wall Street's ratings to what the web app shows: one card a stock, and the market pages.

Nothing here depends on a user. A user's own numbers (shares, value, weight, gain) are worked out in their browser from
the card and what they typed, so their holdings are never needed here."""
import hashlib
import json
from collections import Counter, defaultdict
from datetime import timedelta

from . import ROOT  # noqa: F401
from . import brain
from . import record as record_mod
import digest as dg
import history as longhist   # the module; `history` below is a stock's signal history
import insights
import patterns
import prices

# Raise when the way the signal is worked out changes: the first run after starts each stock's history afresh, so a
# signal that moved only because the rules did is not reported (or emailed) as "turned WAIT (was YES)".
METHOD = 4
RECORD_DAYS = 365   # the calls behind an expert's record, and behind "who has been right about it"
USER_FIELDS = ("owned", "shares", "cost", "value", "weight_pct", "gain_pct", "for", "against", "worth_knowing", "watch", "latest")
ROW_FIELDS = ("ticker", "name", "price", "currency", "change_pct_day", "signal", "confidence_pct", "calls", "spark", "low_52w", "high_52w",
              "verdict_text", "basis", "sector", "perf", "rsi", "pe", "market_cap")


def local_day(v):
    return v["when"].astimezone().date()


def stars(record):
    """0.5 to 5 from how often an analyst's calls were right and by how much they beat the S&P 500; None before 3 scored calls."""
    if not record or record.get("scored", 0) < 3 or record.get("hit_pct") is None or record.get("edge") is None:
        return None
    worth = 0.6 * record["hit_pct"] / 100 + 0.4 * max(0.0, min(1.0, (record["edge"] + 10) / 20))
    return max(0.5, round(worth * 10) / 2)


def call_row(c, cache, records):
    s = insights.score(c, cache)
    r = records.get(c["analyst"]) or {}
    return {**{k: c[k] for k in ("day", "view", "analyst", "channel", "reason", "link", "ticker")},
            "outcome": {k: s[k] for k in ("stock_pct", "sp500_pct", "edge", "right")} if s else None,
            "analyst_stars": stars(r), "analyst_hit_pct": r.get("hit_pct") if r.get("scored", 0) >= 3 else None,
            "action": c.get("action"), "checked": c.get("checked", True)}


LEAN = {insights.BULL: 1, insights.BEAR: -1}
_key = lambda c: (c.get("video_id"), c.get("analyst"), c.get("ticker"), c.get("day"))


def actions(calls):
    """What each call did to the same analyst's view of the same stock, from their call before it: "new" (no earlier
    call we know of), "upgraded" (more bullish), "downgraded" (more bearish) or "reiterated". {call key: action}."""
    out, last = {}, {}
    for c in sorted(calls, key=lambda c: c["day"]):
        if not c.get("analyst"):
            continue
        k, now = (c["analyst"], c["ticker"]), LEAN.get(c["view"], 0)
        before = last.get(k)
        out[_key(c)] = "new" if before is None else "upgraded" if now > before else "downgraded" if now < before else "reiterated"
        last[k] = now
    return out


def experts_on(t, calls, cache, records, n=8):
    """Who has been right about this stock: each analyst's calls on it and how they turned out, best record first.
    The overall stars come along, so a lucky streak on one stock is seen next to the whole record."""
    by = defaultdict(list)
    for c in calls:
        if c["ticker"] == t and c["analyst"]:
            by[c["analyst"]].append(c)
    rows = []
    for name, cs in by.items():
        scored = [x for x in (insights.score(c, cache) for c in cs) if x]
        latest = max(cs, key=lambda c: c["day"])
        rows.append({"analyst": name, "calls": len(cs), "scored": len(scored), "right": sum(x["right"] for x in scored),
                     "hit_pct": round(100 * sum(x["right"] for x in scored) / len(scored)) if scored else None,
                     "edge": round(sum(x["edge"] for x in scored) / len(scored), 1) if scored else None,
                     "latest": {"day": latest["day"], "view": latest["view"], "link": latest["link"]}, "stars": stars(records.get(name))})
    rows.sort(key=lambda r: (r["scored"] == 0, -(r["hit_pct"] or 0), -(r["edge"] or -99), -r["calls"], r["analyst"]))
    return rows[:n]


def top_view(t, calls, records, today, days=90, at_least=3.5):
    """Where the best-rated analysts stand on this stock: their latest bullish or bearish calls in the last 90 days."""
    since = (today - timedelta(days=days)).isoformat()
    latest = {}
    for c in sorted((c for c in calls if c["ticker"] == t and c["analyst"] and c["day"] >= since), key=lambda c: c["day"]):
        latest[c["analyst"]] = c
    top = [c for a, c in latest.items() if (stars(records.get(a)) or 0) >= at_least and c["view"] in LEAN]
    if not top:
        return None
    return {"bullish": sum(c["view"] == insights.BULL for c in top), "bearish": sum(c["view"] == insights.BEAR for c in top),
            "analysts": [c["analyst"] for c in sorted(top, key=lambda c: c["day"], reverse=True)][:4], "stars": at_least}


def trend(t, calls, today, months=4):
    """The analysts' calls on this stock month by month: is the mood turning?"""
    keys, d = [], today.replace(day=1)
    for _ in range(months):
        keys.append(d.strftime("%Y-%m"))
        d = (d - timedelta(days=1)).replace(day=1)
    out = {k: {"m": k, "bullish": 0, "bearish": 0, "other": 0} for k in keys}
    for c in calls:
        if c["ticker"] == t and c["day"][:7] in out:
            out[c["day"][:7]][c["view"] if c["view"] in LEAN else "other"] += 1
    rows = [out[k] for k in reversed(keys)]
    return rows if any(r["bullish"] + r["bearish"] + r["other"] for r in rows) else None


def coverage(name, calls, cache, n=12):
    """An analyst's stocks: their latest call on each, and how their calls on it turned out."""
    by = defaultdict(list)
    for c in calls:
        if c["analyst"] == name:
            by[c["ticker"]].append(c)
    rows = []
    for t, cs in by.items():
        scored = [x for x in (insights.score(c, cache) for c in cs) if x]
        latest = max(cs, key=lambda c: c["day"])
        rows.append({"ticker": t, "calls": len(cs), "day": latest["day"], "view": latest["view"], "action": latest.get("action"),
                     "scored": len(scored), "right": sum(x["right"] for x in scored),
                     "hit_pct": round(100 * sum(x["right"] for x in scored) / len(scored)) if scored else None,
                     "edge": round(sum(x["edge"] for x in scored) / len(scored), 1) if scored else None})
    rows.sort(key=lambda r: r["day"], reverse=True)
    return rows[:n]


def case(calls, view, n=3):
    """The reasons given on one side, newest first, one an analyst: 'Bulls say' / 'Bears say'."""
    out, seen = [], set()
    for c in sorted(calls, key=lambda c: c["day"], reverse=True):
        who = c["analyst"] or c["channel"]
        if c["view"] != view or not c["reason"] or who in seen:
            continue
        seen.add(who)
        out.append({"text": c["reason"][:220], "analyst": c["analyst"], "channel": c["channel"], "link": c["link"], "day": c["day"]})
        if len(out) == n:
            break
    return out


def _quote(text, n=150):
    text = " ".join(str(text or "").split()).rstrip(".")
    return text if len(text) <= n else text[:n].rsplit(" ", 1)[0] + "…"


def story(c):
    """A short paragraph in plain words, first thing on the stock page: where the analysts stand and why, how the
    price moved, and what is coming. Made from the card alone (no model is asked), so it is always in step with it."""
    name, n = c.get("name") or c["ticker"], c["calls"][insights.BULL] + c["calls"][insights.BEAR]
    bull, conf, st = c["calls"][insights.BULL], c.get("confidence_pct") or 0, c.get("street") or {}
    lead = {"yes": f"Analysts {'clearly favour' if conf >= 70 else 'lean towards'} {name}",
            "no": f"Analysts are {'clearly against' if conf >= 70 else 'leaning against'} {name}",
            "wait": f"Analysts are split on {name}", "none": f"No analyst has given a view on {name} lately"}[c["signal"]]
    facts = []   # (words, which way they point: 1 for, -1 against, 0 neither)
    if n:
        bear = n - bull
        words = (f"the one call in the videos this month was {'bullish' if bull else 'bearish'}" if n == 1
                 else f"{bull} of {n} calls in the videos this month were bullish")
        facts.append((words, 1 if bull > bear else -1 if bear > bull else 0))
    if st.get("consensus"):
        up = st.get("upside_pct")
        target = f", with a 12-month target {abs(up):.0f}% {'above' if up >= 0 else 'below'} today's price" if up is not None else ""
        s = insights.street_score(st["consensus"]) or 0
        facts.append((f"Wall Street rates it {st['consensus']}{target}", 1 if s > 0 else -1 if s < 0 else 0))
    way = {"yes": 1, "no": -1}.get(c["signal"], 0)
    if not facts:
        body = ""
    elif not way:   # split: the two sides, side by side
        body = ": " + ", while ".join(w for w, _ in facts)
    else:           # what supports the signal first, what goes against it after
        pro = [w for w, d in facts if d == way]
        con = [("only " + w if way > 0 and w[0].isdigit() else w) for w, d in facts if d != way]
        body = ": " + (" and ".join(pro) + (", though " + " and ".join(con) if con else "") if pro else "; ".join(con))
    out = [lead + body + "."]
    day, month = c.get("change_pct_day"), c.get("change_pct_month")
    when = ""
    if c.get("as_of"):
        try:
            when = " on " + _date(c["as_of"]).strftime("%A")
        except ValueError:
            pass
    if day is not None and abs(day) >= 3:
        out.append(f"The price {'rose' if day > 0 else 'fell'} {abs(day):.1f}%{when}"
                   + (f", and is {'up' if month > 0 else 'down'} {abs(month):.0f}% over the month." if month is not None and abs(month) >= 10 and (month > 0) == (day > 0) else "."))
    elif month is not None and abs(month) >= 10:
        out.append(f"The price is {'up' if month > 0 else 'down'} {abs(month):.0f}% over the past month.")
    bulls, bears = c.get("bulls") or [], c.get("bears") or []
    who = lambda b: b.get("analyst") or b.get("channel") or "an analyst"
    if bulls and bears:
        out.append(f"The bull case, from {who(bulls[0])}: “{_quote(bulls[0]['text'])}.” The bear case, from {who(bears[0])}: “{_quote(bears[0]['text'])}.”")
    elif bulls or bears:
        b = (bulls or bears)[0]
        out.append(f"The latest {'bullish' if bulls else 'bearish'} case, from {who(b)}: “{_quote(b['text'])}.”")
    days = c.get("days_to_earnings")
    if days is not None and days <= 14:
        d = int(days)
        out.append(f"It reports earnings {'today' if d == 0 else 'tomorrow' if d == 1 else f'in {d} days'}; the price often moves a lot that day.")
    track = c.get("track")
    if track and track.get("scored", 0) >= 3:
        out.append(f"Earlier calls on it were right {track['right']} of {track['scored']} times, against the S&P 500.")
    return " ".join(out)


def fingerprint(doc):
    """The same for the same content, whatever the time: a card that did not change is not written again."""
    body = {k: v for k, v in doc.items() if k not in ("updated", "h")}
    return hashlib.sha1(json.dumps(body, sort_keys=True, default=str).encode()).hexdigest()[:16]


def stock_card(t, calls30, calls90, cache, records, street, events, today, prev, calls120=None, hist=None, year=None):
    c = insights.check_stock(t, calls30, cache, records, street, {}, {}, events, today)
    for k in USER_FIELDS:
        c.pop(k, None)
    st = street.get(t) or {}
    mine90 = [x for x in calls90 if x["ticker"] == t]
    c["name"] = c["name"] or st.get("name") or ""
    c["street"] = {k: v for k, v in st.items() if k not in ("ticker", "name", "price", "days_to_earnings", "raw") and v is not None} or None
    c["sector"] = st.get("sector")
    c["pe"] = c.get("pe") if c.get("pe") is not None else st.get("pe")
    c["market_cap"] = st.get("market_cap")
    closes = prices.series(t, cache)
    c["perf"], c["rsi"] = prices.performance(closes), prices.rsi(closes)
    # the long run (month-end prices since it listed) and how bumpy the past year was, next to the S&P 500
    c["risk"] = longhist.risk(closes, prices.series(prices.SP500, cache))
    # what the price itself says (a separate lens, not part of the signal), against the S&P 500 fund
    c["patterns"] = patterns.analyse(closes, prices.series("SPY", cache) or prices.series(prices.SP500, cache))
    c["long"] = longhist.long_run((hist or {}).get(t), (hist or {}).get(longhist.BENCHMARK))
    c["calls_list"] = [call_row(x, cache, records) for x in sorted(mine90, key=lambda x: x["day"], reverse=True)[:30]]
    c["bulls"], c["bears"] = case(mine90, insights.BULL), case(mine90, insights.BEAR)
    longer = calls120 if calls120 is not None else calls90
    c["experts"] = experts_on(t, year if year is not None else longer, cache, records)
    c["top_view"] = top_view(t, longer, records, today)
    c["trend"] = trend(t, longer, today)
    c["mentions"] = c["calls"][insights.BULL] + c["calls"][insights.BEAR]
    c["unknown"] = c["price"] is None and not mine90 and not st
    c["story"] = None if c["unknown"] else story(c)
    # the signal over time: a new line only when it changes
    same_rules = (prev or {}).get("method") == METHOD
    history = list((prev or {}).get("history") or []) if same_rules else []
    c["method"] = METHOD
    if not history or history[-1]["s"] != c["signal"]:
        history.append({"d": today.isoformat(), "s": c["signal"], "c": c["confidence_pct"]})
    c["history"] = history[-20:]
    before = history[-2] if len(history) > 1 else None
    recent = before and (today - _date(history[-1]["d"])).days <= 7
    c["changed"] = {"from": before["s"], "to": history[-1]["s"], "on": history[-1]["d"]} if recent and before["s"] != "none" else None
    c["h"] = fingerprint(c)
    c["updated"] = today.isoformat()
    return c


def _date(text):
    from datetime import date
    return date.fromisoformat(text)


def chart(t, cache):
    rows = prices.series(t, cache)[-260:]
    return {"d": [d for d, _ in rows], "c": [c for _, c in rows]} if rows else None


def row(card):
    out = {k: card.get(k) for k in ROW_FIELDS}
    out["street"] = {k: (card.get("street") or {}).get(k) for k in ("consensus", "upside_pct", "smart_score")} if card.get("street") else None
    return out


def analysts_doc(calls, cache, followed, pairs, today):
    table = insights.analysts_table(calls, cache, followed)
    roles = Counter()
    for _, notes in pairs:
        for s in dg.note_speakers(notes):
            if s.get("role"):
                roles[(s["name"], s["role"])] += 1
    role_of = {}
    for (name, role), _ in roles.most_common():
        role_of.setdefault(name, role)
    by = {}
    for c in sorted(calls, key=lambda c: c["day"], reverse=True):
        if c["analyst"]:
            by.setdefault(c["analyst"], []).append(c)
    records = {a["analyst"]: a for a in table}
    rows = []
    for a in table[:60]:
        rows.append({**a, "role": role_of.get(a["analyst"], ""), "stars": stars(a),
                     "recent": [call_row(c, cache, records) for c in by.get(a["analyst"], [])[:10]],
                     "coverage": coverage(a["analyst"], calls, cache)})
    rows.sort(key=lambda a: (a["stars"] is None, -(a["stars"] or 0), -(a["edge"] or -99), -a["calls"]))
    rated = [a for a in rows if a["stars"] is not None]
    for i, a in enumerate(rated):
        a["rank"], a["of"] = i + 1, len(rated)   # "#3 of 42 rated analysts"
    return {"rows": rows, "updated": today.isoformat()}


def market_docs(cards, pairs, calls30, cache, sources, today, themes=None):
    """The pages that are the same for everyone: overview and ideas, analysts, calendar, videos, meta."""
    start = today - timedelta(days=30)
    videos30 = [(v, n) for v, n in pairs if local_day(v) >= start]
    views = Counter(c["view"] for c in calls30)
    covered = [c for c in cards.values() if c["signal"] != "none" and c["price"] is not None]
    by_conf = lambda c: (-(c["confidence_pct"] or 0), -c["mentions"], c["ticker"])
    lists = {
        # two video calls, or Wall Street's rating alone when no video has covered it (the first days, the quieter stocks)
        "yes": [c["ticker"] for c in sorted((c for c in covered if c["signal"] == "yes" and (c["mentions"] >= 2 or (not c["mentions"] and c.get("street")))
                                             and (c["confidence_pct"] or 0) >= 50), key=by_conf)[:15]],
        "no": [c["ticker"] for c in sorted((c for c in covered if c["signal"] == "no" and (c["confidence_pct"] or 0) >= 50), key=by_conf)[:15]],
        "discussed": [c["ticker"] for c in sorted(covered, key=lambda c: (-c["mentions"], c["ticker"]))[:15]],
        "split": [c["ticker"] for c in sorted((c for c in covered if c["signal"] == "wait" and c["mentions"] >= 3), key=lambda c: (-c["mentions"], c["ticker"]))[:15]],
        "changed": [c["ticker"] for c in sorted((c for c in covered if c.get("changed")), key=lambda c: c["changed"]["on"], reverse=True)[:15]],
    }
    listed = {t for ts in lists.values() for t in ts}
    sp = prices.quote(prices.SP500, cache)
    sp_rows = prices.series(prices.SP500, cache)[-66:]
    overview = {
        "date": today.isoformat(), "videos": len(videos30), "calls": len(calls30), "channels": len({v.get("channel") for v, _ in videos30}),
        "mood_pct": round(100 * views[insights.BULL] / (views[insights.BULL] + views[insights.BEAR])) if views[insights.BULL] + views[insights.BEAR] else None,
        "views": {v: views.get(v, 0) for v in insights.VIEWS}, "scorecard": insights.scorecard(calls30, cache),
        "mood_by_day": insights.mood_by_day(calls30, today - timedelta(days=29), today + timedelta(days=1)),
        "sp500": {"price": sp["price"], "change_pct_day": sp["change_pct_day"], "change_pct_month": sp["change_pct_month"],
                  "spark": [c for _, c in sp_rows]} if sp else None,
        "themes": themes or [], "extremes": insights.best_and_worst(calls30, cache, n=4),
        "lists": lists, "rows": {t: row(cards[t]) for t in sorted(listed)},
        "counts": {s: sum(c["signal"] == s for c in covered) for s in ("yes", "wait", "no")},
    }
    earnings = sorted(({"ticker": c["ticker"], "name": c["name"], "date": (c.get("street") or {}).get("next_earnings"), "days": c["days_to_earnings"],
                        "signal": c["signal"]} for c in cards.values() if c.get("days_to_earnings") is not None and c["days_to_earnings"] <= 45),
                      key=lambda e: (e["days"], e["ticker"]))
    calendar = {"earnings": earnings[:200], "events": insights.upcoming(videos30, today), "updated": today.isoformat()}
    table = insights.load_tickers()
    vids = []
    for v, n in pairs[:40]:
        stocks, seen = [], set()
        for s in n.get("stocks") or []:
            said, name = str(s.get("ticker") or "").strip(), str(s.get("name") or "").strip()
            t = prices.clean(insights.resolve_ticker(name or said, said, table) or (said or name).upper())
            if t and t not in seen:
                seen.add(t)
                stocks.append({"ticker": t, "view": s.get("view") if s.get("view") in insights.VIEWS else "mixed"})
        vids.append({"id": v["id"], "title": v.get("title"), "channel": v.get("channel"), "day": local_day(v).isoformat(), "link": v["url"],
                     "summary": (n.get("summary") or "")[:400], "speakers": insights.speakers(n)[:4], "stocks": stocks[:8]})
    meta = {"packs": sources.get("packs") or [], "channels": [c["name"] for c in sources["channels"]], "analysts": sources["analysts"],
            "updated": today.isoformat()}
    return {"overview": overview, "calendar": calendar, "videos": {"rows": vids, "updated": today.isoformat()}, "meta": meta}


def _day_moves(rows):
    """{day: % change from the close before}."""
    return {d: (c / before - 1) * 100 for (_, before), (d, c) in zip(rows, rows[1:]) if before}


def build(pairs, cache, street, prev, universe, today, sources, themes=None, hist=None, company=None, news=None):
    """Everything to write: ({ticker: card}, {ticker: chart}, {name: market doc})."""
    since = lambda days: [(v, n) for v, n in pairs if local_day(v) >= today - timedelta(days=days)]
    calls30, calls90, calls120 = insights.calls_in(since(30)), insights.calls_in(since(90)), insights.calls_in(since(120))
    # a year of calls for the records: a call is judged three months after it is made, so a shorter window would leave
    # little to judge
    year = insights.calls_in(since(RECORD_DAYS))
    acts = actions(year)   # upgraded, downgraded, reiterated or new: from the longest window, for all of them
    for c in (*calls30, *calls90, *calls120, *year):
        c["action"] = acts.get(_key(c))
    records = {a["analyst"]: a for a in insights.analysts_table(year, cache, sources["analysts"])}
    events = insights.upcoming(since(30), today)
    cards, charts = {}, {}
    for t in universe:
        cards[t] = stock_card(t, calls30, calls90, cache, records, street, events, today, prev.get(t), calls120, hist, year)
        cards[t]["company"] = (company or {}).get(t)
        cards[t]["filings"] = (news or {}).get(t) or None
        ch = chart(t, cache)
        if ch:
            charts[t] = ch
    brain.think(cards, _day_moves(prices.series(prices.SP500, cache)))   # needs every card: what similar companies did
    for c in cards.values():
        # the browser gets who said what, not the weights and sums behind the view
        if c.get("workings"):
            c["workings"] = {"votes": [{k: v.get(k) for k in ("analyst", "channel", "view", "day", "age")} for v in c["workings"]["votes"]]}
        c["h"] = fingerprint(c)
    docs = market_docs(cards, pairs, calls30, cache, sources, today, themes)
    docs["analysts"] = analysts_doc(year, cache, sources["analysts"], pairs, today)
    docs["overview"]["top_calls"] = top_calls(docs["analysts"]["rows"], cards, today)
    docs["record"] = record_mod.build(insights.calls_in(pairs), cards, cache, today)
    docs["overview"]["record"] = record_mod.headline(docs["record"])
    return cards, charts, docs


def public_overview(docs, cards):
    """The few market numbers the front page and the example show before anyone signs in: how much is read, the mood,
    the S&P 500 and the day's themes. Small on purpose; the full pages stay for signed-in users."""
    o = docs.get("overview") or {}
    rated = sum(1 for a in (docs.get("analysts") or {}).get("rows") or [] if a.get("stars") is not None)
    return {"videos": o.get("videos", 0), "channels": o.get("channels", 0), "calls": o.get("calls", 0),
            "analysts": len((docs.get("analysts") or {}).get("rows") or []), "rated": rated,
            "stocks": sum(1 for c in cards.values() if c.get("signal") != "none"),
            "mood_pct": o.get("mood_pct"), "views": o.get("views") or {}, "sp500": o.get("sp500"), "scorecard": o.get("scorecard"),
            "themes": (o.get("themes") or [])[:3], "counts": o.get("counts") or {}, "lists": {}, "rows": {}, "record": o.get("record")}


def top_calls(analysts, cards, today, days=21, n=10):
    """What the best-rated analysts have just turned bullish on: one line a stock, the best analyst's newest call."""
    since = (today - timedelta(days=days)).isoformat()
    found = []
    for a in analysts:
        if (a.get("stars") or 0) < 3.5:
            continue
        for c in a["recent"]:
            if c["view"] == insights.BULL and c["day"] >= since and c["ticker"] in cards:
                found.append({"ticker": c["ticker"], "name": cards[c["ticker"]].get("name") or "", "analyst": a["analyst"], "stars": a["stars"],
                              "hit_pct": a.get("hit_pct"), "day": c["day"], "reason": c["reason"][:200], "link": c["link"],
                              "signal": cards[c["ticker"]]["signal"]})
    found.sort(key=lambda c: c["day"], reverse=True)
    found.sort(key=lambda c: -c["stars"])
    out, seen = [], set()
    for c in found:
        if c["ticker"] not in seen:
            seen.add(c["ticker"])
            out.append(c)
    return out[:n]
