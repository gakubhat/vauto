# TODO — scheduled trips

Scheduling is off at launch (`scheduling_enabled = false`). These items must be
fixed **before the setting is turned on**. Found in the flow audit, reproduced
against the local stack where noted.

## Must fix before enabling `scheduling_enabled`

- [ ] **OTP expires before a scheduled ride starts.** `acceptQuote()` creates
  `trip_otps` with `expires_at = now + 1h` (`server/src/lib/matching.ts`), and
  pg_cron deletes rows past `expires_at` every 5 minutes
  (`server/supabase/schema.sql`, `v3-cleanup`). A scheduled trip is assigned the
  evening before pickup, so its code is gone by the time the driver arrives. The
  driver is then told every code is wrong. Reproduced: deleting the `trip_otps`
  row leaves a driver's correct code rejected (trip stays `arrived`).
  Fix: do not time-expire the code. Delete it when the trip closes, and make
  sure it exists in the `arrived` branch (`server/src/state/flows/driver.ts`).
  Test: a trip assigned 12h before pickup can still be started.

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

## Notes

- Scheduled leads never go out during the quiet window (22:00–07:00 IST). This is
  deliberate and already covered by `tests/`. Keep it in mind when testing the
  items above.
- Re-check these items with `scheduling_enabled` on in a staging database
  before launch. Turning it on in production is not a test.
