# Econova

**Know what matters to your stocks, in a minute a day.**

Econova watches the finance shows on TV and YouTube every day, notes every stock call (who, which stock, which way,
why, and the moment), checks how each one turned out against the S&P 500, and tells members where the experts with
real track records stand on the stocks they own: **Positive, Mixed or Negative**, with the evidence behind it. It grades
its own signal too, misses included.

Live at **https://econova-digest.web.app** · private beta, invitation only.

![Today: which of your stocks need a look, and why](docs/img/cloud-home.png)

## What members get

- **Where the experts stand** on each stock, weighted by who has been right, with both sides quoted and linked.
- **Who has been right about it**, per stock, per expert and per show.
- **A one-minute brief**: which of your stocks need a look today and why, in plain words. Information, not advice (an advice preview is built and closed to members until a lawyer clears it).
- **Econova's track record**: the signal replayed and live, and what $10,000 would have become.
- **A practice portfolio** with $10,000 of pretend money, **prediction-market odds** next to the experts, and a short
  email after the market closes, with calls from the experts they follow.
- **For AI agents**: a read-only MCP server, so a member's own trading agent can use Econova's evidence.

## The workspace

| Folder | What is there |
|---|---|
| [`docs/`](docs/README.md) | **All documentation**: product, member and admin guides, architecture with diagrams, methodology, operations |
| [`cloud/`](cloud/README.md) | The product: `web/` (the site), `engine/` (the hourly job), `agent/` (MCP server), `firestore.rules`, `sources.json` |
| `app/` | Shared modules the engine uses (scoring, prices, TipRanks, Gemini). The rest is the retired desktop version |
| `tests/` | Unit tests: `python -m pytest tests` |
| `.github/workflows/` | Engine (hourly), deploy (on merge to master), tests |
| `archive/`, `services/`, `tools/`, `install*` | The retired desktop version ([docs/legacy](docs/legacy/README.md)) |

## Start here

- **Owner, running the project:** [docs/project/START_HERE.md](docs/project/START_HERE.md), plain-words guide to Notion, GitHub and what to do each week.
- **New to the product:** [docs/product/PRODUCT.md](docs/product/PRODUCT.md), then [the member guide](docs/guides/MEMBER_GUIDE.md).
- **Running the beta:** [docs/guides/ADMIN_GUIDE.md](docs/guides/ADMIN_GUIDE.md).
- **Developing:** [docs/engineering/ARCHITECTURE.md](docs/engineering/ARCHITECTURE.md) and [cloud/README.md](cloud/README.md).
- **What changed:** [CHANGELOG.md](CHANGELOG.md).

*Econova describes what market experts said and how they have done. It is not personal financial advice, and experts
are often wrong.*
