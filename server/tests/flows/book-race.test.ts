import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { getTrip } from '../../src/state/queries';
import {
  DRIVER_A_PHONE,
  PICKUP,
  RIDER_PHONE,
  driverStep,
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

describe('booking while a trip is already live', () => {
  it('answers with the live trip instead of going silent when the insert is refused', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const liveId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });

    // A second Book now (double tap, or a stale confirm card) reaches the insert
    // while the first trip is still live. The DB refuses it.
    await supabaseAdmin
      .from('conversation_sessions')
      .update({ state: 'awaiting_trip_confirm', current_trip_id: null, data: {} })
      .eq('phone', RIDER_PHONE);
    messageLog.length = 0;

    await riderStep({ text: 'book_now' });

    const replies = messageLog.filter((m) => m.to === RIDER_PHONE);
    expect(replies.length).toBeGreaterThan(0);
    expect((await getTrip(liveId))?.status).toBe('open');
    const session = await stateOf(RIDER_PHONE);
    expect(session?.state).toBe('collecting_quotes');
    expect(session?.data.pending_trip_id).toBe(liveId);
  }, 60000);
});
