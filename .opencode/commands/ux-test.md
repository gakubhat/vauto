---
description: Run an informed emulator UX scenario (S1-S10) and record issues
---

Load the `whatsapp-ux-test` skill and run scenario $ARGUMENTS from its
`scenarios.md` catalog (S3 if none is given).

If $ARGUMENTS is `all`, run every scenario in the catalog in order, one at a
time: finish and record one before starting the next, use a fresh phone (or a
clean session) per persona, and stop early only on a blocker. Keep a summary
table of scenario -> outcome -> issues.

Act in character through the emulator, one action at a time, and do not change
product code during the run. At the end:

1. Write the run into `docs/reviews/ux-free-runs/<date>/<persona>/` with
   `journal.md` and `findings.md` (the folder layout in `ux-free-testing`).
2. Fold every keeper finding into `docs/reviews/ux-issues.md` with the next
   free `UX-###` id, and mark fixed ones with the evidence.
3. Report which paths were covered and which were not.
