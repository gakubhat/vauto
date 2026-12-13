# Config and matching

- Status: proposed
- Created: 2026-12-13
- Related: [launch-simplification](../launch/launch-simplification.md), [rider-flow-cuts](../rider/rider-flow-cuts.md) (R6), [driver-flow-cuts](../driver/driver-flow-cuts.md), [server AGENTS](../../../server/AGENTS.md), `server/src/config.ts`

**Goal**: remove tuning knobs and matching complexity that the first town does not need, so there is less to configure and test.

**Not in scope**: the flow states themselves (see the rider and driver topics), and city-aware matching ([cities-and-landmarks](../cities/cities-and-landmarks.md)).

## Steps

- [ ] **S1. Config knobs.** Use fixed defaults for launch. Remove these knobs until data says they need tuning: quote window, pick deadline, lead stage size, stage expansion threshold, stage interval, warm band, dispute hours, scheduled confirm minutes, OTP TTL, auto-pick toggle, max drivers per lead. Every env var lives in `server/src/config.ts`.
- [ ] **S2. Lead staging and warm ranking.** Send to all covering drivers up to a cap for launch. Revisit once driver density is known.
- [ ] **S3. Auto-pick cheapest.** Remove the toggle. The rider always taps.

## Constraints

- Removing a config value must not change behaviour for the default case. Test the default before and after.
- Matching stays on coordinates (`AGENTS.md` rule 8). Radius matching is kept.
- Scheduled-trip items in TODO.md depend on OTP TTL and the scheduler. Do not remove those knobs until the Future section is revisited.

## Open questions

- What is the driver cap for a small town (10 or 25 drivers)?
- Is the dispute timer needed at all at launch, given the silence rule change in [launch-readiness](../launch/launch-readiness.md)?

## Log

- 2026-12-13: Drafted from the flow docs review. No code changed.
