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
| UX-033 | A Cancel affordance appears at the first pickup step, before anything exists (and again while a trip is live) | papercut | `paired` beat 1 (pickup list) | The first pickup prompt carries no Cancel row - a quiet "Menu" row is acceptable - while drop, confirm and `collecting_quotes` keep Cancel, because there is something to cancel there. | Root: `landmarkList` always appends `cancel_booking`, even when no state is stored yet; the quoting Cancel is legitimate and should stay. A) Remove it from pickup only (least noise; the "hi" exit is documented but not discoverable). B) Relabel it to a quiet "Menu" row at pickup (keeps a visible exit for low-literacy users; the label must fit 24 chars). C) Keep as is (a distractor next to the places). Recommend B, falling back to A if a new label is unwanted. Guard: flow test asserts the pickup list has no `cancel_booking` row (or has the menu row) while drop and confirm still offer it. |

## Deliberate

| ID | Issue | Note |
|---|---|---|
| UX-044 | Rating offers only 1/3/5 | WhatsApp's 3-button limit; the prompt says any message skips. Needs a `D-###` entry. |

## Resolved
| UX-031 | The destination must be typed while the pickup is a tappable list - the drop step sends only a location request plus a text bubble | verified 2026-12-16 (independent ux/verifier): emulator replay showed the drop step carrying the same place list as pickup; tapping a place stored `drop_landmark_id` with `drop_lat/lng` (the confirm card showed the distance), while typed text stored `drop_text` only with no distance. `tests/flows/place-picker.test.ts` passed 14/14 |
| UX-035 | The driver's phone is plain text, with no call action | verified 2026-12-16 (independent ux/verifier): the rider assignment and the driver got-trip bodies both show the call label followed by the number alone on its own line in +91 E.164. `tests/whatsapp.test.ts` (24/24) asserts the standalone line |
| UX-036 | The lead shows the pickup distance but not the trip distance (a typed drop has no coordinates) | verified 2026-12-16 (independent ux/verifier): lead replay read "ರೈಲ್ವೆ ನಿಲ್ದಾಣ - ನಿಮ್ಮಿಂದ 1.8 km ದೂರ" with no To distance for a typed drop, and showed the To distance for a tapped drop. `tests/whatsapp.test.ts` lead copy passes for both cases |

| ID | Issue | Fixed by |
|---|---|---|
| UX-034 | With one quote the rider has no context to judge it | verified 2026-12-15: `tests/quote-list.test.ts` (hint cases) and `tests/flows/quotes-list.test.ts` ("sends one list of quotes, not a separate Accept per quote", inline `More may reply`); emulator replay showed "You asked 8 drivers - more may reply while the request is open..." |
| UX-041 | The rider gets "coming to you" twice | verified 2026-12-15: `tests/flows/lifecycle.test.ts` ("does not repeat the on-the-way notice after the driver already started"); emulator replay counted exactly one "started towards you" after start + arrived |
| UX-032 | The confirm card shows no price and no hint that drivers will quote | verified 2026-12-16: `tests/whatsapp.test.ts` ("tells the rider on the confirm card that drivers will quote"); emulator replay showed "_Next: drivers send their prices - you pick one._" with no rupee amount |
| UX-038 | No hint what happens after quoting | verified 2026-12-16: `tests/whatsapp.test.ts` ("tells the driver what happens after a quote"); emulator replay showed the reply naming the rider's pick, the either-way notice and continued quoting |
| UX-037 | The Quote button and typing a number do the same thing, ambiguously | verified 2026-12-16 (independent ux/verifier): lead replay gave one sentence in both languages - Kannada "\"ಬೆಲೆ ಹೇಳಿ\" ಒತ್ತಿ ನಿಮ್ಮ ಮೊತ್ತ ಕಳುಹಿಸಿ - ಅಥವಾ ನಿಮ್ಮ ಬೆಲೆಯನ್ನೇ ಉತ್ತರಿಸಿ, ಉದಾ 70." and English "Tap Quote and send your amount - or just reply with your price, like 70." - naming the button's effect and the typed shortcut. `tests/whatsapp.test.ts` ("the quote hint names what the Quote button does") passed (fast suite 153/153) |
| UX-040 | The code request gives the driver no hint to contact the rider | verified 2026-12-16 (independent ux/verifier): after assignment the driver typed arrived and got "ಪ್ರಯಾಣಿಕರಿಂದ 4 ಅಂಕಿಯ ಕೋಡ್ ಕೇಳಿ ಕಳುಹಿಸಿ. ಕೋಡ್ ಅವರಿಗೂ ಕಳುಹಿಸಿದ್ದೇವೆ.\n\nಉತ್ತರ ಬಾರದಿದ್ದರೆ ಕರೆ ಮಾಡಿ:\n+919980000001" (number alone on its line), while the rider got "Ramesh Naik ಬಂದಿದ್ದಾರೆ. ಆಟೋ ನಂಬರ್ ನೋಡಿ, ನಂತರ ಚಾಲಕರಿಗೆ ಈ ಕೋಡ್ ಹೇಳಿ: *4693*". `tests/whatsapp.test.ts` ("the code prompt repeats the rider number alone on its line, and omits it cleanly") passed (fast suite 153/153) |
| UX-039 | Trip end does not confirm the trip or the fare for the driver | verified 2026-12-16 (independent ux/verifier): after the code started the trip, the driver tapped Rider dropped and got "*ಪ್ರಯಾಣ ಮುಗಿಯಿತು* - ಧನ್ಯವಾದ!\n\nನೀವು ಹೊಸ ಪ್ರಯಾಣ ತೆಗೆದುಕೊಳ್ಳಬಹುದು.\n\nಪ್ರಯಾಣಿಕರಿಂದ ₹70 ಸಂಗ್ರಹಿಸಿ." (trip over, agreed ₹70 named, no rating prompt); driver session state `idle` |
| UX-042 | docs: `awaiting_name -> idle` is not in `transitions.json` | verified 2026-12-16 (independent ux/verifier): emulator replay on a single-town seed - +919980000009 sent `role_rider` (`awaiting_role -> awaiting_name`), then the name "Savant Tester"; the turn response's session state was `idle` (no town prompt) and the menu list followed. `transitions.json` has `awaiting_name -> idle` ("types a name - one town is assigned silently, or none is configured (D-010)"). `npm run ux:coverage -- --phone +919980000009` printed `rider: 4/70 transitions covered (6%)` with no UNEXPECTED section. `npm run check:docs` passed (18/18) |
| UX-043 | docs: driver `idle -> en_route` is not in `transitions.json` | verified 2026-12-16 (independent ux/verifier): `npm run ux:coverage -- --phone +919990000001` printed `driver: 8/45 transitions covered (18%)` with no UNEXPECTED section; `transitions.json` documents `idle -> en_route` ("taps On the way on an assigned trip"), `idle -> awaiting_ride_otp` ("taps I have arrived, or sends the code"), `idle -> trip_assigned` and `idle -> ride_in_progress`; `npm run check:docs` passes |
