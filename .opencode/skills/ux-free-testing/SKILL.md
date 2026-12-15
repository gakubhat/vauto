---
name: ux-free-testing
description: Use when testing a product as a genuinely naive user - a persona who knows only the marketing, never the state machine - and recording the journey turn by turn. Covers the no-peek rules, journal format, patience budget and run folder layout.
---

# Free UX testing (naive personas)

The point is to test what a person *believes*, not what the system *does*. The
persona must not know the states, buttons, docs or source of the product under
test. Anything you learn by peeking is knowledge the real user would not have.

## Hard rules during a run

- **No peeking.** Do not read product source, flow docs, tests or design
  documents. Do not call any state-inspection tool (`emu_state` and friends)
  until the run is over.
- **Fresh phone.** Start from a number with nothing in the database so the
  first-contact experience is real. Never reuse another persona's phone.
- **One action per turn.** Send one thing, read the replies, then decide.
  Typing and tapping are both allowed, but only what a person could do in the
  chat (no invented button ids).
- **Stay in character.** If the persona is confused, be confused: repeat
  yourself, tap the wrong row, type where a tap was expected, give up.
- **No code changes.** Only write inside your own run folder.

## Relaying between personas

Rider and driver share numbers after assignment. Use the emulator's peer
channel for their direct chat - `tools.emu.peer({ from, to, text })` - so each
message appears in both panes (as a separate 1:1 thread) and never reaches the
bot. Read each conversation separately: `tools.emu.read({ phone, thread: 'bot' })`
for the bot chat, `thread: '<other phone>'` for the 1:1 chat. A direct message
you did not cause is invisible unless you look for it - check
`tools.emu.inbox({ phone })` between turns (it lists unread per thread), then
read that thread with `markRead: true` once you have handled it. If the channel is
unavailable, relay through `<run>/timeline.md` and a follow-up message to the
other persona.

## Keeping the scenarios current

`scenarios/` is a living catalog, not a fixed script:

- After a run, if you found a path it does not cover (a state only reachable
  after a certain reply, a persona behaviour worth repeating, a message that
  appears only under a condition), add a beat file or a beat under the closest
  one.
- Do not rewrite an existing scenario from a single run; add a variation or a
  note with the date.
- If a scenario is no longer possible or was wrong, fix it and say why in the
  run's findings.
- Keep entries short and intent-level - the exact rows and ids come back from
  the bot's replies at run time.

## Patience budget

Stop the run when either is reached: 20 turns, or the persona has hit 5
confusions and is ready to quit. Record where it stopped - giving up is a
result, not a failure.

## Journal

Append one entry per turn to `journal.md`:

```md
### Turn 3
- Saw: "Where should the auto come? Pick a place, or share your location."
- Thought: it wants my location? I only know the auto has to reach me.
- Did: typed "Railway Station" as a message.
- Expected: it picks the station.
- Got: the same question again.
```

Honesty matters more than a clean story: if the persona guessed wrong, say so.

## Scenario beats

The director chooses one of these and owns the conditions; the personas only
play their part. Ready-made beat files live in `scenarios/` next to this skill:
`paired`, `silent-rider`, `driver-cancels`, `no-cover`, `wrong-code`,
`no-quotes-expiry`, `double-pick`.

- **`paired`** - a rider and an approved driver share one trip: book, quote,
  accept, drive, code, complete, rate. Alternate their turns; never let both
  act on the same trip at once.
- **`silent-rider`** - the rider is assigned a driver, then stops answering
  (the director simply stops prompting them). Watch what the driver is told.
- **`silent-driver`** - the driver gets a lead and ignores it. Watch the
  rider's waiting state and its escape.
- **`no-quotes`** - the rider books and no driver is ever prompted.
- **`no-cover`** - the director first finds a pickup with
  `tools.emu.audience` returning no drivers, so the rider hits the immediate
  "no autos nearby" path.
- **`driver-goes-silent-after-accept`** - the driver accepts, then vanishes
  before starting.

## End of run

1. Write `persona.md` (who they are, what they knew before, phone, language).
2. Write `findings.md` - one entry per issue:
   - Did / Expected / Got (quote the actual reply) / State / Severity
     (`blocker` | `confusing` | `papercut`).
3. The director exports the raw transcript and calls the state tool once, then
   compares what the persona believed with what the system stored. A mismatch
   is a finding even when every message looked fine.

## Run folder

```
docs/reviews/ux-free-runs/<date>/
  README.md                  # index: persona, phone, outcome, patience used
  <persona>/
    persona.md
    journal.md
    findings.md
```

Findings are advisory notes, not pass/fail. Keep them in the persona folder;
the director folds the keepers into the consolidated review.

## Running on demand

The director is the primary agent `ux/director`; the personas are its
subagents. Two ways in, both independent of any earlier session:

```text
/ux-run paired            # from any OpenCode session in this repo
```

```sh
opencode run --agent ux/director "Run the UX simulation: paired"
```

Scenarios: `rider`, `driver`, `paired`, `office` (default is a rider pilot).
One run at a time - they share the emulator and the database. The artifacts in
the run folder are the result; the chat is only the trigger.
