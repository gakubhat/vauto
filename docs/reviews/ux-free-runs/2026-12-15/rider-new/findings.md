# Findings - Asha (new rider), 2026-12-15

Outcome: booked an auto (Suresh Patil, ₹90, code 1969) in 12 turns.
No blockers. 3 confusing, 2 papercuts.

---

## 1. "When will the auto come?" gets no answer
- **Did:** after booking, typed "ಆಟೋ ಎಷ್ಟು ಹೊತ್ತಿಗೆ ಬರುತ್ತೆ?"
- **Expected:** something about when to expect the auto, or "call the driver".
- **Got:** "ನಿಮ್ಮ ಪ್ರಯಾಣ ಚಾಲಕರಿಗೆ ನಿಗದಿಯಾಗಿದೆ. Suresh Patil - KA-25-1002. ಕರೆ ಮಾಡಿ: +919990000002 / ಪಿಕಪ್ ಕೋಡ್: *1969*" - the assignment details repeated, nothing about time.
- **State:** trip_assigned
- **Severity:** confusing
- **Note:** the platform may not know an ETA, but saying so ("the driver will call you") would be better than silence.

## 2. "Press the button below" - but what does the button send?
- **Did:** at the destination step, was asked "ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೀದ್ದೀರಾ? ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ, ಅಥವಾ ಸ್ಥಳದ ಹೆಸರು ಬರೆಯಿರಿ."
- **Expected:** it is clear whether the location button sends the destination or my current position.
- **Got:** a location-request message with the standard Send Location button, plus a second message "ನಕ್ಷೆಯಲ್ಲಿ ಆಯ್ಕೆ ಮಾಡಲು ಆಗುತ್ತಿಲ್ಲವೇ? ಸ್ಥಳದ ಹೆಸರು ಟೈಪ್ ಮಾಡಿ." I did not dare press it (afraid it would send Jubilee Circle, my pickup), and typed the place name instead.
- **State:** awaiting_drop_location
- **Severity:** confusing
- **Note:** I had already shared my pickup; a button on the "where are you going" step reads like "share where you are", not "pin your destination".

## 3. Quote list has no distance or ETA - only price, plate, stars
- **Did:** chose between "₹90 · Suresh Patil" (KA-25-1002 · ★4.4) and "₹120 · Mahesh Kulkarni" (KA-25-1003 · ★4.6).
- **Expected:** some hint which auto is closer or would arrive sooner.
- **Got:** only price, vehicle number and star rating per row. I picked the cheaper one with no idea whether it is near me.
- **State:** collecting_quotes
- **Severity:** confusing

## 4. Typed destination is accepted as plain text, never confirmed on a map
- **Did:** typed "ಕೋರ್ಟ್ ಸರ್ಕಲ್" as the destination.
- **Expected:** at least a confirmation that this is the right place (address, area).
- **Got:** the confirmation "*ಗೆ* / ಕೋರ್ಟ್ ಸರ್ಕಲ್" - text only, no pin, no address. I hope the driver knows the exact spot.
- **State:** awaiting_trip_confirm
- **Severity:** papercut
- **Note:** this is by design (destination may be typed), but as a rider I'd want more than the name echoed back.

## 5. Kannada typo in the destination prompt
- **Did:** nothing - just read the prompt.
- **Expected:** correct Kannada.
- **Got:** "ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೀದ್ದೀರಾ?" - should be "ಹೋಗುತ್ತಿದ್ದೀರಾ" (extra ದ್ದ).
- **State:** awaiting_drop_location
- **Severity:** papercut
