# Launch readiness

- Status: active
- Created: 2026-12-13
- Related: [launch-simplification](launch-simplification.md), [rider-flow-cuts](../rider/rider-flow-cuts.md), [driver-flow-cuts](../driver/driver-flow-cuts.md), [config-and-matching](../system/config-and-matching.md), TODO.md (Before public launch), docs/reviews/product-simplicity-review.md

**Goal**: make the things that stop a first-time user from being helped or from trusting the app work before the first town opens.

**Not in scope**: flow cuts and config changes (their own topic plans), and scheduled trips (TODO.md Future section).

## Steps

Order is the launch priority from the simplicity review. Do them in order unless a step is blocked.

- [x] **L1. Help reaches a person.** Help alerts sent outside WhatsApp's 24-hour window are dropped by Meta (`server/src/lib/help.ts`). Fix and test Help outside the window. Never show "call: -" when the helpline is unset.
- [x] **L2. Driver-contact reporting.** Only count sends WhatsApp accepted. If no request was sent, say "We could not send your request" straight away. Otherwise say "Request sent to N nearby drivers; no auto is booked yet."
- [x] **L3. Silence rule and cancel.** Cancellation is final on confirm. A rider who does not answer "has your trip finished?" becomes `unconfirmed` and stops blocking. Only **Report a problem** opens a dispute. Coordinates with [rider-flow-cuts](../rider/rider-flow-cuts.md) R1 and R2.
- [x] **L4. Pickup code valid through pickup.** The code stays valid while the trip is assigned or arrived. Repeat it on arrival and on status requests. Lockout notifies the rider and opens a support request.
- [x] **L5. Driver no-show recovery.** If the driver has not tapped On the way or Arrived after a set time, remind the rider and offer **Find another auto**.
- [x] **L6. Consistent trip card.** Driver and vehicle, agreed fare, phone number, code, Cancel and Help. Repeat the agreed fare at assignment, arrival and completion. Say "Auto is coming" only after On the way.
- [x] **L7. Copy fixes.** Distance with its unit, no raw coordinates, remove "Somewhere nearby", the price-first quote row, and the explanation line "Drivers quote their own prices. You choose. Pay the driver directly; VAuto does not collect the fare."
- [x] **L8. Office-assisted driver onboarding.** Launch with in-person setup and one short welcome message: what to expect, rough lead volume, and how to quote.
- [ ] **L9. Native Kannada review.** Native speakers review the real messages with local riders and drivers. Check truncation on real devices. Use the newly chosen language for the language-change acknowledgement.
- [ ] **L10. Field test.** About five riders and five drivers, uncoached. Watch location sharing, quote selection, and the pickup code.

## Open questions

- Who staffs the helpline at launch, and during which hours?
- ~~What is the no-show time in L5?~~ Decided: one reminder at 10 minutes, Find another auto offered in the same message.

## Log

- 2026-12-13: Drafted from the simplicity review and TODO.md. No code changed.
- 2026-12-14: L1-L7 implemented (D-024 for the pickup code). L8-L10 remain ops work. Fast suite and docs drift guard green; the DB flow suites added here were not run (no TEST_SUPABASE_* in this environment).
- 2026-12-14: DB flow suites now run against the local stack: **198 passed, 2 skipped**. Five red tests were triaged and fixed - stale assertions from earlier flow cuts (`no-cover` copy, coordinate fallback), test setup gaps (pickup code entered before Arrived, scheduler alert retry backoff), and one real papercut: a message arriving after an unconfirmed trip was swallowed, now re-run as a fresh turn (D-027). L8's welcome message is implemented in `driver_setup_by_office`. L9 (native Kannada review) and L10 (field test) are still human work.
