import { useEffect, useState } from 'react';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Popup,
  Rectangle,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

/**
 * Small Leaflet building blocks, so the pages do not have to know Leaflet.
 * OpenStreetMap tiles need no key. Marker icons are set explicitly because
 * Vite does not resolve Leaflet's default icon URLs from its CSS.
 */

const ICON = L.divIcon({
  className: 'map-pin',
  html: '<span class="map-pin-dot"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});
const PICKUP_ICON = L.divIcon({
  className: 'map-pin',
  html: '<span class="map-pin-dot pickup"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});
const DROP_ICON = L.divIcon({
  className: 'map-pin',
  html: '<span class="map-pin-dot drop"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});
const HANDLE = L.divIcon({
  className: 'map-handle',
  html: '<span class="map-handle-dot"></span>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

function Tiles() {
  return (
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    />
  );
}

/** Keeps the view on a point when it changes from outside the map (the form). */
function Recentre({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom());
  }, [lat, lng, map]);
  return null;
}

function ClickCatcher({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

/** Metres between two points - the same maths the server uses for matching. */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return L.latLng(a.lat, a.lng).distanceTo(L.latLng(b.lat, b.lng));
}

/**
 * A town's centre and covered radius, editable on the map:
 *  - click anywhere to move the centre
 *  - drag the handle on the circle's edge to resize the radius
 * The parent owns the values; this only reports changes, so the number fields
 * and the map always show the same thing.
 */
export function TownMap({
  lat,
  lng,
  radiusKm,
  onChange,
  height = 320,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
  onChange: (next: { lat: number; lng: number; radiusKm: number }) => void;
  height?: number;
}) {
  const radiusM = Math.max(radiusKm, 0.1) * 1000;
  // The resize handle sits on the circle's east edge: the centre moved east by
  // the radius, in degrees of longitude at this latitude.
  const east: [number, number] = [lat, lng + radiusM / (111_320 * Math.cos((lat * Math.PI) / 180))];

  return (
    <MapContainer center={[lat, lng]} zoom={12} style={{ height, width: '100%' }} scrollWheelZoom>
      <Tiles />
      <Recentre lat={lat} lng={lng} />
      <ClickCatcher onClick={(nlat, nlng) => onChange({ lat: nlat, lng: nlng, radiusKm })} />
      <Circle center={[lat, lng]} radius={radiusM} pathOptions={{ color: '#2563eb', fillOpacity: 0.12 }} />
      <Marker
        position={[lat, lng]}
        icon={ICON}
        draggable
        eventHandlers={{
          dragend: (e) => {
            const p = (e.target as L.Marker).getLatLng();
            onChange({ lat: p.lat, lng: p.lng, radiusKm });
          },
        }}
      />
      <Marker
        position={east}
        icon={HANDLE}
        draggable
        eventHandlers={{
          dragend: (e) => {
            const p = (e.target as L.Marker).getLatLng();
            const m = metresBetween({ lat, lng }, { lat: p.lat, lng: p.lng });
            onChange({ lat, lng, radiusKm: Math.max(0.1, Math.round((m / 1000) * 10) / 10) });
          },
        }}
      />
    </MapContainer>
  );
}

export interface ExtraPin {
  lat: number;
  lng: number;
  label: string;
  kind?: 'pickup' | 'drop' | 'plain';
}

/**
 * Read-only coverage view: a centre pin, its radius circle, and any extra pins
 * (a trip's pickup/drop/dispute). Used on Driver Detail and Trip Detail.
 */
export function CoverageMap({
  lat,
  lng,
  radiusKm,
  pins = [],
  height = 300,
}: {
  lat: number;
  lng: number;
  radiusKm?: number;
  pins?: ExtraPin[];
  height?: number;
}) {
  return (
    <MapContainer center={[lat, lng]} zoom={13} style={{ height, width: '100%' }} scrollWheelZoom>
      <Tiles />
      <Recentre lat={lat} lng={lng} />
      {typeof radiusKm === 'number' && radiusKm > 0 && (
        <Circle
          center={[lat, lng]}
          radius={radiusKm * 1000}
          pathOptions={{ color: '#17603a', fillOpacity: 0.1 }}
        />
      )}
      <Marker position={[lat, lng]} icon={ICON}>
        <Popup>Centre</Popup>
      </Marker>
      {pins.map((p, i) => (
        <Marker
          key={i}
          position={[p.lat, p.lng]}
          icon={p.kind === 'pickup' ? PICKUP_ICON : p.kind === 'drop' ? DROP_ICON : ICON}
        >
          <Popup>
            <strong>{p.label}</strong>
            <div>{p.lat.toFixed(5)}, {p.lng.toFixed(5)}</div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

/**
 * Supply against demand: each waiting driver as a pin with his coverage circle,
 * each trip pickup as a pin (red = got no quote). Centred on the scoped town
 * when one is chosen, else on the first driver or pickup there is.
 */
export function SupplyDemandMap({
  towns,
  area,
  drivers,
  pickups,
  cells,
  hotspots,
  height = 460,
}: {
  towns: Array<{ id: string; centre_lat?: number; centre_lng?: number; radius_km?: number }>;
  area: string;
  drivers: Array<{ id: string; name: string; lat: number; lng: number; radiusKm: number }>;
  pickups: Array<{ id: string; lat: number; lng: number; unclaimed: boolean; hotspot?: boolean }>;
  /**
   * Demand cells: the rounded-coordinate buckets the areas endpoint groups
   * trips into. Drawn as boxes labelled with the trip count, shaded by how
   * many got no quote.
   */
  cells?: Array<{ cell: string; trips: number; unclaimed: number }>;
  /** Saved places, labelled with how many trips started from each. */
  hotspots?: Array<{ id: string; name: string; lat: number; lng: number; trips: number }>;
  height?: number;
}) {
  // The town's boundary: the circle the pin check and matching both use.
  const town = towns.find(
    (t) =>
      t.id === area &&
      typeof t.centre_lat === 'number' &&
      typeof t.centre_lng === 'number' &&
      typeof t.radius_km === 'number',
  );
  const centre = town
    ? { lat: town.centre_lat as number, lng: town.centre_lng as number }
    : drivers[0]
      ? { lat: drivers[0].lat, lng: drivers[0].lng }
      : pickups[0]
        ? { lat: pickups[0].lat, lng: pickups[0].lng }
        : { lat: 15.2689, lng: 76.3909 };
  // Shape = who: a square is a driver, a triangle is a trip origin. Color =
  // outcome for trips: green was quoted, red got no quote.
  // The selected driver's pin is filled, so the circle on the map has an owner
  // you can see without reading the popup.
  const driverPin = (selected: boolean): L.DivIcon =>
    L.divIcon({
      className: 'map-pin',
      html: `<span class="sd-pin sd-driver${selected ? ' filled' : ''}"></span>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
  // A saved place itself (its own layer), distinct from a trip that started there.
  const hotspotPin = L.divIcon({
    className: 'map-pin',
    html: '<span class="sd-pin sd-hotspot filled"></span>',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
  // A hotspot-origin trip is a diamond, so "chose a saved place" is visible at
  // a glance - the triangle stays for a shared pin.
  const tripPin = (unclaimed: boolean, hotspot = false): L.DivIcon =>
    L.divIcon({
      className: 'map-pin',
      html: `<span class="sd-pin ${hotspot ? 'sd-hotspot' : 'sd-trip'} ${unclaimed ? 'missed' : 'fulfilled'}"></span>`,
      iconSize: [16, 16],
      iconAnchor: [8, hotspot ? 8 : 14],
    });

  // One driver's coverage at a time, chosen by tapping his pin. Showing every
  // ring at once made it impossible to tell whose circle was whose.
  const [shownDriverId, setShownDriverId] = useState<string | null>(null);
  const [showPickups, setShowPickups] = useState(true);
  const [showCells, setShowCells] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);
  const shownDriver = drivers.find((d) => d.id === shownDriverId) ?? null;
  const toggleDriver = (id: string): void => setShownDriverId((cur) => (cur === id ? null : id));

  return (
    <div className="panel" style={{ padding: 8 }}>
      <div className="row map-controls">
        <label>
          <input type="checkbox" checked={showPickups} onChange={(e) => setShowPickups(e.target.checked)} /> Trip pickups
        </label>
        <label>
          <input type="checkbox" checked={showCells} onChange={(e) => setShowCells(e.target.checked)} /> Demand cells
        </label>
        <label>
          <input type="checkbox" checked={showHotspots} onChange={(e) => setShowHotspots(e.target.checked)} /> Hotspots
        </label>
        <span className="muted">Tap a driver to see his coverage.</span>
        <span className="legend">
          <span className="sd-pin sd-driver" /> driver
          <span className="sd-pin sd-trip fulfilled" /> pin, quoted
          <span className="sd-pin sd-trip missed" /> pin, no quote
          <span className="sd-pin sd-hotspot fulfilled" /> hotspot
        </span>
      </div>
      <MapContainer center={[centre.lat, centre.lng]} zoom={12} style={{ height, width: '100%' }} scrollWheelZoom>
        <Tiles />
        <Recentre lat={centre.lat} lng={centre.lng} />
        {town && (
          <Circle
            center={[town.centre_lat as number, town.centre_lng as number]}
            radius={(town.radius_km as number) * 1000}
            pathOptions={{ color: '#8b9086', weight: 1.5, dashArray: '6 6', fill: false }}
            interactive={false}
          />
        )}
        {showCells &&
          // A cell key is a rounded coordinate, so its box is that point +-0.005
          // (the rounding half-step) - the same bucket the table used to list.
          (cells ?? []).map((c) => {
            const [lat, lng] = c.cell.split(',').map(Number);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const missed = c.trips > 0 ? c.unclaimed / c.trips : 0;
            return (
              <Rectangle
                key={c.cell}
                bounds={[
                  [lat - 0.005, lng - 0.005],
                  [lat + 0.005, lng + 0.005],
                ]}
                pathOptions={{
                  color: missed > 0.5 ? '#b42318' : '#17603a',
                  weight: 1,
                  // Darker fill = a larger share of that cell went unserved.
                  fillOpacity: 0.08 + missed * 0.18,
                  fillColor: missed > 0.5 ? '#b42318' : '#17603a',
                }}
              >
                {/* Hover-only: many cells pack close together, so always-on
                    labels overlap. The fill tint already shows the missed share. */}
                <Tooltip direction="center" className="cell-label">
                  {c.trips} trip(s)
                  {c.unclaimed > 0 ? ` · ${c.unclaimed} missed` : ''}
                </Tooltip>
              </Rectangle>
            );
          })}
        {showHotspots &&
          (hotspots ?? []).map((h) => (
            <Marker key={`h-${h.id}`} position={[h.lat, h.lng]} icon={hotspotPin}>
              <Tooltip permanent direction="top" offset={[0, -8]} className="cell-label">
                {h.name} · {h.trips}
              </Tooltip>
              <Popup>
                <strong>{h.name}</strong>
                <div>{h.trips} trip(s) started here</div>
              </Popup>
            </Marker>
          ))}
        {shownDriver && (
          <Circle
            center={[shownDriver.lat, shownDriver.lng]}
            radius={shownDriver.radiusKm * 1000}
            pathOptions={{ color: '#17603a', weight: 2, fillOpacity: 0.12 }}
          />
        )}
        {drivers.map((d) => (
          <Marker
            key={`d-${d.id}`}
            position={[d.lat, d.lng]}
            icon={driverPin(d.id === shownDriverId)}
            eventHandlers={{ click: () => toggleDriver(d.id) }}
          >
            <Popup>
              <strong>{d.name}</strong>
              <div>covers {d.radiusKm} km</div>
              <div className="muted">
                {d.id === shownDriverId ? 'Tap to hide the circle' : 'Tap to show the circle'}
              </div>
              <a href={`/drivers/${d.id}`} target="_blank" rel="noreferrer">
                Open driver →
              </a>
            </Popup>
          </Marker>
        ))}
        {showPickups &&
          pickups.map((p) => (
            <Marker key={`p-${p.id}`} position={[p.lat, p.lng]} icon={tripPin(p.unclaimed, p.hotspot)}>
              <Popup>
                <div>
                  {p.hotspot ? 'From a hotspot' : 'Shared pin'} ·{' '}
                  {p.unclaimed ? 'no quote' : 'quoted'}
                </div>
                <a href={`/trips/${p.id}`} target="_blank" rel="noreferrer">
                  Open trip →
                </a>
              </Popup>
            </Marker>
          ))}
      </MapContainer>
    </div>
  );
}

/** One colour per locality group; town-level places are grey. */
const GROUP_COLORS = ['#b45309', '#7c3aed', '#0e7490', '#be123c', '#4d7c0f', '#1d4ed8'];

export interface GroupPin {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** locality id, or null for a town-level place */
  group: string | null;
  active: boolean;
}

export interface CentrePin {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
}

/**
 * The town page's map: the town circle, locality centres (labelled, own
 * colour), and every place coloured by its group. Clicking empty map reports
 * the point - the parent decides whether that is a new place or a locality pin.
 */
export function TownPlacesMap({
  centreLat,
  centreLng,
  radiusKm,
  localities,
  places,
  filter,
  selectedPlaceId,
  draft,
  onSelectPlace,
  onMapClick,
  height = 480,
}: {
  centreLat: number;
  centreLng: number;
  radiusKm: number;
  localities: CentrePin[];
  places: GroupPin[];
  filter: string;
  selectedPlaceId: string | null;
  draft: { lat: number; lng: number } | null;
  onSelectPlace: (id: string) => void;
  onMapClick: (lat: number, lng: number) => void;
  height?: number;
}) {
  const colourOf = (group: string | null): string => {
    if (!group) return '#6b7280';
    const i = localities.findIndex((l) => l.id === group);
    return GROUP_COLORS[(i < 0 ? 0 : i) % GROUP_COLORS.length];
  };
  const pin = (colour: string): L.DivIcon =>
    L.divIcon({
      className: 'map-pin',
      html: `<span class="map-pin-dot" style="background:${colour}"></span>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
  const shown = places.filter(
    (p) => filter === 'all' || (filter === 'town' ? p.group === null : p.group === filter),
  );
  return (
    <MapContainer center={[centreLat, centreLng]} zoom={13} style={{ height, width: '100%' }} scrollWheelZoom>
      <Tiles />
      <Recentre lat={centreLat} lng={centreLng} />
      <ClickCatcher onClick={onMapClick} />
      <Circle
        center={[centreLat, centreLng]}
        radius={radiusKm * 1000}
        pathOptions={{ color: '#8b9086', weight: 1.5, dashArray: '6 6', fill: false }}
        interactive={false}
      />
      {localities.map((l) =>
        l.lat === null || l.lng === null ? null : (
          <CircleMarker
            key={`c-${l.id}`}
            center={[l.lat, l.lng]}
            radius={8}
            pathOptions={{ color: colourOf(l.id), weight: 2, fillOpacity: 0.35 }}
          >
            <Tooltip permanent direction="top" offset={[0, -6]} className="cell-label">
              {l.name}
            </Tooltip>
          </CircleMarker>
        ),
      )}
      {shown.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]} icon={pin(p.active ? colourOf(p.group) : '#c9cdc5')} eventHandlers={{ click: () => onSelectPlace(p.id) }}>
          <Popup>
            <strong>{p.name}</strong>
            <div>
              {p.group ? localities.find((l) => l.id === p.group)?.name ?? 'Area' : 'Town level'}
              {p.active ? '' : ' · hidden'}
            </div>
            <div>{p.lat.toFixed(5)}, {p.lng.toFixed(5)}</div>
          </Popup>
        </Marker>
      ))}
      {selectedPlaceId &&
        (() => {
          const s = places.find((p) => p.id === selectedPlaceId);
          return s ? (
            <Circle
              center={[s.lat, s.lng]}
              radius={60}
              pathOptions={{ color: '#dc2626', fillOpacity: 0.2 }}
              interactive={false}
            />
          ) : null;
        })()}
      {draft && (
        <Marker position={[draft.lat, draft.lng]} icon={pin('#dc2626')}>
          <Tooltip permanent direction="top" offset={[0, -6]} className="cell-label">
            New pin here
          </Tooltip>
        </Marker>
      )}
    </MapContainer>
  );
}
