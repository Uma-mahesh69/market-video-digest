# Econova: the complete member journey

From first visit to daily habit, in one picture and then stage by stage. For every page in detail, see the
[member guide](MEMBER_GUIDE.md).

## The whole journey

```mermaid
flowchart TD
  classDef decision fill:#fff4d6,stroke:#b7860b,color:#1f2933
  classDef team fill:#e8eef5,stroke:#52667a,color:#1f2933,stroke-dasharray:4 3
  classDef done fill:#e3f3e8,stroke:#2f7d4f,color:#1f2933

  subgraph s1 [1. Getting in]
    visit([Opens econova-digest.web.app]) --> front[Front page]
    front --> google[Member sign in or<br/>Request an invitation,<br/>with Google]
    google --> member{On the<br/>members list?}
    member -- No --> only[Invitation-only page]
    only -- Wrong account --> google
    only --> ask[Ask for an invitation]
    ask --> invite[Team adds the address;<br/>access starts on the next<br/>hourly run]
    invite -- Signs in again --> google
  end

  subgraph s2 [2. Setting up, first visit]
    first{First visit?}
    first -- Yes --> pick[Pick stocks:<br/>starter list, search<br/>or paste a watchlist]
    pick --> show[Show my dashboard]
  end

  subgraph s3 [3. Today, the daily starting point]
    home[Today: which of my stocks need a look, and why]
    shares[Optional: add shares and price paid<br/>to see portfolio value]
    home -.-> shares -.-> home
  end

  subgraph s4 [4. Exploring]
    stock[Stock page: In short,<br/>Before you decide, chart,<br/>bulls and bears]
    video[Watch the moment<br/>a call was made]
    experts[Experts and shows:<br/>who has been right]
    follow[Follow an expert]
    ideas[Ideas: stocks<br/>beyond my list]
    calendar[Tools: time machine, analysis,<br/>practice, calendar]
    record[Econova's own<br/>track record]
    stock --> video
    experts --> follow
    ideas --> stock
    calendar --> stock
  end

  subgraph s5 [5. Deciding]
    decide{Convinced by<br/>the evidence?}
    practice[Practice portfolio:<br/>buy and sell with<br/>10,000 USD of pretend money]
    broker([Any real trade happens<br/>outside Econova, at the<br/>member's own broker])
    decide -- Wants to test it --> practice
    decide -- Acts on it --> broker
    decide -- Not yet --> wait[Keep watching]
  end

  subgraph s6 [6. Coming back]
    emails[Daily brief after the US close<br/>and Saturday summary]
    change{Something to<br/>look at?}
    emails --> change
  end

  member -- Yes --> first
  first -- No --> home
  show --> home
  home --> stock
  home --> experts
  home --> ideas
  home --> calendar
  home --> record
  stock --> decide
  practice --> home
  wait --> emails
  follow -- New calls appear<br/>on Today and in emails --> emails
  change -- Yes --> home
  change -- No --> emails

  class member,first,decide,change decision
  class invite team
  class show,practice done
```

**How to read it:** rectangles are screens or actions, yellow diamonds are choices, the dashed grey box is done by the
team, and dotted arrows are optional.

## Stage by stage

| Stage | What the member wants | What they do | What Econova gives them |
|---|---|---|---|
| 1. Getting in | "Can I use this?" | Signs in with Google, or asks for an invitation | Access if invited; otherwise a clear page and a one-click request |
| 2. Setting up | "Show me my stocks" | Picks a starter list, searches, or pastes a watchlist | A personal dashboard in about a minute |
| 3. Today | "What changed today?" | Reads one sentence and one entry per stock that needs a look; optionally adds shares | What needs a look, and how much it matters once shares are added |
| 4. Exploring | "Why, and who says so?" | Opens a stock, an expert, ideas, the calendar or the track record | Both sides in the experts' words, with their records and video links |
| 5. Deciding | "What do I do with this?" | Weighs the evidence; may try it in the practice portfolio | Evidence, never advice; no real money moves inside Econova |
| 6. Coming back | "Tell me when it matters" | Reads the emails, follows experts | A daily brief (every weekday, or only on changes) and a Saturday summary |

## Available from anywhere

| Action | Where |
|---|---|
| Search any stock | The search box at the top |
| Change or stop emails | Account → Emails, or the link in every email |
| Download or delete your data | Account → Your data |
| Send feedback to the team | Side menu or Account |
| Switch light or dark | Appearance |
| How it works and glossary | Side menu |

## Optional: with your own AI agent

Team preview today: a member's own AI agent can read Econova's evidence next to their Robinhood or Public account. The
member approves any order, and Econova never trades. See [AI_AGENTS.md](AI_AGENTS.md).

*Econova describes what market experts said and how they have done. It is not personal financial advice, and experts
are often wrong.*
