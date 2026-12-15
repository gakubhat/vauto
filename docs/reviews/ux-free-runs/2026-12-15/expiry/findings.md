# Findings - Asha (expiry / no-quotes)

### 1. After booking there is no sense of how long the wait is, or what happens if nobody quotes
- **Did**: tapped "ಈಗಲೇ ಬುಕ್ ಮಾಡಿ".
- **Expected**: some idea of when a driver's price will come, or what happens if none do.
- **Got**: "ಹತ್ತಿರದ 7 ಚಾಲಕರಿಗೆ ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ; ಇನ್ನೂ ಆಟೋ ಬುಕ್ ಆಗಿಲ್ಲ. ಅವರು ಬೆಲೆ ಹೇಳಿದಂತೆ ನಿಮಗೆ ಇಲ್ಲಿ ತಿಳಿಯುತ್ತದೆ." - only a cancel button.
- **State**: `collecting_quotes` (trip 5b39ac28-5fce-4b70-9fbd-fa796768d3b3).
- **Severity**: confusing - a first-time rider cannot tell whether to wait, how long, or whether anything will happen. (The expiry message itself is what the director is observing; this note is about the moment right after booking.)

### 2. The drop step mixes a location request with a "type the name" hint and only a cancel button
- **Did**: reached the drop question after picking the pickup.
- **Expected**: one clear question.
- **Got**: two messages at once - "ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗುತ್ತೀದ್ದೀರಾ?" and "ನಕ್ಷೆಯಲ್ಲಿ ಆಯ್ಕೆ ಮಾಡಲು ಆಗುತ್ತಿಲ್ಲವೇ? ಸ್ಥಳದ ಹೆಸರು ಟೈಪ್ ಮಾಡಿ." with only "ಬುಕಿಂಗ್ ರದ್ದುಮಾಡಿ".
- **State**: `awaiting_drop_location`.
- **Severity**: papercut - understandable, but a less confident user may think typing is not allowed.

### 3. Pickup list is long with no visible "nearby" ordering signal
- **Did**: opened the pickup list.
- **Expected**: the places nearest me, or at least a hint of order.
- **Got**: a flat list of 7 landmarks + "more places" + "share my location".
- **State**: `awaiting_pickup_location`.
- **Severity**: papercut - Railway Station happened to be first, but Asha would not know why.

No peeking: `emu_state`/`emu_trace` were not called during the run. The state quoted above is what `emu_send` returned in its replies.
