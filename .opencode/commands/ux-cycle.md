---
description: One UX cycle - find, triage, checkpoint, fix, verify
---

Run one UX cycle over $ARGUMENTS.

Read the argument:
- a scenario name (`S3`, `paired`, `rider`, `driver`, `double-pick`, ...) -> run
  it first as the find step, then triage what it produces;
- issue IDs (`UX-031 UX-033`) -> skip the find step, work those;
- empty or `all` -> if the register has open issues, work them; if it is empty,
  run the default find step (`paired`).

1. **Baseline** - `cd server && npm test`; if it is red, stop and report: fixing
   UX issues on a broken baseline hides the real cause.
2. **Find** (when needed) - run the scenario: `/ux-test <S#>` for the informed
   catalog or `/ux-run <scenario>` for the naive world. Record its findings as
   new register rows with the next free IDs, each with a Repro and a Done-when.
   Never re-file a known issue - link it instead.
3. **Triage** - launch the `ux/designer` subagent for the selected IDs (the
   work `/ux-triage` describes). Wait for its report.
4. **Checkpoint** - show the recommended-fix table and ask which IDs to
   proceed with (default: all recommended). Do not change code before the
   answer. Skip this only if the user explicitly asked for an unattended run.
5. **Fix** - for each approved ID, follow `.opencode/commands/fix-ux.md`:
   replay the Repro, failing test first, fix, mark the row `in_review` with
   evidence, then `npm test` + `npm run check:docs`.
6. **Verify** - launch the `ux/verifier` subagent for the fixed IDs (the work
   `/ux-verify` describes), independent of the fixer. It moves each row to
   `resolved` or back to `open`.
7. **Report** - a table: ID -> triage -> fix -> verification, plus anything
   reopened and why.

Stop after one cycle: do not start IDs the triage did not cover.
