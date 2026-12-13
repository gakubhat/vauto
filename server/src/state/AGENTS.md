# server/src/state/AGENTS.md

Conversation state: the session store, typed DB access, onboarding, and the
per-role flow handlers.

Parent: `server/AGENTS.md`.

## Files

| File | Purpose |
|---|---|
| `store.ts` | `getSession` / `upsertSession` (merge) / `resetSession` (full reset) / `deleteSession` / `setState` |
| `queries.ts` | Typed Supabase access. All data access is backend-only, service role key |
| `onboarding.ts` | Pre-role: language, then rider or driver |
| `flows/` | The rider and driver state machines - see `server/src/state/flows/AGENTS.md` |

## Session reset hazard - read before touching a trip close

`resetSession()` clears `data` to `{}`; `upsertSession()` merges. Use a full
reset when a trip closes, but **pass `data: { pending_trip_id }` explicitly if
later states need it**. Losing that key has silently broken cancel and status
twice. Merging `{}` over existing keys does nothing.

## State and data are untyped today

- `Session.state` is a plain `string`. The set of valid states lives in
  `docs/flows/transitions.json` and is checked by `server/tests/docs.test.ts`.
  A new state must be added there and to the states table in
  `docs/flows/{rider,driver}.md`.
- `Session.data` is a `Record<string, unknown>` JSON bag. Common keys:
  `pending_trip_id` (16 casts in `rider.ts` alone), `schedule_ymd`,
  `schedule_slot_start`, `otp_attempts`, `proof_next`. Casts like
  `data.pending_trip_id as string` are everywhere - keep them defensive, a
  missing key must not throw.
- Typing `state` as a union generated from `transitions.json`, and `data` per
  flow, is the single biggest correctness win available here. If you do it,
  keep the literals the drift guard matches on.

## Where to go next

- `server/src/state/flows/AGENTS.md` - changing a state, transition or action
