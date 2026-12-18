# Findings - S5 rider with silent drivers (Divya), 2026-12-18

Phone +919980000006, English. Goal: wait with no driver acting, cancel, book again.

No new issues.

## What worked well
- The wait message now says the rider should wait, that she will be told if nobody replies, and that Cancel is there (UX-055 fix) - no time promise it cannot keep.
- Cancel -> confirm -> optional reason -> menu, and booking again starts clean (no stale `pending_trip_id`).
- No "no autos nearby" copy appeared, correctly - there are 9 approved drivers in town; that path belongs to the no-cover scenario.
