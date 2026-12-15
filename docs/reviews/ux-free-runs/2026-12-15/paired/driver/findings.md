# Findings - Ramesh Naik (driver, paired run)

### F1 - "1.8 km away" has no reference point
- Did: read the lead: "ಎಲ್ಲಿಂದ?: ರೈಲ್ವೆ ನಿಲ್ದಾಣ (1.8 km ದೂರದಲ್ಲಿ)".
- Expected: to know whether that distance is from my current spot (so I can judge whether to quote) or something else.
- Got: just "1.8 km away" with no "from you" or "from your place".
- State: lead received, before quoting.
- Severity: confusing

### F2 - No way to know or change my quote
- Did: sent "80" as my price.
- Expected: maybe a confirmation with the option to change it, or at least to know how many drivers got the lead.
- Got: "ನಿಮ್ಮ ₹80 ಬೆಲೆ ಪ್ರಯಾಣಿಕರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ." and nothing else - no way back.
- State: after quoting, waiting.
- Severity: papercut

### F3 - No trip summary after completion
- Did: tapped "ಪ್ರಯಾಣಿಕರನ್ನು ಬಿಟ್ಟೆ" (rider dropped).
- Expected: a short summary - trip, rider, ₹80 collected in cash - so I can keep track of my day.
- Got: only "ವಿಆಟೋ ಬಳಸಿದ್ದಕ್ಕೆ ಧನ್ಯವಾದ! ..." (thanks) and the chat goes idle.
- State: idle after the trip.
- Severity: papercut

### F4 - Asking for the code is a dead end in the bot chat
- Did: after "arrived", the bot said "ask the rider for the 4-digit code and send it".
- Expected: some hint of what to do if the rider doesn't answer, or a resend/help option.
- Got: nothing - I had to figure out on my own that I should message her on her number.
- State: awaiting_ride_otp.
- Severity: confusing
