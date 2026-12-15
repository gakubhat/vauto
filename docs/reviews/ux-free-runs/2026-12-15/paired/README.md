# Paired run - rider + active driver (cycle find step)

Two naive personas shared one trip, alternating turns via the director.

| Persona | Phone | Role | Run folder |
|---|---|---|---|
| Asha (new rider) | +919980000102 | rider | `rider/` |
| Ramesh Naik (active driver) | +919990000001 | driver | `driver/` |

Environment: Dharwad seed, emulator on :3000, defaults.
Trip: **#1256**, Railway Station -> Jubilee Circle, ₹100, code 1664, completed
and rated ★5. Both phones ended `idle`. The office Trips page showed #1256
`assigned` / ₹100 mid-run.

## What happened

1. Rider onboarded in Kannada and booked; 8 drivers were notified.
2. Driver quoted 100 by typing it.
3. Rider accepted the only quote.
4. Driver started, arrived, asked for the code over the 1:1 chat.
5. Rider replied with the code in the 1:1 chat.
6. Driver entered it and finished the trip.
7. Rider confirmed and rated.

## Coverage (`npm run ux:coverage`)

```
rider: 10/68 transitions covered (15%)
  UNEXPECTED (not in transitions.json):
    awaiting_name -> idle  [ಆಶಾ]
driver: 4/41 transitions covered (10%)
  UNEXPECTED (not in transitions.json):
    idle -> en_route  [start_trip]
```

Same two undocumented transitions as the earlier paired runs:
`awaiting_name -> idle` (single town assigned silently) and driver
`idle -> en_route` (trip assigned while the session stays `idle`).

## Filed

Register `docs/reviews/ux-issues.md`: UX-031 to UX-043 open/docs, UX-044
deliberate. Raw findings are in each persona's `findings.md`.
