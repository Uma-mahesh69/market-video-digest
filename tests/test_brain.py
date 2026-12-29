"""The brain (company filings, why a stock moved) and the team-only advice built on it. No network."""
import json
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

from cloud.engine import advice, brain, cards, run as engine, sec
from cloud.engine.store import MemoryStore
from cloud.tools import backtest, demo_data
from tests.test_cloud import Globals

TODAY = date(2026, 12, 29)   # a Tuesday


def row(start, end, val, filed):
    return {"start": start, "end": end, "val": val, "filed": filed} if start else {"end": end, "val": val, "filed": filed}


def facts(**tags):
    return {"facts": {"us-gaap": {k: {"units": {"USD": v}} for k, v in tags.items()}}}


# a company whose year ends in December, with nine months of the next year reported
ACME = facts(
    Revenues=[row("2024-01-01", "2024-12-31", 800, "2025-02-01"), row("2025-01-01", "2025-12-31", 1000, "2026-02-01"),
              row("2025-01-01", "2025-09-30", 700, "2025-11-01"), row("2026-01-01", "2026-09-30", 900, "2026-11-01"),
              row("2026-07-01", "2026-09-30", 320, "2026-11-01")],
    NetIncomeLoss=[row("2025-01-01", "2025-12-31", 120, "2026-02-01")],
    NetCashProvidedByUsedInOperatingActivities=[row("2025-01-01", "2025-12-31", 150, "2026-02-01")],
    LongTermDebtNoncurrent=[row(None, "2026-09-30", 400, "2026-11-01")], LongTermDebtCurrent=[row(None, "2026-09-30", 100, "2026-11-01")],
    LongTermDebt=[row(None, "2024-12-31", 9999, "2025-02-01")],   # an old way of filing it, no longer used
    CashAndCashEquivalentsAtCarryingValue=[row(None, "2026-09-30", 200, "2026-11-01")])


class CompanyFigures(unittest.TestCase):
    def test_twelve_months_to_the_latest_report_and_the_twelve_before(self):
        got = sec.fundamentals(ACME, "2026-12-29")
        self.assertEqual(got["period_end"], "2026-09-30")
        self.assertEqual(got["sales"], 1200)                    # the year's 1000, plus 900 so far, minus the same 700 a year ago
        self.assertEqual(got["sales_growth_pct"], 25.0)         # no like-for-like year to Sep 2025 here, so full year on full year
        self.assertEqual((got["debt"], got["cash"], got["cash_in"]), (500, 200, 150))

    def test_growth_compares_the_same_months_a_year_apart(self):
        more = facts(Revenues=ACME["facts"]["us-gaap"]["Revenues"]["units"]["USD"] + [row("2024-01-01", "2024-09-30", 500, "2024-11-01")])
        got = sec.fundamentals(more, "2026-12-29")
        self.assertEqual(got["sales_growth_pct"], 20.0)         # 1200 to Sep 2026 against 800 + 700 - 500 = 1000 to Sep 2025

    def test_growth_from_two_full_years(self):
        got = sec.fundamentals(ACME, "2026-03-01")              # as it was known then: nothing filed later is used
        self.assertEqual((got["sales"], got["sales_growth_pct"], got["margin_pct"]), (1000, 25.0, 12.0))

    def test_the_short_part_of_a_debt_is_never_taken_for_the_whole(self):
        year = ACME["facts"]["us-gaap"]["Revenues"]["units"]["USD"]
        only_soon = facts(Revenues=year, DebtCurrent=[row(None, "2026-09-30", 7, "2026-11-01")])
        self.assertIsNone(sec.fundamentals(only_soon, "2026-12-29")["debt"])
        notes = facts(Revenues=year, LongTermNotesPayable=[row(None, "2026-09-30", 122, "2026-11-01")],
                      NotesPayableCurrent=[row(None, "2026-09-30", 10, "2026-11-01")], DebtCurrent=[row(None, "2025-05-31", 7, "2025-07-01")])
        self.assertEqual(sec.fundamentals(notes, "2026-12-29")["debt"], 132)

    def test_old_or_missing_figures_say_nothing(self):
        self.assertIsNone(sec.fundamentals(ACME, "2028-06-01"))
        self.assertIsNone(sec.fundamentals({}, "2026-12-29"))
        self.assertIsNone(sec.fundamentals(None, "2026-12-29"))

    def test_filings_that_mean_something_in_plain_words(self):
        data = {"filings": {"recent": {"form": ["8-K", "10-Q", "8-K", "8-K", "8-K"],
                                       "filingDate": ["2026-12-28", "2026-12-27", "2026-12-20", "2026-12-18", "2026-10-01"],
                                       "items": ["2.02,9.01", "", "9.01", "5.02,4.02", "2.02"],
                                       "accessionNumber": ["0001-26-1", "x", "y", "0001-26-4", "z"],
                                       "primaryDocument": ["a.htm", "b.htm", "c.htm", "d.htm", "e.htm"]}}}
        got = sec.filings(data, 320193, TODAY)
        self.assertEqual([(f["d"], f["what"], f["red"]) for f in got],
                         [("2026-12-28", "published its results", False), ("2026-12-18", "said earlier financial results cannot be relied on", True)])
        self.assertEqual(got[0]["link"], "https://www.sec.gov/Archives/edgar/data/320193/0001261/a.htm")

    def test_a_silent_sec_never_stops_the_run(self):
        def down(url):
            raise sec.SecError("SEC not reached")
        said = []
        company, news = sec.refresh({}, {"KEEP": {"sales": 1}}, {}, ["AAPL"], [], [], TODAY, engine.Work(tempfile.mkdtemp()), log=said.append, getter=down)
        self.assertEqual(company, {"KEEP": {"sales": 1}})
        self.assertIn("not read", said[-1])

    def test_figures_are_asked_for_once_a_week(self):
        asked = []

        def get(url):
            asked.append(url)
            return {"0": {"ticker": "ACME", "cik_str": 7}} if url == sec.TICKERS_URL else ACME if "facts" in url else {}
        state, work = {}, engine.Work(tempfile.mkdtemp())
        company, news = {}, {}
        for day in (0, 1, 7):
            sec.refresh(state, company, news, ["ACME", "RELIANCE.NS"], ["ACME"], [], TODAY + timedelta(days=day), work, log=lambda m: None, getter=get)
        self.assertEqual(sum("companyfacts" in u for u in asked), 2)     # day 0 and day 7
        self.assertEqual(sum("submissions" in u for u in asked), 3)      # filings: daily, for a user's stock
        self.assertEqual(company["ACME"]["sales"], 1200)

    def test_the_sec_is_told_who_is_asking(self):
        self.assertEqual(sec.user_agent(), "Econova research engine")    # never an address nobody chose to send


def card(**over):
    base = {"ticker": "NVDA", "sector": "Technology", "as_of": "2026-12-29", "change_pct_day": -6.0, "risk": {"beta": 1.8, "vol": 40, "vol_sp": 15},
            "calls_list": [], "filings": None}
    return {**base, **over}


class WhyItMoved(unittest.TestCase):
    PEERS = {"Technology": {"A": -4.0, "B": -5.0, "C": -3.5, "D": -4.5, "NVDA": -6.0}}

    def test_the_market_similar_companies_and_a_filing(self):
        filing = {"d": "2026-12-28", "what": "published its results", "link": "https://www.sec.gov/x"}
        got = brain.why(card(filings=[filing]), -2.0, self.PEERS)
        self.assertEqual([r["kind"] for r in got["reasons"]], ["market", "sector", "filing"])
        self.assertTrue(got["clear"])
        self.assertIn("the S&P 500 fell 2.0%", got["reasons"][0]["text"])
        self.assertIn("published its results just before", got["reasons"][2]["text"])

    def test_no_reason_is_said_honestly_and_talk_is_never_the_cause(self):
        talk = {"day": "2026-12-29", "view": "bearish", "analyst": "Ann", "channel": "X", "reason": "Too expensive", "link": "https://y"}
        got = brain.why(card(calls_list=[talk]), 0.1, {})
        self.assertFalse(got["clear"])
        self.assertEqual([r["kind"] for r in got["reasons"]], ["talk"])

    def test_an_ordinary_day_needs_no_reason(self):
        self.assertIsNone(brain.why(card(change_pct_day=1.2), -1.0, {}))
        self.assertIsNone(brain.why(card(change_pct_day=None), -1.0, {}))

    def test_a_market_that_moved_the_other_way_is_not_the_reason(self):
        self.assertFalse(brain.why(card(), 1.5, {})["clear"])

    def test_the_business_in_three_lines(self):
        got = brain.company_checks(card(company={"sales_growth_pct": 20, "profit": 5, "margin_pct": 25, "debt": 100, "cash": 10, "cash_in": 10}))
        self.assertEqual([(c["key"], c["mark"]) for c in got], [("growth", "good"), ("profit", "good"), ("debt", "bad")])
        bank = brain.company_checks(card(sector="Financials", company={"profit": -1, "debt": 100, "cash": 1}))
        self.assertEqual([(c["key"], c["mark"]) for c in bank], [("profit", "bad")])   # a bank's debt says nothing
        self.assertEqual(brain.company_checks(card()), [])


def strong(**over):
    base = {"ticker": "AAA", "signal": "yes", "price": 100, "patterns": {"vs200": 8, "trend": 1, "relative": 5},
            "checks": [{"key": "growth", "mark": "good", "text": "g"}, {"key": "profit", "mark": "good", "text": "p"}, {"key": "debt", "mark": "good", "text": "d"}],
            "street": {"upside_pct": 20}, "filings": None, "risk": {"vol": 20, "vol_sp": 15}, "days_to_earnings": 40}
    return {**base, **over}


class Advice(unittest.TestCase):
    def test_good_checks_say_add_and_bad_ones_say_reduce(self):
        got = advice.assess(strong())
        self.assertEqual((got["lean"], got["counts"]["good"], got["warnings"]), ("add", 6, []))
        self.assertIn("experts turn negative", got["change"])
        bad = strong(signal="no", patterns={"vs200": -9, "trend": -1, "relative": -5}, street={"upside_pct": -10},
                     checks=[{"key": "growth", "mark": "bad", "text": "g"}, {"key": "profit", "mark": "bad", "text": "p"}])
        self.assertEqual(advice.assess(bad)["lean"], "reduce")
        self.assertEqual(advice.assess(strong(signal="wait", street={"upside_pct": 2}, checks=[]))["lean"], "keep")

    def test_never_add_to_a_company_losing_money(self):
        checks = [{"key": "growth", "mark": "good", "text": "g"}, {"key": "profit", "mark": "bad", "text": "p"}, {"key": "debt", "mark": "good", "text": "d"}]
        self.assertEqual(advice.assess(strong(checks=checks))["lean"], "keep")

    def test_a_serious_filing_outweighs_everything(self):
        filing = {"d": "2026-12-28", "what": "said earlier financial results cannot be relied on", "red": True}
        got = advice.assess(strong(filings=[filing]))
        self.assertEqual(got["lean"], "reduce")
        self.assertIn("cannot be relied on", got["warnings"][0])

    def test_too_little_to_go_on(self):
        self.assertEqual(advice.assess({"signal": "none", "street": None})["lean"], "unsure")
        no_opinion_or_price = strong(signal="none", patterns=None)
        self.assertEqual(advice.assess(no_opinion_or_price)["lean"], "unsure")   # figures alone are not enough

    def test_each_change_of_view_is_kept_with_the_price_that_day(self):
        docs = advice.build({"AAA": strong()}, {}, TODAY)
        same = advice.build({"AAA": strong(price=110)}, docs, TODAY + timedelta(days=1))
        self.assertEqual(same["AAA"]["history"], [{"d": "2026-12-29", "lean": "add", "p": 100}])
        turned = advice.build({"AAA": strong(price=90, filings=[{"d": "2026-12-30", "what": "filed for bankruptcy", "red": True}])}, same, TODAY + timedelta(days=2))
        self.assertEqual([h["lean"] for h in turned["AAA"]["history"]], ["add", "reduce"])

    def test_views_are_judged_after_three_months_against_the_market(self):
        days = demo_data.trading_days(TODAY, 100)
        rising = [[d.isoformat(), 100 + i] for i, d in enumerate(days)]
        flat = [[d.isoformat(), 100] for d in days]
        cache = {"UP": {"closes": rising}, "^GSPC": {"closes": flat}}
        docs = {"UP": {"history": [{"d": days[0].isoformat(), "lean": "add"}, {"d": days[-5].isoformat(), "lean": "reduce"}]}}
        got = advice.judge(docs, cache, TODAY)
        self.assertEqual((got["add"]["n"], got["add"]["right"], got["reduce"]["n"], got["waiting"]), (1, 1, 0, 1))


class Backtest(unittest.TestCase):
    def test_each_check_uses_only_what_was_known_then(self):
        days = demo_data.trading_days(TODAY, 600)
        market = [[d.isoformat(), 100.0] for d in days]
        rising = [[d.isoformat(), 100 * 1.002 ** i] for i, d in enumerate(days)]
        rows = backtest.replay("UP", rising, market, {}, "", 1)
        self.assertGreaterEqual(len(rows), 8)
        self.assertLess(max(r["d"] for r in rows), days[-backtest.AHEAD].isoformat())   # every check has its three months
        self.assertTrue(all(r["lean"] == "unsure" and r["excess"] > 0 for r in rows))    # price alone is never enough
        self.assertEqual([x[0] for x in backtest.table(rows)], ["unsure", "every stock"])


class Engine(Globals):
    def test_advice_is_kept_apart_from_what_members_read(self):
        store = MemoryStore()
        demo_data.fill(store, today=TODAY, work=self.work, log=lambda m: None)
        docs = store.all("advice")
        self.assertIn("NVDA", docs)
        self.assertIn("_record", docs)
        self.assertEqual(docs["_record"]["judged"], 0)      # nothing can be judged yet, and it says so
        for col in ("stocks", "market", "public"):
            text = json.dumps(store.all(col))
            self.assertNotIn('"history": [{"d": "2026-12-29", "lean"', text, col)
            self.assertNotIn("change our mind", text, col)
        self.assertTrue(store.get("stocks", "NVDA")["company"]["sales"])
        rules = Path(__file__).resolve().parent.parent.joinpath("cloud", "firestore.rules").read_text(encoding="utf-8")
        self.assertIn("match /advice/{ticker} { allow read: if adviceAllowed(); }", rules)


if __name__ == "__main__":
    unittest.main()
