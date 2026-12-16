# UX issue register

One row per issue found in the emulator UX runs. Runs are evidence; this file
is the tracker. IDs are permanent and never reused.

- **Status flow**: `open` -> `in_review` (the fix is in and the suites pass,
  with the evidence on the row) -> `resolved` after an independent
  `/ux-verify` replay passes, or back to `open` if it fails. `deliberate`
  (needs a `D-###` entry), `stale` (could not reproduce) and `duplicate` also
  end a row.
- A finding first lives in `docs/reviews/ux-free-runs/<date>/<persona>/findings.md`
  with its transcript; the director folds it in here with the next free ID.
- Work that needs a plan goes to `TODO.md`; this register links to it.
- Coverage findings (the flow went somewhere `transitions.json` does not
  describe) are tagged `docs`.
- **Every issue names its reproduction** in the Repro column: a beat file in
  `ux-free-testing/scenarios/`, or the run, phone and turn sequence, or the
  exact inputs. Replaying it on a fresh seed - and seeing the issue - is the
  first step of any fix, and the same replay (now clean) is the proof a fix
  works. Test suites are the standing guard after that.
- **Every issue names what "done" looks like** in the Done-when column - the
  observable outcome, not the code change. A row is `in_review` only when that
  criterion holds and the evidence (test name, commit, or clean replay) is
  recorded; `/ux-verify` decides `resolved`.

Last updated: 2026-12-16. Initial batch from the paired run in
`docs/reviews/ux-free-runs/2026-12-15/paired/`.

## Open

| ID | Issue | Severity | Repro | Done when | Analysis |
|---|---|---|---|---|---|
| UX-031 | The destination must be typed while the pickup is a tappable list - the drop step sends only a location request plus a text bubble | confusing | `paired` beat 1 (rider at the drop step) | A rider at the drop step can tap a town place from the same paged list as pickup, or type the area name; a tapped place stores drop coordinates and text, so the confirm card and driver lead show a trip distance, and typing is still accepted unchanged. | Root: landmarks are already loaded for pickup, but the drop path offers only map or text, so a typed drop has no pin and no distance. A) Send the landmark list at drop too, keeping typing and Cancel (consistent; also fixes UX-036's missing distance; cost: one extra bubble, and a list that may look exhaustive). B) Clarify the copy only (no typo safety). C) Location-only drop (rejects a first-class path). Recommend A, titled "or type the area name". Linked: UX-036. Guard: rider flow test - a landmark tap at drop reaches `awaiting_trip_confirm` with `drop_lat/lng`, typed text still reaches it with `drop_text` only. |
| UX-033 | A Cancel affordance appears at the first pickup step, before anything exists (and again while a trip is live) | papercut | `paired` beat 1 (pickup list) | The first pickup prompt carries no Cancel row - a quiet "Menu" row is acceptable - while drop, confirm and `collecting_quotes` keep Cancel, because there is something to cancel there. | Root: `landmarkList` always appends `cancel_booking`, even when no state is stored yet; the quoting Cancel is legitimate and should stay. A) Remove it from pickup only (least noise; the "hi" exit is documented but not discoverable). B) Relabel it to a quiet "Menu" row at pickup (keeps a visible exit for low-literacy users; the label must fit 24 chars). C) Keep as is (a distractor next to the places). Recommend B, falling back to A if a new label is unwanted. Guard: flow test asserts the pickup list has no `cancel_booking` row (or has the menu row) while drop and confirm still offer it. |
| UX-035 | The driver's phone is plain text, with no call action | papercut | `paired` beat 3 (assignment) | On the assignment message the number sits on its own line in +91 E.164 form and the WhatsApp client renders it as a tappable call link; where a client does not, it is still one copy away from dialling. | Root: "*Call* {phone}" is inline prose. WhatsApp interactive messages have no `tel:` button (CTA URL is http/https only) and this is an in-window free-form message. A) Put the number alone on a line in E.164 - clients auto-link it, zero API cost. B) A `wa.me` CTA URL - opens chat, not a call. C) A template with a `phone_number` button - approval and cost, only justified out of window. Recommend A, and record the platform limit as a D-entry. Linked: UX-040. Guard: `whatsapp.test.ts` asserts the standalone E.164 line; emulator check for the link. |
| UX-036 | The lead shows the pickup distance but not the trip distance (a typed drop has no coordinates) | confusing | `paired` beat 2 (driver reads a lead) | The lead labels the km as the distance from the driver to the pickup, and the To line shows the trip distance whenever the destination has coordinates; a typed destination shows no misleading number. | Root: `{near}` is unlabelled and the To distance only renders when `drop_lat/lng` exist - a typed drop has none. A) Copy: "From: X - 1.8 km from you", leaving To bare when unknown (removes the misread, no data change). B) Geocode the typed drop to estimate distance (common names like "bus stand" can resolve wrong and mislead pricing). C) Leave it (drivers know the route). Recommend A. Linked: UX-031 (a tappable drop supplies coordinates). Guard: `whatsapp.test.ts` leadMessage with and without a distance. |
| UX-037 | The Quote button and typing a number do the same thing, ambiguously | papercut | `paired` beat 2 (driver quotes) | The lead copy says that Quote asks for an amount and that typing a number sends the same thing - one sentence, no two competing verbs. | Root: the hint says "click Quote or just reply" while the button opens "How much will you charge?". A) Reword: "Tap Quote and send your amount - or just reply with your price, like 70." (copy only). B) Drop the typed shortcut (contradicts D-020, which keeps it for one open trip). C) Have Quote send a fixed price (impossible - the driver sets it). Recommend A. Linked: UX-038. Guard: `whatsapp.test.ts` asserts the hint names the button's effect. |
| UX-039 | Trip end does not confirm the trip or the fare for the driver | confusing | `paired` beat 6 (rider dropped) | When the driver taps Rider dropped, the reply says the trip is over, names the agreed fare to collect from the rider, and returns him to idle - not a generic welcome. | Root: the `trip_done` branch resets the session and sends `post_complete`, the same text a brand-new user gets; rider rating was deliberately removed (D-020), so do not bring it back. A) Driver-specific completion text with the fare ("Trip finished - collect ₹100 from the rider. Thanks!"). B) `post_complete` plus a fare line (two messages, still generic). C) A full summary card (more than a low-literacy driver needs). Recommend A. Guard: flow test after `trip_done` asserts the fare in the reply, state `idle`, no rating prompt. |
| UX-040 | The code request gives the driver no hint to contact the rider | papercut | `paired` beat 4 (arrive without the code) | The code prompt says the rider was also sent the code, and tells the driver to call her if she does not reply (number repeated or linked), so he is not left waiting. | Root: `ask_otp` assumes the rider is at hand; on arrived the rider is in fact messaged the code, but the driver is never told, and her number is only in the earlier assignment message. A) Copy: "We sent the code to the rider too. If she does not reply, call her: {phone}." - closes the loop. B) Only add a call line (still no hint she was pinged). C) Add a rider-side "send code" button (more state for little gain). Recommend A, sharing UX-035's number formatting. Guard: `whatsapp.test.ts` ask_otp copy; flow test arrived sends both the rider code message and the driver prompt. |
| UX-042 | docs: `awaiting_name -> idle` is not in `transitions.json` | docs | `npm run ux:coverage` on the paired phones | `transitions.json` documents `awaiting_name -> idle` (one town assigned silently, or none configured), the regenerated diagram and states table show it, `npm run ux:coverage` on a single-town seed reports no UNEXPECTED for that pair, and `npm run check:docs` passes. | Root: D-010's silent town assignment (and the no-town path) return `idle`, but the graph only has `awaiting_name -> awaiting_city`. A) Add the transition with the conditional action text - docs-only, matches code. B) Always go through `awaiting_city` - asks a pointless question in a one-town deployment, contradicting D-010. Recommend A. Batch with UX-043 (same file and diagrams). Guard: docs test plus coverage. |
| UX-043 | docs: driver `idle -> en_route` is not in `transitions.json` | docs | `npm run ux:coverage` on the paired phones | `transitions.json` documents the active-trip entries from `idle` (`en_route`, `awaiting_ride_otp`) with their actions, coverage shows no UNEXPECTED for the paired run, and `npm run check:docs` passes. | Root: assignment messages carry `sessionState` metadata but the driver's session is never written (`matching.ts`), so it stays `idle`; priority 1 routes an active-trip message by ride state, so `idle` is a valid entry the graph omits. A) Document the `idle` plus active-trip transitions - docs-only, matches the deliberate routing. B) Upsert the session to `trip_assigned` on assignment - makes the graph true but can clobber an in-flight `awaiting_quote_amount` for another trip, and touches dispatch. C) Both - redundant. Recommend A. Batch with UX-042. Guard: coverage plus docs test. |

## Deliberate

| ID | Issue | Note |
|---|---|---|
| UX-044 | Rating offers only 1/3/5 | WhatsApp's 3-button limit; the prompt says any message skips. Needs a `D-###` entry. |

## Resolved

| ID | Issue | Fixed by |
|---|---|---|
| UX-034 | With one quote the rider has no context to judge it | verified 2026-12-15: `tests/quote-list.test.ts` (hint cases) and `tests/flows/quotes-list.test.ts` ("sends one list of quotes, not a separate Accept per quote", inline `More may reply`); emulator replay showed "You asked 8 drivers - more may reply while the request is open..." |
| UX-041 | The rider gets "coming to you" twice | verified 2026-12-15: `tests/flows/lifecycle.test.ts` ("does not repeat the on-the-way notice after the driver already started"); emulator replay counted exactly one "started towards you" after start + arrived |
| UX-032 | The confirm card shows no price and no hint that drivers will quote | verified 2026-12-16: `tests/whatsapp.test.ts` ("tells the rider on the confirm card that drivers will quote"); emulator replay showed "_Next: drivers send their prices - you pick one._" with no rupee amount |
| UX-038 | No hint what happens after quoting | verified 2026-12-16: `tests/whatsapp.test.ts` ("tells the driver what happens after a quote"); emulator replay showed the reply naming the rider's pick, the either-way notice and continued quoting |
