# Econova design system

The rules every screen follows. The code is `cloud/web/styles.css` (tokens at the top); this page says why.
Read it before adding or changing UI. A Claude Code skill (`.claude/skills/econova-design/SKILL.md`) points here, so
AI-assisted changes follow it too.

## The idea: a box score for market experts

Sports box scores are the original record of who performed: dense, numerical, ranked, legible at a glance. Econova
is that for the experts on finance TV. So the interface is **quiet panels and tables**, and the one loud thing is the
**scoreboard numeral**: the figures that matter (a view, a confidence, a hit rate, a price, a portfolio value) set
large in IBM Plex Sans at its condensed width. Everything else stays calm so those numbers carry the page.

What we deliberately avoid: a different shadowed card for every fact, gradient washes, all-caps labels above every
heading, filled "pill" badges, one radius on everything, accenting one word of a headline in colour.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#EEF1EF` | `#0E1316` | Canvas: a cool green-grey, never cream |
| `--surface` | `#FFFFFF` | `#151C20` | Panels and tables |
| `--ink` / `--ink-2` / `--muted` | `#18222B` / `#394650` / `#65727C` | `#E4EBEE` / `#C0CBD0` / `#8A979E` | Text, three levels only |
| `--line` / `--line-2` | `#D6DDD9` / `#E6EBE8` | `#29343B` / `#20292F` | Panel borders / row dividers |
| `--brand` | `#1D3F73` (navy) | `#B7CCF2` | Primary buttons, the current page, the logo |
| `--link` | `#1E58BD` | `#93B7F7` | Links and focus |
| `--green` | `#127A55` | `#4FC18D` | Bullish, gains, "right" |
| `--red` | `#B5352A` | `#EE8174` | Bearish, losses, "wrong" |
| `--amber` | `#8F5E0A` | `#DDB054` | Split, cautions |

Colour carries meaning, so it is spent only on meaning: green, red and amber are never decoration, and the navy
appears where you can act. Each signal colour has a `-soft` tint for backgrounds. Body text meets WCAG AA in both
themes. Dark mode follows the device unless the member picks one (Account → Appearance).

## Type

One family, **IBM Plex Sans** (variable, self-hosted: `vendor/ibm-plex-sans-var-latin.woff2`, OFL), at two widths:

| Role | Size / weight | Width |
|---|---|---|
| Hero headline (front page) | 62 / 600, line-height 1.0 | Condensed (82%) |
| Page title, stock name, section headline | 30–34 / 600 | Condensed |
| Scoreboard figures: tiles, confidence, prices, hit rates | 30–52 / 600, tabular | Condensed |
| Panel heading | 15 / 600 | Normal |
| Body | 14 / 400, line-height 1.55; "In short" 16 / 1.65 | Normal |
| Labels, table headers, captions | 12–12.5 / 500, sentence case, `--muted` | Normal |

All numbers use tabular figures so columns line up. Prose stays under ~75 characters a line. No all caps; no
letter-spaced labels.

## Space and shape

- **4px grid**: `--s1` 4 … `--s12` 48. Panels pad 20×24; table cells 10; gaps between panels 16.
- **Radii by role**: panels 8, controls 6, marks and tickers 3; only avatars are round.
- **No shadows** on panels: a 1px `--line` border separates them. Shadows are for things that float: menus, modals,
  search results, toasts.
- **Stat tiles** in a row join into one panel with dividers (a box-score line), not separate cards.

## Components

| Component | Rule |
|---|---|
| **The view** (`.sig`) | A 9px square in the signal colour, then the word in that colour: Bullish, Split, Bearish, or a dash. Large on the stock page (40px, condensed). Never a filled pill, never all caps. |
| **A call** (`.pill`) | A small ▲ or ▼ (or a dash for neutral) and the word: bullish, bearish, neutral, mixed. |
| **Ticker** (`.badge`) | Condensed, navy on a navy tint, 3px radius; a link turns solid on hover. |
| **Confidence** (`ring()`) | The number as a scoreboard figure, "% confidence", and ten segments filled in the view's colour. |
| **Tables** | Sentence-case muted headers, 1px row dividers, numbers right-aligned; rows that open something highlight on hover. On narrow screens the least important columns drop first (`hide-x1…x4`, `hide-s`). |
| **Buttons** | Primary: navy, one per area. Secondary: white with a border. Danger: red text. Labels say what happens ("Add to my stocks", "Send"). |
| **Panels** (`.card`) | White, 1px border, radius 8. A heading only when it adds information. |
| **Accents of state** | A 4px left border carries meaning: the view on "In short", the direction on big moves. |
| **Navigation** | Side menu on the canvas; the current page is a white tab with a navy bar at the edge. Phone: a five-tab bar. |

## Motion

Almost none: a quick fade for modals and a rise for toasts, both off when the device asks for reduced motion. No
entrance animations, no hover effects beyond a background change.

## Writing in the interface

Plain words, sentence case, active voice. Name things as a member would ("calls right", "the experts"). Errors say
what happened and what to do. Every number says what it is measured against ("vs the S&P 500"). Every view is
described, never prescribed: "the experts are bearish", never "sell".

## Checklist for a new screen

1. Tokens only: no new colours, sizes or radii.
2. One primary action; scoreboard numerals only for the figures that matter.
3. Works at 390px wide with no sideways scroll; keyboard focus visible.
4. Light and dark both checked.
5. Run the browser test (`node cloud/tests/e2e.cjs`), which checks phone layouts too.
