import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { getTrip } from '../../src/state/queries';
import {
  DRIVER_A_PHONE,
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

async function assignedTrip(): Promise<string> {
  await seedRider();
  await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
  const tripId = await postTrip();
  await driverStep(DRIVER_A_PHONE, { text: '70' });
  await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });
  return tripId;
}

describe('declining to cancel', () => {
  it('returns an assigned rider to their driver, not to the auto search', async () => {
    const tripId = await assignedTrip();
    await riderStep({ text: 'cancel' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_cancel_confirm');

    messageLog.length = 0;
    await riderStep({ text: 'cancel_no' });

    expect((await getTrip(tripId))?.status).toBe('assigned');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('trip_assigned');
    const bodies = messageLog
      .filter((m) => m.to === RIDER_PHONE)
      .map((m) => (m.msg as { body?: string }).body ?? '');
    expect(bodies.join('\n')).not.toMatch(/finding|search/i);
    expect(bodies.join('\n')).toContain('Your trip is assigned to a driver');
  }, 60000);

  it('keeps the rider in the quote list while the trip is still open', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: 'cancel' });
    await riderStep({ text: 'cancel_no' });

    expect((await getTrip(tripId))?.status).toBe('open');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('collecting_quotes');
  }, 60000);
});
