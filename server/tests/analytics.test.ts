import { describe, it, expect } from 'vitest';
import { aggregateDemand, type DemandTrip } from '../src/lib/analytics';

/**
 * Demand aggregation for the analytics map. A trip that ended at a whole
 * locality must be counted somewhere, and a typed drop must be told apart from
 * a pin - otherwise the map silently loses those rides.
 */

const base: DemandTrip = {
  id: 't1',
  status: 'completed',
  pickup_lat: 15.46,
  pickup_lng: 75.0,
  pickup_landmark_id: null,
  pickup_locality_id: null,
  drop_landmark_id: null,
  drop_locality_id: null,
  drop_lat: null,
  drop_lng: null,
  drop_text: null,
};

describe('aggregateDemand', () => {
  it('counts hotspots by landmark and by locality', () => {
    const r = aggregateDemand([
      { ...base, pickup_landmark_id: 'p1', pickup_locality_id: 'l1' },
      { ...base, id: 't2', pickup_landmark_id: 'p1', pickup_locality_id: 'l1' },
      { ...base, id: 't3', pickup_landmark_id: 'p2', pickup_locality_id: 'l2', status: 'expired' },
    ]);
    expect(r.hotspotCount).toBe(3);
    expect(r.byLandmark.get('p1')).toEqual({ trips: 2, unclaimed: 0 });
    expect(r.byLocality.get('l2')).toEqual({ trips: 1, unclaimed: 1 });
  });

  it('counts an area-only drop against its locality', () => {
    const r = aggregateDemand([
      { ...base, drop_locality_id: 'l1', drop_text: 'Kalyan Nagar' },
      { ...base, id: 't2', drop_locality_id: 'l1', drop_text: 'Kalyan Nagar' },
    ]);
    expect(r.areaDropTrips.get('l1')).toBe(2);
    expect(r.typedDrops).toBe(0);
  });

  it('counts a typed-only drop as typed, and a pinned drop as neither', () => {
    const r = aggregateDemand([
      { ...base, drop_text: 'bus stand' },
      { ...base, id: 't2', drop_lat: 15.47, drop_lng: 75.01, drop_text: 'somewhere' },
    ]);
    expect(r.typedDrops).toBe(1);
    expect(r.areaDropTrips.size).toBe(0);
  });

  it('keeps a pinless pickup out of the map cells but still counts its drops', () => {
    const r = aggregateDemand([
      {
        ...base,
        pickup_lat: null,
        pickup_lng: null,
        drop_locality_id: 'l1',
      },
    ]);
    expect(r.cells).toEqual([]);
    expect(r.areaDropTrips.get('l1')).toBe(1);
  });
});
