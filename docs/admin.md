# Admin Dashboard

Office-facing React app for running the platform. Everything a human must do — approve drivers, record offline payments, tune settings, inspect a stuck conversation — lives here. The bot never asks a driver to do anything the office can do instead.

## Stack and access

React + TypeScript + Vite. Served from `server/public` by the Express server
(copied there by `npm run build:all`; `npm run dev` on :5173 is the dev
alternative), API under `/api/admin`, token in `sessionStorage`, `phone +
password` login.

**Serving the dashboard.** `server/src/index.ts` mounts `server/public` as static
files **after** the API routes, plus an SPA fallback so deep links
(`/recover/:phone`, `/trips/:id`) survive a reload — without it they 404, which
is easy to miss because in-app navigation still works. `/api/*` that matches no
route returns a JSON 404, never HTML, so a typo looks like an API error rather
than a broken page.

**`JWT_SECRET` matters more than it looks.** It is the only thing standing
between the internet and every rider's phone number, every driver's KYC
document and Aadhaar number, and the full message history. The token payload is
just `{ phone }`, so anyone holding the secret can mint a valid admin token and
read or change all of it. It is used in exactly two places —
`jwt.sign` at login and `jwt.verify` on every admin request
(`server/src/routes/admin.ts`) — and for nothing else: not the webhook, not
Supabase, not any rider or driver flow. Generate it random
(`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`);
a memorable value is a public value. Rotating it invalidates every existing
admin session.

**`ADMIN_PASSWORD` is stored and compared in plaintext.** The login check is a
direct `!==` against `.env`, with no hashing and no constant-time compare. That
is a deliberate MVP simplification for a single office login, not an oversight —
moving to an `admins` table with hashed passwords is the documented next step
(see `AGENTS.md` → Known gaps, per-staffer logins). Until then: keep `.env` out
of the repo and do not reuse that password anywhere.

`server/public` is gitignored: a committed build goes stale silently, and the
server cannot tell. If the folder is missing, startup logs:

```
[ADMIN UI] no build at …/server/public - run "npm run build:all" to serve the dashboard
```

Build and run everything with `npm run build:all` (see `docs/local-setup.md`).

| Item | Value |
|---|---|
| Mount | `/api/admin` |
| Auth | `POST /api/admin/login` → JWT; `authenticate` middleware on everything else |
| Credentials | `ADMIN_PHONE` + `ADMIN_PASSWORD` in `.env` (single office login for MVP). The password is **plaintext** and compared directly — see the note below |
| Session token | `JWT_SECRET` signs a 12h token carrying the admin phone. Used only for `/api/admin/*` |
| 401 handling | Clears the token and reloads |

## Pages

| Page | Route | What it shows |
|---|---|---|
| Login | `/login` | Phone + password |
| Dashboard | `/` | Today's numbers, plus counts needing action (pending KYC, disputed trips, waiting help requests, lapsed subscriptions) |
| Drivers | `/drivers` | List, search, filter by approval and subscription status |
| Driver Detail | `/drivers/:id` | Everything about one driver — see below |
| Riders | `/riders` | List, search by phone/name |
| Rider Detail | `/riders/:id` | Profile, home location, rating, trip history, active trip |
| Trips | `/trips` | List, filter by status, search by trip number or rider name/phone, paged 100 at a time |
| Trip Detail | `/trips/:id` | Full timeline — see below |
| Help | `/help` | Open help requests, oldest first — phone, waiting time, last messages, **Mark handled**. "Open only" toggle |
| Sessions | `/sessions` | Live `conversation_sessions` — **the state-machine debugger**. Filter, see stuck rows badged, and **Reset** any one of them inline |
| Recover | `/recover/:phone` | Diagnosis for one phone in plain language, plus reset / delete-session. Linked from Sessions and both detail pages |
| Towns | `/cities` | Each town (name, Kannada name, centre, radius, active), and the towns riders asked for that we do not serve yet. **Edit** opens the town's centre and radius on a map - click to move the centre, drag the circle's edge to resize - with the number fields kept in sync for exact entry. **Manage** opens the town page |
| Town page | `/cities/:id` | One town, five sections: **Overview** (names, active, `place_snap_km`, the circle on a map), **Localities** (add/edit/hide/delete; a delete asks twice and states how many places move to town level; *Set pin* takes the next map click), **Places** (grouped town level first, then each locality; move a place with its group dropdown; hide a place used by trips, delete an unused one), **Map** (circle, locality centres, places coloured by group, a filter, click to drop a pin) and **Data** (export, templates, import - one file at a time). `/cities/:id/landmarks` redirects here |
| Analytics | `/analytics` | Funnel (7 days), driver leaderboard and area demand (30 days) |
| Settings | `/settings` | Editable configuration |

Every page that loads data now shows a real **error with a Retry** instead of a permanent
"Loading…", and every card on the Dashboard that represents a queue links to the filtered page.
The top-bar field finds a person by phone and opens **Recover** — the office usually starts with a
phone number from a call.

### Driver Detail — the main control surface

| Section | Contents | Actions |
|---|---|---|
| Identity | Name, auto number, Aadhaar number, auto-verified flag, language | Edit any; *Mark verified* stamps `vehicle_verified_at` |
| Coverage | Base location (map link + coords), radius | Edit base location, change radius |
| KYC | Aadhaar front/back, driving licence, selfie, submitted date | **Approve / Reject / Suspend** (approve needs a town set first); **upload** a document the driver skipped; **ask the driver** to send them over WhatsApp |
| Subscription | `subscription_until`, trial end, payment history | **Set expiry date**, record offline payment (amount + cash/QR) |
| Stats | Leads sent / read, quotes sent, quotes won, median response time, cancels, completion rate, rating, quoted vs paid | — |
| Trips | Trip history, active trip | Open a trip |
| Role | Current role | **Override role** both ways, or clear it. Pinned in `role_overrides`, so it survives the 24h session cleanup |

**Seeding a driver** (the cold-start path) is a *Create driver* form here: phone, name, vehicle, base location, radius → inserted with `approval_status = 'approved'`. The driver never signs up and never has to agree to anything. Their first WhatsApp message simply resolves their role from the `drivers` table. The form does not collect a town: set **Town** on the detail page, or the driver sits in no matching pool (D-028).

**If a driver skipped a document** at signup, the KYC panel lets the office **upload** the missing Aadhaar front/back, driving licence or selfie (stored in the private bucket, ≤6 MB), or **ask the driver** to send it again over WhatsApp. The request only works inside the 24h window — outside it, upload instead or the driver must message first. A re-send never erases a document already on file: the signup write only records the steps that produced an image.

**Uploading from a phone.** Each document slot has two buttons: **Take photo**
(opens the camera) and **Gallery** (opens the photo picker). The browser shrinks
the photo to a 1600px longest side and re-encodes it as JPEG at quality 0.8
before sending, so a full-size camera picture fits well under the server limit.
A format the browser cannot decode (HEIC outside Apple browsers) shows a plain
message instead of a failed upload.

**Mobile layout.** The office console works on a phone. Under 640px wide the
sidebar becomes a bottom bar with Dashboard, Drivers, Trips, Help and a **More**
tray for the rest, the Drivers and Trips lists render as cards instead of
tables, and controls are thumb-sized. Android is the tested target; iPhone is
untested.

**Language** is set per user on both detail pages (ಕನ್ನಡ / English). It is read fresh from the record on every message, so an override takes effect on that user's next message — no session reset needed. Use it when a user chose the wrong option at signup, or when the office knows their preference. A user can also change it themselves by sending "language".

### Trip Detail — the investigation surface

- Trip number, status, rider, driver, created/closed timestamps
- Pickup and drop as map links (plus the free-text fallback if location was not attached)
- The typed destination text and the captured drop pin are shown side by side, so both survive
- **Dispute location** as a map link, when the rider shared it after answering No
- Distance, scheduled pickup time (if any), quote window close time
- **Quotes received**: driver, amount, status, time — including withdrawn and lapsed
- **Lead dispatches**: every driver offered, distance, sent/delivered/read timestamps
- **Event timeline**: everything from the `events` table in order
- **Message log**: full `bot_messages` transcript for the trip
- Actions: force a status change with an optional **cancel reason** and **resolution note**. Every close goes through one routine: the status is written, the **rider and the driver are both messaged**, and both conversations are reset — a bare row update left the rider stuck in `trip_assigned` (unable to book again) and the driver riding to a pickup that no longer existed. Closing a disputed trip keeps the note (shown on the trip and logged as `dispute_resolved`) and messages the rider that it is resolved exactly once, so they are not left wondering. Re-closing an already-closed trip sends nothing. **Reopen** is not a plain status flip — it resets the trip, clears the old pick deadline, arrival, start and dispute evidence and choice prompt, lapses old quotes and re-dispatches, so a finished trip can never come back `open` with `leads_dispatched` still set, no drivers told, or a stale deadline that expires it again on the next scheduler pass

### Help — the queue that makes "we'll call you" true

Sending **help** (or disputing a trip) opens a row in `help_requests`. The Help
page lists them oldest-first with the phone, how long they have waited, and the
last three messages inline, so the office has context without opening Sessions.

Closing one is the main action; a mistakenly-handled one can be **reopened** (clears `closed_at`).
There is **one open request per phone** — a second "help" is the same person still waiting, not a
new ticket — so the queue cannot be flooded by someone tapping help repeatedly. A dispute escalates
an open help request to urgent rather than being swallowed by it.

`help_requests` is separate from `bot_messages` on purpose: the transcript is
history, this is state the office acts on (`opened_at` → `closed_at`).

### Sessions — why it matters
`docs/flows/rider.md` and `driver.md` are only correct if reality matches them. The Sessions page shows every live session's `phone`, `role`, `state`, `current_trip_id`, `data` JSONB and `updated_at`. When a rider reports "the bot stopped replying", this is the first place to look: a stale `state` or a leftover `pending_trip_id` is visible immediately.

It is also the only page that can **act**: every row has a **Reset**, and the phone links to
`/recover/:phone`. Rows whose state is normally transient (`awaiting_pickup_location`,
`awaiting_drop_location`, `awaiting_trip_confirm`) or untouched for over an hour are badged, so a
stuck conversation stands out without the office knowing the state machine.

### Recover — for less tech-literate users

A stuck session and a broken bot look identical to a rider: they message in and nothing sensible
comes back. The **Recover** panel (on Sessions links, and on both detail pages) exists so the office
can fix that without a deploy.

It answers "what is actually wrong with this person?" in words, then offers the action:

| Shown | Meaning |
|---|---|
| State + age | `awaiting_pickup_location · 3h ago` — a state they should have left |
| Live trip | A trip in `open`/`assigned`/`arrived`/`in_progress`/`disputed` is blocking a new booking |
| Waiting for help | An open `help_requests` row |
| Problems | Plain sentences, e.g. *"Stale pending_trip_id with no matching live trip — cancel and status will misbehave."* |

Two actions, both requiring confirmation:

- **Reset to idle** — keeps the row and the role, wipes `data` and `current_trip_id`. Fixes a stale
  `pending_trip_id` or an unhandled state. This is the common fix.
- **Delete session** — removes the row entirely, so the next message re-resolves the role from
  `riders`/`drivers`. Use when the Rider/Driver choice itself was wrong.

**Neither touches a live trip.** A trip is separate state, closed deliberately in Trip Detail where
the office can see it. So a full recovery from a wedged booking is *two* steps: close the trip, then
reset the session. `tests/flows/recover.test.ts` asserts exactly that — reset alone is not a bypass
for `one_active_trip_per_rider`.

Role override is a corrective action for a wrong role, not a general reset, and it works in
**both** directions: a rider wrongly on the driver flow can be switched to rider and vice versa. The
choice is stored in `role_overrides` and consulted before the tables, because the session row that
would otherwise carry the role is deleted by the 24h cleanup. Pinning the role the user already has
preserves the current conversation state; changing the role starts the new flow at `idle`. *Clear
override* returns the phone to automatic resolution.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/login` | Office login |
| GET | `/me` | Current admin |
| GET | `/stats` | Dashboard counters |
| GET | `/drivers` | List (`?approval=&subscription=&q=&area=`). `area` is a town id, or `unassigned` for drivers with no town |
| POST | `/drivers` | **Seed a driver** |
| GET | `/drivers/:id` | Detail |
| PATCH | `/drivers/:id` | Edit name, vehicle, base location, radius, `preferred_language` (`kannada`\|`english`) |
| POST | `/drivers/:id/approval` | `{ action: approve \| reject \| suspend }`. **Approve requires a town** — 400 with a message while `area_id` is null (D-028) |
| POST | `/drivers/:id/kyc/:slot` | Upload one KYC image (`slot` = `aadhaar_front` \| `aadhaar_back` \| `license` \| `selfie`). Raw body, `Content-Type: image/*`, ≤6 MB (the browser shrinks the photo first) |
| POST | `/drivers/:id/request-kyc` | Ask the driver to re-send documents on WhatsApp (only inside the 24h window) |
| POST | `/drivers/:id/subscription` | `{ paid_amount_paise, paid_via, valid_until }` — records offline cash/QR |
| POST | `/drivers/:id/role` | Office role override (`rider` \| `driver` \| `auto` to clear) |
| GET | `/riders` | List (`?q=&area=`, same `area` values) |
| GET | `/riders/:id` | Detail |
| PATCH | `/riders/:id` | Edit name, home location, `preferred_language` (`kannada`\|`english`) |
| POST | `/riders/:id/role` | Office role override (`rider` \| `driver` \| `auto` to clear) |
| GET | `/trips` | List (`?status=&q=&page=&area=`). `area` filters on the town at booking, so history stays correct after a rider moves |
| GET | `/trips/:id` | Detail — includes quotes, dispatches, events and messages |
| POST | `/trips/:id/status` | `{ status, reason?, resolution_note? }`. Reopening resets and re-dispatches; closing messages the rider **and** the driver and resets both sessions, and a resolved dispute records the note |
| GET | `/events` | Timeline (`?trip_id=`) |
| GET | `/sessions` | Live sessions |
| POST | `/sessions/:phone/reset` | **Recovery.** `{ to: 'idle' \| 'clear' }` — reset the session to idle, or delete it so the role re-resolves. Never touches a live trip |
| GET | `/recover/:phone` | Diagnosis for one phone: session, role, role override, blocking trip, open help, and a plain-language list of problems |
| GET | `/help` | Help requests, open first (`?open=1`) — each with the last 3 messages |
| POST | `/help/:id/close` | Mark a help request handled |
| POST | `/help/:id/reopen` | Re-open a handled request |
| GET | `/messages` | Chat history for a phone (`?phone=`) |
| GET / PUT | `/settings` | Read and edit configuration |
| GET | `/areas` | Towns (active and inactive), each with `place_snap_km` |
| POST | `/areas` | Create a town: `{ name, name_kn?, centre_lat, centre_lng, radius_km, place_snap_km?, active? }` |
| PATCH | `/areas/:id` | Edit a town's name, centre, radius, `place_snap_km` or `active` |
| GET | `/areas/:id/localities` | A town's localities (active and hidden), in display order |
| POST | `/areas/:id/localities` | Add a locality: `{ name, name_kn?, centre_lat?, centre_lng?, active?, sort_order? }` - the pin is both or neither |
| PATCH | `/localities/:id` | Edit a locality (same fields) |
| DELETE | `/localities/:id` | Delete a locality. Its places move to town level (FK `SET NULL`); returns `{ ok, moved_places }` - the page asks a second time with that count |
| GET | `/areas/:id/places` | Every place in the town with its `locality_id` and `trip_count` (the hide-or-delete signal) |
| POST | `/areas/:id/places` | Add a place: `{ name, name_kn?, lat, lng, locality_id?, active?, sort_order? }` |
| PATCH | `/landmarks/:id` | Edit a place, including `locality_id` (move group) and `active` (hide) |
| DELETE | `/landmarks/:id` | Delete an unused place. `409 { error, trip_count }` when trips reference it - hide it instead |
| GET | `/areas/:id/export` | `?file=towns\|localities\|places` - one CSV, id first, UTF-8 with a BOM |
| GET | `/areas/:id/templates` | `?file=towns\|localities\|places\|readme` - a header-only template, or the shared README |
| POST | `/areas/:id/import` | `{ file, csv }` - one file. Validated whole: `400 { error, errors: [{ line, reason }] }` writes nothing. Returns `{ file, added, updated, skipped, warnings, no_kannada }` |
| GET | `/town-interest` | Towns riders asked for that we do not serve, with counts |
| GET | `/analytics/funnel` | Stage-by-stage conversion |
| GET | `/analytics/drivers` | Response-rate leaderboard (each row carries base location, radius and town for the supply map) |
| GET | `/analytics/areas` | Demand cells for the map (`{ cells, hotspot_count, pin_count, landmarks }`). Each cell carries its trips and their raw points; `landmarks` is per-hotspot starts vs unclaimed |
| GET | `/analytics/rollups` | Nightly aggregates (`?days=7`) |
| POST | `/analytics/rollup` | Backfill/re-run a day's rollup (`{ day }`, defaults to today) |

**Maps** use Leaflet with OpenStreetMap tiles - no API key, nothing to sign up for. They are a convenience over the exact number fields, not the source of truth: a town's centre and radius are still just two numbers, and the map writes the same values the fields show. Besides the editable town map and the landmarks page, maps appear read-only on **Driver Detail** (a driver's base and covered radius), **Trip Detail** (pickup, drop and dispute pins) and **Analytics**: drivers with their coverage circles against trip pickups, demand cells as shaded boxes (darker red = a larger share got no quote), hotspot labels with their trip counts, and the selected town's boundary.

**Town scope.** Drivers, Riders, Trips and Analytics share one filter, kept in the URL as `?area=<town id>` (or `?area=unassigned`), so it survives reload and can be pasted to another staffer. The sidebar links carry the current `?area=` too, so the scope follows you from page to page instead of having to be re-picked. "All towns" clears it. The lists with no town column (Sessions, Help) do not have the filter yet.

## Settings (editable, no deploy)

| Setting | Default | Notes |
|---|---|---|
| `quote_window_minutes` | 30 | How long a trip collects quotes before expiring |
| `max_drivers_per_lead` | 25 | Cap on drivers notified per trip |
| `default_radius_km` | 3 | Offered at driver signup |
| `radius_options` | 2, 3, 5, 8 | Signup buttons |
| `fare_check_enabled` | false | Quoted-vs-paid prompt after drop |
| `scheduling_enabled` | false | Off at launch. On: the confirm card offers **Schedule** (future pickups). Keep off until supply can serve them |
| `trial_days` | 30 | Stored, **not read**. Approving or seeding a driver writes a fixed 30-day `subscription_until` as a reminder |
| `trial_min_rides` | 10 | Stored, **not read**. The intended trial rule is calendar **and** completed rides; see the note below |
| `subscription_price_paise` | — | Office reference only; no driver message uses it |
| `renewal_contact` | — | Phone shown to drivers on lapse |
| `helpline` | — | Number a person answers, given out on **help** and everywhere the bot says contact the office. Must not be the WhatsApp number — an API number cannot take calls |
| `office_number` | — | WhatsApp number that receives an alert for every new help request and dispute. Replies from it are logged, not answered. May be the same as `helpline` |
| `kyc_approved_template` | `kyc_approved` | Utility template sent when approving a driver idle >22h (the code's safety buffer inside WhatsApp's 24h window). Must match the name registered in Meta |
| `lead_template` | `new_lead` | Utility template sent as a lead to a driver idle >22h (a two-hour buffer inside WhatsApp's 24h window) |
| `dispute_hours` | 24 | Silence before auto-dispute |
| `scheduled_lead_hours` | 2 | How long before a scheduled pickup the leads go out (the scheduler also looks back this far after an outage) |
| `quiet_hours_start` / `quiet_hours_end` | 22 / 7 | IST hours when scheduled leads are **not** sent. A trip whose lead time falls here is offered the evening before instead |
| `evening_dispatch_hour` | 21 | IST hour a quiet-window trip is actually offered the evening before |
| `scheduled_confirm_minutes` | 90 | If a scheduled trip still has no quote this long before pickup, expire it and warn the rider to arrange a backup |
| `pick_deadline_minutes` | 10 | After the quote window closes with quotes, the rider must pick within this long or the trip expires and frees them to book again |
| `template_leads_per_driver_per_day` | 5 | Max platform-initiated template leads to one driver per day (0 = unlimited). Caps the cost of a dormant driver |

### Two things worth knowing

**Subscription is tracking only, never a gate.** Every approved driver receives
leads and can quote, whatever `subscription_until` says. Approving a self-signup
driver, or seeding one from *Create driver*, writes
`subscription_until = now + 30 days` as a renewal reminder.
`trial_days`/`trial_min_rides` are stored and editable but never read, and a
missing expiry is harmless. Use the Subscription column and the
*Offline payment* action to track who is due; do not expect the bot to pause
anyone. See `AGENTS.md` → Known gaps.

**KYC images are served as signed URLs** (1 hour), because the `kyc` bucket is
private — a public URL always returns `400`. The upload stores the object
**path**, not a URL; `signedUrl()` signs it on read. An expired link shows
*"could not load. Reload the page for a fresh link."* Use
`cd server && npm run check:kyc` to prove the whole path works.

**A failed KYC upload is reported, not swallowed.** `downloadAndUpload()` checks
the media type and a 5 MB ceiling, and returns an explicit error. On failure the
driver gets *"that photo did not come through — please send it again, or tap
Skip"* instead of a silent re-prompt. The reason is logged as
`[KYC UPLOAD FAILED]`. Without this a driver could retry forever, never be
approved, and never see a lead.

**Approve/Reject is hidden once a driver is approved** — re-approving silently
resets the 30-day subscription reminder, so only *Suspend* is offered. Deletion appears only when
`ALLOW_ADMIN_DELETE=true`, and the server rejects the request regardless of the UI.

**Deleting a driver removes what he owns, not the riders' history.** Trips he
drove are detached (`driver_id` → `NULL`), while quotes, lead dispatches,
subscriptions, daily stats and his KYC files are removed. The code deletes those
rows explicitly rather than relying on FK cascades, so deletion also works on a
rebuilt database where `driver_daily` is still `NO ACTION`.

A **live trip is released before the driver goes**: an assigned or arrived ride
is reopened and re-dispatched to the other drivers, and one already `in_progress`
is cancelled with the rider told. Detaching alone used to leave `assigned` with
`driver_id = NULL`, which blocks the rider on `one_active_trip_per_rider` forever
and can never be advanced by anyone.

## Not in the admin for MVP

- No payment gateway UI — subscription is recorded after offline cash/QR, nothing more
- No driver self-service billing portal
- No multi-role/permission model — one office login
