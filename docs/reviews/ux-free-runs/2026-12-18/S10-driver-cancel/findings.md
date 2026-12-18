# Findings - S10 driver cancels after accepting (Savita + Anita), 2026-12-18

### 1. After a driver cancels, the rider's notice has no button
- **Did:** waited after the assigned driver cancelled.
- **Expected:** the reopened trip's quote list, or at least a row to open it or to cancel.
- **Got:** "ಆಟೋ ರದ್ದಾಯಿತು. ನಿಮಗೆ ಇನ್ನೊಂದು ಹುಡುಕುತ್ತಿದ್ದೇವೆ." alone. The session is back in `collecting_quotes` with no quote left, and the message offers no way forward - she must guess that sending anything re-opens the list.
- **State:** rider `collecting_quotes`, trip open.
- **Severity:** confusing.
- **Done when:** the cancel notice carries the refreshed quote list (or a "see quotes" / Cancel button), so the rider is never in an open trip with nothing tappable.

## What worked well
- The driver's cancel is confirmed first, and the reason is asked **after** the trip is already cancelled (UX-045 fix) - he is freed even if he ignores the reason.
- The driver gets a clean "you are all set, no trips right now" and is `idle`.
- The rider is told what happened and the trip reopens instead of vanishing.
- A driver with no lead who types a number is told "Reply with a number to quote" instead of being silently ignored.
