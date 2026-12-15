# driver-cancels - the driver drops an accepted trip

**Cast**: a rider and an active driver.

**Beats**
1. Rider books; driver quotes; rider accepts.
2. Driver cancels in the chat and picks a reason.
3. Director: read both sides, then wait one turn.

**Observe**
- Is the cancelling driver offered the same trip again?
- What the rider is told, and whether the newest message carries a button
  (accept list / Cancel) or only older messages do.
- Rider state returns to `collecting_quotes`.
- Coverage for unexpected transitions.
