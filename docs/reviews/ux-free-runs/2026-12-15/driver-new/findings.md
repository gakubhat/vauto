# Findings: Basavaraj (driver-new, +919990000101)

Run date 2026-12-15. 12 turns, 5 confusions. The driver signed up fine
(language → role → name → vehicle number → base location) and then hit a dead
end: approval is pending, no jobs arrive, and every message gets the same
canned reply. Severity: `blocker` = cannot continue, `confusing` = lost,
`papercut` = small annoyance.

## F1 - Approval is a wall with no next step
- **Did:** finished signup (shared base location in Dharwad), then asked
  "ಯಾವಾಗ job ಬರುತ್ತೆ? ನಾನು ಈಗ ಏನು ಮಾಡಬೇಕು?"
- **Expected:** when jobs start, or what to do while waiting.
- **Got:** "ವಿಆಟೋಗೆ ಸ್ವಾಗತ! ... ನಿಮ್ಮ ಸೆಟಪ್ ಪೂರ್ಣಗೊಳಿಸಲು ನಮ್ಮ ಕಛೇರಿ ನಿಮಗೆ ಕರೆ
  ಮಾಡುತ್ತದೆ. ಅನುಮೋದನೆಯ ನಂತರ ಪ್ರಯಾಣ ವಿನಂತಿಗಳು ಇಲ್ಲಿಗೆ ಬರುತ್ತವೆ ... ಈ ಚಾಟ್
  ತೆರೆದಿಡಿ."
- **State:** driver `approval_status: pending`, session `idle`.
- **Severity:** `blocker` (for a new driver the journey ends here; nothing in
  the chat tells him how long, or how to speed it up).

## F2 - Same canned reply to every message after signup
- **Did:** sent five different messages: a Kannada question about office and
  payment, an English question "How many days for approval?", "job", "menu",
  and a request to change the auto number.
- **Expected:** each gets some relevant answer, or at least different handling.
- **Got:** the identical paragraph every time: "ನಿಮ್ಮ ವಿವರಗಳು ನಮ್ಮಲ್ಲಿವೆ.
  ಪರಿಶೀಲನೆಯಾದ ಮೇಲೆ ಪ್ರಯಾಣಗಳು ಬರುತ್ತವೆ. ... ಬೇಗ ಬೆಲೆ ಕಳುಹಿಸಿ. ಪ್ರತಿ ಲೀಡ್
  ಪ್ರಯಾಣವಾಗುತ್ತದೆ ಎಂದು ಭರವಸೆ ನೀಡಲಾಗುವುದಿಲ್ಲ."
- **State:** session `idle`, unchanged each turn.
- **Severity:** `blocker` (feels like the bot is not listening; a real driver
  would stop trusting it and might delete the chat).

## F3 - No answer about money
- **Did:** asked "ನಾನು ಯಾರಿಗೆ pay ಮಾಡಬೇಕು?" (who do I pay?).
- **Expected:** whether he pays anything, to whom, how much.
- **Got:** the same canned reply.
- **State:** `idle`.
- **Severity:** `confusing` (the friend mentioned quoting prices; he can't tell
  if he owes the platform money).

## F4 - No way to correct a wrong detail
- **Did:** said his auto number was entered wrong and wanted to change it.
- **Expected:** it re-asks for the vehicle number.
- **Got:** the same canned reply.
- **State:** `idle`.
- **Severity:** `confusing` (the only fix is the office call, which he was not
  told about for this).

## F5 - "Office" is undefined
- **Did:** asked "office ಯಾರು?" (who is the office?).
- **Expected:** a phone number, an address, or "someone from VAuto will call".
- **Got:** the same canned reply.
- **State:** `idle`.
- **Severity:** `papercut` (he was already told an office will call, but has no
  idea who that is or how to reach them).

## What worked
- First contact, language choice, rider/driver choice, name, vehicle number and
  the Send Location step all read naturally in Kannada; each asked one thing at
  a time and the buttons were clear.
- The welcome message after signup does explain quoting and the 4-digit code,
  so the trip flow itself was understandable - he just never got a trip.

## Where it stopped
Gave up at turn 12 with 5 confusions. The stall at pending approval is the
result: the persona believed he was signed up and waiting for jobs, while the
system had him `pending` with no jobs ever reaching him in this run.
