"""Older videos from the same channels, a few a day, so the record does not begin the day the engine did.

YouTube's public feed reaches only a channel's latest 15 uploads; YouTube's Data API lists them all (a free key, and
listing costs almost nothing of its daily allowance). The work goes backwards one day at a time, so what has been read is
always one unbroken stretch up to today. Each day's videos are chosen the way new ones are, by title and description
alone, never by how a call turned out. Every call keeps the date the video was published."""
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

from . import ROOT, videos  # noqa: F401
import digest as dg

API = "https://www.googleapis.com/youtube/v3/"
PAGES_PER_RUN = 60      # pages of 50 uploads listed in one run
BUFFER = 8              # candidates kept for a day, before the short ones are dropped
SHORT_SECONDS = 90


def api(key, path, params, timeout=30):
    """One request. The address holds the key, so it is never put in a message."""
    url = f"{API}{path}?{urllib.parse.urlencode({**params, 'key': key})}"
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        try:
            why = json.loads(err.read().decode("utf-8"))["error"]["message"]
        except Exception:
            why = "no reason given"
        raise RuntimeError(f"YouTube answered HTTP {err.code}: {why[:160]}") from None


def seconds(text):
    """PT12M3S -> 723."""
    m = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?", str(text or ""))
    d, h, mins, s = (int(x or 0) for x in m.groups()) if m else (0, 0, 0, 0)
    return d * 86400 + h * 3600 + mins * 60 + s


def page(call, cid, token):
    """(one page of a channel's uploads, newest first; the next page's token or None)."""
    data = call("playlistItems", {"part": "snippet,contentDetails", "playlistId": "UU" + cid[2:], "maxResults": 50,
                                  **({"pageToken": token} if token else {})})
    out = []
    for item in data.get("items") or []:
        about, details = item.get("snippet") or {}, item.get("contentDetails") or {}
        vid, when = details.get("videoId"), details.get("videoPublishedAt")
        if re.fullmatch(r"[\w-]{11}", vid or "") and when:   # private and deleted videos come without a date
            out.append({"id": vid, "title": about.get("title") or "", "channel": about.get("channelTitle") or "", "published": when,
                        "url": f"https://www.youtube.com/watch?v={vid}", "description": (about.get("description") or "")[:600]})
    return out, data.get("nextPageToken")


def fill(progress, channels, analysts, call, budget):
    """List every channel back past the day in hand, keeping each later day's best candidates. False when this run's
    pages ran out first."""
    target = progress["next"]
    while True:
        behind = [(name, cid) for name, cid in channels
                  if not (c := progress["channels"].setdefault(cid, {"token": None, "oldest": "", "end": False}))["end"]
                  and (not c["oldest"] or c["oldest"] >= target)]
        if not behind:
            return True
        for name, cid in behind:
            if budget[0] <= 0:
                return False
            budget[0] -= 1
            at = progress["channels"][cid]
            found, token = page(call, cid, at["token"])
            for v in found:
                day = v["published"][:10]
                if not progress["floor"] <= day <= target:
                    continue
                v["channel"] = v["channel"] or name
                v["rank"] = videos.rank(v, analysts)
                del v["description"]   # only needed to rank it; months of them would not fit in one database document
                if v["rank"] > 0:
                    queue = progress["days"].setdefault(day, [])
                    queue.append(v)
                    queue.sort(key=lambda x: -x["rank"])
                    del queue[BUFFER:]
            at["token"], at["end"] = token, not token
            if found:
                at["oldest"] = min(v["published"][:10] for v in found)


def run(key, cfg, sources, state, store, known, now, log=print, reader=videos.read, call=None, pause=13):
    """Read a few older videos. `known` is the ids already read with today's questions. Returns the notes made.
    Where it has got to is its own document (engine/backfill), with a short note of it in `state`."""
    limits = sources["limits"]
    goal = limits.get("backfill_days", 0)
    if not goal or not cfg.get("gemini_api_key") or not (key or call):
        return []
    today = now.date().isoformat()
    if state.get("gemini_limit_day") == today:
        log("Past videos: Gemini's allowance is used up for today")
        return []
    call = call or (lambda path, params: api(key, path, params))
    progress = store.get("engine", "backfill") or {"next": (now.date() - timedelta(days=2)).isoformat(),
                                                   "floor": (now.date() - timedelta(days=goal)).isoformat(), "days": {}, "channels": {}}
    try:
        return _read(cfg, sources, state, store, progress, known, today, log, reader, call, pause)
    finally:   # whatever went wrong, what was listed and read is not forgotten
        store.set("engine", "backfill", progress)
        state["past_videos"] = {"back_to": progress.get("done_to"), "goal": progress["floor"]}


def _read(cfg, sources, state, store, progress, known, today, log, reader, call, pause):
    limits = sources["limits"]
    used = progress.setdefault("used", {})
    if used.get("day") != today:
        used.update(day=today, count=0)
    room = min(limits["backfill_per_run"], limits["backfill_per_day"] - used["count"])
    ids = state.setdefault("channel_ids", {})
    channels = [(c["name"], dg.channel_id(c["url"], {"channel_ids": ids})) for c in sources["channels"]]
    made, budget = [], [PAGES_PER_RUN]
    while room > 0 and progress["next"] >= progress["floor"]:
        target = progress["next"]
        if not fill(progress, channels, sources["analysts"], call, budget):
            break
        queue = progress["days"].get(target) or []
        if queue and progress.get("picked") != target:   # choose the day's videos once
            queue = [v for v in queue if v["id"] not in known]
            if queue:
                got = call("videos", {"part": "contentDetails", "id": ",".join(v["id"] for v in queue), "maxResults": 50})
                length = {i.get("id"): seconds((i.get("contentDetails") or {}).get("duration")) for i in got.get("items") or []}
                queue = [v for v in queue if length.get(v["id"], 0) >= SHORT_SECONDS][:limits["backfill_per_history_day"]]
            progress["days"][target], progress["picked"] = queue, target
        while queue and room > 0:
            video = queue[0]
            try:
                notes = reader(cfg, video, limits)
            except dg.Skip as err:
                log(f"  past video skipped for good: {video['title'][:60]} ({err})")
                queue.pop(0)
                continue
            except Exception as err:
                log(f"  past video not read this time: {video['title'][:60]} ({type(err).__name__}: {str(err)[:140]})")
                if isinstance(err, dg.GeminiError) and err.code == 429:
                    state["gemini_limit_day"] = today
                else:
                    video["tries"] = video.get("tries", 0) + 1
                    if video["tries"] >= 3:
                        queue.pop(0)
                room = 0
                break
            queue.pop(0)
            room -= 1
            used["count"] += 1
            notes["_video"]["late"] = True   # read well after it was published
            store.set("videos", video["id"], {"published": video["published"], "channel": video["channel"], "title": video["title"],
                                              "notes": json.dumps(notes, ensure_ascii=False, separators=(",", ":"))})
            made.append(notes)
            log(f"  read from {video['published'][:10]}: {video['channel']}: {video['title'][:60]} ({len(notes.get('stocks') or [])} stock calls)")
            if pause:
                time.sleep(pause)
        if queue:
            break
        progress["days"].pop(target, None)
        progress["done_to"] = target
        progress["next"] = (date.fromisoformat(target) - timedelta(days=1)).isoformat()
    log(f"Past videos: {len(made)} read; complete back to {progress.get('done_to') or 'not yet'} (aiming for {progress['floor']})")
    return made
