import { describe, it, expect } from 'vitest';
import { areaError, landmarkError, localityError, nearestPlace } from '../src/lib/places';

/**
 * Office edits of towns and landmarks. A zero radius or a non-numeric
 * coordinate would be stored happily and then break the pin check and matching,
 * so the guards are asserted here rather than trusted. Pure - no database.
 */

describe('town validation', () => {
  const good = { name: 'Hosapete', centre_lat: 15.2689, centre_lng: 76.3909, radius_km: 15 };

  it('accepts a complete town', () => {
    expect(areaError(good, false)).toBeNull();
  });

  it('requires a name, numeric centre and a positive whole radius', () => {
    expect(areaError({ ...good, name: '  ' }, false)).toBe('name is required');
    expect(areaError({ ...good, centre_lat: '15.2' }, false)).toBe('centre_lat must be a number');
    expect(areaError({ ...good, radius_km: 0 }, false)).toBe('radius_km must be a positive whole number');
    expect(areaError({ ...good, radius_km: 1.5 }, false)).toBe('radius_km must be a positive whole number');
    expect(areaError({ ...good, radius_km: undefined }, false)).toBe('radius_km must be a positive whole number');
  });

  it('checks only the fields a partial edit carries', () => {
    expect(areaError({ active: false }, true)).toBeNull();
    expect(areaError({ radius_km: 0 }, true)).toBe('radius_km must be a positive whole number');
    expect(areaError({ active: 'no' }, true)).toBe('active must be true or false');
  });

  it('needs a positive snap threshold', () => {
    expect(areaError({ place_snap_km: 0.5 }, true)).toBeNull();
    expect(areaError({ place_snap_km: 0 }, true)).toBe('place_snap_km must be a positive number');
    expect(areaError({ place_snap_km: 'far' }, true)).toBe('place_snap_km must be a positive number');
  });
});

describe('landmark validation', () => {
  const good = { name: 'Bus Stand', lat: 15.2689, lng: 76.3909 };

  it('accepts a complete landmark', () => {
    expect(landmarkError(good, false)).toBeNull();
  });

  it('requires a name and numeric coordinates', () => {
    expect(landmarkError({ ...good, name: '' }, false)).toBe('name is required');
    expect(landmarkError({ ...good, lat: Number.NaN }, false)).toBe('lat must be a number');
    expect(landmarkError({ ...good, lng: null }, false)).toBe('lng must be a number');
  });

  it('rejects a fractional sort order', () => {
    expect(landmarkError({ sort_order: 1.5 }, true)).toBe('sort_order must be a whole number');
    expect(landmarkError({ sort_order: 2 }, true)).toBeNull();
  });

  it('accepts a locality group id or null, never junk', () => {
    expect(landmarkError({ ...good, locality_id: null }, false)).toBeNull();
    expect(landmarkError({ ...good, locality_id: 'a-uuid' }, false)).toBeNull();
    expect(landmarkError({ ...good, locality_id: 7 }, false)).toBe('locality_id must be an id or null');
  });
});

describe('shared-pin label', () => {
  // ~1.1 km per 0.01 degrees of latitude.
  const places = [{ id: 'near', lat: 15.46, lng: 75.0 }];
  const point = { lat: 15.48, lng: 75.0 }; // ~2.2 km away

  it('picks the nearest place only inside the threshold', () => {
    expect(nearestPlace({ lat: 15.46, lng: 75.0 }, places, 1)?.id).toBe('near');
    expect(nearestPlace(point, places, 1)).toBeNull();
    // The threshold is per town, so the same point matches a larger one.
    expect(nearestPlace(point, places, 3)?.id).toBe('near');
  });
});

describe('locality validation', () => {
  const good = { name: 'Vidyagiri', name_kn: 'ವಿದ್ಯಾಗಿರಿ', centre_lat: 15.44, centre_lng: 75.01 };

  it('accepts a complete locality', () => {
    expect(localityError(good, false)).toBeNull();
  });

  it('requires a name', () => {
    expect(localityError({ ...good, name: ' ' }, false)).toBe('name is required');
  });

  it('allows no centre pin, but never half of one', () => {
    expect(localityError({ name: 'Saptapur', centre_lat: null, centre_lng: null }, false)).toBeNull();
    expect(localityError({ name: 'Saptapur', centre_lat: 15.4 }, false)).toBe(
      'centre_lat and centre_lng go together',
    );
    expect(localityError({ centre_lat: 'x', centre_lng: 75 }, true)).toBe(
      'centre_lat must be a number or null',
    );
  });

  it('checks only the fields a partial edit carries', () => {
    expect(localityError({ active: false }, true)).toBeNull();
    expect(localityError({ sort_order: 1.5 }, true)).toBe('sort_order must be a whole number');
    expect(localityError({ name_kn: 5 }, true)).toBe('name_kn must be text or null');
  });
});
