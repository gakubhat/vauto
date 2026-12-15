# Driver PWA

- Status: proposed
- Created: 2026-12-14
- Related: D-021 (conflicts with Phase 3), D-022, D-023, [launch-readiness](../launch/launch-readiness.md), `docs/flows/driver.md`, `docs/overview.md` (Out of scope: native driver app)

**Goal**: give drivers an optional, installable web app with a jobs map, a distance filter and a one-tap waiting-spot update, signed in through WhatsApp, without changing anything a driver or rider sees on WhatsApp.

**Not in scope**: native store apps (D-022), pricing of any kind (suggested fares, rate card, price hints), live or trip-time location tracking (needs a consent decision first), push notifications (WhatsApp stays the alert channel), in-app payments, a rider app, and quoting inside the app in v1 (see open questions).

**Rules this plan must keep**: one WhatsApp number and role routing (hard rule 1); price is always driver-quoted (rule 2); integer paise (rule 3); no chat relay and no rider phone before assignment (rule 5); pickup and base attached, not typed (rule 8). The app calls the same flow entry points and APIs as WhatsApp. It never reimplements a state transition.

## Steps

### Phase 0 - Foundations
- [x] Choose the URL and build output: `/driver/` on the same origin as the API, built into `server/public/driver` (`driver-app/vite.config.ts`).
- [x] Scaffold `driver-app/` with React and Vite. Manifest only for now; the service worker is deferred (see open questions).
- [x] Kannada and English strings in `driver-app/src/i18n.ts`; a missing key is a TypeScript error.
- [x] Add the driver app to root `AGENTS.md`, `docs/overview.md` and `docs/local-setup.md`; `scripts/build-and-start.sh` builds both UIs.

### Phase 1 - WhatsApp sign-in
- [x] Schema in `server/supabase/schema.sql`: `driver_login_codes` (hashed code, hashed poll secret, driver id claimed by the WhatsApp message, `expires_at` five minutes out, `used_at`) and `driver_app_sessions` (hashed token, driver id, `expires_at` 30 days out, `revoked_at`). Added to `scripts/enable-rls.sql` and to `truncateAll()`.
- [x] Applied the schema delta to the live database (migration `driver_app_login`), RLS enabled and verified.
- [x] Webhook: `LOGIN <code>` is caught before role resolution (`server/src/routes/webhook.ts`). Only approved drivers can claim a code. Anyone else gets a plain reply. The message never touches the conversation session or the menu.
- [x] Web page: `driver-app/src/Login.tsx` shows the code and a `wa.me` link, polls until it is claimed, and the server sets an httpOnly `driver_session` cookie. Log out revokes the session.
- [x] Pure tests (`server/tests/driver-app.test.ts`): parsing, code format, hashing, expiry/revocation.
- [ ] DB flow tests: expired code, reused code, unknown number, rider number, session does not survive revoke (needs the local stack).

### Phase 2 - Jobs map and filter (read only)
- [ ] API `GET /api/driver-app/jobs`: open trips this driver was offered (from `lead_dispatches`), with distance from the driver's base and a radius filter. Pickup is shown as a distance and an area, never raw coordinates (TODO: quote and pickup copy). No rider phone, ever.
- [ ] Map view with the pickup, the driver's base and a radius circle. Tiles: see open questions.
- [ ] Distance filter (for example 1, 2, 3 km) that matches the matching radius rules (D-007).
- [ ] Tests on the server: only offered trips are listed, filters are applied, a closed trip disappears.

### Phase 3 - Waiting spot update (blocked on a decision)
- [ ] Blocked: D-021 removed driver-initiated base changes so the office owns the base. This phase needs a new decision that supersedes D-021 for the app, with a stated rule (for example: a base change from the app needs a pin inside the driver's town, is logged as an event, and the office can see the history). Do not start until it is recorded.
- [ ] API `PATCH /api/driver-app/base`: writes the base through the same validation as the WhatsApp location step, including the town check (D-007, D-009). Typed or out-of-town points are rejected.
- [ ] Use the browser's geolocation with permission. The driver confirms the point before saving. Show the current base on the map.
- [ ] Tests first: out-of-town point rejected, valid point updates the base, and the next dispatch uses the new base. Add a `driver_base_updated` event.

### Phase 4 - Dropped here (drop pin from the driver's phone)
- [ ] On DONE, the app offers "Dropped here" with the phone's GPS point for the driver to confirm. Store it as the trip's drop point only if the rider gave no pin, and record `drop_source = 'driver'`. Never overwrite a rider's pin or a disputed drop (`overview.md`, Location).
- [ ] Tests first: a rider pin is never replaced, a disputed trip is not changed, and the source is recorded.
- [ ] Update the drop-location rules in `docs/overview.md` and `docs/flows/driver.md` in the same change.

### Phase 5 - Links from WhatsApp
- [ ] Lead messages and the lead template get a link button ("See on map"). The link carries the trip id as a short token that the server checks against the signed-in driver. Keep the label within 20 characters (`server/tests/whatsapp.test.ts` guards it).
- [ ] If the lead template changes, check whether Meta needs to re-approve it before the change goes live.

### Phase 6 - Docs and cleanup
- [ ] Update `docs/overview.md` (out-of-scope list, Location, Analytics events), `docs/flows/driver.md`, `docs/status.md` and `docs/testing.md`.
- [ ] Record the decisions made during the build in `docs/decisions.md`.
- [ ] Delete this plan and its index row once everything above is done.

## Open questions
- **Quote inside the app in v1?** Recommended no. Quoting stays on WhatsApp so there is one quote path and no double-quote risk. The app can open the WhatsApp quote flow instead.
- **Map tiles.** OpenStreetMap tiles are free but have a usage policy that must be followed. Google Maps costs money per load. Choose before Phase 2.
- **Path.** `/driver/` on the same origin, or a subdomain? The same origin avoids CORS and cookie issues.
- **Shared phones.** Cheap phones may be shared in a household or stand. Session length and an obvious log-out need a decision.
- **Drop source field.** Confirm whether `drop_source` is a new column or lives in `events` only.
- **Waiting-spot changes vs D-021.** Should the app let a driver move his own base, or only ask the office? This is the main product question for Phase 3.
- **Consent for tracking** is not in this plan. Trip-time location needs its own consent plan first (see the earlier discussion of DPDP and the notice in Kannada).

## Log
- 2026-12-14: Plan created from the discussion. PWA chosen over native (D-022), React chosen to match the admin, WhatsApp code login proposed (D-023). Phase 3 conflicts with D-021 and is blocked until a decision is recorded. Nothing built yet.
