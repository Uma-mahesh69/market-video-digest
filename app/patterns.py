"""What the price itself says: a few standard, transparent patterns in a year of daily closes.

These are not part of the experts' signal. They are a separate lens, shown next to it, so a member can see whether
the price has been confirming what the experts say or going the other way. Every number here is a plain formula on
the closes ([[YYYY-MM-DD, close], ...]); nothing is fitted or predicted.

  trend       the price against its 50-day and 200-day averages, and the last time those two averages crossed
  momentum    the change from 12 months to 1 month ago (the most recent month left out, as is usual), and the same
              for the S&P 500: relative strength
  stretch     how far the price is from its 50-day average, in standard deviations (a z-score)
  RSI         Wilder's 14-day relative strength index
  calm        the last month's volatility against the year's: is it calmer or more turbulent than usual?
  lean        the patterns summed up on the same -1 to +1 scale as the experts' lean
Standard library only.
"""
import math

import prices


def _mean(x):
    return sum(x) / len(x)


def _pstdev(x):
    """Population standard deviation in plain floats (the statistics module works in exact fractions: far slower)."""
    m = _mean(x)
    return math.sqrt(sum((v - m) ** 2 for v in x) / len(x))


def sma(values, n):
    return sum(values[-n:]) / n if len(values) >= n else None


def _cross(values, fast=50, slow=200):
    """The last day the fast average crossed the slow one, within the closes: ("golden" or "death", index), or None."""
    if len(values) < slow + 1:
        return None
    run_f, run_s = sum(values[slow - fast:slow]), sum(values[:slow])   # the two windows ending on day slow-1
    last = prev = None
    for i in range(slow - 1, len(values)):
        if i >= slow:   # slide both windows one day on
            run_f += values[i] - values[i - fast]
            run_s += values[i] - values[i - slow]
        above = run_f / fast > run_s / slow
        if prev is not None and above != prev:
            last = ("golden" if above else "death", i)
        prev = above
    return last


def _vol(values):
    steps = [math.log(b / a) for a, b in zip(values, values[1:]) if a and b and a > 0 and b > 0]
    return _pstdev(steps) * math.sqrt(252) if len(steps) >= 2 else None


def analyse(closes, market=None):
    """The patterns of one stock. None with under ~3 months of closes."""
    if len(closes) < 60:
        return None
    days, v = [d for d, _ in closes], [c for _, c in closes]
    price = v[-1]
    out = {"as_of": days[-1]}

    # trend: where the price sits against its averages
    m50, m200 = sma(v, 50), sma(v, 200)
    out["sma50"], out["sma200"] = _r(m50, 4), _r(m200, 4)
    out["vs50"] = _r((price / m50 - 1) * 100, 1)
    out["vs200"] = _r((price / m200 - 1) * 100, 1) if m200 else None
    if m200:
        trend = 1 if price > m50 > m200 else -1 if price < m50 < m200 else 0
    else:
        trend = 1 if price > m50 else -1
    out["trend"] = trend
    cross = _cross(v)
    out["cross"] = {"kind": cross[0], "day": days[cross[1]]} if cross else None

    # momentum: 12 months to 1 month ago, against the market over the same days
    start = max(0, len(v) - 253)
    mom = (v[-22] / v[start] - 1) * 100 if len(v) > 22 and v[start] > 0 else None
    out["momentum"] = _r(mom, 1)
    out["momentum_from"] = days[start]
    rel = None
    if market and mom is not None:
        by = dict(market)
        a, b = by.get(days[start]), by.get(days[-22])
        if a and b:
            out["market_momentum"] = _r((b / a - 1) * 100, 1)
            rel = mom - out["market_momentum"]
    out["relative"] = _r(rel, 1)

    # stretch: the z-score of today's price against the last 50 days
    last50 = v[-50:]
    sd = _pstdev(last50)
    out["z"] = _r((price - _mean(last50)) / sd, 2) if sd else 0.0

    out["rsi"] = prices.rsi(closes)

    # calm: the last month's volatility against the whole year's
    vy, vm = _vol(v[-253:]), _vol(v[-22:])
    out["vol_year"], out["vol_month"] = _r(vy and vy * 100, 1), _r(vm and vm * 100, 1)
    out["calm"] = _r(vm / vy, 2) if vy and vm else None

    # the lean: trend and relative momentum, each from -1 to +1, averaged. Stretch and RSI are left out on purpose:
    # they say "far from normal", which can mean either way, so they are shown, not counted.
    parts = [trend] + ([math.tanh(rel / 20)] if rel is not None else [])
    out["lean"] = _r(sum(parts) / len(parts), 3)
    return out


def _r(x, n):
    return None if x is None else round(x, n)
