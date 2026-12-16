import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import {
  setupMockSendMessage,
  truncateAll,
  seedRider,
  seedDriver,
  riderStep,
  driverStep,
  findButtonId,
  messagesTo,
  bodyOf,
  RIDER_PHONE,
  DRIVER_A_PHONE,
} from '../engine';
import { supabaseAdmin } from '../../src/supabase/client';
import { createArea } from '../../src/state/queries';
import { driverAppRouter } from '../../src/routes/driver-app';
import { hashToken } from '../../src/lib/driver-app-code';
import { v4 as uuid } from 'uuid';

/**
 * A place is stored by id but shown by name, in the reader's language. A
 * driver reading a lead must see the Kannada name if that is their language,
 * and an area-only drop must read as an area - no pin, no distance.
 */

const TOWN = { lat: 15.2689, lng: 76.3909 };
let areaId: string;

async function addLocality(name: string, nameKn: string | null): Promise<string> {
  const id = uuid();
  const { error } = await supabaseAdmin
    .from('localities')
    .insert({ id, area_id: areaId, name, name_kn: nameKn, sort_order: 1 });
  if (error) throw new Error(error.message);
  return id;
}

async function addPlace(
  name: string,
  nameKn: string | null,
  at: { lat: number; lng: number },
  localityId: string | null = null,
): Promise<string> {
  const id = uuid();
  const { error } = await supabaseAdmin.from('landmarks').insert({
    id,
    area_id: areaId,
    locality_id: localityId,
    name,
    name_kn: nameKn,
    lat: at.lat,
    lng: at.lng,
    sort_order: 1,
  });
  if (error) throw new Error(error.message);
  return id;
}

async function book(pickupId: string, drop: { placeId?: string; areaId?: string }): Promise<string> {
  await riderStep({ text: 'auto' });
  await riderStep({ text: `landmark_${pickupId}` });
  if (drop.placeId) {
    await riderStep({ text: `landmark_${drop.placeId}` });
  } else {
    await riderStep({ text: 'choose_area' });
    await riderStep({ text: `area_${drop.areaId}` });
    await riderStep({ text: 'use_area' });
  }
  await riderStep({ text: 'book_now' });
  const { data } = await supabaseAdmin
    .from('trips')
    .select('id')
    .eq('rider_id', (await supabaseAdmin.from('riders').select('id').eq('phone', RIDER_PHONE).single()).data!.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  return (data as { id: string }).id;
}

beforeEach(async () => {
  setupMockSendMessage();
  await truncateAll();
  areaId = await createArea({
    name: 'Dharwad',
    centre_lat: TOWN.lat,
    centre_lng: TOWN.lng,
    radius_km: 15,
  });
});
afterAll(() => truncateAll());

describe('names in the reader language', () => {
  it('a Kannada driver reads the Kannada place names, an English driver the English ones', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await seedDriver(DRIVER_A_PHONE, {
      lat: TOWN.lat,
      lng: TOWN.lng,
      radiusKm: 10,
      areaId,
      language: 'kannada',
    });
    const pickup = await addPlace('Jubilee Circle', 'ಜುಬಿಲಿ ಸರ್ಕಲ್', TOWN);
    const drop = await addPlace('Bus Stand', 'ಬಸ್ ನಿಲ್ದಾಣ', { lat: TOWN.lat + 0.01, lng: TOWN.lng });

    await book(pickup, { placeId: drop });
    const lead = messagesTo(DRIVER_A_PHONE).map(bodyOf).join('\n');
    expect(lead).toContain('ಜುಬಿಲಿ ಸರ್ಕಲ್');
    expect(lead).toContain('ಬಸ್ ನಿಲ್ದಾಣ');
  });

  it('falls back to the snapshot when the office hides the place', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await seedDriver(DRIVER_A_PHONE, {
      lat: TOWN.lat,
      lng: TOWN.lng,
      radiusKm: 10,
      areaId,
      language: 'english',
    });
    const pickup = await addPlace('Jubilee Circle', 'ಜುಬಿಲಿ ಸರ್ಕಲ್', TOWN);
    const drop = await addPlace('Bus Stand', 'ಬಸ್ ನಿಲ್ದಾಣ', { lat: TOWN.lat + 0.01, lng: TOWN.lng });

    await book(pickup, { placeId: drop });
    // Hide both after the lead went out, then re-send it by dispatching again.
    await supabaseAdmin.from('landmarks').update({ active: false }).in('id', [pickup, drop]);
    const { dispatchLeads } = await import('../../src/lib/matching');
    const { getTrip } = await import('../../src/state/queries');
    const trip = await getTrip(
      (await supabaseAdmin.from('trips').select('id').order('created_at', { ascending: false }).limit(1).single())
        .data!.id,
    );
    await supabaseAdmin.from('lead_dispatches').delete().eq('trip_id', trip!.id);
    await dispatchLeads(trip!);
    const lead = messagesTo(DRIVER_A_PHONE).map(bodyOf).join('\n');
    expect(lead).toContain('Jubilee Circle');
    expect(lead).toContain('Bus Stand');
  });
});

describe('destination after the lead', () => {
  it('names the drop on the trip card and when the ride starts', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await seedDriver(DRIVER_A_PHONE, {
      lat: TOWN.lat,
      lng: TOWN.lng,
      radiusKm: 10,
      areaId,
      language: 'english',
    });
    const pickup = await addPlace('Jubilee Circle', null, TOWN);
    const drop = await addPlace('Bus Stand', null, { lat: TOWN.lat + 0.01, lng: TOWN.lng });

    await book(pickup, { placeId: drop });
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });

    const card = messagesTo(DRIVER_A_PHONE).map(bodyOf).join('\n');
    expect(card).toContain('Bus Stand');

    const code = /Code:\s*(\d{4})/.exec(messagesTo(RIDER_PHONE).map(bodyOf).join('\n'))?.[1];
    expect(code).toBeTruthy();
    await driverStep(DRIVER_A_PHONE, { text: code as string });
    const started = messagesTo(DRIVER_A_PHONE).map(bodyOf).join('\n');
    expect(started).toContain('Bus Stand');
  });
});

describe('area-only drop', () => {
  it('a lead says "(area)", carries no distance and no drop pin', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await seedDriver(DRIVER_A_PHONE, {
      lat: TOWN.lat,
      lng: TOWN.lng,
      radiusKm: 10,
      areaId,
      language: 'english',
    });
    const pickup = await addPlace('Jubilee Circle', null, TOWN);
    const loc = await addLocality('Kalyan Nagar', 'ಕಲ್ಯಾಣ ನಗರ');

    await book(pickup, { areaId: loc });
    const lead = messagesTo(DRIVER_A_PHONE).map(bodyOf).join('\n');
    expect(lead).toContain('Kalyan Nagar (area)');
    expect(lead).not.toMatch(/About \d/);
  });

  it('the driver app lists it without a drop pin', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const driverId = await seedDriver(DRIVER_A_PHONE, {
      lat: TOWN.lat,
      lng: TOWN.lng,
      radiusKm: 10,
      areaId,
      language: 'english',
    });
    const pickup = await addPlace('Jubilee Circle', null, TOWN);
    const loc = await addLocality('Kalyan Nagar', null);
    await book(pickup, { areaId: loc });

    const token = 'driver-app-test-token';
    await supabaseAdmin.from('driver_app_sessions').insert({
      token_hash: hashToken(token),
      driver_id: driverId,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const app = express();
    app.use('/api/driver-app', driverAppRouter);
    const srv = app.listen(0);
    await new Promise((resolve) => srv.once('listening', resolve));
    const port = (srv.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/driver-app/jobs`, {
        headers: { cookie: `driver_session=${token}` },
      });
      const jobs = (await res.json()) as Array<Record<string, unknown>>;
      expect(jobs).toHaveLength(1);
      expect(jobs[0].drop_text).toBe('Kalyan Nagar');
      expect(jobs[0]).not.toHaveProperty('drop_lat');
      expect(jobs[0].pickup_lat).toBe(TOWN.lat);
    } finally {
      srv.close();
    }
  });
});
