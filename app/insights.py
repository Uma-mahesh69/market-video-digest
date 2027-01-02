"""What the saved videos add up to over a period: the numbers behind the dashboard and the weekly and monthly digests.

Everything here is computed by code from the notes saved for each video (digest_cache) and the prices this computer
fetched (prices.json). Nothing is asked of Gemini. A call is "right" when the stock then did better than the S&P 500
(for a bullish call) or worse (for a bearish one), measured from the first close after the video to the latest close.
Standard library only.
"""
import json
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

import digest as dg
import prices
from digest_export import COMPANY_WORDS, load_tickers, norm, resolve_ticker
from pathlib import Path

# Calls are judged on the long term only: once about three months of trading days have passed, from the close after
# the call to the latest close, for at most a year, against the S&P 500 over the same days.
JUDGE_AFTER = 63      # trading days, about three months
HOLD = 252            # trading days, about a year: an older call is judged on its first year
MIN_SESSIONS = JUDGE_AFTER   # the older name, still used by the track record
BULL, BEAR = "bullish", "bearish"
VIEWS = ("bullish", "bearish", "neutral", "mixed")


def to_date(value):
    s = str(value or "")
    try:
        if re.fullmatch(r"\d{8}", s):
            return datetime.strptime(s, "%Y%m%d").replace(tzinfo=timezone.utc)
        d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def saved_notes():
    """(video, notes) for every saved video that went into a digest, newest first."""
    out = []
    for f in dg.CACHE_DIR.glob("*.json") if dg.CACHE_DIR.exists() else []:
        try:
            notes = json.loads(f.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if notes.get("_left_out"):
            continue
        v = dict(notes.get("_video") or {})
        v.setdefault("id", f.stem)
        v.setdefault("url", f"https://www.youtube.com/watch?v={f.stem}")
        v["when"] = to_date(v.get("published"))
        if v["when"]:
            out.append((v, notes))
    return sorted(out, key=lambda vn: vn[0]["when"], reverse=True)


def window(start, end):
    """The saved videos published from start (inclusive) to end (exclusive), both dates."""
    return [(v, n) for v, n in saved_notes() if start <= v["when"].astimezone().date() < end]


def moment(video, item):
    s = item.get("seconds")
    return f"{video['url']}&t={int(s)}s" if isinstance(s, (int, float)) else video["url"]


def speakers(notes):
    return [s["name"] for s in dg.note_speakers(notes)]


SYMBOLS_FILE = Path(__file__).resolve().parent.parent / "cloud" / "web" / "symbols.json"   # the web app's search list
_names = None


def names_index():
    """Company name (without Inc., Corp. and the like) -> ticker, from the search list of every US and NSE listing.
    A name two US listings share (GOOG and GOOGL) is left out rather than guessed."""
    global _names
    if _names is None:
        _names, seen = {}, set()
        try:
            rows = json.loads(SYMBOLS_FILE.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            rows = []
        for t, n in rows:
            key = COMPANY_WORDS.sub("", norm(n))
            if not key or len(key) < 3:
                continue
            if key in seen and not t.endswith(".NS"):
                _names.pop(key, None)
                continue
            if key not in _names or (_names[key].endswith(".NS") and not t.endswith(".NS")):
                _names[key] = t   # a US listing over an Indian one of the same name
            seen.add(key)
    return _names


# Tickers that have changed: speakers and old lists still use the earlier one, which no longer has prices.
RENAMED = {"GPS": "GAP", "VSCO": "VSXY"}


def symbol_for(name, said, table):
    """The ticker for a stock as the notes give it, or None when it cannot be known (a private company, a name no
    list has). Never the company name itself in capitals: "ANTHROPIC" is not a ticker."""
    share_class = lambda t: re.sub(r"^([A-Z]{1,4})\.([A-Z])$", r"\1-\2", str(t or "").strip().upper())   # BRK.B is BRK-B for prices
    renamed = lambda t: RENAMED.get(t, t)
    hit = resolve_ticker(name or said, said, table)
    if hit:
        return renamed(share_class(hit))
    said = renamed(share_class(said))
    if said and prices.clean(said) and not (name and said == norm(name).upper().replace(" ", "")):
        return said
    return names_index().get(COMPANY_WORDS.sub("", norm(re.sub(r"\(.*?\)", "", name or ""))))


# Who can be an "expert": a named person giving their own view. A news outlet reading out a price move is not one.
OUTLETS = re.compile(r"\b(cnbc|bloomberg|yahoo finance|schwab network|fox business|thestreet|reuters|marketwatch)\b", re.I)
EXPERT_ROLES = {"analyst", "investor", "host"}


def calls_in(videos):
    """Every stock call in these videos, as flat rows.

    Notes that say what each remark is ("basis") and who made it ("speaker_role") count only a named analyst, investor
    or host giving their own view: news, price moves, passing mentions and relayed firm ratings are left out. Older notes
    have neither field, so their calls are kept for reading but marked "checked": False and never scored."""
    table = load_tickers()
    rows = []
    for v, notes in videos:
        who_spoke = speakers(notes)
        for s in notes.get("stocks") or []:
            said = str(s.get("ticker") or "").strip()
            name = str(s.get("name") or "").strip()
            symbol = symbol_for(name, said, table)
            if not symbol:
                continue
            checked = "basis" in s
            analyst = str(s.get("analyst") or "").strip()
            if checked:
                if str(s.get("basis")).strip().lower() != "own" or str(s.get("speaker_role") or "").strip().lower() not in EXPERT_ROLES or not analyst:
                    continue
            elif not analyst and len(who_spoke) == 1:
                analyst = who_spoke[0]
            if analyst and (OUTLETS.search(analyst) or analyst.lower() == str(v.get("channel") or "").lower()):
                continue
            rows.append({"ticker": prices.clean(symbol) or symbol, "name": name, "view": s.get("view") if s.get("view") in VIEWS else "mixed",
                         "reason": str(s.get("reason") or "").strip(),
                         "analyst": analyst, "checked": checked,
                         "channel": v.get("channel") or "", "video": v.get("title") or "", "video_id": v["id"],
                         "day": v["when"].astimezone().date().isoformat(), "link": moment(v, s)})
    return rows


# ---------------------------------------------------------------- scoring calls against the S&P 500

def score(call, cache):
    """{"edge", "right", "stock_pct", "sp500_pct", "since", "until"} for a bullish or bearish call, or None when it
    cannot be judged yet: no prices, or under JUDGE_AFTER trading days since. Measured from the close after the call to
    the latest close, or to a year after the call when it is older than that, against the S&P 500 over the same days."""
    if call["view"] not in (BULL, BEAR) or call.get("checked") is False:
        return None
    stock, sp = prices.series(call["ticker"], cache), prices.series(prices.SP500, cache)
    a, b = prices.close_on(stock, call["day"]), prices.close_on(sp, call["day"])
    if not a or not b or not stock or not sp:
        return None
    after = [r for r in stock if r[0] > a[0]]
    if len(after) < JUDGE_AFTER:
        return None
    end = after[min(len(after), HOLD) - 1]
    m_end = prices.close_on(sp, end[0]) or sp[-1]
    s_pct = (end[1] / a[1] - 1) * 100
    m_pct = (m_end[1] / b[1] - 1) * 100
    edge = s_pct - m_pct if call["view"] == BULL else m_pct - s_pct   # positive = the call was right
    return {"edge": round(edge, 1), "right": edge > 0, "stock_pct": round(s_pct, 1), "sp500_pct": round(m_pct, 1), "since": a[0], "until": end[0]}


# ---------------------------------------------------------------- the tables

def stocks_table(calls, cache, cfg):
    watch = {prices.clean(t) for t in cfg.get("watchlist") or []}
    held = holdings_weights(cfg, cache)
    by = defaultdict(list)
    for c in calls:
        by[c["ticker"]].append(c)
    rows = []
    for t, cs in by.items():
        counts = Counter(c["view"] for c in cs)
        latest = max(cs, key=lambda c: c["day"])
        q = prices.quote(t, cache)
        first = min(c["day"] for c in cs)
        start = prices.close_on(prices.series(t, cache), first)
        rows.append({"ticker": t, "name": next((c["name"] for c in cs if c["name"]), (q or {}).get("name", "")),
                     "calls": len(cs), **{v: counts.get(v, 0) for v in VIEWS},
                     "lean": lean(counts), "analysts": sorted({c["analyst"] for c in cs if c["analyst"]}),
                     "latest": {k: latest[k] for k in ("day", "view", "analyst", "channel", "reason", "link")},
                     "price": (q or {}).get("price"), "change_pct_day": (q or {}).get("change_pct_day"),
                     "move_since_pct": round((q["price"] / start[1] - 1) * 100, 1) if q and start else None,
                     "from_high_pct": (q or {}).get("from_high_pct"),
                     "watchlist": t in watch, "weight_pct": held.get(t)})
    return sorted(rows, key=lambda r: (-r["calls"], r["ticker"]))


def lean(counts):
    b, s = counts.get(BULL, 0), counts.get(BEAR, 0)
    if b + s == 0:
        return "no clear view"
    if b >= 2 * s and b > s:
        return "bullish"
    if s >= 2 * b and s > b:
        return "bearish"
    return "split"


def analysts_table(calls, cache, followed=()):
    followed_names = {n.strip().lower() for f in followed for n in str(f).split("/")}
    by = defaultdict(list)
    for c in calls:
        if c["analyst"]:
            by[c["analyst"]].append(c)
    rows = []
    for name, cs in by.items():
        scored = [s for s in (score(c, cache) for c in cs) if s]
        counts = Counter(c["view"] for c in cs)
        rows.append({"analyst": name, "calls": len(cs), "bullish": counts.get(BULL, 0), "bearish": counts.get(BEAR, 0),
                     "scored": len(scored), "right": sum(s["right"] for s in scored),
                     "hit_pct": round(100 * sum(s["right"] for s in scored) / len(scored)) if scored else None,
                     "edge": round(sum(s["edge"] for s in scored) / len(scored), 1) if scored else None,
                     "followed": name.lower() in followed_names,
                     "stocks": [t for t, _ in Counter(c["ticker"] for c in cs).most_common(4)]})
    return sorted(rows, key=lambda r: (-r["calls"], r["analyst"]))


def scorecard(calls, cache):
    out = {}
    for view in (BULL, BEAR):
        scored = [s for s in (score(c, cache) for c in calls if c["view"] == view) if s]
        out[view] = {"calls": sum(1 for c in calls if c["view"] == view), "scored": len(scored), "right": sum(s["right"] for s in scored),
                     "hit_pct": round(100 * sum(s["right"] for s in scored) / len(scored)) if scored else None,
                     "edge": round(sum(s["edge"] for s in scored) / len(scored), 1) if scored else None}
    return out


def best_and_worst(calls, cache, n=3):
    scored = [(c, s) for c in calls for s in [score(c, cache)] if s]
    scored.sort(key=lambda cs: cs[1]["edge"], reverse=True)
    pick = lambda cs: {**{k: cs[0][k] for k in ("ticker", "view", "analyst", "channel", "day", "link", "reason")}, **cs[1]}
    return {"best": [pick(x) for x in scored[:n]], "worst": [pick(x) for x in scored[::-1][:n] if x[1]["edge"] < 0]}


def mood_by_day(calls, start, end):
    days = []
    d = start
    while d < end:
        cs = [c for c in calls if c["day"] == d.isoformat()]
        b, s = sum(c["view"] == BULL for c in cs), sum(c["view"] == BEAR for c in cs)
        days.append({"day": d.isoformat(), "bullish": b, "bearish": s, "calls": len(cs)})
        d += timedelta(days=1)
    return days


def holdings_weights(cfg, cache):
    """{ticker: % of the value of your holdings}. Share counts never leave this computer."""
    values = {}
    for t, shares in (cfg.get("holdings") or {}).items():
        q = prices.quote(t, cache)
        try:
            if q and float(shares) > 0:
                values[prices.clean(t)] = q["price"] * float(shares)
        except (TypeError, ValueError):
            continue
    total = sum(values.values())
    return {t: round(100 * v / total, 1) for t, v in values.items()} if total else {}


def upcoming(videos, today):
    seen, out = set(), []
    for v, notes in videos:
        for e in notes.get("upcoming_events") or []:
            when = str(e.get("date") or "")
            key = (str(e.get("event") or "").lower()[:60], when)
            if not e.get("event") or key in seen or (when and when < today.isoformat()):
                continue
            seen.add(key)
            out.append({"event": e.get("event"), "date": when or None, "when": e.get("when") or "", "channel": v.get("channel"), "link": moment(v, e)})
    return sorted(out, key=lambda e: e["date"] or "9999")[:12]


def tipranks_latest(cfg):
    folder = dg.Path(cfg.get("json_dir") or dg.JSON_DIR)
    try:
        f = max(folder.glob("tipranks_*.json"))
        return {r["ticker"]: r for r in json.loads(f.read_text(encoding="utf-8")).get("rows") or [] if r.get("ticker")}
    except (ValueError, OSError, KeyError):
        return {}


# ---------------------------------------------------------------- what matters

def signals(stocks, analysts, card, street, cfg):
    """Up to 8 plain sentences worth reading first, most important first."""
    out = []
    held = {r["ticker"]: r for r in stocks if r["weight_pct"]}
    for r in stocks:
        if r["weight_pct"] and r["bearish"] > r["bullish"]:
            out.append(("bad", f"You hold {r['ticker']} ({r['weight_pct']}% of your holdings) and the analysts lean bearish: "
                               f"{r['bearish']} bearish to {r['bullish']} bullish calls.", r["latest"]["link"]))
    for r in stocks[:15]:
        st = street.get(r["ticker"]) or {}
        cons = str(st.get("consensus") or "").lower()
        if cons and r["lean"] in ("bullish", "bearish") and (("sell" in cons and r["lean"] == "bullish") or ("buy" in cons and r["lean"] == "bearish")):
            out.append(("warn", f"{r['ticker']}: the videos lean {r['lean']}, but Wall Street's consensus is {st.get('consensus')}.", r["latest"]["link"]))
    for r in stocks[:10]:
        if r["move_since_pct"] is not None and abs(r["move_since_pct"]) >= 8 and r["lean"] in ("bullish", "bearish"):
            went = "up" if r["move_since_pct"] > 0 else "down"
            agree = (went == "up") == (r["lean"] == "bullish")
            out.append(("good" if agree else "warn", f"{r['ticker']} is {went} {abs(r['move_since_pct'])}% since it was first called this period, "
                                                      f"and the calls lean {r['lean']}: so far they are {'right' if agree else 'wrong'}.", r["latest"]["link"]))
    top = [r for r in stocks if r["calls"] >= 3][:3]
    for r in top:
        if r["ticker"] not in held:
            out.append(("info", f"Most discussed: {r['ticker']} with {r['calls']} calls ({r['bullish']} bullish, {r['bearish']} bearish).", r["latest"]["link"]))
    good = [a for a in analysts if a["scored"] >= 3 and a["edge"] is not None and a["edge"] > 0]   # only a record that beat the market
    if good:
        best = max(good, key=lambda a: (a["edge"], a["scored"]))
        out.append(("good", f"Best record this period: {best['analyst']}, right on {best['right']} of {best['scored']} scored calls "
                            f"(average {best['edge']:+} points against the S&P 500).", None))
    b = card[BULL]
    if b["scored"] >= 5:
        out.append(("info", f"Bullish calls beat the S&P 500 {b['right']} times out of {b['scored']} ({b['hit_pct']}%).", None))
    return [{"tone": t, "text": x, "link": link} for t, x, link in out[:8]]


def overview(days=30, cfg=None, end=None, start=None):
    """Everything the dashboard shows, for the last N days (or start to end, both dates; end exclusive)."""
    cfg = cfg if cfg is not None else {}
    end = end or (date.today() + timedelta(days=1))
    start = start or (end - timedelta(days=days))
    videos = window(start, end)
    calls = calls_in(videos)
    cache = prices.load()
    stocks = stocks_table(calls, cache, cfg)
    analysts = analysts_table(calls, cache, cfg.get("analysts") or [])
    card = scorecard(calls, cache)
    street = tipranks_latest(cfg)
    sp = prices.quote(prices.SP500, cache)
    for r in stocks:
        st = street.get(r["ticker"]) or {}
        r["street"] = {k: st.get(k) for k in ("consensus", "price_target", "upside_pct", "next_earnings") if st.get(k) is not None} or None
    held = [{"ticker": t, "weight_pct": w, **{k: (prices.quote(t, cache) or {}).get(k) for k in ("price", "change_pct_day", "change_pct_month", "from_high_pct")},
             "bullish": next((r["bullish"] for r in stocks if r["ticker"] == t), 0), "bearish": next((r["bearish"] for r in stocks if r["ticker"] == t), 0)}
            for t, w in sorted(holdings_weights(cfg, cache).items(), key=lambda tw: -tw[1])]
    views = Counter(c["view"] for c in calls)
    return {
        "start": start.isoformat(), "end": (end - timedelta(days=1)).isoformat(), "days": (end - start).days,
        "videos": len(videos), "channels": len({v.get("channel") for v, _ in videos}), "calls": len(calls),
        "mood_pct": round(100 * views[BULL] / (views[BULL] + views[BEAR])) if views[BULL] + views[BEAR] else None,
        "views": {v: views.get(v, 0) for v in VIEWS},
        "scorecard": card, "stocks": stocks, "analysts": analysts, "extremes": best_and_worst(calls, cache),
        "mood_by_day": mood_by_day(calls, start, end), "upcoming": upcoming(videos, date.today()),
        "holdings": held, "signals": signals(stocks, analysts, card, street, cfg),
        "sp500": {"price": sp["price"], "change_pct_day": sp["change_pct_day"], "as_of": sp["as_of"],
                  "change_pct_period": None} if sp else None,
        "prices_as_of": max((e.get("day") for e in cache.values() if isinstance(e, dict) and e.get("day")), default=None),
        "price_source": prices.SOURCE,
        "checkup": checkup(cfg, days=max(days if (end - start).days == days else (end - start).days, 14), cache=cache),
        "recent_videos": [{"title": v.get("title"), "channel": v.get("channel"), "day": v["when"].astimezone().date().isoformat(),
                           "link": v["url"], "speakers": speakers(n)[:3], "summary": n.get("summary", "")} for v, n in videos[:12]],
    }


def tickers_to_price(cfg, days=90):
    """The symbols worth keeping prices for: the watchlist, holdings, and the stocks called recently (most called first)."""
    calls = calls_in(window(date.today() - timedelta(days=days), date.today() + timedelta(days=1)))
    called = [t for t, _ in Counter(c["ticker"] for c in calls).most_common(60)]
    return list(dict.fromkeys([*(cfg.get("watchlist") or []), *(cfg.get("holdings") or {}).keys(), *called]))


# ---------------------------------------------------------------- the check-up: each of your stocks in plain words

# Wall Street's ratings lean bullish: most large companies are rated Buy, and Sell is rare. So a plain Buy is only a
# mild plus here, a Hold a mild minus, and only Strong Buy on its own is enough for a Yes.
STREET_SCORE = {"strong buy": 0.8, "buy": 0.25, "moderate buy": 0.25, "outperform": 0.25, "hold": -0.15, "neutral": -0.15,
                "moderate sell": -0.55, "underperform": -0.55, "sell": -0.65, "strong sell": -1.0}
STREET_WEIGHT = 0.8        # Wall Street's rating against the video analysts' (1.0 once there are enough calls)
HALF_LIFE_DAYS = 10        # a call counts half as much after ten days: the latest views matter most
YES_AT = 0.3               # the score from which the signal says Yes (or, below minus this, No)
VERDICT_TEXT = {"positive": "Analysts are positive", "mixed": "Analysts are mixed", "cautious": "Analysts are cautious",
                "quiet": "Not enough analyst views yet"}


def street_score(consensus):
    return STREET_SCORE.get(str(consensus or "").strip().lower())


def good_record(record):
    """At least 3 scored calls, right at least half the time, and beating the S&P 500 on average."""
    return bool(record and record.get("scored", 0) >= 3 and record.get("edge") is not None and record["edge"] > 0
                and (record.get("hit_pct") or 0) >= 50)


def analyst_weight(record):
    """A call counts more from an analyst whose calls have beaten the S&P 500, and less from one whose have not."""
    if not record or record.get("scored", 0) < 3 or record.get("edge") is None:
        return 1.0
    return 1.5 if good_record(record) else 0.6 if record["edge"] < 0 else 1.0


def pct(x):
    return f"{abs(x):.0f}%" if x is not None else ""


SIGNAL = {"positive": "yes", "cautious": "no", "mixed": "wait", "quiet": "none"}


def confidence_parts(score, n, has_street, agree, track=None, disagree=False):
    """Every step of the confidence, for showing the working: {"conviction", "evidence": {"calls", "street", "agree"},
    "split" (true when the views are split), "base", "track", "disagree", "pct"}. None when there are no views at all."""
    if score is None:
        return None
    # n: how many independent calls stand behind it (recent ones count fully, older ones less)
    ev = {"calls": 0.5 * min(1.0, n / 6), "street": 0.3 if has_street else 0.0, "agree": 0.2 if agree else 0.0}
    evidence = sum(ev.values())
    conviction = min(1.0, abs(score) / 0.7)
    track_f = disagree_f = 1.0
    split = abs(score) < YES_AT
    if split:   # "wait": how sure we are that the views really are split
        base = 0.9 * evidence * (1 - conviction / 2)
    else:
        # one-sidedness leads: plenty of calls that are split 55/45 is not a confident Yes
        base = conviction * (0.45 + 0.55 * evidence)
        if track and track["scored"] >= 3:   # earlier calls on it that went wrong take some of the confidence away
            track_f = 0.8 + 0.4 * track["right"] / track["scored"]
        if disagree:   # the video analysts lean one way and Wall Street the other: a Yes or No on one side only
            disagree_f = 0.7
    value = base * track_f * disagree_f
    r = lambda x: round(x, 3)
    return {"conviction": r(conviction), "evidence": {k: r(v) for k, v in ev.items()}, "split": split, "base": r(base),
            "track": r(track_f), "disagree": r(disagree_f), "pct": int(max(5, min(95, round(value * 100))))}


def confidence_pct(score, n, has_street, agree, track=None, disagree=False):
    """How much stands behind the signal, 5 to 95: how one-sided the views are, how much evidence there is
    (calls in the videos, Wall Street's rating, and the two agreeing), and how earlier calls on the stock turned out.
    None when there are no views at all."""
    parts = confidence_parts(score, n, has_street, agree, track, disagree)
    return parts and parts["pct"]


def video_votes(mine, records, today, detail=None):
    """The video analysts' weighted bullish and bearish votes on one stock: one vote an analyst (their latest call),
    worth more from an analyst with a good record, and fading with age. (bull, bear, effective number of calls).
    Pass a list as `detail` to have each vote added to it, with its age, fade and record weight."""
    latest = {}
    for c in sorted(mine, key=lambda c: c["day"]):   # an analyst who has since turned neutral or mixed no longer votes
        latest[c["analyst"] or ("video", c.get("video_id"))] = c
    bull = bear = n_eff = 0.0
    for c in latest.values():
        if c["view"] not in (BULL, BEAR):
            continue
        try:
            age = max(0, (today - date.fromisoformat(c["day"])).days) if today else 0
        except (TypeError, ValueError):
            age = 0
        fade = 0.5 ** (age / HALF_LIFE_DAYS)
        rw = analyst_weight(records.get(c["analyst"]))
        w = rw * fade
        n_eff += fade
        if detail is not None:
            detail.append({"analyst": c["analyst"] or "", "channel": c.get("channel") or "", "day": c["day"], "view": c["view"],
                           "age": age, "fade": round(fade, 3), "record": rw, "weight": round(w, 3), "link": c.get("link") or ""})
        if c["view"] == BULL:
            bull += w
        else:
            bear += w
    return bull, bear, n_eff


def factors_of(counts, n, st, s_score, month, from_high, weight, days_left, disagree, track):
    """The few facts behind the signal, as short labels: tone is good, bad, warn or info."""
    out = []
    bull, bear = counts.get(BULL, 0), counts.get(BEAR, 0)
    if n:
        out.append({"text": f"{bull} of {n} video calls bullish", "tone": "good" if bull > bear else "bad" if bear > bull else "info"})
    if st.get("consensus"):
        out.append({"text": f"Wall St: {st['consensus']}", "tone": "good" if (s_score or 0) > 0 else "bad" if (s_score or 0) < 0 else "info"})
    if st.get("upside_pct") is not None:
        up = st["upside_pct"]
        out.append({"text": f"Target {'+' if up >= 0 else '−'}{abs(up):.0f}%", "tone": "good" if up >= 10 else "bad" if up < 0 else "info"})
    if st.get("smart_score") is not None:
        sc = st["smart_score"]
        out.append({"text": f"Smart Score {sc:g}/10", "tone": "good" if sc >= 8 else "bad" if sc <= 3 else "info"})
    if track and track["scored"] >= 2:
        out.append({"text": f"{track['right']} of {track['scored']} past calls right", "tone": "good" if track["right"] * 2 > track["scored"] else "bad" if track["right"] * 2 < track["scored"] else "info"})
    if month is not None and abs(month) >= 15:
        out.append({"text": f"{'Up' if month > 0 else 'Down'} {abs(month):.0f}% in a month", "tone": "info" if month > 0 else "bad"})
    if from_high is not None and from_high <= -30:
        out.append({"text": f"{abs(from_high):.0f}% below 1-year high", "tone": "info"})
    if weight and weight >= 25:
        out.append({"text": f"{weight:.0f}% of your portfolio", "tone": "warn"})
    if days_left is not None and 0 <= days_left <= 21:
        out.append({"text": f"Earnings in {int(days_left)}d", "tone": "warn"})
    if disagree:
        out.append({"text": "Videos and Wall St disagree", "tone": "warn"})
    return out


def check_stock(t, calls, cache, records, street, cfg, weights, events, today):
    """The plain-language check-up of one stock."""
    held = (cfg.get("holdings") or {}).get(t)
    cost = (cfg.get("costs") or {}).get(t)
    q = prices.quote(t, cache) or {}
    mine = [c for c in calls if c["ticker"] == t]
    counts = Counter(c["view"] for c in mine)
    votes = []
    w_bull, w_bear, n_eff = video_votes(mine, records, today, votes)
    n = counts.get(BULL, 0) + counts.get(BEAR, 0)
    st = street.get(t) or {}
    s_score = street_score(st.get("consensus"))
    parts, weights_used = [], []
    video_lean = (w_bull - w_bear) / (w_bull + w_bear) if w_bull + w_bear else None
    if video_lean is not None:
        parts.append(video_lean)
        weights_used.append(min(1.0, n_eff / 3))
    if s_score is not None:
        parts.append(s_score)
        weights_used.append(STREET_WEIGHT)
    score = sum(p * w for p, w in zip(parts, weights_used)) / sum(weights_used) if parts else None
    verdict = "quiet" if score is None else "positive" if score >= YES_AT else "cautious" if score <= -YES_AT else "mixed"
    # agreeing means both lean the same way clearly, not 55/45 against a Buy
    agree = (n >= 2 and s_score is not None and video_lean is not None and abs(video_lean) >= 0.25 and abs(s_score) >= 0.25
             and (video_lean > 0) == (s_score > 0))
    disagree = (n >= 2 and s_score is not None and video_lean is not None and abs(video_lean) >= 0.25 and abs(s_score) >= 0.25
                and (video_lean > 0) != (s_score > 0))
    confidence = "strong" if (n >= 4 and agree) or n >= 8 else "some" if n >= 2 or s_score is not None else "little"

    good, bad, know = [], [], []
    scored = [(c, s) for c in mine for s in [score_call(c, cache)] if s]
    if counts.get(BULL, 0) > counts.get(BEAR, 0):
        good.append(f"{counts[BULL]} of {n} analyst calls in the videos were bullish (they expect it to do well).")
    elif counts.get(BEAR, 0) > counts.get(BULL, 0):
        bad.append(f"{counts[BEAR]} of {n} analyst calls in the videos were bearish (they expect it to do poorly).")
    elif n:
        know.append(f"The analysts in the videos are split: {counts.get(BULL, 0)} bullish and {counts.get(BEAR, 0)} bearish calls.")
    if st.get("consensus"):
        up = st.get("upside_pct")
        target = f", and their average price target is {pct(up)} {'above' if up >= 0 else 'below'} today's price" if up is not None else ""
        line = f"Wall Street's analysts (TipRanks) rate it {st['consensus']}{target}."
        (good if (s_score or 0) > 0 else bad if (s_score or 0) < 0 else know).append(line)
    best = max((c for c in mine if good_record(records.get(c["analyst"])) and c["view"] in (BULL, BEAR)),
               key=lambda c: records[c["analyst"]]["edge"], default=None)
    if best:
        r = records[best["analyst"]]
        line = (f"{best['analyst']}, whose calls have been right {r['right']} of {r['scored']} times, is {best['view']}"
                + (f": “{best['reason'][:120]}”" if best["reason"] else "") + ".")
        (good if best["view"] == BULL else bad).append(line)
    if len(scored) >= 2:
        right = sum(s["right"] for _, s in scored)
        know.append(f"Earlier calls on it in this period: {right} of {len(scored)} have been right so far, measured against the S&P 500.")
    month = q.get("change_pct_month")
    if month is not None and month <= -15:
        bad.append(f"The price fell {pct(month)} over the last month.")
    elif month is not None and month >= 15:
        know.append(f"The price rose {pct(month)} over the last month, so some of the good news may already be in the price.")
    if q.get("from_high_pct") is not None and q["from_high_pct"] <= -30:
        know.append(f"It is {pct(q['from_high_pct'])} below its highest price of the past year.")
    w = weights.get(t)
    if w and w >= 25:
        bad.append(f"It is {w:.0f}% of what your stocks are worth: a lot riding on one company.")
    if verdict == "quiet":
        know.append("No analyst in your channels has made a call on it lately, and there is no Wall Street view yet.")

    watch = []
    days_left = st.get("days_to_earnings")
    when = to_date(st.get("next_earnings"))   # the saved count goes stale: count from the date itself when there is one
    if when:
        days_left = (when.date() - today).days
    if days_left is not None and 0 <= days_left <= 21:
        watch.append(f"Earnings in {int(days_left)} day{'s' if days_left != 1 else ''}" + (f" ({st['next_earnings']})" if st.get("next_earnings") else "")
                     + ": the price often moves a lot that day.")
    name = (q.get("name") or next((c["name"] for c in mine if c["name"]), "")).lower()
    for e in events:
        text = str(e["event"]).lower()
        if watch and "earning" in text:
            continue   # earnings are already on the list, from Wall Street's calendar
        if e.get("date") and (re.search(rf"\b{re.escape(t.lower())}\b", text) or (name and name.split()[0] in text)):
            watch.append(f"{e['event']} on {e['date']}.")
            break
    if disagree:
        watch.append("The YouTube analysts and Wall Street disagree on it: worth reading both sides.")

    basis = [f"{n} call{'s' if n != 1 else ''} in your channels' videos" if n else "", "Wall Street's rating" if s_score is not None else ""]
    price = q.get("price")
    value = held * price if held and price else None
    track = {"right": sum(s["right"] for _, s in scored), "scored": len(scored)} if scored else None
    closes = prices.series(t, cache)[-66:]   # about three months of closes, for the small chart
    return {
        "ticker": t, "name": q.get("name") or next((c["name"] for c in mine if c["name"]), ""),
        "owned": bool(held), "shares": held, "cost": cost, "value": value, "weight_pct": w,
        "gain_pct": round((price / cost - 1) * 100, 1) if price and cost else None,
        "price": price, "currency": q.get("currency"), "change_pct_day": q.get("change_pct_day"), "change_pct_month": month,
        "from_high_pct": q.get("from_high_pct"), "as_of": q.get("as_of"), "source": q.get("source"),
        "change_pct_week": q.get("change_pct_week"), "high_52w": q.get("high_52w"), "low_52w": q.get("low_52w"), "pe": q.get("pe"),
        "spark": [c for _, c in closes], "spark_from": closes[0][0] if closes else None,
        "signal": SIGNAL[verdict], "confidence_pct": confidence_pct(score, n_eff, s_score is not None, agree, track, disagree),
        # the working behind the signal, step by step, for the "How this view was worked out" panel
        "workings": None if score is None and not mine else {
            "calls": len(mine), "directional": n, "voters": len(votes),
            "votes": sorted(votes, key=lambda v: -v["weight"])[:12],
            "bull": round(w_bull, 3), "bear": round(w_bear, 3), "n_eff": round(n_eff, 2),
            "video_lean": None if video_lean is None else round(video_lean, 3), "video_w": round(min(1.0, n_eff / 3), 3) if video_lean is not None else 0,
            "street": s_score, "street_w": STREET_WEIGHT if s_score is not None else 0,
            "score": None if score is None else round(score, 3), "yes_at": YES_AT, "half_life": HALF_LIFE_DAYS,
            "agree": agree, "disagree": disagree,
            "confidence": confidence_parts(score, n_eff, s_score is not None, agree, track, disagree)},
        "factors": factors_of(counts, n, st, s_score, month, q.get("from_high_pct"), w, days_left, disagree, track),
        "track": track, "days_to_earnings": days_left if days_left is not None and days_left >= 0 else None,
        "verdict": verdict, "verdict_text": VERDICT_TEXT[verdict], "confidence": confidence,
        "basis": " and ".join(b for b in basis if b) or "nothing yet",
        "score": None if score is None else round(score, 2),
        "for": good, "against": bad, "worth_knowing": know, "watch": watch,
        "calls": {**{v: counts.get(v, 0) for v in VIEWS}, "analysts": sorted({c["analyst"] for c in mine if c["analyst"]})},
        "latest": [{k: c[k] for k in ("day", "view", "analyst", "channel", "reason", "link")} for c in sorted(mine, key=lambda c: c["day"], reverse=True)[:3]],
        "street": {k: st.get(k) for k in ("consensus", "best_consensus", "price_target", "upside_pct", "smart_score", "next_earnings") if st.get(k) is not None} or None,
    }


def score_call(call, cache):
    return score(call, cache)


def ideas(mine, calls, cache, records, street, cfg, events, today, limit=12):
    """The stocks the analysts talked about most that are not on your list, with the same signal: what else to look at."""
    counted = Counter(c["ticker"] for c in calls if c["ticker"] not in mine and c["view"] in (BULL, BEAR))
    rows = [check_stock(t, calls, cache, records, street, cfg, {}, events, today) for t, n in counted.most_common(limit * 2) if n >= 2]
    rows = [r for r in rows if r["signal"] != "none"]
    rows.sort(key=lambda r: (-(r["calls"][BULL] + r["calls"][BEAR]), r["ticker"]))
    return rows[:limit]


def checkup(cfg, days=30, cache=None, today=None):
    """Every stock you own or watch, checked against what the analysts said in the last N days. Owned stocks first."""
    today = today or date.today()
    cache = cache if cache is not None else prices.load()
    videos = window(today - timedelta(days=days), today + timedelta(days=1))
    calls = calls_in(videos)
    # records over a longer span: an analyst's record needs time to build
    long_calls = calls_in(window(today - timedelta(days=120), today + timedelta(days=1)))
    records = {a["analyst"]: a for a in analysts_table(long_calls, cache, cfg.get("analysts") or [])}
    street = tipranks_latest(cfg)
    weights = holdings_weights(cfg, cache)
    events = upcoming(videos, today)
    stocks = [prices.clean(t) for t in cfg.get("watchlist") or []]
    stocks += [prices.clean(t) for t in (cfg.get("holdings") or {}) if prices.clean(t) not in stocks]
    checks = [check_stock(t, calls, cache, records, street, cfg, weights, events, today) for t in stocks if t]
    order = {"cautious": 0, "mixed": 1, "positive": 2, "quiet": 3}
    checks.sort(key=lambda c: (not c["owned"], order[c["verdict"]], -(c["weight_pct"] or 0), c["ticker"]))
    owned = [c for c in checks if c["owned"]]
    values = [c["value"] for c in owned if c["value"]]
    currencies = {c["currency"] for c in owned if c["value"]}
    total = sum(values) if values and len(currencies) <= 1 else None
    day = (sum(c["value"] * (c["change_pct_day"] or 0) / (100 + (c["change_pct_day"] or 0)) for c in owned if c["value"]) / total * 100
           if total else None)
    health = []
    top = max(owned, key=lambda c: c["weight_pct"] or 0, default=None)
    if top and (top["weight_pct"] or 0) >= 35:
        health.append(f"{top['ticker']} is {top['weight_pct']:.0f}% of your stocks. If it falls, your whole portfolio falls with it; "
                      "many investors keep any one stock well below that.")
    if len(owned) and len(owned) < 4:
        health.append(f"You own {len(owned)} stock{'s' if len(owned) != 1 else ''}. Spreading money over more companies (or a fund) lowers the risk of one bad surprise.")
    cautious = [c["ticker"] for c in owned if c["verdict"] == "cautious"]
    if cautious:
        health.append(f"Analysts are cautious on {', '.join(cautious)}, which you own: see why below.")
    quiet = [c["ticker"] for c in owned if c["verdict"] == "quiet"]
    if quiet:
        health.append(f"No recent analyst views on {', '.join(quiet)}. Adding a channel that covers them would help.")
    alerts = []   # the same notes, as short labels for the top of the page
    if top and (top["weight_pct"] or 0) >= 35:
        alerts.append({"text": f"{top['ticker']} is {top['weight_pct']:.0f}% of your portfolio", "tone": "warn"})
    if len(owned) and len(owned) < 4:
        alerts.append({"text": f"Only {len(owned)} stock{'s' if len(owned) != 1 else ''} owned: little spread", "tone": "warn"})
    for c in owned:
        if c["verdict"] == "cautious":
            alerts.append({"text": f"You own {c['ticker']}: analysts say No", "tone": "bad"})
    for c in checks:
        if c["days_to_earnings"] is not None and c["days_to_earnings"] <= 7:
            alerts.append({"text": f"{c['ticker']} earnings in {int(c['days_to_earnings'])}d", "tone": "info"})
    return {"stocks": checks, "owned": len(owned), "watched": len(checks) - len(owned), "alerts": alerts,
            "total_value": round(total, 2) if total else None, "currency": next(iter(currencies), None) if total else None,
            "day_change_pct": round(day, 2) if day is not None else None,
            "counts": {v: sum(c["verdict"] == v for c in checks) for v in ("positive", "mixed", "cautious", "quiet")},
            "signals": {v: sum(c["signal"] == v for c in checks) for v in ("yes", "wait", "no", "none")},
            "next_earnings": min(({"ticker": c["ticker"], "date": (c["street"] or {}).get("next_earnings"), "days": c["days_to_earnings"]}
                                  for c in checks if c["days_to_earnings"] is not None), key=lambda e: e["days"], default=None),
            "ideas": ideas(stocks, calls, cache, records, street, cfg, events, today),
            "health": health, "days": days}
