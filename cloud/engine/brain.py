"""The brain: why a stock moved, and what the company's own figures say about it.

Rules, not a chatbot: every line is made from a number or a filing that can be pointed to, and when nothing explains a
move it says so. Nothing here tells anyone what to do (that is advice.py, which members do not see)."""
import statistics
from datetime import date, timedelta

import insights

NOTABLE = 2.0     # % in a day: smaller moves are the ordinary wobble and get no explanation
EXPLAINS = 0.5    # a cause counts when it accounts for at least this much of the move
PEERS = 4         # other stocks of the same kind needed before "similar companies" means anything


def mark(key, value, text):
    return {"key": key, "mark": value, "text": text}


def company_checks(card):
    """Three questions about the business, answered from its filed figures: [{key, mark, text}]. Empty without them
    (a fund, a company that files elsewhere, or figures not read yet)."""
    c = card.get("company") or {}
    bank = "financ" in str(card.get("sector") or "").lower()   # a bank's debt is its stock in trade: it says nothing
    out = []
    g = c.get("sales_growth_pct")
    if g is not None:
        out.append(mark("growth", "good", f"Sales are growing: up {g:.0f}% in a year.") if g >= 8 else
                   mark("growth", "bad", f"Sales are shrinking: down {-g:.0f}% in a year.") if g <= -3 else
                   mark("growth", "mixed", "Sales are about the same as a year ago." if g < 2 else f"Sales are growing slowly: up {g:.0f}% in a year."))
    m, p = c.get("margin_pct"), c.get("profit")
    if p is not None:
        out.append(mark("profit", "bad", "It is losing money.") if p < 0 else
                   mark("profit", "good", f"It makes money: it keeps about {min(m, 99):.0f} cents of every dollar of sales.") if m is not None and m >= 10 else
                   mark("profit", "mixed", "It makes money, but only a little on each sale." if m is not None else "It makes money."))
    debt, cash, cash_in = c.get("debt"), c.get("cash"), c.get("cash_in")
    if debt is not None and cash is not None and not bank:
        owed = debt - cash
        out.append(mark("debt", "good", "It has more cash than debt.") if owed <= 0 else
                   mark("debt", "mixed", "It has debt, and we cannot tell how easily it can pay.") if cash_in is None else
                   mark("debt", "bad", "Its debt is a worry: it is large next to the money the business brings in.") if cash_in <= 0 or owed / cash_in > 4 else
                   mark("debt", "good", "Its debt looks manageable."))
    return out


def sector_moves(cards, day):
    """{sector: [moves on `day`]} across every stock covered: what "similar companies" did."""
    out = {}
    for t, c in cards.items():
        if c.get("sector") and c.get("as_of") == day and c.get("change_pct_day") is not None:
            out.setdefault(c["sector"], {})[t] = c["change_pct_day"]
    return out


def _same_way(cause, move):
    return cause is not None and (cause > 0) == (move > 0) and abs(cause) >= EXPLAINS * abs(move)


def why(card, sp_move, sectors):
    """Why the price moved on its latest day, or None for an ordinary day. {pct, day, clear, reasons:[{kind, text,
    link}]}. "clear" is True only when the market, similar companies or a filing of its own accounts for it; what was
    said on a show is listed, but never counted as the cause."""
    move, day = card.get("change_pct_day"), card.get("as_of")
    if move is None or not day or abs(move) < NOTABLE:
        return None
    ways = "rose" if move > 0 else "fell"
    reasons = []
    beta = (card.get("risk") or {}).get("beta")
    market = sp_move is not None and abs(sp_move) >= 0.7 and _same_way(sp_move * (1 if beta is None else max(beta, 0)), move)
    if market:
        reasons.append({"kind": "market", "text": f"The whole market {ways} that day: the S&P 500 {ways} {abs(sp_move):.1f}%."})
    peers = [v for t, v in (sectors.get(card.get("sector")) or {}).items() if t != card.get("ticker")]
    if len(peers) >= PEERS:
        typical = statistics.median(peers)
        # when the market already explains it, similar companies are news only if they moved much more than the market
        if _same_way(typical, move) and abs(typical) >= 1 and (not market or abs(typical - sp_move) >= 1.5):
            reasons.append({"kind": "sector", "text": f"Similar companies {ways} too: the typical {card['sector']} stock {ways} {abs(typical):.1f}%."})
    since = (date.fromisoformat(day) - timedelta(days=3 if date.fromisoformat(day).weekday() == 0 else 1)).isoformat()
    for f in card.get("filings") or []:
        if since <= f["d"] <= day:
            when = "that day" if f["d"] == day else "just before"
            reasons.append({"kind": "filing", "text": f"The company {f['what']} {when}.", "link": f["link"]})
            break
    clear = bool(reasons)
    side = insights.BULL if move > 0 else insights.BEAR
    for c in card.get("calls_list") or []:
        if c["view"] == side and since <= c["day"] <= day and c.get("reason"):
            who = c.get("analyst") or c.get("channel")
            word = "positive" if side == insights.BULL else "negative"
            reasons.append({"kind": "talk", "text": f"{who} was {word} on it on a finance show: “{c['reason'][:140]}”", "link": c.get("link")})
            break
    return {"pct": round(move, 1), "day": day, "clear": clear, "reasons": reasons[:3]}


def think(cards, sp_day):
    """Add the checks and the reasons to every card. `sp_day` is {day: S&P 500 % change that day}."""
    by_day = {}
    for t, c in cards.items():
        c["checks"] = company_checks(c) or None
        day = c.get("as_of")
        if day not in by_day:
            by_day[day] = sector_moves(cards, day)
        c["why"] = why(c, sp_day.get(day), by_day[day])
