/**
 * Unread direct messages per phone and thread.
 *
 * The bot's replies come back synchronously from the turn that caused them,
 * so only 1:1 messages can arrive while an agent is not looking. A read
 * cursor per phone+thread makes them discoverable instead of relying on the
 * director to relay every one. In-memory, like the message hub.
 */

import { threadOf, type EmulatorEvent } from './hub';

export interface InboxThread {
  thread: string;
  unread: number;
  lastSeq: number;
  last: string;
  at: string;
}

export interface Inbox {
  unread(events: EmulatorEvent[]): InboxThread[];
  markRead(phone: string, thread: string, seq: number): void;
  cursor(phone: string, thread: string): number;
  clear(): void;
}

function keyOf(phone: string, thread: string): string {
  return `${phone}\u0000${thread}`;
}

export function createInbox(): Inbox {
  const marks = new Map<string, number>();

  return {
    unread(events) {
      const byThread = new Map<string, InboxThread>();
      for (const event of events) {
        const thread = threadOf(event);
        if (thread === 'bot') continue;
        // Only what the other person sent - your own outgoing messages are
        // not unread.
        if (event.direction !== 'in') continue;
        if (event.seq <= (marks.get(keyOf(event.phone, thread)) ?? 0)) continue;

        const entry = byThread.get(thread) ?? {
          thread,
          unread: 0,
          lastSeq: 0,
          last: '',
          at: '',
        };
        entry.unread += 1;
        entry.lastSeq = event.seq;
        entry.last = event.message.kind === 'peer' ? event.message.body : event.message.kind;
        entry.at = event.at;
        byThread.set(thread, entry);
      }
      return [...byThread.values()];
    },

    markRead(phone, thread, seq) {
      const key = keyOf(phone, thread);
      marks.set(key, Math.max(marks.get(key) ?? 0, seq));
    },

    cursor(phone, thread) {
      return marks.get(keyOf(phone, thread)) ?? 0;
    },

    clear() {
      marks.clear();
    },
  };
}

export const emulatorInbox = createInbox();
