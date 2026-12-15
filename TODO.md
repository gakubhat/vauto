# TODO

Known gaps. Split by when they must be fixed.

## Before public launch


- [ ] **Office-assisted driver onboarding.** Launch with in-person setup and
  one short welcome message that says what to expect, roughly how many leads to
  expect, and how to quote.

- [ ] **S9: a driver's town is still assigned by hand.** Approval now refuses
  without one (D-028), so the office path can no longer leave an approved
  driver unmatched. Nothing derives the town from the base pin, and the
  *Seed a driver* form still inserts an approved driver with `area_id` null -
  the office must set **Town** on the detail page before he can receive a lead.
  Decide whether to derive the town from the pin (a driver-town model change)
  or require it at seeding. Source: the 2026-12-15 emulator UX review (S9).

- [ ] **Native Kannada review.** Have native speakers review the real messages
  with local riders and drivers, including truncation on real devices.

- [ ] **Revisit dispatch tuning once the town has data.** Dispatch is one batch
  with no staging or warm-first ranking, and the quote window / pick deadline /
  driver cap are still the default numbers (D-013, D-015). Use local response
  data to decide whether staging returns and whether the 30-minute window is
  right for **Book now**.

- [ ] **Quote messages: one quote, one tap.** With a single quote the rider still
  has to open a list to accept it, and the whole list is resent on every new
  quote. Offer a single "Book for ₹X" button when there is exactly one quote,
  and a short summary instead of a full list for the rest.

## Future: scheduled trips

Scheduling is off at launch (`scheduling_enabled = false`). These items must be
fixed **before the setting is turned on**. Found in the flow audit, reproduced
against the local stack where noted.

- [ ] **Scheduler ignores the scheduling switch.** `runSchedulerTick()` dispatches
  any open trip with `pickup_at` set (`server/src/scheduler.ts`, step 1) without
  checking `scheduling_enabled`. Turning the setting off does not stop trips
  already booked. Fix: gate on the setting, or cancel scheduled trips cleanly
  when it is switched off. Decide which, then test it.

- [ ] **Outage recovery can dispatch for a pickup that has already passed.**
  Step 1 of the scheduler sends leads for any due scheduled trip with no time
  check against `pickup_at`. Step 2 then expires the same trip in the same tick
  because its window has closed. Fix: skip (and expire with an accurate message)
  trips whose `pickup_at` is already past when the scheduler finds them.

- [ ] **The 24h session cleanup can wipe a booking mid-flow.** pg_cron deletes
  `conversation_sessions` older than 24h (`schema.sql`, `v3-cleanup`). A scheduled
  booking that the rider starts, then leaves for a day, loses its session. The
  trip row survives, but the rider's next message is treated as idle. Fix: exempt
  sessions whose `current_trip_id` points to a live scheduled trip, or show the
  rider that trip's status on their next message.

### Notes on scheduling

- Scheduled leads never go out during the quiet window (22:00–07:00 IST). This is
  deliberate and already covered by `tests/`. Keep it in mind when testing the
  items above.
- Re-check these items with `scheduling_enabled` on in a staging database
  before launch. Turning it on in production is not a test.
