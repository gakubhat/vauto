import { useEffect, useRef, useState } from 'react';
import {
  Map as MlMap,
  Marker as MlMarker,
  Popup as MlPopup,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
// Vite serves the worker as its own module; without this MapLibre's default
// worker URL 404s in dev and every tile stays undecoded.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

/**
 * MapLibre versions of the dashboard maps, on OpenFreeMap's vector tiles
 * (free, no API key). The Leaflet originals stay in Map.tsx: this file is the
 * v2 path, imported by the pages that have moved over.
 *
 * One thin imperative wrapper (MapView) owns the map instance; the named
 * components below only describe markers, circles and polygons as props.
 */

const STYLE_URL = 'https://tiles.openfreemap.org/styles/bright';

setWorkerUrl(workerUrl);

export interface V2Marker {
  id: string;
  lat: number;
  lng: number;
  color?: string;
  /** Permanent text next to the dot (locality names on the town map). */
  label?: string;
  popup?: { title: string; lines?: string[]; link?: { href: string; text: string } };
  draggable?: boolean;
  onClick?: () => void;
  onDragEnd?: (lat: number, lng: number) => void;
}

export interface V2Circle {
  id: string;
  lat: number;
  lng: number;
  radiusKm: number;
  color?: string;
  dashed?: boolean;
  fill?: number;
}

export interface V2Polygon {
  id: string;
  /** [lng, lat] ring, already closed by the caller. */
  points: Array<[number, number]>;
  color: string;
  fill: number;
}

function circleRing(lat: number, lng: number, radiusKm: number, steps = 64): Array<[number, number]> {
  const dLat = radiusKm / 111.32;
  const dLng = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  const ring: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * 2 * Math.PI;
    ring.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return ring;
}

function popupDom(p: { title: string; lines?: string[]; link?: { href: string; text: string } }): HTMLElement {
  const wrap = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = p.title;
  wrap.append(title);
  for (const line of p.lines ?? []) {
    const d = document.createElement('div');
    d.textContent = line;
    wrap.append(d);
  }
  if (p.link) {
    const a = document.createElement('a');
    a.href = p.link.href;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.textContent = p.link.text;
    wrap.append(a);
  }
  return wrap;
}

export function MapView({
  lat,
  lng,
  zoom = 12,
  height = 320,
  markers = [],
  circles = [],
  polygons = [],
  onClick,
}: {
  lat: number;
  lng: number;
  zoom?: number;
  height?: number;
  markers?: V2Marker[];
  circles?: V2Circle[];
  polygons?: V2Polygon[];
  onClick?: (lat: number, lng: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const pins = useRef<MlMarker[]>([]);
  const circleIds = useRef<string[]>([]);
  const polygonIds = useRef<string[]>([]);
  const [ready, setReady] = useState(false);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;

  useEffect(() => {
    if (!box.current || map.current) return;
    const m = new MlMap({ container: box.current, style: STYLE_URL, center: [lng, lat], zoom });
    map.current = m;
    m.on('load', () => setReady(true));
    m.on('click', (e: { lngLat: { lat: number; lng: number } }) =>
      clickRef.current?.(e.lngLat.lat, e.lngLat.lng),
    );
    return () => {
      m.remove();
      map.current = null;
      setReady(false);
    };
    // The map is created once; center/zoom changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map.current?.setCenter([lng, lat]);
  }, [lat, lng]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    for (const p of pins.current) p.remove();
    pins.current = [];
    for (const spec of markers) {
      const el = document.createElement('div');
      el.className = 'v2-marker';
      const dot = document.createElement('span');
      dot.className = 'map-pin-dot';
      if (spec.color) {
        dot.style.background = spec.color;
        dot.style.boxShadow = `0 0 0 1px ${spec.color}`;
      }
      el.append(dot);
      if (spec.label) {
        const label = document.createElement('span');
        label.className = 'v2-label';
        label.textContent = spec.label;
        el.append(label);
      }
      if (spec.onClick) {
        el.style.cursor = 'pointer';
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          spec.onClick?.();
        });
      }
      const pin = new MlMarker({ element: el, draggable: spec.draggable ?? false })
        .setLngLat([spec.lng, spec.lat])
        .addTo(m);
      if (spec.onDragEnd) {
        pin.on('dragend', () => {
          const at = pin.getLngLat();
          spec.onDragEnd?.(at.lat, at.lng);
        });
      }
      if (spec.popup) pin.setPopup(new MlPopup({ offset: 14 }).setDOMContent(popupDom(spec.popup)));
      pins.current.push(pin);
    }
  }, [markers, ready]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    for (const id of circleIds.current) {
      if (circles.some((c) => c.id === id)) continue;
      m.removeLayer(`c-${id}-line`);
      m.removeLayer(`c-${id}-fill`);
      m.removeSource(`c-${id}`);
      circleIds.current = circleIds.current.filter((x) => x !== id);
    }
    for (const c of circles) {
      const data = {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Polygon' as const, coordinates: [circleRing(c.lat, c.lng, c.radiusKm)] },
      };
      const src = m.getSource(`c-${c.id}`) as GeoJSONSource | undefined;
      if (src) {
        src.setData(data);
        continue;
      }
      m.addSource(`c-${c.id}`, { type: 'geojson', data });
      m.addLayer({
        id: `c-${c.id}-fill`,
        type: 'fill',
        source: `c-${c.id}`,
        paint: { 'fill-color': c.color ?? '#2563eb', 'fill-opacity': c.fill ?? 0.1 },
      });
      m.addLayer({
        id: `c-${c.id}-line`,
        type: 'line',
        source: `c-${c.id}`,
        paint: {
          'line-color': c.color ?? '#2563eb',
          'line-width': 1.5,
          ...(c.dashed ? { 'line-dasharray': [3, 2] } : {}),
        },
      });
      circleIds.current.push(c.id);
    }
  }, [circles, ready]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    for (const id of polygonIds.current) {
      if (polygons.some((p) => p.id === id)) continue;
      m.removeLayer(`p-${id}-line`);
      m.removeLayer(`p-${id}-fill`);
      m.removeSource(`p-${id}`);
      polygonIds.current = polygonIds.current.filter((x) => x !== id);
    }
    for (const p of polygons) {
      const data = {
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'Polygon' as const, coordinates: [p.points] },
      };
      const src = m.getSource(`p-${p.id}`) as GeoJSONSource | undefined;
      if (src) {
        src.setData(data);
        continue;
      }
      m.addSource(`p-${p.id}`, { type: 'geojson', data });
      m.addLayer({
        id: `p-${p.id}-fill`,
        type: 'fill',
        source: `p-${p.id}`,
        paint: { 'fill-color': p.color, 'fill-opacity': p.fill },
      });
      m.addLayer({
        id: `p-${p.id}-line`,
        type: 'line',
        source: `p-${p.id}`,
        paint: { 'line-color': p.color, 'line-width': 1 },
      });
      polygonIds.current.push(p.id);
    }
  }, [polygons, ready]);

  return <div className="v2-map" ref={box} style={{ height, width: '100%' }} />;
}

// ── Town circle editor ─────────────────────────────────────────────────

/**
 * Click the map (or drag the centre pin) to move the town centre. The radius
 * stays editable as a number: MapLibre has no circle-edge drag handle, and the
 * page keeps the exact field beside the map.
 */
export function TownMapV2({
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
  return (
    <MapView
      lat={lat}
      lng={lng}
      height={height}
      onClick={(nlat, nlng) => onChange({ lat: nlat, lng: nlng, radiusKm })}
      circles={[{ id: 'town', lat, lng, radiusKm, color: '#2563eb', fill: 0.12 }]}
      markers={[
        {
          id: 'centre',
          lat,
          lng,
          draggable: true,
          onDragEnd: (nlat, nlng) => onChange({ lat: nlat, lng: nlng, radiusKm }),
        },
      ]}
    />
  );
}

// ── Read-only coverage ────────────────────────────────────────────────

export interface ExtraPinV2 {
  lat: number;
  lng: number;
  label: string;
  kind?: 'pickup' | 'drop' | 'plain';
}

const PIN_COLOR = { pickup: '#17603a', drop: '#1f4f9c', plain: '#b42318' } as const;

export function CoverageMapV2({
  lat,
  lng,
  radiusKm,
  pins = [],
  height = 300,
}: {
  lat: number;
  lng: number;
  radiusKm?: number;
  pins?: ExtraPinV2[];
  height?: number;
}) {
  return (
    <MapView
      lat={lat}
      lng={lng}
      zoom={13}
      height={height}
      circles={typeof radiusKm === 'number' && radiusKm > 0 ? [{ id: 'cover', lat, lng, radiusKm, color: '#17603a', fill: 0.1 }] : []}
      markers={[
        { id: 'centre', lat, lng, popup: { title: 'Centre', lines: [`${lat.toFixed(5)}, ${lng.toFixed(5)}`] } },
        ...pins.map((p, i) => ({
          id: `pin-${i}`,
          lat: p.lat,
          lng: p.lng,
          color: PIN_COLOR[p.kind ?? 'plain'],
          popup: { title: p.label, lines: [`${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`] },
        })),
      ]}
    />
  );
}

// ── Supply vs demand ──────────────────────────────────────────────────

export function SupplyDemandMapV2({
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
  cells?: Array<{ cell: string; trips: number; unclaimed: number }>;
  hotspots?: Array<{ id: string; name: string; lat: number; lng: number; trips: number }>;
  height?: number;
}) {
  const town = towns.find((t) => t.id === area && typeof t.centre_lat === 'number' && typeof t.centre_lng === 'number');
  const centre = town
    ? { lat: town.centre_lat as number, lng: town.centre_lng as number }
    : drivers[0]
      ? { lat: drivers[0].lat, lng: drivers[0].lng }
      : pickups[0]
        ? { lat: pickups[0].lat, lng: pickups[0].lng }
        : { lat: 15.2689, lng: 76.3909 };

  const [shownDriverId, setShownDriverId] = useState<string | null>(null);
  const [showPickups, setShowPickups] = useState(true);
  const [showCells, setShowCells] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);
  const shownDriver = drivers.find((d) => d.id === shownDriverId) ?? null;

  const polygonList: V2Polygon[] = showCells
    ? (cells ?? []).flatMap((c) => {
        const [lat, lng] = c.cell.split(',').map(Number);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
        const missed = c.trips > 0 ? c.unclaimed / c.trips : 0;
        const color = missed > 0.5 ? '#b42318' : '#17603a';
        return [
          {
            id: `cell-${c.cell}`,
            points: [
              [lng - 0.005, lat - 0.005],
              [lng + 0.005, lat - 0.005],
              [lng + 0.005, lat + 0.005],
              [lng - 0.005, lat + 0.005],
              [lng - 0.005, lat - 0.005],
            ] as Array<[number, number]>,
            color,
            fill: 0.08 + missed * 0.18,
          },
        ];
      })
    : [];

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
      </div>
      <MapView
        lat={centre.lat}
        lng={centre.lng}
        height={height}
        polygons={polygonList}
        circles={[
          ...(town
            ? [{ id: 'town', lat: town.centre_lat as number, lng: town.centre_lng as number, radiusKm: town.radius_km ?? 0, color: '#8b9086', dashed: true, fill: 0 }]
            : []),
          ...(shownDriver
            ? [{ id: 'driver', lat: shownDriver.lat, lng: shownDriver.lng, radiusKm: shownDriver.radiusKm, color: '#17603a', fill: 0.12 }]
            : []),
        ]}
        markers={[
          ...drivers.map((d) => ({
            id: `d-${d.id}`,
            lat: d.lat,
            lng: d.lng,
            color: '#17603a',
            onClick: () => setShownDriverId((cur) => (cur === d.id ? null : d.id)),
            popup: {
              title: d.name,
              lines: [`covers ${d.radiusKm} km`, d.id === shownDriverId ? 'Tap to hide the circle' : 'Tap to show the circle'],
              link: { href: `/drivers/${d.id}`, text: 'Open driver →' },
            },
          })),
          ...(showHotspots
            ? (hotspots ?? []).map((h) => ({
                id: `h-${h.id}`,
                lat: h.lat,
                lng: h.lng,
                color: '#7c3aed',
                label: `${h.name} · ${h.trips}`,
                popup: { title: h.name, lines: [`${h.trips} trip(s) started here`] },
              }))
            : []),
          ...(showPickups
            ? pickups.map((p) => ({
                id: `p-${p.id}`,
                lat: p.lat,
                lng: p.lng,
                color: p.unclaimed ? '#b42318' : '#17603a',
                popup: {
                  title: p.hotspot ? 'From a hotspot' : 'Shared pin',
                  lines: [p.unclaimed ? 'no quote' : 'quoted'],
                  link: { href: `/trips/${p.id}`, text: 'Open trip →' },
                },
              }))
            : []),
        ]}
      />
    </div>
  );
}

// ── Town places + locality centres ───────────────────────────────────

const GROUP_COLORS = ['#b45309', '#7c3aed', '#0e7490', '#be123c', '#4d7c0f', '#1d4ed8'];

export function TownPlacesMapV2({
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
  localities: Array<{ id: string; name: string; lat: number | null; lng: number | null }>;
  places: Array<{ id: string; name: string; lat: number; lng: number; group: string | null; active: boolean }>;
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
  const shown = places.filter(
    (p) => filter === 'all' || (filter === 'town' ? p.group === null : p.group === filter),
  );
  const selected = places.find((p) => p.id === selectedPlaceId) ?? null;
  return (
    <MapView
      lat={centreLat}
      lng={centreLng}
      zoom={13}
      height={height}
      onClick={onMapClick}
      circles={[
        { id: 'town', lat: centreLat, lng: centreLng, radiusKm, color: '#8b9086', dashed: true, fill: 0 },
        ...(selected
          ? [{ id: 'selected', lat: selected.lat, lng: selected.lng, radiusKm: 0.08, color: '#dc2626', fill: 0.2 }]
          : []),
      ]}
      markers={[
        ...localities
          .filter((l) => l.lat !== null && l.lng !== null)
          .map((l) => ({
            id: `loc-${l.id}`,
            lat: l.lat as number,
            lng: l.lng as number,
            color: colourOf(l.id),
            label: l.name,
            popup: { title: l.name, lines: ['Area centre'] },
          })),
        ...shown.map((p) => ({
          id: p.id,
          lat: p.lat,
          lng: p.lng,
          color: p.active ? colourOf(p.group) : '#c9cdc5',
          onClick: () => onSelectPlace(p.id),
          popup: {
            title: p.name,
            lines: [
              p.group ? localities.find((l) => l.id === p.group)?.name ?? 'Area' : 'Town level',
              p.active ? '' : 'hidden',
              `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`,
            ].filter(Boolean),
          },
        })),
        ...(draft ? [{ id: 'draft', lat: draft.lat, lng: draft.lng, color: '#dc2626', label: 'New pin here' }] : []),
      ]}
    />
  );
}
