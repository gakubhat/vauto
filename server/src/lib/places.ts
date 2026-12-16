/**
 * Validation for the office's town and landmark edits.
 *
 * Pulled out of the admin route so it can be unit-tested: a town with a
 * zero radius or a landmark at a non-numeric coordinate would be accepted by
 * the database and quietly break the pin check and matching.
 */

import { haversineKm } from './geo';

type Fields = Record<string, unknown>;

/**
 * The closest place to a point, or null when the closest one is farther than
 * `maxKm`. Used to give a shared pin a human label ("near Jubilee Circle"):
 * the label says "near", and the pin's own coordinates still drive matching.
 */
export function nearestPlace<T extends { lat: number; lng: number }>(
  point: { lat: number; lng: number },
  places: T[],
  maxKm: number,
): T | null {
  let best: T | null = null;
  let bestKm = Infinity;
  for (const place of places) {
    const km = haversineKm(point, place);
    if (km < bestKm) {
      bestKm = km;
      best = place;
    }
  }
  return best && bestKm <= maxKm ? best : null;
}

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
  if ('place_snap_km' in b) {
    if (!isNum(b.place_snap_km) || b.place_snap_km <= 0) {
      return 'place_snap_km must be a positive number';
    }
  }
  if ('name_kn' in b && b.name_kn !== null && typeof b.name_kn !== 'string') {
    return 'name_kn must be text or null';
  }
  return null;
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
  if ('locality_id' in b && b.locality_id !== null && typeof b.locality_id !== 'string') {
    return 'locality_id must be an id or null';
  }
  return null;
}

/**
 * A locality is a name and an optional centre pin. The pin is for the map and
 * for labelling a nearby pin - it is never a boundary, so it is allowed to sit
 * outside the town circle (the office sees a warning, not an error).
 */
export function localityError(b: Fields, partial: boolean): string | null {
  if ((!partial || 'name' in b) && (typeof b.name !== 'string' || !b.name.trim())) {
    return 'name is required';
  }
  const hasLat = 'centre_lat' in b;
  const hasLng = 'centre_lng' in b;
  if (hasLat !== hasLng) return 'centre_lat and centre_lng go together';
  for (const k of ['centre_lat', 'centre_lng']) {
    if (k in b && b[k] !== null && !isNum(b[k])) return `${k} must be a number or null`;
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
