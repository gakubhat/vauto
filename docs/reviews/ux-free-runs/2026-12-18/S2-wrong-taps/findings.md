# Findings - S2 rider who taps the wrong thing (Ravi), 2026-12-18

Phone +919980000005, Kannada. Journey: hi -> book -> area list -> last page ->
back -> typed text at pickup -> cancel -> book again -> shared location ->
cancel. No blockers.

## 1. A wrong tap into "More places" is cheap to undo
- **Did:** tapped the area row by accident, paged to the last area page.
- **Got:** a ⬅️ ಹಿಂದಿನ ಸ್ಥಳಗಳು row on the last page (and ಹಿಂದೆ / ಮೆನು). The
  2026-12-14 S8 note "no back and no cancel on the last page" is out of date -
  both exist now.
- **Severity:** none (fixed since that note).

## 2. Typed text at pickup gets an explanatory re-prompt, not the same line again
- **Did:** typed "where is this".
- **Got:** "ನಿಮ್ಮ ಆಟೋ ಸಿಗಲು ನಿಮ್ಮ ನಿಖರವಾದ ಸ್ಥಳ ಬೇಕು ... ಸ್ಥಳದ ಹೆಸರು ಟೈಪ್ ಮಾಡಿದರೆ ಆಗುವುದಿಲ್ಲ." plus the picker.
- **Severity:** none - clear why and what to do.

## 3. Cancel really frees the rider
- **Did:** cancelled at pickup, then booked again.
- **Got:** the second attempt started clean (session idle, `data` empty, no stale
  `pending_trip_id`).
- **Severity:** none.

## 4. The shared pin is named for me
- **Did:** shared my current location.
- **Got:** pickup stored as a pin and shown as "ಡಿಸಿ ಕಚೇರಿ, ನಗರ ಮಧ್ಯ ಹತ್ತಿರ" -
  the nearest place, in Kannada. Good for a rider who does not know the
  landmark names.

## What worked well
- Recovery from every wrong action (wrong view, typed text, cancel) without leaving a half-built booking behind.
- The area list keeps ಇನ್ನಷ್ಟು / ಹಿಂದೆ / ಮೆನು on both pages.
