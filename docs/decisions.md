# Decisions

Append-only record of engineering and product decisions: the ones that are not
obvious from the code, plus the deliberate non-decisions and reversals that
otherwise get relitigated. Current state lives in `docs/status.md`; the backlog
is `TODO.md`; in-flight work is `docs/plans/`.

## Rules

- **Append, never rewrite.** A changed decision gets a new entry that says it
  supersedes the old one; the old entry's status becomes `superseded`.
- One entry per decision, written in the same change that makes it.
- Write one when you: choose between viable options, deliberately do *not* do
  something, defer something, reverse an earlier choice, or change a flow,
  schema or product rule.
- IDs are sequential (`D-001`) and never reused. `server/tests/docs.test.ts`
  enforces the format and the numbering.

## Format

    ## D-001 - Short imperative title

    - Status: accepted | proposed | superseded | rejected
    - Date: YYYY-MM-DD

    **Context**: what forced a choice.
    **Decision**: what we chose.
    **Consequences**: what it costs, what it rules out.

## Entries

## D-001 - One schema file, no migrations

- Status: accepted
- Date: unknown (recorded 2026-12-13)

**Context**: A small single-app database, pre-launch, rebuilt from one file.
**Decision**: `server/supabase/schema.sql` is the only schema source -
drop-and-recreate, applied directly to the live project. No migration scripts.
**Consequences**: The file and the live database must match column for column
by hand, and there is no migration history. Every schema change updates the
file and applies the delta live.

## D-002 - RLS on with no policies, service role only

- Status: accepted
- Date: unknown (recorded 2026-12-13)

**Context**: All data access goes through the backend; there is no client-side
data layer.
**Decision**: Enable RLS on every application table with no policies. The
backend uses the service role key, which bypasses RLS.
**Consequences**: Anon/publishable keys get zero rows, so new client code that
uses them fails silently. New tables must be added to `scripts/enable-rls.sql`.
A leaked service role key is still catastrophic.

## D-003 - Docs are the contract, guarded by tests

- Status: accepted
- Date: unknown (recorded 2026-12-13)

**Context**: Flow docs drifted from the code repeatedly.
**Decision**: Docs are part of "done", and `server/tests/docs.test.ts` fails the
build on drift instead of relying on review.
**Consequences**: A state change means editing `transitions.json`, the states
table, the priority tables and the button table. Checks are never weakened to
make them pass.

## D-004 - Progressive disclosure for agent docs

- Status: accepted
- Date: 2026-12-13

**Context**: The root `AGENTS.md` was loaded into every conversation and
duplicated content from `docs/`.
**Decision**: Keep the root short. Subtree detail lives in a per-directory
`AGENTS.md`, linked from its nearest parent.
**Consequences**: `docs.test.ts` fails when a directory doc is unlinked or a
link points at a deleted file.

## D-005 - Pre-commit and CI enforce the checks

- Status: accepted
- Date: 2026-12-13

**Context**: Agents and people forget checks, and can bypass them.
**Decision**: `.githooks/pre-commit` runs `check:docs`; CI typechecks both
packages and runs `npm test` on every push and pull request.
**Consequences**: `npm install` enables the hook via `core.hooksPath`.
`git commit --no-verify` is still possible, so CI is the real backstop.

## D-006 - Test-first for behaviour changes

- Status: accepted
- Date: 2026-12-13

**Context**: The rider and driver state machines are the product and fail
silently - a stale session key or an unreachable state shows up only when a
user complains. The harness already makes a flow test cheap to write.
**Decision**: A behaviour change starts with a failing test: a flow test for
anything touching a state, message or trip, a unit test for a helper. Copy,
docs and dashboard layout are exempt. The admin UI gets no test suite;
business logic stays on the server and is tested through the API.
**Consequences**: Small changes take longer. Flow tests need the local
Supabase stack. Tests are kept as regression guards, not deleted after going
green.
