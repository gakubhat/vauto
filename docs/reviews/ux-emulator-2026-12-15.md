# WhatsApp UX review - current issues

Last updated 2026-12-15. Consolidates the 2026-12-14 and 2026-12-15 emulator
runs and supersedes both files. Advisory notes, not pass/fail. Scenarios from
`.opencode/skills/whatsapp-ux-test/scenarios.md` (S1, S2, S3, S4, S5, S6, S7,
S8, S9, S10), Dharwad seed, local emulator.

Every open item below was re-checked on the current branch after the API on
:3000 was restarted (it had been serving stale code from an older checkout).
Items already fixed in code are listed under "Resolved" rather than deleted, so
references to them stay meaningful.

---

## Rider

### Pickup landmark pages have no way back
- Phone: +919980000005 (Ravi Shetty)
- First seen: 2026-12-14 · re-confirmed 2026-12-15
- Did: Book an auto, then tapped "More places" until the last page.
- Expected: a back row, a cancel row, or a way to return to page 0.
- Got: the last page (page 4) held only three landmarks and "Share my
  location" - no More places, no back, no cancel. Typing a landmark name
  re-prompts for a location pin instead of re-offering the list ("typing the
  area name won't work here"), so the only escapes are sharing a location or
  cancelling.
- State: `awaiting_pickup_location`, `landmark_page: 4`
- Severity: confusing (near dead end)

### A wrong typed pickup drops the landmark list
- Phone: +919980000005
- First seen: 2026-12-14 · re-confirmed 2026-12-15
- Did: sent a place name while a pickup was expected.
- Expected: a re-prompt that still offers the landmark list.
- Got: a location request plus a single "Cancel booking" button. The landmark
  list is not re-sent, so to pick a landmark the rider must cancel and start
  over.
- State: `awaiting_pickup_location` (page unchanged)
- Severity: confusing

### "We are finding another" arrives with no buttons
- Phone: +919980000004 (Prakash Rao)
- Did: the assigned driver cancelled.
- Expected: the message carries the new quote list, or at least Cancel.
- Got: "The auto cancelled. We are finding another one for you." as plain text.
  The rider is back in `collecting_quotes`, but the only Cancel/Accept buttons
  are on older messages above, so she has to scroll up to act.
- State: `collecting_quotes`, `pending_trip_id` set
- Severity: papercut

### Switching language leaves the person with nothing to tap
- Phone: +919980000005
- Did: menu -> Language -> English.
- Expected: the menu again (in the new language) or a next step.
- Got: "Language set." and nothing else. The session is `idle` with no buttons
  or list; a less tech-literate rider may not know to type "hi".
- State: `idle`
- Severity: papercut

### "hi" does not reset a half-finished booking
- Phone: +919980000005
- Did: started a booking, then sent "hi" at the pickup step.
- Expected: the menu, since "hi" is advertised as the universal way in.
- Got: the pickup re-prompt plus a "Cancel booking" button. Not a dead end -
  Cancel works - but "hi" does not do what the post-trip copy promises.
- State: `awaiting_pickup_location`
- Severity: papercut

### Rating offers only 1/3/5 with no visible skip (deliberate)
- Phone: +919980000007 (Sunil Gouda)
- Known and deliberate: the 1/3/5 scale is WhatsApp's 3-button limit, and any
  other input drops the prompt (`rider.ts`, `awaiting_rating`). Nothing on the
  prompt says that.
- Severity: papercut (discoverability)

### "Report a problem" comes before "Yes" (deliberate)
- After the ride, the buttons are ordered "Report a problem", "Yes". The code
  comment says positive action last is intentional.
- Severity: papercut

### Cancel reason is asked after the trip is already cancelled (deliberate)
- Per D-017 the cancel is final and the reason is an optional follow-up. Kept
  as a copy note only: the "Book again" message arrives before the reason
  prompt, which reads as two unrelated flows.
- Severity: papercut

---

## Driver

### The trip you just cancelled is immediately offered back to you
- Phone: +919990000002 (Suresh Patil), rider +919980000004
- Did: was assigned a trip, tapped Cancel, confirmed, picked a reason.
- Expected: the trip goes to other drivers; the cancelling driver is done.
- Got: the same trip's lead arrived again with a Quote button, in the same turn
  as "Trip cancelled. Cancelling too often affects your trips." A driver who
  cancelled because of a vehicle problem is asked to quote it again.
- State: driver `idle`, trip re-dispatched
- Severity: confusing

### Typed `arrived` skips "on the way", so the rider is never told
- Phone: +919990000001 (Ramesh Naik) / +919990000002, rider +919980000004
- First seen: 2026-12-14 · still reproduces 2026-12-15
- Did: after assignment, sent `arrived` as text without tapping "I am on the
  way". (The Arrived button is not offered until `en_route`, so this only
  happens via text - but the button id as text is exactly what a hurried driver
  sends.)
- Expected: a nudge to start first, or the rider still being told the driver is
  on the way.
- Got: the driver goes straight to `awaiting_ride_otp`. The rider gets the
  "has arrived" notice but never the "started towards you" one. Natural
  language ("I have arrived") is nudged back correctly; the exact button id is
  not.
- State: driver `awaiting_ride_otp`, rider `trip_assigned`
- Severity: papercut (the tolerance is deliberate, the missing rider notice is
  not)

### Rider cancel leaves the driver in `awaiting_ride_otp`
- Phone: +919990000002, rider +919980000004
- Did: driver typed `arrived`, then the rider cancelled the trip.
- Expected: the driver's session returns to `idle` (the trip is gone).
- Got: "The rider cancelled this trip." but the session stayed
  `awaiting_ride_otp`; the next message lands in that state until something
  resets it (`hi` did). Not a dead end, but the driver can be left half-way
  through a trip that no longer exists.
- State: driver `awaiting_ride_otp` after the cancel
- Severity: papercut

### Welcome copy promises a pickup code the driver never gets
- Phone: +919990000101 (Basavaraj)
- First seen: 2026-12-14 · still in `i18n.ts` on 2026-12-15
- Did: completed driver signup (name, vehicle, base location).
- Expected: welcome copy matching the real flow.
- Got: "If it is you, you get the pickup code and the rider's number." In the
  real flow the rider holds the 4-digit code and tells it to the driver, who
  sends it back. The welcome is also one long paragraph-bullet message for a
  less tech-literate audience.
- State: `idle`, driver `approval_status: pending`
- Severity: confusing

---

## Office console

### The login page names one town
- Page: http://localhost:5173/login
- Did: opened the console while the seed (and the dashboard's town filter) is
  Dharwad.
- Expected: no town, or the town actually in use.
- Got: "Office console · Hosapete" (`admin/src/Login.tsx` hardcodes it), while
  the dashboard afterwards offers "Dharwad" and "Unassigned".
- Severity: papercut (copy)

---

## Resolved (kept for reference)

- **Lead template was English whatever the driver's language.** A Kannada
  driver now gets a fully Kannada lead on the current branch.
- **Approval alone did not put a new driver in the matching pool.** Approval
  now refuses without a town (D-028, `server/tests/flows/approval-town.test.ts`).
  Re-ran S9 end-to-end: signup -> office sets town and approves -> approval
  message -> rider books nearby -> lead -> quote -> rider sees the quote.
- **Lead copy had an unclosed `_` and an empty "(About )".** Now renders
  "Jubilee Circle (500 m away)" with the distance omitted when unknown
  (`server/tests/whatsapp.test.ts`, "lead copy").

---

## What went well (2026-12-15 run)

- Two-sided happy path: assignment shows the same fare, name, vehicle and code
  on both sides; each side was told when the other started, arrived and
  finished.
- Driver quote flow: bare `70` works; the driver gets a driver-specific cancel
  reason list (rider unreachable, too far, vehicle problem, not available).
- Out-of-order natural language: a driver typing "I have arrived" before
  starting is nudged back to "I am on the way" instead of a dead end.
- Stale leads: tapping Quote on a cancelled trip says "That trip is no longer
  available - the rider stopped waiting."
- Cancelling before booking: from the pickup/drop steps, Cancel returns
  straight to the menu with no reason prompt.
- Kannada: the full rider flow stayed in Kannada; a Kannada destination is
  accepted as typed and echoed unchanged in the confirmation card.
- New-driver quote row falls back to "New driver" instead of a fake 0.0 rating.

## Environment notes

- The Dharwad seed can hold `collecting_quotes` sessions from earlier runs on
  riders and drivers. Not a product bug, but it makes "pick an idle phone"
  harder - `emu_state` first.
- The API on :3000 may be left running from an older checkout. If a finding
  looks like a regression that the tests say is fixed, check which process
  owns the port (`lsof -nP -iTCP:3000 -sTCP:LISTEN`) before trusting it.
- Chat history in the emulator is in-memory; a server restart clears it while
  the database sessions survive.
