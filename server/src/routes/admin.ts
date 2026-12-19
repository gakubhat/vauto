import express, { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { v4 as uuid } from 'uuid';
import { config } from '../config';
import { supabaseAdmin } from '../supabase/client';
import {
  clearRoleOverride,
  clearSettingsCache,
  ensureDriver,
  ensureRider,
  getArea,
  getDriverById,
  getRiderById,
  getRoleOverride,
  getTrip,
  setRoleOverride,
} from '../state/queries';
import { reopenTrip } from '../lib/matching';
import { closeTripByOffice, type OfficeCloseStatus } from '../lib/close-trip';
import { areaError, landmarkError, localityError } from '../lib/places';
import { aggregateDemand, type DemandTrip } from '../lib/analytics';
import {
  FILE_COLUMNS,
  README_TXT,
  coord,
  parseLocalitiesCsv,
  parsePlacesCsv,
  parseTownCsv,
  templateCsv,
  toCsv,
} from '../lib/places-csv';
import { deleteDriverCompletely, deleteRiderCompletely } from '../lib/delete-user';
import { notifyDriverOfApproval } from '../lib/notify-driver';
import { setDriverApproval, type ApprovalAction } from '../lib/approval';
import { buildSettingsPatch } from '../lib/settings';
import { signedUrl } from '../lib/storage';
import { addKycDocument, requestKycDocuments } from '../lib/kyc';
import { recordEvent } from '../lib/events';
import { deleteSession, resetSession } from '../state/store';
import { UnauthorizedError } from '../lib/errors';

export const adminRouter = Router();

function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  try {
    jwt.verify(token, config.jwtSecret);
    next();
  } catch {
    next(new UnauthorizedError('Invalid token'));
  }
}

adminRouter.post('/login', (req: Request, res: Response) => {
  const { phone, password } = req.body as { phone?: string; password?: string };
  if (phone !== config.adminPhone || password !== config.adminPassword) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = jwt.sign({ phone }, config.jwtSecret, { expiresIn: '12h' });
  res.json({ token });
});

adminRouter.get('/me', authenticate, (_req: Request, res: Response) => {
  res.json({ phone: config.adminPhone, allowAdminDelete: config.allowAdminDelete });
});

function assertDeleteAllowed(): void {
  if (!config.allowAdminDelete) {
    throw new UnauthorizedError(
      'User deletion is disabled. Set ALLOW_ADMIN_DELETE=true to enable it.',
    );
  }
}

// ── Dashboard ──────────────────────────────────────────────────────────

/**
 * Applies a town scope to a query. A real id filters to it; the literal
 * `unassigned` keeps only rows with no town, so a filtered list never hides
 * them silently (a driver with no town is never matched by a towned trip).
 */
function applyArea<T extends { eq: (c: string, v: unknown) => T; is: (c: string, v: null) => T }>(
  query: T,
  area: string | undefined,
  column = 'area_id',
): T {
  if (!area) return query;
  if (area === 'unassigned') return query.is(column, null);
  return query.eq(column, area);
}

adminRouter.get('/stats', authenticate, async (req: Request, res: Response) => {
  const { area } = req.query as Record<string, string | undefined>;
  const since = new Date(Date.now() - 86_400_000).toISOString();
  // The people and trip counters honour the town scope, so the dashboard tells
  // the same story as the pages it links to.
  // `scoped` is only for those counts. The KYC and help queues are office-wide
  // work: hiding a pending request because it is in another town would leave it
  // unanswered, so those stay global.
  const count = async (table: string, filter?: [string, unknown], scoped = true): Promise<number> => {
    let q = supabaseAdmin.from(table).select('id', { count: 'exact', head: true });
    if (filter) q = q.eq(filter[0], filter[1] as never);
    if (scoped) q = applyArea(q, area);
    const { count: n } = await q;
    return n ?? 0;
  };

  let statsTrips = supabaseAdmin
    .from('trips')
    .select('id, status, first_quote_at, created_at')
    .gte('created_at', since);
  statsTrips = applyArea(statsTrips, area);
  const { data: tripsToday } = await statsTrips;

  const rows = (tripsToday ?? []) as Array<{
    id: string;
    status: string;
    first_quote_at: string | null;
    created_at: string;
  }>;
  const quoted = rows.filter((r) => r.first_quote_at);
  const timesToFirstQuote = quoted
    .map((r) => new Date(r.first_quote_at as string).getTime() - new Date(r.created_at).getTime())
    .sort((a, b) => a - b);
  const median = timesToFirstQuote.length
    ? timesToFirstQuote[Math.floor(timesToFirstQuote.length / 2)]
    : null;

  res.json({
    trips_today: rows.length,
    completed_today: rows.filter((r) => r.status === 'completed').length,
    expired_today: rows.filter((r) => r.status === 'expired').length,
    unclaimed_rate: rows.length
      ? Math.round((rows.filter((r) => !r.first_quote_at).length / rows.length) * 100)
      : 0,
    median_seconds_to_first_quote: median === null ? null : Math.round(median / 1000),
    pending_kyc: await count('drivers', ['approval_status', 'pending'], false),
    active_drivers: await count('drivers', ['approval_status', 'approved']),
    disputed_open: await count('trips', ['status', 'disputed'], false),
    help_open: await countOpenHelp(),
    riders_total: await count('riders'),
  });
});

async function countOpenHelp(): Promise<number> {
  const { count: n } = await supabaseAdmin
    .from('help_requests')
    .select('id', { count: 'exact', head: true })
    .is('closed_at', null);
  return n ?? 0;
}

// ── Drivers ────────────────────────────────────────────────────────────

adminRouter.get('/drivers', authenticate, async (req: Request, res: Response) => {
  const { approval, subscription, q, area } = req.query as Record<string, string | undefined>;
  let query = supabaseAdmin.from('drivers').select('*').order('created_at', { ascending: false });
  if (approval) query = query.eq('approval_status', approval);
  query = applyArea(query, area);
  if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%,vehicle_no.ilike.%${q}%`);
  const { data } = await query;
  let rows = (data ?? []) as Array<Record<string, unknown>>;
  if (subscription === 'active') {
    rows = rows.filter(
      (r) => !r.subscription_until || new Date(r.subscription_until as string) > new Date(),
    );
  }
  if (subscription === 'lapsed') {
    rows = rows.filter(
      (r) => r.subscription_until && new Date(r.subscription_until as string) <= new Date(),
    );
  }
  res.json(rows);
});

adminRouter.post('/drivers', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const row = {
    id: uuid(),
    phone: b.phone as string,
    name: (b.name as string) ?? null,
    vehicle_no: (b.vehicle_no as string) ?? null,
    base_lat: (b.base_lat as number) ?? null,
    base_lng: (b.base_lng as number) ?? null,
    base_text: (b.base_text as string) ?? null,
    radius_km: (b.radius_km as number) ?? config.defaultRadiusKm,
    // A driver with no town is never offered a trip (D-028) - the form asks.
    area_id: (b.area_id as string) ?? null,
    approval_status: (b.approval_status as string) ?? 'approved',
    kyc_verified_by: config.adminPhone,
    kyc_verified_at: new Date().toISOString(),
    subscription_until:
      (b.subscription_until as string) ??
      new Date(Date.now() + 30 * 86_400_000).toISOString(),
  };
  const { data, error } = await supabaseAdmin.from('drivers').insert(row).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.get('/drivers/:id', authenticate, async (req: Request, res: Response) => {
  const { data: driver } = await supabaseAdmin
    .from('drivers')
    .select('*')
    .eq('id', req.params.id)
    .single();
  if (!driver) return res.status(404).json({ error: 'Not found' });

  const { data: trips } = await supabaseAdmin
    .from('trips')
    .select('*')
    .eq('driver_id', req.params.id)
    .order('created_at', { ascending: false })
    .limit(50);
  const { data: subs } = await supabaseAdmin
    .from('subscriptions')
    .select('*')
    .eq('driver_id', req.params.id)
    .order('paid_at', { ascending: false });
  const { data: dispatches } = await supabaseAdmin
    .from('lead_dispatches')
    .select('id')
    .eq('driver_id', req.params.id);
  const { data: quotes } = await supabaseAdmin
    .from('quotes')
    .select('id, status')
    .eq('driver_id', req.params.id);

  const leads = (dispatches ?? []).length;
  const sent = (quotes ?? []).length;
  const won = (quotes ?? []).filter((q) => q.status === 'accepted').length;

  // The kyc bucket is private - hand the UI signed URLs, not public ones.
  const kycUrls = {
    kyc_aadhaar_url: await signedUrl((driver as Record<string, unknown>).kyc_aadhaar_url as string, config.storageBucketKyc),
    kyc_aadhaar_back_url: await signedUrl((driver as Record<string, unknown>).kyc_aadhaar_back_url as string, config.storageBucketKyc),
    kyc_license_url: await signedUrl((driver as Record<string, unknown>).kyc_license_url as string, config.storageBucketKyc),
    kyc_selfie_url: await signedUrl((driver as Record<string, unknown>).kyc_selfie_url as string, config.storageBucketKyc),
  };

  res.json({
    ...driver,
    ...kycUrls,
    role_override: await getRoleOverride((driver as { phone: string }).phone),
    trips: trips ?? [],
    subscriptions: subs ?? [],
    metrics: {
      leads_sent: leads,
      quotes_sent: sent,
      quotes_won: won,
      response_rate: leads ? Math.round((sent / leads) * 100) : 0,
    },
  });
});

adminRouter.patch('/drivers/:id', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const allowed = [
    'name', 'vehicle_no', 'aadhaar_no', 'vehicle_verified',
    'base_lat', 'base_lng', 'base_text', 'radius_km', 'area_id',
    'preferred_language',
  ];
  if ('preferred_language' in b && b.preferred_language !== 'kannada' && b.preferred_language !== 'english') {
    return res.status(400).json({ error: "preferred_language must be 'kannada' or 'english'" });
  }
  const patch: Record<string, unknown> = {};
  for (const k of allowed) if (k in b) patch[k] = b[k];
  if (patch.vehicle_verified === true) patch.vehicle_verified_at = new Date().toISOString();
  if (patch.vehicle_verified === false) patch.vehicle_verified_at = null;
  const { data, error } = await supabaseAdmin
    .from('drivers')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.post('/drivers/:id/approval', authenticate, async (req: Request, res: Response) => {
  const { action } = req.body as { action?: string };
  if (!['approve', 'reject', 'suspend'].includes(action ?? '')) {
    return res.status(400).json({ error: 'action must be approve, reject or suspend' });
  }
  const result = await setDriverApproval(String(req.params.id), action as ApprovalAction);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  await notifyDriverOfApproval(String(req.params.id), action as 'approve' | 'reject' | 'suspend');
  res.json(result.driver);
});

/**
 * Office uploads a KYC document the driver skipped (or replaces a poor one).
 *
 * The image is the raw request body - one file per request - so no multipart
 * parser is needed. `express.raw` only buffers the accepted image types.
 */
adminRouter.post(
  '/drivers/:id/kyc/:slot',
  authenticate,
  express.raw({
    type: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
    limit: '6mb',
  }),
  async (req: Request, res: Response) => {
    const buffer = req.body as Buffer;
    if (!Buffer.isBuffer(buffer) || buffer.byteLength === 0) {
      return res.status(400).json({ error: 'send the image as the raw request body' });
    }
    const driverId = String(req.params.id);
    const slot = String(req.params.slot);
    const mime = String(req.header('content-type') ?? '').split(';')[0].trim();
    const result = await addKycDocument(driverId, slot, buffer, mime);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    recordEvent('kyc_uploaded', {
      actorRole: 'office',
      actorId: config.adminPhone,
      properties: { driver_id: driverId, slot },
    });
    res.json({ ok: true });
  },
);

/** Ask the driver to (re)send their documents over WhatsApp. */
adminRouter.post('/drivers/:id/request-kyc', authenticate, async (req: Request, res: Response) => {
  const driverId = String(req.params.id);
  const result = await requestKycDocuments(driverId);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  recordEvent('kyc_requested', {
    actorRole: 'office',
    actorId: config.adminPhone,
    properties: { driver_id: driverId },
  });
  res.json({ ok: true });
});

adminRouter.post('/drivers/:id/subscription', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const validUntil = (b.valid_until as string) ?? new Date(Date.now() + 30 * 86_400_000).toISOString();
  const { error: subError } = await supabaseAdmin.from('subscriptions').insert({
    id: uuid(),
    driver_id: req.params.id,
    paid_amount_paise: b.paid_amount_paise as number,
    paid_via: (b.paid_via as string) ?? 'cash',
    valid_until: validUntil,
    recorded_by: config.adminPhone,
  });
  if (subError) return res.status(400).json({ error: subError.message });
  const { data, error } = await supabaseAdmin
    .from('drivers')
    .update({ subscription_until: validUntil })
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

/**
 * Force a phone onto one flow, or clear the override ("auto").
 *
 * Setting the role only in the session is not enough: the session is deleted by
 * the 24h cleanup and role resolution falls back to the tables, flipping the
 * person back. So the choice is stored in `role_overrides`, which resolution
 * consults first, and the target row is created so the flow has a record.
 */
async function applyRoleOverride(
  phone: string,
  role: string,
): Promise<{ ok: true; note: string }> {
  if (role === 'auto') {
    await clearRoleOverride(phone);
    await deleteSession(phone);
    return { ok: true, note: 'Override cleared; the role resolves from the tables again.' };
  }
  if (role !== 'rider' && role !== 'driver') {
    throw new Error('role must be rider, driver or auto');
  }
  await setRoleOverride(phone, role, config.adminPhone);
  if (role === 'driver') await ensureDriver(phone);
  else await ensureRider(phone);
  await deleteSession(phone);
  return { ok: true, note: `Role pinned to ${role}. The next message is handled as ${role}.` };
}

adminRouter.post('/drivers/:id/role', authenticate, async (req: Request, res: Response) => {
  const { role } = req.body as { role?: string };
  const { data: driver } = await supabaseAdmin
    .from('drivers')
    .select('phone')
    .eq('id', req.params.id)
    .single();
  if (!driver) return res.status(404).json({ error: 'Not found' });
  try {
    const result = await applyRoleOverride((driver as { phone: string }).phone, role ?? '');
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

adminRouter.post('/riders/:id/role', authenticate, async (req: Request, res: Response) => {
  const { role } = req.body as { role?: string };
  const { data: rider } = await supabaseAdmin
    .from('riders')
    .select('phone')
    .eq('id', req.params.id)
    .single();
  if (!rider) return res.status(404).json({ error: 'Not found' });
  try {
    const result = await applyRoleOverride((rider as { phone: string }).phone, role ?? '');
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

adminRouter.delete('/drivers/:id', authenticate, async (req: Request, res: Response) => {
  try {
    assertDeleteAllowed();
  } catch (e) {
    return res.status(403).json({ error: (e as Error).message });
  }
  try {
    const result = await deleteDriverCompletely(String(req.params.id));
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

// ── Riders ─────────────────────────────────────────────────────────────

adminRouter.get('/riders', authenticate, async (req: Request, res: Response) => {
  const { q, area } = req.query as Record<string, string | undefined>;
  let query = supabaseAdmin.from('riders').select('*').order('created_at', { ascending: false });
  query = applyArea(query, area);
  if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%`);
  const { data } = await query;
  res.json(data ?? []);
});

adminRouter.get('/riders/:id', authenticate, async (req: Request, res: Response) => {
  const { data: rider } = await supabaseAdmin
    .from('riders')
    .select('*')
    .eq('id', req.params.id)
    .single();
  if (!rider) return res.status(404).json({ error: 'Not found' });
  const { data: trips } = await supabaseAdmin
    .from('trips')
    .select('*')
    .eq('rider_id', req.params.id)
    .order('created_at', { ascending: false })
    .limit(50);
  res.json({
    ...rider,
    role_override: await getRoleOverride((rider as { phone: string }).phone),
    trips: trips ?? [],
  });
});

adminRouter.patch('/riders/:id', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const allowed = ['name', 'area_id', 'home_lat', 'home_lng', 'home_text', 'preferred_language'];
  if ('preferred_language' in b && b.preferred_language !== 'kannada' && b.preferred_language !== 'english') {
    return res.status(400).json({ error: "preferred_language must be 'kannada' or 'english'" });
  }
  const patch: Record<string, unknown> = {};
  for (const k of allowed) if (k in b) patch[k] = b[k];
  const { data, error } = await supabaseAdmin
    .from('riders')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.delete('/riders/:id', authenticate, async (req: Request, res: Response) => {
  try {
    assertDeleteAllowed();
  } catch (e) {
    return res.status(403).json({ error: (e as Error).message });
  }
  try {
    const result = await deleteRiderCompletely(String(req.params.id));
    res.json(result);
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
  }
});

// ── Trips ──────────────────────────────────────────────────────────────

const TRIPS_PAGE_SIZE = 100;

adminRouter.get('/trips', authenticate, async (req: Request, res: Response) => {
  const { status, q, page, area } = req.query as Record<string, string | undefined>;
  const p = Math.max(1, Math.floor(Number(page ?? 1)) || 1);

  let query = supabaseAdmin.from('trips').select('*');
  if (status) query = query.eq('status', status);
  // trips.area_id is the town at booking - a snapshot, so history stays
  // correct even after the rider moves.
  query = applyArea(query, area);

  // Search by trip number or by the rider's name/phone. The filter must run in
  // the database, not in memory, or pagination would skip matches on later pages.
  if (q) {
    const { data: riders } = await supabaseAdmin
      .from('riders')
      .select('id')
      .or(`name.ilike.%${q}%,phone.ilike.%${q}%`);
    const ids = ((riders ?? []) as Array<{ id: string }>).map((r) => r.id);
    const num = Number(q);
    const isNum = Number.isInteger(num);
    if (ids.length && isNum) {
      query = query.or(`rider_id.in.(${ids.join(',')}),trip_number.eq.${num}`);
    } else if (ids.length) {
      query = query.in('rider_id', ids);
    } else if (isNum) {
      query = query.eq('trip_number', num);
    } else {
      return res.json([]);
    }
  }

  const from = (p - 1) * TRIPS_PAGE_SIZE;
  const { data } = await query
    .order('created_at', { ascending: false })
    .range(from, from + TRIPS_PAGE_SIZE - 1);
  res.json(data ?? []);
});

adminRouter.get('/trips/:id', authenticate, async (req: Request, res: Response) => {
  const { data: trip } = await supabaseAdmin
    .from('trips')
    .select('*')
    .eq('id', req.params.id)
    .single();
  if (!trip) return res.status(404).json({ error: 'Not found' });
  const { data: quotes } = await supabaseAdmin
    .from('quotes')
    .select('*')
    .eq('trip_id', req.params.id);
  const { data: dispatches } = await supabaseAdmin
    .from('lead_dispatches')
    .select('*')
    .eq('trip_id', req.params.id);
  const { data: events } = await supabaseAdmin
    .from('events')
    .select('*')
    .eq('trip_id', req.params.id)
    .order('at', { ascending: true });
  const { data: messages } = await supabaseAdmin
    .from('bot_messages')
    .select('*')
    .eq('trip_id', req.params.id)
    .order('created_at', { ascending: true });
  const row = trip as { area_id: string | null; rider_id: string; driver_id: string | null };
  // Names, not opaque ids: the office works from who the person is.
  const rider = await getRiderById(row.rider_id);
  const driver = row.driver_id ? await getDriverById(row.driver_id) : null;
  res.json({
    ...trip,
    area_name: row.area_id ? ((await getArea(row.area_id))?.name ?? null) : null,
    rider_name: rider?.name ?? null,
    rider_phone: rider?.phone ?? null,
    driver_name: driver?.name ?? null,
    driver_phone: driver?.phone ?? null,
    quotes: quotes ?? [],
    dispatches: dispatches ?? [],
    events: events ?? [],
    messages: messages ?? [],
  });
});

adminRouter.post('/trips/:id/status', authenticate, async (req: Request, res: Response) => {
  const { status, reason, resolution_note } = req.body as {
    status?: string;
    reason?: string;
    resolution_note?: string;
  };
  const allowed = ['cancelled', 'completed', 'disputed', 'expired', 'open'];
  if (!status || !allowed.includes(status)) {
    return res.status(400).json({ error: `status must be one of ${allowed.join(', ')}` });
  }

  const id = String(req.params.id);
  const before = await getTrip(id);
  if (!before) return res.status(404).json({ error: 'trip not found' });

  // Reopening is not a status flip: reset the trip and re-dispatch. A plain
  // flip would bring a finished trip back `open` with `leads_dispatched` still
  // set and nobody told, blocking the rider on a trip no driver can quote.
  if (status === 'open') {
    if (before.status !== 'open') {
      const ok = await reopenTrip(before);
      if (!ok) return res.status(500).json({ error: 'could not reopen trip' });
    }
    const { data } = await supabaseAdmin.from('trips').select().eq('id', id).single();
    return res.json(data);
  }

  // Every close goes through one place: status, both parties told, and both
  // sessions reset. A bare row update used to strand the rider in their old
  // state and leave the driver riding to a pickup that no longer existed.
  const ok = await closeTripByOffice(before, status as OfficeCloseStatus, {
    reason,
    note: typeof resolution_note === 'string' ? resolution_note : '',
  });
  if (!ok) return res.status(400).json({ error: 'could not update trip' });

  const { data } = await supabaseAdmin.from('trips').select().eq('id', id).single();
  res.json(data);
});

// ── Recovery ───────────────────────────────────────────────────────────
//
// For less tech-literate users, a stuck session is indistinguishable from a
// broken bot: they send a message and nothing sensible comes back. The office
// must be able to put someone back to a known-good state without a deploy.

/**
 * Reset (or clear) one person's conversation session.
 *
 * `to: 'idle'` keeps the row but wipes `data` and `current_trip_id` - the fix
 * for a stale `pending_trip_id` or a state the flow no longer handles.
 * `to: 'clear'` deletes the row entirely, so the next message re-resolves the
 * role from `riders`/`drivers` and the signup states are skipped.
 *
 * Deliberately does NOT touch trips. A live trip is separate state, and
 * force-closing it is a decision for Trip Detail where the office can see it.
 */
adminRouter.post('/sessions/:phone/reset', authenticate, async (req: Request, res: Response) => {
  const phone = String(req.params.phone);
  const { to } = req.body as { to?: string };

  const { data: existing } = await supabaseAdmin
    .from('conversation_sessions')
    .select('phone, state, role, current_trip_id, data')
    .eq('phone', phone)
    .maybeSingle();

  const session = existing as
    | { phone: string; state: string; role: string | null; current_trip_id: string | null; data: Record<string, unknown> }
    | null;

  if (to === 'clear') {
    await deleteSession(phone);
    return res.json({
      ok: true,
      action: 'cleared',
      note: 'Session deleted. The next message re-resolves the role from the riders/drivers tables.',
      previous: session,
    });
  }

  // Default is the safe one: keep the row, wipe the volatile bits.
  await resetSession(phone, {
    state: 'idle',
    role: (session?.role as 'rider' | 'driver' | null) ?? null,
    current_trip_id: null,
    data: {},
  });
  res.json({
    ok: true,
    action: 'reset',
    note: 'State set to idle with a clean data object. The trip, if any, is untouched.',
    previous: session,
  });
});

/** Everything the office needs to diagnose one person, in one call. */
adminRouter.get('/recover/:phone', authenticate, async (req: Request, res: Response) => {
  const phone = String(req.params.phone);

  const [sessionRes, riderRes, driverRes, helpRes, override] = await Promise.all([
    supabaseAdmin.from('conversation_sessions').select('*').eq('phone', phone).maybeSingle(),
    supabaseAdmin.from('riders').select('id, name').eq('phone', phone).maybeSingle(),
    supabaseAdmin.from('drivers').select('id, name, approval_status').eq('phone', phone).maybeSingle(),
    supabaseAdmin
      .from('help_requests')
      .select('id, source, opened_at')
      .eq('phone', phone)
      .is('closed_at', null),
    getRoleOverride(phone),
  ]);

  const session = sessionRes.data as Record<string, unknown> | null;
  const rider = riderRes.data as { id: string; name: string | null } | null;
  const driver = driverRes.data as { id: string; name: string | null } | null;

  // A live trip blocks a new booking via one_active_trip_per_rider / _driver.
  // The rider is blocked by an unconfirmed `in_progress` trip and by `disputed`;
  // the driver is freed at DONE (`done_at` set) and by a dispute.
  let blockingTrip: Record<string, unknown> | null = null;
  const ownerId = rider?.id ?? driver?.id;
  if (ownerId) {
    const col = rider ? 'rider_id' : 'driver_id';
    const statuses = rider
      ? ['open', 'assigned', 'arrived', 'in_progress', 'disputed']
      : ['assigned', 'arrived', 'in_progress'];
    let blockingQuery = supabaseAdmin
      .from('trips')
      .select('id, trip_number, status, created_at')
      .eq(col, ownerId)
      .in('status', statuses);
    if (!rider) blockingQuery = blockingQuery.is('done_at', null);
    const { data } = await blockingQuery
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    blockingTrip = (data as Record<string, unknown> | null) ?? null;
  }

  const problems: string[] = [];
  if (!session) problems.push('No session row — the row was deleted by the 24h cleanup or never created.');
  if (session && !session.role) problems.push('Session has no role — the person will be asked Rider/Driver again.');
  if (session && session.data && (session.data as Record<string, unknown>).pending_trip_id && !blockingTrip) {
    problems.push('Stale pending_trip_id with no matching live trip — cancel and status will misbehave.');
  }
  if (blockingTrip && blockingTrip.status === 'disputed') {
    problems.push('A disputed trip is blocking a new booking. Close it in Trip Detail.');
  }
  if (!rider && !driver) problems.push('Phone is in neither riders nor drivers — they will go through signup again.');

  res.json({
    phone,
    session,
    rider,
    driver,
    role_override: override,
    help_open: helpRes.data ?? [],
    blocking_trip: blockingTrip,
    problems,
    session_age_seconds: session?.updated_at
      ? Math.round((Date.now() - new Date(session.updated_at as string).getTime()) / 1000)
      : null,
  });
});

// ── Debugging surfaces ─────────────────────────────────────────────────

adminRouter.get('/sessions', authenticate, async (_req: Request, res: Response) => {
  const { data } = await supabaseAdmin
    .from('conversation_sessions')
    .select('*')
    .order('updated_at', { ascending: false });
  res.json(data ?? []);
});

// ── Help requests ──────────────────────────────────────────────────────

/** Open requests first (oldest waiting at the top), then the recently closed. */
adminRouter.get('/help', authenticate, async (req: Request, res: Response) => {
  const { open } = req.query as Record<string, string | undefined>;
  let query = supabaseAdmin
    .from('help_requests')
    .select('*')
    .order('opened_at', { ascending: true })
    .limit(200);
  if (open === '1') query = query.is('closed_at', null);
  const { data } = await query;
  const rows = ((data ?? []) as Array<{ closed_at: string | null; phone: string }>).sort((a, b) => {
    if (!a.closed_at && b.closed_at) return -1;
    if (a.closed_at && !b.closed_at) return 1;
    return 0;
  });

  // Attach the last couple of messages so the office has context without a
  // second click. Same transcript the Sessions page shows.
  const withContext = await Promise.all(
    rows.map(async (r) => {
      const { data: messages } = await supabaseAdmin
        .from('bot_messages')
        .select('direction, body, created_at')
        .eq('phone', r.phone)
        .order('created_at', { ascending: false })
        .limit(3);
      return { ...r, recent: (messages ?? []).reverse() };
    }),
  );
  res.json(withContext);
});

adminRouter.post('/help/:id/close', authenticate, async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin
    .from('help_requests')
    .update({ closed_at: new Date().toISOString(), closed_by: config.adminPhone })
    .eq('id', req.params.id)
    .is('closed_at', null)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.post('/help/:id/reopen', authenticate, async (req: Request, res: Response) => {
  const { data, error } = await supabaseAdmin
    .from('help_requests')
    .update({ closed_at: null, closed_by: null })
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.get('/events', authenticate, async (req: Request, res: Response) => {
  const { trip_id } = req.query as Record<string, string | undefined>;
  let query = supabaseAdmin.from('events').select('*').order('at', { ascending: false }).limit(200);
  if (trip_id) query = query.eq('trip_id', trip_id);
  const { data } = await query;
  res.json(data ?? []);
});

adminRouter.get('/messages', authenticate, async (req: Request, res: Response) => {
  const { phone } = req.query as Record<string, string | undefined>;
  if (!phone) return res.status(400).json({ error: 'phone required' });
  const { data } = await supabaseAdmin
    .from('bot_messages')
    .select('*')
    .eq('phone', phone)
    .order('created_at', { ascending: true })
    .limit(200);
  res.json(data ?? []);
});

// ── Settings ───────────────────────────────────────────────────────────

adminRouter.get('/settings', authenticate, async (_req: Request, res: Response) => {
  const { data } = await supabaseAdmin.from('settings').select('*').eq('id', true).single();
  res.json(data);
});

adminRouter.put('/settings', authenticate, async (req: Request, res: Response) => {
  const { patch, error: validationError } = buildSettingsPatch(req.body as Record<string, unknown>);
  if (validationError) return res.status(400).json({ error: validationError });

  const { data, error } = await supabaseAdmin
    .from('settings')
    .update(patch)
    .eq('id', true)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  clearSettingsCache();
  res.json(data);
});

// ── Towns, localities and places ────────────────────────────────────────

adminRouter.get('/areas', authenticate, async (_req: Request, res: Response) => {
  const { data } = await supabaseAdmin.from('service_areas').select('*').order('name');
  res.json(data ?? []);
});

adminRouter.post('/areas', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const problem = areaError(b, false);
  if (problem) return res.status(400).json({ error: problem });
  const { data, error } = await supabaseAdmin
    .from('service_areas')
    .insert({
      id: uuid(),
      name: (b.name as string).trim(),
      name_kn: (b.name_kn as string | null) ?? null,
      centre_lat: b.centre_lat as number,
      centre_lng: b.centre_lng as number,
      radius_km: b.radius_km as number,
      place_snap_km: (b.place_snap_km as number | undefined) ?? 1,
      active: (b.active as boolean | undefined) ?? true,
    })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.patch('/areas/:id', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const problem = areaError(b, true);
  if (problem) return res.status(400).json({ error: problem });
  const allowed = [
    'name',
    'name_kn',
    'centre_lat',
    'centre_lng',
    'radius_km',
    'place_snap_km',
    'active',
  ];
  const patch: Record<string, unknown> = {};
  for (const k of allowed) if (k in b) patch[k] = b[k];
  if (typeof patch.name === 'string') patch.name = patch.name.trim();
  const { data, error } = await supabaseAdmin
    .from('service_areas')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.get('/areas/:id/localities', authenticate, async (req: Request, res: Response) => {
  const { data } = await supabaseAdmin
    .from('localities')
    .select('*')
    .eq('area_id', req.params.id)
    .order('sort_order')
    .order('name');
  res.json(data ?? []);
});

adminRouter.post('/areas/:id/localities', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const problem = localityError(b, false);
  if (problem) return res.status(400).json({ error: problem });
  const { data, error } = await supabaseAdmin
    .from('localities')
    .insert({
      id: uuid(),
      area_id: req.params.id,
      name: (b.name as string).trim(),
      name_kn: (b.name_kn as string | null) ?? null,
      centre_lat: (b.centre_lat as number | null) ?? null,
      centre_lng: (b.centre_lng as number | null) ?? null,
      active: (b.active as boolean | undefined) ?? true,
      sort_order: (b.sort_order as number | undefined) ?? 0,
    })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.patch('/localities/:id', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const problem = localityError(b, true);
  if (problem) return res.status(400).json({ error: problem });
  const allowed = ['name', 'name_kn', 'centre_lat', 'centre_lng', 'active', 'sort_order'];
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const k of allowed) if (k in b) patch[k] = b[k];
  if (typeof patch.name === 'string') patch.name = patch.name.trim();
  const { data, error } = await supabaseAdmin
    .from('localities')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

/**
 * Delete a locality. Its places are not deleted: the FK moves them to town
 * level, so the office is told how many moved (the dashboard asks for a second
 * confirmation that states this count).
 */
adminRouter.delete('/localities/:id', authenticate, async (req: Request, res: Response) => {
  const { count } = await supabaseAdmin
    .from('landmarks')
    .select('id', { count: 'exact', head: true })
    .eq('locality_id', req.params.id);
  const { error } = await supabaseAdmin.from('localities').delete().eq('id', req.params.id);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ ok: true, moved_places: count ?? 0 });
});

/** Every place in a town, with the trip count that decides hide-or-delete. */
adminRouter.get('/areas/:id/places', authenticate, async (req: Request, res: Response) => {
  const { data } = await supabaseAdmin
    .from('landmarks')
    .select('*')
    .eq('area_id', req.params.id)
    .order('sort_order')
    .order('name');
  const { data: trips } = await supabaseAdmin
    .from('trips')
    .select('pickup_landmark_id, drop_landmark_id')
    .eq('area_id', req.params.id);
  const used = new Map<string, number>();
  for (const t of (trips ?? []) as Array<{ pickup_landmark_id: string | null; drop_landmark_id: string | null }>) {
    for (const id of [t.pickup_landmark_id, t.drop_landmark_id]) {
      if (id) used.set(id, (used.get(id) ?? 0) + 1);
    }
  }
  res.json(
    ((data ?? []) as Array<{ id: string }>).map((p) => ({ ...p, trip_count: used.get(p.id) ?? 0 })),
  );
});

adminRouter.post('/areas/:id/places', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const problem = landmarkError(b, false);
  if (problem) return res.status(400).json({ error: problem });
  const { data, error } = await supabaseAdmin
    .from('landmarks')
    .insert({
      id: uuid(),
      area_id: req.params.id,
      locality_id: (b.locality_id as string | null) ?? null,
      name: (b.name as string).trim(),
      name_kn: (b.name_kn as string | null) ?? null,
      lat: b.lat as number,
      lng: b.lng as number,
      active: (b.active as boolean | undefined) ?? true,
      sort_order: (b.sort_order as number | undefined) ?? 0,
    })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

adminRouter.patch('/landmarks/:id', authenticate, async (req: Request, res: Response) => {
  const b = req.body as Record<string, unknown>;
  const problem = landmarkError(b, true);
  if (problem) return res.status(400).json({ error: problem });
  const allowed = ['name', 'name_kn', 'lat', 'lng', 'locality_id', 'active', 'sort_order'];
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const k of allowed) if (k in b) patch[k] = b[k];
  if (typeof patch.name === 'string') patch.name = patch.name.trim();
  const { data, error } = await supabaseAdmin
    .from('landmarks')
    .update(patch)
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

/**
 * A place that trips reference is hidden, never deleted: the trip keeps its id
 * and its snapshot text, and an old trip still reads correctly. Only an unused
 * place can be deleted (D-012).
 */
adminRouter.delete('/landmarks/:id', authenticate, async (req: Request, res: Response) => {
  const { count } = await supabaseAdmin
    .from('trips')
    .select('id', { count: 'exact', head: true })
    .or(`pickup_landmark_id.eq.${req.params.id},drop_landmark_id.eq.${req.params.id}`);
  const tripCount = count ?? 0;
  if (tripCount > 0) {
    return res.status(409).json({
      error: `This place was used by ${tripCount} trip${tripCount === 1 ? '' : 's'} - hide it instead`,
      trip_count: tripCount,
    });
  }
  const { error } = await supabaseAdmin.from('landmarks').delete().eq('id', req.params.id);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ ok: true });
});

// ── Town data files: export, templates, import ─────────────────────────

const PLACE_FILES = ['towns', 'localities', 'places'] as const;
type PlaceFileParam = (typeof PLACE_FILES)[number];
const isPlaceFile = (v: unknown): v is PlaceFileParam => PLACE_FILES.includes(v as PlaceFileParam);
const flag = (v: boolean): string => (v ? 'true' : 'false');

interface LocalityRow {
  id: string;
  name: string;
  name_kn: string | null;
  centre_lat: number | null;
  centre_lng: number | null;
  active: boolean;
  sort_order: number;
}

interface PlaceRow {
  id: string;
  name: string;
  name_kn: string | null;
  lat: number;
  lng: number;
  locality_id: string | null;
  active: boolean;
  sort_order: number;
}

adminRouter.get('/areas/:id/export', authenticate, async (req: Request, res: Response) => {
  const file = req.query.file;
  if (!isPlaceFile(file)) {
    return res.status(400).json({ error: 'file must be towns, localities or places' });
  }
  const area = await getArea(String(req.params.id));
  if (!area) return res.status(404).json({ error: 'Town not found' });

  let csv: string;
  if (file === 'towns') {
    csv = toCsv(FILE_COLUMNS.towns, [
      [area.id, area.name, area.name_kn, Number(area.place_snap_km), flag(area.active)],
    ]);
  } else if (file === 'localities') {
    const { data } = await supabaseAdmin
      .from('localities')
      .select('*')
      .eq('area_id', area.id)
      .order('sort_order')
      .order('name');
    csv = toCsv(
      FILE_COLUMNS.localities,
      ((data ?? []) as LocalityRow[]).map((l) => [
        l.id,
        l.name,
        l.name_kn,
        l.centre_lat === null ? '' : coord(l.centre_lat),
        l.centre_lng === null ? '' : coord(l.centre_lng),
        flag(l.active),
        l.sort_order,
      ]),
    );
  } else {
    const [{ data: places }, { data: localities }] = await Promise.all([
      supabaseAdmin.from('landmarks').select('*').eq('area_id', area.id).order('sort_order').order('name'),
      supabaseAdmin.from('localities').select('id, name').eq('area_id', area.id),
    ]);
    const nameById = new Map(((localities ?? []) as Array<{ id: string; name: string }>).map((l) => [l.id, l.name]));
    csv = toCsv(
      FILE_COLUMNS.places,
      ((places ?? []) as PlaceRow[]).map((p) => [
        p.id,
        p.name,
        p.name_kn,
        coord(p.lat),
        coord(p.lng),
        p.locality_id ? (nameById.get(p.locality_id) ?? '') : '',
        flag(p.active),
        p.sort_order,
      ]),
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${file}.csv"`);
  res.send(csv);
});

adminRouter.get('/areas/:id/templates', authenticate, (req: Request, res: Response) => {
  const file = req.query.file;
  if (file === 'readme') {
    res.type('text/plain; charset=utf-8');
    return res.send(README_TXT);
  }
  if (!isPlaceFile(file)) {
    return res.status(400).json({ error: 'file must be towns, localities, places or readme' });
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.send(templateCsv(file));
});

/**
 * Import one CSV file for a town. The whole file is validated first: any error
 * means nothing is written and every error comes back with its line number.
 * Order matters across requests - localities before places - because a place
 * names its locality by name.
 */
adminRouter.post('/areas/:id/import', authenticate, async (req: Request, res: Response) => {
  const { file, csv } = req.body as { file?: unknown; csv?: unknown };
  if (!isPlaceFile(file)) {
    return res.status(400).json({ error: 'file must be towns, localities or places' });
  }
  if (typeof csv !== 'string' || !csv.trim()) {
    return res.status(400).json({ error: 'csv (text) is required' });
  }
  const area = await getArea(String(req.params.id));
  if (!area) return res.status(404).json({ error: 'Town not found' });
  const centre = { lat: area.centre_lat, lng: area.centre_lng };
  const radiusKm = area.radius_km;
  const nowIso = new Date().toISOString();

  if (file === 'towns') {
    const r = parseTownCsv(csv, area.id);
    if (r.errors.length) return res.status(400).json({ error: 'Nothing was imported', errors: r.errors });
    const row = r.rows[0];
    const { error } = await supabaseAdmin
      .from('service_areas')
      .update({ name: row.name, name_kn: row.name_kn, place_snap_km: row.place_snap_km, active: row.active })
      .eq('id', area.id);
    if (error) return res.status(400).json({ error: error.message });
    return res.json({ file, added: 0, updated: 1, skipped: 0, warnings: [], no_kannada: [] });
  }

  if (file === 'localities') {
    const { data: existing } = await supabaseAdmin
      .from('localities')
      .select('id, name')
      .eq('area_id', area.id);
    const r = parseLocalitiesCsv(
      csv,
      (existing ?? []) as Array<{ id: string; name: string }>,
      centre,
      radiusKm,
    );
    if (r.errors.length) return res.status(400).json({ error: 'Nothing was imported', errors: r.errors });
    let added = 0;
    let updated = 0;
    for (const row of r.rows) {
      const patch = {
        name: row.name,
        name_kn: row.name_kn,
        centre_lat: row.centre_lat,
        centre_lng: row.centre_lng,
        active: row.active,
        sort_order: row.sort_order,
        updated_at: nowIso,
      };
      const { error } = row.id
        ? await supabaseAdmin.from('localities').update(patch).eq('id', row.id).eq('area_id', area.id)
        : await supabaseAdmin.from('localities').insert({ id: uuid(), area_id: area.id, ...patch });
      if (error) return res.status(400).json({ error: `line ${row.line}: ${error.message}` });
      if (row.id) updated += 1;
      else added += 1;
    }
    return res.json({ file, added, updated, skipped: 0, warnings: r.warnings, no_kannada: [] });
  }

  const [{ data: localities }, { data: places }] = await Promise.all([
    supabaseAdmin.from('localities').select('id, name').eq('area_id', area.id),
    supabaseAdmin.from('landmarks').select('id, name, locality_id').eq('area_id', area.id),
  ]);
  const localityList = (localities ?? []) as Array<{ id: string; name: string }>;
  const r = parsePlacesCsv(
    csv,
    localityList,
    (places ?? []) as Array<{ id: string; name: string; locality_id: string | null }>,
    centre,
    radiusKm,
  );
  if (r.errors.length) return res.status(400).json({ error: 'Nothing was imported', errors: r.errors });
  const idByName = new Map(localityList.map((l) => [l.name.toLowerCase(), l.id]));
  let added = 0;
  let updated = 0;
  for (const row of r.rows) {
    const patch = {
      name: row.name,
      name_kn: row.name_kn,
      lat: row.lat,
      lng: row.lng,
      locality_id: row.locality ? (idByName.get(row.locality.toLowerCase()) ?? null) : null,
      active: row.active,
      sort_order: row.sort_order,
      updated_at: nowIso,
    };
    const { error } = row.id
      ? await supabaseAdmin.from('landmarks').update(patch).eq('id', row.id).eq('area_id', area.id)
      : await supabaseAdmin.from('landmarks').insert({ id: uuid(), area_id: area.id, ...patch });
    if (error) return res.status(400).json({ error: `line ${row.line}: ${error.message}` });
    if (row.id) updated += 1;
    else added += 1;
  }
  res.json({ file, added, updated, skipped: 0, warnings: r.warnings, no_kannada: r.noKannada });
});

/** Towns riders asked for that we do not serve yet, most-asked first. */
adminRouter.get('/town-interest', authenticate, async (_req: Request, res: Response) => {
  const { data } = await supabaseAdmin
    .from('town_interest')
    .select('area_id, town_text, created_at, service_areas(name)');
  const rows = (data ?? []) as Array<{
    area_id: string | null;
    town_text: string | null;
    created_at: string;
    // A to-one embed, but PostgREST types it as an array.
    service_areas: Array<{ name: string }> | null;
  }>;
  const byTown = new Map<string, { town: string; count: number; last: string }>();
  for (const r of rows) {
    const town = r.service_areas?.[0]?.name ?? r.town_text ?? 'Unnamed town';
    const key = town.toLowerCase();
    const cur = byTown.get(key) ?? { town, count: 0, last: r.created_at };
    cur.count += 1;
    if (r.created_at > cur.last) cur.last = r.created_at;
    byTown.set(key, cur);
  }
  res.json([...byTown.values()].sort((a, b) => b.count - a.count));
});

// ── Analytics ──────────────────────────────────────────────────────────

adminRouter.get('/analytics/funnel', authenticate, async (req: Request, res: Response) => {
  const { area } = req.query as Record<string, string | undefined>;
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  let funnelQuery = supabaseAdmin
    .from('trips')
    .select('id, status, first_quote_at, assigned_at, completed_at')
    .gte('created_at', since);
  funnelQuery = applyArea(funnelQuery, area);
  const { data: trips } = await funnelQuery;
  const rows = (trips ?? []) as Array<Record<string, string | null>>;
  const total = rows.length;
  res.json({
    trips: total,
    got_quote: rows.filter((r) => r.first_quote_at).length,
    assigned: rows.filter((r) => r.assigned_at).length,
    completed: rows.filter((r) => r.completed_at).length,
    unclaimed: rows.filter((r) => !r.first_quote_at).length,
  });
});

adminRouter.get('/analytics/drivers', authenticate, async (req: Request, res: Response) => {
  const { days, area } = req.query as Record<string, string | undefined>;
  const window = Math.min(Math.max(Number(days ?? 30) || 30, 1), 365);
  const since = new Date(Date.now() - window * 86_400_000).toISOString();

  let driverQuery = supabaseAdmin
    .from('drivers')
    .select('id, name, phone, vehicle_no, approval_status, subscription_until, rating_avg, base_lat, base_lng, radius_km, area_id')
    .eq('approval_status', 'approved');
  driverQuery = applyArea(driverQuery, area);
  const { data: drivers } = await driverQuery;

  // Leads and quotes are scoped through their trip's town, so a town view
  // counts only work that happened in that town.
  const tripIdsInArea = async (): Promise<string[] | null> => {
    if (!area) return null;
    let q = supabaseAdmin.from('trips').select('id');
    q = applyArea(q, area);
    const { data } = await q;
    return ((data ?? []) as Array<{ id: string }>).map((r) => r.id);
  };
  const scopedTripIds = await tripIdsInArea();

  let dispatchQuery = supabaseAdmin.from('lead_dispatches').select('driver_id').gte('sent_at', since);
  let quoteQuery = supabaseAdmin.from('quotes').select('driver_id, status').gte('created_at', since);
  if (scopedTripIds) {
    dispatchQuery = dispatchQuery.in('trip_id', scopedTripIds);
    quoteQuery = quoteQuery.in('trip_id', scopedTripIds);
  }
  const { data: dispatches } = await dispatchQuery;
  const { data: quotes } = await quoteQuery;

  const leadsBy = new Map<string, number>();
  for (const d of (dispatches ?? []) as Array<{ driver_id: string }>) {
    leadsBy.set(d.driver_id, (leadsBy.get(d.driver_id) ?? 0) + 1);
  }
  const quotesBy = new Map<string, number>();
  for (const q of (quotes ?? []) as Array<{ driver_id: string; status: string }>) {
    quotesBy.set(q.driver_id, (quotesBy.get(q.driver_id) ?? 0) + 1);
  }

  const rows = ((drivers ?? []) as Array<Record<string, unknown>>).map((d) => {
    const id = d.id as string;
    const leads = leadsBy.get(id) ?? 0;
    const sent = quotesBy.get(id) ?? 0;
    return {
      id,
      name: d.name,
      phone: d.phone,
      vehicle_no: d.vehicle_no,
      rating_avg: d.rating_avg,
      // For the supply map: where the driver waits and how far he covers.
      base_lat: d.base_lat,
      base_lng: d.base_lng,
      radius_km: d.radius_km,
      area_id: d.area_id,
      leads_sent: leads,
      quotes_sent: sent,
      response_rate: leads ? Math.round((sent / leads) * 100) : 0,
    };
  });
  rows.sort((a, b) => b.response_rate - a.response_rate);
  res.json(rows);
});

adminRouter.get('/analytics/rollups', authenticate, async (req: Request, res: Response) => {
  const { days } = req.query as Record<string, string | undefined>;
  const limit = Math.min(Number(days ?? 7), 90);
  const { data } = await supabaseAdmin
    .from('daily_summary')
    .select('*')
    .order('day', { ascending: false })
    .limit(limit);
  res.json(data ?? []);
});

adminRouter.post('/analytics/rollup', authenticate, async (req: Request, res: Response) => {
  const { day } = req.body as { day?: string };
  const target = day ?? new Date().toISOString().slice(0, 10);
  const { error } = await supabaseAdmin.rpc('v3_rollup_day', { p_day: target });
  if (error) return res.status(400).json({ error: error.message });
  res.json({ ok: true, day: target });
});

adminRouter.get('/analytics/areas', authenticate, async (req: Request, res: Response) => {
  const { days, area } = req.query as Record<string, string | undefined>;
  const window = Math.min(Math.max(Number(days ?? 30) || 30, 1), 365);
  const since = new Date(Date.now() - window * 86_400_000).toISOString();
  let areaQuery = supabaseAdmin
    .from('trips')
    .select(
      'id, status, pickup_lat, pickup_lng, pickup_landmark_id, pickup_locality_id, drop_landmark_id, drop_locality_id, drop_lat, drop_lng, drop_text',
    )
    .gte('created_at', since);
  areaQuery = applyArea(areaQuery, area);
  const { data: trips } = await areaQuery;
  const agg = aggregateDemand((trips ?? []) as DemandTrip[]);

  // Hotspot density: how often each landmark was chosen, and how many of those
  // trips got no quote - a hotspot with many asks but no supply is the signal.
  const localityIds = [...new Set([...agg.byLocality.keys(), ...agg.areaDropTrips.keys()])];
  const [{ data: lm }, { data: lc }] = await Promise.all([
    agg.byLandmark.size > 0
      ? supabaseAdmin
          .from('landmarks')
          .select('id, name, name_kn, lat, lng')
          .in('id', [...agg.byLandmark.keys()])
      : Promise.resolve({ data: [] }),
    localityIds.length > 0
      ? supabaseAdmin.from('localities').select('id, name, name_kn').in('id', localityIds)
      : Promise.resolve({ data: [] }),
  ]);
  const landmarks = (
    (lm ?? []) as Array<{ id: string; name: string; name_kn: string | null; lat: number; lng: number }>
  )
    .map((l) => ({ ...l, ...(agg.byLandmark.get(l.id) ?? { trips: 0, unclaimed: 0 }) }))
    .sort((a, b) => b.trips - a.trips);
  const localities = ((lc ?? []) as Array<{ id: string; name: string; name_kn: string | null }>)
    .map((l) => ({
      ...l,
      ...(agg.byLocality.get(l.id) ?? { trips: 0, unclaimed: 0 }),
      area_drops: agg.areaDropTrips.get(l.id) ?? 0,
    }))
    .sort((a, b) => b.trips + b.area_drops - (a.trips + a.area_drops));

  res.json({
    cells: agg.cells,
    hotspot_count: agg.hotspotCount,
    pin_count: agg.pinCount,
    landmarks,
    localities,
    typed_drops: agg.typedDrops,
  });
});
