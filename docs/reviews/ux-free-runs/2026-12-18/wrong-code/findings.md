# Findings - wrong-code, 2026-12-18

No new issues.

## What worked well
- A wrong code is refused with a plain line ("Wrong code. Try again.") and the prompt stays usable; the correct code started the trip.
- The rider is not bothered with the driver's failed attempts, and gets the started message.
- The code is a plain 4-digit message, no button needed.

## Observation
- The re-prompt does not show how many attempts are left before the lockout. The lockout itself (ten wrong attempts -> refused until the office resets) was not driven here - it needs an office reset to recover, and the flow suite guards it (`docs/flows/driver.md`: "ten wrong attempts - locked").
