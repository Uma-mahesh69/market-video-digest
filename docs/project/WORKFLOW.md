# How work is managed

*New to this? Read [START_HERE.md](START_HERE.md) first. This page is the formal version.*

GitHub is the system of record: Issues for work, Milestones for releases, a Projects board for visibility, Pull Requests
for review, Releases and tags for versions, Actions for checks. Each member of the team can see a piece of work's
reason, owner, priority, outcome and how it was verified.

## Hierarchy

Product strategy → release (milestone) → epic → feature or user story → task → subtask (a checklist in the task).
Research tasks need not belong to a feature.

## Traceability

Product problem → goal → requirement → epic → feature → task → pull request → test → release.
Every pull request says which issue and requirement it serves and how it was verified.

## Priorities

| | Meaning |
|---|---|
| P0 | Critical blocker, security issue or release-stopping defect |
| P1 | Essential for the approved MVP or current release |
| P2 | Valuable improvement |
| P3 | Optional or future enhancement |

Priority reflects product impact, urgency, evidence and risk, not preference.

## Statuses

BACKLOG → READY → IN PROGRESS → IN REVIEW → TESTING → DONE, plus BLOCKED.

| Move | Allowed when |
|---|---|
| BACKLOG → READY | The definition of ready is met |
| READY → IN PROGRESS | An owner is assigned and starts it |
| IN PROGRESS → IN REVIEW | A pull request is open (or, for research, findings are drafted) |
| IN REVIEW → TESTING | Review is approved |
| TESTING → DONE | Acceptance criteria are verified and the change is merged |
| any → BLOCKED | A named blocker exists; it is written in the issue |

## Definition of ready

Purpose understood; scope clear; acceptance criteria written; dependencies identified; required product decisions
approved; can be done without major ambiguity.

## Definition of done

Implementation complete (if any); acceptance criteria verified; relevant tests pass; code review done; no unresolved
critical defect; documentation updated; merged through a pull request. A research task is done when findings,
evidence, sources, conclusions and unresolved questions are recorded.

## Milestones and sprints

Milestones are created once release scope is understood; each states its outcome, scope, completion criteria and
dependencies. Research runs continuously with review points. Time-boxed two-week sprints are used for build work once
there is approved scope; every sprint has a goal, an owner per task, a review and a retrospective. Unfinished work is
re-evaluated, not silently carried over.

## Public repository

This repository is public. Issues, pull requests and docs must not contain member details, private figures, interview
notes or legal analysis. Keep those privately and link to them.
