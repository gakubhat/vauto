# Findings - S4 driver on the road (Ramesh) + rider Meena, 2026-12-18

### 1. A driver cannot cancel once he is waiting for the code
- **Did:** after sending `arrived`, typed `cancel`, then tapped the old cancel button from the assignment message.
- **Expected:** a way out (confirm, then a reason), as there is before arriving.
- **Got:** the OTP prompt again, both times. The state `awaiting_ride_otp` has no Cancel row or button, and no keyword.
- **State:** driver `awaiting_ride_otp`, trip assigned.
- **Severity:** confusing - he can call the rider, but if she is unreachable he is stuck until the office closes the trip.
- **Done when:** from the code prompt the driver can start a cancel (confirm + optional reason) and the trip reopens, or he is told where to get help.

### 2. Old leads stay in the chat, but a stale Quote tap is refused cleanly
- **Did:** tapped the Quote button of an earlier, cancelled trip.
- **Got:** "ಆ ಪ್ರಯಾಣ ಈಗ ಲಭ್ಯವಿಲ್ಲ - ಪ್ರಯಾಣಿಕರು ಕಾಯುವುದನ್ನು ನಿಲ್ಲಿಸಿದರು."
- **Severity:** none - correct refusal; the stale lead staying visible is a minor clutter.

### 3. Arriving without "On the way" is accepted without a word
- **Did:** sent `arrived` first.
- **Got:** straight to the code prompt. The rider never got the "on the way" notice, only "arrived".
- **Severity:** papercut - the driver is not told he skipped a step the rider sees.

## What worked well
- A bare `70` was understood as the quote.
- The OTP prompt now names the 2-minute wait before calling (UX-061 fix), and the rider's number is alone on its line.
- The quote list separates Cancel from the quotes (UX-058 fix).
- Completing the trip confirmed the fare to the driver ("₹70 ಸಂಗ್ರಹಿಸಿ") and the rider's confirmation + rating were one tap each.
