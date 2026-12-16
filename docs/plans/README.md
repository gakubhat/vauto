# Plans

In-flight, multi-step work, grouped by topic. One folder per topic, one file per plan: `docs/plans/<topic>/<slug>.md`.

This is not the decision log (`docs/decisions.md`) and not the backlog (`TODO.md`). A plan is for work that spans several changes and needs steps, context and open questions in one place.

## Working on one topic

Load only one topic folder at a time. Start from its plan, follow its **Related** links only as far as needed, and leave the other topics alone. Each topic plan names the flow docs, decision entries and files it touches.

## Index

| Topic | Plan | Status | Depends on |
|---|---|---|---|
| launch | [launch-simplification](launch/launch-simplification.md) (umbrella) | active | - |
| launch | [launch-readiness](launch/launch-readiness.md) | active | - |
| system | [simulated-users](system/simulated-users.md) | active | - |
| system | [dev-whatsapp](system/dev-whatsapp.md) | active | - |
| cities | [localities-and-names](cities/localities-and-names.md) | proposed | - |
| driver-app | [pwa](driver-app/pwa.md) | proposed | - |
| admin | [mobile-admin](admin/mobile-admin.md) | active | - |

## Rules

- List every plan in the index above. `server/tests/docs.test.ts` fails if a plan file under `docs/plans/` is missing from it.
- A new topic gets its own folder and its own plan. Link it from the umbrella plan's topic table.
- A TODO item that has a plan links to it. When the plan is implemented, delete the matching TODO items in the same change.
- A plan ends when it is implemented. Update every relevant doc (flow docs, `docs/overview.md`, `docs/admin.md`, `docs/testing.md`, `docs/status.md`), record the decisions in `docs/decisions.md`, move anything left over to `TODO.md`, then delete the plan file and its index row. History lives in the decisions log and git, not in finished plans.

## Template

    # <Plan title>

    - Status: active | paused | proposed
    - Created: YYYY-MM-DD
    - Related: [other plan](../topic/other.md), D-###, TODO item

    **Goal**: one sentence.
    **Not in scope**: what this plan deliberately leaves out.

    ## Steps
    - [ ] ...

    ## Open questions
    - ...

    ## Log
    - YYYY-MM-DD: ...
