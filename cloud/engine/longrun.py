"""The long run: decades of month-end prices for every stock covered, for the time machine and the stock page.

One document a stock, history/{ticker}: {"m0", "c", "a", "at"} (see app/history.py), plus the S&P 500 fund (SPY) and
the dollar in rupees (INR=X), which the time machine compares with. A month-end series changes slowly, so each stock is
fetched again once a week, a limited number a run: users' stocks and stocks just asked for first. The latest price in
between comes from the daily closes, which the web app already has. The series are kept in the engine's work folder
too, so a run reads nothing back from Firestore unless that folder is gone."""
import json
import time
from datetime import date

from .store import doc_id
import history

EXTRA = (history.BENCHMARK, history.FX_INR)
STALE_DAYS = 7
PER_RUN = 100


def _folder(work):
    d = work.dir / "history"
    d.mkdir(exist_ok=True)
    return d


def load(store, work, log=print):
    """Every stored series, {ticker: series}, from the work folder (or from Firestore when the folder is gone)."""
    folder = _folder(work)
    # an empty folder is read back from Firestore even when the rest of the cache is there: otherwise a series fetched
    # by a run with another cache (or before the folder existed) would be marked fetched yet be missing for a week
    if not any(folder.iterdir()):
        got = store.all("history") or {}
        for doc in got.values():
            if doc.get("t"):
                (folder / f"{doc_id(doc['t'])}.json").write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
        log(f"History: {len(got)} loaded from Firestore (no local cache)")
    out = {}
    for f in folder.glob("*.json"):
        try:
            doc = json.loads(f.read_text(encoding="utf-8"))
        except ValueError:
            continue
        if doc.get("t") and doc.get("a"):
            out[doc["t"]] = doc
    return out


def due(state, wanted, first, today):
    """The tickers to fetch this run: never fetched, or not for STALE_DAYS; the benchmarks, then `first`, then the rest."""
    seen = state.get("history") or {}
    first = set(first)

    def stale(t):
        try:
            return (today - date.fromisoformat(seen[t])).days >= STALE_DAYS
        except (KeyError, TypeError, ValueError):
            return True
    order = list(dict.fromkeys([*EXTRA, *[t for t in wanted if t in first], *wanted]))
    return [t for t in order if stale(t)]


def refresh(store, state, work, wanted, first, today, log=print, fetcher=None, per_run=PER_RUN, pause=0.15):
    """Fetch what is due (at most per_run), store it, and return every series: {ticker: series}. Never raises."""
    have = load(store, work, log)
    fetcher = fetcher or history.fetch
    seen = state.setdefault("history", {})
    todo = due(state, wanted, first, today)[:per_run]
    done, failed = 0, []
    for t in todo:
        seen[t] = today.isoformat()   # tried today: a stock Yahoo does not know is asked again in a week, not every run
        try:
            got = fetcher(t)
            doc = {"t": t, "m0": got["m0"], "c": got["c"], "a": got["a"], "at": today.isoformat()}
            store.set("history", doc_id(t), doc)
            (_folder(work) / f"{doc_id(t)}.json").write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
            have[t] = doc
            done += 1
        except Exception as err:
            failed.append(t)
            if len(failed) <= 3:
                log(f"History: {t}: {type(err).__name__}: {str(err)[:120]}")
        if pause and fetcher is history.fetch:
            time.sleep(pause)
    # forget what is no longer covered, so the state stays small
    keep = set(wanted) | set(EXTRA)
    for t in [t for t in seen if t not in keep]:
        del seen[t]
    if todo:
        log(f"History: {done} of {len(todo)} fetched; {len(due(state, wanted, first, today))} waiting their turn")
    return have
