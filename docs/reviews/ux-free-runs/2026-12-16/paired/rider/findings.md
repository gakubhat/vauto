# Findings - Asha (rider, paired run, 2026-12-16)

Leg: onboarding + booking up to `collecting_quotes`. Nothing blocked the run;
the two notes below are the things a first-time Kannada rider would wonder
about.

## 1. "Area" vs "place" is never explained
- **Did**: at the pickup step the list offered "ಪ್ರದೇಶ ಆರಿಸಿ" (choose area)
  next to the place names.
- **Expected**: I only want the railway station, so I can ignore it.
- **Got**: no hint anywhere of what an area is for or when I would use it
  instead of a place. It sat there as an option I did not understand.
- **State**: `awaiting_pickup_location`.
- **Severity**: confusing (mild) - I got through by ignoring it, but I could
  not have told you what it does.

## 2. Destination list is short; typing is the only way for many places
- **Did**: at the destination step the list had only two places (ಹೊಸ ಬಸ್
  ನಿಲ್ದಾಣ, ಐಐಟಿ ಧಾರವಾಡ) - Jubilee Circle, a well-known Dharwad spot, was
  not there. I typed "Jubilee Circle".
- **Expected**: it accepts the name or says it does not know it.
- **Got**: "ನೀವು *ಜುಬಿಲಿ ಸರ್ಕಲ್* ಎಂದು ಅಂದಿದ್ದೀರಾ?" - it matched and asked me
  to confirm. That worked well.
- **State**: `awaiting_drop_location`.
- **Severity**: papercut - the type path works, but a rider who only trusts
  the list would think the place is missing. The hint to type is in the body
  text only ("ಸ್ಥಳದ ಹೆಸರು ಬರೆಯಿರಿ"); the button says "see places".

## 3. Trip summary shows distance but no fare expectation
- **Did**: confirmed the trip.
- **Expected**: since I was told drivers quote, I looked for something like
  "you will get prices from drivers".
- **Got**: "ಸುಮಾರು 2.2 km" and a small line "_ಮುಂದೆ: ಚಾಲಕರು ಬೆಲೆ ಕಳುಹಿಸುತ್ತಾರೆ
  - ನೀವು ಒಂದನ್ನು ಆರಿಸಿ._". The line is there, just small; no fare is shown,
  which is right for this product.
- **State**: `awaiting_trip_confirm`.
- **Severity**: papercut - it is correct, only quiet.

## What went well
- Language choice first, with both scripts on the same screen - I could tell
  immediately that Kannada was supported.
- My English-typed destination was understood and echoed back in Kannada.
- After booking: "8 nearby drivers sent a request; not booked yet" told me
  honestly that nothing is booked and what happens next.

## Session state at stop (leg 2)
- State: `trip_assigned`, role `rider`, trip
  `11bd761f-c1dd-483b-b2b4-4faf7879171b`.
- No direct messages in the inbox.
- Took 9 rider actions in total across both legs.

## 4. Quote list - the price is clear, "how many drivers" is a number I must interpret
- **Did**: a quote arrived and I opened the list.
- **Expected**: I see who quoted and for how much.
- **Got**: one row "₹70 · Ramesh Naik" with "KA-25-1001 · ★4.2" under it; the
  body said "1 auto quoted a price" and "a request went to 8 drivers - more
  prices may come, or pick now".
- **State**: `collecting_quotes`.
- **Severity**: papercut - I understood the price, the name and the rating,
  but "8 drivers were asked" next to "1 quoted" made me wonder whether ₹70 is
  a good price or whether I should wait. There is no hint of what a normal
  price is (that is right for this product) and no hint how long to wait for
  the other 7 - only a cancel row. I picked the only one.

## 5. After picking - what I got was complete
- **Did**: tapped the driver's row.
- **Expected**: confirmation with the driver's details.
- **Got**: "*ಆಟೋ ಬುಕ್ ಆಗಿದೆ* - Ramesh Naik", "ಆಟೋ *KA-25-1001*", "ಒಪ್ಪಿದ ಬಾಡಿಗೆ:
  ₹70 - pay the driver directly", "ಕರೆ +919990000001", "when the auto comes say
  this code - *ಕೋಡ್: 6130*".
- **State**: `trip_assigned`.
- **Severity**: none - price, driver, vehicle, phone and code were all there.
  I only wondered what the code is for exactly ("say it when the auto comes") -
  I'd guess it proves I'm the rider.

## 6. The code is only explained in the driver's direction
- **Did**: Ramesh messaged me directly: "the auto has come, please tell your
  4-digit code".
- **Expected**: the VAuto chat would have prepared me for this - something
  like "the driver will ask you for the code before you get in".
- **Got**: in the VAuto chat I only had "when the auto comes say this code -
  ಕೋಡ್: 6130". It told me to *say* it, not that the driver would *ask* and
  that I should hand it over in a private chat. It worked out because the
  driver asked plainly, but I had to connect the two myself.
- **State**: `trip_assigned` (bot session unchanged; the DM is a private chat).
- **Severity**: papercut - the code is clear, the *ritual* around it is not.

## Session state at stop (leg 3)
- The VAuto chat was not touched; its state is still `trip_assigned`, role
  `rider`, trip `11bd761f-c1dd-483b-b2b4-4faf7879171b`.
- DM thread with +919990000001: read (marked read) and answered with the code.
- 10 rider actions in total across the three legs.

## 7. Rating - only 1, 3 and 5 stars, and no skip button
- **Did**: after confirming the driver dropped me, I was asked to rate him.
- **Expected**: stars 1-5, and a way to skip (the text said "send any message
  to skip").
- **Got**: buttons ★1, ★3, ★5 only. No ★2, no ★4, no skip button.
- **State**: `awaiting_rating`.
- **Severity**: confusing - I wanted 4 and could not give it; 5 felt generous
  and 3 unfair. Skipping means sending a random message, which a rider would
  not guess - it reads like the only options are those three.
- **Note**: I tapped ★5 and got "thanks for the rating" plus the menu.

## 8. The "did he drop you?" question has only yes / complain
- **Did**: I was asked "Did Ramesh Naik drop you at the destination?".
- **Expected**: yes / no, since "no" is a normal answer (he dropped me
  somewhere else, or not at all).
- **Got**: "ಹೌದು" and "ಸಮಸ್ಯೆ ತಿಳಿಸಿ". I tapped ಹೌದು.
- **State**: `awaiting_rating`.
- **Severity**: papercut - "report a problem" is heavier than "no"; a rider who
  was dropped in the wrong place might not want to "report" anyone.

## Final session state
- `idle`, role `rider`, no open trip - the trip is closed and I have the
  normal menu back. 12 rider actions in total across the four legs.
