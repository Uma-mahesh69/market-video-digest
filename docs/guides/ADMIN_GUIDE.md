# Admin guide: running the beta

For the team (Uma, Anil). Everything here is done from GitHub; there is no admin screen yet.

## Members

| Task | How |
|---|---|
| **Invite someone** | GitHub → Settings → Secrets and variables → Actions → `BETA_MEMBERS` → **Update**. Paste the whole list (one address per line, or commas), with the new address. Then Actions → **Engine** → **Run workflow** (or wait for the next hourly run). Tell them to sign in with that Google account. |
| **Remove someone** | Same, without their address. Access stops on the next run; their saved list stays theirs (they can still delete it). |
| **See who asked to join** | An email "Econova: N new invitation requests" goes to the sending mailbox (or `FEEDBACK_TO`) after the next run. The status page shows the count. All requests: Firebase console → Firestore → `waitlist`. |
| **Read feedback** | An email "Econova feedback: N new notes" after the next run. Each note is then deleted from the database. |

Your own address must be on the list too.

## Is it working?

- **In the app**: Account → **Service status** (`#/status`): last run, errors, videos read, stocks covered,
  TipRanks calls left, members, **active this week**, how many follow experts or practise, invitation requests.
- **On GitHub**: Actions → **Engine**: a run every hour. GitHub emails you when one fails.
- **Live check** (from a computer with Node and Playwright): `node cloud/tests/live.cjs`.

## Changing what Econova reads

`cloud/sources.json`, then commit to master:

- `channels`: YouTube channels (name and `@handle` URL).
- `analysts`: names that always count as analysts.
- `limits`: videos per day and per run, maximum video length, TipRanks batches.
- `email`: the hour (UTC) of the daily email and the weekday of the weekly one.
- `base_tickers`, `packs`: stocks always covered, and the starter lists on the welcome page.

## Emails by hand

Actions → Engine → Run workflow → `mail: daily` (or `weekly`) sends that email now to everyone who wants it.

## Releasing a change

Work on a branch, open a pull request to **master**. The Tests workflow runs; merging deploys the site and the
database rules in about two minutes. Engine changes apply on its next run. Before merging a bigger change, run the
browser test locally ([../engineering/TESTING.md](../engineering/TESTING.md)).

## When something goes wrong

See [../operations/RUNBOOK.md](../operations/RUNBOOK.md).
