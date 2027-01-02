"""Advice: what Econova would do about a stock. SHOWN TO THE TEAM ONLY until a lawyer has cleared it.

Kept in its own collection, `advice`, which the database rules open only to people the team has marked (members/{email}
with advice: true) until config/advice says open: true. Nothing here goes into emails, the public example or the
`stocks` cards that every member reads.

The method is deliberately plain, so it can be explained, tested and judged: six yes-or-no style checks, each good,
mixed or bad, added up with fixed weights. No model is asked, and nothing is tuned to make past results look good.
Every change of view is recorded with the price that day and judged three months later against the S&P 500
(judge()); until enough have been judged, how often it is right is unknown, and the app says so."""
import insights
import prices
from . import record

METHOD = 1
WEIGHTS = {"experts": 2.0, "trend": 1.5, "growth": 1.0, "profit": 1.0, "debt": 0.5, "price": 0.75}
VALUE = {"good": 1, "mixed": 0, "bad": -1}
ADD_AT, REDUCE_AT = 0.45, -0.3
NEEDS = 3               # checks with an answer before there is any view
HISTORY = 40
# what would turn a check the other way, for "what would change our mind"
AGAINST = {"experts": "experts turn negative", "trend": "the price starts falling steadily", "growth": "sales start shrinking",
           "profit": "it starts losing money", "debt": "its debt grows too large", "price": "the price runs well past what Wall Street thinks it is worth"}
FOR = {"experts": "experts turn positive", "trend": "the price starts rising steadily", "growth": "sales start growing again",
       "profit": "it starts making money", "debt": "it pays down its debt", "price": "the price drops well below what Wall Street thinks it is worth"}


def _check(key, mark, text):
    return {"key": key, "mark": mark, "text": text}


def checks(card):
    """Every question asked of a stock, answered or "unknown"."""
    out = []
    signal = card.get("signal")
    out.append(_check("experts", "good", "Experts are positive on it.") if signal == "yes" else
               _check("experts", "bad", "Experts are negative on it.") if signal == "no" else
               _check("experts", "mixed", "Experts are split on it.") if signal == "wait" else
               _check("experts", "unknown", "No expert has given a view lately."))
    p = card.get("patterns") or {}
    above, against = p.get("vs200"), p.get("relative")
    if above is None:
        out.append(_check("trend", "unknown", "Not enough price history to see a direction."))
    elif above > 0 and (p.get("trend") == 1 or (against or 0) > 0):
        out.append(_check("trend", "good", "The price has been rising over the past months."))
    elif above < 0 and (p.get("trend") == -1 or (against or 0) < 0):
        out.append(_check("trend", "bad", "The price has been falling over the past months."))
    else:
        out.append(_check("trend", "mixed", "The price has no clear direction."))
    company = {c["key"]: c for c in card.get("checks") or []}
    for key, missing in (("growth", "Sales figures are not available."), ("profit", "Profit figures are not available."), ("debt", "Debt figures are not available.")):
        out.append(dict(company[key]) if key in company else _check(key, "unknown", missing))
    upside = (card.get("street") or {}).get("upside_pct")
    out.append(_check("price", "unknown", "Wall Street has no price estimate for it.") if upside is None else
               _check("price", "good", f"Wall Street thinks it is worth about {upside:.0f}% more than today's price.") if upside >= 15 else
               _check("price", "bad", "The price is already above what Wall Street thinks it is worth.") if upside <= -5 else
               _check("price", "mixed", "The price is close to what Wall Street thinks it is worth."))
    return out


def assess(card):
    """The view on the stock itself, whoever owns it: {lean: add|keep|reduce|unsure, score, checks, warnings, change}.
    What a person should make of it also depends on how much of their money is in it: that is worked out in their
    browser (web/js/advice.js), so nobody's holdings are needed here."""
    rows = checks(card)
    known = [r for r in rows if r["mark"] != "unknown"]
    keys = {r["key"] for r in known}
    warnings = [f"The company {f['what']} on {f['d']}." for f in card.get("filings") or [] if f.get("red")]
    vol, market = (card.get("risk") or {}).get("vol"), (card.get("risk") or {}).get("vol_sp")
    if vol and market and vol >= 2.5 * market:
        warnings.append("Its price swings far more than the market: it can drop fast.")
    days = card.get("days_to_earnings")
    if days is not None and 0 <= days <= 7:
        warnings.append("It reports results within a week: the price can jump or drop that day.")
    score = sum(WEIGHTS[r["key"]] * VALUE[r["mark"]] for r in known) / sum(WEIGHTS[r["key"]] for r in known) if known else None
    if any(f.get("red") for f in card.get("filings") or []):
        lean = "reduce"
    elif len(known) < NEEDS or not keys & {"experts", "trend"}:
        lean = "unsure"
    elif score >= ADD_AT and not any(r["key"] == "profit" and r["mark"] == "bad" for r in known):
        lean = "add"
    elif score <= REDUCE_AT:
        lean = "reduce"
    else:
        lean = "keep"
    goods = sorted((r for r in known if r["mark"] == "good"), key=lambda r: -WEIGHTS[r["key"]])
    bads = sorted((r for r in known if r["mark"] == "bad"), key=lambda r: -WEIGHTS[r["key"]])
    flip = ([AGAINST[r["key"]] for r in goods[:2]] if lean == "add" else [FOR[r["key"]] for r in bads[:2]] if lean == "reduce" else [])
    change = ("We would change our mind if " + " or ".join(flip) + "." if flip else
              "A clear move in the checks, either way, would change this." if lean == "keep" else "")
    return {"lean": lean, "score": None if score is None else round(score, 2), "checks": rows, "warnings": warnings, "change": change,
            "counts": {m: sum(r["mark"] == m for r in rows) for m in ("good", "mixed", "bad", "unknown")}}


def build(cards, previous, today):
    """{ticker: advice document} for every card, carrying each stock's history of views on from `previous`."""
    out = {}
    for t, card in cards.items():
        if card.get("unknown") or card.get("price") is None:
            continue
        was = previous.get(t) or {}
        history = list(was.get("history") or []) if was.get("method") == METHOD else []
        got = assess(card)
        if not history or history[-1]["lean"] != got["lean"]:
            history.append({"d": today.isoformat(), "lean": got["lean"], "p": card["price"]})
        got.pop("score")   # the working stays here: the browser gets the view and its reasons, no numbers behind them
        out[t] = {"ticker": t, "name": card.get("name") or t, "method": METHOD, **got, "history": history[-HISTORY:]}
    return out


def judge(docs, cache, today):
    """How the "consider buying" and "consider selling" views did over the following three months, against the S&P 500.
    A view is judged once three months have passed since it was given, whether or not it has changed since."""
    sp = prices.series(prices.SP500, cache)
    picks, since, waiting = [], None, 0
    for t, doc in docs.items():
        rows = prices.series(t, cache)
        for h in doc.get("history") or []:
            since = min(since or h["d"], h["d"])
            if h["lean"] not in ("add", "reduce"):
                continue
            later = [d for d, _ in rows if d > h["d"]]
            if len(later) < insights.JUDGE_AFTER:
                waiting += 1
                continue
            end = later[insights.JUDGE_AFTER - 1]
            got, market = record._move(rows, h["d"], end), record._move(sp, h["d"], end)
            if got and market:
                picks.append({"t": t, "s": h["lean"], "excess": round(got[0] - market[0], 1)})
    side = lambda lean, up: (lambda xs: {"n": len(xs), "right": sum((p["excess"] > 0) == up for p in xs),
                                         "excess": round(sum(p["excess"] for p in xs) / len(xs), 1) if xs else None})([p for p in picks if p["s"] == lean])
    return {"since": since, "add": side("add", True), "reduce": side("reduce", False), "waiting": waiting, "judged": len(picks),
            "updated": today.isoformat()}
