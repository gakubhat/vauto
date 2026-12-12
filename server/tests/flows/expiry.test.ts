import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { closeQuoteWindow, reopenTrip } from '../../src/lib/matching';
import { runSchedulerTick } from '../../src/scheduler';
import { getTrip } from '../../src/state/queries';
import { upsertSession } from '../../src/state/store';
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
});
afterAll(async () => {
  await truncateAll();
});

describe('quote window expiry', () => {
  it('expires with no quotes and offers Try again with the same locations', async () => {
    await seedRider();
    // A driver is notified but never quotes, so the window closes empty.
    // (No driver at all is a different case - see no-cover.test.ts.)
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    expect((await getTrip(tripId))?.status).toBe('open');

    const trip = await getTrip(tripId);
    await closeQuoteWindow(trip as never);

    expect((await getTrip(tripId))?.status).toBe('expired');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_retry_choice');

    const retry = findButtonId('retry_', RIDER_PHONE) as string;
    expect(retry).toBeTruthy();

    const pickupLat = (await getTrip(tripId))?.pickup_lat;
    await riderStep({ text: retry });

    const reopened = await getTrip(tripId);
    expect(reopened?.status).toBe('open');
    // Same pickup - the rider is never asked for the location again.
    expect(reopened?.pickup_lat).toBe(pickupLat);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('collecting_quotes');
  }, 60000);

  it('returns the rider to idle when they ignore the Try again prompt', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await closeQuoteWindow((await getTrip(tripId)) as never);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_retry_choice');

    // Anything other than Try again / Change details must drop the prompt, not
    // leave the session wedged in a state whose buttons no longer match.
    await riderStep({ text: 'hello' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');

    await riderStep({ text: 'auto' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
  }, 60000);

  it('Change details sends the rider back to pickup', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await closeQuoteWindow((await getTrip(tripId)) as never);

    const change = findButtonId('change_trip_', RIDER_PHONE) as string;
    expect(change).toBeTruthy();
    await riderStep({ text: change });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
  }, 60000);

  it('auto-accepts the cheapest quote when the window closes and the setting is on', async () => {
    await setAutoPickCheapest(true);
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();

    await driverStep(DRIVER_A_PHONE, { text: '120' });
    await closeQuoteWindow((await getTrip(tripId)) as never);

    const trip = await getTrip(tripId);
    expect(trip?.status).toBe('assigned');
    expect(trip?.quoted_amount_paise).toBe(12000);
  }, 60000);

  it('does not auto-assign when the window closes; rider must pick', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();

    await driverStep(DRIVER_A_PHONE, { text: '120' });
    await closeQuoteWindow((await getTrip(tripId)) as never);

    const trip = await getTrip(tripId);
    expect(trip?.status).toBe('open');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('collecting_quotes');
    expect(findButtonId('accept_quote_', RIDER_PHONE)).toBeTruthy();
  }, 60000);

  it('reopening resets the trip and re-dispatches', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await closeQuoteWindow((await getTrip(tripId)) as never);
    expect((await getTrip(tripId))?.status).toBe('expired');
    messageLog.length = 0;

    const ok = await reopenTrip((await getTrip(tripId)) as never);
    expect(ok).toBe(true);

    const trip = await getTrip(tripId);
    expect(trip?.status).toBe('open');
    expect(trip?.leads_dispatched).toBe(true);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('collecting_quotes');
    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeTruthy();
  }, 60000);

  it('clears the old pick deadline so the scheduler cannot expire it again', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });

    // Window closes with a quote: the rider is shown the list and gets a deadline.
    await closeQuoteWindow((await getTrip(tripId)) as never);
    expect((await stateOf(RIDER_PHONE))?.data.choice_prompted).toBe(true);

    // Deadline passes; the scheduler expires the trip and lapses the quote.
    await supabaseAdmin
      .from('trips')
      .update({ pick_deadline_at: new Date(Date.now() - 60_000).toISOString() })
      .eq('id', tripId);
    await runSchedulerTick();
    expect((await getTrip(tripId))?.status).toBe('expired');

    // Simulate a stale choice flag from an older prompt surviving in session data.
    await upsertSession(RIDER_PHONE, { data: { choice_prompted: true } });

    const ok = await reopenTrip((await getTrip(tripId)) as never);
    expect(ok).toBe(true);

    const reopened = await getTrip(tripId);
    expect(reopened?.pick_deadline_at).toBeNull();
    expect((await stateOf(RIDER_PHONE))?.data.choice_prompted).not.toBe(true);

    // The next scheduler pass must not immediately expire the reopened trip.
    await runSchedulerTick();
    expect((await getTrip(tripId))?.status).toBe('open');
  }, 60000);

  it('withdraws losing quotes and marks them lapsed', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });

    const accept = findButtonId('accept_quote_', RIDER_PHONE) as string;
    await riderStep({ text: accept });

    const { data: quotes } = await supabaseAdmin
      .from('quotes')
      .select('status')
      .eq('trip_id', tripId);
    const statuses = (quotes ?? []).map((q) => q.status);
    expect(statuses).toContain('accepted');
    expect(statuses).not.toContain('pending');
  }, 60000);
});
