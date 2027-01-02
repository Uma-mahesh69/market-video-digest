"""What the engine gathers for "if you had followed the experts" (cloud/engine/follow.py)."""
import json
import unittest
from datetime import date, timedelta

import insights
from cloud.engine import follow

TODAY = date(2026, 12, 29)


def weekdays(n, end=TODAY):
    out, d = [], end
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d -= timedelta(days=1)
    return out[::-1]


DAYS = weekdays(260)


def cache(**moves):
    """Every stock starts at 100; the market stays flat; a stock named here moves by that much a day."""
    closes = {"^GSPC": {"closes": [[d, 1000.0] for d in DAYS]}}
    for t, step in moves.items():
        closes[t] = {"closes": [[d, 100.0 + step * i] for i, d in enumerate(DAYS)]}
    return closes


def call(who, ticker, i, view=insights.BULL, checked=True):
    return {"analyst": who, "ticker": ticker, "day": DAYS[i], "view": view, "checked": checked}


class Follow(unittest.TestCase):
    def test_only_named_checked_positive_or_negative_opinions(self):
        calls = [call("Ann", "UP", 200), call("Ann", "UP", 200), call("", "UP", 200), call("Bob", "UP", 200, "neutral"),
                 call("Cy", "UP", 200, checked=False)]
        got = follow.build(calls, cache(UP=1), TODAY)
        self.assertEqual(got["analysts"], ["Ann"])
        self.assertEqual(len(got["calls"]), 4)          # one opinion: day, who, what, which way
        self.assertEqual(got["calls"][3], 1)
        self.assertEqual(got["since"], DAYS[200])

    def test_weekly_prices_counted_back_from_the_latest_close(self):
        got = follow.build([call("Ann", "UP", 200)], cache(UP=1), TODAY)
        self.assertEqual(got["days"][-1], DAYS[-1])
        self.assertEqual(got["days"][-2], DAYS[-6])
        self.assertEqual(len(got["days"]), len(got["sp"]))
        self.assertEqual(got["px"][0][-1], 100.0 + 259)

    def test_a_stock_with_no_price_is_counted_as_left_out(self):
        got = follow.build([call("Ann", "UP", 200), call("Ann", "GONE", 200)], cache(UP=1), TODAY)
        self.assertEqual(got["unpriced"], 1)
        self.assertEqual(len(got["px"]), 1)

    def test_the_top_ten_is_picked_from_what_was_known_then(self):
        # ten experts were right early on; an eleventh is only right in calls too recent to have been judged
        calls = [call(f"Early{k}", "UP", i) for k in range(10) for i in (10, 11, 12)]
        calls += [call("Late", "UP", i) for i in (250, 251, 252)]
        calls += [call("Wrong", "UP", i, insights.BEAR) for i in (10, 11, 12)]
        names, ranked = follow.best(follow.usable(calls), cache(UP=1), DAYS[-1])
        self.assertEqual(sorted(names), sorted(f"Early{k}" for k in range(10)))
        self.assertEqual(ranked, 11)
        # before three months had passed after those calls, nobody could be ranked
        self.assertEqual(follow.best(follow.usable(calls), cache(UP=1), DAYS[60]), (None, 0))

    def test_stored_as_one_text_field_that_fits(self):
        doc = follow.document([call("Ann", "UP", 200)], cache(UP=1), TODAY)
        self.assertEqual(json.loads(doc["json"])["analysts"], ["Ann"])
        self.assertLess(len(doc["json"]), follow.LIMIT)


if __name__ == "__main__":
    unittest.main()
