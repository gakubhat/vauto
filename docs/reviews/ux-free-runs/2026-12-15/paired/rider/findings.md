# Findings: Asha (rider, +919980000102)

Advisory notes from a naive first-time rider. Quotes are the actual bot text.

## 1. Giving my name did not start the booking
- **Did**: typed "Asha" when asked my name.
- **Expected**: it asks where I want the auto.
- **Got**: "ಎಲ್ಲ ಸಿದ್ಧವಾಗಿದೆ! ಆಟೋ ಬೇಕಾದಾಗ ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ." - a menu I had to open and then pick "ಆಟೋ ಬುಕ್ ಮಾಡಿ".
- **State**: idle -> menu
- **Severity**: papercut (one extra tap, first row is obvious)

## 2. "Where are you going?" comes with a location-sharing button
- **Did**: picked the pickup "ರೈಲ್ವೆ ನಿಲ್ದಾಣ".
- **Expected**: a simple question for the destination.
- **Got**: "ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೀದ್ದೀರಾ? ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ, ಅಥವಾ ಸ್ಥಳದ ಹೆಸರು ಬರೆಯಿರಿ." with a native location button, plus a second message "ನಕ್ಷೆಯಲ್ಲಿ ಆಯ್ಕೆ ಮಾಡಲು ಆಗುತ್ತಿಲ್ಲವೇ? ಸ್ಥಳದ ಹೆಸರು ಟೈಪ್ ಮಾಡಿ."
- **Confusion**: I could not tell whether the location button wants my *current* location or the destination. I typed the place name instead because I was scared of sending the wrong thing.
- **State**: awaiting_drop_location
- **Severity**: confusing

## 3. Pickup and drop use the same list of places
- **Did**: saw the pickup list; later the drop step reuses the same place names.
- **Expected**: the drop step to maybe suggest the same landmarks but clearly as "where to".
- **Got**: same list (ರೈಲ್ವೆ ನಿಲ್ದಾಣ, ಜುಬಿಲಿ ಸರ್ಕಲ್, ...) with no heading change.
- **State**: awaiting_pickup_location / awaiting_drop_location
- **Severity**: papercut

## 4. Duplicate "driver is on the way" messages
- **Did**: nothing - just waiting.
- **Expected**: one notice.
- **Got**: "*Ramesh Naik* ನಿಮ್ಮ ಕಡೆ ಹೊರಟಿದ್ದಾರೆ. ಆಟೋ *KA-25-1001*" twice (seq 51 and 54, seconds apart), then "Ramesh Naik ಬಂದಿದ್ದಾರೆ..." immediately.
- **Severity**: papercut (looks like a glitch; makes me doubt which message is current)

## 5. Rating only offers ★1, ★3, ★5
- **Did**: tried to rate the ride.
- **Expected**: to give 4 stars (good ride, nothing perfect).
- **Got**: buttons "★1", "★3", "★5" only - "ಪ್ರಯಾಣದ ಅನುಭವದ ಕುರಿತು Ramesh Naik ಗೆ ರೇಟಿಂಗ್ ಕೊಡಿ - ನಕ್ಷತ್ರ ಒತ್ತಿ, ಅಥವಾ ಬಿಡಲು ಯಾವುದೇ ಸಂದೇಶ ಕಳುಹಿಸಿ."
- **Confusion**: no 2 or 4; and "skip" is described as "send any message", which is not a button a nervous user would try. I settled for ★5 because 3 felt too harsh.
- **State**: awaiting_rating
- **Severity**: confusing

## 6. Completion question bundled with the fare reminder
- **Did**: read "Ramesh Naik ನಿಮ್ಮನ್ನು ಗಮ್ಯಸ್ಥಾನಕ್ಕೆ ತಲುಪಿಸಿದ್ದಾರಾ? ಒಪ್ಪಿದ ಬಾಡಿಗೆ: ₹80 - ನೇರವಾಗಿ ಚಾಲಕರಿಗೆ ಪಾವತಿಸಿ."
- **Expected**: a simple "did you arrive?".
- **Got**: the arrival question plus the payment reminder in one message.
- **Note**: the reminder is useful (pay the driver directly), but mixing it with a yes/no question made me re-read it. Minor.
- **Severity**: papercut
