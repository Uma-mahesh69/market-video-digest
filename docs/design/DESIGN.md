# Econova design system

The rules every screen follows. The code is `cloud/web/styles.css` (tokens at the top); this page says why.
Read it before adding or changing UI. A Claude Code skill (`.claude/skills/econova-design/SKILL.md`) points here, so
AI-assisted changes follow it too.

## The idea: a one-minute brief about your own money

The member is a busy person who owns a few stocks and is not a finance expert. So every main page answers a question
they would ask, in a sentence, before it shows any data. The one loud thing is the **money bar** (`.purse`): one block
per stock they own, as wide as its share of their money, solid when the stock needs a look. It says "how much does
this matter to me?" without a number. Everything around it stays quiet.

The order on every page: **the answer, why it matters to you, where it comes from, then the detail, folded.**

What we deliberately avoid: a different shadowed card for every fact, gradient washes, all-caps labels above every
heading, filled "pill" badges, one radius on everything, accenting one word of a headline in colour, and showing the
same fact twice on one page.

## The pages

| Page | The question it answers |
|---|---|
| **Today** | Do any of my stocks need a look? One entry per stock, at most one minute to read. If nothing happened, it says so. |
| **My stocks** | What do I have, and how is it doing? |
| **Check a stock** | I heard a tip. What should I know first? |
| **A stock** | What do experts think? How has the price moved? Is anything coming up? How much does it matter to me? |
| **My portfolio** | Where is my money, and what could hurt it? |
| **More** | Everything else: ideas, calendar, practice, time machine, experts, track record, help, account |

A new feature goes under **More** unless it answers one of the first questions better than what is there. The rules
for what counts as "needs a look" are in `js/brief.js`, with tests in `cloud/tests/brief.test.mjs`.

## Colour

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#EEF1EF` | `#0E1316` | Canvas: a cool green-grey, never cream |
| `--surface` | `#FFFFFF` | `#151C20` | Panels and tables |
| `--ink` / `--ink-2` / `--muted` | `#18222B` / `#394650` / `#65727C` | `#E4EBEE` / `#C0CBD0` / `#8A979E` | Text, three levels only |
| `--line` / `--line-2` | `#D6DDD9` / `#E6EBE8` | `#29343B` / `#20292F` | Panel borders / row dividers |
| `--brand` | `#1D3F73` (navy) | `#B7CCF2` | Primary buttons, the current page, the logo |
| `--link` | `#1E58BD` | `#93B7F7` | Links and focus |
| `--green` | `#127A55` | `#4FC18D` | Positive, gains, "right" |
| `--red` | `#B5352A` | `#EE8174` | Negative, losses, "wrong" |
| `--amber` | `#8F5E0A` | `#DDB054` | Mixed, cautions, results coming |

Colour carries meaning, so it is spent only on meaning: green, red and amber are never decoration, and the navy
appears where you can act. Each signal colour has a `-soft` tint for backgrounds. Body text meets WCAG AA in both
themes. Dark mode follows the device unless the member picks one (Account → Appearance).

## Type

One family, **IBM Plex Sans** (variable, self-hosted: `vendor/ibm-plex-sans-var-latin.woff2`, OFL), at two widths:

| Role | Size / weight | Width |
|---|---|---|
| Hero headline (front page) | 62 / 600, line-height 1.0 | Condensed (82%) |
| Page title, stock name, section headline | 30–34 / 600 | Condensed |
| Key figures: prices, tiles, hit rates | 30–40 / 600, tabular | Condensed |
| Today's headline | 40 / 600 (30 on a phone) | Condensed |
| An entry in the brief / an answer | 18 / 600, 20 / 600 | Normal |
| Panel heading | 15 / 600 | Normal |
| Body | 14 / 400, line-height 1.55; the brief 15 | Normal |
| Labels, table headers, captions | 12–12.5 / 500, sentence case, `--muted` | Normal |

All numbers use tabular figures so columns line up. Prose stays under ~75 characters a line. No all caps; no
letter-spaced labels.

## Space and shape

- **4px grid**: `--s1` 4 … `--s12` 48. Panels pad 20×24; table cells 10; gaps between panels 16.
- **Radii by role**: panels 8, controls 6, marks and tickers 3; only avatars are round.
- **No shadows** on panels: a 1px `--line` border separates them. Shadows are for things that float: menus, modals,
  search results, toasts.
- **Stat tiles** in a row join into one panel with dividers , not separate cards.

## Components

| Component | Rule |
|---|---|
| **The view** (`.sig`) | A 9px square in the signal colour, then the word in that colour: Positive, Mixed, Negative, or a dash. Never a filled pill, never all caps. |
| **A call** (`.pill`) | A small ▲ or ▼ (or a dash for neutral) and the word: positive, negative, neutral, mixed. |
| **Ticker** (`.badge`) | Condensed, navy on a navy tint, 3px radius; a link turns solid on hover. |
| **Money bar** (`purse()`) | One block per stock owned, width = share of money, solid = needs a look (or the stock this page is about). Small holdings share the last block. |
| **Brief entry** (`entry()`) | What happened, why it matters to this person, one next step, the source. One per stock; a second reason becomes "Also". |
| **Answer sheet** (`sheet()`) | Question on the left, a short answer and one line under it. For a stock and the portfolio. |
| **Tables** | Sentence-case muted headers, 1px row dividers, numbers right-aligned; rows that open something highlight on hover. On narrow screens the least important columns drop first (`hide-x1…x4`, `hide-s`). |
| **Buttons** | Primary: navy, one per area. Secondary: white with a border. Danger: red text. Labels say what happens ("Add to my stocks", "Send"). |
| **Panels** (`.card`) | White, 1px border, radius 8. A heading only when it adds information. |
| **Accents of state** | A small square mark in the meaning colour before an entry in the brief. |
| **Navigation** | Side menu on the canvas; the current page is a white tab with a navy bar at the edge. Phone: a five-tab bar. |

## Motion

Almost none: a quick fade for modals and a rise for toasts, both off when the device asks for reduced motion. No
entrance animations, no hover effects beyond a background change.

## Writing in the interface

Plain words, sentence case, active voice. Name things as a member would ("calls right", "the experts"). Errors say
what happened and what to do. Every number says what it is measured against ("vs the S&P 500"). Every view is
described, never prescribed: "experts are negative", never "sell".

No trading words before a fold is opened: say positive and negative (not bullish and bearish), "company results" (not
earnings), "price swings" (not volatility). The browser test checks this. The data and the emails still use bullish,
bearish and split; the emails should follow.

## Checklist for a new screen

1. Tokens only: no new colours, sizes or radii.
2. The answer first, in a sentence a beginner understands; one primary action; detail folded.
3. Works at 390px wide with no sideways scroll; keyboard focus visible.
4. Light and dark both checked.
5. Run the browser test (`node cloud/tests/e2e.cjs`), which checks phone layouts too.

## Advice (team preview)

Only for accounts the database rules allow. Always headed by "Team preview. Members cannot see this until a lawyer has
cleared it."

- **Today:** one card, one line per stock: name, a square mark with the words, one reason under it. What needs doing
  comes first.
- **Stock page:** the words are the one large thing (30px condensed); then Why, What speaks against it, Watch out for,
  and what would change our mind.
- The only words used: Consider buying more, Keep it, Consider selling some, Not enough to say (owned); Worth a closer
  look, No strong reason to buy, Be careful with this one (not owned). No price targets, no percentages of certainty.
- Members' screens keep the old rule: describe, never tell them to buy or sell.
- **Recommendations page** (`#/advice`): grouped by what to do, one reason a line, then "How we decide" in outline.
- **If you had followed them** (`#/follow`): every period in one table beside the S&P 500, losses as large as gains;
  one sentence and a chart for the period chosen; then what to be wary of. Whole dollars only.
- **No screen shows weights, scores or formulas** (all pages, not only the preview). Say the rule in plain words.

