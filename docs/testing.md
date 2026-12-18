# Testing & WhatsApp Simulator

Three ways in, one engine:

1. **A CLI simulator** - drive the bot by hand, see exactly what a rider or driver would see. For exploring a flow and eyeballing state correctness.
2. **A web emulator** - the same conversation in a browser chat view, one tab per person, for playing several riders and drivers at once.
3. **vitest suites** - the same engine driven by assertions. For locking behaviour in so it cannot regress.

Both run against the **local Supabase test stack** configured by `TEST_SUPABASE_*`, with the outbound transport replaced so no message ever reaches Meta. They never use the live project.

## Why this matters here

The rider and driver state machines are the product. A state that silently falls through, or a stale `pending_trip_id`, produces a bot that stops replying — and nobody notices until a rider complains. The simulator makes the state visible; the suites make it enforceable.

## Architecture

```
Inbound payload (text / location / image / button tap)
        │
        ├──► CLI simulator ──► renders bot replies as a transcript
        │
        ├──► web emulator ───► handleInboundMessage() ──► flows ──► SSE chat UI
        │
        └──► vitest ────────► assertions on messageLog + real DB state

The CLI simulator and vitest call handleRiderMessage() / handleDriverMessage()
directly. The web emulator goes through the same inbound handler as the real
webhook. sendMessage() is replaced and every payload is captured in messageLog[]
(or in the emulator hub).
```

## Engine — `server/tests/engine.ts`

| Export | Purpose |
|---|---|
| `messageLog` | Every outbound message, in order, with `to`, `msg` (the `OutMessage` spec) and `idx` |
| `setupMockSendMessage()` | Installs the `sendMessage` mock |
| `riderStep(input)` | Feed an input to the rider handler |
| `driverStep(phone, input)` | Feed an input to a specific driver |
| `findButtonId(prefix, toPhone?)` | Last button/list ID matching a prefix, e.g. `findButtonId('accept_quote_')` |
| `messagesTo(phone)` | All messages sent to one number |
| `messagesSince(n)` | Everything after index `n` — for asserting "sent after this action" |
| `lastMessage()` | Most recent message |
| `renderLog()` | Human-readable transcript (text, buttons, lists, locations) |
| `stateOf(phone)` | Current `{ state, role, data }` — **assert on this directly** |
| `truncateAll()` | Wipe all application tables between tests, children before parents |
| `seedDriver(phone, opts)` | Insert a driver at known coordinates. `opts`: `name`, `vehicle`, `lat`, `lng`, `radiusKm`, `approved`, `subscriptionUntil`, `language` |
| `seedRider(phone?, name?)` | Insert a rider |
| `startAsNewRider(phone)` / `startAsNewDriver(phone)` | Drop a phone at the first signup step |
| `riderStepAs(phone, input)` | Rider input for a phone other than the default |
| `findButtonIdSince(prefix, phone, idx)` | Like `findButtonId`, but only after a message index |
| `bodyOf(msg)` | Text body of a captured message |
| `TEST_ADDRESS` | The fixed address the stubbed geocoder returns |

### Input shapes

```ts
{ text: '70' }                              // typed message or button id
{ location: { lat: 12.97, lng: 77.59 } }    // location attachment
{ image: 'kyc-aadhaar-front.jpg' }          // image upload (file from fixtures)
{ text: 'accept_quote_<uuid>' }             // button tap — ids are what the bot sees
```

Button taps are simulated by passing the button **id** as text, because `extractText` returns `id` in preference to `title`. That matches production exactly.

### Asserting on state

Assert the session, not just the messages:

```ts
expect(await stateOf(RIDER_PHONE)).toMatchObject({
  role: 'rider',
  state: 'collecting_quotes',
  data: { pending_trip_id: expect.any(String) },
});
```

## CLI simulator — `npm run sim`

```
npm run sim -- --phone +919999000001 --as rider
npm run sim -- --phone +919999000002 --as driver
```

An interactive REPL:

```
rider> ಆಟೋ
🤖 [0] Bot → Buttons
   Body: Send your pickup location
   Buttons:
     [Send location] → `send_location`

rider> <location 12.97, 77.59>
🤖 [1] Bot (Text)  Body: Now send your destination
   state: awaiting_drop_location

rider> <location 12.98, 77.60>
🤖 [2] Bot → Buttons
   Body: Gandhi Circle → Bus Stand, 1.8 km
   Buttons:
     [Book now] → `book_now`   [Schedule] → `schedule`

rider> book_now
🤖 [3] Bot (Text)  Body: Finding an auto. We'll message you as quotes arrive.
   state: collecting_quotes   trip: open   drivers notified: 4
```

Flags:

| Flag | Effect |
|---|---|
| `--phone` | Which number to impersonate |
| `--as rider \| driver` | Force a role instead of resolving it |
| `--fresh` | Wipe sessions and trips before starting (needs `TEST_SUPABASE_*`; see Testing rules) |
| `--show-state` | Print `{ state, data }` after each turn (default on) |
| `--lang kn \| en` | Render Kannada or English copy |
| `--script <file>` | Replay a scripted list of inputs instead of reading stdin |

`--script` is the bridge between the two tools: a scenario you debugged by hand becomes a test fixture.

## Web emulator - `npm run emu`

A browser WhatsApp look-alike for role-playing several people at once, with no
phone and no Meta account. It starts the normal API server with
`WHATSAPP_EMULATOR=true`:

- **Outbound** messages are captured in memory and shown in the UI instead of
  being sent to Meta (the same `setTransport()` / `setTemplateTransport()`
  seams the tests use).
- **Inbound** messages - typed text, button and list taps, locations, KYC
  images - go through the real `handleInboundMessage` path, so onboarding, role
  routing and every flow behave exactly as in production.
- **One page, many people**: open `http://localhost:3000/emu`, enter a phone, and
  each pane is one instance. Add more users from the bar at the top; every pane
  is a separate phone with its own chat and session. Panes are phone-sized
  (`~390x780`) and wrap into two rows; the board scrolls when they do not fit.
  The URL keeps the set (`/emu?phone=+91...&phone=+91...`), so a reload restores
  the board.

The UI renders every `OutMessage` kind (text, buttons, list, location request,
location, CTA link) and template sends, and a session panel shows the live
`{ state, role, data }`. Location requests get an inline OpenStreetMap picker
(click the map or type coordinates), and the composer's attach panel offers the
same picker plus KYC image upload. Nothing is blocked by Meta's 24-hour window,
because both free-form and template sends are displayed.

Practical notes:

- Stop `npm run dev` first - both listen on `PORT` (3000). The scheduler is off
  in emulator mode.
- History lives in the server process: restarting clears the transcript (not
  the database).
- It refuses to run against the live database. `npm run emu` sets
  `NODE_ENV=test`, so `TEST_SUPABASE_*` from `.env` is used, exactly like the
  suites.
- KYC image uploads need the `kyc` bucket in the local stack; without it the
  driver sees the real "upload failed" message.
- The inline map reuses the admin's Leaflet install. Without `admin/node_modules`
  the map is omitted and the coordinate inputs still work.

### Driving the emulator from an agent

The emulator exposes a small JSON API for agents, and the repo ships an OpenCode
plugin that wraps it (`.opencode/plugins/whatsapp-emulator/`):

| Endpoint | Does |
|---|---|
| `POST /emu/api/turn` | Send one action as a user (`phone` plus `kind`: `text`, `button`, `list`, `location`, `image`) and return `{ role, state, session, replies }` - the bot messages produced by that turn. `/api/inbound` is the same handler. |
| `GET /emu/api/messages?phone=&after=&limit=&thread=&markRead=` | Transcript for one phone, oldest first. Without `after`, the newest events; with it, everything newer than that `seq`. `thread=bot` keeps the bot chat only, `thread=<phone>` keeps that 1:1 conversation only. `markRead=1` clears the unread cursor for the returned direct messages. |
| `GET /emu/api/inbox?phone=` | Unread direct messages per 1:1 thread (`thread`, `unread`, `last`, `at`) - how an agent notices a message it did not cause. |
| `GET /emu/api/state?phone=` | Session (role, state, data) plus the rider/driver record. |
| `GET /emu/api/users` | Seeded riders and drivers - phone numbers to use. |
| `GET /emu/api/trace?phone=` | State trace: every `from -> to` session state across that phone's turns (omit `phone` for all). Diff it against `docs/flows/transitions.json` to see which paths a run covered. |
| `POST /emu/api/peer` | Send a direct message between two people (`from`, `to`, `text`). Each pane shows it in a separate 1:1 thread (with a thread bar to switch conversations) and it never reaches the bot - use it for the chat rider and driver have after a trip shares their numbers. |

```bash
curl -s -X POST localhost:3000/emu/api/turn -H 'content-type: application/json' \
  -d '{"phone":"+919980000001","kind":"text","text":"hi"}'
```

The plugin registers an `emu` tool namespace: `emu_send`, `emu_read`,
`emu_state`, `emu_users`, `emu_audience`, `emu_peer` (a direct message between
two people, never routed to the bot), `emu_inbox` (unread direct messages per
thread), `emu_trace` (the states a phone passed through) and `emu_open` (the
board URL, to watch the conversation in the browser while an agent drives it). The emulator must be
running - `npm run local` starts it - and the tools are then available to any
agent session in this repo.

### Simulated UX runs

Exploratory, agent-driven journeys. Two commands, both advisory:

| Command | Personas | Use it for |
|---|---|---|
| `/ux-test <S#>` | informed - knows the flow docs | the catalog in `whatsapp-ux-test/scenarios.md` (S1-S10), exact edge paths |
| `/ux-run <scenario>` | naive - knows only the marketing | the world simulator: `rider`, `driver`, `paired`, or a beat file from `ux-free-testing/scenarios/` |
| `/ux-triage [IDs]` | UX designer (no user role-play) | diagnose the register: duplicates, root cause, options, sharper Done-when |
| `/fix-ux [IDs]` | implementer | reproduce, failing test, fix, mark the row `in_review` with evidence, rerun the suites |
| `/ux-verify [IDs]` | independent verifier | replay the Repro and judge the Done-when: `resolved` on PASS, back to `open` on FAIL |
| `/ux-cycle [scenario\|IDs]` | the whole loop | baseline, find (if needed), triage, checkpoint for your approval, fix, verify - one batch at a time |

Every command accepts `all` (or no argument) for the whole open set. An issue
moves `open -> in_review -> resolved` (or back to `open`); only `/ux-verify`
resolves it, and `/ux-cycle` is the only command that chains the steps.

The loop is **find -> triage -> fix -> verify**: personas only report what they
experienced, the designer decides what should change, the implementer changes
it, and a fresh agent checks the result.

The pieces live in `.opencode/`:

| Piece | What it is |
|---|---|
| `ux/director` | Primary agent: casts personas, sequences turns, relays rider-driver messages, reconciles the result, prints coverage |
| `ux/rider-new`, `ux/driver-new`, `ux/driver-active` | Naive persona subagents - no access to product source or docs, no state inspection during a run |
| `ux-free-testing` skill | Protocol for naive runs: no-peek rules, journal format, patience budget, beat files |
| `whatsapp-ux-test` skill | The informed scenario catalog and its rules |

Prerequisites: the emulator is up (`npm run local`, or `cd server && npm run emu`),
and the database is seeded (`cd server && npm run seed` - the DB suites truncate
it). One run at a time.

Artifacts go to `docs/reviews/ux-free-runs/<date>/` (an index plus one folder
per persona with `persona.md`, `journal.md`, `findings.md`), so a run is
reviewable after its session is gone. Keepers are folded into the register
`docs/reviews/ux-issues.md`. After a run, check which paths it touched:

```bash
cd server
npm run ux:coverage -- --phone +919980000101 --phone +919990000002   # --verbose, --json, --file trace.json
```

It diffs the emulator state trace against `docs/flows/transitions.json` and
flags transitions that happened but are not documented - usually the bug.

Time-based paths (quote-window expiry, pick deadline) need short thresholds and
a running scheduler:

```bash
cd server
npm run ux:settings -- --quote 1 --pick 1   # local stack only; --reset restores
SCHEDULER_ENABLED=true npm run emu          # scheduler on, so the window expires
```

`ux:settings` refuses to touch anything that is not the local stack. Headless use:
`opencode run --agent ux/director "Run the UX simulation: paired"` from the
repo root. These are advisory UX runs, not a CI gate - correctness invariants
stay in the vitest suites. Run one at a time: they share the emulator and the
database.

## Suites - `server/tests/`

Paths are relative to `server/tests/`. **Flow suites need the dedicated test database** (see Rules) — they import the real backend, not mocks.

### Running them

| Command | Runs | Needs a DB? |
|---|---|---|
| `npm test` | Pure suites only (top-level `*.test.ts`) | No — finishes in under a second |
| `npm run test:flow -- tests/flows/foo.test.ts` | One DB flow file (or a name filter) | Yes |
| `npm run test:flows` | The DB flow suites only | Yes |
| `npm run test:flows:watch` | The flow suites in watch mode | Yes |
| `npm run test:all` | Everything | Yes |

The slow, DB-backed flow suites are opt-in: they are only included when `RUN_DB_TESTS=1` (set by `test:flow`, `test:flows`, `test:flows:watch` and `test:all`). That keeps a routine `npm test` instant. On the local stack the full flow suite takes about a minute; a remote test project is much slower. `RUN_DB_TESTS` is separate from the destructive-test guard — a full run still needs `TEST_SUPABASE_*` (see Rules).

### Hooks and CI

- The pre-commit hook (`.githooks/pre-commit`) runs `npm run check:docs` on every commit. `npm install` in `server/` enables it via the `prepare` script; otherwise run `git config core.hooksPath .githooks` once.
- CI (`.github/workflows/ci.yml`) typechecks both packages and runs `npm test` on every push and pull request. It is the backstop for `git commit --no-verify` and for machines without the hook.

### Pure — no database

| File | Covers |
|---|---|
| `whatsapp.test.ts` | Message labels: every button key exists, no label exceeds the WhatsApp caps, list row totals, lead copy (no unclosed marker, no empty parenthetical), readable address labels, money formatting, the product name |
| `emulator.test.ts` | The web emulator's in-memory hub: per-phone history, replay to a subscriber, the history cap, unsubscribe, and phone normalisation |
| `schedule.test.ts` | IST scheduling maths: 12-hour labels, rolling slots across days, quiet-window dispatch times, unserviceable slots hidden |
| `webhook-signature.test.ts` | `X-Hub-Signature-256` accepted when valid; rejected when missing, tampered, wrong-secret, truncated or empty |
| `webhook-number-guard.test.ts` | A delivery is accepted for the configured `phone_number_id` and when it carries none, and rejected for another number (exact match, not a prefix) |
| `dedupe.test.ts` | Inbound message ids are accepted once, forgotten after the redelivery window, and never dropped when the id is missing |
| `quote-list.test.ts` | The quote list reports the true count and says *showing the cheapest 9* when it cannot show them all |
| `destructive-guard.test.ts` | The test database guard refuses a missing or live URL and needs the explicit opt-in |
| `places.test.ts` | Town, locality and place validation: required name, numeric centre/coordinates, a positive whole radius and snap threshold, whole-number order, both-or-neither locality pin, a locality group id or null; nearest-place selection inside a per-town threshold |
| `places-csv.test.ts` | The town data files: BOM and quoted cells, a quoted newline, five decimals kept, blank vs foreign ids, booleans, duplicate names per group, unknown locality name, outside-circle warning, missing Kannada names, and an export -> import round trip |
| `match-places.test.ts` | Elastic matching for a typed place: normalisation (Kannada marks kept), exact English and Kannada names, a typo, several ranked matches, no match |
| `analytics.test.ts` | Demand aggregation: hotspot counts by place and locality, area-only drops counted per locality, typed-only drops counted as typed, a pinless pickup kept out of the map cells |
| `settings.test.ts` | The launch defaults of the tuned knobs are accepted unchanged (removing knobs must not change the default case), and a zero quote window or negative dispute clock is still refused |
| `driver-app.test.ts` | Driver app sign-in rules: `LOGIN <code>` parsing (case, spaces, exactly six digits), code generation keeps leading zeros, token hashing is stable and one-way, and an expiry is live only until it passes or is revoked |
| `docs.test.ts` | Docs drift guard: states, buttons, admin routes, analytics events and the test-file list all match the code |

### Flows — real database

| File | Covers |
|---|---|
| `flows/onboarding.test.ts` | First contact: language → role, language saved per role, re-prompt on bad input |
| `flows/signup.test.ts` | Rider name + Book button; driver name → vehicle → base → radius → KYC → pending; typed text where a location or image is expected is rejected |
| `flows/lifecycle.test.ts` | Full ride: quotes → assign → OTP → DONE → confirm → rate; the dispute safety net; rating is skippable |
| `flows/ride-end.test.ts` | After the ride: Yes goes straight to the rating (no drop-location ask, no fare check), No disputes and reaches the office, the driver is freed at DONE |
| `flows/quotes-list.test.ts` | Quotes as one list, refreshed; rider picks a row; window close does not auto-assign |
| `flows/expiry.test.ts` | Quote-window expiry, Try again reusing pickup/drop, Change details, reopening |
| `flows/scheduling.test.ts` | Rolling 3-hour slots → exact time; `pickup_at`; leads held back until dispatch |
| `flows/scheduler.test.ts` | One scheduler pass: scheduled dispatch, missed-window recovery, all-send-failure retry, dispute alert |
| `flows/no-cover.test.ts` | No autos cover the pickup: told immediately; Try again / Change details; "Request sent to N nearby drivers" when covered |
| `flows/stale-quote.test.ts` | Quoting a trip that expired or was taken: correct wording, refuses a late amount |
| `flows/lead-template.test.ts` | 24h window: template vs interactive, Kannada locale, body parameters, channel/wamid recorded |
| `flows/gating.test.ts` | Dispatch gating (unapproved / out-of-radius / already on a trip), subscription not gating; idle priority; post-assignment cancel |
| `flows/number-reveal.test.ts` | Reciprocal number reveal on assignment; friendly status word; nothing revealed while collecting |
| `flows/cancel-button.test.ts` | Cancel button on "finding an auto", and it cancels |
| `flows/cancel-reasons.test.ts` | Rider and driver reasons (incl. typed "Other"); re-dispatch when a driver drops out |
| `flows/drop-proof.test.ts` | Typed drop: optional post-ride location ask on Yes **and** No; driver freed at DONE; disputed driver released |
| `flows/address-and-driver-controls.test.ts` | Address labels over raw coordinates; driver cancel/DONE controls; rider told when the driver starts moving |
| `flows/concurrency.test.ts` | **Two riders accept the same driver — exactly one wins, loser sees remaining quotes** |
| `flows/recover.test.ts` | Office recovery: reset clears a stale `pending_trip_id`, the rider can book again, a live trip is untouched |
| `flows/helpline.test.ts` | "help" answers with the number (Kannada too), still answers unset, reachable by both roles, given on a dispute |
| `flows/help-anywhere.test.ts` | "help" works from every state and leaves the trip untouched |
| `flows/office-alerts.test.ts` | Help/dispute reaches the office: once per request, dispute urgent, none when unconfigured, never self-alert |
| `flows/office-notifications.test.ts` | Driver told on verify/approve/reject; rider told what to do next after a completed ride |
| `flows/delete-user.test.ts` | Deleting a rider/driver removes attached data; driver's trips anonymised |
| `flows/admin-capabilities.test.ts` | Office role override both ways, settings validation, dispute resolution |
| `flows/kyc-admin.test.ts` | KYC image validation, office upload of a skipped document, asking the driver to re-send |
| `flows/office-close.test.ts` | Office close messages both parties, resets both sessions, is idempotent; deleting a driver releases a live trip |
| `flows/status-guards.test.ts` | Scheduler expiry is conditional on `open`; a pick after the deadline is refused |
| `flows/book-race.test.ts` | A second booking while one is live answers with the live trip instead of silence |
| `flows/cancel-decline.test.ts` | Declining a cancel returns an assigned rider to the driver card, an open trip to the quote list |
| `flows/late-confirm.test.ts` | A late Yes/No cannot reverse a trip the office already closed |
| `flows/requote.test.ts` | A driver can price a reopened trip again; a live quote still blocks a second one |
| `flows/reset-stale-fields.test.ts` | Reopening clears the previous ride's deadline and evidence; the old deadline cannot expire the reopened trip |
| `flows/retry-guard.test.ts` | Try again only reopens the rider's own expired trip, never a completed or someone else's trip |
| `flows/otp-lockout.test.ts` | Ten wrong codes lock the driver until the office resets the session; the rider is told and a help request opens |
| `flows/otp-valid-through-pickup.test.ts` | The code survives a long pickup and a missing otp row; arrival repeats it to the rider |
| `flows/no-show.test.ts` | A driver who never starts is nudged once after 10 minutes; Find another auto reopens the trip |
| `flows/drop-proof-silence.test.ts` | Skipping or ignoring the drop-location ask on a disputed trip still replies with the dispute message |
| `flows/ratings.test.ts` | A trip's rating counts once per side, and a changed rating replaces the earlier one |
| `flows/flow-error.test.ts` | A flow that throws sends the localized fallback instead of silence |
| `flows/area-matching.test.ts` | Two towns: a driver is only offered trips in his own town, even when both are within radius |
| `flows/approval-town.test.ts` | Approval without a town is refused (400) and the driver stays out of the pool; town set, then approved, and he is dispatched |
| `flows/city-and-landmarks.test.ts` | Rider town step at signup, place pickup (paging forward and back, a typed pickup re-offering the list), a shared pin outside the town re-prompted, a pin in another town offered as a switch, and Not listed recording interest without a trip |
| `flows/place-picker.test.ts` | The picker at both steps: town level vs an area, walking town -> areas -> area -> back, five a page, no Send Location at drop, an empty area still usable at drop (area-only trip), a stale tap refused, recent-first order, a session reset mid-picker, and a did-you-mean Yes/No |
| `flows/driver-app-waiting.test.ts` | The driver app waiting spot through its router: only his town's active places are listed, setting one updates his base but not his radius, and a foreign, hidden or unknown place id is refused |
| `flows/place-names.test.ts` | A lead names places in the driver's language, falls back to the snapshot when a place is hidden, an area-only lead says "(area)" with no distance, and the driver app lists it without a drop pin |
| `flows/rider-menu.test.ts` | The menu is always reachable: a greeting during booking drops the half-built booking, and changing language shows the menu again in the new language |

### Rules

1. **Sequential, not parallel** — suites share one database. `fileParallelism: false`.
2. **`truncateAll()` in `beforeEach` and `afterAll`.** It must wipe **every**
   table with an FK to a wiped table before its parent. `driver_daily`
   references `drivers`, so omitting it makes the `drivers` delete fail and
   every suite errors with `driver_daily_driver_id_fkey`. Add new tables here
   when you add them to the schema.
3. **Assert on state, DB, and messages** — messages alone can pass while the state is wrong.
4. **When fixing a bug, add the test that would have caught it.** Assert the specific thing that was broken (e.g. after accepting a quote, `stateOf()` must be `trip_assigned`, and no menu must be sent).
5. **30s timeout** for full-lifecycle tests — they hit the real database.
6. **Never run against a project holding real users.** `truncateAll()` is destructive. Set `TEST_SUPABASE_URL` + `TEST_SUPABASE_SERVICE_ROLE_KEY` to the **local Supabase stack** (`http://127.0.0.1:54321` and its secret key from `supabase status`), or to another throwaway project. Under `NODE_ENV=test` the client uses those and **never** `SUPABASE_URL`. `destructiveGuardError()` refuses when the test URL equals the live URL (ignoring case and trailing slash) or when either is blank. `ALLOW_DESTRUCTIVE_TESTS=true` is a second opt-in, not the guard.
7. **Stop `npm run dev` before `npm test`.** The dev server starts its own 60s scheduler against the same database, so it can dispatch, expire, or open dispute requests for trips a test just created — the classic cause of a suite that passes alone and fails in a full run.

### Local test database — setup

```bash
cd server
supabase start                       # Docker (OrbStack/Docker Desktop) must be running
supabase status                      # prints API URL and keys
docker exec -i supabase_db_server psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/schema.sql
docker exec -i supabase_db_server psql -U postgres -d postgres -v ON_ERROR_STOP=1 < ../scripts/enable-rls.sql
```

Then in `.env`: `TEST_SUPABASE_URL=http://127.0.0.1:54321`, `TEST_SUPABASE_SERVICE_ROLE_KEY=<secret key>`, `ALLOW_DESTRUCTIVE_TESTS=true`. Keep `SUPABASE_URL` on live. Run `supabase stop` when finished.

### Seed data for the dashboard

`npm run seed` (`server/src/dev/seed.ts`) wipes the database and fills it with
a demo town: Dharwad with 6 localities and 35 places (some town level), 9
drivers, 8 riders and 11 finished trips, plus sessions, help requests and town
interest. Some trips start from a place and some from a shared pin, one drop is
an area only and one is typed, so the Analytics views have every kind. Point the
dashboard at the same database to browse it.

It uses the **same destructive guard as the tests** (`assertDestructiveAllowed`),
so it refuses to run unless `TEST_SUPABASE_URL` points at a throwaway database
and `ALLOW_DESTRUCTIVE_TESTS=true` is set. Never run it against live.

### Example

```ts
it('does not auto-assign when the window closes; rider must pick', async () => {
  await setAutoPickCheapest(false);
  await seedDriver(DRIVER_A, { lat: 12.97, lng: 77.59, radiusKm: 5 });
  const tripId = await postTrip();

  await driverStep(DRIVER_A, { text: '70' });
  await closeQuoteWindow((await getTrip(tripId)) as never);

  expect((await getTrip(tripId))?.status).toBe('open');
  expect(await stateOf(RIDER_PHONE)).toMatchObject({ state: 'collecting_quotes' });
});
```

## Not covered

- Real Meta API calls — `sendMessage` is always replaced via `setTransport()`. Webhook signature verification is unit-tested separately.
- **Geocoding** — `setupMockSendMessage()` also installs a stub geocoder returning `TEST_ADDRESS`, so no test depends on a provider. Override with `setGeocoder()` when the address matters.
- Delivery/read receipt simulation — the `statuses` webhook is stubbed by inserting into `lead_dispatches` directly.
- Load testing.
