# Start here: how this project is run, in plain words

This page is for the owner. It explains what each tool is for, what to look at each week, and what the jargon means.
You do not need to read anything else to run the project day to day.

## The three places, and what each is for

| Place | Think of it as | What goes there |
|---|---|---|
| **Notion** ([ECONOVA — Product HQ](https://app.notion.com/p/4393116eab1580a7b006efc775f00f19)) | The notebook | *Why* we build things: what we learned, what we guessed, what we decided |
| **GitHub Issues** ([issues](https://github.com/Uma-mahesh69/market-video-digest/issues)) | The to-do list | *What* needs doing: one issue = one job |
| **GitHub Pull Requests** ([pull requests](https://github.com/Uma-mahesh69/market-video-digest/pulls)) | The "please check my work" pile | A finished change waiting to go live |

The project board ([Econova delivery](https://github.com/users/Uma-mahesh69/projects/1)) is just the to-do list shown as
columns: **To do → Doing → Done**.

Rule of thumb: **if it is a thought, Notion. If it is a job, GitHub.**

## How a change goes live

1. Someone (usually Claude) makes the change on a separate copy, called a **branch**.
2. They open a **pull request**. GitHub runs the automatic tests on it. Green tick = tests passed.
3. You (or Claude, if you said so) press **Merge**. That puts the change into `master`, the main copy.
4. Merging into `master` **updates the live website automatically** within a few minutes.
5. If something breaks, undo it: open the merged pull request and press **Revert**.

## Your weekly 15 minutes

1. Open the [project board](https://github.com/users/Uma-mahesh69/projects/1). Is anything stuck in "Doing"?
2. Open [pull requests](https://github.com/Uma-mahesh69/market-video-digest/pulls). Anything waiting for you to merge?
3. Open Notion's Product HQ. Read "Where we are now". Still true? If not, ask Claude to update it.
4. Pick the **one** most important thing for next week. Usually it is the top of the "Now" list in the
   [roadmap](../product/ROADMAP.md).

## Where we are now (19 December 2026)

- **Done:** the stricter "only real opinions count" rule, and the honest wording ("strength", not "confidence"),
  are live on the site.
- **Now:** check that the new rule works. Take 50 new calls and see if at least 45 are real opinions
  ([issue #35](https://github.com/Uma-mahesh69/market-video-digest/issues/35)).
- **Next, only you can do:** talk to the mentor ([#20](https://github.com/Uma-mahesh69/market-video-digest/issues/20))
  and to 8 to 12 US investors ([#21](https://github.com/Uma-mahesh69/market-video-digest/issues/21)).
- **Not yet:** charging money. We need data licences and a lawyer's opinion first
  ([#28](https://github.com/Uma-mahesh69/market-video-digest/issues/28),
  [#29](https://github.com/Uma-mahesh69/market-video-digest/issues/29)).

## How we decide what to do next: gates

A **gate** is a yes/no test. We do not move to the next stage until the current gate says yes.

| Gate | Question | "Yes" means |
|---|---|---|
| 1. Accuracy | Are our calls real? | 45 of 50 checked calls are real opinions, right direction |
| 2. Demand | Do people want this? | 6 or more interviewees use finance video for stock ideas and want to know who is any good |
| 3. Habit | Do they come back? | With 20+ members, 40% still use it in week four |
| 4. Payment | Will they pay? | 3 people commit to a price |
| 5. Rights | Are we allowed to sell it? | Data licensed, lawyer says OK |

## Labels on issues, decoded

| Label | Means |
|---|---|
| `P0` | Drop everything |
| `P1` | Needed now |
| `P2` | Nice, soon |
| `P3` | Someday |
| `type:research` | Finding something out, not building |
| `type:decision` | A choice someone has to make |
| `type:release-blocker` | Must be solved before we charge money |
| `status:blocked` | Waiting on something; the issue says what |

## Words you will see

| Word | Plain meaning |
|---|---|
| Repository (repo) | The project's folder on GitHub, with its full history |
| `master` | The main copy. Whatever is here is what the website runs |
| Branch | A side copy for working on a change without touching `master` |
| Commit | One saved step of work |
| Pull request (PR) | "Here is my change, please check it and merge it" |
| Merge | Accept the change into `master` |
| Revert | Undo a merged change |
| CI / checks | The automatic tests GitHub runs on every pull request |
| Deploy | Putting the new version on the live website |
| Milestone | A group of issues that together reach one goal |
| Hypothesis | Something we believe but have not proven |
| MVP | The smallest version worth putting in front of users |

## One safety rule

This repository is **public**. Never put member names, emails, interview notes, money figures or legal advice in
GitHub. Those go in Notion (private) and GitHub can link to them.

For the full, formal process (definitions of ready and done, statuses), see [WORKFLOW.md](WORKFLOW.md). You do not
need it day to day.
