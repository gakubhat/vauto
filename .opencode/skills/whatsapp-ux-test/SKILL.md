---
name: whatsapp-ux-test
description: Use when testing the VAuto WhatsApp bot's user experience by role-playing riders and drivers in the local emulator, running personas through real conversations, or recording UX issues from a simulated chat.
---

# WhatsApp UX testing

Exploratory review of the VAuto bot as a person would experience it. You act as
the user; the bot is the system under test.

This is **advisory**: findings are UX notes, not pass/fail. Correctness
invariants belong in the vitest suites (`docs/testing.md`).

## Before you start

- The local stack must be running. Probe it with `emu_users` (or
  `curl localhost:3000/health`).
- If it is down, start it yourself when your environment can run background
  commands: run `cd server && npm run local` in the background, wait for
  `http://localhost:3000/health`, then retry `emu_users`. That command starts
  local Supabase if needed, the emulator on `:3000` and the admin on `:5173`,
  so those ports must be free. If you cannot run background processes, ask the
  user to start it.
- You get the emulator (`:3000/emu`), the admin dashboard (`:5173`) and the
  local test database, seeded with **Dharwad**.
- Use the `emu` tools: `emu_users`, `emu_open`, `emu_send`, `emu_read`,
  `emu_state`, `emu_audience`, `emu_peer` (a direct message between two people,
  in its own 1:1 thread) and `emu_inbox` (unread direct messages).
- Expectations come from `docs/trip-lifecycle.md` (who is notified when, and
  why), the flow docs, and `emu_audience` for the concrete driver pool.
- One phone = one persona. Check `emu_state` first: a phone with a live trip or
  a half-finished flow is a bad start - pick another seeded person.
- Prefer a fresh phone number for a first-time-user persona; reuse a seeded
  rider or driver when the persona is an existing user.
- History is in-memory: if a run gets confusing, start a new phone rather than
  trying to untangle it.

## Running a persona

1. Pick a scenario from `scenarios.md` (this skill's directory).
2. Choose the phone(s) and open the board with `emu_open` if a human should
   watch.
3. Send **one** action at a time with `emu_send`; read its `replies` before the
   next. Use `emu_read` when you need the other side (a driver's lead, for
   example) - `emu_send` only returns replies to the phone you acted as.
4. Stay in character. If the persona would be confused, record it and react the
   way a real person would: tap the wrong thing, repeat themselves, or give up
   after their patience limit.
5. After the run, call `emu_state` and compare what the bot stored with what
   the chat made the person believe. A mismatch is a finding even if the
   messages looked fine.
6. Keep it bounded: about 20 turns per persona, then stop and write up.

## What to judge

- Dead ends: a message that gets no reply, or a state no visible button escapes.
- Effort: how many taps to do an ordinary thing.
- Copy: jargon, mixed language, raw ids or coordinates, missing units, a button
  whose label does not say what it does.
- Expectations: confirmations before irreversible actions; the same fact told
  consistently (fare, code, driver name); nothing promised then silently
  dropped.
- Who should have been notified: for a lead, call `emu_audience` with the
  pickup coordinates (and the rider's phone to scope the town) to see the
  eligible drivers, then `emu_read` them to confirm they got it. Spot-check a
  driver outside the audience - or one on an active trip - who must not.
- Role mix-ups: a rider-only action offered to a driver, or the reverse.
- State vs story: the session says one thing, the chat says another.

Time-based behaviour (quote-window expiry, the 24h silence rule, scheduler
retries) is **not** practical to watch in real time - leave that to the flow
suites unless the user gives you a way to fast-forward the clock.

## Keeping the catalog current

`scenarios.md` is a living list, not a fixed script. At the end of a run, if
you found something it does not cover - a path that only opens after a certain
reply, a persona behaviour worth repeating, a message that appears only when a
condition holds - add it:

- Append a new `S<n> - <title>` entry with persona, phone, goal, steps and what
  to watch.
- Do not rewrite an existing scenario from one run; add a variation or a note
  under it.
- If a scenario is wrong or no longer possible, fix it and say why in the
  findings file.

Keep entries short. The catalog is for repeatability, not completeness.

## Recording findings

Keep the raw run in a run folder (`docs/reviews/ux-free-runs/<date>/<persona>/`:
`journal.md` plus one entry per finding in `findings.md`) and fold every keeper
into the register `docs/reviews/ux-issues.md` with the next free `UX-###` id.
One entry per finding:

```md
### <persona> - <short title>
- Phone: +91...
- Did: tapped "Book an auto", then sent the drop as text
- Expected: a price request to drivers
- Got: "Sorry, I did not understand" and the menu
- State: awaiting_drop_location, pending_trip_id set
- Severity: confusing | papercut | blocker
```

Also list what went **well** - a persona that sailed through is useful evidence.
Never invent a finding to fill the file, and quote the actual reply.

## Rules

- Local test database only. The emulator refuses the live project - never work
  around that.
- Use Dharwad places from the seed (Railway Station, Jubilee Circle, ...);
  arbitrary city names are not representative.
- Do not change product code during a run. Finish the persona, then report.
  Updating `scenarios.md` is the one exception - it is the review's own
  checklist, not the product.
- Kannada copy can be read and judged for length/structure, but a native
  speaker's review is a separate task (L9 in the launch plan).
- Findings are advisory. Do not mark a scenario as failed or passed; describe
  what happened.

## Scenarios

Read `scenarios.md` in this directory for the catalog: personas, setup, steps
and what to watch.
