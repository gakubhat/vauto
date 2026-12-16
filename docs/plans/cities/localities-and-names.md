# Localities, town management and bilingual places

- Status: active
- Created: 2026-12-16
- Related: `docs/reviews/ux-issues.md` (UX-031, UX-032, UX-035, UX-036), D-007
  (a town is a centre and a radius), D-009 (a shared pin is checked against the
  town), D-011 (Not listed), `docs/flows/rider.md`, `docs/flows/driver.md`,
  `docs/admin.md`, `docs/overview.md`, `admin/src/AGENTS.md`

**Goal**: a rider picks a place by town, locality or landmark name, and every
message names it in the reader's language. The office runs each town on its
own admin page: localities, landmarks, a map, and CSV export and import.

**Not in scope**: locality boundaries (box or polygon); pricing (the platform
never sets a fare); third-party geocoding as the primary source; native Kannada
review; a driver-side place picker (drivers never pick a pickup or drop); a
feature flag (the app is not open to the public, so the new picker replaces the
old one in one change).

## Decisions

| # | Decision |
|---|---|
| D1 | Schema is rebuilt from `schema.sql` (drop and recreate). The product is not live and loss of local/dev data is acceptable; no migrations. |
| D2 | A locality is a named label with an optional centre pin. No boundary. |
| D3 | A landmark is a town-level place (`locality_id` null) or local to one locality. Duplicate names are allowed across the two. |
| D4 | The rider's place list shows 5 places a page; one list is on screen at a time. |
| D5 | Pickup needs coordinates. A drop may be a locality alone ("area only"). |
| D6 | Send Location is removed from the drop step. |
| D7 | Recent-first ordering applies to riders only, derived from their last trips. |
| D8 | A typed place is matched: an exact match is still confirmed, and the confirmation shows the name in the rider's language. Never silently overridden. |
| D9 | The nearest-landmark threshold for a shared-pin label is a per-town setting (default 1 km). |
| D10 | Export writes one CSV per file, each with its own download. `id` is the first column; the office keeps it on re-import. One shared `README.txt` covers the templates and export. |
| D11 | Import matches a place's locality by **name**, inside the town, after localities are applied in the same upload. |
| D12 | A place that trips reference is **hidden**, not deleted. Places with no trips may be deleted. |
| D13 | Deleting a locality asks for a second confirmation that states how many places will move to the town level. |
| D14 | A coordinate outside the town circle is a **warning**, not an error. The office can enlarge the town circle. |
| D15 | No feature flag. |

## Data model

`service_areas` (existing) - add `place_snap_km` NUMERIC default 1 (the shared-pin
label threshold, per town).

`localities` (new)
- `id` UUID PK
- `area_id` UUID NOT NULL -> `service_areas(id)` ON DELETE CASCADE
- `name` TEXT NOT NULL, `name_kn` TEXT NULL
- `centre_lat`, `centre_lng` DOUBLE NULL - both or neither (check constraint)
- `active` BOOLEAN NOT NULL default true
- `sort_order` INT NOT NULL default 0
- `created_at`, `updated_at` TIMESTAMPTZ
- Unique (`area_id`, lower(`name`))
- Index (`area_id`) WHERE active

`landmarks` (existing) - add
- `locality_id` UUID NULL -> `localities(id)` ON DELETE SET NULL
- `updated_at` TIMESTAMPTZ
- Unique (`area_id`, `locality_id`, lower(`name`))
  (NULLs need `NULLS NOT DISTINCT` on Postgres 15+ so two town-level places with
  the same name are rejected too)
- `active` stays; hiding a place sets it false

`trips` (existing) - add
- `pickup_locality_id`, `drop_locality_id` UUID NULL
- `drop_landmark_id` UUID NULL
- `pickup_text`, `drop_text` already exist: they are the **snapshot** of the
  name the rider chose, written at booking. A lead always renders from the
  snapshot plus the current name when the id is still active.

`riders` - nothing new. Recent places are derived from `trips`.

`schema.sql` is updated in the same change; the drop order lists `localities`
before `service_areas`. RLS is enabled on `localities` and added to
`scripts/enable-rls.sql` (D-002).

## Office admin

### `/cities` - towns list
Add town (existing circle editor), open a town. Nothing else inline.

### `/cities/:id` - town page (replaces `/cities/:id/landmarks`)
One page, five sections, thin React over `api.ts`:

1. **Overview** - name (en/kn), active, `place_snap_km`, the town circle on the
   map.
2. **Localities** - table: name, name_kn, pin set?, places count, active,
   sort order. Add, edit, hide. Delete needs a second confirmation that says how
   many places move to the town level (D13). A **Set pin** action places the
   centre by clicking the map.
3. **Places** - grouped: Town level first, then one group per locality. Each
   row: name, name_kn, group (dropdown to move it), active, sort order, edit,
   and delete (or "hide - used by N trips" when D12 applies). Add by clicking
   the map; the form picks the group.
4. **Map** - the town circle, locality centres (own colour, labelled), every
   place (coloured by group). Filter: All / Town level / one locality. Clicking
   empty map sets the position for a new place or pin.
5. **Data** - Export and Import (below).

Business rules live in the server (`server/src/lib/places.ts`, unit-tested,
following the `landmarkError` pattern). The admin page has no test suite; it is
checked with `npx tsc --noEmit` and a browser walk-through.

### Admin API
Every route is documented in `docs/admin.md` (drift guard), and each has a
matching function in `admin/src/api.ts`:

- `GET/POST /areas/:id/localities`, `PATCH/DELETE /localities/:id`
- `GET /areas/:id/places` (all, with group), `POST` (accepts `locality_id`),
  `PATCH /landmarks/:id` (accepts `locality_id`, `active`), `DELETE /landmarks/:id`
  (returns 409 with the trip count when D12 applies)
- `GET /areas/:id/export?file=towns|localities|places`
- `POST /areas/:id/import` (multipart or JSON, one file per request)
- `GET /areas/:id/templates?file=...` - header-only template and the shared
  README

## CSV: export, template and import

### Files and columns

`town.csv` (one row)
`id,name,name_kn,place_snap_km,active`

`localities.csv`
`id,name,name_kn,centre_lat,centre_lng,active,sort_order`

`places.csv`
`id,name,name_kn,lat,lng,locality,active,sort_order`
- `locality` is the locality **name**, or blank for a town-level place (D11).

Rules for every file:
- UTF-8 **with a byte-order mark** on export, so Excel shows Kannada correctly.
  Import accepts files with or without the mark.
- `id`: blank = new row; a value must exist and belong to this town, or the row
  is refused. Import never deletes a row.
- Booleans: `true`/`false`, `yes`/`no`, `1`/`0`. Anything else is an error.
- Decimal degrees with at least 5 decimals kept on export, so a round trip does
  not move a pin.
- Coordinates outside the town circle: a **warning** on that row (D14).
- Blank `name_kn`: counted in the summary; not an error (see below).

### Validation and summary
- Validation runs on the whole file **before any write**. Any error means
  nothing is written; the response lists every error with its line number.
- Order inside an import: `town` -> `localities` -> `places`. A locality renamed
  in `localities.csv` must use the new name in `places.csv` in the same upload.
- Duplicate names within a group (same locality, or town level) are errors.
- Summary shown after a successful import: rows added, updated, skipped, warnings
  (outside circle), and **places with no Kannada name** (count and list).

### Export and template downloads
- Data section: one link per file (plain `<a download>`), not a loop. A browser
  may block several automatic downloads; the office clicks each one.
- Templates: header-only versions of the three files, plus `README.txt`.
- `README.txt` (shared) covers: the valid values, one worked example row per
  file, the import order, the rule that `id` must not be edited by hand, that
  `locality` is a name, and what a warning means.

## Rider flow

Views are session data, not new states: `place_view` ('town' | 'areas' | 'area'),
`area_id`, `landmark_page`, in `awaiting_pickup_location` and
`awaiting_drop_location`. `transitions.json` changes only for transitions that
are genuinely new.

- **Page size 5**, then `More` (when there are more), `Choose area` (when the
  town has localities), `Share my location` (pickup only), `Cancel booking`.
- **Town view**: town-level places only.
- **Areas list**: active localities, paginated, `Back`.
- **Area view**: that locality's places, `Back to areas`, and
  `Use <locality> (area only)` **at drop only**. An empty locality says "No
  places here" and still offers `Use <locality>` at drop.
- **Pickup** offers Send Location; **drop does not** (D6). The drop body says
  "or type the area name".
- **Pickup never accepts an area alone** ("share your location or pick a
  place").
- **Recent first** (D7): places this rider used in her last few trips, then
  `sort_order`.
- **One list per question.** Never several list messages for one question.
- **Stale taps**: every row id is re-checked when tapped (exists, active, in
  the rider's town). If not: "That place was removed - pick another" and the
  current list is re-sent.
- Row descriptions show the locality, or "Town", so duplicate names read as
  intentional.

## Typed places: elastic matching (D8)

1. Normalise: trim, lowercase, strip punctuation, collapse spaces (Kannada keeps
   its script; no casing).
2. Exact match on `name` or `name_kn` of any active locality or place in the
   town.
3. Otherwise fuzzy: token overlap plus a small edit distance.
4. **One strong match** -> confirm: "Did you mean *X*?" with Yes / No. The name
   shown is the one in the **rider's language** - a Kannada rider who typed
   "jubilee circle" sees "ಜುಬಿಲಿ ಸರ್ಕಲ್ - ಸರಿಯೇ?". Several -> a short list
   (top 3-4). None -> keep the typed text as today.
5. Typed text is never silently replaced.

Pure helper `matchPlaces(query, places)` in `server/src/lib/`, unit-tested. No
new dependency. Latin-to-Kannada transliteration is out of scope; the bilingual
name fields cover the common case.

## Names in the reader's language

- Places are stored by id, and the trip keeps the chosen name as text (the
  snapshot).
- Rendering at send time: `name` / `name_kn` in the recipient's language, falling
  back to the other language, then to the snapshot text.
- A missing Kannada name is visible to the office (import summary) rather than
  silently English.

## Pickup, drop and location rules

- Pickup needs a point: a landmark, or a shared pin.
- Drop may be a landmark (point, Navigate), a locality (area only), or typed
  text.
- **Navigate only for a side with coordinates**, never for an area.
- **Shared pin label**: if a landmark is within `place_snap_km` of the pin, label
  it "near <landmark>, <locality>"; otherwise label it by the town. The label
  says "near", never claims the pin is the landmark. Matching still uses the pin.

## Driver app and lead

- The lead shows the pickup name and the drop name in the driver's language.
- An area-only drop has no distance and no pin: the lead says "To: Kalyan
  Nagar (area)" and shows no distance or Navigate.
- The driver PWA job list and map handle an area-only job (no pin, no distance,
  not plotted).
- The driver never chooses a pickup or drop; no recent-first ordering for
  drivers (D7).

## Analytics

- Hotspot counts stay per landmark and gain a per-locality count, so area-only
  drops are counted.
- Trips with only a typed drop are counted as "typed".

## Steps

Each step ends with its acceptance check. Steps are ordered; S2 and S3 can run
in parallel once S1 is done.

- [ ] **S1. Schema and seed.** Update `schema.sql` (tables, columns, constraints,
      drop order), `scripts/enable-rls.sql`, `server/src/dev/seed.ts` (Dharwad
      localities and their places; a few town-level places).
      *Check*: `npm run seed` runs clean; `docs/overview.md` data model updated;
      `check:docs` passes.
- [ ] **S2. Admin backend.** Locality CRUD, place group move, hide-or-delete rule
      (D12), locality delete confirmation (D13), `places.ts` validation with unit
      tests, routes in `docs/admin.md`, functions in `admin/src/api.ts`.
      *Check*: unit tests for each rule; `tsc` clean in server and admin; routes
      documented.
- [ ] **S3. CSV export, templates and import.** Export with BOM and `id`; template
      and shared README; import with whole-file validation, name-based locality
      matching, id-belongs-to-town check, warnings, summary.
      *Check*: unit tests for the parser (BOM, quoting, booleans, blank ids, bad
      ids, duplicate names, unknown locality name, outside circle); round trip
      export -> import leaves a Dharwad town unchanged.
- [ ] **S4. Town page.** `/cities/:id` with Overview, Localities, Places, Map and
      Data; `/cities/:id/landmarks` redirects.
      *Check*: `tsc` clean; manual walk-through in the browser: add locality, set
      pin, move a place between groups, hide a used place, delete an unused one,
      export, import an edited file.
- [ ] **S5. Rider picker.** Views, paging, `Use <locality>` at drop, drop loses
      Send Location, recent-first sort, stale-tap check, `place_view` kept across
      session resets.
      *Check*: flow tests for each view, paging back and forth, the empty
      locality, a stale tap, and a session reset mid-picker; `whatsapp.test.ts`
      copy and label-cap assertions pass.
- [ ] **S6. Typed matching.** `matchPlaces`, the confirm and did-you-mean branch,
      confirmation in the rider's language.
      *Check*: unit tests (exact, typo, Kannada, no match, several matches); flow
      test: an exact match asks to confirm, a "no" keeps the typed text.
- [ ] **S7. Names and leads.** Render names in the recipient's language with
      fallback; snapshot text on the trip; the area-only lead; driver PWA job
      list and map for area-only jobs.
      *Check*: copy tests for both languages; driver-app test for an area-only job.
- [ ] **S8. Shared-pin label.** Nearest place within `place_snap_km`, "near X"
      label, town fallback.
      *Check*: unit test on distance threshold and per-town value.
- [ ] **S9. Analytics.** Locality counts and the "typed" count.
      *Check*: analytics API test or a unit test on the aggregation.
- [ ] **S10. Docs and drift.** `docs/flows/rider.md` and `driver.md` (new views,
      priority tables, edge cases, button IDs), `docs/admin.md` (routes, the town
      page), `docs/testing.md` (every new test file listed), `docs/overview.md`
      (data model, lifecycle), `docs/status.md`, the UX issues closed through
      `/ux-verify` where they apply (UX-031, UX-032, UX-035, UX-036).
      *Check*: `npm test` and `npm run check:docs` pass.

## Issues this plan closes

- UX-031: drop can be a landmark or a locality, not only typed text.
- UX-036: lead distance is labelled; area-only drops show no misleading distance.
- UX-032 and UX-035 are the copy and contact items; they are checked again
  through the picker and lead changes in S5 and S7.

## Risks

- **Environment**: `.env` `SUPABASE_URL` points at a remote Supabase project that
  already holds rows. D1 says data can be lost, but the schema is applied by hand,
  so confirm which project `SUPABASE_URL` and `TEST_SUPABASE_URL` point at before
  running `schema.sql`. Use the local stack for everything in this plan.
- **Session size**: `place_view` and the page number live in the session data;
  keep the data bag small.
- **Stale lists**: covered by the stale-tap check in S5; without it a rider can
  book a removed place.

## Log

- 2026-12-16: Drafted from the idea of drop areas like hotspots, an optional map
  pin, navigate only for pins, and driver-language names. Simplified to name-only
  localities after deciding a locality cannot be a circle.
- 2026-12-16: Landmarks split into town-level and locality-local; duplicates
  allowed; town places shown first.
- 2026-12-16: Menu settled: 5 places a page, one list at a time, views as session
  data, no Send Location at drop, recent-first for riders, suggest-never-override
  matching.
- 2026-12-16: Admin settled: town page with five sections, optional locality
  centre pin, CSV per file with `id` first, shared README, multiple downloads.
- 2026-12-16: Decisions D1-D15 recorded (rebuild schema allowed; hide-if-used;
  warn outside circle; no feature flag). Review of 17 problems folded into the
  steps above.
