"""Tests for Econova's MCP server for AI agents (cloud/agent): the tools on example data, and the protocol."""
import io
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path

import digest
import prices

from cloud.agent import server
from cloud.engine.store import MemoryStore
from cloud.tools import demo_data


class Agent(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        keep = (prices.CACHE, prices.MAX_SYMBOLS, digest.log)
        cls.store = MemoryStore()
        with tempfile.TemporaryDirectory() as w:
            demo_data.fill(cls.store, today=date(2026, 11, 16), work=Path(w), log=lambda m: None)
        prices.CACHE, prices.MAX_SYMBOLS, digest.log = keep
        cls.srv = server.Server(cls.store)

    def call(self, tool, **args):
        r = self.srv.call(tool, args)
        self.assertFalse(r["isError"], r["content"][0]["text"])
        return json.loads(r["content"][0]["text"])

    def test_every_tool_is_read_only_and_answers(self):
        for name, t in self.srv.tools.items():
            self.assertTrue(t["spec"]["annotations"]["readOnlyHint"], name)
        self.assertIn("updated", self.call("econova_about"))
        self.assertTrue(self.call("top_experts", limit=3)["experts"])
        self.assertTrue(self.call("ideas", kind="discussed")["stocks"])
        self.assertIn("ten_thousand", self.call("track_record"))
        self.assertIn("events", self.call("market_odds"))
        self.assertIn("sp500", self.call("market_overview"))

    def test_a_stock_with_its_evidence_and_never_a_yes_or_no(self):
        v = self.call("stock_view", ticker=" nvda ")
        self.assertEqual(v["ticker"], "NVDA")
        self.assertIn(v["experts_view"], ("Bullish", "Split", "Bearish", "No view yet"))
        self.assertTrue(v["who_has_been_right_about_it"] and v["bulls_say"] and v["in_short"])
        self.assertTrue(v["econova_page"].endswith("#/s/NVDA"))
        self.assertNotIn('"yes"', json.dumps(v).lower())
        self.assertFalse(self.call("stock_view", ticker="ZZZZ")["found"])

    def test_a_portfolio_review_most_bearish_first_and_what_is_not_covered(self):
        r = self.call("compare_stocks", tickers=["AAPL", "NVDA", "KO", "NOPE"])
        views = [s["experts_view"] for s in r["stocks"]]
        self.assertEqual(views, sorted(views, key=["Bearish", "Split", "Bullish", "No view yet"].index))
        self.assertEqual(r["not_covered"], ["NOPE"])
        self.assertTrue(self.srv.call("compare_stocks", {"tickers": []})["isError"])

    def test_an_expert_by_part_of_the_name(self):
        name = self.call("top_experts", limit=1)["experts"][0]["expert"]
        e = self.call("expert", name=name.split()[-1].lower())
        self.assertEqual(e["expert"], name)
        self.assertTrue(e["coverage"] and e["recent_calls"])
        self.assertFalse(self.call("expert", name="Nobody Here")["found"])

    def test_the_protocol(self):
        lines = [{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}},
                 {"jsonrpc": "2.0", "method": "notifications/initialized"},
                 {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
                 {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "stock_view", "arguments": {"ticker": "AAPL"}}},
                 {"jsonrpc": "2.0", "id": 4, "method": "prompts/get", "params": {"name": "stock-brief", "arguments": {"ticker": "AAPL"}}},
                 {"jsonrpc": "2.0", "id": 5, "method": "nope"}]
        out = io.BytesIO()
        self.srv.serve(io.BytesIO(("\n".join(json.dumps(m) for m in lines) + "\nnot json\n").encode()), out)
        replies = [json.loads(x) for x in out.getvalue().decode().splitlines()]
        self.assertEqual([r.get("id") for r in replies], [1, 2, 3, 4, 5, None])   # the notification gets no reply
        self.assertIn("never place", replies[0]["result"]["instructions"])
        self.assertEqual(len(replies[1]["result"]["tools"]), 9)
        self.assertIn("AAPL", replies[2]["result"]["content"][0]["text"])
        self.assertIn("AAPL", replies[3]["result"]["messages"][0]["content"]["text"])
        self.assertEqual((replies[4]["error"]["code"], replies[5]["error"]["code"]), (-32601, -32700))


if __name__ == "__main__":
    unittest.main()
