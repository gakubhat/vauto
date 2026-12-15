import { setTemplateTransport, setTransport } from '../../whatsapp/api';
import type { OutMessage } from '../../whatsapp/spec';

/**
 * In-memory WhatsApp for the browser emulator.
 *
 * Outbound messages are published here instead of going to Meta, and the UI
 * reads them over SSE. Inbound messages from the UI are published too, so a
 * reload replays the whole conversation. History is per phone and capped; it
 * dies with the process, which is fine for a development tool.
 */

export interface TemplateMessage {
  kind: 'template';
  templateName: string;
  languageCode: string;
  components: Array<Record<string, unknown>>;
}

export interface InboundButtonMessage {
  kind: 'button';
  id: string;
  title: string;
}

export interface InboundListMessage {
  kind: 'list';
  id: string;
  title: string;
}

export interface InboundImageMessage {
  kind: 'image';
  filename: string;
}

/**
 * A direct message between two simulated people - the chat they would have
 * once a trip has shared both numbers. It is only ever shown in the panes; it
 * never reaches the bot.
 */
export interface PeerMessage {
  kind: 'peer';
  from: string;
  to: string;
  body: string;
}

/** What the emulator UI can render. Outbound is the real OutMessage spec. */
export type EmulatorMessage =
  | OutMessage
  | TemplateMessage
  | InboundButtonMessage
  | InboundListMessage
  | InboundImageMessage
  | PeerMessage;

export interface EmulatorEvent {
  seq: number;
  phone: string;
  direction: 'in' | 'out';
  at: string;
  message: EmulatorMessage;
}

export type EmulatorListener = (event: EmulatorEvent) => void;

export interface EmulatorHub {
  publish(phone: string, direction: 'in' | 'out', message: EmulatorMessage): EmulatorEvent;
  eventsFor(phone: string): EmulatorEvent[];
  eventsAfter(phone: string, seq: number): EmulatorEvent[];
  allEvents(): EmulatorEvent[];
  subscribe(phone: string, listener: EmulatorListener): () => void;
  subscribeAll(listener: EmulatorListener): () => void;
  clear(): void;
}

const HISTORY_LIMIT = 500;

export function createHub(limit = HISTORY_LIMIT): EmulatorHub {
  let seq = 0;
  const byPhone = new Map<string, EmulatorEvent[]>();
  const listeners = new Set<{ phone: string | null; fn: EmulatorListener }>();

  return {
    publish(phone, direction, message) {
      const event: EmulatorEvent = {
        seq: ++seq,
        phone,
        direction,
        at: new Date().toISOString(),
        message,
      };
      const history = byPhone.get(phone) ?? [];
      history.push(event);
      if (history.length > limit) history.splice(0, history.length - limit);
      byPhone.set(phone, history);
      for (const listener of listeners) {
        if (listener.phone === null || listener.phone === phone) listener.fn(event);
      }
      return event;
    },

    eventsFor(phone) {
      return [...(byPhone.get(phone) ?? [])];
    },

    eventsAfter(phone, seq) {
      return (byPhone.get(phone) ?? []).filter((event) => event.seq > seq);
    },

    allEvents() {
      return [...byPhone.values()].flat().sort((a, b) => a.seq - b.seq);
    },

    subscribe(phone, fn) {
      const entry = { phone, fn };
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },

    subscribeAll(fn) {
      const entry = { phone: null, fn };
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },

    clear() {
      byPhone.clear();
      listeners.clear();
    },
  };
}

export const emulatorHub = createHub();

/**
 * Which conversation an event belongs to: `bot` for the VAuto chat, or the
 * other person's phone for a 1:1 thread. Mirrors the pane's thread bar.
 */
export function threadOf(event: EmulatorEvent): string {
  const message = event.message;
  if (message.kind !== 'peer') return 'bot';
  return message.from === event.phone ? message.to : message.from;
}

/**
 * A direct message between two simulated people. Both panes see it - the
 * sender as sent, the recipient as received - and the bot is never involved,
 * because this is the chat they have on their own phones.
 */
export function publishPeer(
  hub: EmulatorHub,
  from: string,
  to: string,
  body: string,
): { sent: EmulatorEvent; received: EmulatorEvent } {
  const message: PeerMessage = { kind: 'peer', from, to, body };
  return {
    sent: hub.publish(from, 'out', message),
    received: hub.publish(to, 'in', message),
  };
}

/**
 * Accepts what a person types in the launcher: `+91 99990 00001`, `9999000001`
 * or WhatsApp's own `919999000001`. Ten bare digits are assumed Indian.
 */
export function emulatorPhone(raw: string): string {
  const input = (raw ?? '').trim();
  const digits = input.replace(/\D/g, '');
  if (!digits) return '';
  if (input.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

function okResponse(wamid?: string): Response {
  return {
    ok: true,
    status: 200,
    clone: () => ({
      json: async () => (wamid ? { messages: [{ id: wamid }] } : {}),
    }),
  } as unknown as Response;
}

/** Replace the outbound transports: nothing reaches Meta, everything is shown. */
export function installEmulatorTransports(hub: EmulatorHub = emulatorHub): void {
  setTransport(async (to, msg) => {
    hub.publish(to, 'out', msg);
    return okResponse();
  });

  let templateSeq = 0;
  setTemplateTransport(async (payload) => {
    hub.publish(payload.to, 'out', {
      kind: 'template',
      templateName: payload.templateName,
      languageCode: payload.languageCode,
      components: payload.components,
    });
    return okResponse(`wamid.emulator.${++templateSeq}`);
  });
}
