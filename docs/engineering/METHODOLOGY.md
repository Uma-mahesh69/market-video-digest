# Methodology: how every number is worked out

The rules behind the signal, the records and the track record. Same rules for every stock, expert and member.
Code: `app/insights.py`, `cloud/engine/cards.py`, `cloud/engine/record.py`, `cloud/engine/odds.py`.

## 1. A call

Gemini reads each new video once and lists the remarks on stocks in it: **who** said it, **which stock** (matched to a
US ticker; a company name is never guessed into a ticker), **the view** (bullish, bearish, neutral or mixed), **the
reason**, **the moment** (a link to that second), **what the remark is** (`basis`) and **who the speaker is**
(`speaker_role`).

**A remark is a call only when a named analyst, investor or show host gives their own forward-looking view**
(`basis` is `own`). Left out: price moves and news, a bank's rating being reported, a company merely named (as a
competitor, example or piece of history), and journalists, company executives and officials. A news outlet or channel
is never an expert. Code: `insights.calls_in`.

**Older notes** (read before 18 Dec 2026) carry neither field. Their calls are still listed, marked **not scored**,
never count towards anyone's record, and stop affecting signals as they age past 30 days.

*Why:* a check of 17 randomly chosen recorded calls against the video transcripts found 9 that were not opinions at
all and 2 borderline. A record built on that would rank noise.

## 2. Is a call right?

Calls are judged on the **long term only**. A bullish or bearish call is judged once **63 market days (about three
months)** have passed: from the close on the day of the video to the latest close, or to a year (252 market days) after
the call when it is older than that, against the S&P 500 over the same days. Until then it is "too early" and the
page says on which day it will be judged.

- **Edge** = stock's change − S&P 500's change (for a bearish call, the other way round), in percentage points.
- **Right** = edge > 0: a bullish call beat the market; a bearish call trailed it.

Neutral and mixed calls are not scored.

## 3. An expert's record and stars

Over the last year (`cards.RECORD_DAYS`; videos are kept 400 days): calls, judged calls, **hit rate** (right ÷ judged)
and **average edge**.
**Stars** (0.5 to 5, after 3 scored calls) = 60% hit rate + 40% edge (−10 pts → 0, +10 pts → full), in half stars.
**Rank** is among experts with stars. The same scoring per channel gives the **shows scorecard**, and per stock gives
**who has been right about it**.

## 4. The signal: Bullish, Split or Bearish

1. **The experts in the videos (last 30 days).** Each expert gets **one vote**: their latest call. A neutral or mixed
   latest call withdraws their vote. Each vote fades with age (**half-life 10 days**) and is weighted by the record:
   **1.5×** for a good record (3+ scored, edge > 0, hit ≥ 50%), **0.6×** for a negative edge, else 1×.
   Video lean = (bullish − bearish) ÷ (bullish + bearish) of the weighted votes, from −1 to +1.
2. **Wall Street (TipRanks consensus)** as a number: Strong Buy +0.8, Moderate Buy / Buy +0.25, Hold −0.15,
   Moderate Sell −0.55, Sell −0.65, Strong Sell −1.0. (Most large companies are rated Buy, so a plain Buy is a mild plus.)
3. **Score** = weighted average of the two: the videos weigh min(1, effective calls ÷ 3), Wall Street 0.8.
4. **Signal**: score ≥ +0.3 **Bullish**; ≤ −0.3 **Bearish**; in between **Split**; no view at all, a dash.

**Agree / disagree**: with 2+ calls, both sides leaning clearly (|lean| ≥ 0.25) the same way, or opposite ways.

## 5. Strength (5% to 95%)

Shown to members as **strength**; the code calls it `confidence_pct`. It measures how strongly and widely the views
lean. **It is not the chance of being right**, and no page may present it as that.

- **Conviction** = min(1, |score| ÷ 0.7).
- **Evidence** = 0.5 × min(1, effective calls ÷ 6) + 0.3 (if Wall Street rated it) + 0.2 (if they agree).
- Bullish or Bearish: conviction × (0.45 + 0.55 × evidence), then × (0.8 + 0.4 × hit rate of earlier calls on the
  stock) once 3 are scored, and × 0.7 if the videos and Wall Street disagree.
- Split: 0.9 × evidence × (1 − conviction ÷ 2): how sure we are that views really are divided.

The switch to long-term judging raised `cards.METHOD` to 3, and counting only real opinions (18 Dec 2026) to 4. When the rules change, `cards.METHOD` goes up and each stock's signal history starts afresh, so a change of rules is
never reported as a change of view.

## 6. Econova's track record

- **Replay**: a check every 5 market days over the months of videos already read. At each check the signal is
  worked out from the **video calls of the 30 days before** (same vote rules, no records, no Wall Street: we do not
  have their history, and using today's would be hindsight). Stocks need 2+ bullish or bearish calls. Each pick is
  judged on the next **63 market days** (about three months) against the S&P 500.
- **In the call's favour**: every figure on the page reads the same way, above zero means right. A Bearish pick is
  right when the stock trails the market, so its figure is turned round (`favour` = −excess); no page asks the reader
  to remember that "below zero means right".
- **What $10,000 would have become**: at a check, split equally across that check's Bullish picks, hold 63 market
  days, then move to the first check after that (no overlap). No Bullish pick: cash. No costs or taxes. Next to the
  same $10,000 in the S&P 500.
- **Live**: each real Bullish or Bearish signal since the rules last changed, from the day it was given until it
  changed (or today), judged once it is 63 market days old.

## 7. Other numbers

- **Expert mood**: share of bullish among bullish + bearish calls (30 days).
- **Top-rated experts' view**: latest bullish or bearish call (90 days) of experts with 3.5+ stars.
- **Upgraded / Downgraded / Reiterated / New**: a call against the same expert's previous call on the stock
  (bullish +1, neutral or mixed 0, bearish −1).
- **Prediction-market odds** (Kalshi): the middle of the best bid and ask when the spread is 12 cents or less, else
  the last trade, as a percentage. Soonest open event for the Fed, CPI and jobs; next year for a recession.
- **Practice portfolio**: trades at the latest close; result against the S&P 500 since the start date.

## 8. The long run and the time machine

**Prices.** Month-end prices since each stock listed (Yahoo Finance, fetched weekly a stock): the close adjusted for
splits, and the adjusted close with dividends reinvested. The S&P 500 is the SPY fund with its dividends; rupees are
the INR=X rate. The latest daily close stands in for the running month. Code: `app/history.py`,
`cloud/engine/longrun.py`, `cloud/web/js/whatif.js`.

- **Return per year** over N years = (price now ÷ price N years ago)^(1/N) − 1, dividends reinvested; under a year,
  the plain change. "Since it listed" uses the first month there is; the S&P 500 is shown over the same span when its
  data reaches that far (from 1993).
- **Worst fall** = the deepest drop from a month-end high to a later month-end low, with the month it was back above
  that high (or "not yet"). Month-end prices miss falls within a month, so the true worst was a little deeper.
- **How bumpy** = yearly volatility: the standard deviation of daily log changes over the past year × √252.
  **Beta** = how much the stock has tended to move when the S&P 500 moved 1% (covariance ÷ variance of daily changes,
  past year, 120 shared days at least).
- **Year by year** = the change from one December's close to the next (this year: to the latest close).

**The time machine** replays pretend money: money goes in at the start of a month, which is the close of the month
before (a stock's first month uses its own close), and today's value uses the latest close.

- **Once**: units = amount ÷ price; value = units × price. **Per year** = compound growth, shown from a year on.
- **Every month**: the same amount each month from the start month to this one. **Per year** is the money-weighted
  return (IRR): the steady yearly rate at which those payments would grow to today's value.
- **In rupees**: each payment buys dollars at that month's rate; today's value is converted at today's. The rupee's
  fall against the dollar is reported separately, because it is part of an Indian investor's result.
- **Several stocks**: each line puts the whole amount into one stock; "All together" splits it equally (or by the
  weights in the link, as the Home page's "replay this mix" does) and holds without rebalancing.
- **Worst fall on the way** is measured on the stock's own price from the first purchase, in the investor's
  currency, so it is the fall a holder sat through, not one caused by the timing of payments.
- **What history says about holding it**: every start month there is, held 1, 3, 5 and 10 years: how many of those
  holds made money, the worst, the typical (median) and the best return per year. The windows overlap, so they are
  not independent samples.
- No trading costs, taxes or currency fees. A look back, never a forecast.

**Portfolio X-ray (Home)**: "If the S&P 500 fell 10%" = −10% × the value-weighted beta of the holdings (shown when
holdings with a beta make up at least half the value). "Dividends a year" = Σ value × TipRanks' dividend yield.

## 9. What the screens show of the working

In outline only (the mentor's decision, 31 December 2026): who said what and when, and the rules in plain words. No
weights, scores or formulas are shown, and the engine does not send them to the browser: a card's `workings` carries
only the list of latest opinions. The full arithmetic stays in `insights.check_stock`, is written in the sections
above, and a test rebuilds the score from it (`tests/test_patterns.py`). This repository is public, so anyone can
still read the method here and in the code.

## 10. Price patterns: a separate lens, not part of the signal

From a year of daily closes (`app/patterns.py`), standard formulas only:

- **Trend**: the price against its 50-day and 200-day simple moving averages. Up when price > 50-day > 200-day, down
  when price < 50-day < 200-day, otherwise no clear trend. The **golden** or **death cross** is the last day in the
  year the 50-day average crossed above or below the 200-day.
- **Momentum, 12 to 1 months**: the change from a year ago to a month ago (the latest month left out, the usual
  definition), and the S&P 500 fund's over the same days. **Relative momentum** = the difference, in points.
- **Stretch**: (price − 50-day mean) ÷ 50-day standard deviation. Beyond ±2 is unusual.
- **RSI**: Wilder's 14-day relative strength index. Above 70 is often read as overbought, below 30 as oversold.
- **Calm or turbulent**: the last month's volatility ÷ the year's.
- **Pattern lean** = the average of the trend (−1, 0 or +1) and tanh(relative momentum ÷ 20), from −1 to +1. Stretch
  and RSI are shown but not counted: "far from normal" can mean either way.

The lean sits on the same number line as the experts and Wall Street, marked "not counted". When it points clearly
the other way from a clear view (both beyond ±0.3), the page says the price has been going the other way.

## 11. Portfolio analysis

Worked out in the member's browser (`cloud/web/js/portfolio-math.js`, tested by `cloud/tests/portfolio.test.mjs`):
the holdings and their amounts never reach the server. Inputs: a year of daily closes for each holding and for the
SPY fund, and the weights (what is held, by value; equal weights when no shares are typed).

- Daily log changes on the days every series traded. **Covariance** Σ and **volatility** σᵢ = √Σᵢᵢ, per year (×252).
- **Portfolio volatility** = √(wᵀΣw). **Share of risk** of holding i = wᵢ(Σw)ᵢ ÷ wᵀΣw; the shares sum to 1.
- **Correlation** ρᵢⱼ = Σᵢⱼ ÷ (σᵢσⱼ), shown as a heatmap; the average over pairs, and the most and least alike pair.
- **Spread like N stocks** = 1 ÷ Σ(share of risk)² (by risk) and 1 ÷ Σw² (by money).
  **Diversification ratio** = Σwᵢσᵢ ÷ σₚ.
- **Beta** of the mix = covariance of its daily changes with SPY's ÷ SPY's variance.
- **The year**: the holdings bought a year ago in the proportions held today, not rebalanced, against SPY.
- **1 day in 20** = the 5th percentile of the mix's daily changes (historical value at risk).
- **A month**: every 21-trading-day change of the year, as a histogram, with its 5th and 95th percentiles.
- **The steadiest mix**: the long-only weights (all ≥ 0, summing to 1) with the least variance, found by projected
  gradient descent on wᵀΣw with projection onto the simplex. Shown next to the member's and equal weights.
- Sentences on the page are generated from these numbers by fixed rules (for example, a holding whose share of risk
  exceeds its share of money by 8 points or more is named).

One year of daily changes is a short window, and past co-movement changes. Every figure is a description of the past
year, never a forecast or a recommendation.

## 12. Why a stock moved, and whether the company is healthy (the "brain")

Rules only; no model writes these lines (`cloud/engine/brain.py`, `cloud/engine/sec.py`).

**Why it moved**, only when the latest day's move is 2% or more:

| Reason shown | When |
|---|---|
| The whole market | The S&P 500 moved at least 0.7% the same way, and beta × that move is at least half the stock's |
| Similar companies | The typical stock of the same sector (4 or more others) moved the same way, at least 1% and half as much |
| A company filing | An SEC 8-K that day or the day before (three days back on a Monday) |

If none applies, the page says **no clear reason was found**. An expert's remark that day may be listed, but is never
counted as the cause.

**Healthy?** From the company's own SEC filings, twelve months to the latest report:

| Question | Good | Bad |
|---|---|---|
| Are sales growing? | up 8% or more in a year | down 3% or more |
| Does it make money? | keeps 10 cents or more of each dollar of sales | loses money |
| Is debt a worry? (not asked of banks) | more cash than debt, or debt up to 4 years of cash from the business | more than that, or no cash coming in |

## 13. Advice (team preview only)

`cloud/engine/advice.py`. Not shown to members until a lawyer has cleared it (see
[LAUNCH_READINESS.md](../product/LAUNCH_READINESS.md)).

Six checks, each good (+1), mixed (0), bad (−1) or unknown, with fixed weights: experts 2, price direction 1.5, sales 1,
profit 1, debt 0.5, price against Wall Street's target 0.75. The score is the weighted average of the known ones.

| View | Rule |
|---|---|
| Not enough to say | Fewer than 3 known checks, or neither experts nor price direction known |
| Consider buying more | Score 0.45 or higher, and not losing money |
| Consider selling some | Score −0.3 or lower, or a serious filing (bankruptcy, listing warning, results that cannot be relied on) |
| Keep it | Anything else |

Then, in the person's own browser: a stock that is **40% or more** of their money says "Consider selling some"
whatever the score; at 25% or more, "buying more" becomes "Keep it".

**Is it any good? There is no evidence that it is.** `python cloud/tools/backtest.py` replayed the price and company
checks every month from December 2021 to September 2026 on 66 large US companies (3,793 checks), and looked at the
three months that followed, against the S&P 500 fund:

| View then | Checks | Beat the market | Average lead |
|---|---|---|---|
| Add | 1,787 | 49% | +1.7% |
| Keep | 1,540 | 47% | +1.3% |
| Reduce | 195 | 48% | +2.3% |
| Every stock | 3,793 | 48% | +1.6% |

"Add" did no better than picking any of them, and "reduce" picks did slightly *better* than average. Caveats: only
companies that are large today (which flatters the past, the "reduce" picks most), overlapping checks, no costs.
Experts and Wall Street could not be replayed, because we have no honest history of them. The weights are judgement,
not fitted, and have **not** been changed to make this table look better.

Each change of view from now on is written down with the price and checked three months later.

## 14. If you had followed the experts (team preview only)

`cloud/engine/follow.py` gathers the dated opinions and weekly prices; `cloud/web/js/follow.js` works out the money in
the browser, for all experts, the top ten, or the ones the person follows.

- $10,000 of pretend money goes in 4, 13, 26 or 52 weeks before the latest close.
- Once a week it is split equally between the stocks the chosen experts were, on balance, positive about in the 30 days
  before. Only opinions published before that day count. With no such stock it waits in cash.
- **Top 10** = the best record (share right after three months, then size of the lead; at least 3 judged opinions) **as
  it stood when the period began**. Picking the best by how they did during the period would be hindsight. With fewer
  than ten ranked experts, no number is shown.
- Shown beside the S&P 500 over the same days, every period in one table. A period our record does not reach shows the
  date it will, not a number.
- No costs, taxes or dividends. Stocks with no price are left out and counted on the page.

This is **hypothetical performance**: nobody invested the money. See
[LAUNCH_READINESS.md](../product/LAUNCH_READINESS.md) before showing it to anyone outside the team.

## 15. Where the history comes from

- **New videos** are read within hours. **Older videos** (`cloud/engine/backfill.py`) are read a few a day, newest day
  first, back to a year, so the record is always one unbroken stretch up to today. A day's videos are chosen by title and
  description alone. Each call keeps the date the video was published. Two limits: a video removed since then is missing,
  and about five videos a day are read for past days, fewer than for current ones.
- **Named Wall Street analysts** (`cloud/engine/ratings.py`, team preview only): TipRanks gives only each analyst's
  latest rating, so anything older has been written over. A rating counts only if it was made around or after the day we
  first read that stock. TipRanks' own success rates are not used to rank anyone: they are as of today, which would be
  hindsight.
- **Wall Street's consensus** is saved with its date each time it is read, so that it can be tested against later prices.
- **How accurately the videos are read is not measured.** Each call links to the moment it was said, so it can be checked
  by watching. Nobody has checked a sample yet.

## Limits, said in the product

Captions can mishear names and numbers. Four months of videos is a small sample. Experts on air are, taken together,
right only a little more than half the time: the point of Econova is to show who is better than that.
