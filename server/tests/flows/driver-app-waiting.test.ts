import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { v4 as uuid } from 'uuid';
import { setupMockSendMessage, truncateAll } from '../engine';
import { supabaseAdmin } from '../../src/supabase/client';
import { createArea } from '../../src/state/queries';
import { driverAppRouter } from '../../src/routes/driver-app';
import { hashToken } from '../../src/lib/driver-app-code';

/**
 * The driver app's waiting-spot picker, through the real router: a driver may
 * only set a spot from an active place in his own town. His radius stays the
 * office's, and an id from another town is never trusted.
 */

let srv: Server;
let base: string;
let areaId: string;
let otherAreaId: string;

beforeAll(async () => {
  setupMockSendMessage();
  const app = express();
  app.use(express.json());
  app.use('/api/driver-app', driverAppRouter);
  srv = app.listen(0);
  await new Promise((resolve) => srv.once('listening', resolve));
  base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
});

beforeEach(async () => {
  await truncateAll();
  areaId = await createArea({ name: 'Dharwad', centre_lat: 15.45, centre_lng: 75.0, radius_km: 10 });
  otherAreaId = await createArea({ name: 'Hubballi', centre_lat: 15.36, centre_lng: 75.12, radius_km: 10 });
});

afterAll(async () => {
  await truncateAll();
  srv.close();
});

async function driverIn(area: string | null, radiusKm = 3): Promise<string> {
  const id = uuid();
  const { error } = await supabaseAdmin.from('drivers').insert({
    id,
    phone: `+9199${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
    name: 'Ramesh',
    approval_status: 'approved',
    radius_km: radiusKm,
    base_lat: 15.45,
    base_lng: 75.0,
    ...(area ? { area_id: area } : {}),
  });
  if (error) throw new Error(error.message);
  return id;
}

async function sessionFor(driverId: string): Promise<string> {
  const token = `tok-${uuid()}`;
  await supabaseAdmin.from('driver_app_sessions').insert({
    token_hash: hashToken(token),
    driver_id: driverId,
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
  });
  return token;
}

async function place(
  area: string,
  name: string,
  opts: { active?: boolean; localityId?: string | null; lat?: number; lng?: number } = {},
): Promise<string> {
  const id = uuid();
  const { error } = await supabaseAdmin.from('landmarks').insert({
    id,
    area_id: area,
    locality_id: opts.localityId ?? null,
    name,
    lat: opts.lat ?? 15.451,
    lng: opts.lng ?? 75.001,
    active: opts.active ?? true,
  });
  if (error) throw new Error(error.message);
  return id;
}

const get = (path: string, token: string) =>
  fetch(`${base}/api/driver-app${path}`, { headers: { cookie: `driver_session=${token}` } });
const post = (path: string, token: string, body: unknown) =>
  fetch(`${base}/api/driver-app${path}`, {
    method: 'POST',
    headers: { cookie: `driver_session=${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('driver waiting spot', () => {
  it('lists only his town\'s active places, grouped by area', async () => {
    const driverId = await driverIn(areaId);
    const token = await sessionFor(driverId);
    const { data: loc } = await supabaseAdmin
      .from('localities')
      .insert({ id: uuid(), area_id: areaId, name: 'City Centre' })
      .select('id')
      .single();
    await place(areaId, 'Jubilee Circle', { localityId: loc!.id });
    await place(areaId, 'Hidden Place', { active: false });
    await place(otherAreaId, 'Other Town Place');

    const res = await get('/places', token);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      town: { name: string };
      localities: Array<{ name: string }>;
      places: Array<{ name: string; locality_id: string | null }>;
    };
    expect(body.town.name).toBe('Dharwad');
    expect(body.localities.map((l) => l.name)).toEqual(['City Centre']);
    expect(body.places.map((p) => p.name)).toEqual(['Jubilee Circle']);
    expect(body.places[0].locality_id).toBe(loc!.id);
  });

  it('sets the waiting spot from one of those places', async () => {
    const driverId = await driverIn(areaId);
    const token = await sessionFor(driverId);
    const placeId = await place(areaId, 'Jubilee Circle', { lat: 15.458, lng: 75.007 });

    const res = await post('/waiting-spot', token, { landmark_id: placeId });
    expect(res.status).toBe(200);

    const { data } = await supabaseAdmin
      .from('drivers')
      .select('base_lat, base_lng, base_text, radius_km')
      .eq('id', driverId)
      .single();
    expect(data).toMatchObject({
      base_lat: 15.458,
      base_lng: 75.007,
      base_text: 'Jubilee Circle',
      // The radius is the office's and is untouched.
      radius_km: 3,
    });
  });

  it('refuses a place from another town or a hidden one', async () => {
    const driverId = await driverIn(areaId);
    const token = await sessionFor(driverId);
    const foreign = await place(otherAreaId, 'Other Town Place');
    const hidden = await place(areaId, 'Hidden Place', { active: false });

    expect((await post('/waiting-spot', token, { landmark_id: foreign })).status).toBe(404);
    expect((await post('/waiting-spot', token, { landmark_id: hidden })).status).toBe(404);
    expect((await post('/waiting-spot', token, { landmark_id: uuid() })).status).toBe(404);
  });

  it('needs an id, and needs the driver to have a town', async () => {
    const withTown = await driverIn(areaId);
    const townToken = await sessionFor(withTown);
    expect((await post('/waiting-spot', townToken, {})).status).toBe(400);

    const noTown = await driverIn(null);
    const noTownToken = await sessionFor(noTown);
    expect((await get('/places', noTownToken)).status).toBe(400);
  });
});
