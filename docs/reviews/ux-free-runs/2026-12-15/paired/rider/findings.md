# Findings - Asha (rider), 2026-12-15

Advisory notes from a naive first-time rider. Severity: blocker | confusing | papercut.

## 1. Destination has no list of places, pickup does
- **Did**: tapped ರೈಲ್ವೆ ನಿಲ್ದಾಣ for pickup, expecting the same for the drop.
- **Expected**: a list of places to tap for the destination too (Jubilee Circle is a known place - it was in the pickup list).
- **Got**: "ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೀದ್ದೀರಾ? ... ಸ್ಥಳದ ಹೆಸರು ಬರೆಯಿರಿ." with only a ರದ್ದುಮಾಡಿ button - I had to type the name.
- **State**: awaiting_drop_location
- **Severity**: confusing
- **Why it matters**: a rider who reads a little English must type a Kannada place name exactly; a typo silently becomes the "drop_text" a driver reads. The pickup step proves the bot already knows these place names, so offering them for the drop would remove a chance to get it wrong. (Typing is allowed by design, but the asymmetry is felt.)

## 2. No price or estimate on the confirm screen
- **Did**: reached the summary "*ಇಂದ* ರೈಲ್ವೆ ನಿಲ್ದಾಣ / *ಗೆ* ಜುಬಿಲಿ ಸರ್ಕಲ್".
- **Expected**: at least a hint that drivers will quote, so the empty price isn't a worry.
- **Got**: only from/to and two buttons.
- **State**: awaiting_trip_confirm
- **Severity**: papercut
- **Why it matters**: the marketing says drivers quote, so I half-expected it, but a first-timer may wonder if the price was already fixed somehow. One line like "ಚಾಲಕರು ಬೆಲೆ ಹೇಳುತ್ತಾರೆ" would settle it.

## 3. Cancel button appears in every step, even the first
- **Did**: noticed "ಬುಕಿಂಗ್ ರದ್ದುಮಾಡಿ" in the pickup list and a ರದ್ದು button while waiting for quotes.
- **Expected**: nothing to cancel until something exists.
- **Got**: a cancel affordance everywhere.
- **State**: awaiting_pickup_location, collecting_quotes
- **Severity**: papercut
- **Why it matters**: harmless, but a big red-ish "cancel" next to the places I actually want to tap is a distractor for a cautious user.

## 4. Only one quote, no way to tell if it's fair
- **Did**: opened the quotes list; it had a single row (₹100).
- **Expected**: maybe more prices to compare, or a hint that this fare is reasonable.
- **Got**: one row and no context. The marketing says "nearby auto drivers quote their price. You pick one" - with one quote there is nothing to pick between.
- **State**: collecting_quotes
- **Severity**: papercut
- **Why it matters**: not the bot's fault, but a first-timer with one quote may wonder whether waiting would bring more. "Wait for more prices" or showing how many drivers were asked vs how many replied would help.

## 5. Driver phone number shown as plain text
- **Did**: read the booking confirmation.
- **Expected**: a masked number or a tap-to-call button.
- **Got**: "ಕರೆ +919990000001" as text.
- **State**: trip_assigned
- **Severity**: papercut
- **Why it matters**: matches the reciprocal-reveal rule, but as text it is easy to misdial; a call button would be kinder.

## 6. "Driver is on the way" sent twice, back to back
- **Did**: waited after booking.
- **Expected**: one "on the way" message.
- **Got**: "*Ramesh Naik* ನಿಮ್ಮ ಕಡೆ ಹೊರಟಿದ್ದಾರೆ. ಆಟೋ *KA-25-1001*" twice within 10 seconds (seq 34 and 37).
- **State**: trip_assigned
- **Severity**: papercut
- **Why it matters**: looks like a glitch to the rider and makes the bot feel unreliable; if the second one was meant to be a different status ("arrived"), it didn't say so.

## 7. Rating offers only ★1 / ★3 / ★5
- **Did**: rated the ride after completion.
- **Expected**: all stars (or a 1-5 scale).
- **Got**: three buttons - ★1, ★3, ★5.
- **State**: awaiting_rating
- **Severity**: confusing
- **Why it matters**: a good-but-not-perfect ride has no honest option - I had to round up to 5 or down to 3. A driver's average will be skewed by that.

## What went well
- The very first message in my own words was understood enough to start onboarding.
- Kannada was offered up front and every message after that was fully in Kannada - I never had to read English.
- Tapping through places, confirming and sending the request to 8 drivers took only a handful of taps; nothing asked me for a price or a code I didn't have.
