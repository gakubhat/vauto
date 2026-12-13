import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { getTrip, type Trip } from '../../src/state/queries';
import { deleteDriverCompletely } from '../../src/lib/delete-user';
import {
  DRIVER_A_PHONE,
  DRIVER_B_PHONE,
  PICKUP,
  RIDER_PHONE,
  driverStep,
  findButtonId,
  messageLog,
  postTrip,
  riderStep,
  seedDriver,
  seedRider,
  setAutoPickCheapest,
  setQuietWindow,
  setupMockSendMessage,
  stateOf,
  truncateAll,
} from '../engine';

beforeAll(async () => {
  setupMockSendMessage();
  await truncateAll();
});
beforeEach(async () => {
  messageLog.length = 0;
  await truncateAll();
  await setAutoPickCheapest(false);
  await setQuietWindow(0, 0);
});
afterAll(async () => {
  await truncateAll();
});

async function officeClose(
  trip: Trip,
  status: 'cancelled' | 'completed' | 'expired' | 'disputed',
  opts: { reason?: string | null; note?: string } = {},
): Promise<boolean> {
  const { closeTripByOffice } = await import('../../src/lib/close-trip');
  return closeTripByOffice(trip, status, opts);
}

function bodiesTo(phone: string): string[] {
  return messageLog
    .filter((m) => m.to === phone)
    .map((m) => (m.msg as { body?: string }).body ?? '');
}

async function assign(driverPhone = DRIVER_A_PHONE): Promise<string> {
  await seedRider();
  await seedDriver(driverPhone, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
  const tripId = await postTrip();
  await driverStep(driverPhone, { text: '70' });
  await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });
  return tripId;
}

describe('office closes a trip', () => {
  it('cancels an assigned trip, tells both parties and frees them', async () => {
    const tripId = await assign();
    messageLog.length = 0;

    const ok = await officeClose((await getTrip(tripId)) as Trip, 'cancelled', {
      reason: 'office test',
    });
    expect(ok).toBe(true);

    const after = await getTrip(tripId);
    expect(after?.status).toBe('cancelled');
    expect(after?.cancelled_by).toBe('office');

    // Both sides are told; neither is left waiting on a trip that is gone.
    expect(bodiesTo(RIDER_PHONE)).toHaveLength(1);
    expect(bodiesTo(DRIVER_A_PHONE)).toHaveLength(1);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
    expect((await stateOf(DRIVER_A_PHONE))?.state).toBe('idle');

    // The rider can book again straight away.
    await riderStep({ text: 'auto' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
  }, 60000);

  it('expires an open trip, lapses its quotes and frees the rider', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    messageLog.length = 0;

    expect(await officeClose((await getTrip(tripId)) as Trip, 'expired')).toBe(true);

    expect((await getTrip(tripId))?.status).toBe('expired');
    const { data: quotes } = await supabaseAdmin
      .from('quotes')
      .select('status')
      .eq('trip_id', tripId);
    expect((quotes ?? []).every((q) => (q as { status: string }).status === 'lapsed')).toBe(true);

    expect(bodiesTo(RIDER_PHONE)).toHaveLength(1);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);

  it('does not double-message the rider when a dispute is resolved', async () => {
    const tripId = await assign();
    await driverStep(DRIVER_A_PHONE, { text: 'arrived' });
    const { data: otp } = await supabaseAdmin
      .from('trip_otps')
      .select('code')
      .eq('trip_id', tripId)
      .single();
    await driverStep(DRIVER_A_PHONE, { text: (otp as { code: string }).code });
    await driverStep(DRIVER_A_PHONE, { text: 'trip_done' });
    await riderStep({ text: 'confirm_no' });
    expect((await getTrip(tripId))?.status).toBe('disputed');

    messageLog.length = 0;
    expect(
      await officeClose((await getTrip(tripId)) as Trip, 'cancelled', { note: 'handled' }),
    ).toBe(true);

    expect(bodiesTo(RIDER_PHONE)).toHaveLength(1);
    expect(bodiesTo(DRIVER_A_PHONE)).toHaveLength(1);
    expect((await getTrip(tripId))?.status).toBe('cancelled');
  }, 60000);

  it('is idempotent: re-closing an already-closed trip sends nothing', async () => {
    const tripId = await assign();
    await officeClose((await getTrip(tripId)) as Trip, 'cancelled');
    messageLog.length = 0;

    await officeClose((await getTrip(tripId)) as Trip, 'cancelled');
    expect(messageLog).toHaveLength(0);
  }, 60000);
});

describe('deleting a driver with a live trip', () => {
  it('reopens an assigned trip for the other drivers and frees the rider', async () => {
    const driverId = await seedDriver(DRIVER_A_PHONE, {
      lat: PICKUP.lat,
      lng: PICKUP.lng,
      radiusKm: 5,
    }).then(async () => {
      const { data } = await supabaseAdmin
        .from('drivers')
        .select('id')
        .eq('phone', DRIVER_A_PHONE)
        .single();
      return (data as { id: string }).id;
    });
    await seedDriver(DRIVER_B_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    await seedRider();
    const tripId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });
    expect((await getTrip(tripId))?.status).toBe('assigned');

    await deleteDriverCompletely(driverId);

    const trip = await getTrip(tripId);
    expect(trip?.status).toBe('open');
    expect(trip?.driver_id).toBeNull();

    // The rider is back in the quote flow, not stuck on a driver who is gone.
    expect((await stateOf(RIDER_PHONE))?.state).toBe('collecting_quotes');
    expect(bodiesTo(RIDER_PHONE).length).toBeGreaterThan(0);

    const { data: dispatches } = await supabaseAdmin
      .from('lead_dispatches')
      .select('driver_id')
      .eq('trip_id', tripId);
    expect((dispatches ?? []).length).toBeGreaterThan(0);
  }, 60000);

  it('cancels an in-progress ride instead of putting it back on the road', async () => {
    const tripId = await assign();
    await driverStep(DRIVER_A_PHONE, { text: 'arrived' });
    const { data: otp } = await supabaseAdmin
      .from('trip_otps')
      .select('code')
      .eq('trip_id', tripId)
      .single();
    await driverStep(DRIVER_A_PHONE, { text: (otp as { code: string }).code });
    expect((await getTrip(tripId))?.status).toBe('in_progress');

    const { data: driver } = await supabaseAdmin
      .from('drivers')
      .select('id')
      .eq('phone', DRIVER_A_PHONE)
      .single();

    messageLog.length = 0;
    await deleteDriverCompletely((driver as { id: string }).id);

    expect((await getTrip(tripId))?.status).toBe('cancelled');
    expect(bodiesTo(RIDER_PHONE)).toHaveLength(1);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);
});
