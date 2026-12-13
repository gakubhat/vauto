# Cities and landmarks

- Status: proposed
- Created: 2026-12-13
- Related: [launch-simplification](../launch/launch-simplification.md), [rider flow doc](../../flows/rider.md), [driver flow doc](../../flows/driver.md), [server AGENTS](../../../server/AGENTS.md), TODO.md (Before public launch)

**Goal**: let riders choose a city, show the landmarks for that city, and capture demand for towns not yet launched, while drivers stay in one town.

**Not in scope**: scheduled trips, lead staging, and the flow cuts in [rider-flow-cuts](../rider/rider-flow-cuts.md) and [driver-flow-cuts](../driver/driver-flow-cuts.md), except where this plan names a step that touches them.

## Design (agreed in discussion, not yet a decision entry)

- Drivers belong to one town, set by the office at in-person onboarding.
- Riders choose a city on signup and can change it later. Landmarks are shown for that city.
- A pickup is either a landmark (coordinates set by the office) or a shared pin. A pin must fall inside the city's bounds.
- The city list ends with **Not listed**. Tapping it records interest with no typing. An optional typed town name is stored for planning, and never used for routing.
- The office creates and edits cities (bounds, active flag) and landmarks from the dashboard.

## Steps

- [ ] **C1. Data.** `service_areas` (name, Kannada name, centre and radius or bounds, active flag). `landmarks` (English and Kannada name, coordinates, `area_id`). `area_id` on drivers and trips. Update `server/supabase/schema.sql`, apply the delta to the live database, and enable RLS on new tables in `scripts/enable-rls.sql`.
- [ ] **C2. Rider city step.** Choose city on signup. Remember it on the rider row. Offer **Change city** in the menu.
- [ ] **C3. Landmark pickup.** Paged list of the city's landmarks with a **More places** row, plus **Share my location**. Landmark coordinates satisfy `AGENTS.md` rule 8.
- [ ] **C4. Bounds check.** A shared pin outside the city gets "Your location is outside [city]. Choose again".
- [ ] **C5. Town interest.** `town_interest` table, one row per rider per town, RLS enabled. Dashboard view of towns asked for, with counts. The reply must not promise a launch date.
- [ ] **C6. Admin screens.** Cities and landmarks pages, backed by admin API routes with the logic on the server.
- [ ] **C7. Tests.** Add a second fake area to the test suite so matching is proven to filter by area.

## Constraints

- Riders and drivers stay on one WhatsApp number (`AGENTS.md` rule 1).
- Typed text never affects routing (`AGENTS.md` rule 8).
- Each step updates `docs/overview.md` (data model) and `docs/admin.md` (dashboard), and adds a `docs/decisions.md` entry before it ships.

## Open questions

- Is an area boundary a centre and radius, or a polygon? Radius is simpler; polygon is more accurate at town edges.
- Should the city list show a Kannada name only, or both?

## Log

- 2026-12-13: Drafted from design discussion. No code changed.
