# server/AGENTS.md

The Express API: the WhatsApp webhook, the admin API, the scheduler, and (in
production) the built dashboard.

Parent: `AGENTS.md` at the repo root. Product design: `docs/overview.md`.

## Entry points

| File | Purpose |
|---|---|
| `src/index.ts` | Express app. Mounts `/health`, `/webhook`, `/api/admin`, serves the admin build from `public/`, starts the scheduler only in the main process |
| `src/config.ts` | **Every** env var. Add new ones here, never read `process.env` elsewhere |
| `src/scheduler.ts` | One 60s tick: scheduled leads, quote-window expiry, dispute alerts. Exactly one instance may run with `SCHEDULER_ENABLED=true` |
| `src/routes/webhook.ts` | Inbound WhatsApp messages (signature-verified, deduped) |
| `src/routes/admin.ts` | Dashboard API, JWT-auth (914 lines - split by domain if you grow it) |

`config.ts` loads `../.env` relative to the process cwd, so run commands from
`server/`. Missing required vars throw at import.

## Commands (from server/)

```bash
npm run dev          # API on :3000 (tsx watch)
npm run build        # tsc
npm run build:all    # build admin, copy to public/, serve one origin
npm run deploy       # preflight + fly deploy + verify (docs/deploy.md)
npm test             # fast, DB-free suites only
npm run test:all     # everything incl. DB flows (see server/tests/AGENTS.md)
npm run sim          # CLI simulator (docs/testing.md)
npm run emu          # browser WhatsApp emulator at /emu (docs/testing.md)
npm run local        # Supabase + API/emulator + admin UI in one command
npm run check:docs   # docs-vs-code drift guard
npm run check:whatsapp   # validate the access token
npm run tunnel       # ngrok + print the Meta callback URL
```

## Database and schema

- **One schema file**: `supabase/schema.sql` is the single source of truth -
  drop-and-recreate, applied to the live project directly. There are no
  migration scripts. Change it, apply the delta to the live database, and keep
  the file and the live schema matching column for column.
- `supabase/` also holds the local stack config used by the test suites.
- **RLS**: every application table has RLS enabled with **no policies**. The
  backend uses the service role key (BYPASSRLS) and is unaffected; anon and
  authenticated keys get zero rows. A new table needs RLS enabled explicitly -
  add it to `scripts/enable-rls.sql` (repo root) and run it, or its rows are
  world-readable to anyone holding the publishable key.
- A leaked service role key is still catastrophic: it bypasses RLS. Keep `.env`
  out of the repo and out of the client bundle.
- Any new code using the anon/publishable key will silently return zero rows.
  That is intentional, and it looks like "the query is broken". All data access
  goes through the backend with the service role key.

## Deploy

`Dockerfile` (multi-stage), `fly.toml` (never scale to zero), and
`scripts/deploy.sh`; the VPS fallback is `docker-compose.yml` + `deploy/`.
See `docs/deploy.md`. `public/` is build output and is never committed.

## Where to go next

- `server/src/state/AGENTS.md` - sessions, DB access, flow entry points
- `server/src/whatsapp/AGENTS.md` - messages, templates, i18n
- `server/tests/AGENTS.md` - running tests and the destructive DB guard
