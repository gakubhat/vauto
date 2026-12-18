# Journal - S10 driver cancels after accepting (Savita + Anita), 2026-12-18

Rider +919980000001 (Kannada), driver +919990000008 (Savita, Kannada).

### Rider
- `auto` -> ರೈಲ್ವೆ ನಿಲ್ದಾಣ -> typed "Jubilee Circle" -> ಹೌದು -> ಈಗಲೇ ಬುಕ್ ಮಾಡಿ.
- Got: "ಹತ್ತಿರದ 5 ಚಾಲಕರಿಗೆ ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ ..." (5 of 10 eligible - the nearest pool is shuffled and capped).

### Driver
- Had the lead: "*ಹೊಸ ಪ್ರಯಾಣ* ... ರೈಲ್ವೆ ನಿಲ್ದಾಣ - ನಿಮ್ಮಿಂದ 1.2 km ದೂರ ..."
- Typed `70`: "ನಿಮ್ಮ ₹70 ಬೆಲೆ ಪ್ರಯಾಣಿಕರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ ..."

### Rider
- Quote list: "₹70 · Savita Kamble" -> tapped it -> assignment with code 3824.

### Driver
- Typed `cancel` -> "ಈ ಪ್ರಯಾಣ ರದ್ದು ಮಾಡುವುದೇ?" -> Yes -> "ಕ್ಷಮಿಸಿ, ಏಕೆ ರದ್ದು ಮಾಡುತ್ತಿದ್ದೀರಿ?" (reason list) -> picked one.
- Got: "ನಮಸ್ಕಾರ! ಎಲ್ಲ ಸಿದ್ಧ. ಈಗ ಪ್ರಯಾಣಗಳಿಲ್ಲ - ಹತ್ತಿರದಲ್ಲಿ ಬಂದ ಕೂಡಲೇ ತಿಳಿಸುತ್ತೇವೆ." (`idle`).

### Rider
- Got: "ಆಟೋ ರದ್ದಾಯಿತು. ನಿಮಗೆ ಇನ್ನೊಂದು ಹುಡುಕುತ್ತಿದ್ದೇವೆ." - no button.
- State: `collecting_quotes`, trip still open.

### Cleanup
- Rider tapped the old Cancel button -> confirm -> Yes -> reason -> `idle`.
