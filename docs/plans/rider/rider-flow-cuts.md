# Rider flow cuts

- Status: proposed
- Created: 2026-12-13
- Related: [launch-simplification](../launch/launch-simplification.md), [rider flow doc](../../flows/rider.md), [flow checklist](../../../server/src/state/flows/AGENTS.md), TODO.md (Before public launch)

**Goal**: cut the rider flow to what a first-time rider needs for the first town launch.

**Not in scope**: driver-side cuts ([driver-flow-cuts](../driver/driver-flow-cuts.md)), timers and lead staging ([config-and-matching](../system/config-and-matching.md)), city selection ([cities-and-landmarks](../cities/cities-and-landmarks.md)).

## Steps

Accept or reject each cut. Accepted cuts become one decision entry in `docs/decisions.md`, then the state change follows the flow checklist.

- [ ] **R1. Ride-end prompts.** Keep "Did the driver drop you?" and an optional rating with Skip. Drop the post-ride drop-location share and the fare check.
- [ ] **R2. Cancellation.** Confirm, then cancelled. Reasons become an optional tap-only follow-up. Remove the typed-reason state (`awaiting_cancel_reason_text`).
- [ ] **R3. Confirm card.** Book now, Change, Cancel. Schedule hidden until scheduling is on.
- [ ] **R4. Drop step.** Typed destination by default. Remove the map picker for the drop.
- [ ] **R5. Keyword commands in idle.** Keep "book" and "help". Remove "my trip", "status", "language", and the Kannada and English variants. Buttons cover them.
- [ ] **R6. Timers.** One quote timer instead of quote window plus pick deadline. The pick list appears as soon as quotes arrive. Depends on [config-and-matching](../system/config-and-matching.md) S1.
- [ ] **R7. Home location.** Defer the optional home step and "auto to home".

## Expected effect

Rider flow from about 25 states to about 15. Check the exact count against `docs/flows/transitions.json` after the cuts are accepted.

## Open questions

- For R1, is the rider rating worth keeping, given it is the only signal drivers see before they quote?
- Which removed keyword commands need a native Kannada check? (Also in the launch plan.)

## Log

- 2026-12-13: Drafted from the flow docs review. No code changed.
