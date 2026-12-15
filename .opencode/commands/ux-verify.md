---
description: Independently verify UX issues that are in review
agent: ux/verifier
---

Verify UX issues: $ARGUMENTS (empty or `all` = every issue marked `in_review`
in `docs/reviews/ux-issues.md`; otherwise the IDs given).

For each issue:

1. Read its Repro and Done-when.
2. Replay the Repro in the local emulator - reseed first if the phones are
   dirty and say so. Judge the Done-when itself, not the fixer's description.
3. Check that a regression test exists and passes.
4. Update that row only:
   - **PASS** -> `resolved`, with the evidence (test name, quoted messages,
     stored state);
   - **FAIL** -> back to `open`, with what still happens and what you saw.

Report a table: ID -> PASS/FAIL -> evidence. Never edit product code.
