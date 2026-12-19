/**
 * Pull candidate landmarks for a town from OpenStreetMap and write the CSV the
 * office dashboard's Data -> Import expects.
 *
 *   cd server && npx tsx scripts/osm-places.ts            # Dharwad by default
 *   npx tsx scripts/osm-places.ts --bbox 15.40,74.94,15.52,75.06 --out dharwad.csv
 *
 * It only writes a file - nothing is imported into the database. Curate the
 * CSV (drop what riders would never name, fix the Kannada, blank the locality
 * to move a place to town level), then import it on the town page.
 *
 * Data (c) OpenStreetMap contributors, ODbL.
 */
import fs from 'node:fs';
import path from 'node:path';

interface Zone {
  name: string;
  lat: number;
  lng: number;
}

// The town's informal zones, the way riders talk about Dharwad. The locality
// names in the CSV must already exist on the town in the dashboard.
const ZONES: Zone[] = [
  { name: 'City Centre', lat: 15.458088, lng: 75.007578 },
  { name: 'Kalyan Nagar', lat: 15.440138, lng: 74.995516 },
  { name: 'Vidyagiri', lat: 15.440813, lng: 75.016859 },
  { name: 'Saptapur', lat: 15.451562, lng: 74.993234 },
  { name: 'Gandhinagar', lat: 15.434663, lng: 75.017734 },
  { name: 'Hosayellapur', lat: 15.449788, lng: 75.011234 },
];

// What a rider would actually name as a pickup or drop, with a priority for
// ordering (lower = more important). Three kinds only: hospital,
// college/school, bus stop.
const KINDS: Array<{ tag: string; value: RegExp; priority: number; label: string }> = [
  { tag: 'amenity', value: /^hospital$/, priority: 1, label: 'hospital' },
  { tag: 'amenity', value: /^college$/, priority: 2, label: 'college' },
  { tag: 'amenity', value: /^school$/, priority: 3, label: 'school' },
  { tag: 'amenity', value: /^university$/, priority: 4, label: 'university' },
  { tag: 'amenity', value: /^bus_station$/, priority: 5, label: 'bus stand' },
  { tag: 'highway', value: /^bus_stop$/, priority: 6, label: 'bus stop' },
];

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

interface OsmElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

// Dharwad town circle is ~4 km around 15.4522, 74.9989 - a slightly wider box.
const BBOX = arg('bbox', '15.40,74.94,15.52,75.06');
const OUT = arg('out', 'dharwad-places.csv');
const LABELS = arg('labels', 'scripts/place-labels.json');
const TOWN = { name: 'Dharwad', lat: 15.452222, lng: 74.998856, radiusKm: 4 };

function buildQuery(bbox: string): string {
  const parts = KINDS.map((k) => `  nwr["${k.tag}"~"${k.value.source.replace(/^\^|\$$/g, '')}"](${bbox});`);
  return `[out:json][timeout:90];\n(\n${parts.join('\n')}\n);\nout center tags;`;
}

async function overpass(query: string): Promise<OsmElement[]> {
  let last = '';
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
      });
      const text = await res.text();
      if (res.ok && text.trim().startsWith('{')) {
        const json = JSON.parse(text) as { elements?: OsmElement[] };
        return json.elements ?? [];
      }
      last = `${url}: HTTP ${res.status}`;
    } catch (e) {
      last = `${url}: ${String(e)}`;
    }
  }
  console.warn(`Overpass unavailable (${last}) - falling back to Nominatim.`);
  return [];
}

/**
 * One search per category, bounded to the town box. A public service: a real
 * User-Agent and at most one request a second (its usage policy).
 */
async function nominatim(bbox: string): Promise<Array<{ name: string; nameKn: string; lat: number; lng: number; priority: number; fame: number }>> {
  const [s, w, n, e] = bbox.split(',').map(Number);
  const viewbox = `${w},${n},${e},${s}`;
  const out: Array<{ name: string; nameKn: string; lat: number; lng: number; priority: number; fame: number }> = [];
  for (const kind of KINDS) {
    const url =
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(kind.label)}` +
      `&viewbox=${viewbox}&bounded=1&format=jsonv2&limit=50&namedetails=1&extratags=1&accept-language=en`;
    const res = await fetch(url, {
      headers: { 'user-agent': 'v3-auto-places-import/1.0 (local dev)' },
    });
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const items = (await res.json()) as Array<{
      lat: string;
      lon: string;
      name?: string;
      namedetails?: Record<string, string>;
      extratags?: Record<string, string>;
    }>;
    for (const it of items) {
      if (!it.name) continue;
      out.push({
        name: it.name,
        nameKn: it.namedetails?.['name:kn'] ?? '',
        lat: Number(it.lat),
        lng: Number(it.lon),
        priority: kind.priority,
        fame: fameOf(it.namedetails?.['name:kn'] ?? '', it.extratags ?? {}),
      });
    }
    await new Promise((r) => setTimeout(r, 1100));
  }
  return out;
}

function metres(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = (aLat - bLat) * 111_320;
  const dLng = (aLng - bLng) * 111_320 * Math.cos(((aLat + bLat) / 2) * (Math.PI / 180));
  return Math.hypot(dLat, dLng);
}

/**
 * There is no popularity number in OSM, so "famous" is approximated: a
 * Wikidata/Wikipedia link first, then a Kannada name, then a brand tag.
 */
function fameOf(nameKn: string, tags: Record<string, string>): number {
  return (
    (tags.wikidata ? 4 : 0) +
    (tags.wikipedia ? 3 : 0) +
    (nameKn ? 2 : 0) +
    (tags.brand ? 1 : 0)
  );
}

function zoneOf(lat: number, lng: number): Zone {
  return ZONES.reduce((best, z) => (metres(lat, lng, z.lat, z.lng) < metres(lat, lng, best.lat, best.lng) ? z : best));
}

function kindOf(tags: Record<string, string>) {
  return KINDS.find((k) => tags[k.tag] && k.value.test(tags[k.tag]));
}

function csvCell(value: string | number | boolean): string {
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function main(): Promise<void> {
  const query = buildQuery(BBOX);
  const elements = await overpass(query);

  const rows: Array<{ name: string; nameKn: string; lat: number; lng: number; locality: string; priority: number; fame: number }> = [];
  const add = (name: string, nameKn: string, lat: number, lng: number, priority: number, fame: number): void => {
    // Only the town itself: the bbox is a box, the town is a circle.
    if (metres(lat, lng, TOWN.lat, TOWN.lng) > TOWN.radiusKm * 1000) return;
    if (name.toLowerCase() === TOWN.name.toLowerCase()) return;
    // A duplicate is the same name anywhere (the dashboard refuses two rows
    // with one name in a group) or the same spot within 100 m.
    if (rows.some((r) => r.name.toLowerCase() === name.toLowerCase())) return;
    if (rows.some((r) => metres(lat, lng, r.lat, r.lng) < 100)) return;
    rows.push({ name, nameKn, lat, lng, locality: zoneOf(lat, lng).name, priority, fame });
  };

  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = tags.name?.trim();
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const kind = kindOf(tags);
    if (!name || lat == null || lng == null || !kind) continue;
    add(name, tags['name:kn'] ?? '', lat, lng, kind.priority, fameOf(tags['name:kn'] ?? '', tags));
  }

  // Overpass down: still give the curator a first draft.
  if (rows.length === 0) {
    for (const p of await nominatim(BBOX)) add(p.name, p.nameKn, p.lat, p.lng, p.priority, p.fame);
  }

  // Curated Kannada labels survive a rerun: the CSV is regenerated, this file is not.
  let fromLabels = 0;
  try {
    const labels = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), LABELS), 'utf8')) as Record<string, string>;
    for (const r of rows) {
      if (!r.nameKn && labels[r.name]) {
        r.nameKn = labels[r.name];
        fromLabels += 1;
      }
    }
  } catch {
    // No labels file yet - the no-Kannada count tells the curator what is left.
  }

  // Famous first inside a category, so the hospital a rider knows leads.
  rows.sort((a, b) => a.priority - b.priority || b.fame - a.fame || a.name.localeCompare(b.name));

  const header = ['id', 'name', 'name_kn', 'lat', 'lng', 'locality', 'active', 'sort_order'];
  const lines = rows.map((r, i) =>
    ['', r.name, r.nameKn, r.lat.toFixed(6), r.lng.toFixed(6), r.locality, 'true', i + 1]
      .map(csvCell)
      .join(','),
  );
  const file = path.resolve(process.cwd(), OUT);
  // The dashboard template is UTF-8 with a BOM; match it so Kannada survives Excel.
  fs.writeFileSync(file, '\uFEFF' + [header.join(','), ...lines].join('\n') + '\n');

  const noKn = rows.filter((r) => !r.nameKn).length;
  const byZone = ZONES.map((z) => `${z.name}: ${rows.filter((r) => r.locality === z.name).length}`).join(', ');
  console.log(`Wrote ${file}: ${rows.length} places (${noKn} without Kannada, ${fromLabels} from the labels file)`);
  console.log(`By zone - ${byZone}`);
  console.log('Next: curate, make sure the locality names exist on the town, then import in the dashboard.');
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
