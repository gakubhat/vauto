import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { reopenTrip } from '../../src/lib/matching';
import { runSchedulerTick } from '../../src/scheduler';
import { getTrip, type Trip } from '../../src/state/queries';
import {
  DRIVER_A_PHONE,
  DRIVER_B_PHONE,
  PICKUP,
  RIDER_PHONE,
  driverStep,
  findButtonId,
  postTrip,
  riderStep,
  seedDriver,
  seedRider,
  setQuietWindow,
  setupMockSendMessage,
  truncateAll,
} from '../engine';

beforeAll(async () => {
  setupMockSendMessage();
  await truncateAll();
});
beforeEach(async () => {
  await truncateAll();
  await setQuietWindow(0, 0);
});
afterAll(async () => {
  await truncateAll();
});

describe('a driver dropping out leaves no stale deadline behind', () => {
  it('is not expired by the old pick deadline on the next scheduler pass', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    // The cancelling driver is excluded from the re-dispatch, so the trip needs
    // another driver to stay open and be checked for the stale deadline.
    await seedDriver(DRIVER_B_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });
    await supabaseAdmin
      .from('trips')
      .update({ pick_deadline_at: new Date(Date.now() - 60_000).toISOString() })
      .eq('id', tripId);

    await driverStep(DRIVER_A_PHONE, { text: 'cancel' });
    await driverStep(DRIVER_A_PHONE, { text: 'cancel_yes' });
    await driverStep(DRIVER_A_PHONE, { text: 'creason_too_far' });
    expect((await getTrip(tripId))?.pick_deadline_at).toBeNull();

    await runSchedulerTick();
    expect((await getTrip(tripId))?.status).toBe('open');
  }, 60000);
});

describe('reopening a trip starts from a clean record', () => {
  it('clears the previous ride’s arrival, start and dispute evidence', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await supabaseAdmin
      .from('trips')
      .update({
        status: 'disputed',
        arrived_at: new Date().toISOString(),
        started_at: new Date().toISOString(),
        dispute_lat: 12.9,
        dispute_lng: 77.6,
        dispute_text: 'old evidence',
        resolution_note: 'old ruling',
      })
      .eq('id', tripId);

    expect(await reopenTrip((await getTrip(tripId)) as Trip)).toBe(true);

    const reopened = await getTrip(tripId);
    expect(reopened?.status).toBe('open');
    expect(reopened?.arrived_at).toBeNull();
    expect(reopened?.started_at).toBeNull();
    expect(reopened?.dispute_text).toBeNull();
    expect(reopened?.dispute_lat).toBeNull();
    expect(reopened?.resolution_note).toBeNull();
  }, 60000);
});
