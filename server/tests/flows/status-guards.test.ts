import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { acceptQuote, closeQuoteWindow, pickDeadlineExpire } from '../../src/lib/matching';
import { getTrip, type Trip } from '../../src/state/queries';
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

async function quotedTrip(): Promise<{ tripId: string; quoteId: string }> {
  await seedRider();
  await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
  const tripId = await postTrip();
  await driverStep(DRIVER_A_PHONE, { text: '70' });
  const { data } = await supabaseAdmin
    .from('quotes')
    .select('id')
    .eq('trip_id', tripId)
    .eq('status', 'pending')
    .single();
  return { tripId, quoteId: (data as { id: string }).id };
}

describe('closing the quote window is status-guarded', () => {
  it('does not expire a trip a rider has already assigned', async () => {
    const tripId = await assignedTrip();
    // The scheduler loaded this trip while it was still open, then the rider
    // accepted. The stale copy must not expire the assigned ride.
    const stale = { ...((await getTrip(tripId)) as Trip), status: 'open' } as Trip;
    await closeQuoteWindow(stale);

    expect((await getTrip(tripId))?.status).toBe('assigned');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('trip_assigned');
  }, 60000);

  it('does not send a pick-timeout to a rider whose trip was already picked', async () => {
    const tripId = await assignedTrip();
    messageLog.length = 0;
    await pickDeadlineExpire({ ...((await getTrip(tripId)) as Trip), status: 'open' } as Trip);

    expect((await getTrip(tripId))?.status).toBe('assigned');
    expect(messageLog.filter((m) => m.to === RIDER_PHONE)).toHaveLength(0);
  }, 60000);
});

describe('picking after the pick deadline', () => {
  it('refuses a tap that arrives after the deadline has passed', async () => {
    const { tripId, quoteId } = await quotedTrip();
    await closeQuoteWindow((await getTrip(tripId)) as Trip);
    await supabaseAdmin
      .from('trips')
      .update({ pick_deadline_at: new Date(Date.now() - 60_000).toISOString() })
      .eq('id', tripId);

    const res = await acceptQuote(quoteId);
    expect(res.ok).toBe(false);
    expect((await getTrip(tripId))?.status).toBe('open');
  }, 60000);
});
