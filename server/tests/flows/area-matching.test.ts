import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { setupMockSendMessage, truncateAll, seedDriver, seedRider, riderStep, driverStep, findButtonId, stateOf, messagesTo, DRIVER_A_PHONE } from '../engine';
import { supabaseAdmin } from '../../src/supabase/client';
import { createArea, getTrip } from '../../src/state/queries';

/**
 * Two towns: a driver belongs to exactly one, and matching filters by the
 * trip's town before the radius. Without the area filter a driver in B is
 * offered a trip in A whenever the two towns are within his radius - which a
 * multi-town deployment makes happen all the time at the edges.
 */

const DRIVER_B_PHONE = '+919999000003';
// Both drivers sit at the same point, so only the area can tell them apart.
const AT = { lat: 12.9716, lng: 77.5946 };

beforeAll(() => setupMockSendMessage());
beforeEach(() => truncateAll());
afterAll(() => truncateAll());

describe('matching is scoped to a town', () => {
  it('offers a trip only to drivers in the trip town', async () => {
    const areaA = await createArea({ name: 'Town A', centre_lat: AT.lat, centre_lng: AT.lng, radius_km: 20 });
    const areaB = await createArea({ name: 'Town B', centre_lat: AT.lat, centre_lng: AT.lng, radius_km: 20 });
    await seedDriver(DRIVER_A_PHONE, { lat: AT.lat, lng: AT.lng, radiusKm: 10, areaId: areaA });
    await seedDriver(DRIVER_B_PHONE, { lat: AT.lat, lng: AT.lng, radiusKm: 10, areaId: areaB });
    await seedRider('+919999000001', 'Sita', { areaId: areaA });

    await riderStep({ text: 'auto' });
    await riderStep({ location: AT });
    await riderStep({ location: AT });
    await riderStep({ text: 'book_now' });

    const tripId = (await stateOf('+919999000001'))?.data?.pending_trip_id as string;
    expect((await getTrip(tripId))?.area_id).toBe(areaA);

    // Driver A is in town A, so he gets the lead; driver B never does.
    expect(findButtonId('quote_', DRIVER_A_PHONE)).toBeTruthy();
    expect(messagesTo(DRIVER_B_PHONE)).toHaveLength(0);
  });
});
