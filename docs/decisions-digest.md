# Decisions digest

Current rules only, derived from `docs/decisions.md` (the source of truth).
Regenerate with `/decisions-digest`; never edit the log to match this file.

Last generated: 2026-12-15 from D-001..D-035.

## Data and security

- **D-001** One schema file (`server/supabase/schema.sql`), no migrations.
- **D-002** RLS on every application table, no policies; the backend uses the
  service role key only.

## Docs and process

- **D-003** Docs are the contract, guarded by `server/tests/docs.test.ts`.
- **D-004** Progressive disclosure for agent docs: short root, per-directory
  `AGENTS.md`.
- **D-005** Pre-commit runs the docs check; CI typechecks and runs the tests.
- **D-006** Behaviour changes are test-first; copy, docs and dashboard layout
  are exempt; the admin UI has no test suite.

## Towns and matching

- **D-007** A town is a centre plus a radius; `area_at_point` is the one shape
  helper.
- **D-008** Matching filters by town before radius; a driver without a town is
  never matched by a towned trip.
- **D-009** A shared pin is checked against the rider's town (proceed / offer to
  switch / reject).
- **D-010** Town is asked at signup only when there is more than one; a single
  town is assigned silently.
- **D-011** "Not listed" records town interest and never books.
- **D-028** Approving a driver requires a town.

## Rider flow

- **D-012** The rider menu is a list, not buttons.
- **D-014** The rider always picks; there is no auto-pick.
- **D-016** The ride ends with two questions: drop confirm and an optional
  rating. No post-ride location or fare check.
- **D-017** Cancel is final on confirm; the reason is optional afterwards.
- **D-018** The pick deadline measures silence (stamped when the list is shown,
  restarted on request).
- **D-029** Landmark pickup pages go both ways, always have Cancel, and the list
  survives a typed reply.
- **D-030** A greeting during booking returns to the menu.
- **D-031** Yes leads the completion prompt.
- **D-032** The rider's cancel reason prompt leads, and the assigned driver is
  freed.
- **D-035** Changing language returns to the rider menu.

## Dispatch and settings

- **D-013** Dispatch is one batch: no staging, no warm-first ranking.
- **D-015** Tuned knobs stay as settings until local data says otherwise (the
  OTP-TTL part is superseded by D-024).

## Driver flow

- **D-019** Driver self-signup is a launch flag (`DRIVER_SELF_SIGNUP`, default
  off: the office finishes setup).
- **D-020** One way to quote (the Quote button, or a bare number with one open
  trip) and one way to end a ride (the code starts it).
- **D-021** The office owns a driver's base, radius and cancel reason.
- **D-033** A cancelling driver is excluded from that trip's re-dispatch.
- **D-034** Typing `arrived` still announces the driver on the way first.

## Driver app

- **D-022** The driver app is an optional PWA, not a native app.
- **D-023** (proposed) Driver app sign-in uses a WhatsApp code.

## Trips and codes

- **D-024** The pickup code lives with the trip, not a timer (supersedes the
  OTP-TTL part of D-015).
- **D-027** A message after its trip closed runs as a fresh turn.

## Testing and emulator

- **D-025** The WhatsApp emulator runs inside the app server (`/emu`).
- **D-026** Agents drive the emulator over HTTP through the OpenCode plugin.

## Proposed

- **D-023** Driver app sign-in via a WhatsApp `LOGIN <code>` message.

## Worth checking

- **D-018 vs the local settings row**: D-018 says the pick deadline default is
  10 minutes; the local `settings` row read `pick_deadline_minutes = 30` on
  2026-12-15. Either the row predates the decision or the default is not what
  the decision says.
