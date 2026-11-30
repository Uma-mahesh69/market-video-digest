---
name: econova-design
description: Econova's design system (the "box score" look): colours, IBM Plex type at two widths, spacing, components and writing rules for the web app in cloud/web. Use before adding or changing any screen, style or UI copy in Econova.
---

# Econova design

Before changing anything in `cloud/web` (styles.css, js/app.js, js/pages.js, js/ui.js), read
`docs/design/DESIGN.md` and follow it.

The short version:
- Quiet panels and tables (1px borders, no shadows, radius 8 / 6 / 3 by role). The one loud thing is the scoreboard
  numeral: key figures in IBM Plex Sans at the condensed width (`font-stretch: var(--cond)`), tabular.
- Tokens only (top of `styles.css`): green / red / amber mean Bullish / Bearish / Split and nothing else; navy is
  for action and the current page.
- Sentence case everywhere; no all-caps labels, no filled pills, no gradient decoration, no entrance animations.
- The view is a square mark plus the word (`sig()` in ui.js). Describe experts; never tell the member to buy or sell.
- Check 390px wide, dark mode, and run `node cloud/tests/e2e.cjs`.
