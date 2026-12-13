# server/tests/AGENTS.md

Vitest suites and the simulator engine. `docs/testing.md` is the full reference
(simulator CLI, every suite, every `engine.ts` export) - read it before writing
a new flow test.

Parent: `server/AGENTS.md`.

## Two tiers

- **Top-level `*.test.ts`** - DB-free. Run by `npm test`, finishes in under a
  second. This is the default loop; keep new unit suites here.
- **`flows/*.test.ts`** - hit a real database. Only included when
  `RUN_DB_TESTS=1` (`npm run test:flows`, `npm run test:flow -- <file>`,
  `npm run test:all`).

## Non-negotiable rules

1. **Never point the suites at live data.** `truncateAll()` wipes tables in
   `beforeEach`/`afterAll`. `TEST_SUPABASE_URL` +
   `TEST_SUPABASE_SERVICE_ROLE_KEY` must be the local stack
   (`http://127.0.0.1:54321`) or another throwaway project. The live project URL
   is refused by `destructiveGuardError`, and `ALLOW_DESTRUCTIVE_TESTS=true` is
   a second opt-in, not the guard. Running against live deletes real
   riders/drivers mid-conversation.
2. **Wipe children before parents.** Every table with an FK to a wiped table
   must itself be wiped first - `driver_daily` references `drivers`, so
   omitting it fails every suite with `driver_daily_driver_id_fkey`. Add new
   tables to `truncateAll()`.
3. **Assert state, DB and messages.** Messages can look right while the state
   is wrong. Use `stateOf(phone)`.
4. **Sequential, never parallel** - `fileParallelism: false`, one shared DB.
5. **Stop `npm run dev` before DB suites.** Its scheduler races the tests and
   is the classic cause of "passes alone, fails in a full run".
6. **`sendMessage` is never real** - `setupMockSendMessage()` installs the
   capture transport via `setTransport()`. Do not monkey-patch module exports;
   ESM makes them non-writable.
7. **30s timeout** for full-lifecycle tests - they hit the database.
8. **A bug fix starts with the test that reproduces it**, asserting the
   specific broken behaviour (state after the action, message content, DB row).

## TDD loop

1. Add the failing test: `tests/flows/<name>.test.ts` if it needs the database,
   a top-level `*.test.ts` if it does not.
2. Run just it:
   - `npx vitest run tests/whatsapp.test.ts` (fast, no DB)
   - `npm run test:flow -- tests/flows/<name>.test.ts` (DB)
3. Confirm it fails because of the behaviour, not a typo or missing import.
4. Implement, re-run until green, and keep the test.

Assert the state with `stateOf(phone)` and the reply with `lastMessage()` - a
test that checks only messages can pass while the state is wrong, and vice
versa.

## The docs drift guard - `docs.test.ts`

Runs in `npm test`. It fails when a state is missing from the docs table or
`transitions.json`, when flow code uses an unknown state, when a button or an
admin route is undocumented, when an analytics event is missing from
`docs/overview.md`, or when **a test file is not listed in `docs/testing.md`**.
So: add every new test file to `docs/testing.md`. Run it alone with
`npm run check:docs`. Never weaken a check to make it pass - fix the doc or the
code.

## Local test database

Setup commands are in `docs/testing.md` ("Local test database - setup").
`supabase/schema.sql` and `scripts/enable-rls.sql` must be loaded into it.
