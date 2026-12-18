# Decisions

Append-only record of engineering and product decisions: the ones that are not
obvious from the code, plus the deliberate non-decisions and reversals that
otherwise get relitigated. Current state lives in `docs/status.md`; the backlog
is `TODO.md`; in-flight work is `docs/plans/`.

## Rules

- **Append, never rewrite.** A changed decision gets a new entry that says it
  supersedes the old one; the old entry's status becomes `superseded`.
- One entry per decision, written in the same change that makes it.
- Write one when you: choose between viable options, deliberately do *not* do
  something, defer something, reverse an earlier choice, or change a flow,
  schema or product rule.
- IDs are sequential (`D-001`) and never reused. `server/tests/docs.test.ts`
  enforces the format and the numbering.

## Format

    ## D-001 - Short imperative title

    - Status: accepted | proposed | superseded | rejected
    - Date: YYYY-MM-DD

    **Context**: what forced a choice.
    **Decision**: what we chose.
    **Consequences**: what it costs, what it rules out.

## Entries

## D-001 - One schema file, no migrations

- Status: accepted
- Date: unknown (recorded 2026-12-13)

**Context**: A small single-app database, pre-launch, rebuilt from one file.
**Decision**: `server/supabase/schema.sql` is the only schema source -
drop-and-recreate, applied directly to the live project. No migration scripts.
**Consequences**: The file and the live database must match column for column
by hand, and there is no migration history. Every schema change updates the
file and applies the delta live.

## D-002 - RLS on with no policies, service role only

- Status: accepted
- Date: unknown (recorded 2026-12-13)

**Context**: All data access goes through the backend; there is no client-side
data layer.
**Decision**: Enable RLS on every application table with no policies. The
backend uses the service role key, which bypasses RLS.
**Consequences**: Anon/publishable keys get zero rows, so new client code that
uses them fails silently. New tables must be added to `scripts/enable-rls.sql`.
A leaked service role key is still catastrophic.

## D-003 - Docs are the contract, guarded by tests

- Status: accepted
- Date: unknown (recorded 2026-12-13)

**Context**: Flow docs drifted from the code repeatedly.
**Decision**: Docs are part of "done", and `server/tests/docs.test.ts` fails the
build on drift instead of relying on review.
**Consequences**: A state change means editing `transitions.json`, the states
table, the priority tables and the button table. Checks are never weakened to
make them pass.

## D-004 - Progressive disclosure for agent docs

- Status: accepted
- Date: 2026-12-13

**Context**: The root `AGENTS.md` was loaded into every conversation and
duplicated content from `docs/`.
**Decision**: Keep the root short. Subtree detail lives in a per-directory
`AGENTS.md`, linked from its nearest parent.
**Consequences**: `docs.test.ts` fails when a directory doc is unlinked or a
link points at a deleted file.

## D-005 - Pre-commit and CI enforce the checks

- Status: accepted
- Date: 2026-12-13

**Context**: Agents and people forget checks, and can bypass them.
**Decision**: `.githooks/pre-commit` runs `check:docs`; CI typechecks both
packages and runs `npm test` on every push and pull request.
**Consequences**: `npm install` enables the hook via `core.hooksPath`.
`git commit --no-verify` is still possible, so CI is the real backstop.

## D-006 - Test-first for behaviour changes

- Status: accepted
- Date: 2026-12-13

**Context**: The rider and driver state machines are the product and fail
silently - a stale session key or an unreachable state shows up only when a
user complains. The harness already makes a flow test cheap to write.
**Decision**: A behaviour change starts with a failing test: a flow test for
anything touching a state, message or trip, a unit test for a helper. Copy,
docs and dashboard layout are exempt. The admin UI gets no test suite;
business logic stays on the server and is tested through the API.
**Consequences**: Small changes take longer. Flow tests need the local
Supabase stack. Tests are kept as regression guards, not deleted after going
green.

## D-007 - A town is a centre and a radius

- Status: accepted
- Date: 2026-12-13

**Context**: Multi-town launch needs a boundary for each town: to check a shared pickup pin, and to keep matching inside one town.
**Decision**: `service_areas` stores a centre point and `radius_km`. One SQL helper, `area_at_point`, is shared by the bounds check and matching. A polygon was considered and rejected for now: it is more accurate at the edges but needs a map editor in the dashboard, and the driver area filter already prevents cross-town matching.
**Consequences**: A circle can spill into a neighbouring town; the pin check may accept a pin just outside the real town edge. Both town and driver radius are circles, so the geometry stays simple. A polygon can replace the shape later by changing `area_at_point` only.

## D-008 - Matching filters by town first

- Status: accepted
- Date: 2026-12-13

**Context**: A driver only serves his own town, but matching was purely radius-based, so a driver in the next town was offered trips whenever he was within range.
**Decision**: `find_nearby_drivers` takes `p_area_id` and adds `AND (p_area_id IS NULL OR d.area_id = p_area_id)` before the radius test. Trips copy the rider's `area_id` at booking. A NULL trip area keeps the old behaviour (single town); a driver with a NULL area is not matched by a towned trip.
**Consequences**: The office must assign every driver a town at onboarding, or he never receives a towned lead. A rider with no town (no towns configured) books exactly as before. The function's argument list changed, so the old overload must be dropped - the schema now drops both signatures first, because `CREATE OR REPLACE` leaves the old one in place.

## D-009 - A shared pin is checked against the rider's town

- Status: accepted
- Date: 2026-12-13

**Context**: A rider could share a pickup outside their town, producing a trip no driver there could reach and a false "No autos cover this area".
**Decision**: On a shared pickup pin, `area_at_point` decides: inside the rider's town, proceed; inside another active town, offer to switch town (keeping the pin); in no town, say "Your location is outside [town]" and ask again. With no towns configured, or no town chosen yet, the pin is accepted (adopting a town when the pin is in one).
**Consequences**: A rider who moved or is travelling is offered the switch rather than rejected. Landmarks are not checked - the office sets them inside the town by construction.

## D-010 - Town is asked at signup only when there is a choice

- Status: accepted
- Date: 2026-12-13

**Context**: The town decides landmarks and matching, so it must be known before booking. But asking it unconditionally adds a step to every signup - including a single-town deployment where there is nothing to choose - and breaks every test that assumes name-then-idle.
**Decision**: After the name: with two or more active towns, show the picker (`awaiting_city`); with exactly one, assign it silently; with none, go straight to idle. A rider without a town is resolved the same way at booking time. **Change city** is always in the menu.
**Consequences**: The signup flow has a new state only when it is useful. `docs/flows/rider.md` must describe the conditional step, and tests of signup in a single-town database are unchanged.

## D-011 - Not listed records interest and does not book

- Status: accepted
- Date: 2026-12-13

**Context**: Riders in towns not yet served should be heard from, but there are no drivers there to serve them.
**Decision**: Tapping **Not listed** writes a `town_interest` row before any typing (so a low-literacy rider is not asked to spell a town to be heard), then offers an optional town name stored for planning only. The rider is returned to idle; no trip is created. Deduping is a guarded insert, because the unique indexes are partial and `ON CONFLICT (columns)` cannot infer a partial index.
**Consequences**: No dead trips in unserved towns. The optional name is never used for routing. The dashboard shows towns asked for with counts, and the reply never promises a launch date.

## D-012 - The rider menu is a list, not buttons

- Status: superseded (by D-044)
- Date: 2026-12-13

**Context**: A WhatsApp reply message holds at most three buttons. The rider menu already had three (Book, Help, Language), and **Change city** makes four.
**Decision**: `riderMenu` / `riderReady` / `riderPostComplete` are list messages with rows Book an auto, Change city, Help, Language. Row ids are `book_auto`, `change_city`, `menu_help`, `menu_language`; the old `help` / `language` text commands still work.
**Consequences**: One more tap to open the list, but the menu can grow. Overlaps `rider-flow-cuts` R5, which removes idle keyword commands - the menu is now the only place these actions must live.

## D-013 - Dispatch is one batch, no staging or warm ranking

- Status: accepted
- Date: 2026-12-13

**Context**: Staged dispatch and warm-first ordering were tuned for dense driver pools. The first town has few drivers, so the second stage almost always fires, and the extra knobs were a cost and noise surface with nothing to balance yet.
**Decision**: Every covering driver is offered a trip at once, capped at `max_drivers_per_lead`, nearest pool shuffled. `lead_stage_size`, `lead_stage_interval_minutes`, `lead_stage_expand_below` and `lead_warm_band_km` are removed. `next_lead_batch_at` is now only set to retry a batch whose sends all failed.
**Consequences**: Fewer settings and a simpler scheduler. A large town will blast every driver at once - staging returns as a plan once driver density is known. The `lead_stage_sent` event is renamed `lead_batch_sent`.

## D-014 - The rider always picks; no auto-pick

- Status: accepted
- Date: 2026-12-13

**Context**: `auto_pick_cheapest` let the office assign the cheapest quote at window close. It contradicts the product rule that the rider chooses, and the simplicity review explicitly says not to auto-assign.
**Decision**: Removed. At window close the rider is shown the list with a pick deadline; if they do not pick, the trip expires.
**Consequences**: No setting can silently assign a driver the rider never saw. A rider who ignores the list loses the trip - the deadline is the cleanup, and Try again reopens it.

## D-015 - Tuned knobs stay until data says otherwise

- Status: accepted
- Date: 2026-12-13

**Context**: `config-and-matching` S1 asked to strip every tuning knob to a fixed default. But nothing has measured the first town, and several knobs are the subject of open TODO items.
**Decision**: Keep `quote_window_minutes`, `pick_deadline_minutes`, `max_drivers_per_lead`, `dispute_hours`, `scheduled_confirm_minutes` and `TRIP_OTP_TTL_SECONDS` as settings with their current defaults, now pinned by `server/tests/settings.test.ts`. The scheduled-trip TODO items depend on the OTP TTL and the scheduler, so those are not removable yet.
**Consequences**: The default case is guarded against accidental change. Revisit each knob when local response data exists - the defaults (30 min window, 30 min pick) are the simplicity review's stated concern.

## D-016 - The ride ends with two questions

- Status: accepted
- Date: 2026-12-13

**Context**: After DONE the rider was asked to confirm, then (if the destination was typed) to share where they got off, then to check the quoted fare against what they paid, then to rate. The simplicity review called this optional data collection on the critical path.
**Decision**: Keep *"Did the driver drop you?"* and the optional rating (with Skip). Remove the post-ride drop-location share (`awaiting_drop_proof`) and the fare check (`awaiting_fare_confirm`), with their templates, i18n and events (`drop_location_captured`, `fare_reported`). A **No** still disputes and alerts the office.
**Consequences**: A typed destination never gets coordinates after the ride - the office reads it in words. `fare_check_enabled` stays a stored setting that nothing reads (like `trial_days`); remove it when the fare question is revisited.

## D-017 - Cancel is final on confirm; the reason is optional afterwards

- Status: accepted
- Date: 2026-12-13

**Context**: Cancelling required picking a reason first, and "Other" required typing one - several steps before a rider who booked by mistake could be free.
**Decision**: `cancel_yes` cancels the trip immediately and notifies the driver. The reason list is then sent as an optional follow-up: a tap stores `cancel_reason`, anything else drops the prompt (the trip stays cancelled). The rider's typed-reason state (`awaiting_cancel_reason_text`) is removed; the driver's reason flow is unchanged, because his trip reopens for the rider and there is no "afterwards".
**Consequences**: The rider is free in one tap. Reason analytics are less complete (some cancellations have no reason), accepted in exchange for a faster exit.

## D-018 - The pick deadline is 10 minutes of silence

- Status: accepted
- Date: 2026-12-13

**Context**: 30 minutes to pick after the window closed was effectively another waiting period, and the simplicity review called it cleanup, not a wait.
**Decision**: `pick_deadline_minutes` defaults to 10. It is stamped when the list is shown (not at window close) and restarted whenever the rider asks for the list again, so it measures silence rather than total time. A new quote cannot restart it - quotes are refused once the window has closed.
**Consequences**: An engaged rider is never cut off; a quiet one is freed after 10 minutes. The default is pinned in `server/tests/settings.test.ts`.

## D-019 - Driver self-signup is a launch flag

- Status: accepted
- Date: 2026-12-13

**Context**: Self-signup walked a driver through name, vehicle, base, radius and three KYC uploads before the office could help. For the first town the office meets drivers in person and has their phone number.
**Decision**: `DRIVER_SELF_SIGNUP` (env, default off). Off: name, vehicle and a base pin are captured, then the driver is told the office will finish setup and call - no radius, no KYC, stays `pending`. On: today's full flow, unchanged.
**Consequences**: One env var switches launch behaviour, like `scheduling_enabled`. The pin is still required, because it is the only town signal for a driver; without it the office has the number but no town. The self-signup tests run only with the flag on.

## D-020 - One way to quote, one way to end a ride

- Status: accepted
- Date: 2026-12-13

**Context**: Quoting had two entry points (Quote button, bare number with a trip-pick list, See trips), and a ride had a separate arrived step and a driver rating of the rider.
**Decision**: The Quote button on a lead is the only way to start a quote; a bare number works only with exactly one open trip. `awaiting_trip_pick` and `see_trips` are removed. Entering the rider's code starts the ride, so the arrived status and the `driver_arrived` event are gone (`arrived_at` is still recorded). The driver no longer rates the rider.
**Consequences**: Fewer states (20 → 17) and no ambiguous trip choice. A wrong code now leaves the trip `assigned`. Rider ratings are no longer collected - nothing read them, and they can be re-added if rider trust becomes a problem.

## D-021 - The office owns a driver's base, radius and cancel reason

- Status: accepted
- Date: 2026-12-13

**Context**: A driver could move his base (confirm a location) and change radius from idle, and could type an "Other" cancel reason.
**Decision**: `awaiting_base_confirm` and the idle `radius_{n}` handler are removed - a location or radius sent while idle is just an unrecognised message. Cancel reasons are tap-only for both roles; the typed-reason state is removed from the driver too.
**Consequences**: The driver cannot accidentally change where he is matched from. Moving base now means calling the office, which is the launch model anyway (D-019).

## D-022 - Driver app is an optional PWA, not a native app

- Status: accepted
- Date: 2026-12-14

**Context**: Drivers want a map of jobs, a distance filter and an easy way to update their waiting spot, which WhatsApp does poorly. Many drivers are not literate or have low-storage phones, and will not install a store app. Riders stay on WhatsApp.
**Decision**: Build the driver app as an installable React PWA on the same backend, reusing the admin's React stack. WhatsApp stays complete and remains the only alert channel. Native apps are deferred.
**Consequences**: No store review or developer account, and updates reach drivers on the next load. No background location and no reliable push on iPhone, so trip-time tracking would need a native app later, and that decision must be revisited then. Screens must be rebuilt if native is chosen later; the API stays the same.

## D-023 - Driver app sign-in uses a WhatsApp code

- Status: proposed
- Date: 2026-12-14

**Context**: The app needs to know which driver is signing in without passwords. Tap-to-login links work like passwords and can be forwarded. Typing a code sent by SMS or WhatsApp is hard for low-literacy drivers.
**Decision**: The web page shows "Login with WhatsApp", which opens a pre-filled `LOGIN <code>` message to the bot. WhatsApp proves the sender's number, the code is single-use and expires in five minutes, and only approved drivers get a 30-day session. The webhook handles `LOGIN` before flow routing.
**Consequences**: Driver sign-in depends on WhatsApp opening correctly on the phone or computer, which needs testing on real Android and iPhone browsers. Some in-app browsers may block the link. The code must never reach the flow engine.

## D-024 - The pickup code lives with the trip, not a timer

- Status: accepted
- Date: 2026-12-14

**Context**: `trip_otps.expires_at` was set to one hour after assignment and pg_cron deleted expired rows, so a long pickup (or a scheduled ride assigned the evening before) lost its code and the driver's correct code was rejected. D-015 kept `TRIP_OTP_TTL_SECONDS` as a setting for this reason.
**Decision**: Supersedes the OTP-TTL part of D-015. The code row is written with `expires_at = 'infinity'` and deleted only when the trip closes (the cleanup job). `TRIP_OTP_TTL_SECONDS` is removed. Verification also falls back to `trips.code_4digit` if the row is missing, so a code is never falsely wrong.
**Consequences**: A scheduled ride can be started. There is no time-based code expiry anymore; a stale code cannot outlive its trip because closing deletes it. The rider can be shown the code again on arrival and on status.

## D-025 - The WhatsApp emulator runs inside the app server

- Status: accepted
- Date: 2026-12-14

**Context**: Testing multi-user flows needed several riders and drivers at once. The CLI simulator is one phone per terminal and the vitest harness has no UI, while a real WhatsApp test needs several phones and a Meta account. The alternative was a separate fake-WhatsApp server the app points at over HTTP.
**Decision**: Add a development-only emulator to the existing Express app (`WHATSAPP_EMULATOR=true`, UI at `/emu`). Outbound sends go through the existing `setTransport()`/`setTemplateTransport()` seams into an in-memory hub read by the browser over SSE; inbound input calls the same `handleInboundMessage` as the webhook. Inbound media gets a matching `setMediaFetcher()` seam. Each browser tab is one phone number, and the UI renders the `OutMessage` spec directly.
**Consequences**: No second process, no signed webhook round-trip, and the emulator exercises the real onboarding, routing and flows. History is in-memory and lost on restart, and the emulator refuses the live database because it writes real sessions and trips. Template sends are shown as text, and delivery receipts do not exist, both accepted for a dev tool.

## D-026 - Agents drive the emulator over HTTP, not MCP

- Status: accepted
- Date: 2026-12-14

**Context**: A coding agent should be able to act as a rider or driver and validate the experience. The options were an MCP server, a custom OpenCode plugin, or plain HTTP endpoints on the emulator that already exists.
**Decision**: Add `POST /emu/api/turn` (one action in, that turn's bot replies and session state out) and `GET /emu/api/messages` to the emulator router, then wrap them in a dependency-free OpenCode plugin at `.opencode/plugins/whatsapp-emulator/` exposing `emu_send`, `emu_read`, `emu_state`, `emu_users` and `emu_open`.
**Consequences**: No extra server or protocol; the same endpoints work from curl, scripts and tests. The plugin is thin and optional - without OpenCode the HTTP API is still usable. The emulator must be running, and replies could interleave if two actors drive the same phone at once.

## D-027 - A message after its trip closed runs as a fresh turn

- Status: accepted
- Date: 2026-12-14

**Context**: When the silence rule marked a trip `unconfirmed`, the rider's session could still sit in `awaiting_completion_confirm`. The next message was answered with a menu and then swallowed, so a rider had to send it twice before a new booking started.
**Decision**: `answerClosedTrip()` resets the session and, unless the trip ended in a terminal state with its own notice (`completed`, `disputed`, `cancelled`, `expired`), runs the same message through `handleRiderMessage()` again.
**Consequences**: A rider can book again with one message. A late Yes/No still cannot reverse the closed trip, because the re-run happens after the reset and the old trip is no longer in the session.

## D-028 - Approving a driver requires a town

- Status: accepted
- Date: 2026-12-15

**Context**: The office approved a new driver whose `area_id` was still null (S9, `docs/reviews/ux-issues.md`, UX-029). Dispatch is scoped to the trip's town, so he was `approved`, the trial was written, and he sat in no matching pool: no lead, no message, and nothing telling the office a town was still needed. The alternatives were warning in the dashboard while approving anyway, or deriving the town from the driver's base pin (a change to the driver-town model).
**Decision**: Approval requires a town. `POST /drivers/:id/approval` with `action: approve` returns 400 until `area_id` is set, and the dashboard says so next to the **Approve** button. A driver still belongs to exactly one town, set by hand on the Coverage panel.
**Consequences**: An approved driver is always matchable, so the office path can no longer silently produce an unmatched driver. The office must set **Town** first, which is one extra step in onboarding. The *Seed a driver* form still inserts `approval_status = 'approved'` with no town - it now says so in the form, and that gap is tracked in `TODO.md`. Deriving the town from the base pin is deliberately left out; it changes the driver-town model and needs its own decision.

## D-029 - Landmark pickup pages both ways and survives a typed reply

- Status: accepted
- Date: 2026-12-15

**Context**: On the last landmark page the rider had no More, no back and no cancel, and typing a place name replaced the whole list with a map picker plus Cancel (`docs/reviews/ux-issues.md`, UX-017/UX-018).
**Decision**: Six places a page (so More/Previous, Share my location and Cancel always fit WhatsApp's ten-row cap), a **Previous places** row on every page after the first, a **Cancel booking** row on every page, and the page clamped to the last one. A typed pickup still gets the explanatory re-prompt, then the landmark list is sent again when the town has places.
**Consequences**: Fewer places per page than before. A rider never has to cancel and start over to pick a saved place, and a stale `landmark_page` cannot show an empty page.

## D-030 - A greeting during booking returns to the menu

- Status: accepted
- Date: 2026-12-15

**Context**: The post-trip copy says "just say Hi", but at the pickup step "hi" was answered with the pickup prompt. It was not a dead end (Cancel worked), but the bot did not do what its own copy promised.
**Decision**: In the booking steps (`awaiting_pickup_location`, `awaiting_drop_location`, `awaiting_trip_confirm`, `awaiting_schedule_slot`, `awaiting_schedule_time`) a greeting ("hi", "hello", "hey", "ನಮಸ್ಕಾರ", "ಹಾಯ್", "ನಮಸ್ತೆ") resets the session and shows the menu.
**Consequences**: A greeting discards the half-built booking (pickup/drop already entered). Live-trip states and signup are deliberately excluded: a trip answers with its status, and signup keeps the text as input.

## D-031 - Yes leads the completion prompt

- Status: accepted
- Date: 2026-12-15

**Context**: The completion prompt put **Report a problem** before **Yes**. The old code comment said positive-action-last was intentional, but the emulator review flagged it: the common action (the ride was fine) was the second button.
**Decision**: Order the buttons **Yes**, then **Report a problem**.
**Consequences**: A rider who had a problem needs one more glance to find the dispute path, but the ordinary confirmation is now the first, most reachable tap. The dispute path itself is unchanged.

## D-032 - The rider's cancel reason prompt leads, and the assigned driver is freed

- Status: accepted
- Date: 2026-12-15

**Context**: After cancelling, the rider got a "Trip cancelled" card with Book again/Help and only then the optional reason prompt, which read as two unrelated flows. The assigned driver was told the rider cancelled but his session stayed in `awaiting_ride_otp`.
**Decision**: Keep D-017's rule that the cancel is final and the reason optional, but send the reason prompt as the confirmation (its rider copy says the trip is cancelled) and let the menu follow once it is answered or ignored. The assigned driver's session is reset to `idle` after the notice.
**Consequences**: The rider no longer gets a separate Book again card; the menu after the prompt carries the same actions. The driver cannot be left half-way through a trip that no longer exists.

## D-033 - A cancelling driver is excluded from the trip's re-dispatch

- Status: accepted
- Date: 2026-12-15

**Context**: A driver who cancelled was immediately offered the same trip again, in the same turn as "Trip cancelled", so a driver who dropped it for a vehicle problem was asked to quote it.
**Decision**: `dispatchLeads` takes `excludeDriverIds`, and the driver-cancel path passes the cancelling driver. The rider's "we are finding another" message carries its own Cancel button instead of being plain text.
**Consequences**: With no other driver in range the trip now expires instead of being handed back to the driver who refused it. The rider has a Cancel button on the newest message, not only on older ones.

## D-034 - Typing `arrived` still announces the driver on the way

- Status: accepted
- Date: 2026-12-15

**Context**: `arrived` is tolerated before "I am on the way" (a hurried driver sends the button id as text), but it moved straight to the OTP prompt. The rider got the arrival notice and never the "started towards you" one.
**Decision**: When `arrived` arrives while the trip is still `assigned`, record the start and `driver_on_way_at` and send the rider the on-the-way notice before asking for the code.
**Consequences**: The tolerance stays, and the rider's view of the trip is complete. The driver's next state is still `awaiting_ride_otp`.

## D-035 - Changing language returns to the rider menu

- Status: accepted
- Date: 2026-12-15

**Context**: Tapping Language → English replied only "Language set." and left the session idle with nothing to tap; a less tech-literate rider had to know to type "hi".
**Decision**: After the acknowledgement, send the rider menu in the language just chosen.
**Consequences**: One extra message after a language change. The menu rows are localized by the same choice, so the reply demonstrates the change.

## D-036 - A second Meta app for dev, sharing the VJobs WABA

- Status: accepted
- Date: 2026-12-16

**Context**: Real-device testing (Kannada copy on a cheap Android, template approval, the 24h window, the driver PWA sign-in) needs a WhatsApp number that is not the live one. The webhook callback is configured **per Meta app**, not per number and not per WABA, so pointing the existing Live app at a dev server would take production down.
**Decision**: Dev runs under its own Meta app, **VAuto Dev** (`1488193843422089`), published, with its own app secret and its own system user (`vauto-dev`) that holds only that app and the `VJobs` WABA. The dev number `+91 89517 66561` stays in the existing `VJobs` WABA (`4098241863799862`) instead of moving to a new one; the Live app's subscription to that WABA was removed, so only VAuto Dev hears it.
**Consequences**: No OTP re-verification, no display-name re-review, and the already-approved `new_lead`/`kyc_approved` templates (kn + en) are reusable, so the dev bot can send real lead templates on day one. A WABA can be heard by several apps, so the isolation rests on the subscription (Live unsubscribed) plus the `phone_number_id` guard still to be added to the webhook - the guard is what makes a misconfiguration loud instead of writing dev traffic into production.

## D-037 - `.env` is dev, `.env-prod` keeps production

- Status: accepted
- Date: 2026-12-16

**Context**: `config.ts` loads one `.env`, and it held the live WhatsApp app, number and Supabase keys. Adding a dev number would have overwritten the only copy of the production credentials.
**Decision**: `.env` now holds the dev app, number and token; `.env-prod` is a straight copy of the production values made before the switch. Both stay gitignored (`.env.*`). `SCHEDULER_ENABLED=false` in `.env` because it still points at the **live** Supabase project.
**Consequences**: A local run now sends as the dev number, so it must not write to production data until the staging Supabase project exists. Anything that needs production (deploy, backup, `fly` commands) has to read `.env-prod` explicitly. Nothing in the code reads `.env-prod` automatically - that is deliberate, so a mistake is visible in the command you typed.

## D-038 - The place picker is session data, not new states

- Status: accepted
- Date: 2026-12-16

**Context**: Pickup and drop each need several views (town level, the area list, one area) plus a "did you mean?" branch for typed input. Modelling each as a state would add a dozen transitions and break every priority table for a change that is really one question with different rows.
**Decision**: Keep `awaiting_pickup_location` and `awaiting_drop_location` and store `place_view`, `area_id` (the locality being browsed) and `landmark_page` in session data. Suggestion replies are button ids (`place_yes_*`, `place_no`, `area_pick_*`) handled inside those two states. `docs/flows/transitions.json` is unchanged. A page is five places; More/Previous, Choose area (or Back), Share my location (pickup only) and Cancel fill the rest of WhatsApp's ten-row list.
**Consequences**: The state machine stays small and the docs only gain view/priority details. The data bag carries the view, so a stale page or area is clamped or falls back to town level rather than showing an empty list, and every tapped place is re-checked against the live list - a place hidden while the list was on screen is refused, never booked.

## D-039 - A place that trips reference is hidden; names render at send time

- Status: accepted
- Date: 2026-12-16

**Context**: Deleting a place an old trip points at would erase the only human name of that trip's pickup. Names are bilingual and the reader (a driver) may prefer the other language than the rider who booked.
**Decision**: Deleting a place that any trip references returns 409 with the count; the office hides it (`active = false`) instead. A trip stores the chosen name as a snapshot (`pickup_text`/`drop_text`) plus the place and locality ids, and a lead renders the current name in the driver's language when the id is still active, falling back to the other language and then to the snapshot. An area-only drop (a locality, no pin) is labelled "(area)" and carries no distance and no Navigate.
**Consequences**: History never depends on a row that can vanish, and the office can rename or hide without rewriting old trips. Two sources of truth for a name (row and snapshot) are deliberate: the row wins while it exists, the snapshot is the floor.

## D-040 - Town data files: one CSV per request, validated whole

- Status: accepted
- Date: 2026-12-16

**Context**: The office needs to bulk-edit localities and places, with Kannada names that Excel only shows correctly with a byte-order mark, and a bad row must not half-apply a file.
**Decision**: One file per request as JSON `{ file, csv }` (no multipart parser). The server validates the entire file before any write, reports every error with its line number, matches a place's locality by name (so localities are imported first), refuses an id that does not belong to the town, warns (does not fail) on a coordinate outside the town circle, and returns a summary with added/updated rows, warnings and places missing a Kannada name. Export is the same columns with `id` first and a BOM.
**Consequences**: No new dependency and an import the admin can show in full. A database error part-way through a file can still leave earlier rows written, because PostgREST gives no multi-statement transaction from the client - the validation covers everything a file can get wrong, and a retry is idempotent because ids are kept.

## D-041 - Staging is its own Supabase project and Fly app, deployed by name

- Status: accepted
- Date: 2026-12-16

**Context**: The dev number needs a webhook host, and `.env` already pointed at the live Supabase project - so a real test ride would have written riders, trips and lead dispatches into production data. Separating by app name only (two Fly apps, one database) would not fix that.
**Decision**: Staging gets its own Supabase project (`vauto-staging`, ap-south-1, schema + RLS + private `kyc` bucket applied from the repo's own files) and its own Fly app (`vauto-staging`, same image and `fly.toml`, secrets set per app). The scheduler runs on staging because it has its own database. Deploys are `npm run deploy:staging` and `npm run deploy:prod`, both thin wrappers over `scripts/deploy.sh --app <name>` so the preflight cannot be skipped by habit.
**Consequences**: Nothing in the repo has to know about environments: the image is identical and Fly secrets carry the difference, so a staging deploy cannot accidentally ship production credentials. The two Supabase projects are billed and paused independently, and a staging bug cannot corrupt live data. The cost is drift - `schema.sql` must be applied to both by hand, which is already the rule for the live project.

## D-042 - The rating prompt offers 1, 3 and 5 stars, and text skips

- Status: accepted
- Date: 2026-12-16

**Context**: A rating is optional after a ride, and a WhatsApp reply message allows at most three buttons. Every UX run re-finds that 2 and 4 are missing, so it needs a decision instead of being rediscovered.
**Decision**: Keep the three star buttons (1, 3, 5) and say in the prompt that tapping a star rates and any message skips. There is no Skip button because it would cost one of the three stars.
**Consequences**: A rider who wants 2 or 4 picks a neighbouring star or skips, so the average is coarse. If ratings ever drive a real decision, replace the buttons with a list (a WhatsApp list holds 10 rows, so all five stars plus Skip fit) rather than widening this one. Do not re-file this as a new issue - it is accepted as is.

## D-043 - A driver sets his waiting spot from the driver app

- Status: accepted
- Date: 2026-12-16

**Context**: D-021 gave a driver's base location to the office, because on WhatsApp a location message was the only way to move it and a driver could do it by accident. The driver PWA (D-022) added a screen where the driver, not the office, is the one who knows where he is waiting - and the office no longer has to take a call to move a pin. The app's plan already listed a waiting-spot update as not built.
**Decision**: The driver app may set the waiting spot from the office's own places (town -> area -> place), via `POST /api/driver-app/waiting-spot`. The place must be active and in the driver's town; the server resolves its coordinates, never trusting a client-sent pin. This supersedes the base-location part of D-021 for the app only: the radius, approval and the WhatsApp flow are unchanged, and the office dashboard can still edit the base.
**Consequences**: A driver can correct a wrong or stale spot himself, and matching uses a place the office mapped rather than a free pin. A driver with no town cannot set one (D-028 already requires a town at approval). Free-pin waiting spots and a drop pin remain unbuilt.

## D-044 - The rider menu is a Book button plus an options list

- Status: accepted
- Date: 2026-12-16

**Context**: D-012 made the whole menu a list when Change city made four actions, but a list shows one "Open menu" button, so every rider pays a tap before the one thing they almost always want: booking. WhatsApp allows three reply buttons, and booking is the only action worth one.
**Decision**: The menu is a two-button message - **Book an auto** / **More**. More opens a short list with Change town, Language and Help. Supersedes D-012.
**Consequences**: Booking is one tap; everything else is at most two. A second button labelled Help was considered and rejected: Help is a real action (it opens a help request and gives the helpline), so a button with that name that merely opened a menu would mislead in an emergency. The Help row still lives inside the options list.

## D-045 - Places and actions stay one list, in two sections

- Status: accepted
- Date: 2026-12-17

**Context**: A 2026-12-17 paired run found the rider's pickup list mixes place rows with Choose area / Share my location / Menu (UX-057). They already sit in their own titled section, with Menu last, and at pickup a mis-tap on Menu only opens the menu - nothing is booked.
**Decision**: Keep one list message with a places section and an actions section instead of sending the actions as a second message. The section titles and the Menu-last order are the separation, and `tests/whatsapp.test.ts` guards that arrangement.
**Consequences**: A hurried rider can still tap an action while scanning places, but at pickup the cost is a dismissed prompt, not a lost trip. If a replay ever shows a real mis-tap on a booked step, split the actions into their own message.

## D-046 - A rider's name is optional; the More menu edits it

- Status: accepted
- Date: 2026-12-17

**Context**: Signup asked every rider for a name, offering the WhatsApp profile name with Yes / Change. A real-device run showed the profile question arriving after the rider had typed a name (UX-062), and the name is a label, never an identifier - the 4-digit code, the auto number and the phone line do the identifying. The driver's name is different: the office needs it for approval, KYC and payouts.
**Decision**: The rider name step is removed. At role selection the WhatsApp profile name is stored when present (nothing is asked), the rider goes straight to the town step or the menu, and **More → My name** edits it later. Drivers keep their signup name question. Supersedes the confirm-first behaviour of UX-062.
**Consequences**: A rider can book without ever giving a name, and `riders.name` may stay null; driver-facing copy falls back to "your rider". The office sees a null name on the rider row. The emulator sends no profile name, so it exercises the empty-name path.

## D-047 - Rider orientation: after "Book an auto", text first

- Status: accepted
- Date: 2026-12-17

**Context**: A first-time rider does not know what the bot will do next (a paired run showed the waiting step and the landmark list both read as dead ends). A short orientation was proposed right after the language choice, as an illustration or video in the rider's language.
**Decision**: Send a one-time text orientation when the rider taps **Book an auto** - not after the language choice, because at that point rider vs driver is unknown and the steps are rider steps. It greets by WhatsApp profile name when there is one, carries the line "Your town's autos are in your WhatsApp", and lists three bold step headings with one or two lines each, in Kannada or English per the rider's choice. No image or video for now: the outbound spec has no media kind, and a video is hard to rewatch on limited data.
**Consequences**: Every new rider sees one extra bubble before the town step or menu. If riders still get stuck, the next step is one annotated image at the pickup step (after media support), not a video.

## D-048 - Kannada copy: spoken Kannada, keep the English word people use

- Status: accepted
- Date: 2026-12-18

**Context**: A review of the Kannada strings found literary words that low-literacy riders may not know (ಗಮ್ಯಸ್ಥಾನ, ವಿನಂತಿ ಕಳುಹಿಸಲಾಗಿದೆ, ಕಛೇರಿ, ಪ್ರದೇಶ, ಲಭ್ಯ). Riders in Dharwad read a mix of Kannada and English, and the technical words they already know come from other apps in English.
**Decision**: Write short spoken Kannada, keep the English loanword when that is what people say (location, pickup, drop, code, cancel, auto, office), prefer active and concrete phrasing, and never assume the person's gender. The rules live in `server/src/whatsapp/AGENTS.md`.
**Consequences**: The copy reads less "official", and a native speaker still reviews it before launch. Pure literary Kannada is rejected as the default, not English.
