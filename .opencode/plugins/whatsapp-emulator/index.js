/**
 * WhatsApp emulator tools.
 *
 * Wraps the local emulator's HTTP API (see docs/testing.md) so an agent can act
 * as a rider or driver and read the replies in the same turn. The emulator must
 * be running - `cd server && npm run local` starts it with the admin UI.
 *
 * Plain object export on purpose: no dependency on @opencode/plugin, so the
 * same file loads in any V2 install.
 */

const DEFAULT_BASE = 'http://localhost:3000';

function baseUrl(ctx) {
  return ctx?.options?.baseUrl ?? process.env.EMULATOR_URL ?? DEFAULT_BASE;
}

async function call(ctx, path, init) {
  const res = await fetch(`${baseUrl(ctx)}${path}`, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`emulator ${path} -> ${res.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}

function json(value) {
  return { content: JSON.stringify(value, null, 2) };
}

const PHONE = {
  type: 'string',
  description: 'E.164 phone of the simulated user, e.g. +919980000001',
};

export default {
  id: 'whatsapp-emulator',

  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.namespace({
        name: 'emu',
        description: 'Drive the local WhatsApp emulator as a simulated rider or driver',
      });

      editor.add({
        name: 'send',
        description:
          'Send one action as a simulated WhatsApp user (text, button tap, list tap, location or image) and return the bot replies of that turn plus the session state.',
        input: {
          type: 'object',
          properties: {
            phone: PHONE,
            kind: {
              type: 'string',
              enum: ['text', 'button', 'list', 'location', 'image'],
              description: 'Defaults to text',
            },
            text: { type: 'string', description: 'For kind=text' },
            id: { type: 'string', description: 'For kind=button/list: the reply id' },
            title: {
              type: 'string',
              description: 'For kind=button/list: the label shown in the UI',
            },
            lat: { type: 'number', description: 'For kind=location' },
            lng: { type: 'number', description: 'For kind=location' },
            name: { type: 'string', description: 'Optional location label' },
            address: { type: 'string', description: 'Optional location address' },
            filename: { type: 'string', description: 'For kind=image' },
            mimeType: { type: 'string', description: 'For kind=image, e.g. image/jpeg' },
            dataBase64: {
              type: 'string',
              description: 'For kind=image: the file bytes, base64 (no data: prefix)',
            },
          },
          required: ['phone'],
          additionalProperties: false,
        },
        options: { namespace: 'emu', codemode: true },
        execute: async (input, context) => {
          const { phone, ...rest } = input;
          const body = { phone, ...rest };
          return json(
            await call(ctx, '/emu/api/turn', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
              signal: context?.signal,
            }),
          );
        },
      });

      editor.add({
        name: 'read',
        description:
          'Read the transcript for one simulated user, oldest to newest. Without after, returns the newest events; with after, everything newer than that sequence number.',
        input: {
          type: 'object',
          properties: {
            phone: PHONE,
            after: { type: 'number', description: 'Only events with a larger seq' },
            limit: { type: 'number', description: 'Max events (default 200, cap 500)' },
            thread: {
              type: 'string',
              description:
                "Optional: 'bot' for the bot chat, or the other person's phone for that 1:1 thread",
            },
            markRead: {
              type: 'boolean',
              description: 'Mark the returned direct messages as read (default false)',
            },
          },
          required: ['phone'],
          additionalProperties: false,
        },
        options: { namespace: 'emu', codemode: true },
        execute: async (input, context) => {
          const query = new URLSearchParams({ phone: input.phone });
          if (input.after !== undefined) query.set('after', String(input.after));
          if (input.limit !== undefined) query.set('limit', String(input.limit));
          if (input.thread !== undefined) query.set('thread', input.thread);
          if (input.markRead) query.set('markRead', '1');
          return json(
            await call(ctx, `/emu/api/messages?${query}`, { signal: context?.signal }),
          );
        },
      });

      editor.add({
        name: 'inbox',
        description:
          'Unread direct messages for a phone, per 1:1 thread: thread, unread count and the last message. Check it between turns - the bot chat is not included because its replies come back from emu_send.',
        input: {
          type: 'object',
          properties: { phone: PHONE },
          required: ['phone'],
          additionalProperties: false,
        },
        options: { namespace: 'emu', codemode: true },
        execute: async (input, context) => {
          const query = new URLSearchParams({ phone: input.phone });
          return json(await call(ctx, `/emu/api/inbox?${query}`, { signal: context?.signal }));
        },
      });

      editor.add({
        name: 'state',
        description:
          'Read the session (role, state, data) and the rider/driver record for a phone.',
        input: {
          type: 'object',
          properties: { phone: PHONE },
          required: ['phone'],
          additionalProperties: false,
        },
        options: { namespace: 'emu', codemode: true },
        execute: async (input, context) => {
          const query = new URLSearchParams({ phone: input.phone });
          return json(await call(ctx, `/emu/api/state?${query}`, { signal: context?.signal }));
        },
      });

      editor.add({
        name: 'users',
        description: 'List the riders and drivers already in the database (usable phone numbers).',
        input: { type: 'object', properties: {}, additionalProperties: false },
        options: { namespace: 'emu', codemode: true },
        execute: async (_input, context) =>
          json(await call(ctx, '/emu/api/users', { signal: context?.signal })),
      });

      editor.add({
        name: 'audience',
        description:
          'Who should receive a lead for a pickup: approved drivers in the town, within their own radius, not on an active trip, nearest first. Use it to check that the right drivers were notified - and that others were not.',
        input: {
          type: 'object',
          properties: {
            lat: { type: 'number', description: 'Pickup latitude' },
            lng: { type: 'number', description: 'Pickup longitude' },
            phone: {
              type: 'string',
              description: 'Optional rider phone, to scope the audience to their town',
            },
            limit: { type: 'number', description: 'Max drivers (default 50, cap 100)' },
          },
          required: ['lat', 'lng'],
          additionalProperties: false,
        },
        options: { namespace: 'emu', codemode: true },
        execute: async (input, context) => {
          const query = new URLSearchParams({ lat: String(input.lat), lng: String(input.lng) });
          if (input.phone) query.set('phone', input.phone);
          if (input.limit !== undefined) query.set('limit', String(input.limit));
          return json(
            await call(ctx, `/emu/api/audience?${query}`, { signal: context?.signal }),
          );
        },
      });

      editor.add({
        name: 'peer',
        description:
          'Send a direct message between two simulated people (rider <-> driver) - the chat they have on their own phones once a trip shares both numbers. It appears in both panes and never reaches the bot.',
        input: {
          type: 'object',
          properties: {
            from: PHONE,
            to: PHONE,
            text: { type: 'string', description: 'What the sender says' },
          },
          required: ['from', 'to', 'text'],
          additionalProperties: false,
        },
        options: { namespace: 'emu', codemode: true },
        execute: async (input, context) =>
          json(
            await call(ctx, '/emu/api/peer', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(input),
              signal: context?.signal,
            }),
          ),
      });

      editor.add({
        name: 'trace',
        description:
          'State trace for a phone: every from -> to session state across its turns, for checking which flow paths a run covered. Use after a run, not during it.',
        input: {
          type: 'object',
          properties: { phone: PHONE },
          required: ['phone'],
          additionalProperties: false,
        },
        options: { namespace: 'emu', codemode: true },
        execute: async (input, context) => {
          const query = new URLSearchParams({ phone: input.phone });
          return json(
            await call(ctx, `/emu/api/trace?${query}`, { signal: context?.signal }),
          );
        },
      });

      editor.add({
        name: 'open',
        description:
          'Build the emulator board URL for one or more phones. Open it with the browser tool to watch the conversation live.',
        input: {
          type: 'object',
          properties: {
            phones: { type: 'array', items: { type: 'string' }, minItems: 1 },
          },
          required: ['phones'],
          additionalProperties: false,
        },
        options: { namespace: 'emu', codemode: true },
        execute: async (input) => {
          const query = new URLSearchParams();
          for (const phone of input.phones) query.append('phone', phone);
          return json({ url: `${baseUrl(ctx)}/emu?${query}` });
        },
      });
    });
  },
};
