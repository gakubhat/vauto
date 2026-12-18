import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import {
  setupMockSendMessage,
  truncateAll,
  seedRider,
  seedDriver,
  riderStep,
  messagesTo,
  stateOf,
  findButtonId,
  RIDER_PHONE,
  DRIVER_A_PHONE,
} from '../engine';
import { supabaseAdmin } from '../../src/supabase/client';
import { createArea, getTrip } from '../../src/state/queries';
import { resetSession, upsertSession } from '../../src/state/store';
import { v4 as uuid } from 'uuid';

/**
 * The rider's place picker: town level, the area list and one area's places,
 * five a page, at both pickup and drop. A stale row must never book a place
 * that was removed while the list was on screen.
 */

const TOWN = { lat: 15.2689, lng: 76.3909 };
let areaId: string;

async function addLocality(name: string, order = 0): Promise<string> {
  const id = uuid();
  const { error } = await supabaseAdmin
    .from('localities')
    .insert({ id, area_id: areaId, name, sort_order: order });
  if (error) throw new Error(error.message);
  return id;
}

async function addPlace(
  name: string,
  at: { lat: number; lng: number },
  opts: { localityId?: string | null; order?: number; active?: boolean } = {},
): Promise<string> {
  const id = uuid();
  const { error } = await supabaseAdmin.from('landmarks').insert({
    id,
    area_id: areaId,
    locality_id: opts.localityId ?? null,
    name,
    lat: at.lat,
    lng: at.lng,
    sort_order: opts.order ?? 0,
    active: opts.active ?? true,
  });
  if (error) throw new Error(error.message);
  return id;
}

interface SentList {
  body: string;
  title: string;
  rows: Array<{ id: string; title: string; description?: string }>;
  sections: Array<{ title: string; rows: Array<{ id: string; title: string; description?: string }> }>;
}

function lastList(): SentList | null {
  const lists = messagesTo(RIDER_PHONE).filter((m) => m.msg.kind === 'list');
  const last = lists[lists.length - 1];
  if (!last || last.msg.kind !== 'list') return null;
  return {
    body: last.msg.body,
    title: last.msg.sections[0].title,
    // Places and actions are two sections now; a row id may be in either.
    rows: last.msg.sections.flatMap((s) => s.rows),
    sections: last.msg.sections.map((s) => ({ title: s.title, rows: s.rows })),
  };
}

const rowIds = (): string[] => lastList()?.rows.map((r) => r.id) ?? [];

beforeAll(() => setupMockSendMessage());
beforeEach(async () => {
  await truncateAll();
  areaId = await createArea({
    name: 'Hosapete',
    centre_lat: TOWN.lat,
    centre_lng: TOWN.lng,
    radius_km: 15,
  });
});
afterAll(() => truncateAll());

describe('picker views', () => {
  it('town view shows only town-level places and offers the area list', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await addLocality('Vidyagiri');
    const town = await addPlace('Bus Stand', TOWN);
    await addPlace('Market', { ...TOWN, lat: TOWN.lat + 0.001 }, { localityId: await addLocality('Kalyan Nagar', 1) });

    await riderStep({ text: 'auto' });
    const ids = rowIds();
    expect(ids).toContain(`landmark_${town}`);
    expect(ids).toContain('choose_area');
    expect(ids).toContain('share_my_location');
    expect(ids.filter((id) => id.startsWith('landmark_'))).toHaveLength(1);
  });

  it('offers the areas as more places when the town page ends', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await addLocality('Vidyagiri');
    await addPlace('Bus Stand', TOWN);

    await riderStep({ text: 'auto' });
    const sections = lastList()?.sections ?? [];
    const placeRows = sections[0].rows;
    // UX-056: the last row of the places continues into the rest of the town.
    expect(placeRows[placeRows.length - 1].id).toBe('choose_area');
    expect(placeRows[placeRows.length - 1].title).toMatch(/more places/i);
    expect(sections.flatMap((s) => s.rows).filter((r) => r.id === 'choose_area')).toHaveLength(1);
  });

  it('walks town -> areas -> one area -> back', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const loc = await addLocality('Vidyagiri');
    const place = await addPlace('Market', TOWN, { localityId: loc });

    await riderStep({ text: 'auto' });
    await riderStep({ text: 'choose_area' });
    expect(rowIds()).toContain(`area_${loc}`);
    expect((await stateOf(RIDER_PHONE))?.data.place_view).toBe('areas');

    await riderStep({ text: `area_${loc}` });
    expect(rowIds()).toContain(`landmark_${place}`);
    expect(rowIds()).toContain('back_to_town');

    // One tap out of an area, not two.
    await riderStep({ text: 'back_to_town' });
    expect((await stateOf(RIDER_PHONE))?.data.place_view).toBe('town');
  });

  it('calls the pickup escape Menu and the drop escape Cancel', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const place = await addPlace('Bus Stand', TOWN);

    await riderStep({ text: 'auto' });
    // Nothing is booked at pickup, so the row is an honest Menu.
    expect(lastList()?.rows.find((r) => r.id === 'cancel_booking')?.title).toContain('Menu');

    await riderStep({ text: `landmark_${place}` });
    // At drop there is something to cancel.
    expect(lastList()?.rows.find((r) => r.id === 'cancel_booking')?.title).toContain('Cancel');
  });

  it('pages five at a time, forwards and back', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    for (let i = 0; i < 9; i++) await addPlace(`Spot ${i + 1}`, TOWN, { order: i });

    await riderStep({ text: 'auto' });
    expect(rowIds()).not.toContain('prev_places');
    expect(rowIds()).toContain('more_places');
    expect(rowIds().filter((id) => id.startsWith('landmark_'))).toHaveLength(5);

    await riderStep({ text: 'more_places' });
    expect((await stateOf(RIDER_PHONE))?.data.landmark_page).toBe(1);
    expect(rowIds()).toContain('prev_places');

    await riderStep({ text: 'prev_places' });
    expect((await stateOf(RIDER_PHONE))?.data.landmark_page).toBe(0);
  });

  it('a session reset mid-picker starts again at town level', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const loc = await addLocality('Vidyagiri');
    await addPlace('Market', TOWN, { localityId: loc });

    await riderStep({ text: 'auto' });
    await riderStep({ text: 'choose_area' });
    await resetSession(RIDER_PHONE, { state: 'idle', role: 'rider' });

    await riderStep({ text: 'auto' });
    expect((await stateOf(RIDER_PHONE))?.data.place_view).toBe('town');
  });
});

describe('drop step', () => {
  it('has no Send Location row, and pickup does', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await addPlace('Bus Stand', TOWN);
    await riderStep({ text: 'auto' });
    expect(rowIds()).toContain('share_my_location');
    await riderStep({ text: `landmark_${(await supabaseAdmin.from('landmarks').select('id').single()).data!.id}` });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_drop_location');
    expect(rowIds()).not.toContain('share_my_location');
  });

  it('a tapped drop place stores its pin; typed text stores only text', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const pickup = await addPlace('Bus Stand', TOWN);
    const dest = await addPlace('Market', { lat: TOWN.lat + 0.01, lng: TOWN.lng + 0.01 });

    await riderStep({ text: 'auto' });
    await riderStep({ text: `landmark_${pickup}` });
    await riderStep({ text: `landmark_${dest}` });
    let session = await stateOf(RIDER_PHONE);
    expect(session?.state).toBe('awaiting_trip_confirm');
    expect(session?.data.drop_landmark_id).toBe(dest);
    expect(session?.data.drop_lat).toBe(TOWN.lat + 0.01);

    // Start over: typed text is still accepted, with no pin and no distance.
    await riderStep({ text: 'cancel_booking' });
    await riderStep({ text: 'auto' });
    await riderStep({ text: `landmark_${pickup}` });
    await riderStep({ text: 'somewhere far' });
    session = await stateOf(RIDER_PHONE);
    expect(session?.state).toBe('awaiting_trip_confirm');
    expect(session?.data.drop_text).toBe('somewhere far');
    expect(session?.data.drop_lat ?? null).toBeNull();
    expect(session?.data.drop_landmark_id ?? null).toBeNull();
  });

  it('the drop list marks the step and leaves out the pickup place', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const loc = await addLocality('Kalyan Nagar');
    const alpha = await addPlace('Alpha', TOWN, { localityId: loc });
    const beta = await addPlace('Beta', TOWN, { localityId: loc });

    await riderStep({ text: 'auto' });
    await riderStep({ text: 'choose_area' });
    await riderStep({ text: `area_${loc}` });
    await riderStep({ text: `landmark_${alpha}` });

    // The same list is re-sent for drop - it must say so, and not re-offer the pickup.
    expect(lastList()?.body).toContain('Destination');
    expect(rowIds()).not.toContain(`landmark_${alpha}`);
    expect(rowIds()).toContain(`landmark_${beta}`);

    // A stale tap on the pickup row cannot make a zero-length trip.
    await riderStep({ text: `landmark_${alpha}` });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_drop_location');
  });

  it('an empty area still offers Use area, and books an area-only drop', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await seedDriver(DRIVER_A_PHONE, { lat: TOWN.lat, lng: TOWN.lng, radiusKm: 10, areaId });
    const loc = await addLocality('Kalyan Nagar');
    const pickup = await addPlace('Bus Stand', TOWN);

    await riderStep({ text: 'auto' });
    await riderStep({ text: `landmark_${pickup}` });
    await riderStep({ text: 'choose_area' });
    await riderStep({ text: `area_${loc}` });
    expect(rowIds()).toContain('use_area');

    await riderStep({ text: 'use_area' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_trip_confirm');
    await riderStep({ text: 'book_now' });

    const session = await stateOf(RIDER_PHONE);
    const trip = await getTrip(session?.data.pending_trip_id as string);
    expect(trip?.drop_locality_id).toBe(loc);
    expect(trip?.drop_lat).toBeNull();
    expect(trip?.distance_km).toBeNull();
    expect(trip?.drop_text).toBe('Kalyan Nagar');
  });
});

describe('typed matching', () => {
  it('an exact typed name is confirmed, never silently used', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await addPlace('Bus Stand', TOWN);

    await riderStep({ text: 'auto' });
    await riderStep({ text: 'bus stand' });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
    expect(findButtonId('place_yes_')).toBeTruthy();
  });

  it('No keeps the rider on the pickup step with the typed text dropped', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await addPlace('Bus Stand', TOWN);

    await riderStep({ text: 'auto' });
    await riderStep({ text: 'bus stand' });
    await riderStep({ text: 'place_no' });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
    expect((await stateOf(RIDER_PHONE))?.data.pickup_landmark_id).toBeUndefined();
  });

  it('Yes uses the matched place coordinates', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const place = await addPlace('Bus Stand', TOWN);

    await riderStep({ text: 'auto' });
    await riderStep({ text: 'bus stand' });
    await riderStep({ text: `place_yes_${place}` });

    const session = await stateOf(RIDER_PHONE);
    expect(session?.state).toBe('awaiting_drop_location');
    expect(session?.data.pickup_landmark_id).toBe(place);
  });

  it('at drop, a typed locality can be used as an area', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const loc = await addLocality('Kalyan Nagar');
    await addPlace('Bus Stand', TOWN);

    await riderStep({ text: 'auto' });
    await riderStep({ text: 'landmark_' + (await supabaseAdmin.from('landmarks').select('id').single()).data!.id });
    await riderStep({ text: 'kalyan nagar' });
    await riderStep({ text: `area_yes_${loc}` });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_trip_confirm');
    expect((await stateOf(RIDER_PHONE))?.data.drop_locality_id).toBe(loc);
  });
});

describe('stale and recent', () => {
  it('a place hidden after the list was sent is refused, not booked', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const place = await addPlace('Bus Stand', TOWN);
    await riderStep({ text: 'auto' });
    await supabaseAdmin.from('landmarks').update({ active: false }).eq('id', place);

    await riderStep({ text: `landmark_${place}` });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
    const bodies = messagesTo(RIDER_PHONE).map((m) => (m.msg.kind === 'location' ? '' : m.msg.body));
    expect(bodies.join('\n')).toContain('removed');
  });

  it('puts a place the rider used recently first', async () => {
    const riderId = await seedRider(RIDER_PHONE, 'Sita', { areaId });
    const first = await addPlace('Alpha', TOWN, { order: 0 });
    const used = await addPlace('Zeta', TOWN, { order: 1 });
    await supabaseAdmin.from('trips').insert({
      id: uuid(),
      rider_id: riderId,
      area_id: areaId,
      status: 'completed',
      pickup_landmark_id: used,
      created_at: new Date().toISOString(),
    });

    await riderStep({ text: 'auto' });
    const ids = rowIds().filter((id) => id.startsWith('landmark_'));
    expect(ids[0]).toBe(`landmark_${used}`);
    expect(ids).toContain(`landmark_${first}`);
  });

  it('a rider in the middle of the picker is not lost by an unrelated session write', async () => {
    await seedRider(RIDER_PHONE, 'Sita', { areaId });
    await addLocality('Vidyagiri');
    await riderStep({ text: 'auto' });
    await riderStep({ text: 'choose_area' });
    await upsertSession(RIDER_PHONE, { data: { unrelated: true } });
    expect((await stateOf(RIDER_PHONE))?.data.place_view).toBe('areas');
  });
});
