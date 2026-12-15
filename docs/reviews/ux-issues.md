# UX issue register

One row per issue found in the emulator UX runs. Runs are evidence; this file
is the tracker. IDs are permanent and never reused.

- **Status flow**: `open` -> `in_review` (the fix is in and the suites pass,
  with the evidence on the row) -> `resolved` after an independent
  `/ux-verify` replay passes, or back to `open` if it fails. `deliberate`
  (needs a `D-###` entry), `stale` (could not reproduce) and `duplicate` also
  end a row.
- A finding first lives in `docs/reviews/ux-free-runs/<date>/<persona>/findings.md`
  with its transcript; the director folds it in here with the next free ID.
- Work that needs a plan goes to `TODO.md`; this register links to it.
- Coverage findings (the flow went somewhere `transitions.json` does not
  describe) are tagged `docs`.
- **Every issue names its reproduction** in the Repro column: a beat file in
  `ux-free-testing/scenarios/`, or the run, phone and turn sequence, or the
  exact inputs. Replaying it on a fresh seed - and seeing the issue - is the
  first step of any fix, and the same replay (now clean) is the proof a fix
  works. Test suites are the standing guard after that.
- **Every issue names what "done" looks like** in the Done-when column - the
  observable outcome, not the code change. A row is `in_review` only when that
  criterion holds and the evidence (test name, commit, or clean replay) is
  recorded; `/ux-verify` decides `resolved`.

Last updated: 2026-12-15. Reset for a fresh batch of runs - the previous
registers are in git history, so new issues continue at **UX-031**.

## Open

| ID | Issue | Severity | Repro | Done when |
|---|---|---|---|---|
| _Nothing filed yet._ | | | | |

## Resolved

| ID | Issue | Fixed by |
|---|---|---|
| _Nothing filed yet._ | | |
