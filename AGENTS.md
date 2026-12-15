# AGENTS.md — V3 Auto Board

> **Read this first.** The single source of truth for conventions and hard
> rules at the top level. Each subtree with its own `AGENTS.md` (listed below)
> carries the detail for that area; product design lives in `docs/`.

## What this is

A WhatsApp-first **lead platform** for auto rickshaw booking in mid-tier
Karnataka towns. A rider posts a trip; nearby drivers reply with **their own
price**; the rider picks one. Payment is rider → driver, offline. Drivers pay a
flat subscription for access to leads.

**This is not an aggregator.** The platform never sets, suggests or collects a
fare, takes no commission, and handles no payment.

Target users are less tech-literate: WhatsApp, not an app; buttons and numbers,
not typed text; **Kannada-first** with an English toggle.

---

## UPDATE THE DOCS WHENEVER THE FLOW CHANGES — REQUIRED

The flow docs are not documentation of last resort; they are the contract. A
change to the bot's behaviour is **not complete** until the docs match. This is
the single most common way this codebase has gone wrong.

Where the change lands:

- **A state, transition or action** → follow the checklist in
  `server/src/state/flows/AGENTS.md`
- **The schema, product rules or lifecycle** → `docs/overview.md` (data model,
  hard rules, lifecycle diagram, analytics)
- **Anything a user sees** → `docs/admin.md` (dashboard), `docs/local-setup.md`
  (WhatsApp setup) or `docs/testing.md` (harness)

`npm test` includes a **docs drift guard** (`server/tests/docs.test.ts`); run it
alone with `npm run check:docs`. A pre-commit hook runs that check on every
commit, and CI runs both typechecks and `npm test` on every push. Do not weaken
a check to make it pass - fix the doc, or the code.

### Always

- **Add a test that would have caught the bug** you just fixed. Assert the
  specific broken behaviour (state after an action, message content, DB status).
- **Run `npm test`** before claiming done. Quote the output. "Should work" is
  not a success claim.
- **UX issues live in `docs/reviews/ux-issues.md`.** When asked to fix UX
  issues, work that register (`/fix-ux`): reproduce first, fix test-first, mark
  a row `in_review` only with evidence, and rerun `npm test` +
  `npm run check:docs`. Only an independent `/ux-verify` moves it to
  `resolved` (or back to `open`).

---

## Work test-first

The state machines are the product and fail silently, so a behaviour change
starts with a failing test:

1. Write it first - a flow test for anything touching a state, message or trip,
   a unit test for a helper.
2. Run it and confirm it fails for the expected reason, not a typo.
3. Implement, re-run until green, and keep the test as the next change's guard.

Exempt: copy/i18n text, docs, and dashboard layout. The admin UI has no test
suite by design - put its logic on the server and test the API there.

---

## Memory - read the trackers, write the trackers

These files are how context survives between sessions. There is no other
memory: read them before you start, update them before you finish.

- **At the start**: `docs/status.md` (current state), `docs/decisions.md`
  (choices already made - do not relitigate them), `TODO.md` (known gaps), and
  the plan for your topic in `docs/plans/<topic>/` if one is in flight. Load one
  topic at a time; do not read the other topic folders.
- **Append to `docs/decisions.md`** whenever you choose between viable options,
  deliberately leave something out, defer it, or reverse an earlier choice - in
  the same change. Never rewrite an old entry; supersede it.
- **Plans are per topic.** Multi-step work gets one file in
  `docs/plans/<topic>/<slug>.md` (for example `docs/plans/cities/`), linked to
  the other plans it depends on and listed in `docs/plans/README.md`. Each plan
  holds its goal, what is out of scope, steps as checkboxes, open questions and
  a log. Use the template in `docs/plans/README.md`.
- **TODO holds gaps that have no plan yet.** When a plan is created for a TODO
  item, link the item to the plan. When the plan is implemented, delete the
  matching TODO items in the same change.
- **A plan ends when it is implemented.** Before deleting it, update every
  relevant doc (flow docs, `docs/overview.md`, `docs/admin.md`,
  `docs/testing.md`, `docs/status.md`), record the decisions in
  `docs/decisions.md`, move anything left over to `TODO.md`, then delete the plan
  file and its index row. Do not leave finished plans in the tree.
- **`docs/status.md` is current state, not history**: update a row when a gap
  opens or closes.
- **`docs/reviews/`** holds one-off analyses. Action their items into decisions
  or `TODO.md`; do not treat them as current guidance.

The format is machine-checked by `server/tests/docs.test.ts`; the content is on
you.

---

## Where to look

| Path | Read when |
|---|---|
| `server/AGENTS.md` | Backend layout, config, schema, RLS, deploy |
| `server/src/state/AGENTS.md` | Sessions, DB access, flow entry points |
| `server/src/state/flows/AGENTS.md` | Changing a state, transition or action |
| `server/src/whatsapp/AGENTS.md` | Messages, templates, i18n, label caps |
| `server/tests/AGENTS.md` | Running tests, the destructive DB guard, the drift guard |
| `admin/src/AGENTS.md` | Dashboard pages and the API client |
| `docs/overview.md` | Product, routing, data model, lifecycle, analytics |
| `docs/trip-lifecycle.md` | Who is notified when, end to end - to explain or judge a trip |
| `docs/flows/rider.md`, `docs/flows/driver.md` | State machine, priority tables, edge cases |
| `docs/flows/transitions.json` | Source of truth for both diagrams |
| `docs/admin.md` | Dashboard pages, API, settings |
| `docs/testing.md` | Simulator CLI and every suite |
| `docs/local-setup.md` | ngrok tunnel, Meta webhook config, debugging |
| `docs/deploy.md` | Fly.io / Docker deployment, secrets, backups, Meta callback |
| `docs/status.md` | Current state: known gaps and open decisions |
| `docs/decisions.md` | Why a choice was made - read before changing a rule |
| `docs/plans/` | In-flight multi-step work, one folder per topic (index, rules and template) |
| `docs/reviews/` | One-off analyses, archived |
| `TODO.md` | Known gaps not yet in a plan: before-launch items and the scheduled-trip items that must be fixed before `scheduling_enabled` goes on |

---

## Hard rules (product-defining)

1. **One WhatsApp number**, role-based routing. Role chosen once at first
   contact and permanent; office can override. **A driver can never book a ride.**
2. **Price is always driver-quoted.** Never compute, anchor or display a price.
3. **Money is integer paise.** No floats, ever.
4. **One active trip per rider and per driver**, enforced by partial unique
   indexes in Postgres — never by application logic alone.
5. **No chat relay.** Phone numbers are revealed to *both* parties on assignment
   (reciprocal), and only then.
6. **No online payments.** Subscription recorded by office after offline cash/QR.
7. **No driver online/offline toggle.** Drivers are always in the matching pool;
   presence is inferred from the driver's own replies (`last_reply_at`), never asked for.
8. **Pickup and a driver's base are attached, not typed.** Both come from
   `location_request_message`'s native Send Location button; matching runs on
   coordinates, so a typed name is rejected and re-prompted. The **destination**
   may be typed (`drop_text`) — the driver reads it and quotes from local
   knowledge — and the missing pin is optionally collected after the ride
   (`awaiting_drop_proof`).

---

## Commands

```bash
cd server
npm run dev              # API on :3000 (tsx watch)
npm run build:all        # build admin, copy to server/public, start (one origin)
npm run deploy           # build + deploy to Fly.io, then verify (see docs/deploy.md)
npm test                 # fast, DB-free suites only (<1s)
npm run test:all         # everything incl. DB flows (needs TEST_SUPABASE_* - see Testing rules)
npm run test:flows       # DB flows only
npm run test:flow -- tests/flows/x.test.ts  # one DB flow file
npm run sim -- --phone +919999000001 --as rider        # interactive REPL
npm run sim -- --script scripts/rider-demo.txt         # scripted replay
npm run sim -- --fresh   # wipe first (needs TEST_SUPABASE_* - see Testing rules)
npm run emu             # browser WhatsApp emulator at /emu (stop npm run dev first)
npm run local           # everything local: Supabase + API/emulator + admin UI
npm run check:whatsapp   # validate the access token
npm run tunnel           # ngrok + print Meta callback URL

git config core.hooksPath .githooks   # enable the pre-commit docs check (npm install does it)

cd ../admin && npm run dev    # dashboard on :5173, proxies /api to :3000
                              # (dev alternative to build:all — not both at once)

cd ../driver-app && npm run dev   # driver PWA on :5174, proxies /api to :3000
                                 # builds into server/public/driver via build:all

node scripts/gen-diagrams.mjs  # regenerate flow diagrams
npm run check:docs             # docs-vs-code drift guard (also runs in npm test)
```

## Conventions

- TypeScript strict, `noImplicitAny`. `npm run build` / `tsc --noEmit` must pass.
- **One concern per file**; ~300 lines of logic is the point to split.
- **Read surrounding code first** and mirror its style and error handling.
- **No comments unless asked** — the only accepted ones explain *why*.
- Flow code emits the abstract `OutMessage` spec and never builds a WhatsApp
  payload. New message shapes go in `whatsapp/spec.ts` + `api.ts`.
- **WhatsApp label caps**: reply buttons 20 chars, list rows 24, section titles
  24. Meta rejects the whole message if a section title is too long, and a
  missing i18n key renders the raw id as the button. `tests/whatsapp.test.ts`
  guards both — it needs no database, so run it freely.
- **One schema file.** `server/supabase/schema.sql` is the single source of
  truth — drop-and-recreate, applied to the live project directly. There are no
  separate migration scripts. If you change the schema, update `schema.sql` and
  apply the delta to the live database; the file and the live schema must match
  column for column. RLS rules: `server/AGENTS.md`.
- **Never commit secrets.** `.env` is gitignored.
