# Dev WhatsApp and staging environment

- Status: active
- Created: 2026-12-16
- Related: [launch-readiness](../launch/launch-readiness.md), D-036, D-037

**Goal**: A dev bot on its own WhatsApp number and its own Meta app, so real devices and real people can run the flows before launch without touching the live number or live data.

**Not in scope**: A second code branch (staging builds `main`), load testing, and any change to the live number's display name or templates.

## Steps

- [x] Create the Meta app **VAuto Dev** (`1488193843422089`) under the Vjobs portfolio and publish it - an unpublished app receives no real webhooks
- [x] Fill the app's privacy policy / ToS / data deletion / category so it can be published
- [x] Unsubscribe the Live app (`Vjobs`) from the `VJobs` WABA, so the dev number no longer reaches production
- [x] Create system user `vauto-dev` (assets: VAuto Dev + the `VJobs` WABA only) and a permanent token with `whatsapp_business_messaging` / `whatsapp_business_management`
- [x] Confirm the token can send from `+91 89517 66561`
- [x] Split the envs: `.env` dev, `.env-prod` production (D-037)
- [x] Submit the display name change "VJobs Vendor Contact" → "VAuto Dev" (in review; the old name stays live until it passes)
- [ ] Put the **real** app secret in `.env` - App settings -> Basic -> App secret -> Show (needs the dashboard's password re-entry). The token-tool "app token" value is **not** it; `appsecret_proof` rejects it
- [x] Staging Supabase project `vauto-staging` (`chjdfwzfisfgzvhqqawx`, ap-south-1): applied `supabase/schema.sql` (24 tables, `postgis` + `pg_cron` enabled by the file itself), `scripts/enable-rls.sql` (RLS on, no policies), private `kyc` bucket. `.env` points at it, including `SUPABASE_DB_URL` through the session pooler
- [ ] Deploy staging to Fly (`vauto-staging`, same image, `main`), scheduler enabled only where its own database is
- [x] Configure the dev app's webhook: callback `https://vauto-staging.fly.dev/webhook`, verify token from `.env`, `messages` subscribed (Meta showed "Subscribed"; the Graph API cannot read the WABA subscription back with the system-user token, so confirm in WhatsApp Manager if in doubt)
- [ ] Paste the **real** VAuto Dev app secret into `.env` **and** `fly secrets set -a vauto-staging WHATSAPP_APP_SECRET=...`. Until then staging answers every real Meta POST with 401, because it is still signed with the app's real secret
- [ ] Prove the secret: sign a probe POST to the staging webhook and expect 200, not 401
- [x] Add the `phone_number_id` guard to `server/src/routes/webhook.ts` (test first - `tests/webhook-number-guard.test.ts`): a delivery for another number is logged and ignored, with a 200 so Meta does not retry
- [x] `docs/deploy.md`: an "Environments" section (prod/staging/local table, `deploy:staging` / `deploy:prod`, `.env` vs `.env-prod`) plus the Supabase IPv6/session-pooler note
- [ ] `docs/status.md`: a row for the staging environment

## Open questions

- Display name **"VJobs Vendor Contact" → "VAuto Dev"** was submitted for review on 2026-12-16 and sits "In review" in WhatsApp Manager; the old name stays active until it passes. If Meta rejects it (the name must relate to the business, which is "Vjobs"), the fallbacks are "VAuto" or "Vjobs Auto Dev".
- Four people in Business Settings have access to that number's account. WhatsApp Manager reported **0 messages sent and 0 received** over the last 30 days, so nothing is answering it - but the access list should still be trimmed.
- Webhook on staging (stable, testers anywhere) versus ngrok (laptop only). Staging is the plan; ngrok stays for one-off Meta debugging.

## Log

- 2026-12-16: App created, published, unsubscribed the Live app, system user and permanent token created, envs split. Review found that the number was already a Cloud API number in the `VJobs` WABA with approved templates, and that its inbound was reaching production - that is now closed.
- 2026-12-16: Display name change to "VAuto Dev" submitted; "In review" in WhatsApp Manager, old name active until it is decided.
- 2026-12-16: Webhook proven end to end on staging: a message to +91 89517 66561 created a session and the bot replied. One trap found while debugging: assigning only the **WhatsApp account** to the system user is not enough - every send failed with `(#10) Viewer cannot access the provided Paid Message Account`. The system user also needs the WABA's **Messaging account** (Business Settings -> System users -> vauto-dev -> Open Drop-down -> Assign assets -> Messaging accounts -> Linked accounts -> WhatsApp VJobs, full access). Inbound arrived fine throughout; only the reply failed.
