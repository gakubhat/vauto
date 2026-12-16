/**
 * Demand aggregation for the analytics map, kept pure so it can be tested
 * without a database. The route only adds names and auth.
 */

export interface DemandTrip {
  id: string;
  status: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  pickup_landmark_id: string | null;
  pickup_locality_id: string | null;
  drop_landmark_id: string | null;
  drop_locality_id: string | null;
  drop_lat: number | null;
  drop_lng: number | null;
  drop_text: string | null;
}

export interface DemandCell {
  trips: number;
  unclaimed: number;
  points: Array<{
    id: string;
    lat: number;
    lng: number;
    status: string;
    unclaimed: boolean;
    landmarkId: string | null;
  }>;
}

export interface DemandAggregate {
  cells: Array<{ cell: string } & DemandCell>;
  hotspotCount: number;
  pinCount: number;
  byLandmark: Map<string, { trips: number; unclaimed: number }>;
  /** Pickup counts per locality - a place belongs to one, so this is the area view. */
  byLocality: Map<string, { trips: number; unclaimed: number }>;
  /** Area-only drops: a locality, no pin. Without this those rides vanish. */
  areaDropTrips: Map<string, number>;
  /** Drops that were only typed text - no place, no area, no pin. */
  typedDrops: number;
}

const ASSIGNED = ['assigned', 'arrived', 'in_progress', 'completed'];
const isUnclaimed = (status: string): boolean => !ASSIGNED.includes(status);

export function aggregateDemand(rows: DemandTrip[]): DemandAggregate {
  const cells = new Map<string, DemandCell>();
  const byLandmark = new Map<string, { trips: number; unclaimed: number }>();
  const byLocality = new Map<string, { trips: number; unclaimed: number }>();
  const areaDropTrips = new Map<string, number>();
  let hotspotCount = 0;
  let pinCount = 0;
  let typedDrops = 0;

  for (const t of rows) {
    const unclaimed = isUnclaimed(t.status);
    const bump = (
      map: Map<string, { trips: number; unclaimed: number }>,
      id: string | null,
    ): void => {
      if (!id) return;
      const cur = map.get(id) ?? { trips: 0, unclaimed: 0 };
      cur.trips += 1;
      if (unclaimed) cur.unclaimed += 1;
      map.set(id, cur);
    };
    bump(byLandmark, t.pickup_landmark_id);
    bump(byLocality, t.pickup_locality_id);

    if (t.drop_locality_id && t.drop_lat == null && t.drop_lng == null) {
      areaDropTrips.set(t.drop_locality_id, (areaDropTrips.get(t.drop_locality_id) ?? 0) + 1);
    } else if (
      !t.drop_landmark_id &&
      !t.drop_locality_id &&
      t.drop_lat == null &&
      t.drop_lng == null &&
      t.drop_text
    ) {
      typedDrops += 1;
    }

    if (typeof t.pickup_lat !== 'number' || typeof t.pickup_lng !== 'number') continue;
    if (t.pickup_landmark_id) hotspotCount += 1;
    else pinCount += 1;
    const key = `${t.pickup_lat.toFixed(2)},${t.pickup_lng.toFixed(2)}`;
    const cell = cells.get(key) ?? { trips: 0, unclaimed: 0, points: [] };
    cell.trips += 1;
    if (unclaimed) cell.unclaimed += 1;
    // Raw points for the supply/demand map; `cell` stays the rounded public key.
    // `id` links each pin back to its trip, `landmarkId` marks a hotspot there.
    cell.points.push({
      id: t.id,
      lat: t.pickup_lat,
      lng: t.pickup_lng,
      status: t.status,
      unclaimed,
      landmarkId: t.pickup_landmark_id,
    });
    cells.set(key, cell);
  }

  return {
    cells: [...cells.entries()]
      .map(([cell, v]) => ({ cell, ...v }))
      .sort((a, b) => b.trips - a.trips),
    hotspotCount,
    pinCount,
    byLandmark,
    byLocality,
    areaDropTrips,
    typedDrops,
  };
}
