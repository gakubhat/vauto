import { NextFunction, Request, Response, Router } from 'express';
import { config } from '../config';
import { driverForSession, pollLogin, revokeSession, startLogin } from '../lib/driver-app';
import { SESSION_TTL_MS } from '../lib/driver-app-code';
import { getSettings } from '../state/queries';
import { supabaseAdmin } from '../supabase/client';

/**
 * The driver PWA's API. Signed in through WhatsApp (see lib/driver-app.ts):
 * the browser never handles a password, only an httpOnly session cookie.
 *
 * Nothing here may leak the rider: no phone number before assignment, and no
 * raw coordinates beyond what the driver already sees on WhatsApp.
 */

const COOKIE = 'driver_session';

function readCookie(req: Request, name: string): string {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return '';
}

function sessionCookie(token: string): string {
  const secure = config.nodeEnv === 'production' ? '; Secure' : '';
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
    SESSION_TTL_MS / 1000,
  )}${secure}`;
}

function clearCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

interface AuthedRequest extends Request {
  driverId?: string;
}

async function authenticate(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const driver = await driverForSession(readCookie(req, COOKIE));
  if (!driver) {
    res.status(401).json({ error: 'Sign in again' });
    return;
  }
  req.driverId = driver.id;
  next();
}

export const driverAppRouter = Router();

/** Start a login: the page shows the code and a wa.me link, then polls. */
driverAppRouter.post('/login/start', async (_req: Request, res: Response) => {
  const { code, pollToken } = await startLogin();
  // The bot's number comes from config, never from a duplicated frontend env.
  // In test mode the emulator stands in for WhatsApp, so the page links to it.
  res.json({
    code,
    pollToken,
    whatsapp: config.whatsappBusinessPhone,
    emulator: config.whatsappEmulator,
  });
});

/** Poll until the driver's WhatsApp message claims the code; then set the cookie. */
driverAppRouter.get('/login/status', async (req: Request, res: Response) => {
  const pollToken = String(req.query.poll ?? '');
  const result = await pollLogin(pollToken);
  if (!result) return res.status(404).json({ error: 'This login expired. Try again.' });
  if (result.pending) return res.json({ pending: true });
  res.setHeader('Set-Cookie', sessionCookie(result.sessionToken));
  res.json({ pending: false });
});

/** Who is signed in - the app's first call on load. */
driverAppRouter.get('/me', authenticate, async (req: AuthedRequest, res: Response) => {
  const { data } = await supabaseAdmin
    .from('drivers')
    .select('id, name, phone, approval_status, preferred_language, base_lat, base_lng, base_text, radius_km, area_id')
    .eq('id', req.driverId)
    .single();
  if (!data) return res.status(401).json({ error: 'Sign in again' });
  res.json(data);
});

/**
 * Open leads this driver was offered, nearest first. Same rows the WhatsApp
 * lead came from - the app is a second view, not a second truth.
 */
driverAppRouter.get('/jobs', authenticate, async (req: AuthedRequest, res: Response) => {
  const { data: dispatches } = await supabaseAdmin
    .from('lead_dispatches')
    .select('trip_id, distance_km')
    .eq('driver_id', req.driverId);
  const ids = (dispatches ?? []).map((d) => d.trip_id as string);
  if (!ids.length) return res.json([]);

  const { data: trips } = await supabaseAdmin
    .from('trips')
    .select(
      'id, trip_number, status, pickup_text, pickup_lat, pickup_lng, drop_text, created_at, quote_window_closes_at, area_id',
    )
    .in('id', ids)
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(50);

  const now = Date.now();
  const open = (trips ?? []).filter(
    (t) => !t.quote_window_closes_at || new Date(t.quote_window_closes_at).getTime() > now,
  );
  const { data: areas } = await supabaseAdmin.from('service_areas').select('id, name');
  const areaName = new Map((areas ?? []).map((a) => [a.id as string, a.name as string]));
  const distance = new Map((dispatches ?? []).map((d) => [d.trip_id as string, d.distance_km as number | null]));

  res.json(
    open
      .map((t) => ({
        id: t.id,
        trip_number: t.trip_number,
        pickup_text: t.pickup_text,
        pickup_lat: t.pickup_lat,
        pickup_lng: t.pickup_lng,
        drop_text: t.drop_text,
        town: areaName.get(t.area_id as string) ?? null,
        distance_km: distance.get(t.id as string) ?? null,
        created_at: t.created_at,
        quote_window_closes_at: t.quote_window_closes_at,
      }))
      .sort((a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9)),
  );
});

/** One offered lead, with the driver's own quote if they already sent one. */
driverAppRouter.get('/jobs/:id', authenticate, async (req: AuthedRequest, res: Response) => {
  const tripId = String(req.params.id);
  const { data: dispatch } = await supabaseAdmin
    .from('lead_dispatches')
    .select('trip_id, distance_km, sent_at')
    .eq('trip_id', tripId)
    .eq('driver_id', req.driverId)
    .maybeSingle();
  if (!dispatch) return res.status(404).json({ error: 'Not your lead' });

  const { data: trip } = await supabaseAdmin
    .from('trips')
    .select(
      'id, trip_number, status, pickup_text, pickup_lat, pickup_lng, drop_text, created_at, quote_window_closes_at, area_id',
    )
    .eq('id', tripId)
    .maybeSingle();
  if (!trip) return res.status(404).json({ error: 'Not found' });

  const { data: quote } = await supabaseAdmin
    .from('quotes')
    .select('amount_paise')
    .eq('trip_id', tripId)
    .eq('driver_id', req.driverId)
    .maybeSingle();
  const { data: area } = trip.area_id
    ? await supabaseAdmin.from('service_areas').select('name').eq('id', trip.area_id).maybeSingle()
    : { data: null };

  res.json({
    ...trip,
    town: area?.name ?? null,
    distance_km: dispatch.distance_km,
    sent_at: dispatch.sent_at,
    my_quote_paise: quote?.amount_paise ?? null,
  });
});

/**
 * What a driver may set as his waiting spot: his own town's places. The picker
 * mirrors the rider's (town level, then each area), but a driver never chooses
 * a pickup or drop - only where he waits.
 */
driverAppRouter.get('/places', authenticate, async (req: AuthedRequest, res: Response) => {
  const { data: driver } = await supabaseAdmin
    .from('drivers')
    .select('area_id, base_lat, base_lng, base_text')
    .eq('id', req.driverId)
    .single();
  if (!driver?.area_id) {
    return res.status(400).json({ error: 'Your town is not set yet - please call the office.' });
  }
  const [{ data: town }, { data: localities }, { data: places }] = await Promise.all([
    supabaseAdmin.from('service_areas').select('id, name, name_kn').eq('id', driver.area_id).maybeSingle(),
    supabaseAdmin
      .from('localities')
      .select('id, name, name_kn, sort_order')
      .eq('area_id', driver.area_id)
      .eq('active', true)
      .order('sort_order')
      .order('name'),
    supabaseAdmin
      .from('landmarks')
      .select('id, locality_id, name, name_kn, lat, lng, sort_order')
      .eq('area_id', driver.area_id)
      .eq('active', true)
      .order('sort_order')
      .order('name'),
  ]);
  res.json({
    town: town ?? null,
    localities: localities ?? [],
    places: places ?? [],
    waiting: { lat: driver.base_lat, lng: driver.base_lng, text: driver.base_text },
  });
});

/**
 * Set the waiting spot from one of those places. The place must be active and
 * in the driver's own town - an id from another town is never trusted. The
 * radius stays the office's (D-021 stays for everything but this spot).
 */
driverAppRouter.post('/waiting-spot', authenticate, async (req: AuthedRequest, res: Response) => {
  const landmarkId = String((req.body as { landmark_id?: unknown }).landmark_id ?? '');
  if (!landmarkId) return res.status(400).json({ error: 'landmark_id is required' });
  const { data: driver } = await supabaseAdmin
    .from('drivers')
    .select('id, area_id')
    .eq('id', req.driverId)
    .single();
  if (!driver?.area_id) {
    return res.status(400).json({ error: 'Your town is not set yet - please call the office.' });
  }
  const { data: place } = await supabaseAdmin
    .from('landmarks')
    .select('id, area_id, active, name, lat, lng')
    .eq('id', landmarkId)
    .maybeSingle();
  if (!place || !place.active || place.area_id !== driver.area_id) {
    return res.status(404).json({ error: 'That place is not available in your town' });
  }
  const { error } = await supabaseAdmin
    .from('drivers')
    .update({ base_lat: place.lat, base_lng: place.lng, base_text: place.name })
    .eq('id', driver.id);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ ok: true, base_lat: place.lat, base_lng: place.lng, base_text: place.name });
});

/**
 * The Account screen's numbers. Earnings are the agreed quotes on completed
 * trips - the platform never collects the fare, so this is what the rider and
 * driver settled on, not money we handled.
 */
driverAppRouter.get('/stats', authenticate, async (req: AuthedRequest, res: Response) => {
  const driverId = req.driverId;
  const [{ data: driver }, { data: trips }, settings] = await Promise.all([
    supabaseAdmin
      .from('drivers')
      .select('rating_avg, rating_count, subscription_until')
      .eq('id', driverId)
      .single(),
    supabaseAdmin
      .from('trips')
      .select('quoted_amount_paise, completed_at')
      .eq('driver_id', driverId)
      .eq('status', 'completed'),
    getSettings(),
  ]);
  const rows = trips ?? [];
  const now = Date.now();
  const weekAgo = now - 7 * 86_400_000;
  // The drivers are in India, so "this month" starts at midnight IST on the
  // 1st - the server may run in UTC.
  const IST_OFFSET_MS = 5.5 * 3_600_000;
  const nowIst = new Date(now + IST_OFFSET_MS);
  const monthStart =
    Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), 1) - IST_OFFSET_MS;
  const since = (from: number) =>
    rows.filter((r) => r.completed_at && new Date(r.completed_at as string).getTime() >= from);
  const thisWeek = since(weekAgo);
  const thisMonth = since(monthStart);
  const sum = (list: typeof rows): number =>
    list.reduce((total, r) => total + ((r.quoted_amount_paise as number | null) ?? 0), 0);

  res.json({
    jobs_completed: rows.length,
    earned_paise: sum(rows),
    jobs_this_week: thisWeek.length,
    earned_this_week_paise: sum(thisWeek),
    jobs_this_month: thisMonth.length,
    earned_this_month_paise: sum(thisMonth),
    rating_avg: driver?.rating_avg ?? 0,
    rating_count: driver?.rating_count ?? 0,
    subscription_until: driver?.subscription_until ?? null,
    helpline: settings.helpline ?? null,
  });
});

driverAppRouter.post('/logout', async (req: Request, res: Response) => {
  await revokeSession(readCookie(req, COOKIE));
  res.setHeader('Set-Cookie', clearCookie());
  res.json({ ok: true });
});

