import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { getTrip } from '../../src/state/queries';
import {
  DRIVER_A_PHONE,
  DRIVER_B_PHONE,
  PICKUP,
  RIDER_PHONE,
  driverStep,
  findButtonId,
  findButtonIdSince,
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

function bodiesTo(phone: string): string[] {
  return messageLog
    .filter((m) => m.to === phone)
    .map((m) => (m.msg as { body?: string }).body ?? '');
}

describe('cancel reasons', () => {
  it('cancels a rider immediately on confirm, then offers a reason', async () => {
    await seedRider();
    // A driver is notified so the rider is genuinely waiting and can cancel.
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();

    await riderStep({ text: findButtonId('cancel_trip_', RIDER_PHONE) as string });
    await riderStep({ text: 'cancel_yes' });

    // Already cancelled - the reason is a follow-up, not a gate.
    expect((await getTrip(tripId))?.status).toBe('cancelled');
    expect((await getTrip(tripId))?.cancelled_by).toBe('rider');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_cancel_reason');
    expect(findButtonId('creason_', RIDER_PHONE)).toBeTruthy();

    await riderStep({ text: 'creason_long_wait' });

    const trip = await getTrip(tripId);
    expect(trip?.cancel_reason).toBe('Waiting too long');

    const { data: events } = await supabaseAdmin
      .from('events')
      .select('properties')
      .eq('trip_id', tripId)
      .eq('type', 'cancelled');
    // The confirm recorded the cancellation; the reason is a second event.
    expect((events ?? []).some((e) => (e as { properties: { reason_id?: string } }).properties.reason_id === 'creason_long_wait')).toBe(true);
  }, 60000);

  it('stays cancelled when the rider ignores the reason prompt', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();

    await riderStep({ text: findButtonId('cancel_trip_', RIDER_PHONE) as string });
    await riderStep({ text: 'cancel_yes' });
    // Anything that is not a reason button - the prompt must not trap them.
    await riderStep({ text: 'hi' });

    expect((await getTrip(tripId))?.status).toBe('cancelled');
    expect((await getTrip(tripId))?.cancel_reason).toBeNull();
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);

  it('asks a driver for a reason, and stores it', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });

    await driverStep(DRIVER_A_PHONE, { text: findButtonId('cancel_trip_', DRIVER_A_PHONE) as string });
    await driverStep(DRIVER_A_PHONE, { text: 'cancel_yes' });

    expect((await stateOf(DRIVER_A_PHONE))?.state).toBe('awaiting_cancel_reason');

    await driverStep(DRIVER_A_PHONE, { text: 'creason_vehicle_problem' });

    const trip = await getTrip(tripId);
    expect(trip?.status).toBe('open');
    expect(trip?.cancel_reason).toBe('Vehicle problem');
  }, 60000);

  it('offers a driver only tap reasons - no typed "Other"', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });

    await driverStep(DRIVER_A_PHONE, { text: findButtonId('cancel_trip_', DRIVER_A_PHONE) as string });
    await driverStep(DRIVER_A_PHONE, { text: 'cancel_yes' });

    expect(findButtonId('creason_vehicle_problem', DRIVER_A_PHONE)).toBeTruthy();
    expect(findButtonId('creason_other', DRIVER_A_PHONE)).toBeFalsy();
  }, 60000);

  it('re-dispatches to other drivers when a driver drops out', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    await seedDriver(DRIVER_B_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });

    await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });

    const since = messageLog.length;
    await driverStep(DRIVER_A_PHONE, { text: findButtonId('cancel_trip_', DRIVER_A_PHONE) as string });
    await driverStep(DRIVER_A_PHONE, { text: 'cancel_yes' });
    await driverStep(DRIVER_A_PHONE, { text: 'creason_too_far' });

    // Other drivers are told again - the rider is not left waiting in silence.
    expect(findButtonIdSince('quote_', DRIVER_B_PHONE, since)).toBeTruthy();

    // And the rider is told an auto dropped out, staying in the search.
    expect(bodiesTo(RIDER_PHONE).some((b) => b.includes('finding another one'))).toBe(true);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('collecting_quotes');
  }, 60000);
});
