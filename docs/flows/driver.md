# Driver Flow

State machine for the driver side of the single WhatsApp number. Read `docs/overview.md` first for routing, data model and matching rules. Subscription is tracking only and does not gate the bot.

## Two ways in

| Path | Who starts it | Result |
|---|---|---|
| **Office-seeded** | Office staff inserts the driver (name, phone, vehicle, base location, radius) | `approval_status = 'approved'` immediately. The driver never signs up and never has to agree to anything. Their first-ever message resolves role from the `drivers` table and lands in `idle`. |
| **Self-signup** | Driver messages the number and taps **Driver** | At launch (`DRIVER_SELF_SIGNUP` off) it captures name, vehicle and a base pin, then hands off: *"Our office will finish setting you up and call you."* With the flag on it walks the radius and KYC states below, ending `approval_status = 'pending'`. Either way **no leads until the office approves.** |

Both paths converge on the same `idle` state and the same lead handling.

## Signup states (self-signup only)

Steps 1-3 (name, vehicle, base pin) always run. Steps 4-7 (radius, KYC) only when
`DRIVER_SELF_SIGNUP=true`; at launch the driver is handed to the office after
step 3 and the office sets radius, KYC and approval in the dashboard.

| Step | State | Prompt | Stored |
|---|---|---|---|
| 1 | `awaiting_driver_name` | "What's your name?" | `drivers.name` |
| 2 | `awaiting_vehicle_number` | "Your auto number? (e.g. KA-05-1234)" | `drivers.vehicle_no` |
| 3 | `awaiting_base_location` | "Where do you usually wait for trips?" — **select** your location | `drivers.base_lat/lng` |
| 4 | `awaiting_radius` | "How far will you go for a trip?" → 2 / 3 / 5 / 8 km | `drivers.radius_km` |
| 5 | `awaiting_kyc_aadhaar_front` | "Send a photo of your Aadhaar (front)" — Skip allowed | `drivers.kyc_aadhaar_url` |
| 6 | `awaiting_kyc_aadhaar_back` | "Now the back" — Skip allowed | `drivers.kyc_aadhaar_back_url` |
| 7 | `awaiting_kyc_license` | "Now send your driving licence" — Skip allowed | `drivers.kyc_license_url` |
| 8 | `awaiting_kyc_selfie` | "Send a selfie" — Skip allowed | `drivers.kyc_selfie_url` |
| 8 | `idle` (pending) | "Your details are with us. We'll message you once verified." | `approval_status = 'pending'` |

KYC images go to the restricted **`kyc`** storage bucket (never the public `photos` bucket) and are reviewed by office staff in Driver Detail. A driver who skips all four is still `pending` — the office can approve them if they were verified face to face, or reject for missing documents. Office-seeded drivers skip this entirely.

## States

| State | Meaning | Exits |
|---|---|---|
| `awaiting_role` | New number, no role | `role_driver` → `awaiting_driver_name` |
| `awaiting_driver_name` | Signup 1 | text → `awaiting_vehicle_number` |
| `awaiting_vehicle_number` | Signup 2 | text → `awaiting_base_location` |
| `awaiting_base_location` | Signup 3 | location → `awaiting_radius`; anything else → re-prompt |
| `awaiting_radius` | Signup 4 | `radius_{n}` → `awaiting_kyc_aadhaar_front` |
| `awaiting_kyc_aadhaar_front` | Signup 5 | image → `awaiting_kyc_aadhaar_back`; `skip_kyc` → `awaiting_kyc_aadhaar_back` |
| `awaiting_kyc_aadhaar_back` | Signup 6 | image → `awaiting_kyc_license`; `skip_kyc` → `awaiting_kyc_license` |
| `awaiting_kyc_license` | Signup 7 | image → `awaiting_kyc_selfie`; `skip_kyc` → `awaiting_kyc_selfie` |
| `awaiting_kyc_selfie` | Signup 8 | image or `skip_kyc` → `idle` (pending), docs saved |
| `idle` | Available, receives leads | see priority table |
| `awaiting_quote_amount` | Tapped Quote on a lead | valid number → quote created → `idle`; invalid → re-prompt |
| `trip_assigned` | Won a trip, not yet moving | `start_trip` → `en_route`; `arrived` (skipping the step) → `awaiting_ride_otp` (the rider is still told the driver is on the way); the rider's code → `awaiting_ride_otp` (the code is the arrival); cancel → `awaiting_cancel_confirm` |
| `en_route` | Tapped I am on the way, heading to pickup | `arrived` → `awaiting_ride_otp`; cancel → `awaiting_cancel_confirm` |
| `awaiting_ride_otp` | Entering the rider's code | correct code → `ride_in_progress` (the code is the arrival - there is no separate arrived status); wrong → re-prompt (max 10); Cancel or `cancel` → `awaiting_cancel_confirm`; the rider cancels → `idle` |
| `ride_in_progress` | Riding | `DONE` → driver **freed** (leaves every active-trip lookup), dropped to `idle`; trip stays `in_progress` until the rider confirms or disputes |
| `awaiting_cancel_confirm` | Confirming cancellation | `cancel_yes` → `awaiting_cancel_reason`; `cancel_no` → back |
| `awaiting_cancel_reason` | Pick a reason for dropping the trip (tap only) | `creason_*` → `idle` (trip reopened for other drivers; the cancelling driver is not offered it again) |
| `awaiting_language` | Language picker | `lang_kannada` / `lang_english` → previous state |

There is **no online/offline state.** Drivers are always in the matching pool. If they are not working they simply do not reply; presence is inferred from the driver's own replies (`last_reply_at`), never from a toggle. Delivery/read receipts are only recorded for template leads, so they do not show presence for drivers reached by free-form messages.

## Diagram

<!-- DIAGRAM:START -->

```mermaid
stateDiagram-v2
    awaiting_language : New number - choose Kannada or English
    awaiting_role : Choose rider or driver
    awaiting_driver_name : Signup step 1 - name
    awaiting_vehicle_number : Signup step 2 - auto number
    awaiting_base_location : Signup step 3 - where you wait
    awaiting_radius : Signup step 4 - coverage radius
    awaiting_kyc_aadhaar_front : KYC step 1 - Aadhaar front
    awaiting_kyc_aadhaar_back : KYC step 2 - Aadhaar back
    awaiting_kyc_license : KYC step 3 - driving licence
    awaiting_kyc_selfie : KYC step 4 - selfie
    idle : Available - receives leads
    awaiting_quote_amount : Entering a price for one trip
    trip_assigned : Won a trip, heading to pickup
    awaiting_ride_otp : Arrived, entering the rider code
    ride_in_progress : Riding
    awaiting_cancel_confirm : Confirm cancellation
    awaiting_cancel_reason : Cancel - pick a reason
    en_route : Started towards the pickup

    [*] --> awaiting_language : first message from a new number
    awaiting_language --> awaiting_role : taps Kannada or English
    awaiting_language --> awaiting_language : anything else - re-prompt
    awaiting_role --> awaiting_driver_name : taps Driver
    awaiting_role --> awaiting_role : anything else - re-prompt
    awaiting_driver_name --> awaiting_vehicle_number : types a name
    awaiting_vehicle_number --> awaiting_base_location : types the auto number
    awaiting_base_location --> awaiting_radius : sends a location - a typed area is rejected
    awaiting_radius --> awaiting_kyc_aadhaar_front : taps a radius
    awaiting_radius --> awaiting_radius : anything else - re-prompt
    awaiting_kyc_aadhaar_front --> awaiting_kyc_aadhaar_back : sends photo or taps Skip
    awaiting_kyc_aadhaar_back --> awaiting_kyc_license : sends photo or taps Skip
    awaiting_kyc_license --> awaiting_kyc_selfie : sends photo or taps Skip
    awaiting_kyc_selfie --> idle : sends photo or taps Skip - now pending approval
    idle --> awaiting_quote_amount : taps Quote on a lead
    idle --> awaiting_quote_amount : types an amount with exactly one open trip
    idle --> awaiting_quote_amount : taps Quote on a lead
    awaiting_quote_amount --> idle : types a valid amount - quote sent
    awaiting_quote_amount --> awaiting_quote_amount : invalid amount - re-prompt
    awaiting_quote_amount --> idle : trip taken or expired
    trip_assigned --> en_route : taps I am on the way - rider told
    trip_assigned --> awaiting_ride_otp : taps I have arrived - asks for the rider code no arrived status
    trip_assigned --> awaiting_ride_otp : sends the rider's code - the code is the arrival
    awaiting_ride_otp --> ride_in_progress : enters the correct 4-digit code - this is the arrival
    awaiting_ride_otp --> awaiting_ride_otp : wrong code - re-prompt
    awaiting_ride_otp --> awaiting_cancel_confirm : taps Cancel or types cancel - the trip can still be dropped
    awaiting_ride_otp --> awaiting_ride_otp : ten wrong attempts - locked every message is refused until the office resets the session
    ride_in_progress --> ride_in_progress : anything else - send DONE
    idle --> awaiting_cancel_confirm : types cancel with an active trip
    idle --> en_route : taps On the way on an assigned trip
    idle --> awaiting_ride_otp : taps I have arrived, or sends the code
    idle --> trip_assigned : anything else on an assigned trip - shows the start prompt
    idle --> ride_in_progress : anything else on a started trip - shows the DONE prompt
    awaiting_cancel_confirm --> awaiting_cancel_reason : taps Yes - asked for a reason
    awaiting_cancel_confirm --> trip_assigned : taps No
    idle --> awaiting_language : types language
    idle --> idle : not approved - told to wait
    idle --> idle : anything else, incl. radius_ - the office sets the radius
    idle --> idle : anything else, incl. greetings - menu Help, Language
    awaiting_cancel_reason --> awaiting_cancel_reason : anything else - re-prompt
    awaiting_cancel_reason --> idle : picks a reason - trip reopened and re-offered
    trip_assigned --> idle : office closes the trip - driver told, free for leads
    awaiting_ride_otp --> idle : office closes the trip - driver told, free for leads
    ride_in_progress --> idle : office closes the trip - driver told, free for leads
    en_route --> awaiting_ride_otp : taps I have arrived
    en_route --> awaiting_cancel_confirm : taps Cancel
    en_route --> en_route : anything else - re-prompt
    trip_assigned --> trip_assigned : anything else - shows the trip card
```

<!-- DIAGRAM:END -->

## The lead

Sent in **one batch** to approved, subscribed drivers whose `radius_km` covers the pickup, capped at `max_drivers_per_lead` (default 25); the nearest pool is shuffled so the same few are not always first. A driver is never offered the same trip twice.

> 🚕 **New trip**
> **From:** Gandhi Circle (400 m away)
> **To:** Bus Stand (About 1.8 km)
> **When:** now *(or "Tomorrow 9:00 AM")*
> Click "Quote" or just reply with your price, like 70

Place names are shown in the driver's own language (Kannada if he reads
Kannada), falling back to the other language and then to the name the rider
chose. The "(About …)" part is omitted when the trip has no distance - a typed
drop has no coordinates, so the lead says nothing rather than rendering an
empty parenthetical. An **area-only** drop (a locality, no pin) reads
*To: Kalyan Nagar (area)* and gets no Navigate link.

Two ways to answer, both valid:

- **Tap `[Quote]`** → `awaiting_quote_amount` with `pending_trip_id` set → next number becomes the quote. Unambiguous.
- **Just type a number** → only when exactly one open trip was dispatched to them. With several, they are told to tap Quote on the one they mean (never a guess).

**Validation:** the amount must parse to a plausible number (10–10000 rupees). Anything else re-prompts *"Just send the amount in rupees, like 70."*

**One live quote per driver per trip.** A second number while that quote is still `pending` is rejected: *"You've already quoted ₹70 for this trip."* A lapsed or withdrawn quote is void, so the driver can price the reopened trip again (edge case 8).

**Quotes on several trips at once** are allowed. The moment one is accepted, the rest are set to `withdrawn`. Those riders are **not** pushed a message; the quote simply disappears from their refreshed list, and a stale tap is refused (rider flow, edge case 8b). `one_active_trip_per_driver` means this can never double-book the driver.

## Message priority in `idle`

| # | Condition | Action |
|---|---|---|
| 1 | Driver has an active trip (`assigned`/`arrived`/`in_progress`, or the session is `en_route`) | Route by ride state — see below |
| 2 | `quote_{tripId}` | → `awaiting_quote_amount` |
| 3 | Location attachment | → `awaiting_base_confirm` |
| 4 | Bare number | Quote when exactly one trip is open; with several, told to tap Quote on the one they mean; with none, the menu (there is nothing to price) |
| 5 | `radius_{n}` | Set `radius_km`, reply with the update, stay `idle` |
| 6 | "language" / "ಭಾಷೆ" (case-insensitive) | → `awaiting_language` (menu) |
| — | "help" / "ಸಹಾಯ" | **Checked before every state branch**, including the approval gate. Queues a help request and replies with the helpline. When `DRIVER_APP_URL` is set, the reply also links the driver PWA (riders never get the link) |
| 7 | Greetings ("hi"…) **and anything unrecognised** | **Menu**: *Help* / *Language* |

`arrived_{tripId}`, `DONE`, `rate_{n}` and `base_yes`/`base_no` are handled only in the state that asked for them (active trip, `ride_in_progress`, `awaiting_rider_rating`, `awaiting_base_confirm`), not in `idle`.

**Why the catch-all is now a menu.** The old greeting and catch-all were
text-only: a driver with no trips was told to "reply with a number to quote"
(unactionable), and an unknown word produced *"Sorry, I did not understand."*
with a list of keywords. Both now show the same three tappable actions, so a
driver never has to learn a keyword. `See trips` is only offered when a trip is
actually open to him.

**Why "language" is compared case-insensitively.** The rider flow lowercases
its input; the driver flow did not, so "Language" or "LANGUAGE" from a driver
fell straight through to the catch-all. Both now match the same way. Greetings
now report the driver's real situation instead.

## Message priority while a trip is active

| State | Accepted input | Anything else |
|---|---|---|
| `trip_assigned` | `start_trip`, `arrived_{tripId}`, "arrived" (still tells the rider on the way), "cancel" | *"Tap when you start towards the rider."* |
| `en_route` | `arrived_{tripId}`, "arrived", "cancel" | *"Tap when you reach the pickup."* |
| `awaiting_ride_otp` | 4-digit code, "cancel", `cancel_trip_{tripId}` | *"Ask the rider for the 4-digit code and send it."* |
| `ride_in_progress` | `DONE` | *"Send DONE when you drop the rider."* |

## Session data keys

| Key | Set in | Cleared |
|---|---|---|
| `preferred_language` | onboarding | cleared by the signup reset; the `drivers` row is authoritative afterwards |
| `name` / `vehicle_no` | signup | scratch only — never read again; the `drivers` row is authoritative |
| `pending_trip_id` | `awaiting_quote_amount` / `awaiting_trip_pick` | quote submitted, or the trip is unavailable |
| `kyc_aadhaar_front_url` / `kyc_aadhaar_back_url` | KYC steps | written to `drivers` on the selfie step |
| `pending_base_lat` / `pending_base_lng` / `pending_base_text` | location sent while idle | confirmed or declined |
| `otp_attempts` | first wrong OTP | reset on a correct code; **not** reset by the driver's own messages, so a lockout lasts until the office resets the session |
| `pending_rate_trip_id` | driver sends DONE | rating submitted; a skipped rating leaves the key but it is not read outside `awaiting_rider_rating` |

## Button IDs

| Prefix / ID | Meaning |
|---|---|
| `role_driver` / `role_rider` | Role selection |
| `lang_kannada` / `lang_english` | Language |
| `radius_{n}` | Coverage radius |
| `skip_kyc` | Skip a KYC upload step |
| `quote_{tripId}` | Start a quote for a trip |
| `help` / `language` | Menu buttons: reach the office, or change language |
| `start_trip` | I am on the way - tells the rider, moves to `en_route` |
| `arrived` | I have arrived - asks for the rider's code |
| `trip_done` | Rider dropped - frees the driver; trip then awaits the rider's confirmation (came with "trip started") |
| `cancel_trip_{tripId}` / `cancel` | Cancel - on the assignment, arrival and code-prompt messages |
| `cancel_yes` / `cancel_no` | Cancel confirmation |
| `creason_unreachable` / `creason_too_far` / `creason_vehicle_problem` / `creason_not_available` | Cancellation reasons |

Navigation is sent as a separate **CTA URL** message (`navigate` → a Google Maps
directions link), because WhatsApp does not allow a URL button and reply
buttons in the same message.

## Edge cases

1. **Pending driver sends anything** — *"Your details are with us. We'll message you once verified."* No leads are dispatched to `pending` or `suspended` drivers.
1. **Image arrives outside a KYC state** — ignored. Only `awaiting_kyc_*` states accept uploads; anything else gets no reply rather than a confusing one.
1. **Non-image in a KYC state** — re-sends the same prompt with the Skip button. Never advances on text.
1. **Text where the base location is expected** — **rejected**. Matching runs on coordinates, so a typed area name used to leave the driver silently out of every lead. The bot re-prompts for a real location. A later location update (`awaiting_base_confirm`) is the way to move base during the day.
2. **Subscription date has passed** — nothing happens. The driver keeps receiving leads and quoting; the expiry is only a renewal reminder for the office (`docs/overview.md` → Subscription).
3. **Location sent while idle** → `awaiting_base_confirm`: *"Update where you wait to this location?"* Yes/No. Autos move during the day, so this must be easy.
4. **Driver already has an active trip** — excluded from all matching until the trip closes (`one_active_trip_per_driver`, which also ignores any trip he has already finished). The index releases the driver the moment he sends `DONE` (`done_at` set) and ignores **disputed** trips too: the ride is over and the dispute is between the rider and the office, so holding the driver out of the pool would punish him for a fare the office has not even ruled on. The rider, by contrast, is still blocked by the unconfirmed `in_progress` trip and by `disputed` until the office closes it.
4b. **Driver sent DONE but the rider has not answered yet** — the driver is already released and rating the rider; waiting for the rider's Yes/No would keep a paying driver idle on a tap he cannot control. The trip stays `in_progress` so the rider cannot start a second booking and the 24h silence still turns it into `disputed`. The rider's Yes then closes it as `completed`; No moves it to `disputed`.
5. **Wrong OTP** — re-prompt, `otp_attempts` incremented. After 10 wrong codes the driver is told to contact the office and stays **locked**: every later message, including a correct code or a fresh "arrived", is refused until the office resets his session from Recover. The lock is not reset by the driver's own messages. The code does not expire with time: it stays valid while the trip is live (assigned, arrived or in progress) however long pickup takes, and the cleanup job deletes it only once the trip is closed. On lockout the rider is also told and a help request is opened for the office.
6. **Driver cancels after accepting** — allowed, recorded in `events` as `cancelled` with `cancelled_by = 'driver'`, counts against reliability. Trip returns to `open`; the rider keeps their other quotes and the window is reset. Every ride-run field is cleared (pick deadline, arrival, start, dispute evidence), exactly as for Try again, so the reopened trip cannot expire on a stale deadline. The re-dispatch **excludes the driver who just cancelled** - he dropped it for a reason and must not be asked to quote it again - and the rider's "we are finding another" message carries its own Cancel button. If nobody else covers the pickup, the trip expires rather than going back to him.
7. **Quote arrives after the rider accepted someone else** — the quote is never created; the driver's reply gets *"That trip was taken."*
7b. **A driver wins one ride while holding quotes on others** — his other pending quotes are set to `withdrawn` and he is told *"your other quotes were withdrawn - you can only be on one ride at a time"*, so the vanished rides are not a mystery.
7c. **"Will I actually get rides?"** — asked at signup. The pending-approval and verified messages say plainly that leads are shared among drivers nearby, that riders pick on price, rating and reply speed, and that every lead becoming a ride is not guaranteed. Setting this expectation up front is cheaper than a churn conversation later.
7d. **Staying responsive pays** — a driver who replied in the last 22h is "warm", and warm leads are free to send (dormant ones are capped by `template_leads_per_driver_per_day`). Warm-first ordering was removed for launch; see [config-and-matching](../plans/system/config-and-matching.md).
7e. **The office can recover skipped documents** — a driver may skip any of the three KYC photos. From the driver page the office can **upload** the missing Aadhaar front/back or selfie, or **ask the driver** to send them again. The request re-enters the same `awaiting_kyc_aadhaar_front → back → selfie` steps and only reaches the driver inside the 24h window; outside it the office uploads instead. Re-sending only writes the steps that produced an image, so it never wipes a document that is already on file.
8. **Driver quotes their own trip twice** — rejected with the existing amount (see above) while that quote is still live. A quote that was **lapsed** (Try again reopened the trip) or **withdrawn** (he won another ride) is void, so he can price the trip again and the new amount replaces the old one.
9. **Lead undelivered** — recorded from the `statuses` webhook. Never re-sent automatically in v1; used only for delivery analytics (presence comes from replies).
10. **Session expired (>24h)** — row deleted by cron; role re-resolved from `drivers`, so the driver never re-picks a role and never re-signs up.
11. **Office changes a role** — only staff can move a phone between `riders` and `drivers`. The session is deleted by staff action so the new role takes effect on the next message.
12. **Newly approved driver says "Hi"** — he is told he is all set and will be messaged when a trip comes up, **not** told to quote. The fall-through used to send *"reply with a number to quote"*, which instructs a driver to act on a trip that was never dispatched to him. A driver with open trips and says "Hi" gets the count and the nudge to price instead.
13. **Office number messages the bot** — dropped by design, logged as inbound with body `(office reply - not processed)`. The office answers alerts from this number, so without the guard their reply would start a rider/driver signup with staff. **Consequence: the office number cannot test the bot, and cannot itself be a rider or driver.**
14. **The office closes the trip** — the driver is told it is closed and dropped to `idle` instead of riding to a pickup that no longer exists. Closing a trip he already finished with DONE leaves his rating prompt alone. Deleting his account releases a live trip the same way: an assigned or arrived ride is reopened for the other drivers, and one already `in_progress` is cancelled with the rider told.
15. **The rider cancels** — the assigned driver is told and his session is reset to `idle`, so his next message does not land in `awaiting_ride_otp` (or another trip state) for a trip that no longer exists.

## Deferred (documented, not built)

- **Daily digest nudge**: *"You missed 5 riders yesterday (~₹350 of trips)."* One evening message. Intended as the main lever for lifting response rate once there is data.
- **Standing rate card** — driver sets "₹15/km, min ₹40" once and the platform quotes automatically. Blocked today because the platform cannot know whether a driver is actually active.
- **Browsable trip board** — send "board" to see open trips and quote any of them.
- **Changing an existing quote.**
