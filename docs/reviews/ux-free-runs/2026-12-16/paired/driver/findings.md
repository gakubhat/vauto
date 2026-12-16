# Findings - Ramesh Naik (driver), paired run, 2026-12-16

Lead text seen:
> *ಹೊಸ ಪ್ರಯಾಣ*
> *ಎಲ್ಲಿಂದ?:* ರೈಲ್ವೆ ನಿಲ್ದಾಣ - ನಿಮ್ಮಿಂದ 1.8 km ದೂರ
> *ಎಲ್ಲಿಗೆ?:* ಜುಬಿಲಿ ಸರ್ಕಲ್ (ಸುಮಾರು 2.2 km)
> *ಯಾವಾಗ?* ಈಗ
> "ಬೆಲೆ ಹೇಳಿ" ಒತ್ತಿ ನಿಮ್ಮ ಮೊತ್ತ ಕಳುಹಿಸಿ - ಅಥವಾ ನಿಮ್ಮ ಬೆಲೆಯನ್ನೇ ಉತ್ತರಿಸಿ, ಉದಾ 70.

What I understood: a rider wants an auto now, from the railway station to
Jubilee Circle. I tap "ಬೆಲೆ ಹೇಳಿ" (or reply with a number), send my price, and
the rider chooses a driver.

## 1. Drop distance is ambiguous - is "(ಸುಮಾರು 2.2 km)" the ride or the distance from me?

- **Did**: read the lead before pricing it.
- **Expected**: the pickup distance (1.8 km from me) and the length of the ride,
  or a drop distance measured the same way as the pickup, so I can price it.
- **Got**: "*ಎಲ್ಲಿಂದ?:* ರೈಲ್ವೆ ನಿಲ್ದಾಣ - ನಿಮ್ಮಿಂದ 1.8 km ದೂರ" (from you) but
  "*ಎಲ್ಲಿಗೆ?:* ಜುಬಿಲಿ ಸರ್ಕಲ್ (ಸುಮಾರು 2.2 km)" with no "from you" / "from
  pickup". Mixing an explicit "from you" on one line with a bare number on the
  other left me guessing: 2.2 km could be the trip, or where the drop is
  relative to me.
- **State**: before quoting - this affects the price I choose.
- **Severity**: confusing.

## 2. After quoting, nothing says how long my price stands or whether I can change it

- **Did**: sent "70".
- **Expected**: some idea of what happens next - how long the rider has to
  choose, whether I can raise/lower or withdraw my price.
- **Got**: "ನಿಮ್ಮ ₹70 ಬೆಲೆ ಪ್ರಯಾಣಿಕರಿಗೆ ಕಳುಹಿಸಲಾಗಿದೆ. ಪ್ರಯಾಣಿಕರು ಒಬ್ಬ
  ಚಾಲಕನನ್ನು ಆರಿಸುತ್ತಾರೆ - ಆಯ್ಕೆಯಾದರೂ ಆಗದಿದ್ದರೂ ನಿಮಗೆ ತಿಳಿಸುತ್ತೇವೆ. ಇದರ
  ಮಧ್ಯೆ ಇತರ ಪ್ರಯಾಣಗಳಿಗೆ ಬೆಲೆ ಹೇಳಬಹುದು." - clear that I wait, but silent on
  changing/withdrawing the price or any time limit.
- **State**: after quoting; session idle, no active trip.
- **Severity**: papercut.

## 3. Nothing tells me I'm competing, or with how many

- **Did**: read the lead and quoted.
- **Expected**: (as a driver new to this) at least a hint that other drivers also got this lead, since the rider picks one.
- **Got**: the lead reads like it was sent to me alone; only the post-quote
  message mentions that the rider *chooses a driver*.
- **State**: idle after quote.
- **Severity**: papercut.

## Session state at the end of the first leg

- Role: driver, approved (Ramesh Naik), state idle after the quote,
  `current_trip_id: null` - no active trip, nothing started. Waiting for the
  rider's choice, as the bot said it would notify me.

No blockers on this leg: the Kannada lead, the button and the number reply all
worked first try.

---

# Second leg - rider picked me (start, arrive, ask for code)

## 4. The "trip found" card does not repeat the destination

- **Did**: opened the chat after the rider chose me.
- **Expected**: the trip card to repeat the whole trip - pickup *and* drop -
  since it is now my only reference while driving (the lead scrolls away).
- **Got**: "*ಪ್ರಯಾಣ ಸಿಕ್ಕಿತು* - ₹70 / *ಪ್ರಯಾಣಿಕ* Asha / *ಕರೆ*
  +919980000011 / *ಪಿಕಪ್* ರೈಲ್ವೆ ನಿಲ್ದಾಣ" - pickup only. Jubilee Circle,
  which I priced from, is nowhere on the card.
- **State**: en_route.
- **Severity**: confusing.

## 5. "Ask the rider for the code" - but not where or how

- **Did**: tapped "ನಾನು ಬಂದಿದ್ದೇನೆ" at the pickup.
- **Expected**: a clear instruction like "message the rider on her number and
  send me the code".
- **Got**: "ಪ್ರಯಾಣಿಕರಿಂದ 4 ಅಂಕಿಯ ಕೋಡ್ ಕೇಳಿ ಕಳುಹಿಸಿ. ಕೋಡ್ ಅವರಿಗೂ ಕಳುಹಿಸಿದ್ದೇವೆ.
  ಉತ್ತರ ಬಾರದಿದ್ದರೆ ಕರೆ ಮಾಡಿ: +919980000011". The bot asks *me* for the code
  but only offers her number as a fallback "if no answer" - nothing says to
  use her 1:1 chat to ask in the first place. A driver could easily just type
  "code please" back to the bot, which the bot would read as a code attempt.
- **State**: awaiting_ride_otp.
- **Severity**: papercut.

## Session state at the end of this leg

- Role: driver, approved (Ramesh Naik), state `awaiting_ride_otp` (waiting for
  the rider's 4-digit code). Note for the director: the session reply shows
  `current_trip_id: null` even while I am mid-trip (en_route -> arrived ->
  awaiting code); as a persona I cannot see that, but it looks worth checking
  against the trip record.
- I sent the code request to the rider by 1:1 chat and did **not** enter any
  code. Exact text sent to her: "ನಮಸ್ಕಾರ ಆಶಾ ಮೇಡಂ, ಆಟೋ ಬಂದಿದೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ
  4 ಅಂಕಿಯ ಕೋಡ್ ಹೇಳಿ."

---

# Third leg - code accepted, ride, drop

## 6. Even mid-ride, the destination is never named - only a map link

- **Did**: sent the rider's code "6130" to the bot.
- **Expected**: after "ಪ್ರಯಾಣ ಆರಂಭವಾಗಿದೆ" a line naming where I'm taking her (Jubilee Circle), as in the lead.
- **Got**: "ಪ್ರಯಾಣ ಆರಂಭವಾಗಿದೆ." + "ಡ್ರಾಪ್ ಲೊಕೇಶನ್ ಗೆ ದಾರಿ ತೋರಿಸಲು ಒತ್ತಿರಿ" with a
  Google Maps link, and the "ಪ್ರಯಾಣಿಕರನ್ನು ಬಿಟ್ಟೆ" button. Same gap as #4: the
  place name disappears after the lead; I only get coordinates behind a link.
- **State**: ride_in_progress.
- **Severity**: papercut (the map link does work, but I speak Kannada and know
  the town by names, not by opening Maps for every trip).

## 7. Good things worth keeping (no action)

- The code was accepted with no friction: a plain "6130" reply worked, and the
  rider's code had also been sent to her by the bot, so she had it.
- The trip-end message is clear and reminds me of the cash:
  "*ಪ್ರಯಾಣ ಮುಗಿಯಿತು* - ಧನ್ಯವಾದ! ನೀವು ಹೊಸ ಪ್ರಯಾಣ ತೆಗೆದುಕೊಳ್ಳಬಹುದು.
  ಪ್ರಯಾಣಿಕರಿಂದ ₹70 ಸಂಗ್ರಹಿಸಿ."

## Session state at the end of this leg

- Role: driver, approved (Ramesh Naik), state `idle` after the drop, no active
  trip, free for a new lead.
- Same director note as the second leg: `current_trip_id` stayed `null` in the
  session reply even while the state was `ride_in_progress` after the code was
  accepted. Not persona-visible; cross-check with the trip record.
- Whole paired run as driver: lead -> quote (₹70) -> picked -> on the way ->
  arrived -> asked rider for code by 1:1 -> code accepted -> dropped. No
  blocker at any point.
