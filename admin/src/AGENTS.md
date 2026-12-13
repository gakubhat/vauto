# admin/src/AGENTS.md

The React dashboard: React 19 + Vite, plain react-router.

Parent: `AGENTS.md` at the repo root.

## Layout

| File | Purpose |
|---|---|
| `main.tsx` | Routes: `/`, drivers, riders, trips, help, sessions, recover/:phone, analytics, settings; everything is behind a token in `sessionStorage` |
| `Layout.tsx` | Shell and navigation |
| `api.ts` | **The only data layer.** `fetch('/api/admin/...')` with the Bearer token; a 401 clears the token and reloads. Add new endpoints here |
| `ui.tsx` | Shared components |
| `TripDetail.tsx`, `DriverDetail.tsx`, `RiderDetail.tsx`, `Settings.tsx`, `Help.tsx`, ... | One page per route |

## Rules

- **Never use the anon/publishable key.** Every table has RLS with no policies,
  so it silently returns zero rows. All data comes through the backend
  (service role key), which is why `api.ts` is the only place that talks to the
  network.
- The backend routes live in `server/src/routes/admin.ts`. Every route must be
  documented in `docs/admin.md` - the drift guard fails otherwise.
- Keep pages thin: fetch via `api.ts`, render, no business rules in the browser.

## Dev and build

```bash
npm run dev     # :5173, proxies /api to :3000 (or VITE_API_TARGET)
npm run build   # vite build -> dist/, copied to server/public by build:all
```

Do not run `npm run dev` and `build:all` at the same time.

**There is no test suite, and `vite build` does not typecheck.** Run
`npx tsc --noEmit` after non-trivial changes. Keep decision logic on the server
(covered by the flow tests) and components thin; if a component grows real
branching, extract a pure module and test that.
