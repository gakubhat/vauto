# Findings - double-pick (sequential variant), 2026-12-18

### 1. "Here are your other quotes" when there are none
- **Did:** rider B tapped a quote from a driver A had just taken.
- **Expected:** the refreshed quote list (or a clear "no other quotes").
- **Got:** "ಆ ಆಟೋ ಬೇರೆ ಪ್ರಯಾಣ ತೆಗೆದುಕೊಂಡಿತು. ನಿಮ್ಮ ಇತರ ಬೆಲೆಗಳು ಇಲ್ಲಿವೆ." followed by the waiting message ("drivers will quote..."), with no list and no button.
- **State:** B `collecting_quotes`, trip open.
- **Severity:** papercut - the refusal is right and the state is right, but the promise of "other quotes" is not kept in the next message.
- **Done when:** after a stale pick, the next message is the actual refreshed list (or says there are no other quotes yet), with the same escape as the wait message.

## What the race guard did right
- B was refused, not assigned twice; her trip stayed open.
- The driver was told his other quotes were withdrawn and got no second assignment card.
- No driver sat on two active trips.

## Not covered here
- The true simultaneous tap (both riders accepting at the same instant) needs the parallel variant with two persona subagents; this run was sequential.
