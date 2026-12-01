# The Econova MCP server for AI agents

**Why it exists.** Robinhood ("Robinhood Agents", "MCP Trading") and Public.com (a hosted MCP server and a trading
API) now let a person connect their own AI agent (Claude, ChatGPT and others) to their own brokerage account. An agent
that can trade needs evidence it can trust. Econova's evidence (who said what, who has been right, how our own
signal has done) is exactly that. So Econova plugs in as a **read-only data source** next to the brokerage: the agent
reads Econova, the person decides, the brokerage executes. Econova never trades and never sees a brokerage account.
Background: [../product/EXPLORATIONS.md](../product/EXPLORATIONS.md#7-agentic-brokerages-robinhood-agents-and-public).

```mermaid
flowchart LR
  P([Member]) -- asks --> AG[Their AI agent<br/>Claude, ChatGPT...]
  AG -- read-only tools --> EC[Econova MCP server]
  EC --> FS[(Econova data<br/>Firestore)]
  AG -- trading tools, with the member's approval --> BR[Their brokerage<br/>Robinhood / Public MCP]
  AG -- evidence, both sides, links --> P
  P -- explicit yes for each order --> AG
```

## Tools (all read-only)

| Tool | Returns |
|---|---|
| `econova_about` | What Econova is, freshness, coverage, overall mood |
| `stock_view(ticker)` | Experts' view and confidence, who has been right about it, bulls and bears with links, Wall Street, results date, mood by month, view history, "In short" |
| `compare_stocks(tickers)` | Up to 25 stocks at once, most bearish first, and which are not covered: a portfolio review |
| `top_experts(limit)` | The ranking: stars, hit rate, edge |
| `expert(name)` | One expert: rank, record, coverage by stock, latest calls |
| `ideas(kind)` | Most bullish, most bearish, most discussed, split, just changed |
| `track_record()` | Replay, live record, $10,000 backtest, shows |
| `market_odds()` | Kalshi odds: Fed, CPI, jobs, recession |
| `market_overview()` | S&P 500, mood, themes, fresh calls from top experts |

Prompts: `portfolio-review` (holdings from the brokerage, then `compare_stocks`; "do not place or suggest any order")
and `stock-brief`.

The server's instructions tell every agent: describe, never advise; show both sides and records; and **if you can also
trade for this person, never place, change or cancel an order because of what these tools return. Wait for the
person's explicit instruction for each order.**

## Running it (today: the team)

```
pip install -r cloud/requirements.txt
set FIREBASE_SERVICE_ACCOUNT=<the service account JSON>     (or FIRESTORE_EMULATOR_HOST + GCLOUD_PROJECT for local data)
python -m cloud.agent --list                                 (prints the tools)
```

Claude Desktop or Claude Code, as a local (stdio) server:

```json
{ "mcpServers": { "econova": { "command": "python", "args": ["-m", "cloud.agent"], "cwd": "C:/path/to/repo",
  "env": { "FIREBASE_SERVICE_ACCOUNT": "..." } } } }
```

This version reads with the service account, so it is for the team only (testing, demos, our own research).

## Next: the hosted version for members

| Piece | Plan |
|---|---|
| Transport | Streamable HTTP at `https://mcp.econova.../mcp` (Cloud Run or Cloud Functions; needs Firebase's pay-as-you-go plan) |
| Sign-in | OAuth 2.1 with Google through Firebase Auth; the server checks `members/{email}` like the database rules do |
| Access | Members only, read-only, rate-limited per member; no personal data in responses (a member's own list can be added later with their consent) |
| Listing | Submit to Claude's and ChatGPT's connector directories; apply to Robinhood's "Agent Apps" |
| Terms | Information, not advice; the agent's maker and the brokerage carry the trading terms |

Tests: `tests/test_agent.py` (tools on example data, the protocol).
