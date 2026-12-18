# Local Setup — talking to WhatsApp

The bot cannot receive anything until Meta can reach your machine. This is the
whole setup, in order.

## Environment variables

Copy `.env.example` to `.env` and fill these in. The server **refuses to start**
if a `required` variable is missing, so a half-configured deploy fails loudly
rather than behaving strangely.

| Variable | What it is | If it is wrong |
|---|---|---|
| `SUPABASE_URL` | Project URL | Nothing connects |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend DB access. **Bypasses RLS** — this is the most dangerous secret here | Full read/write to all data |
| `JWT_SECRET` | Signs the 12h admin session token | Anyone can forge an admin token and read KYC, phones and transcripts |
| `ADMIN_PHONE` / `ADMIN_PASSWORD` | The single office login. Password is **plaintext** | Anyone can open the dashboard |
| `WHATSAPP_ACCESS_TOKEN` | Sends as your business. Use a **System User** token, not the 24h one | No messages, or messages stop after a day |
| `WHATSAPP_PHONE_NUMBER_ID` | Which number to send from | Sends fail with a payload error |
| `WHATSAPP_APP_SECRET` | Verifies `X-Hub-Signature-256` on every webhook POST | **Every inbound message is rejected with 401** — the bot looks dead |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | One-time webhook handshake with Meta | Meta cannot verify the callback URL |
| `ALLOW_OFFICE_AS_USER` | Lets the **office number** use the bot as a rider — for screenshots and demos | Off by default. Leaving it **on** breaks the office's ability to answer alerts, see below |

### `ALLOW_OFFICE_AS_USER` — testing from the office phone

Messages from `settings.office_number` are **dropped at the webhook** by default.
The office answers alerts from that number, so without the guard a reply like
"yes, handling it" would be read as a customer message and start a rider signup
with your own staff.

The consequence is that **the office number cannot test the bot**: send "Hi"
and nothing comes back, because the message is logged and discarded. It looks
exactly like a broken webhook.

To capture screenshots or run a demo from the WhatsApp Business app, set:

```
ALLOW_OFFICE_AS_USER=true
```

and restart. The office number then behaves like any other number.

**Turn it back off afterwards.** With it on, the office can no longer answer its
own alerts without the bot replying at them.

Also worth knowing: the two numbers with existing accounts are **drivers**
(`+918553466561`, `+919448267561`). A driver can never book a ride, so use a
third number — or the office number with the flag on — to walk the rider flow.

## Check the WhatsApp pair any time

```bash
cd server && npm run check:whatsapp
```

It reports the token type and expiry. `SYSTEM_USER` with `expires_at: NEVER` is
what you want; a 60-day token expires silently and takes the bot down with it.

## Running the admin locally against live data

The dashboard is a static app that calls `/api/admin` on the API server, so it
needs a backend. The deployed app and your `.env` point at the **same Supabase
project** and share the same `JWT_SECRET`, so local and deployed admin sessions
are interchangeable. Three ways to work, safest first:

**Use the deployed dashboard** — `https://vauto.fly.dev` already reads and writes
the same database. Nothing to run.

**Local UI, deployed API** — run only the admin dev server, pointed at Fly:

```bash
cd admin
VITE_API_TARGET=https://vauto.fly.dev npm run dev
```

Hot-reload against live data with a single backend.

**Local API as well** — if you need to develop the server too:

```bash
cd server && SCHEDULER_ENABLED=false npm run dev
```

The **driver PWA** follows the same pattern: `cd driver-app && npm run dev` on
:5174 with `/api` proxied to :3000. It signs in through WhatsApp, so the server
must be running and you need a driver WhatsApp number to send `LOGIN <code>`.
`npm run build:all` builds it into `server/public/driver` (served at `/driver/`).

`SCHEDULER_ENABLED=false` matters. The 60s scheduler runs *inside* the server and
must run in exactly one place. With the deployed app up, a local server that also
ticks would run every scheduled dispatch and expiry twice — drivers get duplicate
leads and you pay for them twice. Turn it off locally, or stop the deployed
machine while you work (`fly scale count 0 -a vauto`, then `fly scale count 1`).

## 1. Prerequisites

| Requirement | Check |
|---|---|
| ngrok | `brew install ngrok` |
| Server running | `curl localhost:3000/health` |
| `.env` present | at the repo root (copy `.env.example` to start) |

## 2. Run the tunnel script

```bash
./scripts/tunnel.sh
```

It verifies the server is up, starts ngrok if needed, reads the public URL from
ngrok's local API, and prints exactly what to paste into Meta:

```
Callback URL : https://xxxx.ngrok-free.app/webhook
Verify token : <WHATSAPP_WEBHOOK_VERIFY_TOKEN>
```

Add `npm run tunnel` as a shortcut if you prefer — it just calls this script.

### Real-device testing against staging (one command)

`tunnel.sh` tunnels whatever is already running, and `npm run dev` forces
`NODE_ENV=test`, which (because `.env` sets `TEST_SUPABASE_*`) points the bot at
the **local test stack**, not staging. For testing from a real phone against
staging data, use:

```bash
cd server && npm run device        # scripts/dev-device.sh, server on :3100
```

It starts the server with `NODE_ENV=development` (so `SUPABASE_URL`, the staging
project, is used), scheduler off (the staging Fly app already runs one), starts
ngrok, checks the verify handshake through the tunnel, and prints the callback
URL and verify token to paste into Meta. Ctrl-C stops both.

The emulator and a real device can run at the same time: `npm run local` on one
port (`:3000`, local stack) and `npm run device` on another (`:3100`, staging).

To test a real device against the **local** database instead (seeded Dharwad
data, wiped on restart - which is fine):

```bash
cd server && npm run seed              # wipe + seed Dharwad into the local stack
cd server && npm run device -- --local  # local stack + ngrok, no emulator
```

`--local` runs the server with `NODE_ENV=test`, so it uses `TEST_SUPABASE_*`.
It must not be the emulator process: `WHATSAPP_EMULATOR=true` captures outbound
sends, so the device would never get a reply.

## 3. Configure Meta

Meta for Developers → your app → **WhatsApp → Configuration → Webhook → Edit**:

1. Paste the Callback URL and Verify token, click **Verify and save**
2. Subscribe to webhook fields:
   - **`messages`** — required. Inbound rider and driver messages
   - **`statuses`** — optional but recommended. Delivery and read receipts for
     template leads, used for delivery analytics. Presence for matching comes
     from the driver's own replies (`last_reply_at`), not from receipts
3. **Copy the App secret** (Meta for Developers → your app → Settings → Basic →
   App secret) into `WHATSAPP_APP_SECRET` in `.env`, then restart the server.

**Every webhook POST is verified against `X-Hub-Signature-256`.** Without the
secret set, the server refuses to start (`Missing required env var`). With it
set but *wrong*, every inbound message is rejected with `401` and the bot goes
silent — so if riders or drivers report "the bot stopped replying" right after
this step, check the server log for:

```
[WEBHOOK] rejected: invalid or missing X-Hub-Signature-256
```

That is the signature check working, not a bug. The secret is compared in
constant time against an HMAC of the **raw** request body, so it cannot be
forged by re-serialising the JSON.

4. Send a WhatsApp message to `WHATSAPP_BUSINESS_PHONE` from your phone

You should receive the role-selection buttons (Rider / Driver) in Kannada.

## 4. Verifying the handler without Meta

```bash
TOKEN=$(grep '^WHATSAPP_WEBHOOK_VERIFY_TOKEN=' .env | tail -1 | cut -d= -f2-)
curl "localhost:3000/webhook?hub.mode=subscribe&hub.verify_token=$TOKEN&hub.challenge=12345"
```

Prints `12345` if the verify handler is correct. If it does, any failure beyond
this is reachability or credentials — not code.

## Gotchas

**URL-encode the verify token when testing by hand.** Our token contains a `+`,
which a query string decodes as a space, so a raw `curl` returns `Forbidden`
even though the token is correct. Meta encodes it properly, so dashboard
verification works — but manual curl does not:

```bash
TOKEN=$(grep '^WHATSAPP_WEBHOOK_VERIFY_TOKEN=' .env | tail -1 | cut -d= -f2-)
ENC=$(python3 -c "import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1], safe=''))" "$TOKEN")
curl "localhost:3000/webhook?hub.mode=subscribe&hub.verify_token=$ENC&hub.challenge=12345"
# -> 12345
```

**ngrok URLs change on every restart** (free plan). Every restart means updating
the Callback URL in Meta. A paid static domain removes this.

**`WHATSAPP_ACCESS_TOKEN` may be a 24-hour token** if you copied it from the
dashboard's "temporary access token". Outbound messages will fail once it
expires, with `[WHATSAPP SEND FAILED]` in the server log. Generate a permanent
token from a System User in Meta Business Suite.

**Meta test numbers can only send to 5 verified recipients.** Add your own phone
number under *To* in the API Setup page, or you will receive inbound messages
but never get replies.

**The server serves the admin UI.** Build and start both together:

```bash
cd server && npm run build:all        # build admin → copy to server/public → start
```

Then the dashboard is on the **same origin** as the API (`http://localhost:3000`),
which means no CORS and one thing to tunnel. Open `http://localhost:3000`.

For active frontend work, `cd admin && npm run dev` on `:5173` is faster — it
proxies `/api` to `:3000` and hot-reloads. The two are alternatives, not both:
running Vite alongside a server that is also serving `server/public` means two
copies of the dashboard, which is confusing when only one shows your change.

`npm run build:all -- --no-start` builds and copies without starting, if you
want to run the server yourself.

## Debugging

| Where | What |
|---|---|
| `/tmp/v3server.log` | inbound messages, `[RIDER FLOW ERROR]`, `[WHATSAPP SEND FAILED]` |
| http://127.0.0.1:4040 | ngrok inspector — see the actual webhook POSTs from Meta |
| Admin → Sessions | live `conversation_sessions` — the state-machine debugger |
| Admin → Trips → a trip | full timeline, quotes, dispatches, message transcript |

If a message arrives but nothing replies, look at Sessions first: a stuck state
or a leftover `pending_trip_id` is visible immediately.

## Testing without WhatsApp at all

Most development needs no Meta connection:

```bash
cd server
npm test                                            # fast, DB-free suites
npm run sim -- --phone +919999000001 --as rider      # interactive REPL
npm run sim -- --script scripts/rider-demo.txt       # scripted replay
npm run test:flows                                  # DB-backed flows (needs the local stack)
npm run emu                                         # browser WhatsApp emulator on :3000
```

One command starts the whole local test environment - local Supabase, the API
with the WhatsApp emulator, and the admin dashboard:

```bash
cd server && npm run local        # or: bash scripts/dev-local.sh
npm run local -- --seed          # same, and wipe + reseed Dharwad first
```

It prints the three URLs (admin `:5173`, emulator `/emu` on `:3000`) and stops
everything on Ctrl-C. It refuses to start if `:3000` or `:5173` is taken, or if
`TEST_SUPABASE_*` is missing, so it can never fall back to the live database.
The scheduler is off by default; `SCHEDULER_ENABLED=true npm run local` turns
it back on.

See `docs/testing.md` for the emulator and the suites.
