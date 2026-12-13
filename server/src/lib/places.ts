/**
 * Validation for the office's town and landmark edits.
 *
 * Pulled out of the admin route so it can be unit-tested: a town with a
 * zero radius or a landmark at a non-numeric coordinate would be accepted by
 * the database and quietly break the pin check and matching.
 */

type Fields = Record<string, unknown>;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const has = (b: Fields, k: string): boolean => !(k in b);

/** A town is a centre and a positive radius - that is its whole boundary. */
export function areaError(b: Fields, partial: boolean): string | null {
  if ((!partial || 'name' in b) && (typeof b.name !== 'string' || !b.name.trim())) {
    return 'name is required';
  }
  for (const k of ['centre_lat', 'centre_lng']) {
    if (partial && has(b, k)) continue;
    if (!isNum(b[k])) return `${k} must be a number`;
  }
  if (!partial || 'radius_km' in b) {
    if (!isNum(b.radius_km) || !Number.isInteger(b.radius_km) || b.radius_km <= 0) {
      return 'radius_km must be a positive whole number';
    }
  }
  if ('active' in b && typeof b.active !== 'boolean') return 'active must be true or false';
  if ('name_kn' in b && b.name_kn !== null && typeof b.name_kn !== 'string') {
    return 'name_kn must be text or null';
  }
  return null;
}

export interface LandmarkCsvRow {
  name: string;
  name_kn: string | null;
  lat: number;
  lng: number;
  sort_order: number;
  line: number;
}

export interface LandmarkCsvResult {
  rows: LandmarkCsvRow[];
  errors: Array<{ line: number; reason: string }>;
}

/** Split one CSV line, honouring double-quoted fields ("Bus Stand, Main"). */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      out.push(field);
      field = '';
    } else {
      field += ch;
    }
  }
  out.push(field);
  return out.map((f) => f.trim());
}

/**
 * Parse a landmark CSV: `name,name_kn,lat,lng,sort_order`.
 *
 * The header row is optional (a first row whose lat is not a number is
 * skipped), name_kn and sort_order may be blank, and every row goes through
 * the same `landmarkError` guard as the single-add form. Bad rows are
 * collected with their line number instead of failing the whole import.
 */
export function parseLandmarkCsv(csv: string): LandmarkCsvResult {
  const rows: LandmarkCsvRow[] = [];
  const errors: LandmarkCsvResult['errors'] = [];
  const lines = csv.split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = idx + 1;
    if (!raw.trim()) return;
    const [name = '', nameKn = '', lat = '', lng = '', order = ''] = splitCsvLine(raw);
    // Header row: the first column says "name" and the coordinates are not numbers.
    if (idx === 0 && /^name$/i.test(name) && !isNum(Number(lat))) return;

    const b = {
      name,
      name_kn: nameKn || null,
      lat: lat === '' ? undefined : Number(lat),
      lng: lng === '' ? undefined : Number(lng),
      sort_order: order === '' ? 0 : Number(order),
    };
    const problem = landmarkError(b, false);
    if (problem) {
      errors.push({ line, reason: problem });
      return;
    }
    rows.push({
      name: name.trim(),
      name_kn: nameKn || null,
      lat: b.lat as number,
      lng: b.lng as number,
      sort_order: b.sort_order,
      line,
    });
  });
  return { rows, errors };
}

export function landmarkError(b: Fields, partial: boolean): string | null {
  if ((!partial || 'name' in b) && (typeof b.name !== 'string' || !b.name.trim())) {
    return 'name is required';
  }
  for (const k of ['lat', 'lng']) {
    if (partial && has(b, k)) continue;
    if (!isNum(b[k])) return `${k} must be a number`;
  }
  if ('active' in b && typeof b.active !== 'boolean') return 'active must be true or false';
  if ('sort_order' in b && (!isNum(b.sort_order) || !Number.isInteger(b.sort_order))) {
    return 'sort_order must be a whole number';
  }
  if ('name_kn' in b && b.name_kn !== null && typeof b.name_kn !== 'string') {
    return 'name_kn must be text or null';
  }
  return null;
}
