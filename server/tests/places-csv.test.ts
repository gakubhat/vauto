import { describe, it, expect } from 'vitest';
import {
  FILE_COLUMNS,
  parseCsvText,
  toCsv,
  coord,
  parseTownCsv,
  parseLocalitiesCsv,
  parsePlacesCsv,
} from '../src/lib/places-csv';

/**
 * The office CSV round trip. A hand-edited file is the riskiest input in the
 * whole app: one bad row must stop the whole import, and a round trip must not
 * move a pin or rename a place. Pure - no database.
 */

const TOWN = { centre: { lat: 15.452222, lng: 74.998856 }, radiusKm: 4 };
const TOWN_ID = 'town-1';

const header = (file: 'towns' | 'localities' | 'places'): string =>
  FILE_COLUMNS[file].join(',');

describe('CSV text', () => {
  it('reads a file with a BOM, quoted commas and CRLF', () => {
    const rows = parseCsvText('\ufeffname,note\r\n"Bus Stand, Main",ok\r\n');
    expect(rows).toEqual([
      { line: 1, cells: ['name', 'note'] },
      { line: 2, cells: ['Bus Stand, Main', 'ok'] },
    ]);
  });

  it('keeps a quoted newline inside one cell', () => {
    const rows = parseCsvText('a,b\n"two\nlines",x\n');
    expect(rows[1]).toEqual({ line: 2, cells: ['two\nlines', 'x'] });
  });

  it('writes a BOM and quotes only what needs it', () => {
    const csv = toCsv(['name', 'kn'], [['Market', 'ಸಂತೆ'], ['A, B', 'say "hi"']]);
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain('Market,ಸಂತೆ');
    expect(csv).toContain('"A, B","say ""hi"""');
  });

  it('keeps at least five decimals on a coordinate', () => {
    expect(coord(15.44)).toBe('15.44000');
    expect(coord(15.452222123)).toBe('15.452222123');
  });
});

describe('town file', () => {
  const good = [header('towns'), `${TOWN_ID},Dharwad,ಧಾರವಾಡ,1.5,true`].join('\n');

  it('accepts the town row', () => {
    const r = parseTownCsv(good, TOWN_ID);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { line: 2, id: TOWN_ID, name: 'Dharwad', name_kn: 'ಧಾರವಾಡ', place_snap_km: 1.5, active: true },
    ]);
  });

  it('treats a blank id as this town, and refuses another town id', () => {
    const blank = parseTownCsv([header('towns'), ',Dharwad,,1,true'].join('\n'), TOWN_ID);
    expect(blank.rows[0].id).toBe(TOWN_ID);
    const other = parseTownCsv([header('towns'), 'town-2,Dharwad,,1,true'].join('\n'), TOWN_ID);
    expect(other.errors).toEqual([{ line: 2, reason: 'id does not belong to this town' }]);
  });

  it('rejects a bad boolean, a bad threshold and a missing name', () => {
    const r = parseTownCsv(
      [header('towns'), `${TOWN_ID},,x,0,maybe`].join('\n'),
      TOWN_ID,
    );
    expect(r.errors.map((e) => e.reason)).toEqual([
      'name is required',
      'place_snap_km must be a positive number',
      'active must be true or false',
    ]);
  });
});

describe('localities file', () => {
  const existing = [{ id: 'loc-1', name: 'City Centre' }];
  const good = [
    header('localities'),
    `loc-1,City Centre,ನಗರ ಮಧ್ಯ,15.458088,75.007578,true,1`,
    `,Vidyagiri,ವಿದ್ಯಾಗಿರಿ,,,yes,2`,
  ].join('\n');

  it('accepts an edit and a new row, with or without a pin', () => {
    const r = parseLocalitiesCsv(good, existing, TOWN.centre, TOWN.radiusKm);
    expect(r.errors).toEqual([]);
    expect(r.rows.map((x) => [x.id, x.name, x.centre_lat])).toEqual([
      ['loc-1', 'City Centre', 15.458088],
      [null, 'Vidyagiri', null],
    ]);
  });

  it('refuses an id from another town', () => {
    const r = parseLocalitiesCsv(
      [header('localities'), 'loc-9,Elsewhere,,,,true,0'].join('\n'),
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.errors).toEqual([{ line: 2, reason: 'id does not belong to this town' }]);
  });

  it('rejects a duplicate name, in the file or against a kept row', () => {
    const inFile = parseLocalitiesCsv(
      [header('localities'), ',Saptapur,,,,true,0', ',saptapur,,,,true,1'].join('\n'),
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(inFile.errors).toEqual([{ line: 3, reason: 'duplicate locality name "saptapur"' }]);

    const againstDb = parseLocalitiesCsv(
      [header('localities'), ',city centre,,,,true,0'].join('\n'),
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(againstDb.errors[0].reason).toContain('duplicate locality name');
  });

  it('warns, but does not fail, on a pin outside the town circle', () => {
    const r = parseLocalitiesCsv(
      [header('localities'), ',Far,,15.9,75.9,true,0'].join('\n'),
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([{ line: 2, reason: 'outside the town circle' }]);
  });

  it('rejects half a pin and a fractional sort order', () => {
    const r = parseLocalitiesCsv(
      [header('localities'), ',Half, ,15.45,,true,1.5'].join('\n'),
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.errors.map((e) => e.reason)).toEqual([
      'centre_lat and centre_lng go together',
      'sort_order must be a whole number',
    ]);
  });
});

describe('places file', () => {
  const localities = [
    { id: 'loc-1', name: 'City Centre' },
    { id: 'loc-2', name: 'Vidyagiri' },
  ];
  const existing = [
    { id: 'pl-1', name: 'Bus Stand', locality_id: 'loc-1' },
    { id: 'pl-2', name: 'Temple', locality_id: null },
  ];
  const line = (rest: string): string => [header('places'), rest].join('\n');

  it('accepts town level (blank locality) and a locality by name', () => {
    const r = parsePlacesCsv(
      line('pl-2,Temple,,15.45,75.0,,true,0\n,Market,,15.46,75.01,Vidyagiri,true,1'),
      localities,
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.errors).toEqual([]);
    expect(r.rows.map((x) => [x.name, x.locality])).toEqual([
      ['Temple', null],
      ['Market', 'Vidyagiri'],
    ]);
  });

  it('rejects an unknown locality name', () => {
    const r = parsePlacesCsv(
      line(',Market,,15.46,75.01,Nowhere,true,0'),
      localities,
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.errors).toEqual([{ line: 2, reason: 'unknown locality "Nowhere"' }]);
  });

  it('rejects a duplicate name in the same group only', () => {
    const sameGroup = parsePlacesCsv(
      line(',Bus Stand,,15.46,75.01,City Centre,true,0'),
      localities,
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(sameGroup.errors[0].reason).toContain('duplicate place name');

    const otherGroup = parsePlacesCsv(
      line(',Bus Stand,,15.46,75.01,Vidyagiri,true,0'),
      localities,
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(otherGroup.errors).toEqual([]);
  });

  it('rejects a bad id, a missing coordinate and a bad boolean', () => {
    const r = parsePlacesCsv(
      line('pl-9,X,,not-a-number,75.0,,maybe,0'),
      localities,
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.errors.map((e) => e.reason)).toEqual([
      'id does not belong to this town',
      'lat must be a number',
      'active must be true or false',
    ]);
  });

  it('warns outside the circle and lists a place with no Kannada name', () => {
    const r = parsePlacesCsv(
      line(',Far,,15.9,75.9,,true,0\n,Near,ಹತ್ತಿರ,15.45,75.0,,true,1'),
      localities,
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.warnings).toEqual([{ line: 2, reason: 'outside the town circle' }]);
    expect(r.noKannada).toEqual(['Far']);
    expect(r.errors).toEqual([]);
  });

  it('fails the whole file when one row is bad', () => {
    const r = parsePlacesCsv(
      line(',Good,,15.45,75.0,,true,0\n,Bad,,x,75.0,,true,1'),
      localities,
      existing,
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.rows.map((x) => x.name)).toEqual(['Good']);
    expect(r.errors).toEqual([{ line: 3, reason: 'lat must be a number' }]);
  });
});

describe('round trip', () => {
  it('exports and re-imports a place unchanged', () => {
    const csv = toCsv(FILE_COLUMNS.places, [
      ['pl-1', 'Bus Stand', 'ಬಸ್ ನಿಲ್ದಾಣ', coord(15.458088), coord(75.007578), 'City Centre', 'true', 1],
    ]);
    const r = parsePlacesCsv(
      csv,
      [{ id: 'loc-1', name: 'City Centre' }],
      [{ id: 'pl-1', name: 'Bus Stand', locality_id: 'loc-1' }],
      TOWN.centre,
      TOWN.radiusKm,
    );
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({
      id: 'pl-1',
      name: 'Bus Stand',
      name_kn: 'ಬಸ್ ನಿಲ್ದಾಣ',
      lat: 15.458088,
      lng: 75.007578,
      locality: 'City Centre',
      active: true,
      sort_order: 1,
    });
  });
});
