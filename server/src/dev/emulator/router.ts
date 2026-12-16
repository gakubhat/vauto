import express, { Request, Response, Router } from 'express';
import path from 'node:path';
import { v4 as uuid } from 'uuid';
import { config } from '../../config';
import { handleInboundMessage, type MediaFetcher } from '../../routes/webhook';
import { getDriverByPhone, getRiderByPhone } from '../../state/queries';
import { getSession } from '../../state/store';
import { supabaseAdmin } from '../../supabase/client';
import {
  emulatorHub,
  emulatorPhone,
  publishPeer,
  threadOf,
  type EmulatorEvent,
  type EmulatorMessage,
} from './hub';
import { emulatorInbox } from './inbox';
import { emulatorTrace } from './trace';

const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

interface PendingMedia {
  data: Buffer;
  mimeType: string;
  filename: string;
}

/** Bytes the UI uploaded, waiting for the webhook's image branch to store them. */
const pendingMedia = new Map<string, PendingMedia>();

function extensionOf(mimeType: string): string {
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('hei')) return 'heic';
  return 'jpg';
}

/**
 * Stands in for the Meta media download. The browser already sent the bytes,
 * so this only has to put them in the same private bucket the real flow uses -
 * which also means a missing bucket shows the driver the real upload-failed
 * message instead of a fake success.
 */
export const emulatorMediaFetcher: MediaFetcher = async (message, bucket) => {
  const image = message.image as Record<string, unknown> | undefined;
  const id = image?.id as string | undefined;
  const media = id ? pendingMedia.get(id) : undefined;
  if (!id || !media) return { path: null, error: 'no emulator media for this message' };

  const fileName = `${uuid()}.${extensionOf(media.mimeType)}`;
  const { data, error } = await supabaseAdmin.storage
    .from(bucket)
    .upload(fileName, media.data, { contentType: media.mimeType, upsert: false });
  if (error || !data) {
    return { path: null, error: `storage upload failed: ${error?.message ?? 'unknown'}` };
  }
  pendingMedia.delete(id);
  return { path: fileName, error: null };
};

function phoneOf(value: unknown): string {
  const phone = emulatorPhone(String(value ?? ''));
  return /^\+\d{8,15}$/.test(phone) ? phone : '';
}

/** What the person sent, short enough for a trace line. Button taps keep the id. */
function actionOf(display: EmulatorMessage): string {
  switch (display.kind) {
    case 'text':
      return display.body.slice(0, 80);
    case 'button':
      return display.id;
    case 'list':
      // Outbound lists have no id; an inbound list tap carries the row id.
      return 'id' in display ? display.id : 'list';
    case 'location':
      return 'location';
    case 'image':
      return 'image';
    default:
      return display.kind;
  }
}

function sessionJson(session: Awaited<ReturnType<typeof getSession>>): {
  state: string;
  role: string | null;
  current_trip_id: string | null;
  data: Record<string, unknown>;
} | null {
  if (!session) return null;
  return {
    state: session.state,
    role: session.role,
    current_trip_id: session.current_trip_id,
    data: session.data,
  };
}

/** Who this phone is, for the pane header and the session panel. */
async function identityOf(phone: string): Promise<Record<string, unknown>> {
  const [session, rider, driver] = await Promise.all([
    getSession(phone),
    getRiderByPhone(phone),
    getDriverByPhone(phone),
  ]);
  // Same precedence as resolveRole() in the webhook: a session wins, then the
  // driver table, then the rider table.
  const role = session?.role ?? (driver ? 'driver' : rider ? 'rider' : null);
  return {
    phone,
    session: sessionJson(session),
    rider: rider ? { id: rider.id, name: rider.name } : null,
    driver: driver
      ? { id: driver.id, name: driver.name, approval_status: driver.approval_status }
      : null,
    role,
    state: session?.state ?? null,
  };
}

function inboundMessage(
  phone: string,
  id: string,
  body: Record<string, unknown>,
): { message: Record<string, unknown>; display: EmulatorMessage } | { error: string } {
  const kind = String(body.kind ?? 'text');

  if (kind === 'text') {
    const text = String(body.text ?? '');
    if (!text.trim()) return { error: 'text is required' };
    return {
      message: { id, from: phone, type: 'text', text: { body: text } },
      display: { kind: 'text', body: text },
    };
  }

  if (kind === 'button' || kind === 'list') {
    const replyId = String(body.id ?? '');
    const title = String(body.title ?? replyId);
    if (!replyId) return { error: 'id is required' };
    const reply = { id: replyId, title };
    return {
      message: {
        id,
        from: phone,
        type: 'interactive',
        interactive: {
          type: kind === 'button' ? 'button_reply' : 'list_reply',
          ...(kind === 'button' ? { button_reply: reply } : { list_reply: reply }),
        },
      },
      display:
        kind === 'button'
          ? { kind: 'button', id: replyId, title }
          : { kind: 'list', id: replyId, title },
    };
  }

  if (kind === 'location') {
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { error: 'lat and lng are required' };
    const name = body.name ? String(body.name) : undefined;
    const address = body.address ? String(body.address) : undefined;
    return {
      message: {
        id,
        from: phone,
        type: 'location',
        location: {
          latitude: lat,
          longitude: lng,
          ...(name ? { name } : {}),
          ...(address ? { address } : {}),
        },
      },
      display: { kind: 'location', lat, lng, ...(name ? { name } : {}), ...(address ? { address } : {}) },
    };
  }

  if (kind === 'image') {
    const mimeType = String(body.mimeType ?? 'image/jpeg');
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(mimeType)) {
      return { error: `unsupported image type ${mimeType}` };
    }
    const data = Buffer.from(String(body.dataBase64 ?? ''), 'base64');
    if (!data.byteLength) return { error: 'empty image' };
    if (data.byteLength > MAX_MEDIA_BYTES) return { error: 'image too large (max 5 MB)' };
    const mediaId = `emu-media-${uuid()}`;
    const filename = String(body.filename ?? `image.${extensionOf(mimeType)}`);
    pendingMedia.set(mediaId, { data, mimeType, filename });
    return {
      message: {
        id,
        from: phone,
        type: 'image',
        image: { id: mediaId, mime_type: mimeType, file_size: data.byteLength },
      },
      display: { kind: 'image', filename },
    };
  }

  return { error: `unknown message kind ${kind}` };
}

export const emulatorRouter = Router();

emulatorRouter.get('/api/stream', (req: Request, res: Response) => {
  // One stream can serve the whole board: without a phone it carries every
  // instance, and the UI routes each event to its pane. That keeps a page with
  // many users to one connection instead of one EventSource per pane.
  const wantsAll = req.query.phone === undefined;
  const phone = wantsAll ? null : phoneOf(req.query.phone);
  if (!wantsAll && !phone) {
    res.status(400).json({ error: 'a valid phone is required' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Replayed first so every (re)connect rebuilds the transcript, then live.
  // Both writes are synchronous, so no event can slip in between them.
  const history = phone ? emulatorHub.eventsFor(phone) : emulatorHub.allEvents();
  res.write(`event: history\ndata: ${JSON.stringify(history)}\n\n`);
  const push = (event: EmulatorEvent) => {
    res.write(`event: update\ndata: ${JSON.stringify(event)}\n\n`);
  };
  const unsubscribe = phone
    ? emulatorHub.subscribe(phone, push)
    : emulatorHub.subscribeAll(push);

  const heartbeat = setInterval(() => res.write(': ping\n\n'), 15000);
  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

emulatorRouter.get('/api/state', async (req: Request, res: Response) => {
  const phone = phoneOf(req.query.phone);
  if (!phone) {
    res.status(400).json({ error: 'a valid phone is required' });
    return;
  }
  res.json(await identityOf(phone));
});

/** Everyone in the database, so the launcher can list the seeded people. */
emulatorRouter.get('/api/users', async (_req: Request, res: Response) => {
  const [riders, drivers] = await Promise.all([
    supabaseAdmin.from('riders').select('phone, name').order('name').limit(200),
    supabaseAdmin
      .from('drivers')
      .select('phone, name, approval_status')
      .order('name')
      .limit(200),
  ]);
  if (riders.error || drivers.error) {
    res.status(500).json({ error: riders.error?.message ?? drivers.error?.message });
    return;
  }
  res.json({ riders: riders.data ?? [], drivers: drivers.data ?? [] });
});

/**
 * Who *should* get a lead for a pickup. Calls the same SQL function dispatch
 * uses: approved drivers in the town, inside their own radius, not on an
 * active trip, nearest first. The batch size and the daily template cap are
 * applied later, so this is the candidate pool, not a guarantee of delivery.
 */
emulatorRouter.get('/api/audience', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'lat and lng are required' });
    return;
  }
  const phone = req.query.phone ? phoneOf(req.query.phone) : '';
  const limitRaw = Number(req.query.limit ?? 50);
  const limit = Math.min(Math.max(Math.floor(Number.isFinite(limitRaw) ? limitRaw : 50), 1), 100);

  let areaId: string | null = null;
  if (phone) {
    const rider = await getRiderByPhone(phone);
    areaId = rider?.area_id ?? null;
  }

  const { data, error } = await supabaseAdmin.rpc('find_nearby_drivers', {
    p_lat: lat,
    p_lng: lng,
    p_area_id: areaId,
    p_limit: limit,
  });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({
    lat,
    lng,
    area_id: areaId,
    drivers: data ?? [],
    note: 'eligible drivers, nearest first; batch size and template caps are applied at dispatch',
  });
});

async function runInbound(req: Request, res: Response): Promise<void> {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const phone = phoneOf(body.phone);
  if (!phone) {
    res.status(400).json({ error: 'a valid phone is required' });
    return;
  }

  const built = inboundMessage(phone, `emu-${uuid()}`, body);
  if ('error' in built) {
    res.status(400).json({ error: built.error });
    return;
  }

  const existing = emulatorHub.eventsFor(phone);
  const since = existing[existing.length - 1]?.seq ?? 0;
  emulatorHub.publish(phone, 'in', built.display);

  const mediaId = (built.message.image as Record<string, unknown> | undefined)?.id as
    | string
    | undefined;
  const before = await getSession(phone);
  // Real WhatsApp sends the sender's profile name; the emulator uses the
  // seeded person's name so the signup confirm step is exercised here too.
  const rider = await getRiderByPhone(phone);
  const driver = rider ? null : await getDriverByPhone(phone);
  const profileName = rider?.name ?? driver?.name ?? undefined;
  try {
    await handleInboundMessage(built.message, profileName);
  } catch (e) {
    console.error('[EMULATOR INBOUND ERROR]', e);
    res.status(500).json({ error: (e as Error).message });
    return;
  } finally {
    // The driver-image branch removes it on success; this catches every other
    // path (rider image, flow error, office-number drop) so the map cannot grow.
    if (mediaId) pendingMedia.delete(mediaId);
  }

  // What the flow did, not what the docs say it should: the coverage report
  // diffs this against docs/flows/transitions.json after a run.
  const after = await getSession(phone);
  emulatorTrace.record({
    phone,
    role: after?.role ?? before?.role ?? null,
    from: before?.state ?? null,
    to: after?.state ?? before?.state ?? 'unknown',
    action: actionOf(built.display),
  });

  // Everything the bot said in response to this turn, already in order. The
  // UI ignores it and uses the stream; an agent reads it directly.
  const replies = emulatorHub
    .eventsAfter(phone, since)
    .filter((event) => event.direction === 'out')
    .map((event) => ({ seq: event.seq, at: event.at, message: event.message }));

  res.json({ ok: true, ...(await identityOf(phone)), replies });
}

// Same handler: /inbound is what the UI uses, /turn is its documented name for
// agents (send one action, get the replies of that turn back).
emulatorRouter.post('/api/inbound', runInbound);
emulatorRouter.post('/api/turn', runInbound);

/**
 * A direct message between two simulated people - the chat they have once a
 * trip has shared both numbers. It is shown in both panes and never routed to
 * the bot, because the bot is not part of that conversation.
 */
emulatorRouter.post('/api/peer', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const from = phoneOf(body.from);
  const to = phoneOf(body.to);
  const text = String(body.text ?? '').trim();
  if (!from || !to) {
    res.status(400).json({ error: 'valid from and to phones are required' });
    return;
  }
  if (from === to) {
    res.status(400).json({ error: 'from and to must be different people' });
    return;
  }
  if (!text) {
    res.status(400).json({ error: 'text is required' });
    return;
  }
  res.json({ ok: true, ...publishPeer(emulatorHub, from, to, text) });
});

/**
 * State trace for one phone (or all phones): every `from -> to` across turns,
 * so a run can be checked for path coverage after it ends.
 */
emulatorRouter.get('/api/trace', (req: Request, res: Response) => {
  if (req.query.phone === undefined) {
    res.json({ entries: emulatorTrace.all() });
    return;
  }
  const phone = phoneOf(req.query.phone);
  if (!phone) {
    res.status(400).json({ error: 'a valid phone is required' });
    return;
  }
  const entries = emulatorTrace.forPhone(phone);
  res.json({ phone, entries, lastSeq: entries[entries.length - 1]?.seq ?? 0 });
});

/**
 * Transcript for one phone, for agents that need context without the SSE
 * stream. Without `after` the newest `limit` events are returned; with it, the
 * `limit` events after that sequence.
 */
emulatorRouter.get('/api/messages', (req: Request, res: Response) => {
  const phone = phoneOf(req.query.phone);
  if (!phone) {
    res.status(400).json({ error: 'a valid phone is required' });
    return;
  }
  const after = Number(req.query.after ?? 0);
  const limitRaw = Number(req.query.limit ?? 200);
  const limit = Math.min(Math.max(Math.floor(Number.isFinite(limitRaw) ? limitRaw : 200), 1), 500);

  // Same split as the pane's thread bar: `bot` is everything that is not a
  // direct message, a phone is the 1:1 thread with that person.
  const threadRaw = req.query.thread === undefined ? '' : String(req.query.thread);
  const thread = threadRaw === 'bot' ? 'bot' : phoneOf(threadRaw);

  const events = emulatorHub
    .eventsAfter(phone, Number.isFinite(after) ? after : 0)
    .filter((event) => !thread || threadOf(event) === thread)
    .slice(-limit);

  // Reading a thread is consuming it, unless the caller only inspects
  // (markRead=0) - a director may read a persona's thread without answering
  // for them.
  if (req.query.markRead === '1' || req.query.markRead === 'true') {
    for (const event of events) {
      const threadId = threadOf(event);
      if (threadId !== 'bot') emulatorInbox.markRead(phone, threadId, event.seq);
    }
  }

  res.json({ phone, thread: thread || null, events, lastSeq: events[events.length - 1]?.seq ?? 0 });
});

/** 1:1 threads with something unread, so an agent knows to go and look. */
emulatorRouter.get('/api/inbox', (req: Request, res: Response) => {
  const phone = phoneOf(req.query.phone);
  if (!phone) {
    res.status(400).json({ error: 'a valid phone is required' });
    return;
  }
  res.json({ phone, threads: emulatorInbox.unread(emulatorHub.eventsFor(phone)) });
});

// The UI last: /api/* is matched above, so a stray API path never returns HTML.
const uiDir = path.resolve(__dirname, 'ui');
// Inline map picker: reuse the admin's Leaflet instead of installing it twice.
// Missing admin dependencies only cost the map - the coordinate inputs remain.
emulatorRouter.use(
  '/vendor/leaflet',
  express.static(path.resolve(__dirname, '../../../../admin/node_modules/leaflet/dist')),
);
emulatorRouter.get('/', (_req: Request, res: Response) => {
  res.sendFile(path.join(uiDir, 'index.html'));
});
emulatorRouter.use(express.static(uiDir));

export function emulatorUsesLiveDatabase(): boolean {
  const current = config.supabaseUrl.replace(/\/+$/, '').toLowerCase();
  const live = config.liveSupabaseUrl.replace(/\/+$/, '').toLowerCase();
  return live !== '' && current === live;
}
