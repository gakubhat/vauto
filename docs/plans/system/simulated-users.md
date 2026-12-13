# Simulated users: concurrency and UX review

- Status: proposed
- Created: 2026-12-13
- Related: [config-and-matching](config-and-matching.md), [launch-readiness](../launch/launch-readiness.md), [launch-simplification](../launch/launch-simplification.md), `docs/testing.md`, `server/tests/AGENTS.md`

**Goal**: test how the bot behaves with many riders and drivers at the same time, without real phone numbers, and get an independent review of the user experience from simulated people.

**Not in scope**: Kannada wording checks (native speakers only), Meta's own sending limits and message quality (checked against Meta's documentation and a small real-number test), and any change to flow behaviour. This plan builds test tools only.

## Why real phones are not needed

The webhook accepts any payload that carries a valid `X-Hub-Signature-256`, signed with our own `WHATSAPP_APP_SECRET`. The test can therefore post messages from made-up phone numbers to the real `/webhook` route. Outbound sends are already replaced by the capture transport, so nothing reaches Meta.

What this does not test: Meta's own rate limits, the real delivery path, and how real phones render the messages. Those need a small real-number test, covered in the launch plan.

## Track A: scripted load harness

Deterministic and repeatable. Runs in a dedicated load-test mode against the local Supabase stack.

- [ ] **A1. Signed webhook sender.** Helper that builds a WhatsApp-shaped payload for a given phone and message (text or button id), signs it, and POSTs it to the real route. Reuses the signing already in `tests/webhook-signature.test.ts`.
- [ ] **A2. Scenario packs.** Fixed scenarios, each a list of timed actions per persona. Start with: 20 riders and 8 drivers booking in the same minute; one driver quoting on three trips; a rider cancelling while the driver taps On the way; a book tap sent twice.
- [ ] **A3. Invariant checks.** After each run, check in code (not by an agent): no trip stuck `open` past its window; no driver on two active trips; no rider with two active trips; every quote is `pending`, `withdrawn` or `lapsed` as expected; every `accept_quote` either assigned or was refused with a reply.
- [ ] **A4. Metrics.** Per run: reply latency (p50, p95, max), failed or dropped messages, database lock waits, and scheduler lag. Written to a file so runs can be compared.
- [ ] **A5. Scale ladder.** Run the same scenario at 1x, 5x and 10x the expected launch-town volume. Record where latency or invariants start to fail.

## Track B: persona agents for UX review

Non-deterministic. Used to find confusing wording and dead ends, not to pass or fail a build.

- [ ] **B1. Personas.** Short descriptions: a first-time rider who speaks little English, a driver who replies from the road, a rider who taps the wrong button, a driver who never replies. Each has a goal and a patience limit.
- [ ] **B2. Persona runner.** Agents talk to the bot through the same signed-webhook path as Track A, reading each reply and choosing the next message or button tap.
- [ ] **B3. Transcript review.** After each run, an agent reviews the transcripts and lists: confusing replies, places where a persona got stuck, and steps that took too many taps. Output goes to a review file, not to the test result.
- [ ] **B4. Dashboard check.** Browser tools open the admin dashboard during a run and confirm the office sees the same trips and help requests the personas produced.

## Constraints

- Track A's invariant checks must not depend on an agent. Agent output is advisory only.
- Load tests never run against the live project. They use the local stack, under the same destructive-test guard as `server/tests/AGENTS.md`.
- Use the same `WHATSAPP_APP_SECRET` as the local server. Never use the live secret in test scripts.
- Stop `npm run dev` before running the harness, as `server/tests/AGENTS.md` says.
- Track B has a budget: a fixed number of turns per persona and a cap on runs per week.

## Open questions

- What is the expected peak for the first town (riders per minute, drivers online at once)? Track A's scale ladder depends on it.
- Should Track A run in CI on every push, or only before launch and after changes to matching or the state machines?
- Which agent model and budget should Track B use?

## Log

- 2026-12-13: Drafted from discussion. No code changed.
