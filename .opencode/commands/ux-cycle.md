---
description: One UX cycle - triage, checkpoint, fix, verify
---

Run one UX cycle over $ARGUMENTS (empty or `all` = every open issue in
`docs/reviews/ux-issues.md`).

1. **Triage** - launch the `ux/designer` subagent with the triage brief for the
   selected IDs (the same work `/ux-triage` describes). Wait for its report.
2. **Checkpoint** - show the recommended-fix table and ask which IDs to
   proceed with (default: all recommended). Do not change code before the
   answer. Skip this only if the user explicitly asked for an unattended run.
3. **Fix** - for each approved ID, follow `.opencode/commands/fix-ux.md`: replay
   the Repro, failing test first, fix, mark the row `in_review` with evidence,
   then `npm test` + `npm run check:docs`.
4. **Verify** - launch the `ux/verifier` subagent for the fixed IDs (the work
   `/ux-verify` describes), so the check is independent of the fixer. It moves
   each row to `resolved` or back to `open`.
5. **Report** - a table: ID -> triage -> fix -> verification, plus anything
   reopened and why.

Stop after one cycle: do not start IDs the triage did not cover.
