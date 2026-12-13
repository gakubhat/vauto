# TODO

Known gaps. Split by when they must be fixed.

## Before public launch

- [ ] **Cities and service areas.** Add a `service_areas` table (name, Kannada
  name, centre and radius or bounds, active flag). Drivers get one `area_id`,
  set by the office at in-person onboarding. Trips get their area from the
  pickup. Riders must choose a city on signup and can change it later. Matching
  filters by area first, then by radius. Needs a `schema.sql` delta, RLS in
  `scripts/enable-rls.sql`, and a `docs/decisions.md` entry.

- [ ] **Landmarks per city.** Add a `landmarks` table (English and Kannada name,
  coordinates, `area_id`). Office manages them from the dashboard, ideally by
  dropping a pin on a map. The rider's pickup list is the city's landmarks, with
  a **More places** row for paging (WhatsApp list messages hold about 10 rows)
  and **Share my location** as the alternative. A landmark's coordinates satisfy
  rule 8, so matching is unchanged.

- [ ] **Check shared pins against city bounds.** A pin outside the rider's city
  gets "Your location is outside [city]. Choose again", not a pickup no driver
  can reach.

- [ ] **Rider city selection and "Not listed".** The city list ends with
  **Not listed**. Tapping it records interest with no typing required, then
  offers an optional typed town name. Interest goes in a `town_interest` table,
  one row per rider per town, with RLS enabled. Typed text is never used for
  routing. Show "towns asked for, with counts" on the dashboard. The reply must
  not promise a launch date.

- [ ] **Admin: cities and landmarks screens.** Create and edit cities (bounds,
  active flag) and landmarks (names, coordinates). Backed by the admin API, with
  the logic on the server so it can be tested there.

- [ ] **Quote and pickup confirmation copy.** Show distance with its unit, never
  raw coordinates ("Pickup pin shared" instead), and remove "Somewhere nearby".
  Source: `docs/reviews/product-simplicity-review.md`.

- [ ] **Cancel and ride-end rules.** Cancellation is final on confirm, with the
  reason optional afterwards. A rider who doesn't answer "has your trip
  finished?" becomes `unconfirmed` and stops blocking; only **Report a problem**
  opens a dispute. Source: `docs/reviews/product-simplicity-review.md`, items 4
  and 5.

- [ ] **Pickup code valid through pickup.** The one-hour expiry should not end
  an immediate booking while the driver is still on the way. Repeat the code on
  arrival and on status requests. Source: the simplicity review.

- [ ] **Help reaches a person.** Help alerts sent outside WhatsApp's 24-hour
  window are dropped by Meta (`server/src/lib/help.ts`). Fix this and test Help
  outside the window before launch. Never show "call: -" when the helpline is
  unset.

- [ ] **Office-assisted driver onboarding.** Launch with in-person setup and
  one short welcome message that says what to expect, roughly how many leads to
  expect, and how to quote.

- [ ] **Native Kannada review.** Have native speakers review the real messages
  with local riders and drivers, including truncation on real devices.

## Future: scheduled trips

Scheduling is off at launch (`scheduling_enabled = false`). These items must be
fixed **before the setting is turned on**. Found in the flow audit, reproduced
against the local stack where noted.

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

### Notes on scheduling

- Scheduled leads never go out during the quiet window (22:00–07:00 IST). This is
  deliberate and already covered by `tests/`. Keep it in mind when testing the
  items above.
- Re-check these items with `scheduling_enabled` on in a staging database
  before launch. Turning it on in production is not a test.
