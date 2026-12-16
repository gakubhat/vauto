import { setTransport, setTemplateTransport } from '../src/whatsapp/api';
import type { TemplatePayload } from '../src/whatsapp/api';
import { setGeocoder } from '../src/lib/geocode';
import type { OutMessage } from '../src/whatsapp/spec';
import { handleRiderMessage } from '../src/state/flows/rider';
import { handleDriverMessage } from '../src/state/flows/driver';
import { supabaseAdmin } from '../src/supabase/client';
import { config } from '../src/config';
import { upsertSession, type Role } from '../src/state/store';
import { clearSettingsCache } from '../src/state/queries';

// ── Types ──

export interface CapturedMessage {
  idx: number;
  to: string;
  msg: OutMessage;
}

export interface RiderInput {
  text?: string;
  location?: { lat: number; lng: number };
}

export interface DriverInput {
  text?: string;
  location?: { lat: number; lng: number };
  imageUrl?: string;
}

// ── Capture ──

export const messageLog: CapturedMessage[] = [];
let msgIdx = 0;

export function resetCapture(): void {
  messageLog.length = 0;
  msgIdx = 0;
}

/**
 * How many of the next sends WhatsApp should reject (a non-ok Response, as the
 * real transport returns outside the 24h window). Zero by default; set it in a
 * test that must prove a failed send is not counted as delivered.
 */
export let failNextSends = 0;
export function setFailNextSends(n: number): void {
  failNextSends = n;
}

/** The replacement sendMessage. Used by vitest (vi.mock) and by the CLI. */
export function makeMockSendMessage(): (to: string, msg: OutMessage) => Promise<Response> {
  return async (to: string, msg: OutMessage): Promise<Response> => {
    messageLog.push({ idx: msgIdx++, to, msg });
    // Still logged (the real transport writes the outbound row first), but the
    // response says it was not accepted.
    if (failNextSends > 0) {
      failNextSends -= 1;
      return { ok: false, status: 400 } as unknown as Response;
    }
    return { ok: true, status: 200 } as unknown as Response;
  };
}

export const templateLog: TemplatePayload[] = [];

/** The replacement template sender. Nothing reaches Meta. */
export function makeMockSendTemplate(): (payload: TemplatePayload) => Promise<Response> {
  return async (payload: TemplatePayload): Promise<Response> => {
    templateLog.push(payload);
    return {
      ok: true,
      status: 200,
      clone: () => ({ json: async () => ({ messages: [{ id: `wamid.test.${templateLog.length}` }] }) }),
    } as unknown as Response;
  };
}

export function resetTemplateCapture(): void {
  templateLog.length = 0;
}

export const TEST_ADDRESS = 'Gandhi Circle, Hosapete';

export function installMock(): void {
  resetCapture();
  resetTemplateCapture();
  setTransport(makeMockSendMessage());
  setTemplateTransport(makeMockSendTemplate());
  // Deterministic, offline: no test should depend on a geocoding provider.
  setGeocoder(async () => TEST_ADDRESS);
}

// ── Phones ──

export const RIDER_PHONE = '+919999000001';
export const DRIVER_A_PHONE = '+919999000002';
export const DRIVER_B_PHONE = '+919999000003';
export const DRIVER_C_PHONE = '+919999000004';

export const PICKUP = { lat: 12.9716, lng: 77.5946 };
export const DROP = { lat: 12.98, lng: 77.6 };

// ── Steps ──

async function ensureRole(phone: string, role: Role): Promise<void> {
  await upsertSession(phone, { role });
}

export async function riderStep(input: RiderInput): Promise<void> {
  await riderStepAs(RIDER_PHONE, input);
}

export async function riderStepAs(phone: string, input: RiderInput): Promise<void> {
  await ensureRole(phone, 'rider');
  await handleRiderMessage(phone, input);
}

export async function driverStep(phone: string, input: DriverInput): Promise<void> {
  await ensureRole(phone, 'driver');
  await handleDriverMessage(phone, input);
}

/** Put a phone at the start of the signup funnel, as the webhook would. */
export async function startAsNewRider(phone: string): Promise<void> {
  await upsertSession(phone, { role: 'rider', state: 'awaiting_name', data: {} });
}

export async function startAsNewDriver(phone: string): Promise<void> {
  await upsertSession(phone, { role: 'driver', state: 'awaiting_driver_name', data: {} });
}

// ── Finders ──

export function findButtonId(prefix: string, toPhone?: string): string | undefined {
  for (let i = messageLog.length - 1; i >= 0; i--) {
    const m = messageLog[i];
    if (toPhone && m.to !== toPhone) continue;
    const msg = m.msg;
    if (msg.kind === 'buttons') {
      for (const b of msg.buttons) if (b.id.startsWith(prefix)) return b.id;
    }
    if (msg.kind === 'list') {
      for (const s of msg.sections) {
        for (const r of s.rows) if (r.id.startsWith(prefix)) return r.id;
      }
    }
  }
  return undefined;
}

/** Like findButtonId, but only looks at messages from index `since` onwards. */
export function findButtonIdSince(
  prefix: string,
  toPhone: string,
  since: number,
): string | undefined {
  for (let i = messageLog.length - 1; i >= since; i--) {
    const m = messageLog[i];
    if (m.to !== toPhone) continue;
    const msg = m.msg;
    if (msg.kind === 'buttons') {
      for (const b of msg.buttons) if (b.id.startsWith(prefix)) return b.id;
    }
    if (msg.kind === 'list') {
      for (const s of msg.sections) {
        for (const r of s.rows) if (r.id.startsWith(prefix)) return r.id;
      }
    }
  }
  return undefined;
}

export function messagesTo(phone: string): CapturedMessage[] {
  return messageLog.filter((m) => m.to === phone);
}

export function messagesSince(n: number): CapturedMessage[] {
  return messageLog.slice(n);
}

export function lastMessage(): CapturedMessage | undefined {
  return messageLog[messageLog.length - 1];
}

export function bodyOf(m: CapturedMessage): string {
  return m.msg.kind === 'location' ? `${m.msg.lat},${m.msg.lng}` : m.msg.body;
}

// ── State ──

export async function stateOf(
  phone: string,
): Promise<{ state: string; role: Role | null; data: Record<string, unknown> } | null> {
  const { data } = await supabaseAdmin
    .from('conversation_sessions')
    .select('state, role, data')
    .eq('phone', phone)
    .maybeSingle();
  return (data as { state: string; role: Role | null; data: Record<string, unknown> } | null) ?? null;
}

// ── DB ──

export function assertDestructiveAllowed(): void {
  const problem = destructiveGuardError({
    allowDestructiveTests: config.allowDestructiveTests,
    testSupabaseUrl: config.testSupabaseUrl,
    liveSupabaseUrl: config.liveSupabaseUrl,
  });
  if (problem) {
    throw new Error(
      problem +
        '\nStart the local stack with `cd server && supabase start`, then set\n' +
        'TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY in .env from\n' +
        '`supabase status`. Tests use those credentials automatically under\n' +
        'NODE_ENV=test and never touch SUPABASE_URL.',
    );
  }
}

/**
 * Pure: decides whether a wipe may run. Exported so the guard itself is tested.
 * The test URL must be set, must differ from the live URL, and the live URL
 * must be known - otherwise a pasted live URL in TEST_SUPABASE_URL would pass.
 */
export function destructiveGuardError(opts: {
  allowDestructiveTests: boolean;
  testSupabaseUrl: string;
  liveSupabaseUrl: string;
}): string | null {
  if (!opts.allowDestructiveTests) {
    return 'truncateAll() is destructive. Set ALLOW_DESTRUCTIVE_TESTS=true in .env to run tests.';
  }
  const norm = (u: string): string => u.trim().replace(/\/+$/, '').toLowerCase();
  if (!opts.testSupabaseUrl || !opts.liveSupabaseUrl) {
    return 'Refusing to wipe the database: TEST_SUPABASE_URL and SUPABASE_URL must both be set.';
  }
  if (norm(opts.testSupabaseUrl) === norm(opts.liveSupabaseUrl)) {
    return 'Refusing to wipe the database: TEST_SUPABASE_URL is the LIVE project. Point it at a separate test project.';
  }
  return null;
}

/**
 * Children before parents - conversation_sessions.current_trip_id references
 * trips, so sessions must go first or the trips delete is rejected by the FK
 * and silently does nothing.
 */
async function setSetting(patch: Record<string, unknown>): Promise<void> {
  const { error } = await supabaseAdmin.from('settings').update(patch).eq('id', true);
  if (error) throw new Error(`setSetting failed: ${error.message}`);
  clearSettingsCache();
}

export async function setFareCheck(value: boolean): Promise<void> {
  await setSetting({ fare_check_enabled: value });
}

/** Scheduling is off by default; suites that exercise it must turn it on. */
export async function setScheduling(value: boolean): Promise<void> {
  await setSetting({ scheduling_enabled: value });
}

export async function setTemplateCap(value: number): Promise<void> {
  await setSetting({ template_leads_per_driver_per_day: value });
}

export async function setHelpline(value: string | null): Promise<void> {
  await setSetting({ helpline: value });
}

/** Disable the quiet window in scheduler tests with `setQuietWindow(0, 0)`. */
export async function setQuietWindow(start: number, end: number): Promise<void> {
  await setSetting({ quiet_hours_start: start, quiet_hours_end: end });
}

export async function setOfficeNumber(value: string | null): Promise<void> {
  await setSetting({ office_number: value });
}

export async function truncateAll(): Promise<void> {
  assertDestructiveAllowed();
  const ZERO = '00000000-0000-0000-0000-000000000000';
  const wipe = async (table: string, column: string, value: string): Promise<void> => {
    const { error } = await supabaseAdmin.from(table).delete().neq(column, value);
    if (error) throw new Error(`truncateAll failed on ${table}: ${error.message}`);
  };
    await wipe('help_requests', 'id', ZERO);
    await wipe('driver_app_sessions', 'token_hash', '__dummy__');
    await wipe('driver_login_codes', 'code_hash', '__dummy__');
    await wipe('role_overrides', 'phone', '__dummy__');
    await wipe('bot_messages', 'id', ZERO);
  await wipe('events', 'id', ZERO);
  await wipe('ratings', 'id', ZERO);
  await wipe('trip_otps', 'trip_id', ZERO);
  await wipe('lead_dispatches', 'id', ZERO);
  await wipe('quotes', 'id', ZERO);
  await wipe('subscriptions', 'id', ZERO);
  await wipe('conversation_sessions', 'phone', '__dummy__');
  await wipe('trips', 'id', ZERO);
  // Rollups reference drivers with a plain FK, so they must go before the
  // parent or the drivers delete is rejected and silently leaves rows behind.
  await wipe('driver_daily', 'driver_id', ZERO);
  await wipe('route_daily', 'cell', '__dummy__');
  await wipe('daily_summary', 'day', '1900-01-01');
    await wipe('drivers', 'phone', '__dummy__');
    await wipe('riders', 'phone', '__dummy__');
    await wipe('town_interest', 'id', ZERO);
    await wipe('landmarks', 'id', ZERO);
    await wipe('localities', 'id', ZERO);
    await wipe('service_areas', 'id', ZERO);
}

export async function seedRider(
  phone = RIDER_PHONE,
  name = 'Sita',
  opts: { areaId?: string | null } = {},
): Promise<string> {
  const { data: existing } = await supabaseAdmin
    .from('riders')
    .select('id')
    .eq('phone', phone)
    .maybeSingle();
  if (existing) {
    if (opts.areaId) await supabaseAdmin.from('riders').update({ area_id: opts.areaId }).eq('phone', phone);
    await upsertSession(phone, { role: 'rider', state: 'idle' });
    return (existing as { id: string }).id;
  }
  const { data } = await supabaseAdmin
    .from('riders')
    .insert({
      id: crypto.randomUUID(),
      phone,
      name,
      preferred_language: 'english',
      ...(opts.areaId ? { area_id: opts.areaId } : {}),
    })
    .select('id')
    .single();
  await upsertSession(phone, { role: 'rider', state: 'idle' });
  return (data as { id: string }).id;
}

export async function seedDriver(
  phone: string,
  opts: {
    name?: string;
    vehicle?: string;
    lat?: number;
    lng?: number;
    radiusKm?: number;
    approved?: boolean;
    subscriptionUntil?: string | null;
    language?: string;
    /** Which town this driver belongs to. NULL = unassigned, never matched by a town. */
    areaId?: string | null;
    /** WhatsApp only delivers free-form within 24h of this. */
    lastReplyAt?: string | null;
  } = {},
): Promise<string> {
  const { data: existing } = await supabaseAdmin
    .from('drivers')
    .select('id')
    .eq('phone', phone)
    .maybeSingle();
  if (existing) {
    await upsertSession(phone, { role: 'driver', state: 'idle' });
    return (existing as { id: string }).id;
  }
  const { data } = await supabaseAdmin
    .from('drivers')
    .insert(
      {
        id: crypto.randomUUID(),
        phone,
        name: opts.name ?? 'Driver',
        vehicle_no: opts.vehicle ?? 'KA-05-1234',
        base_lat: opts.lat ?? PICKUP.lat,
        base_lng: opts.lng ?? PICKUP.lng,
        radius_km: opts.radiusKm ?? 5,
        ...(opts.areaId ? { area_id: opts.areaId } : {}),
        approval_status: opts.approved === false ? 'pending' : 'approved',
        preferred_language: opts.language ?? 'kannada',
        last_reply_at:
          opts.lastReplyAt === null ? null : opts.lastReplyAt ?? new Date().toISOString(),
        subscription_until:
          opts.subscriptionUntil === null
            ? null
            : opts.subscriptionUntil ?? new Date(Date.now() + 30 * 86_400_000).toISOString(),
      },
    )
    .select('id')
    .single();
  await upsertSession(phone, { role: 'driver', state: 'idle' });
  return (data as { id: string }).id;
}

/** Full rider booking path: pickup -> drop -> book now. Returns the trip id. */
export async function postTrip(
  pickup: { lat: number; lng: number } = PICKUP,
  drop: { lat: number; lng: number } = DROP,
): Promise<string> {
  await riderStep({ text: 'auto' });
  await riderStep({ location: pickup });
  await riderStep({ location: drop });
  await riderStep({ text: 'book_now' });
  const s = await stateOf(RIDER_PHONE);
  return s?.data?.pending_trip_id as string;
}

// ── Renderer ──

export function renderLog(): string {
  const out: string[] = [];
  for (const m of messageLog) {
    const head = `[${m.idx}] -> ${m.to}`;
    if (m.msg.kind === 'text') {
      out.push(`${head} TEXT\n  ${m.msg.body}`);
    } else if (m.msg.kind === 'location_request') {
      out.push(`${head} LOCATION REQUEST\n  ${m.msg.body}`);
    } else if (m.msg.kind === 'buttons') {
      out.push(`${head} BUTTONS\n  ${m.msg.body}`);
      for (const b of m.msg.buttons) out.push(`    [${b.title}] -> ${b.id}`);
    } else if (m.msg.kind === 'list') {
      out.push(`${head} LIST\n  ${m.msg.body}`);
      for (const s of m.msg.sections) {
        for (const r of s.rows) out.push(`    - ${r.title} -> ${r.id}`);
      }
    } else {
      out.push(`${head} LOCATION ${m.msg.lat},${m.msg.lng}`);
    }
  }
  return out.join('\n');
}
