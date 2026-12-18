# Skill: real-device testing

Use this instead of the emulator when the question is *how WhatsApp really
renders* our messages: the attached phone for one persona and web WhatsApp for
the other. It is the reusable form of the 2026-12-18 round; the evidence lives
in `docs/reviews/ux-free-runs/<date>/real-device/`.

## What must exist before a run

- An Android phone attached (or a remote device): `mobile_list_available_devices`
  inside `execute` gives its id. Every later mobile call takes `device: '<id>'`.
- web WhatsApp paired in a browser tab (`tools.browser.tabs.list` finds it).
- The API server with the tunnel: `bash scripts/dev-device.sh --local` (server
  on :3100 plus ngrok). Meta's callback must point at the ngrok URL -
  `dev-device.sh` prints it and checks the verify handshake.
- Two real numbers (one per persona) and the business number they message.
- `.env` with the office credentials (`ADMIN_PHONE` / `ADMIN_PASSWORD`) for the
  setup calls. Never print the password.

## Roles are data, not just session state

`resolveRole` honours a role override, but **dispatch reads the `drivers`
table**. A number can therefore be a rider in the chat and still get driver
leads. Before using a number as a rider, make sure it has no approved driver
row (or suspend it); before using one as a driver, create/approve it.

Do this setup from the director, not from the tester.

```sh
set -a; . ./.env; set +a
DB="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
TOKEN=$(curl -s -X POST localhost:3100/api/admin/login -H 'content-type: application/json' \
  -d "{\"phone\":\"$ADMIN_PHONE\",\"password\":\"$ADMIN_PASSWORD\"}" \
  | python3 -c 'import sys,json; print(json.load(sys.stdin).get("token",""))')
TOWN=$(psql "$DB" -t -A -c "select id from service_areas limit 1;")

# make a number an approved driver with a town
curl -s -X POST localhost:3100/api/admin/drivers -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"phone":"+91...","name":"...","vehicle_no":"KA-25-0001","base_lat":15.45,"base_lng":75.0,"base_text":"Dharwad","radius_km":4}'
curl -s -X PATCH localhost:3100/api/admin/drivers/<id> -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d "{\"area_id\":\"$TOWN\",\"preferred_language\":\"english\"}"

# make a number a rider: suspend/remove any driver row first, then pin if needed
curl -s -X POST localhost:3100/api/admin/drivers/<id>/approval -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"action":"suspend"}'
curl -s -X POST localhost:3100/api/admin/sessions/+91.../reset -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"to":"clear"}'
```

Reset between rounds with `cd server && npm run seed` (replaces local data),
then repeat the setup. The seed has no real phone numbers - do not add one back.

## Driving the phone (`mobile-mcp`)

- `mobile_list_elements_on_screen({ device, format: 'text' })` to read: one
  line per element, `text=` / `label=` is what the user sees.
- `mobile_click_on_screen_at_coordinates({ device, ref })` to tap,
  `mobile_type_keys({ device, text })` to type.
- Refs expire after any navigation - re-list before every tap.
- Sending: type, then tap the element with `label="Send"`.
- A list message: tap its button ("See places"), tap the row, then tap
  "Send" (`select_list_button`). Two steps, like the real client.
- Templates outside the 24h window arrive as plain text with no buttons.

## Driving web WhatsApp (`browser`)

- Act only in the VAuto Dev chat of the existing tab; never another chat.
- Read with `evaluate({ tabID, script: "return document.querySelector('#main').innerText" })`.
- Type by clicking the composer and pressing keys one at a time
  (`press({ key: 'h' })` ...); `fill` often does not reach WhatsApp's editor.
  Enter sends.
- Buttons are found with `find({ tabID, text, interactive: true })`; a list
  opens a sheet, then row, then Send.
- The web client is the flaky part: if the composer ignores keys, reload the
  tab and reopen the chat. If it keeps failing, stop - do not hammer it.

## Recording

After each bot message write down: the exact rendered text, the layout (bubble,
buttons, sheet, template), any truncation, and anything missing versus the
spec or the emulator. Keep `journal.md` per turn and `findings.md` per
difference, then a table: message -> real render -> expected -> difference.

## After the round

- Clear the VAuto Dev chat on both clients (chat menu -> Clear chat ->
  confirm). Never Delete chat, never touch another chat.
- Close any live trip (cancel as the rider, or from the office) and reseed if
  the DB is dirty.
- Report what was cleared and what was not tested.
