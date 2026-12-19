# Status - known gaps and open decisions

Current state of the project. Update a row when it changes; do not let it drift.
Scheduled-trip gaps live in `TODO.md`; the reasoning behind a state lives in
`docs/decisions.md`.

| Item | Status |
|---|---|
| **RLS** | Enabled on **all application tables** (no policies): 23 as of 2026-12-16 (towns, localities, places, town interest, the driver-app tables). Add new tables to `scripts/enable-rls.sql` |
| Webhook signature | `X-Hub-Signature-256` verified on every POST; forged requests get 401. Needs `WHATSAPP_APP_SECRET` |
| **Staging environment** | Own Fly app `vauto-staging`, own Supabase project `vauto-staging` and the **VAuto Dev** Meta app on `+91 89517 66561` (D-036). `npm run deploy:staging` / `npm run deploy:prod`. Deployed (`vauto-staging.fly.dev`), webhook verified and `messages` subscribed. **Real inbound is 401 until `WHATSAPP_APP_SECRET` is replaced** with the VAuto Dev app secret, both in `.env` and on Fly |
| Per-staffer admin logins | Still one `ADMIN_PHONE` + password, one 12h JWT. No audit trail of *which* staffer acted |
| Admin on a phone | Mobile layout, camera upload and in-browser photo compression are built. Checked at a 390px viewport in the desktop browser on 2026-12-19 (the town page's localities and places tables now use the mobile-cards layout; no horizontal overflow). Still not tried on a real Android phone. iPhone untested |
| Driver app (PWA) | Sign-in through WhatsApp is built (server + `driver-app/`), and the two new tables (`driver_login_codes`, `driver_app_sessions`) are live with RLS on. Waiting-spot update is built (driver app, from the office's places); the jobs map exists and a drop pin is not built |
| **`office_alert` template** | Office alerts are still free-form. A rejected alert is now recorded (`alerted_at` stays null, `alert_attempts` counts), retried by the scheduler, and flagged as "not alerted" in the dashboard. A registered template would still be the only way to deliver outside the 24h window |
| Admin credentials are still the `.env.example` placeholders | Change before any deployment |
| Kannada copy needs review by a native speaker | Includes the newer `office_cancelled`, `office_expired`, `office_completed`, `office_closed_driver`, `flow_error` and `quote_list_body_more` strings |
| Utility **template** messages | Built - `lead_template` and `kyc_approved_template` are configured in Admin → Settings. Both must be registered and approved in Meta |
| **Trial / subscription enforcement** | Deliberately **not enforced**: approved drivers get leads whatever `subscription_until` says. `trial_days`/`trial_min_rides` are stored but never read; approval and seeding write a fixed 30-day reminder expiry |
| **Driver town at approval** | **Fixed (D-028)**: approval refuses without a town, so an approved driver is always in a matching pool. The town is still assigned by hand, and *Seed a driver* still creates an approved driver with none - tracked in `TODO.md` |
| **Scheduled trips** | Three known gaps (scheduler ignoring the switch, past-pickup dispatch, 24h session cleanup) block turning `scheduling_enabled` on; the OTP-expiry gap is fixed (D-024). Tracked in `TODO.md` |
| **Office reopen vs a new booking** | Reopening a trip can still reset a rider who is part-way through a new booking (the DB prevents a clash with another live trip, so the window is narrow) |
| Tap-to-call button (`tel:` / `voice_call`) | Deferred; number reveal used instead |
| `home_lat/home_lng` on riders | Written nowhere now; kept for a possible "book from home" |
| Analytics nightly rollups | Built; `POST /admin/analytics/rollup` to backfill |
