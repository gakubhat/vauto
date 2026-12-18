# Findings: Basava Reddy (driver, paired run)

Conventions: each entry has Did / Expected / Got (quoted) / State / Severity. The
driver's journey ran end to end: quote -> assignment -> start -> arrived -> OTP
-> ride in progress -> trip done.

## Issues

### F1 - The assignment message offers a "ಕರೆ" (call) line but no way to call
- **Did:** read the assignment message "ಪ್ರಯಾಣ ಸಿಕ್ಕಿತು - ₹80 ... *ಪ್ರಯಾಣಿಕ* Asha *ಕರೆ* +919980000117 ..."
- **Expected:** either a call button or a clear "call this number" action, or no "ಕರೆ" label at all.
- **Got:** just the number as text - I have to dial it myself if the rider doesn't answer.
- **State:** driver assigned
- **Severity:** papercut

### F2 - The OTP request doesn't say how the code arrives or how long to wait
- **Did:** tapped "ನಾನು ಬಂದಿದ್ದೇನೆ".
- **Expected:** something like "ask the rider for the 4-digit code, type it here".
- **Got:** "ಪ್ರಯಾಣಿಕರಿಂದ 4 ಅಂಕಿಯ ಕೋಡ್ ಕೇಳಿ ಕಳುಹಿಸಿ. ಕೋಡ್ ಅವರಿಗೂ ಕಳುಹಿಸಿದ್ದೇವೆ. ಉತ್ತರ ಬಾರದಿದ್ದರೆ ಕರೆ ಮಾಡಿ: +919980000117"
- **Note:** it does not say where the rider sees the code (her WhatsApp? a message?) or how long a wait is normal before calling. I guessed and it worked.
- **State:** awaiting_ride_otp
- **Severity:** papercut

### F3 - Typo/double space in the maps CTA at pickup
- **Did:** got the message "ಪಿಕಪ್ ಲೊಕೇಶನ್ ಗೆ  ದಾರಿ ತೋರಿಸಲು ಒತ್ತಿರಿ." (two spaces after "ಗೆ").
- **Expected:** clean text.
- **Got:** as quoted, plus "ದಾರಿ ತೋರಿಸಿ" button.
- **State:** driver assigned
- **Severity:** papercut

### F4 - "ಪ್ರಯಾಣ ಸಿಕ್ಕಿತು" doesn't literally say the rider accepted my price
- **Did:** after quoting 80, read "ಪ್ರಯಾಣ ಸಿಕ್ಕಿತು - ₹80".
- **Expected:** something like "Asha picked your ₹80" so it is obvious my quote won, not that the fare was set by someone else.
- **Got:** "ಪ್ರಯಾಣ ಸಿಕ್ಕಿತು - ₹80" with the rider's details.
- **Note:** I understood it, but a first-timer could read it as "the system found a trip at ₹80".
- **State:** driver assigned
- **Severity:** confusing (mild)

## What worked well

- Everything the driver needs came in Kannada, buttons were big and obvious ("ಹೊರಟಿದ್ದೇನೆ" -> "ನಾನು ಬಂದಿದ್ದೇನೆ" -> "ಪ್ರಯಾಣಿಕರನ್ನು ಬಿಟ್ಟೆ"), one clear next step at a time.
- Maps links for both pickup and drop.
- Typing the price as a plain number worked (no button needed).
- The rider's phone number was shared after assignment, and the 1:1 chat with her worked for the code.
- Entering the code as a plain message was accepted immediately.
- Completion message told me exactly what to collect: "ಪ್ರಯಾಣಿಕರಿಂದ ₹80 ಸಂಗ್ರಹಿಸಿ."
