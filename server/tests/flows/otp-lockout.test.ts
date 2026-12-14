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
  await setQuietWindow(0, 0);
});
afterAll(async () => {
  await truncateAll();
});

async function arrivedTrip(): Promise<{ tripId: string; code: string }> {
  await seedRider();
  await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5, language: 'english' });
  const tripId = await postTrip();
  await driverStep(DRIVER_A_PHONE, { text: '70' });
  await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });
  await driverStep(DRIVER_A_PHONE, { text: 'arrived' });
  const { data } = await supabaseAdmin.from('trip_otps').select('code').eq('trip_id', tripId).single();
  return { tripId, code: (data as { code: string }).code };
}

function wrongOf(code: string): string {
  return code === '1111' ? '2222' : '1111';
}

describe('ten wrong OTP attempts lock the driver out until the office intervenes', () => {
  it('keeps the lock when the driver sends another message', async () => {
    const { tripId, code } = await arrivedTrip();
    for (let i = 0; i < 10; i += 1) await driverStep(DRIVER_A_PHONE, { text: wrongOf(code) });

    // The lock is still on: the right code, and a fresh "arrived", are both
    // refused. The ride never starts - there is no separate arrived status now.
    await driverStep(DRIVER_A_PHONE, { text: code });
    expect((await getTrip(tripId))?.status).toBe('assigned');

    await driverStep(DRIVER_A_PHONE, { text: 'arrived' });
    await driverStep(DRIVER_A_PHONE, { text: code });
    expect((await getTrip(tripId))?.status).toBe('assigned');
    expect((await stateOf(DRIVER_A_PHONE))?.data.otp_attempts).toBe(10);
  }, 60000);

  it('tells the driver to contact the office when the lock is hit', async () => {
    const { code } = await arrivedTrip();
    messageLog.length = 0;
    for (let i = 0; i < 10; i += 1) await driverStep(DRIVER_A_PHONE, { text: wrongOf(code) });

    const bodies = messageLog
      .filter((m) => m.to === DRIVER_A_PHONE)
      .map((m) => (m.msg as { body?: string }).body ?? '');
    expect(bodies[bodies.length - 1]).toMatch(/office|call/i);
  }, 60000);

  it('tells the rider and opens a help request when the lock is hit', async () => {
    const { tripId, code } = await arrivedTrip();
    messageLog.length = 0;
    for (let i = 0; i < 10; i += 1) await driverStep(DRIVER_A_PHONE, { text: wrongOf(code) });

    // The rider is not left waiting on a driver who cannot start the ride.
    const toRider = messageLog
      .filter((m) => m.to === RIDER_PHONE)
      .map((m) => (m.msg as { body?: string }).body ?? '');
    expect(toRider.some((b) => /office/i.test(b))).toBe(true);

    const { data: help } = await supabaseAdmin
      .from('help_requests')
      .select('source, trip_id')
      .eq('trip_id', tripId);
    expect(help?.[0]?.source).toBe('help');
  }, 60000);
});
