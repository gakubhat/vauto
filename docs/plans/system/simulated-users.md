# Simulated users: load, world simulation and UX review

- Status: active
- Created: 2026-12-13, updated 2026-12-15
- Related: [config-and-matching](config-and-matching.md), [launch-readiness](../launch/launch-readiness.md), [launch-simplification](../launch/launch-simplification.md), `docs/testing.md`, `server/tests/AGENTS.md`, `docs/reviews/ux-issues.md`

**Goal**: test how the bot behaves with many riders and drivers at the same
time, without real phone numbers, and get an independent UX review from
simulated people - including the office side - so a whole platform journey can
run as agents on demand.

**Not in scope**: Kannada wording checks (native speakers only), Meta's own
sending limits and message quality (checked against Meta's documentation and a
small real-number test), real phone calls, and any change to flow behaviour.
This plan builds test tools only.

## Why real phones are not needed

The webhook accepts any payload that carries a valid `X-Hub-Signature-256`,
signed with our own `WHATSAPP_APP_SECRET`. The test can therefore post messages
from made-up phone numbers to the real `/webhook` route. Outbound sends are
already replaced by the capture transport, so nothing reaches Meta.

What this does not test: Meta's own rate limits, the real delivery path, and how
real phones render the messages. Those need a small real-number test, covered
in the launch plan.

## Done so far (2026-12-15)

- [x] Naive persona subagents `ux/rider-new` and `ux/driver-new` - they know
      only the marketing, cannot read product source or docs, and do not inspect
      state during a run (`.opencode/agents/ux/`).
- [x] `ux/director` (primary agent) + `/ux-run <scenario>` command for on-demand
      runs from any session, or `opencode run --agent ux/director "..."`.
- [x] `ux-free-testing` skill: no-peek rules, journal format, patience budget,
      run folder layout, on-demand entrypoints.
- [x] Two pilot runs recorded under `docs/reviews/ux-free-runs/2026-12-15/`:
      a naive rider booked a trip in 12 turns; a naive driver signed up and
      then hit the pending-approval wall.
- [x] Findings folded into the issue register `docs/reviews/ux-issues.md`.

Known gaps in the pilots: the rider run's driver quotes were authored by the
child agent (no naive driver was cast), and the local DB had to be reseeded
mid-run after an external truncation.

## Track A: scripted load harness

Deterministic and repeatable. Runs in a dedicated load-test mode against the
local Supabase stack.

- [ ] **A1. Signed webhook sender.** Helper that builds a WhatsApp-shaped payload for a given phone and message (text or button id), signs it, and POSTs it to the real route. Reuses the signing already in `tests/webhook-signature.test.ts`.
- [ ] **A2. Scenario packs.** Fixed scenarios, each a list of timed actions per persona. Start with: 20 riders and 8 drivers booking in the same minute; one driver quoting on three trips; a rider cancelling while the driver taps On the way; a book tap sent twice.
- [ ] **A3. Invariant checks.** After each run, check in code (not by an agent): no trip stuck `open` past its window; no driver on two active trips; no rider with two active trips; every quote is `pending`, `withdrawn` or `lapsed` as expected; every `accept_quote` either assigned or was refused with a reply.
- [ ] **A4. Metrics.** Per run: reply latency (p50, p95, max), failed or dropped messages, database lock waits, and scheduler lag. Written to a file so runs can be compared.
- [ ] **A5. Scale ladder.** Run the same scenario at 1x, 5x and 10x the expected launch-town volume. Record where latency or invariants start to fail.

## Track B: persona agents for UX review

Non-deterministic. Used to find confusing wording and dead ends, not to pass or
fail a build.

- [x] **B1. Personas.** Naive rider and driver agents exist; the office persona and the "taps the wrong thing" rider still to come.
- [x] **B2. Persona runner.** Agents talk to the bot through the emulator tools, reading each reply and choosing the next action; the director sequences them.
- [x] **B3. Transcript review.** Each persona writes `journal.md` and `findings.md`; the director reconciles them against `emu_state` and folds keepers into the issue register (`docs/reviews/ux-issues.md`).
- [x] **B4. Dashboard check.** Done 2026-12-15 in the paired run: the office Trips page showed #1231 `assigned`, quoted ₹80, while the personas were mid-trip.

## Track C: world simulator

Turn one persona into a small world: rider, driver and office acting through the
same platform.

- [x] **C1. Peer message channel (first).** `PeerMessage` in the emulator hub (rendered as a direct message, never routed to the bot), `POST /emu/api/peer`, an `emu_peer` plugin tool, and a UI thread separate from the bot chat. Done 2026-12-15: `publishPeer` in `hub.ts`, the endpoint in `router.ts`, `emu_peer` in the plugin, pane rendering in `render.js`, a hub test, and `docs/testing.md` updated. Verified live: a message from the rider pane appears as received in the driver pane with no bot turn.
- [x] **C2. Paired turn-taking.** Done 2026-12-15 with `ux/driver-active` and `ux/rider-new`, alternating via `sessionID`: book -> lead -> quote -> accept -> start/arrive -> code over the 1:1 chat -> complete -> rate. Trip #1231, both phones ended idle. The run's coverage and findings are in `docs/reviews/ux-free-runs/2026-12-15/paired/`.
- [x] **C3. Scenario beats.** Done 2026-12-15: beat files in `.opencode/skills/ux-free-testing/scenarios/` - `paired`, `silent-rider`, `driver-cancels`, `no-cover`, `wrong-code`, `no-quotes-expiry` - and the director loads them. The `no-quotes` expiry path was exercised (the "no auto responded this time" message and the pick-deadline prompt); the other beats are documented, not all run.
- [ ] **C4. Calls as notes only.** Calls between rider and driver are recorded in the journal ("called, no answer"), not simulated - the platform is not part of them.
- [x] **C5. Office agent - only if a scenario needs it.** Decided 2026-12-15: no LLM office agent for the simulator. Drivers are onboarded in person and arrive activated; the console is tested separately. A scripted admin-API step is enough for setup, and a `ux/office` agent is revisited only for help-queue or dispute scenarios.

## Track D: coverage and time

- [x] **D1. State trace.** Done 2026-12-15: `server/src/dev/emulator/trace.ts` records `{seq, at, phone, role, from, to, action}` per turn; `GET /emu/api/trace?phone=` and the `emu_trace` tool expose it. Verified live: `[*] -> awaiting_language`, `awaiting_language -> awaiting_role`, and a `awaiting_role -> awaiting_role` self-loop.
- [x] **D2. Coverage report.** Done 2026-12-15: pure diff in `server/src/dev/emulator/coverage.ts` (unit-tested in `tests/emulator.test.ts`), CLI at `server/scripts/ux-coverage.ts` (`npm run ux:coverage -- --phone ...`, `--verbose`, `--json`, `--file`). Reports covered, missed, **unexpected transitions** and never-entered states per role.
- [x] **D3. Time control via settings.** Done 2026-12-15: `npm run ux:settings -- --quote 1 --pick 1` (and `--reset`) changes the local thresholds; it refuses any non-local Supabase URL. With `SCHEDULER_ENABLED=true` the no-quote expiry was observed ("no auto responded this time" + Try again/Change details) and the pick-deadline prompt after a late quote. The final pick-deadline expiry was not observed before the run was stopped - the flow suites cover it. Code-level times (`TRIP_OTP_TTL_SECONDS`, the 24-hour template window) stay out of agent runs.
- [ ] **D4. Run report.** The director writes the coverage table and the untested paths into the run `README.md`.

## Constraints

- Track A's invariant checks must not depend on an agent. Agent output is advisory only.
- Load tests never run against the live project. They use the local stack, under the same destructive-test guard as `server/tests/AGENTS.md`.
- Use the same `WHATSAPP_APP_SECRET` as the local server. Never use the live secret in test scripts.
- Stop `npm run dev` before running the harness, as `server/tests/AGENTS.md` says.
- Track B has a budget: a fixed number of turns per persona and a cap on runs per week.
- One simulated run at a time - runs share the emulator, the driver pool and the database.
- No CI for now: the deterministic suites stay the gate.

## Open questions

- What is the expected peak for the first town (riders per minute, drivers online at once)? Track A's scale ladder depends on it.
- Persona model is the session's current model; what per-run budget cap should Track B use?
- Peer channel scope: resolved 2026-12-15 - a peer message appears in both panes (sent on the sender's, received on the recipient's) and never reaches the bot.

## Log

- 2026-12-13: Drafted from discussion. No code changed.
- 2026-12-15: Naive persona agents, the director, the `/ux-run` command and the free-testing skill built; two pilots run. Extended the plan with Tracks C (world simulator) and D (coverage and time control).
- 2026-12-15: Chose the peer channel as the first C item; dropped the office LLM agent from the critical path (drivers arrive pre-activated; console testing is separate); time control via the existing settings instead of a clock offset; persona runs use the current model; no CI.
- 2026-12-15: Paired run completed (#1231, Rider + Ramesh, ₹80, code over the 1:1 chat, rated). Coverage flagged two undocumented transitions (single-town signup, driver `idle` while assigned). Scenario beat files and the guarded `ux:settings` helper added; the pick-deadline expiry was left unobserved when testing stopped. Track A (load harness) remains open - it is a separate deterministic effort from the world simulator.
