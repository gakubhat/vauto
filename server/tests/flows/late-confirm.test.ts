import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { closeTripByOffice } from '../../src/lib/close-trip';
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

async function awaitingCompletion(): Promise<string> {
  await seedRider();
  await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
  const tripId = await postTrip();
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
  expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_completion_confirm');
  return tripId;
}

describe('a late Yes or No cannot reverse the office', () => {
  it('leaves an office-cancelled trip cancelled when the rider taps No', async () => {
    const tripId = await awaitingCompletion();
    // The rider's session still holds the completion prompt: the office closed
    // the trip, but the prompt has not been reset yet (a tap in that window).
    await supabaseAdmin.from('trips').update({ status: 'cancelled' }).eq('id', tripId);

    messageLog.length = 0;
    await riderStep({ text: 'confirm_no' });

    expect((await getTrip(tripId))?.status).toBe('cancelled');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);

  it('leaves an office-cancelled trip cancelled when the rider taps Yes', async () => {
    const tripId = await awaitingCompletion();
    await supabaseAdmin.from('trips').update({ status: 'cancelled' }).eq('id', tripId);

    await riderStep({ text: 'confirm_yes' });

    expect((await getTrip(tripId))?.status).toBe('cancelled');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);

  it('keeps the office closure when the rider answers through the office path', async () => {
    const tripId = await awaitingCompletion();
    await closeTripByOffice((await getTrip(tripId)) as Trip, 'cancelled', {
      reason: 'office ruling',
    });
    await riderStep({ text: 'confirm_no' });
    expect((await getTrip(tripId))?.status).toBe('cancelled');
  }, 60000);

  it('does not complete a trip the office has already closed as completed-by-dispute', async () => {
    const tripId = await awaitingCompletion();
    await supabaseAdmin.from('trips').update({ status: 'disputed' }).eq('id', tripId);

    await riderStep({ text: 'confirm_yes' });

    expect((await getTrip(tripId))?.status).toBe('disputed');
  }, 60000);
});
