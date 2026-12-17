## What and why

Closes #

## Requirement or decision this traces to

## How it was verified (commands run and actual results)

- [ ] `python -m unittest -q`
- [ ] `node --test cloud/tests/whatif.test.mjs cloud/tests/portfolio.test.mjs` and `node --check cloud/web/js/*.js`
- [ ] Acceptance criteria of the linked issue checked one by one
- [ ] Docs updated where behaviour changed

## Risk and rollback

Does this touch `cloud/firestore.rules`, a deploy workflow, secrets or member data? Merging to `master` deploys the site and rules.
