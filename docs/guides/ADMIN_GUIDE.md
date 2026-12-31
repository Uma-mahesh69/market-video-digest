# Admin guide: running the beta

For the team (Uma, Anil). Everything here is done from GitHub; there is no admin screen yet.

## Members

| Task | How |
|---|---|
| **Invite someone** | Firebase console → Firestore → `members` → **Add document**. The Document ID is their Google address, in lower case (for example `name@gmail.com`); leave the fields empty. Access is immediate. Tell them to sign in with that Google account. |
| **Remove someone** | Firestore → `members` → open their document → **Delete**. Access stops at once; their saved list stays theirs (they can still delete it). |
| **See who asked to join** | An email "Econova: N new invitation requests" goes to the sending mailbox (or `FEEDBACK_TO`) after the next run. The status page shows the count. All requests: Firebase console → Firestore → `waitlist`. |
| **Read feedback** | An email "Econova feedback: N new notes" after the next run. Each note is then deleted from the database. |

Your own address must be on the list too.

## The advice preview (team only)

It covers the recommendations (on Today, on each stock, and on their own page) and "If you had followed the experts".

Advice ("Consider buying more", "Keep it", "Consider selling some") is **not for members** until a lawyer has said yes.

| Task | How |
|---|---|
| **Let a team member see it** | Firestore → `members` → their document → **Add field** `advice`, type **boolean**, value **true**. They reload the page. |
| **Take it away** | Set that field to **false**, or delete it. |
| **Open it to every member** (only after legal clearance) | Firestore → start a collection `config` → Document ID `advice` → field `open`, boolean, **true**. Delete the document to close it again. |

Do not send screenshots of the advice to people outside the team.

## Is it working?

- **In the app**: Account → **Service status** (`#/status`): last run, errors, videos read, stocks covered,
  TipRanks calls left, **how far back past videos are read**, stocks with analyst ratings, members, **active this week**,
  how many follow experts or practise, invitation requests.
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
