import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { recordRating } from '../../src/lib/ratings';
import { DRIVER_A_PHONE, PICKUP, seedDriver, seedRider, setupMockSendMessage, truncateAll } from '../engine';

beforeAll(async () => {
  setupMockSendMessage();
  await truncateAll();
});
beforeEach(async () => {
  await truncateAll();
});
afterAll(async () => {
  await truncateAll();
});

async function completedTripFor(riderId: string, driverId: string): Promise<string> {
  const id = crypto.randomUUID();
  await supabaseAdmin.from('trips').insert({
    id,
    rider_id: riderId,
    driver_id: driverId,
    status: 'completed',
    pickup_lat: PICKUP.lat,
    pickup_lng: PICKUP.lng,
    completed_at: new Date().toISOString(),
  });
  return id;
}

async function driverRating(driverId: string): Promise<{ avg: number; count: number }> {
  const { data } = await supabaseAdmin
    .from('drivers')
    .select('rating_avg, rating_count')
    .eq('id', driverId)
    .single();
  const row = data as { rating_avg: number; rating_count: number };
  return { avg: row.rating_avg, count: row.rating_count };
}

describe('ratings are counted once per trip', () => {
  it('does not count a repeated rating for the same trip twice', async () => {
    const riderId = await seedRider();
    const driverId = await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng });
    const tripId = await completedTripFor(riderId, driverId);

    await recordRating(tripId, 'rider', driverId, 5);
    await recordRating(tripId, 'rider', driverId, 5);

    expect(await driverRating(driverId)).toEqual({ avg: 5, count: 1 });
  }, 60000);

  it('replaces the earlier stars when the same trip is rated again', async () => {
    const riderId = await seedRider();
    const driverId = await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng });
    const first = await completedTripFor(riderId, driverId);
    const second = await completedTripFor(riderId, driverId);

    await recordRating(first, 'rider', driverId, 5);
    await recordRating(second, 'rider', driverId, 3);
    expect(await driverRating(driverId)).toEqual({ avg: 4, count: 2 });

    await recordRating(first, 'rider', driverId, 1);
    expect(await driverRating(driverId)).toEqual({ avg: 2, count: 2 });
  }, 60000);
});
