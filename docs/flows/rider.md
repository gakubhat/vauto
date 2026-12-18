# Rider Flow

State machine for the rider side of the single WhatsApp number. Read `docs/overview.md` first for routing, data model and shared rules.

## Signup

A number that exists in neither `riders` nor `drivers` gets role-selection buttons. Tapping **Rider** starts this flow.

| Step | State | Prompt | Stored |
|---|---|---|---|
| 1 | `awaiting_city` | "Which town are you in?" - a list of active towns, **Not listed** last. **Only when there are two or more**: with one active town it is assigned silently and with none the step is skipped, both going straight to `idle` | `riders.area_id` |
| 2 | `idle` | Menu: Book an auto / More (Change town, My name, Language, Help) | — |

There is no name step (D-046): the WhatsApp profile name is stored when it is present, and **More → My name** changes it later. A rider with no name is still shown to the driver as "your rider". Tapping **Not listed** on the town step records a `town_interest` row before asking for an optional town name, and never starts a booking. Home location later enables a one-tap booking (*"auto to home"* / *"auto from home"*).

Choosing **Book an auto** first sends a one-time orientation in the rider's language (D-047): a greeting by profile name when there is one, the line that the town's autos are in WhatsApp, and the three steps (choose pickup and drop, drivers quote, pick one and pay directly). It is plain text with WhatsApp markdown, then the town step or the menu.

## States

| State | Meaning | Exits |
|---|---|---|
| `awaiting_role` | New number, no role yet | `role_rider` → `awaiting_city` (more than one town) or `idle` (one town assigned silently, or none configured - D-010) |
| `awaiting_name` | Name edit from **More → My name** (also the legacy signup confirm, kept for sessions that were mid-signup before D-046) | a typed name → `idle` with the menu (menu edit); from a legacy signup → `awaiting_city` when there is a town to choose, `idle` when one is assigned silently or none is configured (D-010). `name_yes` stores the offered profile name; `name_change` asks for the typed one |
| `awaiting_city` | Signup step 2 / Change city — pick a town, or Not listed | `city_{areaId}` → `idle` (stored on the rider); `city_not_listed` → `awaiting_town_name` (interest stored first); anything else → re-prompt |
| `awaiting_town_name` | Not listed: optional town name | any text or `skip_town_name` → `idle`. Stored for planning only, never routed |
| `awaiting_city_switch` | A shared pin fell in another town | `switch_city_yes` → `awaiting_drop_location` (town changed, pin kept); `switch_city_no` or anything else → `awaiting_pickup_location` |
| `idle` | Nothing in progress | see priority table |
| `awaiting_pickup_location` | Booking step 1 - the place picker, one list: town-level places (5 a page), then More/Previous, Choose area (if the town has localities), Share my location and Cancel booking. The area list and one area's places are the same state, driven by `place_view` | `landmark_{id}` → `awaiting_drop_location` (the place's coordinates); `area_{id}` / `choose_area` / `back_to_town` / `back_to_areas` → another view of the picker; `more_places` / `prev_places` → next / previous page (clamped); `share_my_location` → the location request; location → `awaiting_drop_location` (or `awaiting_city_switch` if in another town, or a re-prompt if outside every town); `cancel_booking` → `idle`; typed text that matches a place → a did-you-mean confirm; otherwise an **explanatory re-prompt**, then the picker again; a greeting → `idle` |
| `awaiting_drop_location` | Booking step 2 - the same picker, no Share my location, plus *type the area name*. An area view also offers *Use <area> (area only)* | `landmark_{id}` / `use_area` / location / text → `awaiting_trip_confirm` (Use area stores the locality with no pin); picker rows as above; `cancel_booking` → `idle`; a typed text that matches a place or area → a did-you-mean confirm |
| `awaiting_trip_confirm` | Confirm card | `book_now` → `collecting_quotes`; `cancel_booking` → `idle`; `schedule` → `awaiting_schedule_slot` (only when `scheduling_enabled`; off at launch); `change_pickup` → `awaiting_pickup_location`; `change_drop` → `awaiting_drop_location` |
| `awaiting_schedule_slot` | Which 3-hour window? The **next 6 from now**, rolling across days, each row labelled with its day ("3–6 PM today") | `slot_{date}_{hour}` → `awaiting_schedule_time` |
| `awaiting_schedule_time` | Exact pickup time inside the chosen slot (≤3 rows, 12-hour labels) | `hour_{date}_{hour}` → `collecting_quotes` |
| `collecting_quotes` | Trip is open, quotes arriving | `accept_quote_{id}` → `trip_assigned` (or, if that driver was just taken, an explanation and the refreshed list); cancel → `idle`; window closes with quotes → stay here and pick, subject to the **pick deadline** (`pick_deadline_minutes`, default 10) → `awaiting_retry_choice`; window closes with none → `awaiting_retry_choice` |
| `trip_assigned` | Driver on the way, code shown | OTP verified → `ride_in_progress`; cancel → `idle` |
| `ride_in_progress` | Riding | driver `DONE` → `awaiting_completion_confirm` |
| `awaiting_completion_confirm` | "Did he drop you?" | `confirm_yes` → trip `completed` → `awaiting_rating`; `report_problem` → `idle` (trip → `disputed`, office alerted). The driver is already freed at DONE, but the trip stays `in_progress` so the rider is blocked until they answer; 24h silence turns it into `unconfirmed`, which does **not** block the rider and is **not** a dispute. A late Yes on a trip closed elsewhere is refused |
| `awaiting_rating` | Rate the driver (optional) | `rate_1`…`rate_5` → `idle`; anything else skips the rating → handled normally |
| `awaiting_cancel_confirm` | Confirm cancellation | `cancel_yes` → trip **cancelled now**, assigned driver returned to `idle` → `awaiting_cancel_reason` (optional); `cancel_no` → back to the quote list (open trip) or the driver card (assigned trip) |
| `awaiting_cancel_reason` | Optional: why? (the trip is already cancelled) — this prompt is the confirmation | `creason_*` → `idle` (reason stored, menu shown); anything else → `idle` (prompt dropped, still cancelled) |
| `awaiting_retry_choice` | Trip expired with no quotes | `retry_{tripId}` → `collecting_quotes`; `change_trip_{tripId}` → `awaiting_pickup_location`; ignore → `idle` |
| `awaiting_language` | Language picker | `lang_kannada` / `lang_english` → `idle` (ack, then the menu in the new language) |

## Diagram

<!-- DIAGRAM:START -->

```mermaid
stateDiagram-v2
    awaiting_language : New number - choose Kannada or English
    awaiting_role : Choose rider or driver
    awaiting_name : Edit your name - from the More menu
    awaiting_city : Signup step 2 - choose your town
    awaiting_town_name : Not listed - optional town name
    awaiting_city_switch : Pin is in another town - switch?
    idle : Nothing in progress
    awaiting_pickup_location : Booking step 1 - pickup
    awaiting_drop_location : Booking step 2 - destination
    awaiting_trip_confirm : Confirm card - book now or schedule
    awaiting_schedule_slot : Schedule - which slot rolling 3-hour windows
    awaiting_schedule_time : Schedule - exact time inside the slot
    collecting_quotes : Trip is open, quotes arriving
    trip_assigned : Driver on the way
    ride_in_progress : Riding
    awaiting_completion_confirm : Did the driver drop you
    awaiting_rating : Rate the driver
    awaiting_cancel_confirm : Confirm cancellation
    awaiting_retry_choice : Trip expired - try again or change
    awaiting_cancel_reason : Cancel - pick a reason

    [*] --> awaiting_language : first message from a new number
    awaiting_language --> awaiting_role : taps Kannada or English
    awaiting_language --> awaiting_language : anything else - re-prompt
    awaiting_role --> awaiting_city : taps Rider - more than one town, choose your town
    awaiting_role --> idle : taps Rider - one town assigned silently menu , or none configured D-010
    awaiting_role --> awaiting_role : anything else - re-prompt
    awaiting_name --> awaiting_city : types a name - when there is a town to choose
    awaiting_name --> idle : types a name - a menu edit returns to the menu a legacy signup assigns the town silently or asks D-010
    awaiting_city --> idle : picks a town - stored on the rider
    awaiting_city --> awaiting_town_name : taps Not listed - interest recorded first
    awaiting_city --> awaiting_city : unknown or stale town - re-prompt
    awaiting_town_name --> idle : types a town name or skips - never routed
    awaiting_city_switch --> awaiting_drop_location : taps Switch - pin kept, town changed
    awaiting_city_switch --> awaiting_pickup_location : taps Stay, or anything else - pickup choices
    idle --> awaiting_city : taps Change city, or books with no town set
    idle --> awaiting_pickup_location : types auto or book
    idle --> awaiting_drop_location : sends a location - used as pickup
    idle --> awaiting_language : taps Language in the menu
    idle --> awaiting_name : taps My name in the menu
    idle --> awaiting_pickup_location : taps Book an auto
    idle --> trip_assigned : taps a quote in the list
    idle --> collecting_quotes : has an open trip - shows its status
    idle --> ride_in_progress : has an in-progress trip - shows its status
    idle --> idle : anything else incl. hi, status - menu Book an auto, Change city, My name, Help, Language
    awaiting_pickup_location --> awaiting_drop_location : taps a place, or shares a location
    awaiting_pickup_location --> awaiting_pickup_location : types instead - explanatory re-prompt plus the place list again, or a did-you-mean
    awaiting_pickup_location --> awaiting_pickup_location : moves through the place list area, page or taps Share my location
    awaiting_pickup_location --> awaiting_city_switch : shares a pin inside another town
    awaiting_pickup_location --> awaiting_pickup_location : shares a pin outside every town - told the town, asked again
    awaiting_pickup_location --> idle : taps Cancel booking
    awaiting_drop_location --> awaiting_trip_confirm : taps a place, uses an area, sends a location or types the area name
    awaiting_drop_location --> awaiting_drop_location : moves through the place list area, page or answers a did-you-mean
    awaiting_drop_location --> idle : taps Cancel booking - wrong pickup
    awaiting_trip_confirm --> collecting_quotes : taps Book now
    awaiting_trip_confirm --> awaiting_retry_choice : taps Book now - no autos cover the pickup
    awaiting_trip_confirm --> awaiting_schedule_slot : taps Schedule
    awaiting_trip_confirm --> awaiting_pickup_location : taps Change pickup
    awaiting_trip_confirm --> awaiting_drop_location : taps Change drop
    awaiting_trip_confirm --> idle : taps Cancel booking - back to the menu
    awaiting_schedule_slot --> awaiting_schedule_time : picks a 3-hour slot - the next 6 from now
    awaiting_schedule_slot --> awaiting_schedule_slot : anything else, or the slot aged out - re-prompt
    awaiting_schedule_time --> collecting_quotes : picks an exact time
    awaiting_schedule_time --> awaiting_schedule_time : anything else - re-prompt the slot's times
    collecting_quotes --> trip_assigned : taps a quote in the list
    collecting_quotes --> collecting_quotes : window closes with quotes - rider must pick
    collecting_quotes --> awaiting_cancel_confirm : taps Cancel
    collecting_quotes --> awaiting_retry_choice : window closes with no quotes, or the pick deadline passes
    collecting_quotes --> collecting_quotes : taps a driver another rider just won - explanation + refreshed list
    collecting_quotes --> collecting_quotes : anything else - re-sends the quote list
    awaiting_retry_choice --> collecting_quotes : taps Try again - own expired trip only, same pickup and drop
    awaiting_retry_choice --> awaiting_pickup_location : taps Change details
    awaiting_retry_choice --> idle : anything else, or a Try again for a trip that is not this rider's expired one - drops the prompt and shows the menu
    trip_assigned --> ride_in_progress : driver enters the 4-digit code
    trip_assigned --> awaiting_cancel_confirm : taps Cancel
    trip_assigned --> collecting_quotes : driver cancels - trip reopens
    trip_assigned --> trip_assigned : anything else - shows trip status
    ride_in_progress --> awaiting_completion_confirm : driver sends DONE
    ride_in_progress --> ride_in_progress : anything else - cancel refused
    awaiting_completion_confirm --> awaiting_rating : taps Yes - goes to the optional rating
    awaiting_completion_confirm --> idle : taps No - trip disputed, office alerted
    awaiting_completion_confirm --> idle : taps Yes or No after the trip was closed elsewhere 24h silence, office - shows where it stands, never reverses it
    awaiting_rating --> idle : taps 1 to 5 stars
    awaiting_rating --> idle : anything else - rating skipped, handled normally
    awaiting_cancel_confirm --> awaiting_cancel_reason : taps Yes - trip cancelled now, then an optional reason
    awaiting_cancel_confirm --> collecting_quotes : taps No - open trip, back to the quote list
    awaiting_cancel_confirm --> trip_assigned : taps No - assigned trip, back to the driver card
    awaiting_cancel_reason --> awaiting_cancel_reason : anything else - reason prompt dropped, handled normally already cancelled
    awaiting_cancel_reason --> idle : picks a reason - stored, back to the menu
    trip_assigned --> idle : office closes the trip - rider told, free to book
    collecting_quotes --> idle : office closes the trip - rider told, free to book
    ride_in_progress --> idle : office closes the trip - rider told, free to book
    awaiting_completion_confirm --> idle : office closes the trip - stale Yes/No can no longer change it
```

<!-- DIAGRAM:END -->

## Message priority in `idle`

Checked top to bottom; first match wins.

| # | Condition | Action |
|---|---|---|
| 1 | Rider has an active trip (`open`/`assigned`/`arrived`/`in_progress`/`disputed`) | **Show trip status.** Never start a new booking. A `disputed` trip shows the dispute message (with the helpline) instead |
| 2 | `accept_quote_{id}` | Accept that quote. A quote that died while the list was on screen is refused with an explanation |
| 3 | Location attachment | Use as pickup, start booking → `awaiting_drop_location` |
| 4 | "auto" / "book" / "ಆಟೋ" / "ಬುಕ್" / `book_auto` | Start booking → `awaiting_pickup_location` |
| 5 | `more_menu` | The options list: change town, my name, language, help. Booking stays a button on the menu itself |
| 5b | `menu_language` | Language picker. There is no `language` keyword - the menu row covers it |
| 5c | `my_name` | Name edit → `awaiting_name`; the saved name returns to the menu |
| 6 | `menu_help` / "help" / "helpline" / "ಸಹಾಯ" | **Checked before every state branch.** Queues a help request and replies with the helpline. Works mid-trip, after a dispute, and while booking |
| 7 | Anything else, incl. "hi", "status" or "my trip" | **Menu**: Book an auto / Change city / Help / Language. No keyword to learn. Trip status has no keyword - a live trip is always caught by #1 |

Rating, Try again / Change details, completion Yes/No, the fare check and Cancel are handled only in the state that asked for them, not here. A stale button from one of those prompts is ignored by the idle branches above; it cannot act on a trip the rider is no longer in that state for.

## Message priority in `collecting_quotes`

| # | Condition | Action |
|---|---|---|
| 1 | `accept_quote_{id}` | Accept → `trip_assigned`. If another rider won that driver in the same instant, say so and re-send the updated list (the taken driver's quote is withdrawn) |
| 2 | "cancel" / `cancel_trip_{id}` | → `awaiting_cancel_confirm` |
| 3 | Anything else | Re-send the quote list |

## Session data keys

| Key | Set in | Cleared |
|---|---|---|
| `preferred_language` | onboarding | cleared by the signup reset; the `riders` row is authoritative afterwards |
| `pickup_lat` / `pickup_lng` / `pickup_text` | `awaiting_pickup_location` | a full session reset, not when the trip is created — Try again reuses them |
| `pickup_landmark_id` / `pickup_locality_id` | a place was tapped at pickup | overwritten by the next pickup; null on a shared pin |
| `drop_lat` / `drop_lng` / `drop_text` | `awaiting_drop_location` | a full session reset, not when the trip is created — Try again reuses them |
| `drop_landmark_id` / `drop_locality_id` | a place was tapped, or an area used, at drop | overwritten by the next drop; null for typed text |
| `place_view` / `area_id` / `landmark_page` | the picker: `town` \| `areas` \| `area`, the locality being browsed, the page | a full reset or a new booking (`data: {}`); kept across a view change and a re-sent list |
| `suggest_text` | a typed place matched - what "No" keeps | answered, or the next typed match |
| `pending_trip_id` | trip created, assignment, or a reopened trip | trip closed (a full reset) |
| `choice_prompted` | quote window closed with quotes still pending | trip closed or reopened |
| `proof_next` | completion answered with no drop location | location shared or skipped |
| `schedule_ymd` / `schedule_slot_start` / `schedule_hour` | scheduling steps | overwritten on the next schedule; harmless after the trip exists (only read while scheduling) |

## Button IDs

| Prefix / ID | Meaning |
|---|---|
| `role_rider` / `role_driver` | Role selection |
| `lang_kannada` / `lang_english` | Language |
| `book_auto` | Book an auto - a button on the menu (signup, after a trip, and idle): the common action is one tap, not a row behind a list |
| `more_menu` | The menu's second button: opens the options list |
| `change_city` | Menu row: pick a town again |
| `my_name` | Menu row: edit the rider's name (`awaiting_name`, back to the menu) |
| `menu_help` / `menu_language` (also `help` / `language`) | Options rows: reach the office, or change language |
| `city_{areaId}` / `city_not_listed` | Town picker: a town, or record interest |
| `skip_town_name` | Not listed: skip the optional town name |
| `name_yes` / `name_change` | Legacy signup confirm: keep the WhatsApp profile name, or type a different one |
| `landmark_{id}` / `more_places` / `prev_places` / `share_my_location` | The place picker: a saved place (re-checked when tapped), the next or previous page, or the location request (pickup only) |
| `choose_area` / `back_to_town` | The picker's views: open the area list, go back to town level (one tap from an area too). `back_to_areas` is still accepted from an old message |
| `area_{localityId}` | An area in the area list - opens its places |
| `use_area` | Drop only: use the area itself, with no pin |
| `place_yes_{id}` / `area_yes_{id}` / `place_no` | Did-you-mean for one strong match: use that place or area, or keep the typed text |
| `place_pick_{id}` / `area_pick_{id}` | Did-you-mean for several matches: pick that place or area |
| `switch_city_yes` / `switch_city_no` | Shared pin in another town: switch to it, or stay |
| `book_now` / `schedule` | Confirm card |
| `cancel_booking` | Cancel an in-progress booking (drop step and confirm card) |
| `change_pickup` / `change_drop` | Confirm card |
| `slot_{date}_{hour}` | Schedule: a 3-hour window (rolling, next 6 from now) |
| `hour_{date}_{hour}` | Schedule: exact pickup time (n is the 24-hour value; labels are 12-hour) |
| `accept_quote_{quoteId}` | A row in the quote list — pick that auto |
| `cancel_trip_{tripId}` | Cancel - on the finding-an-auto and assigned messages |
| `cancel_yes` / `cancel_no` | Cancel confirmation |
| `creason_got_another_auto` / `creason_changed_mind` / `creason_long_wait` / `creason_mistake` | Cancellation reasons - optional, after the trip is already cancelled |
| `retry_{tripId}` / `change_trip_{tripId}` | After a trip expires |
| `confirm_yes` / `report_problem` | Completion confirmation - Yes first, or report a problem (opens a dispute) |
| `find_another_auto` | No-show nudge: reopen and re-dispatch the same trip |
| `rate_1` … `rate_5` | Rating |

Note: the pickup prompt is a `location_request_message` - WhatsApp's native
**Send Location** button. The drop step has none: it is the place picker plus
typed text.

## Edge cases

1. **Location sent while idle with no active trip** — treated as pickup; booking starts immediately. This is the fastest path for a returning rider.
2. **Rider with an active trip sends anything** — always answered with trip status plus a Cancel button. The status word is friendly ("assigned to a driver", not the raw enum). A `disputed` trip shows the dispute message with the helpline instead. A second booking is impossible; `one_active_trip_per_rider` enforces it at the DB level anyway. If a stale or double-tapped *Book now* reaches that check, the rider is shown the live trip they already have (or the menu if it has since closed) rather than silence.
3. **Free text where the pickup is expected** - matched first, then **rejected**. A typed name is compared with the town's active places (exact, then a typo-tolerant score): one strong match asks *"Did you mean X?"*, several show a short list, and "No" keeps the text. The text itself is never used as a pickup, because matching runs on coordinates and a typed one would leave the rider invisible to every nearby driver (it used to produce a false *"No autos cover this area"*). With no match, the bot re-prompts for a real location and re-sends the picker. Same rule for a driver's base location.
3b. **Free text for the destination** - matched the same way, then accepted and stored as `drop_text`; the driver reads it and quotes from local knowledge. Typed drop is a first-class path (e.g. "bus stand", "railway station"). The trip carries no `drop_lat/lng` or `distance_km`, and nothing asks for the drop point afterwards (D-016).
4. **Quote arrives after the rider already accepted** — the quote is marked `lapsed` and never shown.
5. **Window closes with quotes but no tap** — the rider is asked to pick from the list and gets `pick_deadline_minutes` (default 30) from the moment the list is shown (see edge case 21). New quotes stop. The rider always picks; there is no auto-pick.
6. **Window closes with zero quotes** — trip → `expired`, rider gets *"No autos responded"* with **Try again** (same pickup/drop, no re-asking for location) and **Change details** (optional).
6a. **Try again is only for this rider's own expired trip** — a Try again button for a completed trip, or for someone else's, does not reopen anything. The rider is shown the menu instead.
6b. **No driver's coverage reaches the pickup at dispatch** — nobody is notified at all, so the trip is expired **immediately** and the rider gets *"No autos cover this area right now"* with the same **Try again** / **Change details** buttons. Never leave a rider waiting out a window that cannot produce a single quote. Distinct from "no autos responded": here nobody was ever told.
6c. **Driver cancels and nobody else covers the pickup** — the rider is told the auto dropped out only if another was actually notified. Otherwise the trip expires with the same *"No autos cover this area"* message, rather than promising another auto that is not coming.
7. **Driver cancels after accepting** — trip returns to `open`, remaining quotes stay valid, `quote_window_closes_at` is reset (not the rider's fault), rider is notified.
8. **Two riders accept the same driver** — one wins; the loser's update violates `one_active_trip_per_driver` and rolls back. That rider is shown their remaining quotes.
8b. **An old quote button is tapped after the quote died** — a quote is only acceptable while `pending`. If it was `withdrawn` (the driver took another ride) the rider is told so and the list is refreshed; a `lapsed` quote is simply refused. A stale button can never assign a driver or create an OTP on an open trip.
9. **Session expired (>24h)** — the row is deleted by cron. Role is re-resolved from the `riders` table, so the rider is never asked to pick a role again.
10. **Non-numeric text where a choice is expected** — the bot re-sends the same prompt with buttons; it never silently falls through to the menu.
11. **`resetSession` vs `upsertSession`** — use a full reset (`data = {}`) when a trip closes. Merging `{}` over existing keys does nothing and leaves stale `pending_trip_id` behind.
12. **The destination was never a pin** — a typed destination is stored as `drop_text`, and nothing after the ride asks for its coordinates. A post-ride location ask was removed as optional data collection on the critical path (D-016); the office can read a typed destination in words if it needs to investigate.
13. **A disputed trip still blocks the rider, not the driver** — `disputed` is an active status for the rider, so they cannot start a second booking until the office resolves it. An unanswered `in_progress` trip (driver sent DONE, rider has not answered) blocks the rider until the silence clock runs. Neither blocks the driver: the ride is over for him and the dispute is between the rider and the office, so he is already released and back in the matching pool (see driver flow, edge case 4).
14. **The rider never answers** — after `dispute_hours` (default 24) pg_cron flips the `in_progress` trip to `unconfirmed`, which does **not** block the rider and is **not** a dispute; the office is not alerted. A late `confirm_yes` on that trip is **refused** rather than reversing it. Only **Report a problem** creates a `disputed` trip and a dispute help request.
14b. **A Yes or Report a problem after the trip was closed elsewhere** — the office closed it, or the silence clock marked it `unconfirmed`, while the completion prompt was still on screen. Only an `in_progress` trip is the rider's to answer. Either tap is refused in the same way: the rider is told where the trip stands (unconfirmed, disputed, completed, or closed by the office), the prompt is dropped, and the status is never rewritten. The write itself is also guarded on `in_progress`, so a tap racing the office cannot win.
14c. **The assigned auto never starts** — 10 minutes after assignment with no On the way and no code, the scheduler reminds the rider once with **Find another auto** / Help. Tapping Find another auto reopens and re-dispatches the same trip (`reopenTrip`), so the rider need not cancel and re-enter details. A driver who taps On the way or enters the code stops the nudge.
15. **Rating is skippable** — on both sides, anything other than a `rate_N` tap drops the rating prompt and the message is handled normally. A rider who does not want to rate is never trapped in the prompt, and the prompt says so ("Tap a star, or send any message to skip") because 1/3/5 is all WhatsApp's three-button limit allows.
16. **Early-morning scheduling** — the pickup slots are rolling windows from now (including overnight), each labelled with its day. A trip whose lead time falls in the quiet window (22:00–07:00 IST) is offered to drivers the evening before, and the rider is told a driver is not guaranteed. **Pre-dawn/early slots are hidden once the quiet window starts** — after that the evening-before send has gone and a night send is forbidden, so the earliest bookable pickup slides to the morning. If a scheduled trip still has no quote `scheduled_confirm_minutes` (default 90) before pickup, it is expired and the rider is warned to arrange a backup — not left to find out at pickup time.
17. **No keywords needed** - anything unrecognised while idle, including "hi" or "status", shows the **menu**: Book an auto / More (Change town, Language, Help). "auto"/"book" still start a booking directly (explicit intent). The old "send auto to book, language to switch…" help text is gone.
18. **Wrong pickup / unclear drop while booking** - the drop step is the same place picker as pickup (no Send Location row) plus the ability to type the area name. Typing a destination is the path itself - there is no separate "type it" button. The confirm card has `Book now` and `Cancel`. Cancelling resets to idle, shows the menu, and creates nothing.
18b. **Pickup is a town thing** - a rider with a town is offered that town's places (five a page, with **More places** / **Previous places** when there is another page, **Choose area** when the town has localities, **Share my location** and **Cancel booking**); a stale page is clamped to the last page; tapping a place uses its coordinates, so matching is unchanged. A shared pin is checked against the town: inside it, proceed; inside another active town, offered a switch (the pin is kept); in no town, told *"Your location is outside [town]"* and asked again. With no towns configured, or no town chosen yet, the pin is accepted exactly as before. Places are never bounds-checked - the office sets them inside their town.
19. **Typing where the pickup is expected** - rejected after matching, because matching needs coordinates. The re-prompt is deliberately **different** from the first one: it explains *why* (a nearby driver has to find your exact spot) and what to do, instead of re-sending the identical line, which looked like the bot had not heard them. The picker (with `Cancel booking`) is re-sent, so a stuck rider is never trapped on booking step 1.
25. **A drop at the area, not a place** - at drop, an area view offers *Use <area> (area only)* even when the area has no places. The trip stores `drop_locality_id` and no pin: the lead says *To: Kalyan Nagar (area)* with no distance and no Navigate, and the driver app lists it without plotting it.
26. **A typed place is suggested, never substituted** - an exact match is confirmed too ("Did you mean *X*?"). The name in the question is in the rider's language, so a Kannada rider who types "jubilee circle" reads *ಜುಬಿಲಿ ಸರ್ಕಲ್ - ಸರಿಯೇ?* Tapping Yes uses the place's coordinates; No keeps exactly what was typed.
20. **Two riders pick the same driver** — Postgres assigns exactly one (the unique index decides). The loser gets *"That auto just took another ride"* and the **refreshed list**, on which that driver is already gone (his other quotes were withdrawn). If nothing is left and the window has closed, the trip expires with **Try again**.
21. **The rider never picks** — once the window closes with quotes, the rider has `pick_deadline_minutes` (default 10) to choose. The deadline is stamped **when the list is shown**, not at window close, so a delayed scheduler cannot cut it short, and it **restarts whenever the rider asks for the list again** - it measures silence, not total time, so an engaged rider is never cut off. After it, the trip expires, offers **Try again**, and frees them to book again. A pick tapped after the deadline is refused, and every scheduler expiry is conditional on the trip still being `open`, so a stale copy can never expire a ride the rider has already been assigned. Without it, an open trip would block them via `one_active_trip_per_rider` indefinitely.
22. **The quote list order** — cheapest first, then whoever replied first, then the better-rated driver, so equal prices are not ordered by luck. The rider still chooses; the platform never hides a cheaper option or reorders to favour a driver. WhatsApp lists hold ten rows, so nine quotes are shown plus Cancel. With more than nine, the list says how many autos quoted and that it is showing the cheapest nine, so the count never overstates what can be picked.
23. **The office closes the trip** — cancelling, completing, expiring or disputing it from Trip Detail messages the rider in plain words and resets the conversation to `idle`, so the next message is a normal booking. Without the reset a stale `trip_assigned` session answered every message with a cancelled trip's status and blocked new bookings. A resolved dispute keeps its own message and is sent exactly once; re-closing an already-closed trip sends nothing.
26. **The rider's name is optional** (D-046) - the WhatsApp profile name is stored silently at signup when present, never asked, and **More → My name** changes it later. It is only a label: the driver sees it on the lead ("your rider" when it is empty), and nothing authenticates by it. The emulator has no profile name, so there the name is simply empty.
24. **A greeting during booking** - "hi"/"hello"/"ಹಾಯ್" while at pickup, drop, the confirm card or a schedule step drops the half-built booking and shows the menu, because "say Hi" is what the post-trip copy promises. A live trip or signup is not affected: the trip answers with its status and signup keeps the text as input.
