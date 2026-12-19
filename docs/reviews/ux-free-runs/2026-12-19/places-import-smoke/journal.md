# Journal - places import smoke, 2026-12-19

Emulator on :3000 restarted, 86 real Dharwad places imported into the local town
(0 missing Kannada, 0 errors), then one rider+driver happy path.

### Rider (+919980000001)
- `auto` -> pickup list: no town-level places left, only "➡️ ಇನ್ನಷ್ಟು ಸ್ಥಳಗಳು", share location and the menu.
- More places -> ನಗರ ಮಧ್ಯ -> 5 real places with Kannada names (hospitals first, fame-sorted).
- Picked ಜಿಲ್ಲಾ ಸಾರ್ವಜನಿಕ ಆಸ್ಪತ್ರೆ.
- Drop prompt: "ಎಲ್ಲಿಗೆ - ನಗರ ಮಧ್ಯ ನಲ್ಲಿನ ಸ್ಥಳಗಳು" (new copy).
- Typed "Jubilee Circle": accepted as the drop text, no did-you-mean, no pin.
- Confirm card: From the hospital / To Jubilee Circle / no distance. Book now.

### Driver (+919990000001)
- Lead: "*ಹೊಸ ಪ್ರಯಾಣ* ಎಲ್ಲಿಂದ?: ಜಿಲ್ಲಾ ಸಾರ್ವಜನಿಕ ಆಸ್ಪತ್ರೆ - ನಿಮ್ಮಿಂದ 750 m ದೂರ ..."
- Quoted 70; rider accepted (₹70 · Ramesh Naik, code 4953).
- Typed the code first: "ಹೊರಟಾಗ ಒತ್ತಿರಿ." - the code is not accepted in `trip_assigned`.
- Tapped ಹೊರಟಿದ್ದೇನೆ, sent `arrived`, then the code: "ಪ್ರಯಾಣ ಆರಂಭವಾಗಿದೆ. ಡ್ರಾಪ್: Jubilee Circle".
- `DONE`: "ಪ್ರಯಾಣ ಮುಗಿಯಿತು ... ₹70 ಸಂಗ್ರಹಿಸಿ."

### Rider
- Confirmed, rated ★5, idle.
