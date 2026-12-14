import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { getTrip } from '../../src/state/queries';
import { runSchedulerTick } from '../../src/scheduler';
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
});
afterAll(async () => {
  await truncateAll();
});

async function assignedTrip(minutesAgo: number): Promise<string> {
  await seedRider();
  await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5, language: 'english' });
  const tripId = await postTrip();
  await driverStep(DRIVER_A_PHONE, { text: '70' });
  await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });
  await supabaseAdmin
    .from('trips')
    .update({ assigned_at: new Date(Date.now() - minutesAgo * 60_000).toISOString() })
    .eq('id', tripId);
  messageLog.length = 0;
  return tripId;
}

const riderBodies = (): string[] =>
  messageLog.filter((m) => m.to === RIDER_PHONE).map((m) => (m.msg as { body?: string }).body ?? '');

describe('a driver who never starts is nudged once, with a way out', () => {
  it('reminds the rider after 10 minutes and offers Find another auto', async () => {
    await assignedTrip(11);

    await runSchedulerTick();

    const bodies = riderBodies();
    expect(bodies.some((b) => /has not started/i.test(b))).toBe(true);
    expect(findButtonId('find_another_auto', RIDER_PHONE)).toBeTruthy();
  }, 60000);

  it('does not nudge before 10 minutes', async () => {
    await assignedTrip(5);
    await runSchedulerTick();
    expect(riderBodies().some((b) => /has not started/i.test(b))).toBe(false);
  }, 60000);

  it('nudges only once', async () => {
    await assignedTrip(11);
    await runSchedulerTick();
    messageLog.length = 0;
    await runSchedulerTick();
    expect(riderBodies().some((b) => /has not started/i.test(b))).toBe(false);
  }, 60000);

  it('never nudges once the driver tapped On the way', async () => {
    const tripId = await assignedTrip(11);
    await driverStep(DRIVER_A_PHONE, { text: 'start_trip' });
    messageLog.length = 0;

    await runSchedulerTick();

    expect(riderBodies().some((b) => /has not started/i.test(b))).toBe(false);
    const trip = await getTrip(tripId);
    expect(trip?.driver_on_way_at).toBeTruthy();
  }, 60000);

  it('Find another auto reopens and re-dispatches the trip', async () => {
    const tripId = await assignedTrip(11);
    await runSchedulerTick();

    await riderStep({ text: 'find_another_auto' });

    // The trip is back on the road, with no driver, and the driver is offered it again.
    const trip = await getTrip(tripId);
    expect(trip?.status).toBe('open');
    expect(trip?.driver_id).toBeNull();
    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeTruthy();
    expect((await stateOf(RIDER_PHONE))?.state).toBe('collecting_quotes');
  }, 60000);
});
