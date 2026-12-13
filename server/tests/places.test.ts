import { describe, it, expect } from 'vitest';
import { areaError, landmarkError, parseLandmarkCsv } from '../src/lib/places';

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
});

describe('landmark CSV import', () => {
  it('reads an optional header, Kannada names and a quoted comma', () => {
    const { rows, errors } = parseLandmarkCsv(
      [
        'name,name_kn,lat,lng,sort_order',
        'Bus Stand,ಬಸ್ ನಿಲ್ದಾಣ,15.2689,76.3909,1',
        '"Main Road, Old Town",,15.27,76.39,',
        '',
      ].join('\n'),
    );
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { name: 'Bus Stand', name_kn: 'ಬಸ್ ನಿಲ್ದಾಣ', lat: 15.2689, lng: 76.3909, sort_order: 1, line: 2 },
      { name: 'Main Road, Old Town', name_kn: null, lat: 15.27, lng: 76.39, sort_order: 0, line: 3 },
    ]);
  });

  it('works with no header row', () => {
    const { rows } = parseLandmarkCsv('Hospital,,15.1,76.1,2');
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('Hospital');
  });

  it('keeps the good rows and reports each bad one with its line', () => {
    const { rows, errors } = parseLandmarkCsv(
      ['Temple,,15.3,76.4,0', ',no name,15.3,76.4,0', 'No Coords,,x,76.4,0'].join('\n'),
    );
    expect(rows.map((r) => r.name)).toEqual(['Temple']);
    expect(errors).toEqual([
      { line: 2, reason: 'name is required' },
      { line: 3, reason: 'lat must be a number' },
    ]);
  });

  it('tolerates Windows line endings', () => {
    const { rows } = parseLandmarkCsv('Market,,15.2,76.2,0\r\nPark,,15.21,76.21,1\r\n');
    expect(rows.map((r) => r.name)).toEqual(['Market', 'Park']);
  });
});
