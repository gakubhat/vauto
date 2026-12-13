# server/src/state/flows/AGENTS.md

The two state machines: `rider.ts` (859 lines) and `driver.ts` (716 lines).
These are the product, and the largest files in the repo - split by state group
rather than growing them.

Parent: `server/src/state/AGENTS.md`.

## State names are the contract

`docs/flows/transitions.json` is the source of truth for both machines. The
states tables in `docs/flows/{rider,driver}.md` and the Mermaid diagrams are
generated/checked from it. `server/tests/docs.test.ts` fails when:

- a state is in `transitions.json` but not the states table (or vice versa)
- flow code references a state that is not in `transitions.json`
- a button the code can send is missing from the flow docs

## Checklist when changing a state, transition or action

1. Edit `docs/flows/transitions.json`
2. Run `node scripts/gen-diagrams.mjs` - regenerates both Mermaid diagrams
3. Update the states table in the affected `docs/flows/*.md`
4. Update the message priority tables - a new command changes matching order
5. Add or update the edge case describing it
6. Update the button ID table if you added a button
7. Add a flow test in `server/tests/flows/` that asserts the new state with
   `stateOf(phone)` - messages alone can look right while the state is wrong

Run `npm run check:docs` (or `npm test`) before claiming done.

## Reading these files

- Inbound commands are matched in priority order, so a new keyword can shadow
  an existing one. The priority tables in the flow docs mirror that order.
- Button taps arrive as the button **id** as text (`extractText` prefers the
  id), so `startsWith('accept_quote_')` is the normal pattern.
- A handler always replies: every branch ends in a send, including errors
  (`lib/flow-error.ts` is the fallback).
