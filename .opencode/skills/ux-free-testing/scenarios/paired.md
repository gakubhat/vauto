# paired - rider and driver share one trip

**Cast**: a new rider (fresh phone) and an active approved driver (seeded
phone). Both naive.

**Setup**: emulator up, Dharwad seed, default settings.

**Beats**
1. Rider: onboard, then book Railway Station -> Jubilee Circle.
2. Driver: read the lead, quote a price.
3. Rider: read the quote list, accept one.
4. Driver: start, arrive, then ask the rider for the 4-digit code over the 1:1
   chat (not the bot chat).
5. Rider: read the direct message, reply with the code in the 1:1 chat.
6. Driver: read the inbox, enter the code, finish the trip.
7. Rider: confirm the completion and rate (or skip).

**Observe**
- Both sides' copy at every step; the same fare, code and driver card on both.
- Whether the driver knows to use the 1:1 chat, and whether the rider's inbox
  makes the message discoverable.
- Duplicate notices (the rider got "coming to you" twice on 2026-12-15).
- Run `npm run ux:coverage -- --phone <rider> --phone <driver>` at the end.
