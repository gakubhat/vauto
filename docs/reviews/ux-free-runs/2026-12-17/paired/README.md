# Paired run - new rider + active driver (cycle find step)

Two naive personas shared one trip, alternating turns via the director.

| Persona | Phone | Role | Run folder |
|---|---|---|---|
| Asha (first-time rider) | +919980000117 | rider | `rider/` |
| Basava Reddy (active driver) | +919990000005 | driver | `driver/` |

Environment: Dharwad seed, emulator on :3000, defaults, 2026-12-17.
Trip: Railway Station -> Jubilee Circle (typed), one quote ₹80, code 7682,
completed and rated ★5. Both phones ended `idle`.

## Timeline

| Beat | Actor | Action | Outcome |
|---|---|---|---|
| 1 | rider | onboard, book Railway Station -> Jubilee Circle | 8 turns; Kannada-first; Jubilee Circle typed and confirmed; 9 drivers notified, state `collecting_quotes` |
| 2 | driver | read lead, quote | typed `80` as a plain message; quote sent, "cannot change it" said only after sending |
| 3 | rider | read quotes, accept | one quote (₹80, Basava Reddy, KA-25-1005, ★4.2); accepted; code 7682; state `trip_assigned` |
| 4 | driver | start, arrive, ask code in 1:1 | "on my way" -> "arrived" -> asked Asha for the code in the 1:1 chat |
| 5 | rider | read 1:1, reply with code | read the inbox thread, replied "ಕೋಡ್ 7682" in the 1:1 chat |
| 6 | driver | read inbox, enter code, finish | code 7682 accepted, ride started, "passenger dropped", "collect ₹80 from the rider" |
| 7 | rider | confirm completion, rate | confirmed, rated ★5 (only 1/3/5 offered - known UX-044), back to `idle` |

## Coverage (`npm run ux:coverage`)

```
rider: 12/70 transitions covered (17%)
driver: 5/45 transitions covered (11%)
```

No UNEXPECTED transitions this run - both traces are fully described by
`transitions.json` (the two earlier undocumented ones, rider
`awaiting_name -> idle` and driver `idle -> en_route`, are now documented).
The driver's `idle -> en_route` still appears in the trace (start while the
session is `idle` on an assigned trip).

## Filed

Register `docs/reviews/ux-issues.md`: UX-055 to UX-061 (new), with links to
UX-034, UX-035, UX-044, UX-050 and UX-054 for the known ones. After triage,
UX-057 was accepted as deliberate (D-045) and the other six were fixed. Raw
findings are in each persona's `findings.md`.
