import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  setupMockSendMessage,
  truncateAll,
  seedDriver,
  seedRider,
  riderStep,
  findButtonId,
  bodyOf,
  messagesTo,
  stateOf,
  RIDER_PHONE,
  DRIVER_A_PHONE,
} from '../engine';
import { supabaseAdmin } from '../../src/supabase/client';
import { createArea, getTrip } from '../../src/state/queries';
import { v4 as uuid } from 'uuid';

/**
 * The town is the rider's context: it decides which landmarks they see and
 * which drivers can reach them. A shared pin must be in that town, and a
 * town we do not serve yet only hears a "noted" reply - never a booking.
 */

const TOWN = { lat: 15.2689, lng: 76.3909 }; // in town
const FAR = { lat: 15.4, lng: 76.6 }; // outside every town
const OTHER = { lat: 15.2, lng: 76.3 }; // inside the second town

let areaA: string;
let areaB: string;

/** Row ids of the newest list sent to the rider. */
function lastListRowIds(): string[] {
  const lists = messagesTo(RIDER_PHONE).filter((m) => m.msg.kind === 'list');
  const last = lists[lists.length - 1];
  if (!last || last.msg.kind !== 'list') return [];
  return last.msg.sections.flatMap((s) => s.rows.map((r) => r.id));
}

async function addLandmark(areaId: string, name: string, at: { lat: number; lng: number }, order = 0) {
  const { error } = await supabaseAdmin.from('landmarks').insert({
    id: uuid(),
    area_id: areaId,
    name,
    lat: at.lat,
    lng: at.lng,
    sort_order: order,
  });
  if (error) throw new Error(error.message);
}

beforeAll(() => setupMockSendMessage());
beforeEach(async () => {
  await truncateAll();
  areaA = await createArea({ name: 'Hosapete', centre_lat: TOWN.lat, centre_lng: TOWN.lng, radius_km: 15 });
  areaB = await createArea({ name: 'Kottur', centre_lat: OTHER.lat, centre_lng: OTHER.lng, radius_km: 15 });
});
afterAll(() => truncateAll());

describe('rider town step', () => {
  it('asks for a town after the name and stores it', async () => {
    await seedRider(RIDER_PHONE, 'Sita');
    await riderStep({ text: 'Hi' }).catch(() => undefined);

    // A fresh signup: name -> town picker.
    const { upsertSession } = await import('../../src/state/store');
    await upsertSession(RIDER_PHONE, { state: 'awaiting_name', data: {} });
    await riderStep({ text: 'Sita' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_city');
    expect(findButtonId('city_')).toBeTruthy();

    await riderStep({ text: `city_${areaA}` });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
    const { data } = await supabaseAdmin
      .from('riders')
      .select('area_id')
      .eq('phone', RIDER_PHONE)
      .single();
    expect((data as { area_id: string }).area_id).toBe(areaA);
  });

  it('records interest on Not listed and never creates a trip', async () => {
    const riderId = await seedRider(RIDER_PHONE, 'Sita');
    const { upsertSession } = await import('../../src/state/store');
    await upsertSession(RIDER_PHONE, { state: 'awaiting_city', data: {} });

    await riderStep({ text: 'city_not_listed' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_town_name');
    expect((await stateOf(RIDER_PHONE))?.data).toBeDefined();
    const { count, error } = await supabaseAdmin
      .from('town_interest')
      .select('id', { count: 'exact', head: true })
      .eq('rider_id', riderId);
    expect(count).toBe(1);

    await riderStep({ text: 'Sirsi' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
    // Two rows now: the tap itself (no town) and the named one.
    const { data } = await supabaseAdmin
      .from('town_interest')
      .select('town_text')
      .eq('rider_id', riderId)
      .not('town_text', 'is', null);
    expect((data as Array<{ town_text: string }>).map((r) => r.town_text)).toEqual(['Sirsi']);
    const { count: trips } = await supabaseAdmin
      .from('trips')
      .select('id', { count: 'exact', head: true })
      .eq('rider_id', riderId);
    expect(trips).toBe(0);
  });
});

describe('landmark pickup', () => {
  it('lists the town landmarks and books from a tapped one', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId: areaA });
    await addLandmark(areaA, 'Bus Stand', TOWN, 1);
    await addLandmark(areaA, 'Hospital', { lat: TOWN.lat + 0.001, lng: TOWN.lng }, 2);
    await seedDriver(DRIVER_A_PHONE, { lat: TOWN.lat, lng: TOWN.lng, radiusKm: 10, areaId: areaA });

    await riderStep({ text: 'auto' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
    const rowId = findButtonId('landmark_');
    expect(rowId).toBeTruthy();

    await riderStep({ text: rowId as string });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_drop_location');
    const session = await stateOf(RIDER_PHONE);
    expect(session?.data.pickup_text).toBe('Bus Stand');
    expect(session?.data.pickup_lat).toBe(TOWN.lat);
  });

  it('pages forward and back through landmarks', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId: areaA });
    for (let i = 0; i < 9; i++) await addLandmark(areaA, `Place ${i + 1}`, TOWN, i);

    await riderStep({ text: 'auto' });
    expect(lastListRowIds().some((id) => id === 'prev_places')).toBe(false);

    await riderStep({ text: 'more_places' });
    expect((await stateOf(RIDER_PHONE))?.data.landmark_page).toBe(1);
    expect(lastListRowIds()).toContain('prev_places');

    // The last page used to be a dead end: no More, no back, no cancel.
    await riderStep({ text: 'prev_places' });
    expect((await stateOf(RIDER_PHONE))?.data.landmark_page).toBe(0);
    expect(lastListRowIds().some((id) => id === 'prev_places')).toBe(false);
  });

  it('re-offers the landmark list when the pickup is typed', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId: areaA });
    await addLandmark(areaA, 'Bus Stand', TOWN, 1);

    await riderStep({ text: 'auto' });
    await riderStep({ text: 'Bus Stand' });

    // Still at pickup, and the list is back - not just a map picker + Cancel.
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
    expect(lastListRowIds().some((id) => id.startsWith('landmark_'))).toBe(true);
  });
});

describe('shared pin bounds', () => {
  it('rejects a pin outside the rider town', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId: areaA });
    await riderStep({ text: 'auto' });
    const before = messagesTo(RIDER_PHONE).length;
    await riderStep({ location: FAR });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
    const bodies = messagesTo(RIDER_PHONE).slice(before).map(bodyOf).join('\n');
    expect(bodies).toContain('Hosapete');
  });

  it('offers to switch when the pin is in another town', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId: areaA });
    await riderStep({ text: 'auto' });
    await riderStep({ location: OTHER });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_city_switch');

    await riderStep({ text: 'switch_city_yes' });
    // Continues with the same pin, now in the new town.
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_drop_location');
    const { data } = await supabaseAdmin
      .from('riders')
      .select('area_id')
      .eq('phone', RIDER_PHONE)
      .single();
    expect((data as { area_id: string }).area_id).toBe(areaB);
  });
});

describe('town-scoped matching end to end', () => {
  it('a town B driver is not reached for a town A trip', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId: areaA });
    await seedDriver(DRIVER_A_PHONE, { lat: TOWN.lat, lng: TOWN.lng, radiusKm: 10, areaId: areaB });

    await riderStep({ text: 'auto' });
    await riderStep({ location: TOWN });
    await riderStep({ location: { lat: TOWN.lat + 0.01, lng: TOWN.lng } });
    await riderStep({ text: 'book_now' });

    // Nobody in town A is reachable, so the trip expires at once - the rider is
    // told honestly instead of waiting out a window that cannot produce a quote.
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_retry_choice');
    const retryId = findButtonId('retry_');
    expect(retryId).toBeTruthy();
    const row = await getTrip((retryId as string).slice('retry_'.length));
    expect(row?.status).toBe('expired');
    expect(row?.area_id).toBe(areaA);
    expect(messagesTo(DRIVER_A_PHONE)).toHaveLength(0);
  });

  it('a town A driver is reached for a town A trip', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId: areaA });
    await seedDriver(DRIVER_A_PHONE, { lat: TOWN.lat, lng: TOWN.lng, radiusKm: 10, areaId: areaA });

    await riderStep({ text: 'auto' });
    await riderStep({ location: TOWN });
    await riderStep({ location: { lat: TOWN.lat + 0.01, lng: TOWN.lng } });
    await riderStep({ text: 'book_now' });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('collecting_quotes');
    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeTruthy();
  });
});
