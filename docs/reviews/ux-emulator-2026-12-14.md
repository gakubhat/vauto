# WhatsApp UX review - emulator run 2026-12-14

Exploratory run against the local Dharwad seed. Personas are advisory notes,
not pass/fail. All phones ended `idle` with no live trips.

Scenarios run: S1 (first-time rider, Kannada), S2 (distracted rider), S3
(two-sided happy path), S4 (driver out-of-order), S5 (silent drivers), S6
(driver onboarding), S7 (Kannada-only rider, covered inside S4).

---

## Findings

### S2 / S7 rider - pickup landmark pages have no way back
- Phone: +919980000005 (Ravi Shetty)
- Did: Book an auto, then tapped "More places" until the last page.
- Expected: a way to go back a page, or at least a cancel row on every page.
- Got: the last page (page 5) contained only "Share my location" - no "More
  places", no back, no cancel. The earlier pages have no back either; "More
  places" just advances.
- State: `awaiting_pickup_location`, `landmark_page: 5`
- Severity: confusing (near dead end - the only escape is sharing a location)

### S2 rider - a wrong typed pickup drops the landmark list
- Phone: +919980000005
- Did: sent `where is this` while a pickup was expected.
- Expected: a re-prompt that still offers the landmark list.
- Got: "ನಿಮ್ಮ ಆಟೋ ಸಿಗಲು ನಿಮ್ಮ ನಿಖರವಾದ ಸ್ಥಳ ಬೇಕು..." plus a location request and a
  single "Cancel booking" button. The landmark list was not re-sent, so to pick
  a landmark the rider must cancel and start over.
- State: `awaiting_pickup_location` (unchanged page)
- Severity: confusing

### S1 / S5 rider - cancel reason is asked after the trip is already cancelled
- Phone: +919980000099 (Asha), +919980000006 (Divya Pai)
- Did: tapped Cancel trip, then "Yes, cancel".
- Expected: one flow - reason, then the confirmation.
- Got: first "ಪ್ರಯಾಣ ರದ್ದಾಗಿದೆ." / "Trip cancelled." with "Book again" and "Help"
  buttons, then a second message "ಕ್ಷಮಿಸಿ. ಏಕೆ ರದ್ದು ಮಾಡುತ್ತಿದ್ದೀರಿ?" / "Sorry about
  that. Why are you cancelling?". The reason list arrives after the trip is gone
  and after the rider has been told to book again.
- State: `awaiting_cancel_reason`, `current_trip_id` still set until a reason is
  picked
- Severity: papercut

### S3 rider - rating offers only 1, 3 and 5, with no skip
- Phone: +919980000007 (Sunil Gouda)
- Did: confirmed the ride was complete.
- Expected: a full scale, or a way to skip rating.
- Got: three buttons, ★1, ★3, ★5. A rider who wants 4 stars cannot say so, and a
  rider who does not want to rate has no visible way out.
- State: `awaiting_rating`
- Severity: papercut

### S3 rider - the dispute button comes before the happy path
- Phone: +919980000007
- Did: reached "Did the driver drop you?" after the trip.
- Expected: "Yes" first, then "Report a problem".
- Got: buttons ordered "Report a problem", "Yes".
- State: `awaiting_completion_confirm`
- Severity: papercut

### S4 driver - typed "arrived" skips "on the way", so the rider is never told
- Phone: +919990000001 (Ramesh Naik), rider +919980000003 (Meena Joshi)
- Did: after assignment, typed `arrived` without tapping "I am on the way".
- Expected: either a nudge to start first, or the rider still being told the
  driver is on the way.
- Got: the driver went straight to `awaiting_ride_otp`; the rider received only
  "Ramesh Naik ಬಂದಿದ್ದಾರೆ..." and never got the "coming to you" message. (The
  Arrived button is not even offered until `en_route`, so this only happens via
  typed text - but typing is exactly what a hurried driver does.)
- State: driver `awaiting_ride_otp`, rider `trip_assigned`
- Severity: papercut (tolerance is deliberate, the missing rider notice is not)

### S6 driver - welcome copy promises a pickup code the driver never gets
- Phone: +919990000099 (Basavaraj, new driver)
- Did: completed driver signup (name, vehicle, base location).
- Expected: welcome copy matching the real flow.
- Got: "...ನೀವು ಆಯ್ಕೆಯಾದರೆ ಪಿಕಪ್ ಕೋಡ್ ಮತ್ತು ಪ್ರಯಾಣಿಕರ ಫೋನ್ ಸಂಖ್ಯೆ ಸಿಗುತ್ತದೆ."
  ("if chosen you get the pickup code and the rider's phone number"). In the
  real flow the rider holds the 4-digit code and tells it to the driver, who
  sends it back. The welcome message is also one very long paragraph-bullet
  message for a less tech-literate audience.
- State: `idle`, driver `approval_status: pending`
- Severity: confusing

### S3 rider - rating has no *visible* skip (qualified)
- Phone: +919980000007
- Follow-up: `rider.ts` (awaiting_rating) treats anything other than `rate_N` as
  a skip, so the rider is not trapped - but nothing on the prompt says so. The
  1/3/5-only scale is deliberate. Re-worded: discoverability, not a dead end.

### S1 / S5 rider - cancel reason after the cancel (qualified)
- Deliberate per D-017 (cancel is final, the reason is an optional follow-up).
  Kept as a copy/ordering note only: the "Book again" message arrives before
  the reason prompt, which reads as two unrelated flows.

### S1 / S3 driver - the lead template is English whatever the driver's language
- Phone: +919990000002 (Suresh Patil)
- Did: received the new-lead template.
- Expected: copy in the driver's own language, or at least a consistent one.
- Got: an English template (`new_lead`, "Now") with Kannada placeholders
  ("ಜುಬಿಲಿ ಸರ್ಕಲ್"). The bot's own replies afterwards follow the driver's
  language, so the first thing a Kannada driver sees is mixed.
- State: n/a
- Severity: papercut (may be a Meta template-language limit - worth confirming)

### S9 office - approval alone does not put a new driver in the matching pool
- Driver: +919990000099 (Basavaraj)
- Did: approved him from the admin API/dashboard, then had a rider book
  nearby.
- Expected: an approved driver gets the lead.
- Got: `approval_status: approved`, trial written, but `area_id` stayed `null`
  and he was **not** in the trip's dispatches. `emu.audience` without a phone
  listed him (no town scope), but scoped to the rider's town it did not.
  After a `PATCH /drivers/:id { area_id }` he was dispatched, quoted and was
  assigned normally.
- State: driver `approved`, `area_id` null until set
- Severity: blocker for the office path (silent - nothing tells the office the
  driver still needs a town)
- Status: **fixed 2026-12-15** - approval now refuses without a town (D-028),
  the dashboard says so next to Approve, regression test
  `server/tests/flows/approval-town.test.ts`. Re-run S9 to confirm.

### S9 driver - the lead copy has an unclosed marker and an empty distance
- Driver: +919990000099
- Did: received his first lead.
- Expected: "...(approx 1.2 km)" or no parenthetical at all.
- Got: `_50 m ದೂರದಲ್ಲಿ` (an underscore opened, never closed) and
  `SDM Hospital (ಸುಮಾರು )` - "(approximately )" with nothing in it, because
  the drop has no coordinates. The double blank line before the last line also
  shows.
- State: n/a
- Severity: papercut (copy)
- Status: **fixed 2026-12-15** - the marker is closed, the distance
  parenthetical is omitted when the trip has none, and the double blank line is
  gone (`server/tests/whatsapp.test.ts`, "lead copy").

## Steps observed after the flow cuts

The run went through the cut flows (commit 372c8ad rider-flow-cuts, ed09fb1
driver-flow-cuts), not the old ones:

- New rider onboarding: 3 taps (language, role, name) before the menu.
- Booking: menu row, pickup row, typed destination, Book now - 4 actions; the
  confirmation card is a single screen.
- Assignment: one message carries driver name, vehicle, fare, call number and
  code - no follow-up needed.
- Ride end: Yes, then rating - 2 taps (the drop-location share and fare check
  are gone, as intended).
- New driver onboarding: 3 typed/shared inputs (name, vehicle, base pin) then
  the welcome message.
- Driver quoting: bare `70` works with one open trip - 1 action.
- Driver ride: I am on the way, arrived-via-code, rider dropped - the arrival
  is the code, no separate arrived status (matches D-020).

Not covered in this run: `DRIVER_SELF_SIGNUP` on vs off (only the default was
exercised), the 10-minute pick deadline (real time), and a comparison against
the pre-cut flows.

---

## What went well

- Onboarding (S1, S6): language -> role -> name, three taps, no dead ends; the
  Kannada copy is complete and the role question is clear.
- Booking (S1, S3, S4): confirmation card names the pickup and destination
  exactly as entered, and "Book now" reaches 8 drivers with an honest message:
  "request sent; no auto booked yet".
- Quote list (S3, S4): `₹70 · Suresh Patil` with vehicle and star rating is
  compact and readable; the rider picks, nothing is auto-assigned.
- Assignment (S3): rider and driver see the same fare, name, vehicle and the
  same 4-digit code (2115), plus a call button; the driver also gets a
  navigate link.
- Two-sided status (S3): each side was told what the other did - on the way,
  arrived, started, done - with no contradictions found.
- Kannada-only (S7 via S4): the entire rider flow stayed in Kannada; only Latin
  driver names, vehicle numbers and `₹` amounts appeared, which is expected.
- Cancelling always recovered: both cancel paths returned the rider to `idle`
  and a fresh booking worked afterwards (no stale `pending_trip_id`).
- Every phone ended `idle`; stored state matched the chat in all runs.
