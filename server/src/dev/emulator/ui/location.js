/**
 * Inline location picker for the emulator: a small OpenStreetMap map (Leaflet)
 * plus editable coordinates and a "send" button.
 *
 * The map piece degrades gracefully: when Leaflet is not available (the assets
 * come from the admin's node_modules), the coordinate inputs still work.
 */

import { el, toast } from './dom.js';

const LOCATION_KEY = 'wa-emulator-last-location';
// Dharwad, so a fresh picker opens on the seeded town.
const DEFAULT = { lat: 15.452222, lng: 74.998856 };

export function readLastLocation() {
  const [lat, lng] = (localStorage.getItem(LOCATION_KEY) ?? '').split(',').map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : DEFAULT;
}

function remember(lat, lng) {
  localStorage.setItem(LOCATION_KEY, `${lat},${lng}`);
}

/**
 * `onSend({ lat, lng })` is called when the person confirms. Returns the
 * picker element.
 */
export function createLocationPicker(onSend) {
  const start = readLastLocation();
  const wrap = el('div', 'wa-loc-picker');
  const mapBox = el('div', 'wa-map');
  const inputs = el('div', 'wa-loc-inputs');
  const lat = el('input');
  lat.placeholder = 'lat';
  lat.value = start.lat;
  lat.inputMode = 'decimal';
  const lng = el('input');
  lng.placeholder = 'lng';
  lng.value = start.lng;
  lng.inputMode = 'decimal';
  const here = el('button', 'wa-secondary', '📍');
  here.type = 'button';
  here.title = 'Use my location';
  const send = el('button', 'wa-reply', '📍 Send location');
  send.type = 'button';
  inputs.append(lat, lng, here);
  wrap.append(mapBox, inputs, send);

  let map = null;
  let marker = null;

  function setPoint(latNum, lngNum, recenter) {
    lat.value = latNum.toFixed(5);
    lng.value = lngNum.toFixed(5);
    if (marker) marker.setLatLng([latNum, lngNum]);
    if (map && recenter) map.setView([latNum, lngNum], map.getZoom());
  }

  if (window.L) {
    map = window.L.map(mapBox, { attributionControl: true, zoomControl: true }).setView(
      [start.lat, start.lng],
      15,
    );
    window.L
      .tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      })
      .addTo(map);
    marker = window.L.marker([start.lat, start.lng], { draggable: true }).addTo(map);
    map.on('click', (event) => setPoint(event.latlng.lat, event.latlng.lng, false));
    marker.on('dragend', () => {
      const point = marker.getLatLng();
      setPoint(point.lat, point.lng, false);
    });
  } else {
    mapBox.remove();
  }

  function readInputs() {
    const latNum = Number(lat.value);
    const lngNum = Number(lng.value);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      toast('lat and lng must be numbers');
      return null;
    }
    return { lat: latNum, lng: lngNum };
  }

  lat.addEventListener('change', () => {
    const point = readInputs();
    if (point) setPoint(point.lat, point.lng, true);
  });
  lng.addEventListener('change', () => {
    const point = readInputs();
    if (point) setPoint(point.lat, point.lng, true);
  });

  here.addEventListener('click', () => {
    if (!navigator.geolocation) {
      toast('This browser has no geolocation');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setPoint(position.coords.latitude, position.coords.longitude, true),
      () => toast('Could not get your location'),
      { timeout: 5000 },
    );
  });

  send.addEventListener('click', () => {
    const point = readInputs();
    if (!point) return;
    remember(point.lat, point.lng);
    onSend(point);
  });

  return wrap;
}
