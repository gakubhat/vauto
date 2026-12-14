# Trip lifecycle - who is notified, when

One trip from booking to close, across all the people involved: the rider, the
drivers offered the lead, the office. The per-role state machines are in
`docs/flows/rider.md` and `docs/flows/driver.md`; this is the sequence that
neither of them shows alone.

Read it to answer "what just happened?" (admin panel, a support call) or "was
that expected?" (UX testing, a new flow test). When this page and the code
disagree, the code wins - fix this page.

Numbers below are the shipped defaults from `settings`; the office can tune
them in Admin -> Settings.

## 1. Booking

The rider confirms a trip (landmark or shared pin, plus a destination):

- `trips` row is created as `open`, with `quote_window_closes_at = now +
  quote_window_minutes` (30).
- Dispatch runs immediately (see below). Nothing is charged and no fare is set
  by the platform.

## 2. Lead dispatch - who gets it

A driver is a candidate only if **all** of these hold (the `find_nearby_drivers`
SQL function, the same one `emu_audience` calls):

- `approval_status = 'approved'`
- has a base pin (`base_lat` / `base_lng`)
- belongs to the rider's town (`area_id`)
- the pickup is within **that driver's own `radius_km`** of his base
- he is **not on an active trip** (`assigned` / `arrived` / `in_progress`)

Then dispatch narrows it further:

- he was not already offered this trip (`lead_dispatches`)
- the total offers stay under `max_drivers_per_lead` (25)
- a driver outside the 24-hour WhatsApp window is only messaged with an
  approved template, at most `template_leads_per_driver_per_day` (5) times a
  day; a driver who has replied recently is "warm" and gets the interactive
  lead with its Quote button

**There is no progressive widening.** The staging and warm-first ranking were
removed for launch (D-013, D-015): everyone covering the pickup is offered in
one batch, nearest pool shuffled so the same few are not always first. A later
`next_lead_batch_at` exists only to retry a batch whose sends failed.

What the rider is told:

- drivers reached: *"Request sent to N nearby drivers; no auto is booked yet..."*
- nobody covers the pickup: *"No autos cover this area right now"* with
  **Try again** / **Change details**, and the trip expires **immediately**
- every send failed: never reported as "no cover"; the batch is retried

## 3. Quoting

A driver replies with an amount (or taps **Quote**) -> a `quotes` row.

- The rider gets one WhatsApp list of pending quotes, refreshed as each arrives:
  cheapest first, then first reply, then rating. WhatsApp caps it at 9 rows plus
  **Cancel**.
- The rider is never shown a driver count before booking.

## 4. Window close and picking

At `quote_window_closes_at` (30 min):

- with quotes: the same list is shown again with a **pick deadline**
  (`pick_deadline_minutes`, 10). It is a silence timer, restarted whenever the
  rider asks for the list again. There is no auto-pick - the rider always taps.
- no quotes: the trip expires with **Try again**.
- no pick by the deadline: the trip expires with **Try again**.

## 5. Assignment

The rider taps a row -> `assigned`, guarded by `one_active_trip_per_driver` in
Postgres (two riders tapping the same driver: exactly one wins).

- A 4-digit pickup code is written to `trips.code_4digit` and `trip_otps`.
- **Rider** gets the driver card: name, vehicle, agreed fare, phone number,
  code, and Cancel/Help.
- **Driver** gets the assignment message and the pickup details.
- The driver's other pending quotes are withdrawn.

**Driver no-show:** if the assigned driver has neither tapped *On the way* nor
*Arrived* 10 minutes after assignment, the rider is reminded once and offered
**Find another auto**.

## 6. Pickup

- Driver taps **I am on the way** (optional) -> rider is told someone is moving.
- Driver taps **I have arrived** -> rider is shown the code again.
- Driver enters the code -> `in_progress`, and gets navigation to the drop.
  The code is valid as long as the trip is live (not an hour timer), and the
  trip row's code is a fallback if the OTP row is missing.
- Ten wrong codes -> driver is locked out of the code and the office gets a
  support request; the rider is told.

## 7. End of the ride

- Driver sends **DONE** -> the ride is over for him: he is released for new
  leads immediately and asked to rate the rider.
- **Rider** is asked *"Did the driver drop you?"*
  - **Yes** -> `completed`, optional rating.
  - **Report a problem** -> `disputed`; the office is alerted and resolves it.
  - no answer for `dispute_hours` (24) -> `unconfirmed`; **no** dispute and no
    office alert, and the rider is free to book again (D-016, D-027).
- Rider may cancel any time before the code is entered; driver may cancel after
  accepting. Both give a reason. A driver dropping out reopens the trip and
  re-dispatches to the other nearby drivers immediately.

## 8. Office and scheduler

The office number gets alerted for: help requests, disputes, OTP lockouts.
Free-form office alerts are dropped outside the 24-hour window unless an
office template is registered (a known gap in `docs/status.md`).

The scheduler tick (60s) handles: scheduled-trip leads, quote-window expiry,
pick-deadline expiry, no-show reminders, retrying failed lead batches, retrying
undelivered office alerts, and dispute alerts. Scheduling is **off at launch**.

## Who is notified - quick table

| Moment | Rider | Drivers | Office |
|---|---|---|---|
| Trip booked | "Request sent to N" or no-cover | eligible drivers in one batch | - |
| Quote arrives | refreshed list | - | - |
| Window closes | list + pick deadline | - | - |
| Assigned | driver card + code | winner only | - |
| On the way / arrived | told | - | - |
| Code entered | - | trip starts | - |
| DONE | "did the driver drop you?" | released | - |
| Rider confirms | completed + rating | - | - |
| Rider reports a problem | dispute message | - | alert |
| Rider silent for 24h | unconfirmed | - | none |
| Driver no-show 10 min | reminder + Find another auto | - | - |
| Help / OTP lockout | - | - | alert |

## "Why did nobody get a message?"

Check in this order:

1. **No drivers at all in the town** - the rider gets the no-cover message.
2. **Driver out of range** - the pickup is farther than his `radius_km` from his base.
3. **Wrong town** - the driver's `area_id` is not the trip's.
4. **Driver busy** - he is on another active trip.
5. **Cap reached** - `max_drivers_per_lead` offers already went out.
6. **Dormant driver** - outside the 24-hour window, and either no approved
   template or the daily template cap is hit.
7. **Every send failed** - the batch stays open and is retried; the rider is
   not told "no cover".
8. **Office message missing** - outside the 24-hour window, free-form office
   alerts are dropped.

## Checking it in the emulator

- `emu_audience({ lat, lng, phone })` - who *should* be eligible for a pickup.
- `emu_read({ phone })` - what a given driver actually received.
- `emu_state({ phone })` - the session the bot thinks that person is in.
- Admin -> Sessions / Trips - the same data, with the full transcript.
