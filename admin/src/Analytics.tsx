import { Link } from 'react-router-dom';
import { getAreas, getDriverStats, getFunnel, getTowns } from './api';
import { Notice, useApi, useAreaScope, type Town } from './ui';
import { SupplyDemandMapV2 as SupplyDemandMap } from './MapV2';

interface Funnel {
  trips: number;
  got_quote: number;
  assigned: number;
  completed: number;
  unclaimed: number;
}

interface DriverRow {
  id: string;
  name: string | null;
  phone: string;
  vehicle_no: string | null;
  base_lat: number | null;
  base_lng: number | null;
  radius_km: number;
  area_id: string | null;
  leads_sent: number;
  quotes_sent: number;
  response_rate: number;
}

interface AreaRow {
  cell: string;
  trips: number;
  unclaimed: number;
  /** Raw pickup points (the cell key is the rounded public number). */
  points: Array<{
    id: string;
    lat: number;
    lng: number;
    status: string;
    unclaimed: boolean;
    landmarkId: string | null;
  }>;
}

interface Hotspot {
  id: string;
  name: string;
  name_kn: string | null;
  lat: number;
  lng: number;
  trips: number;
  unclaimed: number;
}

interface LocalityRow {
  id: string;
  name: string;
  name_kn: string | null;
  trips: number;
  unclaimed: number;
  area_drops: number;
}

interface AreasData {
  cells: AreaRow[];
  hotspot_count: number;
  pin_count: number;
  landmarks: Hotspot[];
  localities: LocalityRow[];
  typed_drops: number;
}

interface AnalyticsData {
  funnel: Funnel;
  drivers: DriverRow[];
  areas: AreasData;
}

export function Analytics() {
  const { area, scopeControl } = useAreaScope();
  // Every panel follows the town scope - the funnel, the driver table and the
  // map are all filtered by the same `?area=`.
  const { data, error, loading, reload } = useApi<AnalyticsData>(async () => {
    const [f, d, a] = await Promise.all([getFunnel(area), getDriverStats(30, area), getAreas(30, area)]);
    return { funnel: f as Funnel, drivers: d as DriverRow[], areas: a as AreasData };
  }, [area]);
  // The map needs each town's centre, so it asks for the full rows, not the
  // trimmed shape the scope control uses.
  const { data: towns } = useApi<Array<Town & { centre_lat: number; centre_lng: number }>>(
    () => getTowns() as Promise<Array<Town & { centre_lat: number; centre_lng: number }>>,
  );

  if (!data) {
    return (
      <>
        <h1>Analytics</h1>
        <Notice error={error} loading={loading} onRetry={reload} />
      </>
    );
  }

  const { funnel, drivers, areas } = data;

  const plottedDrivers = drivers.filter(
    (d): d is DriverRow & { base_lat: number; base_lng: number } =>
      typeof d.base_lat === 'number' && typeof d.base_lng === 'number',
  );
  const pickups = areas.cells.flatMap((a) =>
    a.points.map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      unclaimed: p.unclaimed,
      hotspot: Boolean(p.landmarkId),
    })),
  );
  const unclaimedCount = pickups.filter((p) => p.unclaimed).length;
  const hotspotShare = pickups.length
    ? Math.round((areas.hotspot_count / pickups.length) * 100)
    : 0;

  return (
    <>
      <h1>Analytics</h1>
      <div className="row">{scopeControl}</div>

      <h2>Supply and demand</h2>
      <p className="muted">
        Where drivers are and how far they reach, against where riders are actually booking.
        The counts below are the real numbers; the map shows their shape.
      </p>
      <div className="cards">
        <div className="card">
          <div className="n">{plottedDrivers.length}</div>
          <div className="l">Drivers with a base</div>
        </div>
        <div className="card">
          <div className="n">{pickups.length}</div>
          <div className="l">Trip pickups (30d)</div>
        </div>
        <div className="card">
          <div className={`n ${unclaimedCount > 0 ? 'bad' : ''}`}>{unclaimedCount}</div>
          <div className="l">Got no quote</div>
        </div>
        <div className="card" title="Trips that started from a saved landmark rather than a shared pin">
          <div className="n">{hotspotShare}%</div>
          <div className="l">From a hotspot ({areas.hotspot_count} vs {areas.pin_count} pins)</div>
        </div>
      </div>
      <SupplyDemandMap
        towns={towns ?? []}
        area={area}
        drivers={plottedDrivers.map((d) => ({
          id: d.id,
          name: d.name ?? d.phone,
          lat: d.base_lat,
          lng: d.base_lng,
          radiusKm: d.radius_km,
        }))}
        pickups={pickups}
        cells={areas.cells.map((c) => ({ cell: c.cell, trips: c.trips, unclaimed: c.unclaimed }))}
        hotspots={areas.landmarks.map((h) => ({
          id: h.id,
          name: h.name,
          lat: h.lat,
          lng: h.lng,
          trips: h.trips,
        }))}
      />
      <p className="muted">
        Tap a driver on the map to see his coverage circle - tap him again, or another driver,
        to hide it. One circle at a time, so you always know whose it is. Triangles are pickups
        from a shared pin, diamonds from a saved hotspot.
      </p>

      {areas.landmarks.length > 0 && (
        <>
          <h2>Hotspot density</h2>
          <p className="muted">
            Which saved places riders actually choose, and how many of those trips found no
            auto. A busy hotspot with a high missed count is where supply is needed.
          </p>
          <table>
            <thead>
              <tr>
                <th>Hotspot</th>
                <th>Trip starts</th>
                <th>Got no quote</th>
                <th>Missed</th>
              </tr>
            </thead>
            <tbody>
              {areas.landmarks.map((h) => (
                <tr key={h.id}>
                  <td>
                    <a
                      href={`https://www.google.com/maps?q=${h.lat},${h.lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {h.name}
                    </a>{' '}
                    {h.name_kn && <span className="muted">{h.name_kn}</span>}
                  </td>
                  <td>{h.trips}</td>
                  <td>{h.trips - h.unclaimed}</td>
                  <td>{h.unclaimed > 0 ? <span className="badge bad">{h.unclaimed}</span> : '0'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {areas.localities.length > 0 && (
        <>
          <h2>By area</h2>
          <p className="muted">
            Pickups per locality, and drops that ended at the area itself (no pin).
            {areas.typed_drops > 0 && ` ${areas.typed_drops} trip(s) had only a typed drop.`}
          </p>
          <table>
            <thead>
              <tr>
                <th>Area</th>
                <th>Pickup trips</th>
                <th>Got no quote</th>
                <th>Area-only drops</th>
              </tr>
            </thead>
            <tbody>
              {areas.localities.map((l) => (
                <tr key={l.id}>
                  <td>
                    {l.name} {l.name_kn && <span className="muted">{l.name_kn}</span>}
                  </td>
                  <td>{l.trips}</td>
                  <td>{l.unclaimed > 0 ? <span className="badge bad">{l.unclaimed}</span> : '0'}</td>
                  <td>{l.area_drops}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2>Funnel · last 7 days</h2>
      <div className="cards">
        <div className="card">
          <div className="n">{funnel.trips}</div>
          <div className="l">Trips</div>
        </div>
        <div className="card">
          <div className="n">{funnel.got_quote}</div>
          <div className="l">Got a quote</div>
        </div>
        <div className="card">
          <div className="n">{funnel.assigned}</div>
          <div className="l">Assigned</div>
        </div>
        <div className="card">
          <div className="n">{funnel.completed}</div>
          <div className="l">Completed</div>
        </div>
        <div className="card">
          <div className="n">{funnel.unclaimed}</div>
          <div className="l">Unclaimed</div>
        </div>
      </div>

      <h2>Driver response rate · last 30 days</h2>
      <table>
        <thead>
          <tr>
            <th>Driver</th>
            <th>Vehicle</th>
            <th>Leads</th>
            <th>Quotes</th>
            <th>Response rate</th>
          </tr>
        </thead>
        <tbody>
          {drivers.map((d) => (
            <tr key={d.id}>
              <td>
                <Link to={`/drivers/${d.id}`}>{d.name ?? d.phone}</Link>{' '}
                {d.name && <span className="muted">{d.phone}</span>}
              </td>
              <td>{d.vehicle_no ?? '—'}</td>
              <td>{d.leads_sent}</td>
              <td>{d.quotes_sent}</td>
              <td>{d.response_rate}%</td>
            </tr>
          ))}
        </tbody>
      </table>

    </>
  );
}
