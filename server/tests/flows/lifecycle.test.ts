import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { getTrip } from '../../src/state/queries';
import {
  DRIVER_A_PHONE,
  DRIVER_B_PHONE,
  PICKUP,
  RIDER_PHONE,
  bodyOf,
  driverStep,
  findButtonId,
  messageLog,
  messagesSince,
  messagesTo,
  postTrip,
  renderLog,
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

describe('ride lifecycle', () => {
  it('books, collects quotes, assigns, starts and completes', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    await seedDriver(DRIVER_B_PHONE, { name: 'Suresh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });

    const tripId = await postTrip();
    expect(tripId).toBeTruthy();
    expect(await stateOf(RIDER_PHONE)).toMatchObject({ role: 'rider', state: 'collecting_quotes' });

    // Both drivers were sent a lead with a Quote button.
    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeTruthy();
    expect(findButtonId('quote_', DRIVER_B_PHONE)).toBeTruthy();

    await driverStep(DRIVER_A_PHONE, { text: '90' });
    await driverStep(DRIVER_B_PHONE, { text: '70' });

    const { data: quotes } = await supabaseAdmin.from('quotes').select('*').eq('trip_id', tripId);
    expect(quotes?.length).toBe(2);

    // Quotes arrive as one list the rider picks from, not a per-quote Accept.
    const acceptId = findButtonId('accept_quote_', RIDER_PHONE);
    expect(acceptId).toBeTruthy();
    const lists = messageLog.filter(
      (m) =>
        m.to === RIDER_PHONE &&
        m.msg.kind === 'list' &&
        m.msg.sections.some((s) => s.rows.some((r) => r.id.startsWith('accept_quote_'))),
    );
    expect(lists.length).toBeGreaterThan(0);
    const lastList = lists[lists.length - 1];
    if (lastList.msg.kind !== 'list') throw new Error('expected list');
    const quoteRows = lastList.msg.sections.flatMap((s) =>
      s.rows.filter((r) => r.id.startsWith('accept_quote_')),
    );
    expect(quoteRows.length).toBe(2);

    await riderStep({ text: acceptId as string });

    const trip = await getTrip(tripId);
    expect(trip?.status).toBe('assigned');
    expect(trip?.quoted_amount_paise).toBe(7000);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('trip_assigned');

    // Driver arrives and enters the OTP.
    await driverStep(DRIVER_B_PHONE, { text: 'arrived' });
    // UX-040: the code prompt repeats the rider's number, alone on its line.
    const arrivedPrompt = messagesTo(DRIVER_B_PHONE).slice(-1)[0];
    expect(bodyOf(arrivedPrompt).split('\n')).toContain(RIDER_PHONE);
    const { data: otp } = await supabaseAdmin
      .from('trip_otps')
      .select('code')
      .eq('trip_id', tripId)
      .single();
    expect(otp).toBeTruthy();

    // A wrong code changes nothing - it does not move the trip to an arrived status.
    await driverStep(DRIVER_B_PHONE, { text: '0000' });
    expect((await getTrip(tripId))?.status).toBe('assigned');

    await driverStep(DRIVER_B_PHONE, { text: (otp as { code: string }).code });
    expect((await getTrip(tripId))?.status).toBe('in_progress');

    // Driver marks done, rider confirms.
    await driverStep(DRIVER_B_PHONE, { text: 'DONE' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_completion_confirm');
    // UX-039: the driver hears the trip is over and what he is owed - not the
    // rider-facing "say Hi" card, and no rating prompt.
    const driverDone = messagesTo(DRIVER_B_PHONE).slice(-1)[0];
    expect(bodyOf(driverDone)).toContain('₹70');
    expect(bodyOf(driverDone)).not.toMatch(/rate|star/i);
    expect((await stateOf(DRIVER_B_PHONE))?.state).toBe('idle');

    await riderStep({ text: 'confirm_yes' });
    expect((await getTrip(tripId))?.status).toBe('completed');

    // Rider rates the driver.
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_rating');
    await riderStep({ text: 'rate_5' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');

    const { data: ratings } = await supabaseAdmin.from('ratings').select('*').eq('trip_id', tripId);
    expect(ratings?.length).toBe(1);

    console.log('\n' + renderLog());
  }, 60000);

  it('still tells the rider the driver started when `arrived` is typed first', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });

    await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });

    // Skipping "I am on the way" is tolerated, but the rider must not get the
    // arrival notice without ever hearing that the auto was coming.
    const since = messageLog.length;
    await driverStep(DRIVER_A_PHONE, { text: 'arrived' });

    expect((await stateOf(DRIVER_A_PHONE))?.state).toBe('awaiting_ride_otp');
    const riderBodies = messagesSince(since)
      .filter((m) => m.to === RIDER_PHONE)
      .map(bodyOf);
    expect(riderBodies.some((b) => b.includes('started towards you'))).toBe(true);
  }, 60000);

  it('does not repeat the on-the-way notice after the driver already started', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });
    await riderStep({ text: findButtonId('accept_quote_', RIDER_PHONE) as string });

    const since = messageLog.length;
    await driverStep(DRIVER_A_PHONE, { text: 'start_trip' });
    await driverStep(DRIVER_A_PHONE, { text: 'arrived' });

    const riderBodies = messagesSince(since)
      .filter((m) => m.to === RIDER_PHONE)
      .map(bodyOf);
    expect(riderBodies.filter((b) => b.includes('started towards you'))).toHaveLength(1);
  }, 60000);

  it('rejects an invalid quote and keeps the driver in the same state', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    await postTrip();

    const quoteBtn = findButtonId('quote_', DRIVER_A_PHONE) as string;
    expect(quoteBtn).toBeTruthy();
    await driverStep(DRIVER_A_PHONE, { text: quoteBtn });
    await driverStep(DRIVER_A_PHONE, { text: 'abc' });

    expect((await stateOf(DRIVER_A_PHONE))?.state).toBe('awaiting_quote_amount');
    const { data: quotes } = await supabaseAdmin.from('quotes').select('*');
    expect(quotes?.length ?? 0).toBe(0);
  }, 60000);
});

/** Book, assign, start and DONE a trip, leaving the rider on the completion prompt. */
async function rideToDone(): Promise<string> {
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
  await driverStep(DRIVER_A_PHONE, { text: 'DONE' });
  return tripId;
}

describe('dispute safety net', () => {
  it('marks an unanswered completion as unconfirmed after dispute_hours - not a dispute', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await rideToDone();

    // The rider never answers. The trip stays in_progress until the clock runs.
    expect((await getTrip(tripId))?.status).toBe('in_progress');
    await supabaseAdmin
      .from('trips')
      .update({ done_at: new Date(Date.now() - 25 * 3_600_000).toISOString() })
      .eq('id', tripId);
    const { error } = await supabaseAdmin.rpc('v3_auto_dispute_stale');
    expect(error).toBeNull();

    // Silence is not the rider accusing anyone: `unconfirmed`, and it does not
    // open a dispute with the office.
    expect((await getTrip(tripId))?.status).toBe('unconfirmed');
    const { data: help } = await supabaseAdmin.from('help_requests').select('id').eq('trip_id', tripId);
    expect(help ?? []).toEqual([]);
  }, 60000);

  it('lets the rider book again after silence marked the trip unconfirmed', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await rideToDone();

    await supabaseAdmin.from('trips').update({ status: 'unconfirmed' }).eq('id', tripId);

    // `unconfirmed` is not an active status for the rider: a new booking starts.
    await riderStep({ text: 'auto' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');
  }, 60000);

  it('refuses a late Yes once the silence has already closed the trip', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await rideToDone();

    await supabaseAdmin.from('trips').update({ status: 'unconfirmed' }).eq('id', tripId);
    await riderStep({ text: 'confirm_yes' });

    // Closed elsewhere; the late tap must not flip it back to completed.
    expect((await getTrip(tripId))?.status).toBe('unconfirmed');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);

  it('Report a problem still disputes and reaches the office', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await rideToDone();

    await riderStep({ text: 'report_problem' });

    expect((await getTrip(tripId))?.status).toBe('disputed');
    const { data: help } = await supabaseAdmin
      .from('help_requests')
      .select('source')
      .eq('trip_id', tripId);
    expect(help?.[0]?.source).toBe('dispute');
  }, 60000);

  it('lets the rider skip the rating instead of trapping them', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { name: 'Ramesh', lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const tripId = await rideToDone();

    await riderStep({ text: 'confirm_yes' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_rating');

    await riderStep({ text: 'stop' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
    expect((await getTrip(tripId))?.status).toBe('completed');

    // Skipping is a full reset: no stale pointers to the completed trip.
    const { data } = await supabaseAdmin
      .from('conversation_sessions')
      .select('current_trip_id, data')
      .eq('phone', RIDER_PHONE)
      .single();
    const session = data as { current_trip_id: string | null; data: Record<string, unknown> };
    expect(session.current_trip_id).toBeNull();
    expect(session.data.pending_trip_id).toBeUndefined();
  }, 60000);
});
