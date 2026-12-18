# Findings - S9 office approves the new driver, then he gets a lead, 2026-12-18

Driver +919990000011, rider +919980000006, office via the admin API on :3000.

No new issues.

## What worked well
- Approving without a town is refused with a message that says exactly what to do: "Set a town on the Coverage panel first: a driver with no town is never offered a trip." (D-028 made visible at the point of failure.)
- After the town was set and he was approved, the driver's WhatsApp message said his documents were checked and trips will arrive - no action needed from him.
- The lead arrived with the distance from his own base (850 m), so he can judge the trip.
- A bare `60` was accepted as his quote, and the rider's list showed him as "₹60 · Basavaraj, KA-25-4321 · New driver" - the unrated driver is labelled, not shown as a bare ★0.

## Limitation of this run
- The office clicks were made through the admin API (the dashboard's own endpoints), not by clicking the dashboard UI, so dashboard layout/usability was not judged. The dashboard itself was reachable (:5173).
