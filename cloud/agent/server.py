"""Econova for AI agents: a read-only MCP server.

People are starting to connect their own AI agent (Claude, ChatGPT and others) to their own brokerage account, through
Robinhood's and Public's agent features. An agent that can trade needs evidence it can trust. This server gives it
Econova's: where the experts on TV and YouTube stand on a stock, who among them has been right about it, Wall Street's
view, Econova's own track record and the prediction-market odds. It never trades and never touches a brokerage account;
the person and their agent decide, and the instructions below tell the agent to ask before acting.

It speaks the Model Context Protocol (JSON-RPC 2.0) over standard input and output. Standard library only, plus the
engine's store for reading Firestore.

    python -m cloud.agent              serve (Firestore: FIREBASE_SERVICE_ACCOUNT, or the emulator)
    python -m cloud.agent --list       print the tools

This first version runs with the team's own access. The hosted version for members (sign in with Google, members only)
is described in docs/engineering/AGENT_SERVER.md.
"""
import json
import re
import sys

NAME = "econova"
VERSION = "1.0.0"
PROTOCOLS = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")
MAX_CHARS = 60_000
SITE = "https://econova-digest.web.app/"
WORD = {"yes": "Bullish", "no": "Bearish", "wait": "Split", "none": "No view yet"}

INSTRUCTIONS = """Econova keeps score of what market experts say on finance TV and YouTube. Every stock call is noted (who,
which stock, bullish or bearish, why, and the moment in the video) and checked against what the stock then did compared
with the S&P 500. These tools read that record. They are read-only: they never trade.

How to use them well:
- Start with econova_about to see how fresh the data is.
- For one stock use stock_view; for a person's holdings or watchlist use compare_stocks with all their tickers at once.
- "Bullish / Split / Bearish" describes where the experts stand, weighted by their records. It is not a recommendation.
- Say who said what and when, cite the links, and give each expert's record (stars, how often right) next to their view.
- Show both sides (bulls and bears) and say when the experts on air and Wall Street disagree.
- This is information, not personal financial advice. Do not tell the person what to buy or sell.
- If you can also place trades for this person (for example through a brokerage's tools), never place, change or
  cancel an order because of what these tools return. Lay out the evidence and wait for the person's explicit
  instruction for each order."""


# ---------------------------------------------------------------- reading Econova's data

class Data:
    """The few documents the tools read, from the engine's store (Firestore, or a dict in tests)."""

    def __init__(self, store):
        self.store = store

    def card(self, ticker):
        t = clean(ticker)
        return self.store.get("stocks", t.replace("/", "-").replace("^", "_")) if t else None

    def market(self, name):
        return self.store.get("market", name) or {}


def clean(ticker):
    t = re.sub(r"\s+", "", str(ticker or "")).upper().lstrip("$")
    return t if re.fullmatch(r"\^?[A-Z0-9][A-Z0-9.\-]{0,14}", t) else ""


def page(t):
    return f"{SITE}#/s/{t}"


def quote(b):
    return {"text": b.get("text"), "who": b.get("analyst") or b.get("channel"), "day": b.get("day"), "link": b.get("link")}


def street_of(c):
    st = c.get("street") or {}
    keep = ("consensus", "best_consensus", "price_target", "upside_pct", "smart_score", "next_earnings", "news_sentiment", "insider_score", "hedge_fund_score", "at")
    return {k: st[k] for k in keep if st.get(k) is not None} or None


def view_of(c, full=True):
    """One stock as an agent needs it."""
    out = {"ticker": c["ticker"], "name": c.get("name"), "price": c.get("price"), "currency": c.get("currency"), "as_of": c.get("as_of"),
           "change_pct_day": c.get("change_pct_day"), "change_pct_month": c.get("change_pct_month"),
           "experts_view": WORD.get(c.get("signal"), "No view yet"), "confidence_pct": c.get("confidence_pct"),
           "calls_30_days": {k: (c.get("calls") or {}).get(k, 0) for k in ("bullish", "bearish", "neutral", "mixed")},
           "top_rated_experts": c.get("top_view"), "wall_street": street_of(c), "days_to_earnings": c.get("days_to_earnings"),
           "econova_page": page(c["ticker"])}
    if not full:
        return out
    out.update({
        "in_short": c.get("story"),
        "facts": [f.get("text") for f in c.get("factors") or []],
        "who_has_been_right_about_it": [{"expert": e["analyst"], "stars_overall": e.get("stars"), "calls_on_it": e["calls"], "right": e["right"], "scored": e["scored"],
                                         "avg_vs_sp500_pts": e.get("edge"), "latest_view": (e.get("latest") or {}).get("view"), "latest_day": (e.get("latest") or {}).get("day"),
                                         "link": (e.get("latest") or {}).get("link")} for e in (c.get("experts") or [])[:6]],
        "bulls_say": [quote(b) for b in (c.get("bulls") or [])[:3]], "bears_say": [quote(b) for b in (c.get("bears") or [])[:3]],
        "mood_by_month": c.get("trend"), "view_history": [{"day": h["d"], "view": WORD.get(h["s"], h["s"]), "confidence_pct": h.get("c")} for h in c.get("history") or []],
        "valuation": {"pe": c.get("pe"), "low_52w": c.get("low_52w"), "high_52w": c.get("high_52w"), "from_high_pct": c.get("from_high_pct")},
    })
    return out


# ---------------------------------------------------------------- the tools

def make_tools(data):
    def econova_about():
        s, o = data.market("status"), data.market("overview")
        return {"what": "Econova keeps score of what market experts say on finance TV and YouTube, and shows where the ones worth listening to stand on each stock.",
                "updated": s.get("last_run"), "prices_as_of": s.get("prices_as_of"), "stocks_covered": s.get("stocks"),
                "videos_read_30_days": o.get("videos"), "expert_calls_30_days": o.get("calls"), "channels": o.get("channels"),
                "expert_mood_pct_bullish": o.get("mood_pct"), "views": {WORD[k]: v for k, v in (o.get("counts") or {}).items() if k in WORD},
                "site": SITE, "note": "Information, not personal financial advice. Experts are often wrong; that is why Econova scores them."}

    def stock_view(ticker):
        c = data.card(ticker)
        if not c or c.get("unknown"):
            return {"ticker": clean(ticker), "found": False, "note": "Econova does not cover this ticker yet. Members can ask for it on the site."}
        return view_of(c)

    def compare_stocks(tickers):
        if not isinstance(tickers, list) or not tickers:
            raise ValueError("Give a list of tickers, e.g. [\"NVDA\", \"AAPL\"].")
        rows, missing = [], []
        for t in tickers[:25]:
            c = data.card(t)
            (rows.append(view_of(c, full=False)) if c and not c.get("unknown") else missing.append(clean(t) or str(t)))
        order = {"Bearish": 0, "Split": 1, "Bullish": 2, "No view yet": 3}
        rows.sort(key=lambda r: (order.get(r["experts_view"], 4), -(r["confidence_pct"] or 0)))
        return {"stocks": rows, "not_covered": missing}

    def top_experts(limit=15):
        rows = data.market("analysts").get("rows") or []
        return {"experts": [{"expert": a["analyst"], "role": a.get("role"), "stars": a.get("stars"), "rank": a.get("rank"), "of": a.get("of"),
                             "right": a.get("right"), "scored": a.get("scored"), "hit_pct": a.get("hit_pct"), "avg_vs_sp500_pts": a.get("edge"),
                             "calls": a.get("calls"), "talks_about": a.get("stocks")} for a in rows[:max(1, min(int(limit), 60))]],
                "how_scored": "A call is right when the stock then beat the S&P 500 (bullish) or trailed it (bearish). Stars need 3 scored calls."}

    def expert(name):
        rows = data.market("analysts").get("rows") or []
        hit = next((a for a in rows if a["analyst"].lower() == str(name).strip().lower()), None) or \
            next((a for a in rows if str(name).strip().lower() in a["analyst"].lower()), None)
        if not hit:
            return {"found": False, "experts": [a["analyst"] for a in rows[:30]]}
        return {"expert": hit["analyst"], "role": hit.get("role"), "stars": hit.get("stars"), "rank": hit.get("rank"), "of": hit.get("of"),
                "right": hit.get("right"), "scored": hit.get("scored"), "hit_pct": hit.get("hit_pct"), "avg_vs_sp500_pts": hit.get("edge"),
                "coverage": hit.get("coverage"), "recent_calls": [{k: c.get(k) for k in ("day", "ticker", "view", "action", "reason", "link", "outcome")} for c in hit.get("recent") or []]}

    def ideas(kind="yes"):
        o = data.market("overview")
        kinds = {"bullish": "yes", "bearish": "no", "yes": "yes", "no": "no", "discussed": "discussed", "split": "split", "changed": "changed"}
        k = kinds.get(str(kind).lower())
        if not k:
            raise ValueError("kind is one of: bullish, bearish, discussed, split, changed")
        rows = [(o.get("rows") or {}).get(t) for t in (o.get("lists") or {}).get(k) or []]
        return {"list": kind, "stocks": [{"ticker": r["ticker"], "name": r.get("name"), "experts_view": WORD.get(r.get("signal")), "confidence_pct": r.get("confidence_pct"),
                                          "calls": r.get("calls"), "wall_street": (r.get("street") or {}).get("consensus"), "econova_page": page(r["ticker"])} for r in rows if r]}

    def track_record():
        r = data.market("record")
        rp, lv = r.get("replay") or {}, r.get("live") or {}
        return {"replay": {k: rp.get(k) for k in ("yes", "no", "all", "from", "to", "horizon")}, "ten_thousand": rp.get("growth"),
                "live": {k: lv.get(k) for k in ("since", "yes", "no", "judged", "waiting")}, "all_calls": r.get("calls"), "shows": (r.get("shows") or [])[:10],
                "method": "Replay: the signal from the video calls known at each weekly check (no hindsight), judged on the next 63 market days (about three months) against the S&P 500. "
                          "Small samples swing a lot; past results do not promise future ones."}

    def market_odds():
        o = data.market("odds")
        return o or {"note": "No prediction-market odds read yet."}

    def market_overview():
        o = data.market("overview")
        return {"date": o.get("date"), "sp500": o.get("sp500"), "expert_mood_pct_bullish": o.get("mood_pct"), "themes": o.get("themes"),
                "views": {WORD[k]: v for k, v in (o.get("counts") or {}).items() if k in WORD}, "fresh_bullish_calls_from_top_experts": o.get("top_calls")}

    T = lambda fn, desc, props=None, req=(): {"fn": fn, "spec": {"name": fn.__name__, "description": desc, "annotations": {"readOnlyHint": True},
                                                                 "inputSchema": {"type": "object", "properties": props or {}, "required": list(req)}}}
    tools = [
        T(econova_about, "What Econova is, how fresh its data is, and the overall expert mood. Call this first."),
        T(stock_view, "Everything Econova knows about one stock: where the experts stand (Bullish, Split or Bearish, with confidence), who has been right about it, "
          "what bulls and bears said with links to the moment in the video, Wall Street's view, upcoming results and a plain-words summary.",
          {"ticker": {"type": "string", "description": "A US ticker, e.g. NVDA"}}, ["ticker"]),
        T(compare_stocks, "The experts' view on several stocks at once, most bearish first: use it for a portfolio or watchlist review.",
          {"tickers": {"type": "array", "items": {"type": "string"}, "description": "Up to 25 tickers"}}, ["tickers"]),
        T(top_experts, "The experts ranked by how their calls on air turned out against the S&P 500.",
          {"limit": {"type": "integer", "default": 15, "minimum": 1, "maximum": 60}}),
        T(expert, "One expert's record: rank, how often right, the stocks they cover with their record on each, and their latest calls.",
          {"name": {"type": "string", "description": "The expert's name, or part of it"}}, ["name"]),
        T(ideas, "Stocks beyond a list: where the experts are most bullish or bearish, the most discussed, where they are split, or whose view just changed.",
          {"kind": {"type": "string", "enum": ["bullish", "bearish", "discussed", "split", "changed"], "default": "bullish"}}),
        T(track_record, "How Econova's own signal has done: the replay and the live record against the S&P 500, what $10,000 would have become, and which shows' guests are right most often."),
        T(market_odds, "What the money says: prediction-market odds (Kalshi) on the Fed's next decision, inflation, jobs and a recession."),
        T(market_overview, "Today's market: the S&P 500, the experts' overall mood, the day's themes and fresh bullish calls from the best-rated experts."),
    ]
    return {t["spec"]["name"]: t for t in tools}


PROMPTS = {
    "portfolio-review": ("Review my holdings against what the experts say", [],
                         "Get my holdings (from my brokerage tools if you have them, or ask me). Then use Econova's compare_stocks with all the tickers, "
                         "and stock_view for any that are Bearish or where the experts and Wall Street disagree. Give me one screen: each holding, where the "
                         "experts stand and how good their record is, anything coming up (results), and what changed. Show both sides. Do not place or "
                         "suggest any order; I will decide."),
    "stock-brief": ("Brief me on one stock", [{"name": "ticker", "description": "A ticker, e.g. NVDA", "required": True}],
                    "Use Econova's stock_view for {ticker}. Tell me where the experts stand, who has been right about it before, the bull and bear case "
                    "with links, Wall Street's view, and what could move it soon. No recommendation."),
}


# ---------------------------------------------------------------- the protocol

class Server:
    def __init__(self, store):
        self.tools = make_tools(Data(store))

    def call(self, name, arguments):
        if name not in self.tools:
            return {"content": [{"type": "text", "text": f"There is no tool called {name}."}], "isError": True}
        try:
            body = json.dumps(self.tools[name]["fn"](**(arguments or {})), ensure_ascii=False, indent=1, default=str)
            if len(body) > MAX_CHARS:
                body = body[:MAX_CHARS] + "\n... (cut short)"
            return {"content": [{"type": "text", "text": body}], "isError": False}
        except (ValueError, TypeError) as err:
            return {"content": [{"type": "text", "text": str(err)}], "isError": True}
        except Exception as err:
            return {"content": [{"type": "text", "text": f"Econova could not do that: {type(err).__name__}: {err}"}], "isError": True}

    def handle(self, msg):
        """The reply to one message, or None for a notification."""
        method, params, mid = msg.get("method"), msg.get("params") or {}, msg.get("id")
        if mid is None:
            return None
        ok = lambda result: {"jsonrpc": "2.0", "id": mid, "result": result}
        if method == "initialize":
            asked = params.get("protocolVersion")
            return ok({"protocolVersion": asked if asked in PROTOCOLS else PROTOCOLS[1], "capabilities": {"tools": {}, "prompts": {}},
                       "serverInfo": {"name": NAME, "title": "Econova", "version": VERSION}, "instructions": INSTRUCTIONS})
        if method == "ping":
            return ok({})
        if method == "tools/list":
            return ok({"tools": [t["spec"] for t in self.tools.values()]})
        if method == "tools/call":
            return ok(self.call(params.get("name"), params.get("arguments")))
        if method == "prompts/list":
            return ok({"prompts": [{"name": n, "description": d, "arguments": a} for n, (d, a, _) in PROMPTS.items()]})
        if method == "prompts/get":
            if params.get("name") not in PROMPTS:
                return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32602, "message": "Unknown prompt"}}
            d, _, body = PROMPTS[params["name"]]
            filled = re.sub(r"\{(\w+)\}", lambda m: str((params.get("arguments") or {}).get(m.group(1)) or m.group(0)), body)
            return ok({"description": d, "messages": [{"role": "user", "content": {"type": "text", "text": filled}}]})
        return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32601, "message": f"Method not found: {method}"}}

    def serve(self, stdin, stdout):
        for line in stdin:
            line = line.strip()
            if not line:
                continue
            try:
                msg = json.loads(line)
            except ValueError:
                reply = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
            else:
                reply = self.handle(msg) if isinstance(msg, dict) else {"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Invalid request"}}
            if reply is not None:
                stdout.write(json.dumps(reply, ensure_ascii=False).encode("utf-8") + b"\n")
                stdout.flush()


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    out = sys.stdout.buffer   # the protocol owns standard output
    sys.stdout = sys.stderr
    if "--list" in argv:
        for t in make_tools(Data(None)).values():
            print(f"{t['spec']['name']}: {t['spec']['description']}", file=sys.stderr)
        return
    from cloud.engine.store import FirestoreStore
    Server(FirestoreStore()).serve(sys.stdin.buffer, out)
