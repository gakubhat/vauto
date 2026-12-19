# Findings - places import smoke, 2026-12-19

The 86 imported places work end to end: picker, Kannada names, did-you-mean at
pickup, lead, quote, assignment, code, completion, rating.

## 1. Typed drop from an area view is not matched
- **Did:** at drop, from the City Centre view, typed "Jubilee Circle" - a place that exists in that very area.
- **Expected:** the same did-you-mean the town view gives ("Did you mean ಜುಬಿಲಿ ಸರ್ಕಲ್?"), so the drop gets a pin.
- **Got:** accepted as free text, stored as `drop_text`, no pin, no distance, no suggestion. Same text from the town view earlier in the day was suggested and confirmed.
- **Severity:** papercut - it works, but the pin (and the driver's distance) is silently lost depending on which view the rider happens to be in.

## 2. With every place in an area, the first pickup screen has no places
- **Did:** opened the pickup list on a town whose places are all grouped under areas.
- **Expected:** at least the best-known places at the top.
- **Got:** only "➡️ ಇನ್ನಷ್ಟು ಸ್ಥಳಗಳು" plus share-location and menu. It works (the row is now in the places section, UX-056), but a first-time rider sees no place at all until they go one level deeper.
- **Severity:** papercut - worth promoting the famous places (bus stands, district hospital) to town level in the dashboard.

## 3. A code sent before "on the way" is refused
- **Did:** as the driver, right after accepting, typed the rider's correct code.
- **Expected:** either the ride starts (the docs say sending the code enters the OTP state) or a line saying why not.
- **Got:** "ಹೊರಟಾಗ ಒತ್ತಿರಿ." (tap when you start) - the code is ignored in `trip_assigned`; the driver must tap On the way or Arrived first.
- **Severity:** papercut.
