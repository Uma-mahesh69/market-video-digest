"""Collecting the data: the ratings queue, named analysts' ratings, older videos. No network."""
import json
import tempfile
import unittest
from unittest import mock
from datetime import date, datetime, timedelta, timezone

import digest
import insights
import prices

from cloud.engine import backfill, ratings, run as engine, street, videos
from cloud.engine.store import MemoryStore
from cloud.tools import demo_data

QUIET = lambda m: None
LIMITS = {"tipranks_batch": 5, "tipranks_calls_per_day": 3, "tipranks_reserve": 2, "tipranks_analyst_calls_per_day": 1}


class Ratings(unittest.TestCase):
    def test_names_tipranks_does_not_know_do_not_hold_up_the_queue(self):
        unknown = ["AAAA", "AAAB", "AAAC", "AAAD", "AAAE", "AAAF"]   # alphabetically first, more than a batch
        known = ["ZZA", "ZZB", "ZZC"]
        records = {t: {"ticker": t, "analystConsensus": "Buy", "priceTargetUpside": 0.1} for t in known}
        state, got, day = {}, {}, date(2026, 11, 2)
        for _ in range(3):
            client = demo_data.FakeTipRanks(records, remaining=48)
            got = street.refresh("", state, got, unknown + known, [], day, {**LIMITS, "tipranks_calls_per_day": 1}, log=QUIET, client=client)
            day += timedelta(days=1)
        self.assertEqual(sorted(got), known)
        self.assertEqual(sorted(state["tipranks_unknown"]), unknown)
        later = date(2026, 11, 2) + timedelta(days=45)
        self.assertIn("AAAA", street.order(unknown + known, [], got, later, state["tipranks_unknown"]))   # asked again in time

    def test_share_classes_are_asked_for_the_way_tipranks_writes_them(self):
        client = demo_data.FakeTipRanks({"BRK.B": {"ticker": "BRK.B", "analystConsensus": "Buy", "priceTargetUpside": 0.06}})
        got = street.refresh("", {}, {}, ["BRK-B"], [], date(2026, 11, 2), LIMITS, log=QUIET, client=client)
        self.assertEqual(list(got), ["BRK-B"])
        self.assertEqual(got["BRK-B"]["ticker"], "BRK-B")

    def test_users_stocks_wait_a_few_days_so_the_others_get_a_turn(self):
        have = {"MINE": {"at": "2026-11-09"}, "OLD": {"at": "2026-10-01"}}
        self.assertEqual(street.order(["MINE", "OLD"], ["MINE"], have, date(2026, 11, 10)), ["OLD", "MINE"])
        self.assertEqual(street.order(["MINE", "OLD"], ["MINE"], have, date(2026, 11, 16)), ["MINE", "OLD"])


def rating(name, day, rec="Buy", firm="Example & Co"):
    return {"analystName": name, "firmName": firm, "recommendation": rec, "recommendationDate": day.strftime("%m/%d/%Y")}


class NamedAnalysts(unittest.TestCase):
    TODAY = date(2026, 11, 16)

    def client(self):
        t = self.TODAY
        return demo_data.FakeTipRanks({}, ratings={"ORCL": [rating("Ann Example", t - timedelta(days=2)), rating("Bo Example", t - timedelta(days=200), "Sell"),
                                                            rating("Cy Example", t - timedelta(days=3), "Hold")], "BRK.B": []})

    def test_only_ratings_made_since_we_started_watching_count(self):
        docs = {}
        self.assertEqual(ratings.refresh("", {}, docs, ["ORCL"], self.TODAY, LIMITS, log=QUIET, client=self.client()), ["ORCL"])
        self.assertEqual([r["a"] for r in docs["ORCL"]["rows"]], ["Cy Example", "Ann Example"])   # the old one may have been written over
        got = {c["analyst"]: c["view"] for c in ratings.calls(docs)}
        self.assertEqual(got, {"Ann Example (Example & Co)": insights.BULL, "Cy Example (Example & Co)": "mixed"})
        later = ratings.merge(docs["ORCL"], "ORCL", [{"a": "Ann Example", "f": "Example & Co", "v": insights.BEAR, "d": "2026-12-01"}], date(2026, 12, 1))
        self.assertEqual(later["since"], "2026-11-16")
        self.assertEqual(len(later["rows"]), 3)   # what was read before is kept beside the new one

    def test_one_stock_a_day_however_often_the_engine_runs(self):
        state, docs, client = {}, {}, self.client()
        for _ in range(3):
            ratings.refresh("", state, docs, ["ORCL", "BRK-B", "^GSPC"], self.TODAY, LIMITS, log=QUIET, client=client)
        self.assertEqual((client.calls, list(docs)), (1, ["ORCL"]))
        ratings.refresh("", state, docs, ["ORCL", "BRK-B"], self.TODAY + timedelta(days=1), LIMITS, log=QUIET, client=client)
        self.assertEqual(sorted(docs), ["BRK-B", "ORCL"])   # ORCL is fresh, so the next one


NOW = datetime(2026, 11, 16, 12, tzinfo=timezone.utc)
CID = "UC" + "a" * 22
SOURCES = {"channels": [{"name": "Example TV", "url": f"https://www.youtube.com/channel/{CID}"}], "analysts": ["Dan Ives"],
           "limits": {"backfill_days": 10, "backfill_per_history_day": 2, "backfill_per_run": 3, "backfill_per_day": 5}}


def youtube(uploads, pages=None, lengths=None):
    """A stand-in for YouTube's Data API: `uploads` is [(id, days ago, title)], newest first, two to a page."""
    seen = pages if pages is not None else []

    def call(path, params):
        if path == "videos":
            return {"items": [{"id": i, "contentDetails": {"duration": (lengths or {}).get(i, "PT8M")}} for i in params["id"].split(",")]}
        start = int(params.get("pageToken") or 0)
        seen.append(start)
        items = [{"snippet": {"title": title, "channelTitle": "Example TV"},
                  "contentDetails": {"videoId": vid, "videoPublishedAt": (NOW - timedelta(days=ago)).strftime("%Y-%m-%dT%H:%M:%SZ")}}
                 for vid, ago, title in uploads[start:start + 2]]
        return {"items": items, **({"nextPageToken": str(start + 2)} if start + 2 < len(uploads) else {})}
    return call


def vid(n):
    return f"vid{n:08d}"


class PastVideos(unittest.TestCase):
    UPLOADS = [(vid(0), 0, "Stocks rally"), (vid(1), 2, "Dan Ives on Nvidia stock"), (vid(2), 2, "Markets and earnings today"),
               (vid(3), 2, "Stocks to watch"), (vid(4), 3, "Cooking pasta"), (vid(5), 3, "Stocks slide"), (vid(6), 5, "Earnings preview"),
               (vid(7), 6, "Market outlook"), (vid(8), 30, "Stocks long ago")]

    def run_it(self, state, store, call, known=(), now=NOW, reader=None, sources=SOURCES):
        def read(cfg, video, limits):
            return {"stocks": [], "_video": {k: video[k] for k in ("id", "title", "channel", "published", "url")}}
        return backfill.run("", {"gemini_api_key": "g"}, sources, state, store, set(known), now, log=QUIET, reader=reader or read, call=call, pause=0)

    def test_reads_backwards_a_day_at_a_time_best_first_and_stops_at_the_days_allowance(self):
        state, store = {}, MemoryStore()
        first = self.run_it(state, store, youtube(self.UPLOADS))
        self.assertEqual([n["_video"]["id"] for n in first], [vid(1), vid(2), vid(5)])   # two from a day, the named analyst first
        self.assertTrue(all(n["_video"]["late"] for n in first))
        self.assertEqual(store.get("engine", "backfill")["done_to"], "2026-11-13")   # both days finished
        second = self.run_it(state, store, youtube(self.UPLOADS))
        self.assertEqual([n["_video"]["id"] for n in second], [vid(6), vid(7)])   # five in the day, not six
        self.assertEqual(self.run_it(state, store, youtube(self.UPLOADS)), [])
        self.run_it(state, store, youtube(self.UPLOADS), now=NOW + timedelta(days=1))
        self.assertEqual(store.get("engine", "backfill")["done_to"], "2026-11-06")   # the goal: never further back
        self.assertEqual(state["past_videos"], {"back_to": "2026-11-06", "goal": "2026-11-06"})
        self.assertNotIn(vid(8), store.all("videos"))

    def test_short_clips_and_videos_already_read_are_left_out(self):
        state, store = {}, MemoryStore()
        made = self.run_it(state, store, youtube(self.UPLOADS, lengths={vid(1): "PT40S"}), known={vid(2)})
        self.assertEqual([n["_video"]["id"] for n in made][:2], [vid(3), vid(5)])

    def test_out_of_allowance_waits_for_tomorrow_and_loses_nothing(self):
        state, store = {}, MemoryStore()

        def spent(cfg, video, limits):
            raise digest.GeminiError(429, "quota")
        self.assertEqual(self.run_it(state, store, youtube(self.UPLOADS), reader=spent), [])
        self.assertEqual(state["gemini_limit_day"], "2026-11-16")
        self.assertEqual(self.run_it(state, store, youtube(self.UPLOADS)), [])   # not asked again today
        made = self.run_it(state, store, youtube(self.UPLOADS), now=NOW + timedelta(days=1))
        self.assertEqual(made[0]["_video"]["id"], vid(1))

    def test_progress_stays_small_and_survives_a_failure(self):
        state, store = {}, MemoryStore()
        uploads = [(vid(n), 2 + n // 3, "Stocks and earnings today " + "x" * 60) for n in range(400)]
        good = youtube(uploads)

        def failing(path, params):
            if path == "videos":
                raise RuntimeError("YouTube answered HTTP 403: quota")
            return good(path, params)
        with self.assertRaises(RuntimeError):
            self.run_it(state, store, failing, sources={**SOURCES, "limits": {**SOURCES["limits"], "backfill_days": 370}})
        saved = store.get("engine", "backfill")
        self.assertTrue(saved["days"])
        self.assertNotIn("description", json.dumps(saved))
        self.assertLess(len(json.dumps(saved)), 100_000)

    def test_without_a_key_nothing_is_asked(self):
        self.assertEqual(backfill.run("", {"gemini_api_key": "g"}, SOURCES, {}, MemoryStore(), set(), NOW, log=QUIET), [])

    def test_lengths_are_read(self):
        self.assertEqual([backfill.seconds(x) for x in ("PT40S", "PT12M3S", "PT1H2M", "P1DT1S", "", "junk")], [40, 723, 3720, 86401, 0, 0])


class WholeRun(unittest.TestCase):
    """One engine run on invented data, with a stand-in for YouTube: the older call reaches the follow view."""

    def test_an_older_call_and_an_analyst_rating_reach_the_follow_view(self):
        keep = (prices.CACHE, prices.MAX_SYMBOLS, digest.log)
        self.addCleanup(lambda: (setattr(prices, "CACHE", keep[0]), setattr(prices, "MAX_SYMBOLS", keep[1]), setattr(digest, "log", keep[2])))
        today = date(2026, 11, 16)
        store, closes, asked = MemoryStore(), demo_data.make(today)[1], []

        def fetch(symbol):
            asked.append(symbol)
            return closes.get(symbol) or closes["^GSPC"]

        def reader(cfg, video, limits):
            return {"stocks": [{"name": "Gap", "ticker": "GPS", "view": "bullish", "analyst": "Past Person", "basis": "own", "speaker_role": "analyst"}],
                    "_video": {k: video[k] for k in ("id", "title", "channel", "published", "url")}}
        sources = engine.load_sources()
        sources["channels"] = SOURCES["channels"]
        sources["limits"]["videos_per_run"] = 0
        records = {t: {"ticker": t, "analystConsensus": "Buy", "priceTargetUpside": 0.1} for t in sources["base_tickers"]}
        client = demo_data.FakeTipRanks(records, ratings={t: [rating("Ann Example", today - timedelta(days=1))] for t in records})
        with tempfile.TemporaryDirectory() as work, mock.patch("history.fetch", side_effect=OSError("no network")), \
                mock.patch.object(videos, "discover", lambda *a, **k: []):
            demo_data.fill(store, today=today, work=work, log=QUIET)
            status = engine.run(store, {"gemini_api_key": "g"}, sources=sources, now=NOW + timedelta(days=1), log=QUIET, work=work, reader=reader,   # the next day
                                youtube=youtube(PastVideos.UPLOADS), price_fetcher=fetch, tipranks_client=client)
        self.assertTrue(status["ok"], status["errors"])
        self.assertIn("GAP", asked)   # priced, though no card asks for it
        follow = json.loads(store.get("advice", "_follow")["json"])
        self.assertIn("Past Person", follow["analysts"])
        self.assertIn("Ann Example (Example & Co)", follow["analysts"])
        self.assertEqual(status["past_videos"]["back_to"], "2026-11-13")
        self.assertTrue(store.get("street", "2026-11"))
        self.assertFalse([k for k in store.all("history") if k.startswith("street")])


class Reading(unittest.TestCase):
    def test_a_video_refused_three_times_is_given_up_on(self):
        feed = [{"id": vid(n), "title": "Stocks today", "channel": "C", "published": NOW.isoformat(), "url": "u", "short": False, "description": ""} for n in (1, 2)]
        sources = {"channels": [{"name": "C", "url": f"https://www.youtube.com/channel/{CID}"}], "analysts": [],
                   "limits": {"lookback_hours": 36, "videos_per_day": 40, "videos_per_run": 8}}
        state, store = {}, MemoryStore()

        def read(cfg, video, limits):
            if video["id"] == vid(1):
                raise digest.GeminiError(403, "The caller does not have permission")
            return {"stocks": []}
        with mock.patch.object(videos, "discover", lambda s, st, now, log: [dict(v) for v in feed if v["id"] not in st.get("seen", [])]):
            for _ in range(3):
                videos.read_new({}, sources, state, store, NOW, log=QUIET, reader=read, pause=0)
                state["seen"] = [s for s in state["seen"] if s != vid(2)]   # something else to read each time
        self.assertIn(vid(1), state["seen"])

    def test_a_renamed_company_keeps_its_prices(self):
        self.assertEqual(insights.symbol_for("", "GPS", {}), "GAP")
        self.assertEqual(insights.symbol_for("", "VSCO", {}), "VSXY")


if __name__ == "__main__":
    unittest.main()
