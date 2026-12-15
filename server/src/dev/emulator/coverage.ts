/**
 * Compares a run's state trace with the documented flow graph
 * (docs/flows/transitions.json).
 *
 * Three things matter after a run: which documented paths were covered, which
 * were never touched, and which transitions happened that the graph does not
 * know about - the last one is usually the bug. Pure; the CLI is
 * server/scripts/ux-coverage.ts.
 */

import type { TraceEntry } from './trace';

export interface FlowGraph {
  initial: string;
  states: Record<string, string>;
  transitions: Array<{ from: string; to: string; action: string }>;
}

export interface CoveredTransition {
  from: string;
  to: string;
  action: string;
  count: number;
  actions: string[];
}

export interface UnexpectedTransition {
  from: string;
  to: string;
  action: string;
  at: string;
  phone: string;
}

export interface RoleCoverage {
  role: string;
  total: number;
  covered: CoveredTransition[];
  missed: Array<{ from: string; to: string; action: string }>;
  unexpected: UnexpectedTransition[];
  unvisitedStates: string[];
}

const INITIAL = '[*]';

function keyOf(from: string, to: string): string {
  return `${from}\u0000${to}`;
}

/**
 * A trace line before the role is chosen belongs to the role that phone ends
 * up with: onboarding is the same conversation, not a third graph.
 */
export function assignRoles(entries: TraceEntry[]): TraceEntry[] {
  const byPhone = new Map<string, TraceEntry[]>();
  for (const entry of entries) {
    const list = byPhone.get(entry.phone) ?? [];
    list.push(entry);
    byPhone.set(entry.phone, list);
  }

  const filled: TraceEntry[] = [];
  for (const list of byPhone.values()) {
    const known = list.find((entry) => entry.role)?.role ?? null;
    for (const entry of list) filled.push(entry.role || !known ? entry : { ...entry, role: known });
  }
  return filled.sort((a, b) => a.seq - b.seq);
}

export function coverageFor(role: string, graph: FlowGraph, entries: TraceEntry[]): RoleCoverage {
  const expected = new Map<string, { from: string; to: string; action: string }>();
  for (const transition of graph.transitions) {
    expected.set(keyOf(transition.from, transition.to), transition);
  }

  const hits = new Map<string, CoveredTransition>();
  const unexpected: UnexpectedTransition[] = [];
  const visited = new Set<string>();

  for (const entry of entries) {
    if ((entry.role ?? role) !== role) continue;
    const from = entry.from ?? INITIAL;
    const to = entry.to;
    visited.add(to);
    if (from !== INITIAL) visited.add(from);

    const documented = expected.get(keyOf(from, to));
    if (!documented) {
      unexpected.push({ from, to, action: entry.action, at: entry.at, phone: entry.phone });
      continue;
    }
    const hit = hits.get(keyOf(from, to)) ?? {
      from,
      to,
      action: documented.action,
      count: 0,
      actions: [],
    };
    hit.count += 1;
    if (!hit.actions.includes(entry.action)) hit.actions.push(entry.action);
    hits.set(keyOf(from, to), hit);
  }

  const covered = [...hits.values()];
  const missed = graph.transitions.filter((transition) => !hits.has(keyOf(transition.from, transition.to)));
  const unvisitedStates = Object.keys(graph.states).filter((state) => !visited.has(state));

  return { role, total: graph.transitions.length, covered, missed, unexpected, unvisitedStates };
}
