import json
import sys
import tempfile
import unittest
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "app"))
sys.path.insert(0, str(ROOT))
import history  # noqa: E402
from cloud.engine import longrun  # noqa: E402
from cloud.engine.store import MemoryStore  # noqa: E402


def stamp(y, m, hour_utc):
    return int(datetime(y, m, 1, hour_utc, tzinfo=timezone.utc).timestamp())


def yahoo(rows, offset=-18000):
    """Yahoo's monthly chart answer: rows of (timestamp, close, adjusted close)."""
    return json.dumps({"chart": {"result": [{"meta": {"gmtoffset": offset, "currency": "USD", "longName": "Example"},
                                             "timestamp": [r[0] for r in rows],
                                             "indicators": {"quote": [{"close": [r[1] for r in rows]}], "adjclose": [{"adjclose": [r[2] for r in rows]}]}}]}})


class Reading(unittest.TestCase):
    def test_summer_months_are_not_pushed_into_the_month_before(self):
        # US bars at local midnight: 04:00 UTC in summer, 05:00 in winter; today's offset is winter's (-5h)
        rows = [(stamp(2026, 9, 4), 10, 10), (stamp(2026, 10, 4), 11, 11), (stamp(2026, 11, 5), 12, 12),
                (stamp(2026, 12, 5), 13, 13), (int(datetime(2026, 12, 4, 21, tzinfo=timezone.utc).timestamp()), 14, 14)]
        h = history.from_yahoo(yahoo(rows))
        self.assertEqual(h["m0"], "2026-09")
        self.assertEqual(h["c"], [10, 11, 12, 14])   # the running price replaces December's bar

    def test_an_indian_listing_keeps_its_months_too(self):
        rows = [(int(datetime(2026, 9, 30, 18, 30, tzinfo=timezone.utc).timestamp()), 100, 100),
                (int(datetime(2026, 10, 31, 18, 30, tzinfo=timezone.utc).timestamp()), 110, 110)]
        self.assertEqual(history.from_yahoo(yahoo(rows, offset=19800))["m0"], "2026-10")

    def test_a_missing_month_repeats_the_one_before(self):
        rows = [(stamp(2020, 1, 5), 10, 9), (stamp(2020, 2, 5), None, None), (stamp(2020, 4, 4), 12, 11)]
        h = history.from_yahoo(yahoo(rows))
        self.assertEqual((h["c"], h["a"]), ([10, 10, 10, 12], [9, 9, 9, 11]))


def doubling(months=121, m0="2016-12"):
    """A stock that doubles every year, and a market that grows 10% a year."""
    s = {"m0": m0, "c": [100 * 2 ** (i / 12) for i in range(months)]}
    s["a"] = s["c"]
    b = {"m0": m0, "c": [100 * 1.1 ** (i / 12) for i in range(months)]}
    b["a"] = b["c"]
    return s, b


class WhatItSays(unittest.TestCase):
    def test_returns_per_year_next_to_the_market(self):
        s, b = doubling()
        L = history.long_run(s, b)
        self.assertEqual(L["r"], {"1y": 100.0, "3y": 100.0, "5y": 100.0, "10y": 100.0})
        self.assertEqual(L["sp"]["5y"], 10.0)
        self.assertEqual((L["since"], L["r_max"], L["sp_max"]), ("2016-12", 100.0, 10.0))
        self.assertIsNone(L["fall5"])

    def test_a_short_history_gives_only_what_it_reaches(self):
        s, b = doubling(months=40)
        L = history.long_run(s, b)
        self.assertIsNone(L["r"]["5y"])
        self.assertEqual(L["r"]["3y"], 100.0)
        self.assertIsNone(history.long_run({"m0": "2026-01", "c": [1] * 6, "a": [1] * 6}, b))

    def test_a_price_at_or_below_zero_gives_no_return_rather_than_a_complex_number(self):
        h = {"m0": "2020-01", "c": [10.0] * 30, "a": [-1.0] + [10.0] * 29}   # an adjusted close that went negative
        self.assertIsNone(history.growth(h, 29))
        self.assertEqual(history.growth(h, 12), 0.0)
        L = history.long_run(h, None)
        self.assertIsNone(L["r_max"])
        self.assertIsNone(history.risk([["d%03d" % i, 0.0 if i == 5 else 10.0 + i % 3] for i in range(200)],
                                       [["d%03d" % i, -1.0] for i in range(200)]))

    def test_the_worst_fall_and_the_way_back(self):
        self.assertEqual(history.worst_fall([100, 120, 60, 90, 130], "2021-01"), {"pct": -50.0, "peak": "2021-02", "low": "2021-03", "back": "2021-05"})
        self.assertIsNone(history.worst_fall([100, 50, 80], "2021-01")["back"])

    def test_calendar_years_newest_first_this_year_so_far(self):
        s, b = doubling(months=24, m0="2024-12")   # to 2026-11
        y = history.years(s, b)
        self.assertEqual([r["y"] for r in y], [2026, 2025])
        self.assertEqual(y[1], {"y": 2025, "s": 100.0, "m": 10.0})
        self.assertAlmostEqual(y[0]["s"], (2 ** (11 / 12) - 1) * 100, places=0)

    def test_volatility_and_beta(self):
        days = [f"2026-{1 + i // 28:02d}-{1 + i % 28:02d}" for i in range(250)]
        market, stock, m, s = [], [], 100.0, 100.0
        for i, d in enumerate(days):
            step = 0.01 if i % 2 else -0.008
            m *= 1 + step
            s *= 1 + 2 * step   # moves twice as much as the market
            market.append([d, m])
            stock.append([d, s])
        r = history.risk(stock, market)
        self.assertAlmostEqual(r["beta"], 2.0, places=1)
        self.assertGreater(r["vol"], 1.9 * r["vol_sp"])
        self.assertIsNone(history.risk(stock[:50], market[:50]))


class Engine(unittest.TestCase):
    class Work:
        def __init__(self, folder, warm=True):
            self.dir, self.warm = Path(folder), warm

    def test_benchmarks_and_users_stocks_first_then_weekly(self):
        state, today = {"history": {"AAPL": "2026-12-01", "MSFT": "2026-11-20"}}, date(2026, 12, 5)
        self.assertEqual(longrun.due(state, ["AAPL", "MSFT", "NVDA", "KO"], ["KO"], today), ["SPY", "INR=X", "KO", "MSFT", "NVDA"])

    def test_a_refresh_stores_what_it_fetched_and_survives_a_failure(self):
        s, _ = doubling()
        store, state, asked = MemoryStore(), {}, []

        def fetch(t):
            asked.append(t)
            if t == "BAD":
                raise history.HistoryError("unknown")
            return s
        with tempfile.TemporaryDirectory() as tmp:
            got = longrun.refresh(store, state, self.Work(tmp), ["NVDA", "BAD"], [], date(2026, 12, 5), log=lambda m: None, fetcher=fetch, per_run=10)
            self.assertEqual(set(got), {"SPY", "INR=X", "NVDA"})
            self.assertEqual(store.get("history", "NVDA")["m0"], "2016-12")
            # the next run, same day: nothing is fetched again, and everything still comes back from the work folder
            asked.clear()
            again = longrun.refresh(store, state, self.Work(tmp), ["NVDA", "BAD"], [], date(2026, 12, 5), log=lambda m: None, fetcher=fetch)
            self.assertEqual((asked, set(again)), ([], {"SPY", "INR=X", "NVDA"}))
        with tempfile.TemporaryDirectory() as fresh:   # the work folder gone: read back from the store
            back = longrun.load(store, self.Work(fresh, warm=False), log=lambda m: None)
            self.assertEqual(set(back), {"SPY", "INR=X", "NVDA"})
        with tempfile.TemporaryDirectory() as warm:   # the rest of the cache there, but no history in it yet
            back = longrun.load(store, self.Work(warm, warm=True), log=lambda m: None)
            self.assertEqual(set(back), {"SPY", "INR=X", "NVDA"})

    def test_a_stock_no_longer_covered_is_forgotten(self):
        state = {"history": {"OLD": "2026-11-01"}}
        with tempfile.TemporaryDirectory() as tmp:
            longrun.refresh(MemoryStore(), state, self.Work(tmp), [], [], date(2026, 12, 5), log=lambda m: None, fetcher=lambda t: doubling()[0], per_run=0)
        self.assertNotIn("OLD", state["history"])


if __name__ == "__main__":
    unittest.main()
