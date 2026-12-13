# Plans

In-flight, multi-step work. One file per plan: `docs/plans/<slug>.md`.

This is not the decision log (`docs/decisions.md`) and not the backlog
(`TODO.md`). A plan is for work that spans several changes and needs steps,
context and open questions in one place.

- List every plan in the index below. `server/tests/docs.test.ts` fails if a
  plan file is missing from it.
- When a plan ends: record its decisions in `docs/decisions.md`, move leftovers
  to `TODO.md`, then delete the file and its index row. History lives in the
  decisions log and git - not in finished plans.

## Index

| Plan | Status |
|---|---|
| (none) | |

## Template

    # <Plan title>

    - Status: active | paused
    - Created: YYYY-MM-DD
    - Related: D-###, TODO item

    **Goal**: one sentence.
    **Not in scope**: what this plan deliberately leaves out.

    ## Steps
    - [ ] ...

    ## Open questions
    - ...

    ## Log
    - YYYY-MM-DD: ...
