# Findings - Asha (rider), paired run, 2026-12-17

Journey: greeting → language (Kannada) → role (rider) → name → book → pickup
(Railway Station) → destination (typed "Jubilee Circle", confirmed) → trip
summary → booked → one quote (₹80) accepted → 1:1 chat with driver, code sent →
ride started → drop confirmed → rated ★5. Full run, 12 turns, 0 hard
confusions (stopped only where the beats said to).

## 1. Waiting for prices has no expectation of time or next step
- **Did:** booked ರೈಲ್ವೆ ನಿಲ್ದಾಣ → ಜುಬಿಲಿ ಸರ್ಕಲ್.
- **Expected:** some idea how long drivers take, or what happens if nobody replies.
- **Got:** "ಹತ್ತಿರದ 9 ಚಾಲಕರಿಗೆ ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ; ಇನ್ನೂ ಆಟೋ ಬುಕ್ ಆಗಿಲ್ಲ. ಅವರು ಬೆಲೆ ಹೇಳಿದಂತೆ ನಿಮಗೆ ಇಲ್ಲಿ ತಿಳಿಯುತ್ತದೆ." - the only control is ರದ್ದುಗೊಳಿಸಿ.
- **State:** collecting_quotes
- **Severity:** confusing - a first-time user does not know whether to wait, keep the phone open, or do something.

## 2. Common destination missing from the list, so the list looks thin
- **Did:** opened the destination list after picking Railway Station as pickup.
- **Expected:** a familiar place like Jubilee Circle, or at least the railway station itself, to be listed.
- **Got:** only 📍 ಹೊಸ ಬಸ್ ನಿಲ್ದಾಣ and 📍 ಐಐಟಿ ಧಾರವಾಡ (plus ಪ್ರದೇಶ ಆರಿಸಿ / ರದ್ದುಮಾಡಿ). Jubilee Circle had to be typed, and the prompt did say "ಸ್ಥಳದ ಹೆಸರು ಬರೆಯಿರಿ", so it worked.
- **State:** awaiting_drop_location
- **Severity:** papercut - the typed fallback saved it, but the short list invites "my place is not here" doubt.

## 3. Location rows and action rows share one list
- **Did:** looked for my pickup in the list.
- **Expected:** a list of places only.
- **Got:** the same list mixes places (ರೈಲ್ವೆ ನಿಲ್ದಾಣ, ಹೊಸ ಬಸ್ ನಿಲ್ದಾಣ, ಐಐಟಿ) with actions (ಪ್ರದೇಶ ಆರಿಸಿ, ನನ್ನ ಲೊಕೇಶನ್ ಹಂಚಿ, ಮೆನು) under a second section title ಕ್ರಿಯೆಗಳು.
- **State:** awaiting_pickup_location
- **Severity:** papercut - I did not mis-tap this time, but a person in a hurry could hit ಮೆನು while scanning for a place.

## 4. The single quote and "Cancel" sit in the same short list
- **Did:** opened the quote list (one quote had arrived).
- **Expected:** rows of autos and prices.
- **Got:** "₹80 · Basava Reddy" and ರದ್ದುಗೊಳಿಸಿ together under one section "ಬೆಲೆಗಳು", with no separate section for the cancel action.
- **State:** collecting_quotes
- **Severity:** papercut - with only one quote the two rows are close together, and a mis-tap on ರದ್ದುಗೊಳಿಸಿ loses the trip.

## 5. Rating only offers 1, 3 and 5 stars
- **Did:** was asked to rate the driver after confirming the drop.
- **Expected:** all five stars, or a number I could type.
- **Got:** "ನಕ್ಷತ್ರ ಒತ್ತಿ, ಅಥವಾ ಬಿಡಲು ಯಾವುದೇ ಸಂದೇಶ ಕಳುಹಿಸಿ" with buttons ★1, ★3, ★5 only.
- **State:** awaiting_rating
- **Severity:** confusing - a rider who means "4 - good but not perfect" has to round up or down, and the prompt does not say the stars are only odd ones.

## What worked well
- Kannada-first: after tapping ಕನ್ನಡ every message was in Kannada, including the confirmation of my English-typed destination ("ಜುಬಿಲಿ ಸರ್ಕಲ್").
- The trip summary (ಇಂದ / ಗೆ / 2.2 km) was clear before booking.
- The yes/no confirmation of the typed place prevented a wrong destination.
