# Mobile admin

- Status: active
- Created: 2026-12-14
- Related: `docs/admin.md` (KYC upload route), `admin/src/AGENTS.md`, [pwa](../driver-app/pwa.md) (not needed for this)

**Goal**: the office can complete a driver's onboarding and upload KYC documents from an Android phone, using the phone camera or gallery, without moving photos to a laptop.

**Not in scope**: iPhone and Safari testing (no device available), per-staff logins (single admin account for now), multi-document upload in one go (one slot at a time, as today), a separate driver-facing or field-staff app, changes to approval rules, and any new KYC rule.

## Steps

### Phase 1 - Check the current phone layout
- [ ] Open the admin on an Android phone (Chrome) through the dev server or the deployed app. Record what breaks on each page: dashboard, drivers list, driver detail, trips list, trip detail.
- [ ] Note the wide tables and fixed widths in `admin/src/style.css` that overflow at 360–414px.

### Phase 2 - Mobile layout
- [ ] Driver list and trip list: under 640px, show each row as a card with the important fields (name, phone, status, town) instead of a wide table. Keep the desktop table at larger widths.
- [ ] Driver list search: a search box at the top of the list, matching name and phone (and town, if the list already has it). Search runs on the server through the existing drivers endpoint so the logic stays out of the browser. Check the endpoint's current query parameters first (`server/src/routes/admin.ts`, `GET /drivers`) and add a `q` parameter if none exists. Add a server test for the matching if the query changes.
- [ ] Driver detail: stack the sections in one column, and make the action buttons full width with touch targets of at least 44px.
- [ ] Navigation: under 640px, move the sidebar to a bottom bar with the main pages (Dashboard, Drivers, Trips, Help, More) and put the rest under More. Above 640px the sidebar stays. Check the current `Layout.tsx` and the nav items first.
- [ ] Check every page at 360px, 414px and 768px width.

### Phase 3 - Camera option and in-browser compression
- [ ] KYC upload UI: two buttons per document slot, **Take photo** (`capture="environment"`) and **Choose from gallery** (no capture attribute). Both keep the existing `accept="image/*"`.
- [ ] Compression helper in `admin/src/api.ts` or a small module beside it: read the file, draw it to a canvas scaled so the longest side is 1600px, export JPEG at quality 0.8. Skip scaling when the photo is already smaller than 1600px and under 1 MB.
- [ ] Convert HEIC or other non-JPEG input to JPEG in the same step, so laptop previews work. If the browser can't decode the file, show a plain message and ask for another photo.
- [ ] Show the file name, size before and after compression, and a progress or "Uploading…" state. Disable the button while an upload runs, so a double tap cannot upload twice.
- [ ] Update the text on the page from "max 5 MB" to the real rule, and keep the server limit (`server/src/routes/admin.ts`, `express.raw` limit) above the compressed size with margin.

### Phase 4 - Verify
- [ ] `npx tsc --noEmit` in `admin/` (the admin has no test suite, and `vite build` does not typecheck).
- [ ] `npm test` in `server/` still passes, since the server route is unchanged.
- [ ] Upload from a real Android phone: a camera photo and a gallery photo, each for a different slot. Check the file appears in the driver's documents and opens from the signed link.
- [ ] Check the photo opens on a laptop after upload.

### Phase 5 - Docs
- [ ] `docs/admin.md`: describe the mobile layout, the two upload options, the compression rule and the size limit. The drift guard checks the route is documented.
- [ ] `docs/status.md`: note that the admin works on Android; iPhone is untested.
- [ ] Record the compression settings in `docs/decisions.md` if they are chosen deliberately (for example, 1600px and quality 0.8).
- [ ] Delete this plan and its index row once done.

## Decisions taken for this plan
- Driver list gets search on mobile (name and phone, server-side).
- One document per slot per upload, as today. No multi-upload.
- Under 640px the navigation is a bottom bar, with the rest under More.

## Open questions
None.

## Log
- 2026-12-14: Plan created. The upload route already exists (`POST /api/admin/drivers/:id/kyc/:slot`), so this plan changes the browser side and layout only.
- 2026-12-14: Plan finalised. Search, one-slot upload and bottom navigation decided. Status set to active.
