/**
 * Per-phone trace of session states across emulator turns.
 *
 * It records what the flow actually did (`from` -> `to`) rather than what the
 * docs say it should do, so a run can be diffed against
 * docs/flows/transitions.json: covered paths, missed paths and transitions
 * nobody documented. In-memory like the message hub; it dies with the process.
 */

export interface TraceEntry {
  seq: number;
  at: string;
  phone: string;
  role: string | null;
  from: string | null;
  to: string;
  action: string;
}

export interface StateTrace {
  record(entry: Omit<TraceEntry, 'seq' | 'at'>): TraceEntry;
  forPhone(phone: string): TraceEntry[];
  all(): TraceEntry[];
  clear(): void;
}

const TRACE_LIMIT = 500;

export function createTrace(limit = TRACE_LIMIT): StateTrace {
  let seq = 0;
  const byPhone = new Map<string, TraceEntry[]>();

  return {
    record(input) {
      const entry: TraceEntry = { seq: ++seq, at: new Date().toISOString(), ...input };
      const list = byPhone.get(entry.phone) ?? [];
      list.push(entry);
      if (list.length > limit) list.splice(0, list.length - limit);
      byPhone.set(entry.phone, list);
      return entry;
    },

    forPhone(phone) {
      return [...(byPhone.get(phone) ?? [])];
    },

    all() {
      return [...byPhone.values()].flat().sort((a, b) => a.seq - b.seq);
    },

    clear() {
      byPhone.clear();
    },
  };
}

export const emulatorTrace = createTrace();
