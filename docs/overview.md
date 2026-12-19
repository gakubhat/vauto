# V3 — WhatsApp Auto Booking

> **Auto Board** — a WhatsApp-first lead platform connecting riders with nearby auto drivers in mid-tier Karnataka towns.

## Documents

| Doc | Contents |
|---|---|
| `overview.md` | This file — product, rules, routing, schema, lifecycle, analytics |
| `flows/rider.md` | Rider state machine, priority tables, edge cases |
| `flows/driver.md` | Driver state machine, priority tables, edge cases |
| `admin.md` | Admin dashboard pages, API, editable settings |
| `testing.md` | WhatsApp simulator (CLI) and vitest suites |
| `local-setup.md` | ngrok tunnel, Meta webhook config, debugging |
| `deploy.md` | Fly.io / Docker deployment, secrets, backups |
| `../TODO.md` | Scheduled-trip gaps to fix before `scheduling_enabled` goes on |

## What this is

A rider posts a trip. Nearby drivers are notified and reply with **their own price**. The rider picks one. Payment goes rider → driver, offline. Drivers pay a **flat subscription** for access to leads.

**This is not an aggregator.** The platform never sets, suggests, or collects a fare. It takes no commission, guarantees no service, and handles no payment. It publishes demand and takes a subscription for access to it — like a classifieds board.

| | Aggregator (Uber/Ola) | This platform |
|---|---|---|
| Price | Platform sets it | **Driver quotes it** |
| Matching | Platform assigns | **Rider chooses** |
| Money | Platform collects, takes cut | **Rider pays driver directly** |
| Revenue | Commission per ride | **Flat driver subscription** |
| Supply | Drivers must onboard | **Office can seed drivers; they just reply with a number** |

## Target context and why WhatsApp

Riders are less tech-literate, use WhatsApp but won't install an app, and live in towns where the current options are *walk to the auto stand* or *call the one driver you know*. WhatsApp is already installed, understood, and needs no account.

Consequences that drive the whole design:

- **No free-text typing** — buttons, lists, and numbers only
- **Location via WhatsApp's native location attachment** (which includes a search box) — never typed addresses
- **Kannada-first**, with an English toggle
- **Latency expectations are relaxed** — a rider in a mid-tier town does not expect an auto in 5 minutes

## Hard rules

1. **One WhatsApp number**, role-based routing. Role is chosen once at first contact and is permanent; office staff can override a mistake.
2. **A driver can never book a ride. A rider can never receive a lead.**
3. **Price is always driver-quoted.** The platform never computes, anchors, or displays a price in v1.
4. **Money is integer paise.** No floats, ever.
5. **One active trip per rider and per driver**, enforced by partial unique indexes in Postgres — not by application logic.
6. **No chat relay.** Phone numbers are revealed to both parties only after assignment.
7. **No online payments.** Subscription is recorded by office staff after offline cash/QR.
8. **No driver-side online/offline toggle.** Drivers are always in the matching pool; if they are not active they simply do not reply. Presence is inferred passively from the driver's own replies (`last_reply_at`, which sets whether a lead can go out free-form). Delivery/read receipts are only recorded for template leads (see the `statuses` row below), so they are not a general presence signal.
9. **Pickup and driver base need coordinates.** Both come from a place the office mapped or the native Send Location button, because matching runs on coordinates; a typed name that matches no place is rejected and re-prompted. The **destination** may be a place, a locality (area only) or typed text.

## Routing

Every inbound message hits one webhook. Role is resolved in this order:

| Priority | Condition | Action |
|---|---|---|
| 1 | `role_overrides` has this phone | That role wins over the session **and** the tables. An existing session with the same role keeps its state; a new or changed role starts at `idle` |
| 2 | Session exists | Use `session.role` → rider or driver handler |
| 3 | No session, phone found in `drivers` | Recreate session with `role = 'driver'` |
| 4 | No session, phone found in `riders` | Recreate session with `role = 'rider'` |
| 5 | Not in either table | New user → `role_selection` buttons (Rider / Driver) → `awaiting_role` |

`conversation_sessions.role` is required because `idle` is shared by both flows — `state` alone cannot disambiguate rider-idle from driver-idle.

Office-seeded drivers fall into case 3 on their first message without any signup conversation.

Messages from the configured `office_number` are logged and dropped before routing, so the office can answer alerts without the bot treating staff as a rider. `ALLOW_OFFICE_AS_USER=true` disables that guard for demos; leave it off in production (`docs/local-setup.md`).

## Architecture

Stack:

| Layer | Choice |
|---|---|
| Backend | Node.js + Express + TypeScript |
| Data / storage | Supabase (PostgreSQL + PostGIS + Storage) |
| Ephemeral state | `conversation_sessions` table + pg_cron |
| Messaging | Meta WhatsApp Cloud API |
| Admin | React + TypeScript |

**Addition: a transport-agnostic message layer.** Flow code emits an abstract message spec (`{ text, buttons[], list, location, flow }`); a thin adapter renders it for WhatsApp. Same flow code can render to a native driver app later. Cheap now, expensive to retrofit.

**Inbound messages.** A delivery is acknowledged with `200` before it is processed, and every message in it is handled in turn, not only the first. A message id seen in the last 10 minutes is dropped, so a Meta redelivery never books or quotes twice. The window is in memory, which is enough for the single app instance we run. If a flow throws, the person is told *"Sorry, something went wrong. Send any message to see the menu again."* rather than hearing nothing; the error is logged. The message does not repair a stuck session on its own, so the office's Recover panel remains the fix for a conversation that keeps failing.

## Environment and database

| Item | Value |
|---|---|
| Database | Supabase (PostgreSQL + PostGIS), credentials in `.env` |
| Schema file | `server/supabase/schema.sql` — single file, drop-and-recreate |
| Applying it | **Destructive.** Every application table is dropped and recreated, so any existing data is lost. Take a dump first if it matters |
| `conversation_sessions.role` | Constrained to `('rider', 'driver')` |
| `events.type` | Plain `text`, not an enum — event names change as the product does |
| Storage | One private bucket (`kyc`) for driver documents. Public URLs always return `400`; use signed URLs |
| pg_cron | `v3-cleanup` every 5 minutes: expired OTPs, stale sessions, auto-dispute. Anything that must send a message runs in the Node scheduler instead, because pg_cron cannot |
| Tests | `truncateAll()` wipes every table. It is destructive, requires `ALLOW_DESTRUCTIVE_TESTS=true`, and runs only against the local stack or another throwaway project |

The suites and the admin UI no longer share a database. Tests use `TEST_SUPABASE_*` (the local stack by default); the live project is refused by `destructiveGuardError()`. A dev server can still share the local test database, so stop `npm run dev` before running flow tests.

## Data model

```
service_areas(id, name, name_kn, centre_lat, centre_lng, radius_km,
              place_snap_km, active, created_at)
  -- the town: centre + radius is its boundary; matching and the pin check share it
  -- place_snap_km: how near a landmark must be to label a shared pin "near X"
localities(id, area_id, name, name_kn, centre_lat, centre_lng,
           active, sort_order, created_at, updated_at)
  -- a named part of a town; a label with an optional centre pin, never a boundary
landmarks(id, area_id, locality_id, name, name_kn, lat, lng,
          active, sort_order, created_at, updated_at)
  -- a tappable place the office maintains; locality_id null = town level
town_interest(id, rider_id, area_id, town_text, town_norm, created_at)
  -- demand for a town not yet launched; town_norm is a generated lower(btrim) key

riders(id, phone, name, preferred_language, area_id, home_lat, home_lng, home_text,
       rating_avg, rating_count, created_at)

drivers(id, phone, name, vehicle_no,
        area_id,                               -- one town, set by the office at onboarding
        base_lat, base_lng, base_text, radius_km,
        approval_status,                       -- pending | approved | suspended
        kyc_aadhaar_url, kyc_aadhaar_back_url, kyc_selfie_url,
        aadhaar_no, vehicle_verified, vehicle_verified_at,
        kyc_verified_by, kyc_verified_at,
        subscription_until, trial_ends_at,
        rating_avg, rating_count, last_reply_at, created_at)

trips(id, trip_number, rider_id, driver_id, area_id, status,   -- area_id: the rider's town at booking
      pickup_landmark_id, pickup_locality_id, pickup_lat, pickup_lng, pickup_text,
      drop_landmark_id, drop_locality_id, drop_lat, drop_lng, drop_text,
      dispute_lat, dispute_lng, dispute_text,   -- evidence, only on a dispute
      distance_km,
      pickup_at,                               -- NULL = "now"; set for scheduled
      quote_window_closes_at,
      leads_dispatched,                        -- first stage of leads has gone out
      code_4digit,
      quoted_amount_paise, reported_fare_paise, fare_check_sent,
      created_at, first_quote_at, assigned_at, arrived_at,
      started_at, done_at, completed_at, pick_deadline_at, next_lead_batch_at,
      cancelled_at,
      cancel_reason, resolution_note, cancelled_by)

quotes(id, trip_id, driver_id, amount_paise, status, created_at)
       -- status: pending | accepted | withdrawn | lapsed

lead_dispatches(id, trip_id, driver_id, distance_km,
                channel, template_name, wamid,     -- interactive | template
                sent_at, delivered_at, read_at)   -- delivery analytics (not presence)

subscriptions(id, driver_id, paid_at, paid_amount_paise, paid_via,
              valid_until, recorded_by)

conversation_sessions(phone PK, role, state, current_trip_id, data JSONB, updated_at)

trip_otps(trip_id PK, code, expires_at)

events(id, at, actor_role, actor_id, trip_id, type, properties JSONB)

bot_messages(id, phone, direction, role, message_type, body,
             trip_id, session_state, raw_payload, created_at)

help_requests(id, phone, role, source, reason, trip_id,
              opened_at, closed_at, closed_by)   -- source: help | dispute

role_overrides(phone PK, role, previous_role, set_at, set_by)
  -- office role correction; consulted before riders/drivers so it survives cleanup

settings(singleton: quote_window_minutes, max_drivers_per_lead,
         default_radius_km, radius_options,
         fare_check_enabled, scheduling_enabled, trial_days, trial_min_rides,
         dispute_hours,
         scheduled_lead_hours, quiet_hours_start, quiet_hours_end,
         evening_dispatch_hour, scheduled_confirm_minutes, pick_deadline_minutes,
         template_leads_per_driver_per_day,
         subscription_price_paise, renewal_contact, helpline,
         office_number, lead_template, kyc_approved_template)
```

**Constraints that carry the correctness load:**

```sql
CREATE UNIQUE INDEX one_active_trip_per_rider
  ON trips (rider_id) WHERE status IN ('open','assigned','arrived','in_progress','disputed');

CREATE UNIQUE INDEX one_active_trip_per_driver
  ON trips (driver_id)
  WHERE status IN ('assigned','arrived','in_progress') AND done_at IS NULL;
```

Note the driver index excludes `open`: a driver may hold quotes on many open trips, but may only ever have one that has been assigned to them. It also ignores trips the driver has already finished (`done_at` set) and `disputed` trips — the ride is over for him, so he stays in the matching pool while the rider confirms or the office resolves the dispute.

**Matching** uses PostGIS:

```sql
SELECT ... FROM drivers
WHERE approval_status = 'approved'
  AND ST_DWithin(base_point::geography, pickup_point::geography, radius_km * 1000)
ORDER BY distance ASC LIMIT max_drivers_per_lead;
```

The town filter is applied with the same query: a driver is only offered trips whose `area_id` is his own town, so a driver with **no** town is in no pool at all — which is why approval refuses without one (D-028, `docs/decisions.md`).

## Trip lifecycle

The notification sequence across rider, drivers and office is in
`docs/trip-lifecycle.md`.

```mermaid
stateDiagram-v2
    [*] --> open: Rider confirms trip
    open --> assigned: Rider picks a quote from the list
    open --> cancelled: Rider cancels
    open --> expired: 30 min, no quotes
    open --> expired: No autos cover the pickup - nobody notified
    expired --> open: Rider taps Try again (own trip only)
    assigned --> open: Driver drops out, or the office reopens
    arrived --> open: Driver drops out, or the office reopens
    assigned --> cancelled: Rider cancels (pre-OTP)
    assigned --> arrived: Driver taps "I've arrived"
    arrived --> in_progress: Driver enters correct 4-digit code
    in_progress --> completed: Driver sent DONE, rider says Yes
    in_progress --> disputed: Rider says No, or 24h silence
    in_progress --> cancelled: Office cancels, or the assigned driver is deleted
    disputed --> completed: Office resolves the dispute
    disputed --> cancelled: Office resolves the dispute
    completed --> [*]: Ride closed; rating is optional
```

The driver is released the moment he sends `DONE` (the trip no longer blocks his `one_active_trip_per_driver` slot), but the trip stays `in_progress` until the rider confirms, disputes, or 24h elapse. That keeps the rider blocked from a second booking and preserves the silence-dispute path.

## Quote mechanics

0. **Button-first, no keywords.** A resting rider sees a menu — **Book an auto** as a button, with **More** opening Change town / My name / Language / Help — after signup and for anything unrecognised (including "hi"). Booking is tappable throughout, and the drop step and confirm card carry a **Cancel** so a wrong pickup can be abandoned and restarted. Typing is a shortcut, never a requirement.

1. Trip is created → matched drivers each receive a lead: *"Gandhi Circle → Bus Stand, 1.8 km. Reply with your price (e.g. 70)."* Lead also carries a `quote_{tripId}` button for drivers who prefer tapping.
2. **Dispatched in one batch.** Every approved driver whose `radius_km` covers the pickup is offered the trip at once, up to `max_drivers_per_lead` (the nearest pool is shuffled so the same few are not always first). A driver is never offered the same trip twice. Only **dormant** drivers (outside the 24h window) cost money, and they are templated at most `template_leads_per_driver_per_day` times a day; warm drivers are unlimited and free. Staging and warm-first ranking were removed for launch (config-and-matching) — with few drivers there is no second batch worth holding back, and it returns to the plan once driver density is known.
2. **The rider is told what dispatch actually did**: *"Request sent to N nearby drivers; no auto is booked yet"* when drivers were reached, or *"No autos cover this area right now"* (with Try again / Change details) when nobody was — in which case the trip is expired **immediately** rather than left to run out a window that cannot produce a quote. Never show a driver count before booking: it is an implied promise the platform does not make.
3. Driver replies with a number. That becomes a `quote`.
4. **The rider gets one WhatsApp list of pending quotes**, refreshed as each quote arrives (name, vehicle, rating, amount), **ordered cheapest-first, then by who replied first, then by rating** — so equal quotes are not ordered by luck. Tapping a row assigns that auto. Cancel is the last row, in its own section. WhatsApp caps a list at 10 rows, so 9 quotes plus Cancel.
5. Rider picks from the list → assignment.
6. **At window close**, if the rider has not picked: they are asked to choose from the same list and given a **pick deadline** (`pick_deadline_minutes`, default 10, stamped when the list is shown). If they still do not pick, the trip expires with **Try again**, so it cannot block them from booking again. Zero quotes → expire. The rider always taps; there is no auto-pick.

### The double-assignment guard

A driver may have quotes out on several open trips, so two riders could tap the same driver at nearly the same instant. The assignment is:

```sql
UPDATE trips
   SET driver_id = $1, status = 'assigned', assigned_at = NOW()
 WHERE id = $2 AND status = 'open'
RETURNING id;
```

combined with `one_active_trip_per_driver`. The second concurrent assignment violates the partial unique index, the transaction rolls back, and that rider is told *"That auto just took another ride — here are your other quotes"* and shown the refreshed list. **Postgres guarantees it; no application-level locking, no WhatsApp-level coordination.**

When a driver wins a trip, their other pending quotes are set to `withdrawn` and the driver is told (*"your other quotes were withdrawn"*). Those riders are not pushed a message; the next time they open the list it no longer shows that driver, and if they tap a taken driver they are told and shown the refreshed list.

## Scheduling

Rider taps **Schedule** and picks from the **next six 3-hour windows from now** ("3–6 PM today", "6–9 AM tomorrow" — rolling across days, IST), then the exact hour inside that window. Both lists are small, so nothing hits WhatsApp's 10-row cap and there is no typing. `pickup_at` is stored; `quote_window_closes_at = pickup_at`. **Scheduling is off at launch** (`scheduling_enabled`, default false): with few drivers a scheduled trip usually goes unfilled, which costs more trust than not offering it, so the confirm card shows only *Book now*. Turn it on once immediate bookings reliably get quotes.

Leads for a scheduled trip normally go out `scheduled_lead_hours` (default 2) before `pickup_at`, but **never during the quiet window** (default 22:00–07:00 IST): a trip whose lead time lands inside it is offered at `evening_dispatch_hour` (default 21:00) the evening before, so a 5 AM pickup reaches drivers while they are awake instead of at 3 AM. At dispatch, `quote_window_closes_at` is moved to `max(pickup_at, now + quote_window_minutes)`, so quotes always get a real window and the trip is never expired the instant its leads go out. The scheduler looks back as well as forward, so a dispatch missed during an outage is recovered on the next pass; a trip that is still never dispatched is expired with an honest *"no autos cover this area"* rather than *"no autos responded"*. If an overnight trip still has no quote `scheduled_confirm_minutes` (default 90) before pickup, it is expired early and the rider is warned, so they can arrange a backup rather than finding out at the pickup time. Pre-dawn slots are only offered while we can still give notice: once the quiet window starts (default 22:00), the earliest bookable pickup slides to the morning, because the evening-before send has gone and a night send is forbidden. Scheduling is the main mitigation for low driver response rates, because it gives drivers hours to respond instead of minutes.

## Completion, cancellation, dispute

| Stage | Rule |
|---|---|
| On the way | Driver taps **I am on the way**; the rider is told someone is actually moving. Skipping it is allowed - tapping *I've arrived* still works |
| Navigate | Driver gets a separate Google Maps directions link for the pickup, and another for the drop once the trip starts |
| Start | Rider is shown a 4-digit code on assignment, says it aloud at pickup; driver sends the code or taps **Rider dropped** → `in_progress` |
| Cancel | Rider may cancel any time **before** the OTP is verified. Driver may cancel after accepting. Both are asked for a **reason** (predefined list, with *Other* prompting for typed text) before the cancellation is final |
| Office close | From Trip Detail the office can force `cancelled`, `completed`, `expired` or `disputed`. Every close messages **both** the rider and the driver and resets both conversations, so the rider can book again on their next message and the driver is not left waiting on a trip that is gone. Re-closing an already-closed trip sends nothing. A live trip is never left `assigned` with no driver: deleting a driver reopens an unstarted ride for the other drivers and cancels one already `in_progress` |
| Driver drops out | The trip is reopened, other nearby drivers are **re-dispatched immediately**, and the rider is told another auto is being found. Without the re-dispatch the rider would wait out the whole quote window with nobody alerted |
| End | Driver sends `DONE` → the ride is over for the driver: he is **released immediately** and asked to rate the rider, and the rider is notified. The trip stays `in_progress` until the rider confirms, so the rider is never able to book a second trip or dodge the dispute clock |
| Dispute | Rider says No, or does not respond within `dispute_hours` (default 24) → trip `in_progress` → `disputed`. The scheduler opens a dispute help request and alerts the office either way, including the silence case where pg_cron can only flip the status |
| Rating | Both directions, 1–5, after completion. Each trip counts once per side: a repeated or changed rating replaces the earlier one, and the average is recomputed from the stored ratings |
| Fare check | Optional (setting, off by default in MVP): *"Ramesh quoted ₹70 — did you pay ₹70?"* Feeds quoted-vs-paid data |

## Helpline

The number users chat with is on the **WhatsApp Cloud API**, so it cannot take a
voice call — a number on the API cannot also be a phone-app account. A helpline
must therefore be a **separate number a person answers**, set as `helpline` in
Admin → Settings.

The bot gives it out wherever a user is stuck:

| Where | Message |
|---|---|
| Rider or driver sends **help** / **ಸಹಾಯ** | *"Need help? Call us: {number}."* |
| Trip disputed | *"To reach us now, call: {number}."* |
| 10 wrong OTP attempts | *"Too many wrong codes. Please call the office. Call us: {number}."* |
| KYC rejected | *"Please contact the office. Call us: {number}."* |

**Every reply is unconditional.** With `helpline` unset, "help" still answers —
*"Reply here with your problem and our office will help you."* — because a
helpline that stays silent is worse than none. Both help messages also name the
`help` command, so the path is discoverable without anyone knowing it exists.

**A request is queued, not just answered.** Sending "help", or disputing a trip,
opens a row in `help_requests` and the office sees it on **Admin → Help** with
the last few messages and a *Mark handled* button. The bot's `disputed` message
promises *"our office will call you"* — the queue is what makes that true. One
open request per phone: a second "help" is the same person still waiting, not a
duplicate — but a **dispute escalates** an open help request to urgent, rather
than being swallowed by it. A completion the rider never answered is disputed by
pg_cron, which cannot send a message, so the Node scheduler opens the same
dispute request on its next pass.

**And the office is told.** A row in a queue nobody opens is not a feature. On
each *newly opened* request the office number (`office_number`) gets a WhatsApp
message:

> 🔔 Help needed
> Ramesh (rider) +919448267561
> Trip 1a2b3c4d
> Open the admin → Help

Disputes are marked 🔴 and more urgent. Sent once per request, not per tap, so a
panicking user cannot spam the office. Never sent *to* the office about the
office itself.

`office_number` is the number the office **receives on**; `helpline` is the
number users **dial**. They are often the same, and are separate settings
because either can change alone. Replies from `office_number` are logged and
then dropped — it is in neither `riders` nor `drivers`, so without that guard
the bot would start a Rider/Driver signup with your own staff.

`help_requested` is logged as an analytics event, so how often people need a
human is measurable.

Out of window this needs the utility template (see below): the reply itself is
free-form, so it only lands if the user messaged within 24 hours — which they
just did by sending "help".

## Subscription

**Not enforced.** A subscription is a business arrangement between the office and
the driver, not a runtime gate. Every approved driver is in the matching pool and
can quote and be assigned regardless of `subscription_until`; an expired date
never hides leads and never blocks the bot.

`subscription_until`, `subscriptions` and the Offline Payment action exist so the
office can see who is due and record cash/QR renewals. Approving a self-signup
driver, or seeding one from the admin, writes a fixed 30-day
`subscription_until` as a reminder. `trial_days` and `trial_min_rides` are stored
and editable but never read (`AGENTS.md` → Known gaps). Missing an expiry is
normal and has no effect on matching.

If enforcement is ever wanted, it must be added deliberately: filter the matching
query, gate the driver flow, and restore the renewal message. None of that is in
the code today.

## Location

**The place picker.** At pickup and drop the rider gets one WhatsApp list at a
time: the town-level places first (five a page), with **Choose area** when the
town has localities. An area list opens one area's places, and at drop an area
offers **Use &lt;area&gt; (area only)** even when it has no places. Pickup also
offers **Share my location** (the native location attachment); drop does not,
because the drop may be an area or typed text. Every tapped row is re-checked
against the live list - a place hidden while the list was on screen is refused,
never booked. Recent places come first for a rider, derived from her own trips.

**Pickup and a driver's base need coordinates.** Matching runs on coordinates -
`find_nearby_drivers` compares the driver's base point to the pickup point - so
a typed area name is **rejected** with a re-prompt. Accepting one used to leave
the rider (or a paying driver) silently invisible to the other; a typed pickup
surfaced as a false *"No autos cover this area"*. A typed name is first matched
against the town's places (exact, then a typo-tolerant score) and offered as a
"Did you mean?" question - never silently substituted.

**The destination may be a place, a locality or typed** (`drop_text`, e.g. "bus
stand"), because the driver reads the description and quotes from local
knowledge. An area-only drop stores `drop_locality_id` and no pin; a typed drop
stores only text. Such a trip has no `drop_lat/lng` and no `distance_km`, the
lead reads *To: Kalyan Nagar (area)* with no Navigate, and nothing asks for the
drop point afterwards (D-016). A shared location at drop is still accepted if
the rider sends one.

**Names are rendered at send time** in the reader's language: the place's
Kannada or English name when it is still active, else the snapshot the rider
chose at booking. A driver who reads Kannada sees the Kannada name even though
the rider may have booked in English.

**A shared pickup pin** is labelled "near <place>, <area>" when a place is
within the town's `place_snap_km` (default 1 km) - "near", never claiming the
pin *is* the place. Matching still uses the pin's own coordinates.

**Readable addresses.** Coordinates are never shown to a user. In order of
preference we use: the place name WhatsApp supplies (e.g. *Bus Stand*) → a
reverse-geocoded address → a trimmed version of WhatsApp's own address blob.

A reverse-geocoded label combines the **road, the area and the town** —
`6th Cross, 6th Block, Bengaluru`. It must never be a single bare field:
`6th Block` alone tells a driver nothing about where to go. When the
structured lookup yields only one field, we fall back to the trimmed
`display_name`, which usually carries the surrounding area too.

Trimming drops country, state, PIN code and Plus Codes (`XF7H+8R3`), and keeps
about three parts, so a line reads `6th Block, Sir MV Layout, Bengaluru`
rather than `… Bengaluru, Karnataka 560110, India`.

The geocoder is pluggable via `GEOCODER` (`nominatim` by default — free, no key;
`google` with `GOOGLE_MAPS_API_KEY`; `off`). It is best-effort: if it fails or
times out (3s) the trip proceeds with coordinates only, and the driver still
sees a Navigate link. Tests stub it, so the suite never hits the network.

**Future (data-driven):** cluster historical pickup/drop points by geohash, then suggest nearby known places as buttons. The curated `landmarks`/`localities` tables are the first version of that; clustering would tune them from real trips.

## Analytics

The point of v1 is to learn, so instrumentation is part of the MVP, not a follow-up.

**One append-only `events` table.** Never `UPDATE`, never `DELETE`. `properties JSONB` means new fields need no migration. Inserts are fire-and-forget and never block the message path.

Event types: `trip_created · lead_sent · lead_batch_sent · lead_dispatch_failed · quote_received · quote_withdrawn · trip_assigned · pickup_started · otp_verified · done_marked · completed · help_requested · cancelled · expired · disputed · dispute_resolved · rated · kyc_uploaded · kyc_requested · driver_app_login · user_deleted`

Timestamps are denormalised onto `trips` so the funnel is a single row scan: `created_at → first_quote_at → assigned_at → arrived_at → started_at → done_at → completed_at`. Delivery/read receipts update `lead_dispatches.delivered_at`/`read_at` instead of writing events.

Nightly pg_cron rollups: `driver_daily`, `route_daily` (pickup/drop geohash clusters), `daily_summary`.

**The five numbers that decide this business:**

| Metric | Definition | Why |
|---|---|---|
| Driver response rate | quotes ÷ leads delivered | the make-or-break number |
| Median time to first quote | `first_quote_at − created_at` | whether the product feels alive |
| Unclaimed rate | trips expiring with zero quotes | supply gaps by area and hour |
| Repeat rider rate | riders with ≥2 trips in 30 days | habit vs novelty |
| Messages per completed trip | `bot_messages ÷ completed` | unit cost |

Also log every inbound/outbound message to `bot_messages` for debugging and cost accounting.

**Retention:** precise lat/lng is sensitive. Drop exact coordinates after 90 days, keep geohash clusters.

## WhatsApp platform notes (open gaps)

| Item | Status |
|---|---|
| **Utility template messages** | **Built.** A lead to a driver outside the 24h window goes out as the approved `lead_template` (configured in Admin → Settings, not hardcoded). The code uses a **22h** cutoff, leaving a two-hour buffer so a lead is never caught mid-expiry. A template has no Quote button, so its body copy must tell the driver to reply with a price. |
| **`statuses` webhook** | **Built.** `delivered` / `read` receipts join back to `lead_dispatches` on **`wamid`** — the id Meta returns on send, *not* the trip id. Only template sends record a wamid, so receipts cover template leads only. They are analytics, **not** a presence signal: presence comes from the driver's own replies (`last_reply_at`). |
| **KYC approval outside the window** | **Built.** Approving a driver who has not messaged in 22h (the code's buffer) uses `kyc_approved_template`; inside the window it stays free-form. KYC **rejection** is always free-form — it carries the helpline and expects a call. |
| **Schema drift** | `schema.sql` must carry every column the code reads. `drivers.last_reply_at` decides interactive-vs-template; if it is missing from a rebuilt database every lead silently becomes a template. Verified against the live project on 2026-09-30: all 9 template/help/dispute columns present. |
| **Label length caps** | Reply button **20**, list row **24**, list section title **24**, list open button **20**. `api.ts` slices defensively, but keep the copy short: Meta rejects the *whole* message with `131009` when a section title is too long, so the user gets nothing at all. |
| **Helpline number** | Set `helpline` in Admin → Settings. The chat number is on the Cloud API and **cannot receive voice calls**, so this must be a separate phone a person answers. Unset, "help" still replies rather than staying silent. |
| **Office alerts are free-form (TODO: template)** | `office_number` alerts go out as free-form messages, so Meta drops them if the office has not messaged the bot in 24h. **Register an `office_alert` utility template and send it when out of window** — otherwise a help request can arrive at the office silently never. Same pattern as `lead_template`. |
| **Webhook signature** | Every POST is verified against `X-Hub-Signature-256` (HMAC-SHA256 of the raw body, constant-time compare). Needs `WHATSAPP_APP_SECRET`; unset, the server refuses to start. A forged request gets `401` and never reaches a flow. |
| **Missing i18n keys** | `t()` echoes the key back when it is missing, so a button silently renders as its raw id (e.g. `trip_done`). Adding a button means adding its i18n entry. |
| WhatsApp Flows | Available (`TextInput` with `input-type: number` and regex, `DatePicker`, up to 100 screens, 50 components/screen, 30-char CTA; response arrives as `interactive.nfm_reply.response_json`). **Deferred** — v1 uses buttons for scheduling. Later candidates: structured quote form, proper date picker. |
| Role selection | Two reply buttons — Rider / Driver |
| i18n | Kannada default, English toggle |

## Out of scope for v1

Documented, deliberately deferred:

- **Driver rate card / standing rates** — pending evidence on whether drivers will commit to a rate
- **Browsable trip board** — v1 is pushed leads only
- **Nearby-place suggestions** and a curated `places` table — needs trip data first
- **Daily driver digest nudges** (*"You missed 5 riders yesterday"*) — TODO, not MVP
- **Native driver app** — a driver PWA exists (`driver-app/`, served at `/driver/`); a store app is deferred until background location is actually needed (D-022)
- **Radius escalation** when a trip gets no quotes — v1 expires at 30 min and offers Try again
- **Radius widening / multi-town** — v1 is effectively one locality
- Voice-note destination, photos, chat relay, in-app payments

## Implementation order

1. `server/` scaffold — Express, config, Supabase client, webhook, health
2. `schema.sql` — apply (**destroys any existing data**)
3. Test engine + CLI simulator (`testing.md`) — before the flows, so every flow is born testable
4. Role resolution and session store
5. Rider flow (`flows/rider.md`)
6. Driver flow incl. KYC (`flows/driver.md`)
7. Matching + lead dispatch + quote mechanics
8. Scheduled-trip cron, expiry cron, auto-dispute cron
9. Admin API + dashboard (`admin.md`)
10. Analytics events and rollups

## Open questions / TODO

1. Trial length and price point (₹/month) — undecided
2. Whether the rider sees the driver's rating before accepting (assumed **yes**, needed to choose)
3. Whether a driver who cancels repeatedly should be auto-suspended — policy not set
4. ~~KYC depth at launch~~ — resolved: WhatsApp upload (Aadhaar front/back, driving licence, selfie, all skippable), reviewed by office in Admin → Driver Detail. Office may still approve a driver with no documents if verified face to face.
5. Exact `max_drivers_per_lead` — start at 25, tune from response-rate data
