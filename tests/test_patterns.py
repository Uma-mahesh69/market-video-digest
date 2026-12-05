import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "app"))
import insights  # noqa: E402
import patterns  # noqa: E402


def closes(values, start=date(2025, 12, 1)):
    return [[(start + timedelta(days=i)).isoformat(), v] for i, v in enumerate(values)]


class Patterns(unittest.TestCase):
    def test_a_steady_climb_is_an_uptrend_ahead_of_a_flat_market(self):
        up = [100 * 1.002 ** i for i in range(260)]
        p = patterns.analyse(closes(up), closes([100.0] * 260))
        self.assertEqual(p["trend"], 1)
        self.assertGreater(p["vs50"], 0)
        self.assertGreater(p["relative"], 30)
        self.assertGreater(p["lean"], 0.9)
        self.assertIsNone(p["cross"])   # the 50-day average was above the 200-day all along

    def test_a_turn_down_shows_as_a_death_cross_on_the_day_it_happened(self):
        v = [100 + i for i in range(200)] + [300 - 3 * i for i in range(1, 61)]
        c = closes(v)
        p = patterns.analyse(c)
        self.assertEqual(p["trend"], -1)
        self.assertEqual(p["cross"]["kind"], "death")
        # the day the 50-day average first fell below the 200-day, checked by brute force
        day = next(i for i in range(200, len(v)) if sum(v[i - 49:i + 1]) / 50 < sum(v[i - 199:i + 1]) / 200)
        self.assertEqual(p["cross"]["day"], c[day][0])

    def test_stretch_rsi_and_calm(self):
        wobble = [100 + (1 if i % 2 else -1) for i in range(259)] + [110]
        p = patterns.analyse(closes(wobble))
        self.assertGreater(p["z"], 3)   # a jump far outside the last 50 days
        self.assertGreater(p["calm"], 1)   # the last month moved more than the year did
        self.assertIsNone(patterns.analyse(closes([100.0] * 30)))

    def test_without_200_days_the_trend_uses_the_50_day_average(self):
        p = patterns.analyse(closes([100 + i for i in range(120)]))
        self.assertIsNone(p["sma200"])
        self.assertEqual(p["trend"], 1)


class Workings(unittest.TestCase):
    def test_the_working_adds_up_to_the_signal_and_its_confidence(self):
        today = date(2026, 12, 5)
        calls = [{"ticker": "NVDA", "day": (today - timedelta(days=d)).isoformat(), "view": v, "analyst": a, "channel": "CNBC", "name": "Nvidia",
                  "reason": "", "link": "https://youtu.be/x", "video_id": a}
                 for a, v, d in [("Ann", "bullish", 2), ("Bob", "bullish", 12), ("Cy", "bearish", 5), ("Ann", "neutral", 20)]]
        records = {"Ann": {"scored": 5, "edge": 3.0, "hit_pct": 60, "right": 3}, "Cy": {"scored": 4, "edge": -2.0, "hit_pct": 25, "right": 1}}
        street = {"NVDA": {"consensus": "Strong Buy"}}
        c = insights.check_stock("NVDA", calls, {}, records, street, {}, {}, [], today)
        w = c["workings"]
        self.assertEqual((w["calls"], w["directional"], w["voters"]), (4, 3, 3))   # Ann's latest call (bullish) is her vote
        by = {v["analyst"]: v for v in w["votes"]}
        self.assertEqual(by["Ann"]["record"], 1.5)
        self.assertEqual(by["Cy"]["record"], 0.6)
        self.assertAlmostEqual(by["Bob"]["fade"], 0.5 ** 1.2, places=3)
        self.assertAlmostEqual(w["video_lean"], (w["bull"] - w["bear"]) / (w["bull"] + w["bear"]), places=2)
        blended = (w["video_lean"] * w["video_w"] + w["street"] * w["street_w"]) / (w["video_w"] + w["street_w"])
        self.assertAlmostEqual(w["score"], blended, places=2)
        self.assertEqual(w["confidence"]["pct"], c["confidence_pct"])
        k = w["confidence"]
        rebuilt = k["base"] * k["track"] * k["disagree"]
        self.assertEqual(max(5, min(95, round(rebuilt * 100))), c["confidence_pct"])
        self.assertEqual(c["signal"], "yes" if w["score"] >= 0.3 else "no" if w["score"] <= -0.3 else "wait")

    def test_no_views_no_working(self):
        c = insights.check_stock("ZZZ", [], {}, {}, {}, {}, {}, [], date(2026, 12, 5))
        self.assertIsNone(c["workings"])


if __name__ == "__main__":
    unittest.main()
