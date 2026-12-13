# Launch readiness

- Status: proposed
- Created: 2026-12-13
- Related: [launch-simplification](launch-simplification.md), [rider-flow-cuts](../rider/rider-flow-cuts.md), [driver-flow-cuts](../driver/driver-flow-cuts.md), [config-and-matching](../system/config-and-matching.md), TODO.md (Before public launch), docs/reviews/product-simplicity-review.md

**Goal**: make the things that stop a first-time user from being helped or from trusting the app work before the first town opens.

**Not in scope**: flow cuts and config changes (their own topic plans), and scheduled trips (TODO.md Future section).

## Steps

Order is the launch priority from the simplicity review. Do them in order unless a step is blocked.

- [ ] **L1. Help reaches a person.** Help alerts sent outside WhatsApp's 24-hour window are dropped by Meta (`server/src/lib/help.ts`). Fix and test Help outside the window. Never show "call: -" when the helpline is unset.
- [ ] **L2. Driver-contact reporting.** Only count sends WhatsApp accepted. If no request was sent, say "We could not send your request" straight away. Otherwise say "Request sent to N nearby drivers; no auto is booked yet."
- [ ] **L3. Silence rule and cancel.** Cancellation is final on confirm. A rider who does not answer "has your trip finished?" becomes `unconfirmed` and stops blocking. Only **Report a problem** opens a dispute. Coordinates with [rider-flow-cuts](../rider/rider-flow-cuts.md) R1 and R2.
- [ ] **L4. Pickup code valid through pickup.** The code stays valid while the trip is assigned or arrived. Repeat it on arrival and on status requests. Lockout notifies the rider and opens a support request.
- [ ] **L5. Driver no-show recovery.** If the driver has not tapped On the way or Arrived after a set time, remind the rider and offer **Find another auto**.
- [ ] **L6. Consistent trip card.** Driver and vehicle, agreed fare, phone number, code, Cancel and Help. Repeat the agreed fare at assignment, arrival and completion. Say "Auto is coming" only after On the way.
- [ ] **L7. Copy fixes.** Distance with its unit, no raw coordinates, remove "Somewhere nearby", the price-first quote row, and the explanation line "Drivers quote their own prices. You choose. Pay the driver directly; VAuto does not collect the fare."
- [ ] **L8. Office-assisted driver onboarding.** Launch with in-person setup and one short welcome message: what to expect, rough lead volume, and how to quote.
- [ ] **L9. Native Kannada review.** Native speakers review the real messages with local riders and drivers. Check truncation on real devices. Use the newly chosen language for the language-change acknowledgement.
- [ ] **L10. Field test.** About five riders and five drivers, uncoached. Watch location sharing, quote selection, and the pickup code.

## Open questions

- Who staffs the helpline at launch, and during which hours?
- What is the no-show time in L5 (for example 10 minutes after the auto is assigned)?

## Log

- 2026-12-13: Drafted from the simplicity review and TODO.md. No code changed.
