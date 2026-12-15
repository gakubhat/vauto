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
- [x] Driver list and trip list: under 640px, show each row as a card with the important fields (name, phone, status, town) instead of a wide table. Keep the desktop table at larger widths. (`table.mobile-cards` with `data-label` cells in `Drivers.tsx` and `Trips.tsx`)
- [x] Driver list search: already built before this plan - `Drivers.tsx` sends `q`, and `GET /admin/drivers` matches `name`, `phone` and `vehicle_no` with `ilike`. The search input now grows to the full row width on a phone.
- [x] Driver detail: stack the sections in one column, and make the action buttons full width with touch targets of at least 44px. (44px minimum on buttons, inputs, selects and file buttons under 640px)
- [x] Navigation: under 640px, move the sidebar to a bottom bar with the main pages (Dashboard, Drivers, Trips, Help, More) and put the rest under More. Above 640px the sidebar stays. (`Layout.tsx` `nav-more` + `style.css`)
- [ ] Check every page at 360px, 414px and 768px width. (needs a real phone or the browser devtools)

### Phase 3 - Camera option and in-browser compression
- [x] KYC upload UI: two buttons per document slot, **Take photo** (`capture="environment"`) and **Choose from gallery** (no capture attribute). Both keep the existing `accept="image/*"`.
- [x] Compression helper in `admin/src/api.ts`: `compressImage()` draws the file to a canvas scaled so the longest side is 1600px and exports JPEG at quality 0.8.
- [x] Non-JPEG input (HEIC where the browser can decode it) becomes JPEG in the same step, so laptop previews work. If the browser can't decode the file, a plain message asks for another photo.
- [x] Show an "Uploading…" state per slot and disable the buttons while an upload runs, so a double tap cannot upload twice.
- [x] Update the text on the page: it no longer claims a 5 MB limit. The server limit (6 MB, `express.raw`) stays well above the compressed size.

### Phase 4 - Verify
- [x] `npx tsc --noEmit` in `admin/` - passes.
- [x] `npm run build` in `admin/` - passes.
- [x] `npm test` in `server/` - 90 tests pass, since the server route is unchanged.
- [ ] Upload from a real Android phone: a camera photo and a gallery photo, each for a different slot. Check the file appears in the driver's documents and opens from the signed link.
- [ ] Check the photo opens on a laptop after upload.

### Phase 5 - Docs
- [x] `docs/admin.md`: describe the mobile layout, the two upload options, the compression rule and the size limit.
- [x] `docs/status.md`: note the admin is built for a phone; Android is the target, iPhone is untested, real-device check pending.
- [x] Compression settings (1600px, quality 0.8) are documented in `docs/admin.md`; they are implementation choices, not a product decision, so no decision entry.
- [ ] Delete this plan and its index row once done. (blocked on the real-phone check)

## Decisions taken for this plan
- Driver list gets search on mobile (name and phone, server-side).
- One document per slot per upload, as today. No multi-upload.
- Under 640px the navigation is a bottom bar, with the rest under More.

## Open questions
None.

## Log
- 2026-12-14: Plan created. The upload route already exists (`POST /api/admin/drivers/:id/kyc/:slot`), so this plan changes the browser side and layout only.
- 2026-12-14: Plan finalised. Search, one-slot upload and bottom navigation decided. Status set to active.
- 2026-12-15: Implemented the layout, camera/gallery buttons and compression. Search already existed server-side. Typecheck, admin build and server tests pass. Left open: the real Android phone check.
