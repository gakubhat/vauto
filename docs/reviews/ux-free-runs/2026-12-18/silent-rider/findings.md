# Findings - silent-rider, 2026-12-18

### 1. A driver waiting for the code has no escape and no escalation
- **Did:** after arriving, asked the rider for the code, then sent a second message.
- **Expected:** after a second attempt some way out - cancel, "call the office", or at least a change in the prompt.
- **Got:** the identical code prompt both times ("Ask the rider for the 4-digit code ... If she does not reply in 2 minutes, call: +919980000006"). `awaiting_ride_otp` has no Cancel row or button (also found in S4).
- **Severity:** confusing - the call number is there, but a driver who cannot reach the rider is stuck until the office closes the trip.

### 2. The rider's 1:1 message is discoverable
- **Did:** checked the rider's inbox while "away".
- **Got:** one unread thread from the driver with the message text as the preview.
- **Severity:** none - good.

### 3. A returning rider is given the full status, code included
- **Did:** sent "sorry, I was away" after the assignment.
- **Got:** driver name, auto number, call number and the pickup code in one message.
- **Severity:** none - good.

## What worked well
- The silent rider still got the "started towards you" and "arrived, here is the code" messages.
- The driver prompt names the 2-minute wait before calling (UX-061 fix).
- Completing the trip afterwards worked normally.
