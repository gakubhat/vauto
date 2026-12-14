# Launch simplification (umbrella)

- Status: active
- Created: 2026-12-13
- Related: [rider-flow-cuts](../rider/rider-flow-cuts.md), [driver-flow-cuts](../driver/driver-flow-cuts.md), [config-and-matching](../system/config-and-matching.md), [cities-and-landmarks](../cities/cities-and-landmarks.md), [launch-readiness](launch-readiness.md), TODO.md, docs/reviews/product-simplicity-review.md

**Goal**: track the topic plans that together make the first town launch simple for a first-time rider and driver.

**Not in scope**: the work itself. Each topic is done in its own plan, so an agent only loads one topic's context at a time.

## How to work on this

1. Pick one topic plan from the links above. Do not work on several at once.
2. Read only that plan, its linked decision entries in `docs/decisions.md`, and the flow docs it names.
3. Accept or reject each cut in that plan, record the decision, then implement one step at a time, following `server/src/state/flows/AGENTS.md` for state changes.
4. Tick the step in the topic plan and add a log line here.

## Topic status

| Topic | Plan | Status |
|---|---|---|
| Simulated users | [simulated-users](../system/simulated-users.md) | proposed |
| Launch readiness | [launch-readiness](launch-readiness.md) | proposed |

## Cross-cutting open questions

- Does the first town launch with office-seeded drivers only? (Affects driver-flow-cuts D1 and launch-readiness.)
- Which removed keyword commands need a native Kannada check? (Affects launch-readiness.)

## Log

- 2026-12-13: Plan drafted from the flow docs review. No code changed.
- 2026-12-13: Split into topic plans. Steps moved to their topic files.
- 2026-12-13: Cities and landmarks implemented and removed from the topic table (D-007 to D-012).
- 2026-12-13: Config and matching implemented and removed from the topic table (D-013 to D-015).
- 2026-12-13: Rider flow cuts implemented and removed from the topic table (D-016 to D-018). Rider states 23 → 20.
- 2026-12-13: Driver flow cuts implemented and removed from the topic table (D-019 to D-021). Driver states 20 → 17.
