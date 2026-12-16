/**
 * The office CSV round trip for a town: export, template and import.
 *
 * Import is validated as a whole file before anything is written: a file with
 * one bad row writes nothing, and every error comes back with its line number.
 * The rules that need the database (an id belongs to this town, a locality name
 * exists) are checked here against rows the route loaded, so the logic stays
 * pure and unit-tested.
 */
import { haversineKm, type LatLng } from './geo';

export type PlaceFile = 'towns' | 'localities' | 'places';

export const FILE_COLUMNS: Record<PlaceFile, string[]> = {
  towns: ['id', 'name', 'name_kn', 'place_snap_km', 'active'],
  localities: ['id', 'name', 'name_kn', 'centre_lat', 'centre_lng', 'active', 'sort_order'],
  places: ['id', 'name', 'name_kn', 'lat', 'lng', 'locality', 'active', 'sort_order'],
};

export interface CsvError {
  line: number;
  reason: string;
}

export interface CsvWarning {
  line: number;
  reason: string;
}

export interface CsvResult<T> {
  rows: T[];
  errors: CsvError[];
  warnings: CsvWarning[];
  /** Place names with no Kannada name - counted, never an error. */
  noKannada: string[];
}

// ── CSV text ──────────────────────────────────────────────────────────

export interface CsvRecord {
  line: number;
  cells: string[];
}

/**
 * Split CSV text into records. Handles a leading byte-order mark (Excel writes
 * one), quoted fields with commas or newlines inside, doubled quotes and CRLF.
 * Blank lines are skipped but the line counter still advances, so an error's
 * line number matches what the office sees in a text editor.
 */
export function parseCsvText(text: string): CsvRecord[] {
  const src = text.replace(/^\ufeff/, '');
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let recordLine = 1;

  const endField = (): void => {
    cells.push(field);
    field = '';
  };
  const endRecord = (): void => {
    endField();
    if (cells.some((c) => c.trim() !== '')) records.push({ line: recordLine, cells });
    cells = [];
    recordLine = line;
  };

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        if (ch === '\n') line += 1;
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      endField();
    } else if (ch === '\n') {
      endRecord();
      line += 1;
      recordLine = line;
    } else if (ch === '\r') {
      // swallowed; the \n ends the record
    } else {
      field += ch;
    }
  }
  if (field !== '' || cells.length > 0) endRecord();
  return records;
}

function csvCell(v: string | number | null): string {
  const s = v === null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One CSV file with a byte-order mark (Excel needs it to show Kannada). */
export function toCsv(header: string[], rows: Array<Array<string | number | null>>): string {
  const lines = [header, ...rows].map((r) => r.map(csvCell).join(','));
  return `\ufeff${lines.join('\r\n')}\r\n`;
}

/** A coordinate with at least 5 decimals, so a round trip does not move a pin. */
export function coord(n: number): string {
  const s = String(n);
  const decimals = s.split('.')[1]?.length ?? 0;
  return decimals >= 5 ? s : n.toFixed(5);
}

// ── Cell parsing ─────────────────────────────────────────────────────

const blank = (s: string | undefined): boolean => s === undefined || s.trim() === '';
const text = (s: string | undefined): string => (s ?? '').trim();

function parseBool(s: string | undefined): boolean | null {
  const v = text(s).toLowerCase();
  if (['true', 'yes', '1'].includes(v)) return true;
  if (['false', 'no', '0'].includes(v)) return false;
  return null;
}

function parseNumber(s: string | undefined): number | null | undefined {
  if (blank(s)) return null;
  const n = Number(text(s));
  return Number.isFinite(n) ? n : undefined;
}

interface Table<T> {
  header: string[];
  records: CsvRecord[];
  errors: CsvError[];
  warnings: CsvWarning[];
  noKannada: string[];
  rows: T[];
}

function openTable<T>(file: PlaceFile, csv: string): Table<T> {
  const header = FILE_COLUMNS[file];
  const records = parseCsvText(csv);
  const errors: CsvError[] = [];
  const first = records[0];
  if (!first) {
    errors.push({ line: 1, reason: 'the file is empty' });
    return { header, records: [], errors, warnings: [], noKannada: [], rows: [] };
  }
  const got = first.cells.map((c) => text(c).toLowerCase());
  if (got.join(',') !== header.join(',')) {
    errors.push({ line: first.line, reason: `header must be ${header.join(',')}` });
  }
  return {
    header,
    records: records.slice(1),
    errors,
    warnings: [],
    noKannada: [],
    rows: [],
  };
}

/** Column access by header name, so a reordered file still reads. */
function cell(rec: CsvRecord, header: string[], column: string): string | undefined {
  return rec.cells[header.indexOf(column)];
}

function outsideCircle(point: LatLng, centre: LatLng, radiusKm: number): boolean {
  return haversineKm(centre, point) > radiusKm;
}

// ── towns.csv ────────────────────────────────────────────────────────

export interface TownCsvRow {
  line: number;
  id: string;
  name: string;
  name_kn: string | null;
  place_snap_km: number;
  active: boolean;
}

export function parseTownCsv(csv: string, townId: string): CsvResult<TownCsvRow> {
  const t = openTable<TownCsvRow>('towns', csv);
  for (const rec of t.records) {
    const id = text(cell(rec, t.header, 'id'));
    const name = text(cell(rec, t.header, 'name'));
    const nameKn = text(cell(rec, t.header, 'name_kn'));
    const snap = parseNumber(cell(rec, t.header, 'place_snap_km'));
    const active = parseBool(cell(rec, t.header, 'active'));
    if (id && id !== townId) t.errors.push({ line: rec.line, reason: 'id does not belong to this town' });
    if (!name) t.errors.push({ line: rec.line, reason: 'name is required' });
    if (snap === null || snap === undefined || snap <= 0) {
      t.errors.push({ line: rec.line, reason: 'place_snap_km must be a positive number' });
    }
    if (active === null) t.errors.push({ line: rec.line, reason: 'active must be true or false' });
    if (!name || snap === null || snap === undefined || snap <= 0 || active === null) continue;
    t.rows.push({
      line: rec.line,
      id: id || townId,
      name,
      name_kn: nameKn || null,
      place_snap_km: snap,
      active,
    });
  }
  if (t.errors.length === 0 && t.rows.length !== 1) {
    t.errors.push({ line: 1, reason: 'the town file must hold exactly one row' });
  }
  return { rows: t.rows, errors: t.errors, warnings: t.warnings, noKannada: t.noKannada };
}

// ── localities.csv ──────────────────────────────────────────────────

export interface LocalityRef {
  id: string;
  name: string;
}

export interface LocalityCsvRow {
  line: number;
  id: string | null;
  name: string;
  name_kn: string | null;
  centre_lat: number | null;
  centre_lng: number | null;
  active: boolean;
  sort_order: number;
}

export function parseLocalitiesCsv(
  csv: string,
  existing: LocalityRef[],
  centre: LatLng,
  radiusKm: number,
): CsvResult<LocalityCsvRow> {
  const t = openTable<LocalityCsvRow>('localities', csv);
  const ids = new Set(existing.map((e) => e.id));
  const names = new Map<string, number>(existing.map((e) => [e.name.toLowerCase(), 0]));

  for (const rec of t.records) {
    const id = text(cell(rec, t.header, 'id'));
    const name = text(cell(rec, t.header, 'name'));
    const nameKn = text(cell(rec, t.header, 'name_kn'));
    const lat = parseNumber(cell(rec, t.header, 'centre_lat'));
    const lng = parseNumber(cell(rec, t.header, 'centre_lng'));
    const active = parseBool(cell(rec, t.header, 'active'));
    const orderRaw = cell(rec, t.header, 'sort_order');
    const order = blank(orderRaw) ? 0 : Number(text(orderRaw));

    const before = t.errors.length;
    if (id && !ids.has(id)) t.errors.push({ line: rec.line, reason: 'id does not belong to this town' });
    if (!name) t.errors.push({ line: rec.line, reason: 'name is required' });
    if ((lat === undefined) || (lng === undefined)) {
      t.errors.push({ line: rec.line, reason: 'centre_lat and centre_lng must be numbers' });
    } else if ((lat === null) !== (lng === null)) {
      t.errors.push({ line: rec.line, reason: 'centre_lat and centre_lng go together' });
    }
    if (active === null) t.errors.push({ line: rec.line, reason: 'active must be true or false' });
    if (!Number.isInteger(order)) {
      t.errors.push({ line: rec.line, reason: 'sort_order must be a whole number' });
    }
    if (t.errors.length > before || lat === undefined || lng === undefined) continue;

    const key = name.toLowerCase();
    const old = existing.find((e) => e.id === id);
    if (old) names.delete(old.name.toLowerCase());
    if (names.has(key)) {
      t.errors.push({ line: rec.line, reason: `duplicate locality name "${name}"` });
      continue;
    }
    names.set(key, rec.line);
    if (lat !== null && lng !== null && outsideCircle({ lat, lng }, centre, radiusKm)) {
      t.warnings.push({ line: rec.line, reason: 'outside the town circle' });
    }
    t.rows.push({
      line: rec.line,
      id: id || null,
      name,
      name_kn: nameKn || null,
      centre_lat: lat,
      centre_lng: lng,
      active: active as boolean,
      sort_order: order,
    });
  }
  return { rows: t.rows, errors: t.errors, warnings: t.warnings, noKannada: t.noKannada };
}

// ── places.csv ──────────────────────────────────────────────────────

export interface PlaceRef {
  id: string;
  name: string;
  locality_id: string | null;
}

export interface PlaceCsvRow {
  line: number;
  id: string | null;
  name: string;
  name_kn: string | null;
  lat: number;
  lng: number;
  locality: string | null;
  active: boolean;
  sort_order: number;
}

export function parsePlacesCsv(
  csv: string,
  localities: LocalityRef[],
  existing: PlaceRef[],
  centre: LatLng,
  radiusKm: number,
): CsvResult<PlaceCsvRow> {
  const t = openTable<PlaceCsvRow>('places', csv);
  const ids = new Set(existing.map((e) => e.id));
  const byName = new Map(localities.map((l) => [l.name.toLowerCase(), l.id]));
  const groupKey = (localityId: string | null, name: string): string =>
    `${localityId ?? ''}|${name.toLowerCase()}`;
  const names = new Map<string, number>(
    existing.map((e) => [groupKey(e.locality_id, e.name), 0]),
  );

  for (const rec of t.records) {
    const id = text(cell(rec, t.header, 'id'));
    const name = text(cell(rec, t.header, 'name'));
    const nameKn = text(cell(rec, t.header, 'name_kn'));
    const lat = parseNumber(cell(rec, t.header, 'lat'));
    const lng = parseNumber(cell(rec, t.header, 'lng'));
    const localityName = text(cell(rec, t.header, 'locality'));
    const active = parseBool(cell(rec, t.header, 'active'));
    const orderRaw = cell(rec, t.header, 'sort_order');
    const order = blank(orderRaw) ? 0 : Number(text(orderRaw));
    const localityId = localityName ? (byName.get(localityName.toLowerCase()) ?? null) : null;

    const before = t.errors.length;
    if (id && !ids.has(id)) t.errors.push({ line: rec.line, reason: 'id does not belong to this town' });
    if (!name) t.errors.push({ line: rec.line, reason: 'name is required' });
    if (localityName && !localityId) {
      t.errors.push({ line: rec.line, reason: `unknown locality "${localityName}"` });
    }
    if (lat === null || lat === undefined) t.errors.push({ line: rec.line, reason: 'lat must be a number' });
    if (lng === null || lng === undefined) t.errors.push({ line: rec.line, reason: 'lng must be a number' });
    if (active === null) t.errors.push({ line: rec.line, reason: 'active must be true or false' });
    if (!Number.isInteger(order)) {
      t.errors.push({ line: rec.line, reason: 'sort_order must be a whole number' });
    }
    if (t.errors.length > before) continue;

    const key = groupKey(localityId, name);
    const old = existing.find((e) => e.id === id);
    if (old) names.delete(groupKey(old.locality_id, old.name));
    if (names.has(key)) {
      t.errors.push({ line: rec.line, reason: `duplicate place name "${name}" in this group` });
      continue;
    }
    names.set(key, rec.line);
    if (outsideCircle({ lat: lat as number, lng: lng as number }, centre, radiusKm)) {
      t.warnings.push({ line: rec.line, reason: 'outside the town circle' });
    }
    if (!nameKn) t.noKannada.push(name);
    t.rows.push({
      line: rec.line,
      id: id || null,
      name,
      name_kn: nameKn || null,
      lat: lat as number,
      lng: lng as number,
      locality: localityName || null,
      active: active as boolean,
      sort_order: order,
    });
  }
  return { rows: t.rows, errors: t.errors, warnings: t.warnings, noKannada: t.noKannada };
}

// ── Templates and README ────────────────────────────────────────────

export function templateCsv(file: PlaceFile): string {
  return toCsv(FILE_COLUMNS[file], []);
}

export const README_TXT = `V3 Auto Board - town data files

Three CSV files, one upload per file:
  towns.csv       ${FILE_COLUMNS.towns.join(',')}
  localities.csv  ${FILE_COLUMNS.localities.join(',')}
  places.csv      ${FILE_COLUMNS.places.join(',')}

ORDER
Import localities before places. The places file names a locality by NAME, so a
locality renamed in localities.csv must use the new name in places.csv in the
same upload.

VALID VALUES
  active       true / false (also yes / no, 1 / 0)
  name_kn      Kannada name. May be blank - the summary lists those places.
  id           Leave blank to add a row. A value must be an existing row of
               THIS town. Do not edit ids by hand, and import never deletes.
  lat / lng    Decimal degrees. Keep at least 5 decimals so a pin does not move.
  locality     The locality NAME, or blank for a town-level place.

EXAMPLE ROWS
  towns.csv       ,Dharwad,ಧಾರವಾಡ,1.5,true
  localities.csv  ,Vidyagiri,ವಿದ್ಯಾಗಿರಿ,15.440813,75.016859,true,1
  places.csv      ,Jubilee Circle,ಜುಬಿಲಿ ಸರ್ಕಲ್,15.458088,75.007578,City Centre,true,3

WARNINGS
A coordinate outside the town circle is a warning, not an error: the row is
imported. Enlarge the town circle if the place really is inside the town.

ERRORS
If any row has an error nothing is written. Fix the listed line numbers and
upload the whole file again.
`;
