# Journal - double-pick (two riders, one driver), 2026-12-18

Riders +919980000001 (A) and +919980000005 (B), driver +919990000008 (Savita).
Sequential variant: A accepts first, then B taps the same driver's stale quote.

### Setup
- A booked Railway Station -> Jubilee Circle (trip 8bc70276...).
- B booked the same pair (trip 0791f526...).
- Savita had both leads; she quoted ₹70 on A's trip and ₹80 on B's.

### A
- Tapped "₹70 · Savita Kamble".
- Got the assignment (name, auto, fare, call number, code). State `trip_assigned`.

### B (the interesting pick)
- Tapped "₹80 · Savita Kamble" - a quote she could still see.
- Got: "ಆ ಆಟೋ ಬೇರೆ ಪ್ರಯಾಣ ತೆಗೆದುಕೊಂಡಿತು. ನಿಮ್ಮ ಇತರ ಬೆಲೆಗಳು ಇಲ್ಲಿವೆ."
- Then, instead of a quote list: "ಆಟೋ ಹುಡುಕಲಾಗುತ್ತಿದೆ. ಚಾಲಕರು ಬೆಲೆ ಹೇಳಿದಾಗ ನಿಮಗೆ ಸಂದೇಶ ಬರುತ್ತದೆ - ಯಾರೂ ಉತ್ತರಿಸದಿದ್ದರೆ ನಾವು ತಿಳಿಸುತ್ತೇವೆ."
- State stayed `collecting_quotes`; the trip stayed open.

### Driver
- Got: "Your other quotes were withdrawn - you can only be on one ride at a time."
- No second "you got the trip" card.

### Cleanup
- A cancelled the assigned trip; B cancelled the open one. Both idle, driver idle.
