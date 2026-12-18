# Findings - S1 first-time rider (Asha), 2026-12-18

Phone +919980000118, Kannada. Journey: hi -> Kannada -> rider role ->
orientation + menu -> pickup (Railway Station) -> drop typed ("Jubilee Circle",
confirmed) -> summary -> booked -> cancelled to close the trip. No blockers, no
hard confusion.

## 1. The catalog's name step no longer exists
- **Did:** expected "What's your name?" after choosing the rider role (S1 step 4).
- **Got:** the orientation text and the ready menu; the WhatsApp profile name is taken silently (D-046).
- **Severity:** papercut (catalog drift, not a product bug) - the S1 steps should drop step 4.

## 2. The orientation says "Send Location" but the pickup row is "ನನ್ನ ಲೊಕೇಶನ್ ಹಂಚಿ"
- **Did:** read "ನೀವು ಪಿಕಪ್ ಸ್ಥಳದಲ್ಲೇ ಇದ್ದರೆ Send Location ಒತ್ತಿ" in the orientation.
- **Got:** at pickup there is no button called Send Location - the list row is "📡 ನನ್ನ ಲೊಕೇಶನ್ ಹಂಚಿ" (Share my location). A Kannada-only rider has to connect an English label with a Kannada row.
- **Severity:** papercut - either quote the row's label in the orientation or keep both names.

## 3. Jubilee Circle is not on the town page, only behind "More places"
- **Did:** opened the drop list after Railway Station.
- **Got:** two town-level places plus "➡️ ಇನ್ನಷ್ಟು ಸ್ಥಳಗಳು" (the UX-056 fix); Jubilee Circle was reachable by typing and confirmed in Kannada.
- **Severity:** none new - the typed path worked and the more-places row is now visible; the typed fallback is what saved this run.

## What worked well
- Kannada throughout, including the did-you-mean confirmation of the English-typed place.
- The orientation text is long but clear: it names the 3 steps and what comes after booking.
- The waiting message now says what happens if nobody replies (UX-055 fix) and names the Cancel button.
- The confirm card shows pickup, drop, distance and the next step before booking.
- Cancel from the quote wait: confirm -> reason -> menu, no trap.
