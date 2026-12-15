---
description: Fix open UX issues from the register, mark them for review, rerun tests
---

Work the UX issue register at `docs/reviews/ux-issues.md`.
$ARGUMENTS (empty or `all` = every open issue; otherwise the IDs given, e.g.
"UX-031 UX-033").

For each issue, one at a time:

1. Read its row, its Repro, its Done-when, and its source (the run folder link
   or the note).
2. **Reproduce it before changing code** by replaying the Repro: run the named
   beat file with the director, or redo the turn sequence with the `emu` tools
   (`cd server && npm run emu`, board via `emu_open`). Reseed first if the
   phones are dirty (`npm run seed` - say so, it replaces local data). If no
   Repro exists, add one to the register from what you had to do to see the
   issue, then fix it.
3. Write the failing test first (a flow test if it needs the database, a unit
   test if not), confirm it fails for the right reason, then fix the code.
   Never weaken a check to make it pass.
4. Check the row's **Done-when** criterion - it is the definition of fixed, and
   a passing test or a clean replay must show it. Then update the register row
   in the same change:
   - `in_review` once the fix is in and the suites pass, with the evidence
     (the test name and/or the commit). Never mark it `resolved` - only
     `/ux-verify` can, after checking it independently;
   - `deliberate` only with a new `D-###` entry in `docs/decisions.md`;
   - otherwise leave it `open` with a short note on what you learned.
5. If a fix changes a flow, follow `server/src/state/flows/AGENTS.md`:
   `docs/flows/transitions.json`, regenerate diagrams, update the flow docs,
   edge cases and the button table.

When every selected issue is done:

- Run `cd server && npm test` and `npm run check:docs`; both must pass.
- Report a table: ID -> status -> evidence, plus anything left open and why.
