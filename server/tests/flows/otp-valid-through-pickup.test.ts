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
  setupMockSendMessage,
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

async function assignedTrip(): Promise<{ tripId: string; code: string }> {
  await seedRider();
  await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5, language: 'english' });
  const tripId = await postTrip();
  await driverStep(DRIVER_A_PHONE, { text: '70' });
  await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });
  const { data } = await supabaseAdmin.from('trip_otps').select('code').eq('trip_id', tripId).single();
  return { tripId, code: (data as { code: string }).code };
}

describe('the pickup code stays valid through pickup', () => {
  it('can still be entered long after assignment (a scheduled ride is assigned the evening before)', async () => {
    const { tripId, code } = await assignedTrip();

    // Simulate a long pickup: the trip was assigned 12 hours ago. The code must
    // still work, because it is tied to the trip, not a one-hour timer.
    await supabaseAdmin
      .from('trips')
      .update({ assigned_at: new Date(Date.now() - 12 * 3_600_000).toISOString() })
      .eq('id', tripId);

    await driverStep(DRIVER_A_PHONE, { text: 'arrived' });
    await driverStep(DRIVER_A_PHONE, { text: code });

    expect((await getTrip(tripId))?.status).toBe('in_progress');
  }, 60000);

  it('accepts the code straight after assignment, before On the way', async () => {
    const { tripId, code } = await assignedTrip();

    // The driver already has the code from the rider - sending it is the arrival.
    await driverStep(DRIVER_A_PHONE, { text: code });

    expect((await getTrip(tripId))?.status).toBe('in_progress');
  }, 60000);

  it('accepts the code from the trip row even if the otp row was deleted', async () => {
    const { tripId, code } = await assignedTrip();

    // The cleanup must never delete a live code, but if a row is missing the
    // driver's correct code must still be accepted, not called "wrong".
    await supabaseAdmin.from('trip_otps').delete().eq('trip_id', tripId);

    // Same order as on a phone: tap Arrived first, then enter the code.
    await driverStep(DRIVER_A_PHONE, { text: 'arrived' });
    await driverStep(DRIVER_A_PHONE, { text: code });
    expect((await getTrip(tripId))?.status).toBe('in_progress');
  }, 60000);

  it('repeats the code to the rider when the driver arrives', async () => {
    const { code } = await assignedTrip();
    messageLog.length = 0;

    await driverStep(DRIVER_A_PHONE, { text: 'arrived' });

    const toRider = messageLog
      .filter((m) => m.to === RIDER_PHONE)
      .map((m) => (m.msg as { body?: string }).body ?? '');
    expect(toRider.some((b) => b.includes(code))).toBe(true);
  }, 60000);
});
