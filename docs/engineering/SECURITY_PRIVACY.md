# Security and privacy

## Who can do what

The database rules (`cloud/firestore.rules`) are the security boundary: the web app is public code, so everything
that matters is enforced by Firestore itself.

| Who | Can read | Can write |
|---|---|---|
| Anyone, signed out | Nothing (the front page is static) | Nothing |
| Signed in, **not a member** | Whether they are a member; their own invitation request; their own old account | One invitation request in their own name; delete their old account |
| **Member** (address in `members/`, verified email) | Stock cards, charts, long price histories, market pages; their own account | Their own account, in a fixed shape (at most 60 stocks, 50 follows, a practice portfolio of 60 holdings and 200 trades); requests to cover a stock; feedback in their own name |
| The engine (service account) | Everything | Everything (not bound by the rules) |

Nobody can read the members list, other members' accounts, feedback, invitation requests of others, the video notes,
the email log or the engine's state from a browser. The browser test (`cloud/tests/e2e.cjs`) checks each of these.

## Secrets

All in GitHub → Settings → Secrets → Actions; never in the repository, which is public.

| Secret | For |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | The engine and deploys: full database access |
| `GEMINI_API_KEY` | Reading videos |
| `TIPRANKS_API_KEY` | Wall Street ratings |
| `SMTP_USER`, `SMTP_PASSWORD` | Sending emails (a Gmail app password) |
| `SEC_CONTACT` (optional) | Name and email sent to the SEC with each request, as it asks |
| `members` (Firestore) | The invited addresses, added and removed by the team in the Firebase console; not in the public repository |

Optional settings: `FEEDBACK_TO` (where feedback and invitation requests go), `MAIL_FROM_NAME`, `SITE_URL`.

## What we keep about a member

Google name, email and photo; their stocks and any shares and prices they typed; the experts they follow; their
practice portfolio; their email choices; the last day they opened the app. Feedback is emailed to the team and then
deleted. Invitation requests are kept until the team decides. Members can download or delete everything from Account.
Holdings never leave the member's own document; the engine never uses them. The privacy policy is
`cloud/web/privacy.html`.

## Known gaps (see [../product/LAUNCH_READINESS.md](../product/LAUNCH_READINESS.md))

No App Check yet; no scheduled backups (members' lists cannot be rebuilt); Gmail sending limits; the privacy policy and
terms need a lawyer's read before a public launch.
