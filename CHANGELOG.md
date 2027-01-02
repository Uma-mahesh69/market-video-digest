# Changes

What changed in Econova, newest first. (Entries before 26 November are about the earlier desktop version, Market Digest.)

## Unreleased: the data pipeline (31 Dec 2026)

- **Fixed: Wall Street's ratings had stopped updating for most stocks.** Names TipRanks does not know stayed at the
  front of the queue and filled every batch. They are now left for 30 days.
- **Older videos are read**, a few a day, back to a year (needs the new `YOUTUBE_API_KEY` secret), so records and "if you
  had followed the experts" have history instead of starting in December.
- **Named Wall Street analysts' ratings** are collected for the team preview, counted only from the day first read.
- Wall Street's consensus is saved with its date each day it is read.
- Stocks named only by older calls now get prices, so those calls can still be judged.
- Gap (GPS → GAP) and Victoria's Secret (VSCO → VSXY) use their new tickers. A video refused three times is given up on.
- The status page shows how far back past videos have been read.

## Unreleased: why a stock moved, company health, and an advice preview for the team (29 Dec 2026)

- **Why did it move?** For moves of 2% or more: the market, similar companies or a company filing, with a link; or
  "no clear reason".
- **Is the company healthy?** Sales, profit and debt, from the companies' own filings to the SEC (new data source).
- **Advice, closed to members.** "Consider buying more / Keep it / Consider selling some", with reasons, only for
  accounts marked `advice: true`. Every view is recorded and checked after three months. How often it is right is not
  known yet.
- `cloud/tools/backtest.py` replays the price and company checks over past years. **First result, 2021 to 2026: they
  did no better than picking any large company.** The advice card says so.
- **Recommendations page** (preview): every view at a glance, with how we decide in outline.
- **If you had followed the experts** (preview): what $10,000 would have become over 1, 3, 6 and 12 months, beside the
  S&P 500, for all experts, the top 10 as of the start, or the ones you follow.
- **No screen shows weights or formulas any more**, and the engine no longer sends them to the browser.
- Emails now say Positive, Mixed, Negative.
- New optional secret `SEC_CONTACT`; new database rules for `advice` and `config`.

## Unreleased: the website is rebuilt around a one-minute brief (29 Dec 2026)

The structure only; the engine and its data are unchanged.

- **Today** replaces Home: one sentence (how many of your stocks need a look), your money drawn as a bar, and one plain
  entry per stock: what happened, why it matters to you, the source. If nothing happened, it says so.
- **Five doors in the menu**: Today, My stocks, Check a stock, My portfolio, More. Ideas, experts, track record, practice,
  time machine and calendar are all still there, under More.
- **The stock page and the portfolio answer plain questions first**; numbers and formulas are folded.
- **Plain words**: Positive, Mixed, Negative instead of Bullish, Split, Bearish. The emails still use the old words.
- Removed: the line that nudged members towards stocks the experts like but they do not own.
- Fixed: panels on Home touching each other, the misplaced footer, the "2" shown on an open section.

## Unreleased: members are added in Firestore, not in a GitHub secret (22 Dec 2026)

- Access to the private beta is now the `members` collection in Firestore (one document per address). Adding or
  removing someone takes effect at once, in the Firebase console, with no workflow run.
- The `BETA_MEMBERS` secret is no longer read. The current members stay as they are; you can delete the secret.

## Unreleased: wording that claims only what is true (18 Dec 2026)

- "Confidence" is now shown as **strength**, with a note that it is not the chance of being right.
- No page says Econova hears every call; it reads a selection of videos from a few channels.
- The claim that no one else keeps score of video calls is removed: others do.
- The product document names the decided first customer (US self-directed investors).

## Unreleased: only real opinions count as calls (18 Dec 2026)

- **A call is now a named analyst, investor or host giving their own view.** News, price moves, reported firm
  ratings, passing mentions, journalists, executives, officials and news outlets are left out. A check of 17 calls
  against the videos had found 9 that were not opinions.
- **Calls read before this change are shown as "not scored"** and never count towards an expert's record, so the first
  expert ratings arrive about three months after the change goes live, not after the first videos were read.
- Not yet measured: how accurate the new labelling is on live videos (issue #18).

## Unreleased: Econova 1.2, simpler and long-term (12 Dec 2026)

From the review with Anil (6 Dec): keep it simple for the member, judge calls on the long term only, fix the
confusing figures and the odd placements.

- **Long-term judging.** A call is judged once about three months (63 market days) have passed, from the close after
  the call to the latest close (at most a year), against the S&P 500 over the same days. Experts' stars and "who has
  been right" use a year of calls; Econova's own track record judges each signal on the three months after. Videos
  are kept 400 days so calls reach their one-year result. `cards.METHOD` is 3, so the change is not reported as a
  change of view.
- **Figures that read one way.** Every track-record figure means "above zero is right"; the Bearish line no longer says
  "below zero means right" (it was the confusing +5.4 pts in the demo).
- **Home leads with your stocks.** One summary line, a first-visit guide to the three marks, big moves, four tiles,
  up to four things worth a look, then the table. Prediction-market odds moved to the calendar; the tools are one
  "Try" card.
- **The stock page answers first.** One verdict card (view, confidence, one sentence, the facts behind it), the chart,
  both sides, who has been right and Wall Street; everything else is folded with a one-line summary. About 430 words
  on screen instead of 1,750.
- **Five places in the menu:** My stocks, Ideas, Experts, Track record and a new **Tools** page (time machine,
  portfolio analysis, practice portfolio, calendar).
- **Why Econova**, on the front page and in How it works: what Google Finance, TipRanks and AI assistants answer, and
  the one thing they do not. The channels watched are named.
- One line of small print at the foot of each page instead of a disclaimer on every card.
- A call too young to judge says on which day it will be judged.


- **My stocks, Performance view:** 1D, WTD, 1M, 3M, YTD, 12M, RSI (14 day), P/E (trailing) and market cap, sortable.
  Price changes and RSI are worked out from the daily closes; P/E and market cap come from TipRanks, so they fill in as
  ratings are refreshed. Forward P/E is not included: the current sources do not provide it.
- **Time machine** (`#/whatif`): what pretend money put into any stock years ago would be worth today. Once or every
  month, in dollars or rupees, up to six stocks side by side and together, against the S&P 500, dividends reinvested
  or not. Shows the return per year, the worst fall on the way, a month-by-month chart, and what history says about
  holding it for 1, 3, 5 and 10 years. Built on month-end prices since each stock listed (`history/{ticker}`, fetched
  weekly by the engine).
- **The long run** on every stock page: returns per year vs the S&P 500, worst fall of five years, volatility and
  beta, year by year, dividends on $10,000.
- **How this view was worked out** on every stock page: the pipeline from calls to the view, a number line from −1
  to +1 with the experts, Wall Street and the price patterns, each expert's vote with its fade and record weight, and
  the score and confidence formulas with the stock's own numbers (the card now carries `workings`).
- **What the price says**: trend against the 50- and 200-day averages with golden and death crosses, 12-to-1-month
  momentum against the S&P 500, z-score, RSI and turbulence (`app/patterns.py`). A separate lens, not counted.
- **Portfolio analysis** (`#/portfolio`), worked out in the browser: share of risk against share of money,
  correlation heatmap, risk against return, beta, 1-day-in-20 loss, monthly range, effective number of stocks, and the
  steadiest (minimum-variance) mix of the same stocks.
- **Portfolio health** adds how a 10% market fall has tended to hit your holdings, their yearly dividends, and a link
  to replay your mix over five years. A Time machine card on Home.

## Econova 1.1: the box-score design (1 Dec 2026)

A full visual redesign, written down as a design system ([docs/design/DESIGN.md](docs/design/DESIGN.md)).

- **The idea:** a box score for market experts. Quiet panels and tables; the loud thing is the scoreboard numeral:
  views, confidence, hit rates and prices set large in IBM Plex Sans at its condensed width.
- **Type:** IBM Plex Sans (variable, self-hosted) replaces Inter; tabular figures everywhere; sentence case, no
  all-caps labels.
- **Colour:** a cool green-grey canvas, slate ink, navy for action; green, red and amber only ever mean Bullish,
  Bearish and Split. Dark mode retuned.
- **Components:** the view is a square mark and the word (no filled pills); calls show ▲ / ▼; confidence is a big
  figure with ten segments; stat tiles join into one box-score line; panels lose their shadows; radii by role.
- **Front page:** a scorecard of experts ranked by how often they were right (invented example names) replaces the
  feature list; "What members get" is its own section.
- **New mark:** an E made of three ranked bars, a leaderboard. New icons and link preview.
- Home: the track record and practice cards move under "For you today", so the two columns stay even.
- A Claude Code skill (`.claude/skills/econova-design`) points to the design system.

## Econova 1.0: ready for members (30 Nov 2026)

The first complete release of the private beta, organised as a product.

- **For AI agents**: a read-only MCP server (`python -m cloud.agent`) with nine tools: a stock's evidence, a
  portfolio review, experts, ideas, the track record, odds. A member's own trading agent (Robinhood Agents, Public's
  MCP) can read Econova; the member decides; Econova never trades. Team preview now; hosted for members next.
- **Ask for an invitation**: strangers who sign in can ask for a place in the beta (once, in their own name). The
  engine emails new requests to the team; the front page says how.
- **Getting started**: a six-step checklist on Home for new members (stocks, shares, follow an expert, practice,
  track record, emails).
- **Knowing whether it works**: the status page now shows members active today, this week and this month, how many
  follow experts or practise, and invitation requests.
- Fixes: the practice page showed the word "null"; rounding dust showed as a red "-0.0%"; "Analyst mood" is now
  "Expert mood" like everywhere else.
- **Documentation, reorganised** ([docs/README.md](docs/README.md)): product (strategy, roadmap, explorations, launch
  readiness), guides (members, admin, AI agents), engineering (architecture with diagrams, methodology, agent server,
  data sources, security and privacy, testing), operations (deploy, runbook). The desktop version's docs moved to
  `docs/legacy/`. New screenshots.
- Tests: 195 unit tests (the agent server included); the browser test (84 checks).

## Econova: the mentor's list (27 Nov 2026)

What we found for each item is in [docs/product/EXPLORATIONS.md](docs/product/EXPLORATIONS.md).

- **Before you decide** (stock page): six questions an investor would ask, each answered from the stock's own data:
  what the experts say, whether they have been right about it, whether Wall Street agrees, how the price has moved,
  what could move it soon, and how much of your money it is. Evidence, never advice.
- **Practice portfolio**: $10,000 of pretend money at real prices, saved with the account. Buy and sell, see the
  result against the S&P 500 and the experts' view on each holding; a warning when one stock is too big a part.
- **What $10,000 would have become** (Track record and Home): following the Bullish picks month by month, next to the
  S&P 500.
- **What the money says**: prediction-market odds from Kalshi (regulated by the CFTC) on the Fed's next decision,
  inflation, jobs and a recession, read once a day. Home and Calendar.
- Trading APIs were looked at and left out for now: Robinhood has no official stock API, Public.com's is for
  personal use only, and placing trades would need a broker's licence.
- A manual test plan for real devices: [docs/engineering/TESTING.md](docs/engineering/TESTING.md).
- Tests: 188 unit tests; the browser test (82 checks).

## Econova: the product takes shape (26 Nov 2026)

The product is now called **Econova**, and what it is for is written down in [docs/product/PRODUCT.md](docs/product/PRODUCT.md):
it keeps score of what market experts say on TV and YouTube, and tells members where the ones worth listening to
stand on their stocks.

- **Track record** (new page): Econova grades its own signal. The replay works out the signal at a check every week
  over the months of videos already read (video calls only, no hindsight) and judges each Bullish and Bearish pick
  on the month after, against the S&P 500. The live record follows each real signal from the day it was given. Home
  shows the headline; misses are listed next to hits.
- **Shows scorecard**: every channel's calls scored like the analysts', so members can see whose guests are right
  most often (Experts page and Track record).
- **Follow an expert**: a Follow button on each analyst's page. Their new calls, on any stock, show on Home and in
  the daily email; "only when something changes" now includes them. Before you follow anyone, Home suggests the
  best-rated few.
- **Feedback box**: "Send feedback" in the side menu and on Account. Members' notes are emailed to the team's
  mailbox (the sending address, or `FEEDBACK_TO`) by the next engine run, then removed from the database.
- **Wording that describes, not instructs**: the signal reads **Bullish / Split / Bearish** (where the experts
  stand) instead of Yes / No / Wait (an instruction to the reader, which in India could read as investment advice).
  "Should I invest?" is now "Where the experts stand". Emails, help and terms follow.
- **Google Finance link** on every stock page, for the live price, news and full chart.
- **Who has been right about this stock** (stock page): every expert who called it in the last four months, ranked
  by how their calls on that stock turned out, next to their overall stars. Plus **what the top-rated experts say**
  (3.5 stars and up) and **expert mood by month**. Ideas taken from TipRanks' forecast page, built from our own calls.
- **Upgraded / Downgraded / Reiterated / New** on every call, against the same expert's call before it.
- **An expert's page**: their rank among rated experts, and every stock they cover with their record on each.
- The name Econova everywhere members see it: the site, the emails, the browser tab, the installed app.
- Fixed: Home showed the word "null" under the date on a day none of your stocks moved 4% or more.
- Tests: 182 unit tests; the browser test (74 checks) covers the track record, following, the shows, feedback and
  the new security rules (feedback can be sent but never read back; follows are capped at 50).

## Cloud version: private beta (22 Nov 2026)

- **Invitation only.** Only the Google addresses in the `BETA_MEMBERS` secret can use the site. The database rules
  check the members list on every read and write, so anyone else who signs in reads nothing and saves nothing, and
  sees a plain "invitation-only" page. Signed-out visitors no longer see any live data: the front page says it is a
  private beta and shows what members get instead of today's signals.
- The list is a secret, not a file, because the repository is public. Each engine run copies it into Firestore;
  taking someone off removes their access on that run, and a broken secret changes nothing.
- Only members get emails and have their stocks covered.
- Tests: 168 unit tests; the browser test (60 checks) now covers a stranger, a member, and someone taken off the list.

## Cloud version: what happened, in plain words (21 Nov 2026)

Ideas taken from Google Finance, made from our own data:

- **"In short" on every stock page**: one paragraph saying where the analysts stand and why (supporting facts first,
  what goes against them after "though"), how the price moved, the bull and the bear case in the analysts' words,
  and what is coming (earnings). Written by the engine from the card, so it never disagrees with the numbers.
- **The day's big moves first**: Home opens with "NVDA fell 14.0% on Friday · analysts say WAIT", one click from what
  the analysts say. The daily email says it too.
- **Your stocks always in view**: the side menu lists them with their signal and the day's move.
- **Prices a day late, fixed**: a stock fetched before the close was out (Friday's close missing on Saturday morning)
  was not asked again that day, so NVDA's 14% fall did not show. A stock now counts as up to date only once it has
  the latest finished trading day. And every stock in the engine's list gets its price, not only the first 80.

## Cloud version: trust and polish (21 Nov 2026)

- **Signals you can believe.** One vote an analyst (their latest call), recent calls count most, Wall Street's
  usual Buy is no longer a Yes by itself, and confidence follows how one-sided the views are. Before, NVDA showed
  YES at 87% on 32 bullish and 26 bearish calls; it is now a Wait. Clearly bullish stocks keep their high confidence.
- **Dividend yields fixed.** TipRanks gives them in percent already; they were multiplied by 100 again (NVDA showed 34.5%).
- **A new front page**: live numbers (videos read, calls, analysts), one real stock with everything behind its signal,
  how it works, and why the signal can be checked. The example now has the market card too.
- **Look**: the Inter typeface (named before but never loaded), lighter headings, a share image and app icons for
  phones, and no "New" tag beside every analyst not yet rated.
- **Emails**: each stock links to its page, and the inbox preview line says what changed.

## Cloud version (in `cloud/`)

- **A hosted product**: customers open a website, sign in with Google, pick their stocks (a starter list, search, or
  paste) and see their dashboard. No install, no keys, no settings.
- **One shared engine** reads the videos once for everyone (Gemini watches the YouTube link), fetches prices and
  TipRanks ratings within the free allowance, and writes a card for each stock.
- **Pages**: My stocks (signals, "For you today", portfolio value), a stock page (price chart with analyst calls
  marked, signal and its history, Wall Street's rating, target and Smart Score, key numbers, bulls and bears, every
  call with its result), Ideas, Analysts with ratings, Calendar, Account.
- **Emails** from one address to the address signed in with: a daily brief (every weekday, or only when a signal
  changes) and a weekly summary.
- Free tiers only: Firebase (hosting, sign-in, database) and GitHub Actions.

## 1.4.0 (first release)

- **Your own Google Finance data.** "Connect Google" keeps your stocks in a Google Sheet in your own Drive, priced
  live by Google Finance. Edit it in Google Sheets (on your phone too) or in Market Digest; both stay the same.
  Market Digest can see only that one file. No server: your computer talks to Google directly.
- **A check-up of every stock you own or watch**, on the new Overview page: are the analysts positive, mixed or
  cautious, and why, in plain words (points for and against, whose calls have been good, Wall Street's rating, the
  price), what to watch (earnings, disagreements), and notes on your portfolio as a whole (too much in one stock).
- The Overview is the first page; the old home page is now **Digests**. A glossary explains the terms.
- Import your stocks from an existing tracker (CSV or Excel), with the price you paid, to see your gain.
- **The Overview is a table, like a Google Finance watchlist**: for each of your stocks, **Invest? Yes / No / Wait**,
  a **confidence** percentage, the analysts' calls, Wall Street's rating and target, a price chart and the 52-week
  range. Click a stock for its key numbers and the facts behind the signal. Tabs: Ideas, Analysts, Calendar & videos.
  Far less text. The weekly digest and Claude's `my_stocks` carry the same signal.
- **Simpler first run**, about two minutes: **Get my free key** and **Paste my key** (checked by itself), then
  paste your stocks straight from google.com/finance; three popular channels are already chosen. No links, no other keys.
- On a Mac with no Python, the installer sets up a private copy by itself.
- Google Finance without signing in (Settings > Extras): copy the Market Digest template sheet, publish it, paste its link; your shares stay in the app.
- The weekly digest starts with your stocks' check-up; Claude gets a `my_stocks` tool.

## 1.3.0

- **Dashboard**: a Dashboard page in Market Digest that fills itself from your own digests: what matters now, the
  stocks the analysts talked about (and which way they lean), how their calls did against the S&P 500, each
  analyst's record, your holdings by weight, the mood day by day, and what is coming up. 7, 30 or 90 days.
- **Weekly and monthly digests** on top of the daily one (Saturdays, and the 1st of the month): the period's
  most-discussed stocks, how the calls did, the analysts' records and what to watch next.
- **Your stocks in the app**: type your watchlist, and the shares you own if you like. Prices are fetched by your
  computer, with no Google Sheet and no account. Share counts never leave your computer.
- **Email with only your address**: confirm it with a 6-digit code and the Market Digest email service sends your
  digests. No Gmail app password needed (your own Gmail still works if you prefer).
- Claude gets a `market_overview` tool with the dashboard's numbers.

## 1.2.0

- Three-step setup, no terminal questions, no email needed (a notice on screen and the digest opens in the browser).
- No console window; a Quit button; one-click updates.
- Connect to Claude: tools that read your digest on your computer.

## 1.1.0

- Market Digest app: settings in the browser with a Test button for each, a home page that shows whether the digest
  ran. Analysts to follow; leave out videos not about markets.

## 1.0.0

- The daily digest by email, the chat, the JSON files for the Econova hub, Google Finance prices, TipRanks, Mac support.
