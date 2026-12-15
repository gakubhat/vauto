# Paired run - rider + active driver

Two naive personas shared one trip, alternating turns. 7 turns, 2 subagent
round-trips per side.

| Persona | Phone | Role | Run folder |
|---|---|---|---|
| Asha (new rider) | +919980000102 | rider | `rider/` |
| Ramesh Naik (active driver) | +919990000001 | driver | `driver/` |

Settings: defaults (quote window 30 min, pick deadline 30 min).
Trip: #1231, Railway Station -> Jubilee Circle, ₹80, code 3873, completed and
rated ★5. Both phones ended `idle`.

## What happened

1. Rider onboarded and booked. 2. Driver read the lead and quoted 80.
3. Rider picked the only quote. 4. Driver started, arrived, asked for the code
over the 1:1 chat. 5. Rider replied with the code in the 1:1 chat.
6. Driver entered it, finished the trip. 7. Rider confirmed and rated.
The peer channel carried steps 4-5 end to end; the office Trips page showed
#1231 `assigned` / ₹80 while it ran.

## Coverage (`npm run ux:coverage`)

```
rider: 10/68 transitions covered (15%)
  UNEXPECTED (not in transitions.json):
    awaiting_name -> idle  [Asha]
driver: 4/41 transitions covered (10%)
  UNEXPECTED (not in transitions.json):
    idle -> en_route  [start_trip]
```

- `awaiting_name -> idle`: with exactly one town the rider is assigned to it
  silently (`resolveRiderArea`), so the `awaiting_city` step never appears.
  The graph documents only the multi-town path.
- `idle -> en_route`: a driver with an assigned trip still has session state
  `idle`; the trip, not the session, is the source of truth at that point.
  The graph assumes `trip_assigned` on the driver side.

Both are documentation gaps in `docs/flows/transitions.json`, not broken
behaviour - but they are exactly the kind of mismatch the coverage report is
for.

## Kept findings

- **Duplicate "on the way" message**: after the driver had already started,
  tapping arrived sent the rider "Ramesh Naik is coming to you" a second time
  (the D-034 announcement runs on arrived even when the start notice already
  went out).
- **Lead distance is ambiguous**: "1.8 km away" does not say away from whom.
- **Quote list has no distance or ETA** - the rider picks on price alone.
- **Rating has only 1/3/5 and the skip is undiscoverable** - the prompt now
  says any message skips, but the rider would not have guessed.
- **No trip summary** after completion for the driver.
- **Completion prompt bundles the fare question** with the yes/no.

Unchanged and already in the consolidated review: destination-prompt
ambiguity, Kannada typo, no answer to "when will the auto come?".
