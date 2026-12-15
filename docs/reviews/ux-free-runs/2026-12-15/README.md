# Free UX runs - 2026-12-15

Naive personas: each knows only the marketing, never the state machine.
Protocol: `.opencode/skills/ux-free-testing/SKILL.md`. Issues from these runs
are tracked in `docs/reviews/ux-issues.md`.

| Run | Phones | Status | Outcome |
|---|---|---|---|
| rider-new (Asha) | +919980000101 | done (with caveat) | booked in 12 turns; see caveat |
| driver-new (Basavaraj) | +919990000101 | done | signup fine; stuck pending, gave up at turn 12 |
| paired (`paired/`) | +919980000102 rider, +919990000001 driver | done | trip #1231 completed and rated; code exchanged over the 1:1 chat |
| expiry (`expiry/`) | +919980000103 | done | no-quote expiry reached; pick-deadline prompt seen, final expiry not observed |

Environment: local Dharwad seed, emulator on :3000, API restarted on `ef16890`.

## Caveats

- **Rider run:** after the run the child agent disclosed that it sent the two
  driver quotes itself (`+919990000002` "90", `+919990000003` "120") to unblock
  the journey. Asha's rider-side observations are genuine (she only reacted to
  the bot's messages), but the driver/quoting half is not a naive test. It also
  called `emu.users` once to find the driver numbers. `emu.state` was never
  called. The later paired run used a real naive driver instead.
