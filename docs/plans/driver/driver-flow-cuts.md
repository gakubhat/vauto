# Driver flow cuts

- Status: proposed
- Created: 2026-12-13
- Related: [launch-simplification](../launch/launch-simplification.md), [driver flow doc](../../flows/driver.md), [flow checklist](../../../server/src/state/flows/AGENTS.md), TODO.md (Before public launch)

**Goal**: cut the driver flow to what a driver needs for the first town launch, with office-led onboarding.

**Not in scope**: rider-side cuts ([rider-flow-cuts](../rider/rider-flow-cuts.md)), timers and lead staging ([config-and-matching](../system/config-and-matching.md)), city assignment ([cities-and-landmarks](../cities/cities-and-landmarks.md)).

## Steps

Accept or reject each cut. Accepted cuts become one decision entry in `docs/decisions.md`, then the state change follows the flow checklist.

- [ ] **D1. Self-signup.** Office-seeded drivers only for launch. Removes the seven signup states and KYC uploads from the launch path.
- [ ] **D2. Quoting.** One way: a Quote button on each lead. Keep a bare number only when exactly one trip is open. Remove "See trips" and `awaiting_trip_pick`.
- [ ] **D3. Arrival.** "On the way" stays optional. Entering the rider's code marks arrival, so the separate arrived step goes.
- [ ] **D4. Base location.** Office sets base and radius. Remove `awaiting_base_confirm` and the radius buttons in idle.
- [ ] **D5. Rider rating.** Remove for launch (`awaiting_rider_rating`).
- [ ] **D6. Driver cancel.** Same shape as R2 in [rider-flow-cuts](../rider/rider-flow-cuts.md): one optional tap-only reason, no typed reason.

## Expected effect

Driver flow from about 20 states to about 12. Check the exact count against `docs/flows/transitions.json` after the cuts are accepted.

## Open questions

- Does D1 hold for the first town, or do we keep self-signup with KYC skipped?
- Is the driver expectation message (leads are shared, not every lead becomes a ride) enough without self-signup?

## Log

- 2026-12-13: Drafted from the flow docs review. No code changed.
