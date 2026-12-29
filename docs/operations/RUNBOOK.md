# Runbook: when something goes wrong

Symptom first, then the likely cause and the fix. The engine never stops the whole run for one failed step; the
error shows on the status page (`#/status`) and in the Actions log.

| Symptom | Likely cause | Fix |
|---|---|---|
| Status page: last run is hours old | Engine runs failing or GitHub Actions paused | Actions → Engine: open the latest run. Scheduled workflows pause after 60 days without a commit: run it once by hand. |
| `Videos: ... 429` or quota errors | Gemini's daily limit | Wait for the next day, or lower `videos_per_day` in `cloud/sources.json`; a paid key lifts it |
| No new videos for a channel | Channel handle changed | Fix the URL in `cloud/sources.json` |
| Prices a day behind | Yahoo had not published the close yet | Nothing: a stock is retried every 2 hours until the close is in |
| `SEC: not read` or `SEC answered 403` | The SEC turned the request away, or was down | Add the `SEC_CONTACT` secret (DEPLOY.md, step 3). Company figures stay as they were until it works |
| `TipRanks: ...` errors, or ratings not refreshing | Monthly allowance used up, or the key expired | Status shows calls left; ratings refresh again next month. New key: update `TIPRANKS_API_KEY` |
| `Odds: ... not read` | Kalshi unreachable or a series renamed | The last odds stay. If a series was renamed, update `SERIES` in `cloud/engine/odds.py` |
| No emails | Wrong Gmail app password, or Gmail's 500-a-day limit | Check `SMTP_USER` / `SMTP_PASSWORD` (an app password, no spaces); the log says `SMTPAuthenticationError` |
| A member sees "invitation-only" | No `members` document with their address, a different Google account, or a capital letter in the document ID | Check the spelling in Firestore > `members` (lower case, no spaces); the document ID must match the address exactly |
| Site not updated after a merge | Deploy workflow failed | Actions → Deploy website: re-run; check `FIREBASE_SERVICE_ACCOUNT` |
| A wrong ticker for a company | Gemini named a company we could not match | Search in the app works by name; report it; matching rules are in `app/insights.py` (`symbol_for`) |

## Rebuilding

The shared data (cards, charts, market pages) can always be rebuilt: delete the engine cache in Actions → Caches and
run the engine. Members' own lists cannot be rebuilt; Firestore backups need the paid plan
([../product/LAUNCH_READINESS.md](../product/LAUNCH_READINESS.md)).

## Rotating a secret

Create the new key at its source, paste it into the GitHub secret, run the engine once, then revoke the old key.
For the service account: Firebase console → Project settings → Service accounts → Generate new private key; delete the
old one in Google Cloud → IAM → Service accounts → Keys.
