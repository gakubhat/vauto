import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { getTrip } from '../../src/state/queries';
import {
  DROP,
  DRIVER_A_PHONE,
  PICKUP,
  RIDER_PHONE,
  driverStep,
  findButtonId,
  messageLog,
  postTrip,
  riderStep,
  riderStepAs,
  seedDriver,
  seedRider,
  setupMockSendMessage,
  stateOf,
  truncateAll,
} from '../engine';

const RIDER_2_PHONE = '+919999000008';

beforeAll(async () => {
  setupMockSendMessage();
  await truncateAll();
});
beforeEach(async () => {
  messageLog.length = 0;
  await truncateAll();
});
afterAll(async () => {
  await truncateAll();
});

/** Book a trip whose destination was typed, so it has no drop coordinates. */
async function bookWithTypedDrop(): Promise<string> {
  await riderStep({ text: 'auto' });
  await riderStep({ location: PICKUP });
  await riderStep({ text: 'bus stand' });
  await riderStep({ text: 'book_now' });
  return (await stateOf(RIDER_PHONE))?.data?.pending_trip_id as string;
}

/** Drive an accepted trip to DONE, leaving the rider on the completion prompt. */
async function completeRide(tripId: string): Promise<void> {
  const { supabaseAdmin } = await import('../../src/supabase/client');
  await driverStep(DRIVER_A_PHONE, { text: '70' });
  await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });
  await driverStep(DRIVER_A_PHONE, { text: 'arrived' });
  const { data: otp } = await supabaseAdmin
    .from('trip_otps')
    .select('code')
    .eq('trip_id', tripId)
    .single();
  await driverStep(DRIVER_A_PHONE, { text: (otp as { code: string }).code });
  await driverStep(DRIVER_A_PHONE, { text: 'trip_done' });
}

describe('ride end is two questions, nothing more', () => {
  it('goes straight to the rating on Yes - no drop-location ask', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await bookWithTypedDrop();
    await completeRide(tripId);

    await riderStep({ text: 'confirm_yes' });

    // Even with a typed destination (no drop pin), the rider is not asked again.
    expect((await getTrip(tripId))?.status).toBe('completed');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_rating');
    expect((await getTrip(tripId))?.drop_lat).toBeNull();
  }, 60000);

  it('never sends a fare check, even when the setting is on', async () => {
    const { setFareCheck } = await import('../engine');
    await setFareCheck(true);
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await completeRide(tripId);

    await riderStep({ text: 'confirm_yes' });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_rating');
    await setFareCheck(false);
  }, 60000);

  it('a No still disputes and reaches the office', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await completeRide(tripId);

    messageLog.length = 0;
    await riderStep({ text: 'confirm_no' });

    expect((await getTrip(tripId))?.status).toBe('disputed');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
    // The rider is told where it stands, not left in silence.
    const bodies = messageLog.filter((m) => m.to === RIDER_PHONE).map((m) => (m.msg as { body?: string }).body ?? '');
    expect(bodies.some((b) => b.length > 0)).toBe(true);
  }, 60000);

  it('frees the driver at DONE, before the rider answers', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await completeRide(tripId);

    // The driver has finished; the trip is still awaiting the rider, who stays
    // blocked from booking again until they answer or the dispute clock runs.
    const trip = await getTrip(tripId);
    expect(trip?.status).toBe('in_progress');
    expect(trip?.done_at).toBeTruthy();
    // No rating of the rider: the driver is simply free for the next lead.
    expect((await stateOf(DRIVER_A_PHONE))?.state).toBe('idle');

    // A second rider can hire him right now, even though the first trip has not
    // been confirmed: the driver index and matching must ignore a finished trip.
    await seedRider(RIDER_2_PHONE, 'Gita');
    await riderStepAs(RIDER_2_PHONE, { text: 'auto' });
    await riderStepAs(RIDER_2_PHONE, { location: PICKUP });
    await riderStepAs(RIDER_2_PHONE, { location: DROP });
    await riderStepAs(RIDER_2_PHONE, { text: 'book_now' });

    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeTruthy();
    await driverStep(DRIVER_A_PHONE, { text: '80' });
    const accept = findButtonId('accept_quote_', RIDER_2_PHONE) as string;
    expect(accept).toBeTruthy();
    await riderStepAs(RIDER_2_PHONE, { text: accept });

    const second = (await stateOf(RIDER_2_PHONE))?.data?.pending_trip_id as string;
    expect((await getTrip(second))?.status).toBe('assigned');
    expect((await getTrip(second))?.driver_id).toBeTruthy();
  }, 60000);

  it('releases a disputed driver back into the matching pool', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await completeRide(tripId);

    await riderStep({ text: 'confirm_no' });
    expect((await getTrip(tripId))?.status).toBe('disputed');

    // The ride is over and the dispute is between the rider and the office, so
    // the driver must be matched again and able to take a new trip - not held
    // out of the pool (or frozen by the unique index) until the office rules.
    await seedRider(RIDER_2_PHONE, 'Gita');
    await riderStepAs(RIDER_2_PHONE, { text: 'auto' });
    await riderStepAs(RIDER_2_PHONE, { location: PICKUP });
    await riderStepAs(RIDER_2_PHONE, { location: DROP });
    await riderStepAs(RIDER_2_PHONE, { text: 'book_now' });

    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeTruthy();
    await driverStep(DRIVER_A_PHONE, { text: '80' });
    const accept = findButtonId('accept_quote_', RIDER_2_PHONE) as string;
    expect(accept).toBeTruthy();
    await riderStepAs(RIDER_2_PHONE, { text: accept });

    const second = (await stateOf(RIDER_2_PHONE))?.data?.pending_trip_id as string;
    expect((await getTrip(second))?.status).toBe('assigned');
    expect((await getTrip(second))?.driver_id).toBeTruthy();
    // The driver quoted and moved on; nothing left him in a dead trip state.
    expect((await stateOf(DRIVER_A_PHONE))?.state).toBe('idle');
  }, 60000);
});
