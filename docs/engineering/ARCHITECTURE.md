# Architecture

How Econova is built, for an engineer joining the team. Diagrams are Mermaid (GitHub draws them).

## In one paragraph

A **static web app** (Firebase Hosting) talks straight to **Firestore**, guarded by **security rules**. All the heavy
work is done by one shared **engine**, a Python program that GitHub Actions runs every hour: it reads new finance
videos once for everyone (Gemini), fetches prices and Wall Street ratings, scores every expert call, and writes one
small "card" per stock plus a few market pages. Members' own data (their list, follows, practice portfolio) lives in
their own user document, and their portfolio maths happens in their browser. There is no application server: the
cost grows with the number of channels read, not the number of members.

## The system

```mermaid
flowchart LR
  subgraph Sources
    YT[YouTube channels<br/>uploads feeds]
    YF[Yahoo Finance / Stooq<br/>daily closes]
    TR[TipRanks MCP<br/>ratings, targets]
    KA[Kalshi<br/>prediction-market odds]
  end
  subgraph Engine["Engine (GitHub Actions, hourly)"]
    V[videos.py<br/>Gemini reads each video once]
    P[prices.py]
    S[street.py]
    C[cards.py + insights.py<br/>signal, records, story]
    R[record.py<br/>track record, backtest]
    O[odds.py]
    M[mail.py<br/>emails, feedback, waitlist]
    A[access.py<br/>members list]
  end
  subgraph Firebase
    FS[(Firestore)]
    AU[Auth<br/>Google sign-in]
    HO[Hosting<br/>static web app]
  end
  SEC[[GitHub secrets<br/>keys]]
  YT --> V --> C
  YF --> P --> C
  TR --> S --> C
  C --> R
  KA --> O
  SEC --> A
  C & R & O & A --> FS
  FS --> M --> MAIL[Members' inboxes<br/>team inbox]
  HO --> B[Member's browser]
  AU --> B
  B <--> FS
  AG[AI agents<br/>cloud/agent MCP server] -. read only .-> FS
```

## One engine run

Every hour at :07. Each step does only what is new; a step that fails is logged and the rest still runs.

```mermaid
flowchart TD
  start([GitHub Actions: hourly, or Run workflow]) --> notes[Load notes cache<br/>.engine-cache, else Firestore]
  notes --> vids{New videos on the channels?}
  vids -- yes --> gem[Gemini reads each once<br/>calls: who, stock, view, reason, moment] --> save[Save notes]
  vids -- no --> old
  save --> old[Older videos, a few a day,<br/>newest first, up to a year back]
  old --> mem[Read members list<br/>from Firestore]
  mem --> users[Once a day: read users<br/>members only; activity counts]
  users --> uni[The universe: members' stocks, requests,<br/>base list, packs, stocks called in videos]
  uni --> px[Prices: latest close per stock]
  px --> tr[TipRanks: a batch of consensus and one stock's<br/>named analysts a weekday, within 50 calls a month]
  tr --> build[Build: a card per stock, market pages,<br/>analysts, record, public demo]
  build --> write[Write only what changed]
  write --> mail{Email hour, 02:00 UTC?}
  mail -- yes --> send[Daily brief; weekly on Saturday]
  mail -- no --> odds
  send --> odds[Once a day: Kalshi odds]
  odds --> fb[Forward feedback and invitation requests]
  fb --> status[Write status: last run, errors, members active]
```

## What a member does

```mermaid
flowchart TD
  visit([Opens econova-digest.web.app]) --> land[Front page]
  land --> signin[Sign in with Google]
  signin --> member{On the members list?}
  member -- no --> invite[Invitation-only page] --> ask[Ask for an invitation] --> waitlist[(waitlist)]
  member -- yes --> first{First visit?}
  first -- yes --> welcome[Pick stocks: starter packs, search, paste a watchlist]
  first -- no --> home
  welcome --> home[Today: which of my stocks need a look, and why]
  home --> stock[Stock page: four plain questions,<br/>both sides, chart with calls, detail folded]
  home --> experts[Experts: rankings, shows, follow]
  home --> record[Track record: replay, $10,000, live]
  home --> practice[Practice portfolio: $10,000 pretend]
  home --> account[Account: emails, data, feedback]
  stock --> practice
```

## Code map

| Path | What it is |
|---|---|
| `cloud/web/` | The web app: `index.html`, `styles.css`, `js/app.js` (front page, frame, Today, My stocks, Check a stock, stock page), `js/brief.js` (which stocks need a look and the words used, tested by `cloud/tests/brief.test.mjs`), `js/brief-views.js` (how the brief is drawn), `js/advice.js`, `js/follow.js` and `js/advice-views.js` (the team preview), `js/pages.js` (every other page), `js/data.js` (sign-in, Firestore, the practice portfolio), `js/ui.js` (formatting, icons, charts), `js/whatif.js` (the time machine's arithmetic, tested by `cloud/tests/whatif.test.mjs`), `js/portfolio-math.js` (portfolio mathematics, in the browser; `cloud/tests/portfolio.test.mjs`), `js/insight-views.js` (the working behind a view, price patterns, the portfolio analysis page). No build step. |
| `cloud/engine/` | The engine: `run.py` (the order above), `videos.py`, `backfill.py` (older videos), `ratings.py` (named analysts' ratings, team preview), `cards.py`, `record.py`, `odds.py`, `street.py`, `longrun.py` (month-end history), `sec.py` (company filings), `brain.py` (why it moved, company health), `advice.py` and `follow.py` (team preview), `mail.py`, `access.py`, `store.py` (Firestore or memory). |
| `cloud/agent/` | The read-only MCP server for AI agents ([AGENT_SERVER.md](AGENT_SERVER.md)). |
| `cloud/firestore.rules` | Who may read and write what ([SECURITY_PRIVACY.md](SECURITY_PRIVACY.md)). |
| `cloud/sources.json` | Channels, named analysts, limits, email hours, base tickers, starter packs. |
| `cloud/tools/` | `demo_data.py` (invented data for tests), `backtest.py` (the advice checks on past years), `make_symbols.py` (the search list), `check.py` (connection check). |
| `cloud/tests/` | `e2e.cjs` (the whole product in a browser, against emulators), `live.cjs` (the live site). |
| `app/` | Shared modules the engine imports: `insights.py` (scoring, the signal and its working), `patterns.py` (price patterns), `history.py` (month-end history), `prices.py`, `tipranks.py`, `digest.py` (Gemini). The rest of `app/` is the retired desktop version. |
| `tests/` | Unit tests (`python -m pytest tests`). |
| `.github/workflows/` | `engine.yml` (hourly), `deploy.yml` (site and rules on merge to master), `tests.yml`, `check.yml`. |

## Data model (Firestore)

| Collection | One document per | Written by | Read by |
|---|---|---|---|
| `stocks/{ticker}` | stock: the card (signal, confidence, story, calls, experts, Wall Street, history) | engine | members |
| `charts/{ticker}` | stock: a year of closes | engine | members |
| `history/{ticker}` | stock (and `SPY`, `INR=X`): month-end prices since it listed, for the time machine and the long run | engine (weekly a stock) | members |
| `street/{month}` | Wall Street's consensus and targets on each day they were read | engine | engine only |
| `ratings/{ticker}` | named analysts' ratings since the stock was first read | engine | engine only |
| `market/{name}` | page: `overview`, `analysts`, `calendar`, `videos`, `meta`, `record`, `odds`, `status` | engine | members |
| `advice/{ticker}`, `advice/_record`, `advice/_follow` | stock: the view, its checks and its history; how past views did; dated opinions and weekly prices for "if you had followed" | engine | the team preview only (see above) |
| `config/advice` | the switch that opens advice to all members | the team, in the Firebase console | members |
| `public/demo` | the example (unused while the beta is closed) | engine | members |
| `members/{email}` | invited address | the team, in the Firebase console | that address only |
| `users/{uid}` | member: `stocks`, `follows`, `paper`, `prefs`, `seen`, ... | that member | that member, engine |
| `requests/{ticker}` | "please cover this stock" | members | engine |
| `waitlist/{uid}` | invitation request | the person asking | that person, engine |
| `feedback/{id}` | a note from the feedback box | members | engine only |
| `videos/{id}` | Gemini's notes on one video | engine | engine only |
| `mail/{uid}`, `engine/state` | what was emailed; the engine's own state | engine | engine only |

## Design choices

- **No server.** Static hosting + Firestore rules + a scheduled job. Nothing to keep running, nothing to scale.
- **Read once, serve everyone.** Each video costs one Gemini read, whatever the number of members.
- **Write only what changed.** Cards carry a fingerprint; an unchanged card is not written, so most runs write little.
- **Members' money never leaves the browser.** Shares and costs are in the member's own document; value, weights
  and gains are worked out on screen. The engine never needs them.
- **Describe to members; advice stays with the team.** The signal says where experts stand (Positive / Mixed /
  Negative), not what to do. Advice is a separate collection, `advice`, that the database rules open only to members
  marked `advice: true`, until `config/advice` has `open: true`. Both are set by hand, after legal clearance for the
  second.
- **Company figures and news come from the SEC** (`sec.py`): free, the companies' own filings. Optional
  `SEC_CONTACT` secret names who is asking.
- **Scored by one rule.** Every call, every expert, every show and Econova's own signal are scored the same way
  ([METHODOLOGY.md](METHODOLOGY.md)).
