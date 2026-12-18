# Journal - S4 driver on the road (Ramesh) + rider Meena, 2026-12-18

Rider +919980000003 (Kannada), driver +919990000001 (Kannada). Both idle at start.

### Rider
- `auto` -> pickup list -> ರೈಲ್ವೆ ನಿಲ್ದಾಣ -> typed "Jubilee Circle" -> ಹೌದು -> summary (2.2 km) -> ಈಗಲೇ ಬುಕ್ ಮಾಡಿ.
- Got the wait message, then the quote list when a quote arrived.

### Driver
- Read the bot chat: two leads were sitting there - the old one from a cancelled trip and the new one.
- Tapped the old "ಬೆಲೆ ಹೇಳಿ" first: "ಆ ಪ್ರಯಾಣ ಈಗ ಲಭ್ಯವಿಲ್ಲ - ಪ್ರಯಾಣಿಕರು ಕಾಯುವುದನ್ನು ನಿಲ್ಲಿಸಿದರು."
- Tapped the new lead: "ಎಷ್ಟು ಬಾಡಿಗೆ ತೆಗೆದುಕೊಳ್ಳುತ್ತೀರಿ?" -> typed `70` -> "ನಿಮ್ಮ ₹70 ಬೆಲೆ ಪ್ರಯಾಣಿಕರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ ..."

### Rider
- Quote list: one quote "₹70 · Ramesh Naik" and Cancel in a separate "ಕ್ರಿಯೆಗಳು" section. Tapped the quote.
- Assignment: name, KA-25-1001, ₹70, call number, code 5140.

### Driver (out of order)
- Sent `arrived` without ever tapping "On the way".
- Got the OTP prompt straight away: "ಪ್ರಯಾಣಿಕರಿಂದ 4 ಅಂಕಿಯ ಕೋಡ್ ಕೇಳಿ ಕಳುಹಿಸಿ ... 2 ನಿಮಿಷಗಳಲ್ಲಿ ಉತ್ತರ ಬಾರದಿದ್ದರೆ ಕರೆ ಮಾಡಿ: +919980000003" - no warning that "on the way" was skipped.

### Driver (trying to get out)
- Typed `cancel`: the same OTP prompt again.
- Tapped the old cancel button from the assignment: the same OTP prompt again.
- No Cancel row or button exists in this state.

### Cleanup (completing the ride)
- Rider sent the code in the 1:1 chat; driver entered `5140` -> "ಪ್ರಯಾಣ ಆರಂಭವಾಗಿದೆ" -> tapped ಪ್ರಯಾಣಿಕರನ್ನು ಬಿಟ್ಟೆ -> "ಪ್ರಯಾಣ ಮುಗಿಯಿತು ... ₹70 ಸಂಗ್ರಹಿಸಿ".
- Rider confirmed and rated ★5. Both idle.
