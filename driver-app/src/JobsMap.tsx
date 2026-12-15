import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { DriverMe, Job } from './api';
import { t, type Lang } from './i18n';

/**
 * The driver's base and every nearby open job on one map. Leaflet directly
 * (no React wrapper): one map instance, replaced markers on each data change.
 */
export function JobsMap({
  driver,
  jobs,
  lang,
  onOpen,
}: {
  driver: DriverMe;
  jobs: Job[];
  lang: Lang;
  onOpen: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!container.current || map.current) return;
    const center: [number, number] = [driver.base_lat ?? 15.4589, driver.base_lng ?? 75.0078];
    map.current = L.map(container.current).setView(center, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, [driver.base_lat, driver.base_lng]);

  useEffect(() => {
    const group = layer.current;
    if (!group) return;
    group.clearLayers();
    if (driver.base_lat !== null && driver.base_lng !== null) {
      // A house, not a coloured dot: the one pin that means "this is you".
      const home = L.divIcon({
        className: 'home-pin',
        html: `<svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5 22 11h-3.2v9.5h-5.3v-5.7h-3v5.7H5.2V11H2z"
            fill="#a8472a" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>
        </svg>`,
        iconSize: [28, 28],
        iconAnchor: [14, 26],
        popupAnchor: [0, -22],
      });
      L.marker([driver.base_lat, driver.base_lng], { icon: home })
        .bindPopup(t('yourSpot', lang))
        .addTo(group);
      L.circle([driver.base_lat, driver.base_lng], {
        radius: driver.radius_km * 1000,
        color: '#c75b39',
        weight: 1,
        fillOpacity: 0.06,
      }).addTo(group);
    }
    for (const job of jobs) {
      if (job.pickup_lat === null || job.pickup_lng === null) continue;
      // Tapping a pin is the map's only job action: it opens the same detail
      // the Jobs list does. A popup would add a second tap for nothing.
      L.circleMarker([job.pickup_lat, job.pickup_lng], {
        radius: 9,
        color: '#17603a',
        fillOpacity: 1,
      })
        .bindTooltip(job.pickup_text ?? job.town ?? 'Pickup', { direction: 'top' })
        .on('click', () => onOpen(job.id))
        .addTo(group);
    }
    const points = group.getLayers().length;
    if (points) map.current?.fitBounds(L.featureGroup(group.getLayers() as L.Layer[]).getBounds().pad(0.2));
  }, [driver, jobs, lang, onOpen]);

  return <div className="map" ref={container} />;
}
