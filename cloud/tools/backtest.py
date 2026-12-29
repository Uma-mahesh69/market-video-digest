"""Would the advice rules have been any good? Replays them month by month over past years and measures the three
months that followed, against the S&P 500 fund (SPY).

    python cloud/tools/backtest.py --years 5 --cache /tmp/backtest        (needs data.sec.gov and Yahoo)

Only the checks whose past can be known are replayed: the price's direction, and sales, profit and debt as filed by
that date (the SEC records the day each figure was filed). Expert opinions, Wall Street's ratings and price targets and
serious filings are NOT in it: there is no honest history of them here. So this tests part of the method, not all of
it. Two more cautions, printed with every result: the companies are ones that are large today, which flatters the past
(compare each view with "every stock", not with zero); and monthly checks of three-month results overlap, so the
counts are far less independent than they look."""
import argparse
import json
import statistics
import sys
import time
import urllib.parse
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "app"))
from cloud.engine import advice, brain, sec  # noqa: E402
import patterns  # noqa: E402
import prices  # noqa: E402

AHEAD = 63   # trading days: about three months
BENCHMARK = "SPY"


def yahoo(symbol, years):
    """[[day, close adjusted for splits and dividends]], oldest first."""
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}?range={years}y&interval=1d&events=div%2Csplit"
    res = json.loads(prices.get(url, timeout=40))["chart"]["result"][0]
    closes = res["indicators"]["adjclose"][0]["adjclose"]
    return [[datetime.fromtimestamp(t, timezone.utc).date().isoformat(), c] for t, c in zip(res["timestamp"], closes) if c]


def check_days(market, years):
    """The first trading day of each month that has a full AHEAD days after it, over the last `years` years."""
    days, seen, out = [d for d, _ in market], set(), []
    since = (date.fromisoformat(days[-1]) - timedelta(days=365 * years)).isoformat()
    for i, d in enumerate(days):
        if d >= since and d[:7] not in seen and i + AHEAD < len(days):
            seen.add(d[:7])
            out.append((d, days[i + AHEAD]))
    return out


def replay(ticker, closes, market, facts, sector, years):
    """One stock: at each check day, the view from what was known then, and how it then did against the market."""
    out, at = [], {d: c for d, c in closes}
    mk = {d: c for d, c in market}
    for day, end in check_days(market, years):
        known = [r for r in closes if r[0] <= day]
        if len(known) < 210 or day not in at or end not in at:
            continue
        card = {"ticker": ticker, "sector": sector, "company": sec.fundamentals(facts, day),
                "patterns": patterns.analyse(known[-300:], [r for r in market if r[0] <= day][-300:]), "signal": "none", "street": None}
        card["checks"] = brain.company_checks(card)
        excess = (at[end] / at[day] - mk[end] / mk[day]) * 100
        out.append({"t": ticker, "d": day, "lean": advice.assess(card)["lean"], "excess": excess})
    return out


def table(rows):
    """[(view, how many, % that beat the market, average lead, middle lead)]"""
    out = []
    for name in ("add", "keep", "reduce", "unsure", "every stock"):
        xs = [r["excess"] for r in rows if name in (r["lean"], "every stock")]
        if xs:
            out.append((name, len(xs), round(100 * sum(x > 0 for x in xs) / len(xs)), round(statistics.mean(xs), 1), round(statistics.median(xs), 1)))
    return out


def show(title, rows):
    print(f"\n{title}\n{'view':<12}{'checks':>8}{'beat market':>13}{'average':>10}{'middle':>9}")
    for name, n, beat, mean, middle in table(rows):
        print(f"{name:<12}{n:>8}{str(beat) + '%':>13}{mean:>+9.1f}%{middle:>+8.1f}%")


def main():
    ap = argparse.ArgumentParser(description="Replay the advice rules over past years.")
    ap.add_argument("--years", type=int, default=5)
    ap.add_argument("--cache", default=str(ROOT / ".engine-cache" / "backtest"))
    ap.add_argument("tickers", nargs="*", help="default: the stocks the engine always covers")
    args = ap.parse_args()
    sources = json.loads((ROOT / "cloud" / "sources.json").read_text(encoding="utf-8"))
    wanted = [t.upper() for t in args.tickers] or list(dict.fromkeys([*sources["base_tickers"], *(t for p in sources.get("packs") or [] for t in p["tickers"])]))
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)

    def kept(name, fn):
        f = cache / name
        if f.exists():
            return json.loads(f.read_text(encoding="utf-8"))
        got = fn()
        f.write_text(json.dumps(got, separators=(",", ":")), encoding="utf-8")
        time.sleep(0.15)   # both services ask readers not to hurry
        return got

    numbers = sec.ciks(kept("tickers.json", lambda: sec.get_json(sec.TICKERS_URL)))
    market = kept(f"{BENCHMARK}_{args.years + 1}.json", lambda: yahoo(BENCHMARK, args.years + 1))
    rows, left_out = [], []
    for t in wanted:
        if t not in numbers:   # funds, indexes and foreign listings have no filed figures
            left_out.append(t)
            continue
        try:
            closes = kept(f"{t}_{args.years + 1}.json", lambda: yahoo(t, args.years + 1))
            facts = kept(f"{t}_facts.json", lambda: sec.get_json(sec.FACTS_URL.format(cik=numbers[t])))
            about = kept(f"{t}_about.json", lambda: {"sic": (sec.get_json(sec.SUBMISSIONS_URL.format(cik=numbers[t])) or {}).get("sic")})
            sector = "Financials" if str(about.get("sic") or "").startswith("6") else ""
            rows += replay(t, closes, market, facts, sector, args.years)
        except Exception as err:
            left_out.append(t)
            print(f"{t}: left out ({type(err).__name__}: {str(err)[:100]})", file=sys.stderr)
    if not rows:
        raise SystemExit("Nothing could be replayed.")
    print(f"{len({r['t'] for r in rows})} companies, {len(rows)} monthly checks, {min(r['d'] for r in rows)} to {max(r['d'] for r in rows)}."
          f" Left out: {', '.join(left_out) or 'none'}.")
    show("All years", rows)
    for year in sorted({r["d"][:4] for r in rows}):
        show(year, [r for r in rows if r["d"][:4] == year])
    print("\nRead with care: today's large companies only; overlapping checks; experts, Wall Street and filings not replayed;"
          "\nno costs or taxes. A difference of a point or two between views is noise.")


if __name__ == "__main__":
    main()
