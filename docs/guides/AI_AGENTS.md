# Using Econova with an AI trading agent

For the team today, and for members once the hosted version is live. How Econova fits next to the agent features of
Robinhood and Public.com. The technical side is in [../engineering/AGENT_SERVER.md](../engineering/AGENT_SERVER.md).

## The idea in one picture

```mermaid
sequenceDiagram
  actor M as Member
  participant A as AI agent (Claude, ChatGPT)
  participant E as Econova (read-only)
  participant B as Brokerage (Robinhood / Public)
  M->>A: "Review my portfolio"
  A->>B: get positions
  B-->>A: AAPL, NVDA, KO...
  A->>E: compare_stocks([AAPL, NVDA, KO])
  E-->>A: experts' views, records, Wall Street, results dates
  A-->>M: evidence, both sides, links. "What would you like to do?"
  M->>A: "Sell 5 AAPL"
  A->>B: preflight, then place the order (with the brokerage's own approval step)
```

Econova never trades, never sees the brokerage account and never tells the agent what to buy. Its instructions tell
the agent to wait for the member's explicit instruction for every order.

## Try it now (team)

1. Connect Claude (Desktop or Code) to Econova as a local MCP server: see
   [AGENT_SERVER.md](../engineering/AGENT_SERVER.md#running-it-today-the-team).
2. Optionally connect your **own** brokerage too: Public's hosted MCP (`https://mcp.public.com/mcp`, sign in with your
   Public account) or Robinhood's MCP Trading (in the Robinhood app, with a dedicated account and trade approvals on).
   Both are for your personal use only.
3. Ask: *"Use Econova's portfolio-review prompt"*, or *"What does Econova say about NVDA, and who has been right
   about it?"*

## Good questions to ask the agent

- "Which of my holdings are the experts bearish on, and how good are those experts' records?"
- "Who has been right about Tesla this year, and what are they saying now?"
- "How has Econova's own signal done, and what would $10,000 have become?"
- "What are the prediction markets saying about the next Fed decision?"

## Rules we keep

- Read-only. Information, not advice. Both sides, with records and links.
- No member's brokerage data comes to Econova.
- Trading stays between the member, their agent and their brokerage, under the brokerage's own terms and approvals.
