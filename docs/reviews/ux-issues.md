# UX issue register

One row per issue found in the emulator UX runs. Runs are evidence; this file
is the tracker. IDs are permanent and never reused.

- **Status**: `open`, `fixed` (needs a commit/test or a re-run that shows it),
  `deliberate` (needs a `D-###` entry), `stale` (could not reproduce),
  `duplicate`.
- A finding first lives in `docs/reviews/ux-free-runs/<date>/<persona>/findings.md`
  with its transcript; the director folds it in here with the next free ID.
- Work that needs a plan goes to `TODO.md`; this register links to it.
- Coverage findings (the flow went somewhere `transitions.json` does not
  describe) are tagged `docs`.

Last updated: 2026-12-15.

## Open

| ID | Issue | Severity | Source | Detail |
|---|---|---|---|---|
| UX-001 | A pending driver gets one canned reply to everything | blocker | driver-new 2026-12-15 | [below](#ux-001) |
| UX-002 | The destination step does not say what the location button sends | confusing | paired 2026-12-15 | [below](#ux-002) |
| UX-003 | The quote list has no distance or ETA | confusing | paired 2026-12-15 | [below](#ux-003) |
| UX-004 | "When will the auto come?" gets no answer | confusing | paired 2026-12-15 | [below](#ux-004) |
| UX-005 | The rider gets "coming to you" twice | papercut | paired 2026-12-15 | [below](#ux-005) |
| UX-006 | Lead distance has no reference ("1.8 km away" from whom?) | confusing | paired 2026-12-15 | [below](#ux-006) |
| UX-007 | No trip summary for the driver after completion | papercut | paired 2026-12-15 | [below](#ux-007) |
| UX-008 | The completion prompt bundles the fare question | papercut | paired 2026-12-15 | [below](#ux-008) |
| UX-009 | Skipping the rating leaves the completed trip in the session | papercut | rider pilot 2026-12-15 | `idle` with `pending_trip_id` still set; booking still works |
| UX-010 | A typed destination is only echoed back, no pin or address | papercut | paired 2026-12-15 | by design, but the card gives no address |
| UX-011 | Kannada typo in the destination prompt | papercut | paired 2026-12-15 | `ಹೋಗುತ್ತೀದ್ದೀರಾ` should be `ಹೋಗುತ್ತಿದ್ದೀರಾ` |
| UX-012 | "All set" menu appears right after signup | papercut | paired 2026-12-15 | nothing has been booked yet |
| UX-013 | Help only offers a phone number | papercut | rider pilot 2026-12-15 | no help with the actual problem |
| UX-014 | docs: `awaiting_name -> idle` is not in `transitions.json` | docs | paired 2026-12-15 | one town is assigned silently, so `awaiting_city` is skipped |
| UX-015 | docs: driver `idle -> en_route` is not in `transitions.json` | docs | paired 2026-12-15 | an assigned driver's session stays `idle`; the trip is the truth |

## Deliberate

| ID | Issue | Note |
|---|---|---|
| UX-016 | Rating offers only 1/3/5 | WhatsApp's 3-button limit; the prompt now says any message skips |

## Resolved

| ID | Issue | Fixed by |
|---|---|---|
| UX-017 | Pickup landmark pages had no way back | D-029 (`ef16890`) |
| UX-018 | A wrong typed pickup dropped the landmark list | D-029 |
| UX-019 | A greeting during booking did not return to the menu | D-030 |
| UX-020 | Switching language left nothing to tap | `ef16890` |
| UX-021 | Rating had no visible skip | prompt copy |
| UX-022 | "Report a problem" came before "Yes" | D-031 |
| UX-023 | Cancel reason was asked after the trip was cancelled | D-032 |
| UX-024 | The cancelled trip was re-offered to the same driver | D-033 |
| UX-025 | Typed `arrived` skipped "on the way" | D-034 (see UX-005) |
| UX-026 | Driver welcome promised the pickup code | `ef16890` |
| UX-027 | Office login named one town (Hosapete) | `ef16890` |
| UX-028 | The lead template was English whatever the driver's language | `6280b1f` |
| UX-029 | Approval alone did not put a new driver in the matching pool | D-028 |
| UX-030 | Lead copy had an unclosed `_` and an empty "(About )" | `6280b1f` |

## Details of open issues

### UX-001
A driver who has just signed up gets the identical paragraph for every message
(when jobs start, who the office is, who he pays, how to fix a wrong number).
No timeline, contact or next step. Driver `approval_status: pending`, session
`idle`.

### UX-002
At "Where are you going?" the prompt says "Tap the button below"; the button is
the standard Send Location, the same one the pickup step used. The rider cannot
tell whether it sends the destination or her current position, so she types
instead.

### UX-003
Quote rows show price, plate and stars only. The rider picks between ₹90 and
₹120 with no idea which auto is nearer or will arrive sooner.

### UX-004
After booking, a question about arrival time is answered with the assignment
details repeated. No ETA, no "the driver will call you".

### UX-005
After the driver started and then tapped arrived, the rider got
"*Ramesh Naik* is coming to you" a second time. The arrived handler announces
the start again (D-034) even when the start notice already went out.

### UX-006
The lead says "Railway Station (1.8 km away)" without saying away from whom.

### UX-007
The driver who drops the rider gets only the generic thanks - no fare, trip
summary or day total.

### UX-008
The completion card asks whether the driver dropped the rider and repeats the
fare in one message.

## Sources

- `docs/reviews/ux-free-runs/2026-12-15/rider-new/`
- `docs/reviews/ux-free-runs/2026-12-15/driver-new/`
- `docs/reviews/ux-free-runs/2026-12-15/paired/`
- `docs/reviews/ux-free-runs/2026-12-15/expiry/`
