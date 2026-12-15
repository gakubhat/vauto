import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { setDriverApproval } from '../../src/lib/approval';
import { createArea, getDriverById } from '../../src/state/queries';
import {
  DRIVER_A_PHONE,
  PICKUP,
  RIDER_PHONE,
  findButtonId,
  messageLog,
  messagesTo,
  riderStep,
  seedDriver,
  seedRider,
  setupMockSendMessage,
  stateOf,
  truncateAll,
} from '../engine';

/**
 * S9 (docs/reviews/ux-emulator-2026-12-15.md): the office approved a driver
 * whose `area_id` was still null. Matching is scoped to the trip's town, so he
 * was approved, received no lead, and nothing told the office a town was
 * missing. Approval now requires a town (D-028).
 */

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

async function dispatchesOf(tripId: string): Promise<string[]> {
  const { data } = await supabaseAdmin
    .from('lead_dispatches')
    .select('driver_id')
    .eq('trip_id', tripId);
  return (data ?? []).map((r) => (r as { driver_id: string }).driver_id);
}

/** The rider books a trip next to the driver's base, in his town. */
async function bookNearby(areaId: string): Promise<string> {
  await seedRider(RIDER_PHONE, 'Sita', { areaId });
  await riderStep({ text: 'auto' });
  await riderStep({ location: PICKUP });
  await riderStep({ location: PICKUP });
  await riderStep({ text: 'book_now' });
  return (await stateOf(RIDER_PHONE))?.data?.pending_trip_id as string;
}

describe('approval needs a town', () => {
  it('refuses to approve without a town and leaves no dispatchable driver', async () => {
    const area = await createArea({
      name: 'Town A',
      centre_lat: PICKUP.lat,
      centre_lng: PICKUP.lng,
      radius_km: 20,
    });
    const id = await seedDriver(DRIVER_A_PHONE, { approved: false, radiusKm: 10, areaId: null });

    const refused = await setDriverApproval(id, 'approve');
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.status).toBe(400);

    const row = await getDriverById(id);
    expect(row?.approval_status).toBe('pending');
    expect(row?.area_id).toBeNull();

    const tripId = await bookNearby(area);
    expect(await dispatchesOf(tripId)).not.toContain(id);
    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeUndefined();
    expect(messagesTo(DRIVER_A_PHONE)).toHaveLength(0);
  });

  it('approves once the office sets the town, and he is dispatched', async () => {
    const area = await createArea({
      name: 'Town A',
      centre_lat: PICKUP.lat,
      centre_lng: PICKUP.lng,
      radius_km: 20,
    });
    const id = await seedDriver(DRIVER_A_PHONE, { approved: false, radiusKm: 10, areaId: null });

    // The office sets the town from the detail page (PATCH /drivers/:id).
    await supabaseAdmin.from('drivers').update({ area_id: area }).eq('id', id);

    const approved = await setDriverApproval(id, 'approve');
    expect(approved.ok).toBe(true);

    const row = await getDriverById(id);
    expect(row?.approval_status).toBe('approved');
    expect(row?.area_id).toBe(area);
    expect(row?.trial_ends_at).toBeTruthy();

    const tripId = await bookNearby(area);
    expect(await dispatchesOf(tripId)).toContain(id);
    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeTruthy();
    expect(messagesTo(DRIVER_A_PHONE).length).toBeGreaterThan(0);
  });
});
