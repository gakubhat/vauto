#!/usr/bin/env bash
#
# Real-device testing: run the server against the staging database and expose
# its webhook through ngrok, so a real phone can talk to it.
#
#   bash scripts/dev-device.sh              # server on :3100 + ngrok
#   PORT=3200 bash scripts/dev-device.sh     # another port
#   bash scripts/dev-device.sh --local      # use the local Supabase stack
#
# --local runs with NODE_ENV=test, which selects TEST_SUPABASE_* (the local
# stack, seeded by `npm run seed`). Data there is disposable - restarting
# `supabase` wipes it. Without the flag the server uses NODE_ENV=development,
# which selects SUPABASE_URL (the staging project in .env).
#
# Why not `npm run dev`: it also forces NODE_ENV=test, but the point here is to
# name the database explicitly. What this script never does is run the
# emulator: WHATSAPP_EMULATOR=true captures every outbound send, so a real
# device would get no replies.
#
# The scheduler stays off: the staging Fly app already runs it against staging,
# and two schedulers would double-dispatch.
#
# For the emulator alone (no Meta, no tunnel) use `npm run local` instead.
set -euo pipefail

LOCAL_DB=0
case "${1:-}" in
  --local) LOCAL_DB=1 ;;
  "") ;;
  *) echo "unknown option: $1 (use --local)"; exit 1 ;;
esac
if [[ "$LOCAL_DB" == "1" ]]; then
  NODE_ENV_VALUE=test
  DB_LABEL="local Supabase stack (TEST_SUPABASE_* - disposable, seeded with npm run seed)"
else
  NODE_ENV_VALUE=development
  DB_LABEL="staging Supabase (SUPABASE_URL in .env)"
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PORT="${PORT:-3100}"
VERIFY_TOKEN="$(grep -E '^WHATSAPP_WEBHOOK_VERIFY_TOKEN=' .env | tail -1 | cut -d= -f2-)"
BUSINESS_PHONE="$(grep -E '^WHATSAPP_BUSINESS_PHONE=' .env | tail -1 | cut -d= -f2-)"

command -v ngrok >/dev/null || { echo "ngrok not found. Install it:  brew install ngrok"; exit 1; }
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port $PORT is already in use - stop that process first."
  exit 1
fi

SERVER_PID=""
NGROK_STARTED=0
cleanup() {
  [[ -n "$SERVER_PID" ]] && kill "$SERVER_PID" 2>/dev/null || true
  if [[ "$NGROK_STARTED" == "1" ]]; then pkill -f "ngrok http ${PORT}" 2>/dev/null || true; fi
}
trap cleanup EXIT INT TERM

echo "Starting the server on :$PORT (NODE_ENV=$NODE_ENV_VALUE, $DB_LABEL)..."
( cd server && NODE_ENV="$NODE_ENV_VALUE" PORT="$PORT" SCHEDULER_ENABLED=false npx tsx watch src/index.ts ) \
  > /tmp/v3-device-server.log 2>&1 &
SERVER_PID=$!

for _ in $(seq 1 30); do
  curl -sf -m 2 "http://localhost:${PORT}/health" >/dev/null && break
  sleep 1
done
curl -sf "http://localhost:${PORT}/health" >/dev/null || {
  echo "Server did not come up. See /tmp/v3-device-server.log"; exit 1; }

read_public_url() {
  curl -s -m 3 http://127.0.0.1:4040/api/tunnels 2>/dev/null \
    | grep -o '"public_url":"https://[^"]*"' | head -1 | cut -d'"' -f4 || true
}

if ! read_public_url | grep -q .; then
  nohup ngrok http "$PORT" --log=stdout > /tmp/v3-ngrok.log 2>&1 &
  NGROK_STARTED=1
fi

PUBLIC_URL=""
for _ in $(seq 1 30); do
  sleep 1
  PUBLIC_URL="$(read_public_url)"
  [[ -n "$PUBLIC_URL" ]] && break
done
[[ -n "$PUBLIC_URL" ]] || { echo "Could not read the ngrok URL. See /tmp/v3-ngrok.log"; exit 1; }

echo -n "Checking the tunnel answers the verify handshake: "
CHALLENGE="$(curl -s -m 5 "${PUBLIC_URL}/webhook?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=12345")"
if [[ "$CHALLENGE" == "12345" ]]; then echo "ok"; else echo "FAILED (got '${CHALLENGE}')"; exit 1; fi

cat <<EOF

Real-device webhook setup
=========================

Meta for Developers -> VAuto Dev -> WhatsApp -> Configuration -> Webhook:

     Callback URL : ${PUBLIC_URL}/webhook
     Verify token : ${VERIFY_TOKEN}

Click "Verify and save", then subscribe to the "messages" field.
Then send a WhatsApp message to ${BUSINESS_PHONE}.

  server log    tail -f /tmp/v3-device-server.log
  ngrok console http://127.0.0.1:4040
  database      ${DB_LABEL}

${PUBLIC_URL} changes whenever ngrok restarts (free plan) - update the
callback URL in Meta after each restart. Ctrl-C stops the server and ngrok.

For the emulator alone (no Meta, no tunnel): npm run local

EOF

wait "$SERVER_PID"
