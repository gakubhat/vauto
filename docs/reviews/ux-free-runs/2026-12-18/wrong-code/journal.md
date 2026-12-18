# Journal - wrong-code, 2026-12-18

Rider +919980000003 (Meena), driver +919990000011 (Basavaraj).

### Rider
- Booked Railway Station -> Jubilee Circle; accepted the ₹70 quote; assignment code 2519.

### Driver
- Sent `arrived` (never tapped On the way) -> code prompt.
- Sent `0000`: "ತಪ್ಪಾದ ಕೋಡ್. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ."
- Sent `1111`: the same line.
- Sent `2519`: "ಪ್ರಯಾಣ ಆರಂಭವಾಗಿದೆ. ಗಮ್ಯ: ಜುಬಿಲಿ ಸರ್ಕಲ್".

### Rider
- Received: driver started towards you, driver arrived + code, trip started. Nothing about the wrong attempts.

### Cleanup
- Driver `DONE` -> "ಪ್ರಯಾಣ ಮುಗಿಯಿತು ... ₹70 ಸಂಗ್ರಹಿಸಿ." -> rider confirmed and rated ★5.
