---
description: Regenerate the current-rules digest of docs/decisions.md
---

Regenerate `docs/decisions-digest.md` from `docs/decisions.md`.

Rules:

- Read the whole log. Keep only decisions still in force, one line each,
  grouped by topic, each with the `D-###` that states it.
- A later entry supersedes an earlier one when it says so: keep the later rule
  and do not repeat the superseded text (mention the supersession once if it
  matters).
- `accepted` entries are current rules. Put `proposed` ones under "Proposed";
  drop `rejected` and fully superseded ones.
- Never edit `docs/decisions.md` itself - it is append-only and the source of
  truth.
- Anything ambiguous or contradictory goes under "Worth checking" instead of
  being guessed.
- Keep it short: the rule, not the context or consequences.

Report how many entries you read and how many rules the digest kept.
