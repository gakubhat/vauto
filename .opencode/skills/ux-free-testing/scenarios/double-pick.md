# double-pick - one driver is picked for two trips

**Cast**: two riders (separate phones) and one active approved driver who is
within reach of both pickups.

**Setup**: emulator up, Dharwad seed, default settings.

**Parallel variant**: once both trips have the driver's quote, run rider A and
rider B as subagents at the same time and have both accept. This is the one
place where parallel personas are the point: the race itself is what is under
test. Everything else in a paired run stays sequential, because the two ends
of one trip depend on each other.

**Beats**
1. Rider A books; rider B books a different trip (both pickups inside the
   driver's radius).
2. Driver: read both leads and quote both (for example 70 and 80).
3. Rider A: accept the driver's quote.
4. Rider B: accept the same driver's quote - the second pick is the interesting
   one.
5. Repeat with the order swapped (B first, then A), and once with both riders
   tapping at nearly the same moment.

**Observe**
- The second rider: refused with an explanation, a refreshed quote list, or a
  silent failure? What is the state and the buttons?
- The driver: a second "you got the trip" or a warning that he is already on
  one? Is the first trip's card still visible?
- The second trip: stays `open`, re-dispatches, keeps the driver's quote?
- Invariant: no driver on two active trips (`one_active_trip_per_driver`), no
  orphaned trip, no rider stuck.
- Coverage: run `npm run ux:coverage` on all three phones and check for
  unexpected transitions.
