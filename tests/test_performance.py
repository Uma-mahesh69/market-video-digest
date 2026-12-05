import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "app"))
import prices


def history(start, end, price=lambda d: 100.0):
    """Weekday closes from start to end."""
    days = (start + timedelta(n) for n in range((end - start).days + 1))
    return [[d.isoformat(), price(d)] for d in days if d.weekday() < 5]


class Performance(unittest.TestCase):
    def test_each_period_starts_from_the_right_close(self):
        # to Tuesday 1 December 2026; every base day has its own price
        marks = {"2025-12-01": 50.0, "2025-12-31": 80.0, "2026-09-01": 125.0, "2026-10-30": 160.0, "2026-11-27": 250.0, "2026-12-01": 200.0}
        rows = history(date(2025, 12, 1), date(2026, 12, 1), lambda d: marks.get(d.isoformat(), 100.0))
        self.assertEqual(prices.performance(rows), {"wtd": -20.0, "m1": 25.0, "m3": 60.0, "ytd": 150.0, "m12": 300.0})

    def test_a_year_of_history_that_starts_a_day_late_still_gives_twelve_months(self):
        rows = history(date(2025, 12, 1), date(2026, 11, 30), lambda d: 110.0 if d == date(2026, 11, 30) else 100.0)
        self.assertEqual(prices.performance(rows)["m12"], 10.0)

    def test_short_or_gappy_history_gives_nothing_rather_than_a_wrong_figure(self):
        got = prices.performance(history(date(2026, 11, 16), date(2026, 12, 1)))
        self.assertEqual(got, {"wtd": 0.0, "m1": None, "m3": None, "ytd": None, "m12": None})
        gap = [["2026-06-01", 100.0], ["2026-12-01", 120.0]]
        self.assertEqual(set(prices.performance(gap).values()), {None})
        self.assertEqual(set(prices.performance([]).values()), {None})

    def test_a_month_before_the_end_of_a_longer_month(self):
        self.assertEqual(prices.months_before(date(2026, 3, 31), 1), date(2026, 2, 28))
        self.assertEqual(prices.months_before(date(2026, 1, 15), 3), date(2025, 10, 15))


class Rsi(unittest.TestCase):
    def rows(self, closes):
        return [[str(i), c] for i, c in enumerate(closes)]

    def test_wilders_worked_example(self):
        closes = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00]
        self.assertAlmostEqual(prices.rsi(self.rows(closes[:15])), 70.5, delta=0.1)
        self.assertAlmostEqual(prices.rsi(self.rows(closes)), 66.2, delta=0.2)

    def test_the_ends_of_the_scale_and_too_little_history(self):
        self.assertEqual(prices.rsi(self.rows(range(1, 30))), 100.0)
        self.assertEqual(prices.rsi(self.rows(range(30, 1, -1))), 0.0)
        self.assertEqual(prices.rsi(self.rows([5.0] * 20)), 50.0)
        self.assertIsNone(prices.rsi(self.rows(range(14))))


if __name__ == "__main__":
    unittest.main()
