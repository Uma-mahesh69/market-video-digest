# Methodology: how every number is worked out

The rules behind the signal, the records and the track record. Same rules for every stock, expert and member.
Code: `app/insights.py`, `cloud/engine/cards.py`, `cloud/engine/record.py`, `cloud/engine/odds.py`.

## 1. A call

Gemini reads each new video once and lists the stock calls in it: **who** (the expert; the speaker if only one),
**which stock** (matched to a US ticker; a company name is never guessed into a ticker), **the view** (bullish,
bearish, neutral or mixed), **the reason** in their words, and **the moment** (a link to that second).

## 2. Is a call right?

A bullish or bearish call is scored once **3 market days** have passed, from the close on the day of the video to
the latest close, against the S&P 500 over the same days:

- **Edge** = stock's change − S&P 500's change (for a bearish call, the other way round), in percentage points.
- **Right** = edge > 0: a bullish call beat the market; a bearish call trailed it.

Neutral and mixed calls are not scored.

## 3. An expert's record and stars

Over the last 120 days: calls, scored calls, **hit rate** (right ÷ scored) and **average edge**.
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

## 5. Confidence (5% to 95%)

- **Conviction** = min(1, |score| ÷ 0.7).
- **Evidence** = 0.5 × min(1, effective calls ÷ 6) + 0.3 (if Wall Street rated it) + 0.2 (if they agree).
- Bullish or Bearish: conviction × (0.45 + 0.55 × evidence), then × (0.8 + 0.4 × hit rate of earlier calls on the
  stock) once 3 are scored, and × 0.7 if the videos and Wall Street disagree.
- Split: 0.9 × evidence × (1 − conviction ÷ 2): how sure we are that views really are divided.

When the rules change, `cards.METHOD` goes up and each stock's signal history starts afresh, so a change of rules is
never reported as a change of view.

## 6. Econova's track record

- **Replay**: a check every 5 market days over the months of videos already read. At each check the signal is
  worked out from the **video calls of the 30 days before** (same vote rules, no records, no Wall Street: we do not
  have their history, and using today's would be hindsight). Stocks need 2+ bullish or bearish calls. Each pick is
  judged on the next **21 market days** against the S&P 500.
- **Bullish minus Bearish**: the average edge of Bullish picks minus that of Bearish picks: does the signal separate
  winners from losers? "Every stock discussed" is the baseline.
- **What $10,000 would have become**: at a check, split equally across that check's Bullish picks, hold 21 market
  days, then move to the first check after that (no overlap). No Bullish pick: cash. No costs or taxes. Next to the
  same $10,000 in the S&P 500.
- **Live**: each real Bullish or Bearish signal since the rules last changed, from the day it was given until it
  changed (or today), judged after 3 market days.

## 7. Other numbers

- **Expert mood**: share of bullish among bullish + bearish calls (30 days).
- **Top-rated experts' view**: latest bullish or bearish call (90 days) of experts with 3.5+ stars.
- **Upgraded / Downgraded / Reiterated / New**: a call against the same expert's previous call on the stock
  (bullish +1, neutral or mixed 0, bearish −1).
- **Prediction-market odds** (Kalshi): the middle of the best bid and ask when the spread is 12 cents or less, else
  the last trade, as a percentage. Soonest open event for the Fed, CPI and jobs; next year for a recession.
- **Practice portfolio**: trades at the latest close; result against the S&P 500 since the start date.

## Limits, said in the product

Captions can mishear names and numbers. Four months of videos is a small sample. Experts on air are, taken together,
right only a little more than half the time: the point of Econova is to show who is better than that.
