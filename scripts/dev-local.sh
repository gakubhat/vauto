#!/usr/bin/env bash
#
# Start everything for local testing against the local Supabase stack:
#
#   1. the local Supabase stack (started only if it is not already running)
#   2. the API server with the WhatsApp emulator enabled (NODE_ENV=test)
#   3. the admin dashboard dev server
#
#   bash scripts/dev-local.sh            # from the repo root
#   cd server && npm run local           # same thing
#   bash scripts/dev-local.sh --seed     # wipe + reseed Dharwad first
#
# Ctrl-C stops both dev servers. The scheduler is off by default so it cannot
# change trips while you test; SCHEDULER_ENABLED=true turns it back on.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-3000}"
ADMIN_PORT="${ADMIN_PORT:-5173}"
SEED=0
for arg in "$@"; do
  [ "$arg" = "--seed" ] && SEED=1
done

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

command -v supabase >/dev/null || { echo "supabase CLI not found" >&2; exit 1; }

port_busy() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }
for port in "$PORT" "$ADMIN_PORT"; do
  if port_busy "$port"; then
    echo "Port $port is already in use - stop that process first (npm run dev / vite)." >&2
    exit 1
  fi
done

env_has() { grep -q "^$1=" "$ROOT/.env" 2>/dev/null || [ -n "${!1:-}" ]; }
if ! env_has TEST_SUPABASE_URL || ! env_has TEST_SUPABASE_SERVICE_ROLE_KEY; then
  echo "TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY are not set." >&2
  echo "Local mode must never fall back to the live database - see docs/testing.md." >&2
  exit 1
fi

say "1/4  Local Supabase"
cd "$ROOT/server"
if supabase status >/dev/null 2>&1; then
  echo "    already running"
else
  supabase start
fi

say "2/4  Seed"
if [ "$SEED" -eq 1 ]; then
  npm run seed
else
  echo "    skipped - pass --seed to wipe and reseed Dharwad"
fi

say "3/4  API + WhatsApp emulator on :$PORT"
NODE_ENV=test WHATSAPP_EMULATOR=true SCHEDULER_ENABLED="${SCHEDULER_ENABLED:-false}" PORT="$PORT" \
  ./node_modules/.bin/tsx watch src/index.ts &
SERVER_PID=$!

say "4/4  Admin dashboard on :$ADMIN_PORT"
( cd "$ROOT/admin" && VITE_API_TARGET="http://localhost:$PORT" exec ./node_modules/.bin/vite --port "$ADMIN_PORT" --strictPort ) &
ADMIN_PID=$!

cleanup() {
  trap - EXIT INT TERM
  kill "$SERVER_PID" "$ADMIN_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

cat <<EOF

  Admin:    http://localhost:$ADMIN_PORT
  Emulator: http://localhost:$PORT/emu
  API:      http://localhost:$PORT

  Ctrl-C stops everything.
EOF

# Stop the whole script if either dev server dies (bash 3.2 has no `wait -n`).
while kill -0 "$SERVER_PID" 2>/dev/null && kill -0 "$ADMIN_PID" 2>/dev/null; do
  sleep 1
done
