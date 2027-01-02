---
name: econova-design
description: Econova's design system (the one-minute brief): page structure, colours, IBM Plex type at two widths, spacing, components and writing rules for the web app in cloud/web. Use before adding or changing any screen, style or UI copy in Econova.
---

# Econova design

Before changing anything in `cloud/web` (styles.css, js/app.js, js/pages.js, js/ui.js), read
`docs/design/DESIGN.md` and follow it.

The short version:
- Every main page answers a member's question in one plain sentence first; why it matters to them next; detail folded.
- The one loud thing is the money bar (`purse()` in brief-views.js). Quiet panels around it (1px borders, no shadows,
  radius 8 / 6 / 3 by role).
- Tokens only (top of `styles.css`): green / red / amber mean Positive / Negative / Mixed and nothing else; navy is
  for action and the current page.
- No trading words before a fold: positive and negative, not bullish and bearish. New features go under More.
- Sentence case everywhere; no all-caps labels, no filled pills, no gradient decoration, no entrance animations.
- The view is a square mark plus the word (`sig()` in ui.js). Never show weights, scores or formulas.
  Describe experts; never tell the member to buy or sell. The
  one exception is the advice preview, closed to members until legal clearance (DESIGN.md, "Advice").
- Check 390px wide, dark mode, and run `node cloud/tests/e2e.cjs`.
