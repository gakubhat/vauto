# no-quotes-expiry - the window closes with nobody quoting

**Cast**: one rider.

**Setup**: `npm run ux:settings -- --quote 1 --pick 1` (local settings), then
run the API with `SCHEDULER_ENABLED=true` so the window actually expires.

**Beats**
1. Rider: onboard and book; do not prompt any driver.
2. Director: wait for the next scheduler tick (about 1-2 minutes).
3. Rider: read the bot's messages; tap Try again.

**Observe**
- The expiry copy ("no auto responded this time") and its buttons.
- Whether the rider knows how long it will take while waiting.
- If a driver quotes after Try again and the rider stays silent: the
  pick-deadline prompt and the second expiry.
- Reset afterwards with `npm run ux:settings -- --reset`.
