/**
 * Seed the LOCAL stack with viewable demo data.
 *
 *   cd server && npm run seed          # wipe the local DB, then fill it
 *
 * It refuses to run unless TEST_SUPABASE_* point at a throwaway database
 * (the same destructive guard the test suites use), so it can never touch the
 * live project. Everything it writes is fake: Dharwad with its pickup
 * hotspots, approved drivers and riders scattered across the city, and a
 * spread of trips in every status so the dashboard, lists, maps and analytics
 * all have something to show.
 */
import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuid } from 'uuid';
import { supabaseAdmin } from '../supabase/client';
import { assertDestructiveAllowed } from '../../tests/harness';

const now = Date.now();
const iso = (msAgo: number): string => new Date(now - msAgo).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const TOWN = {
  name: 'Dharwad',
  name_kn: 'ಧಾರವಾಡ',
  centre_lat: 15.452222,
  centre_lng: 74.998856,
  radius_km: 4,
  place_snap_km: 1.5,
};

// ── Localities ──
//
// A locality is a named label with an optional centre pin, not a boundary.
// Each hotspot joins the nearest locality's centre, so the groups stay sane
// when the CSV changes; the three outermost places stay at town level.

interface LocalitySeed {
  name: string;
  nameKn: string | null;
  lat: number;
  lng: number;
}

const LOCALITIES: LocalitySeed[] = [
  { name: 'City Centre', nameKn: 'ನಗರ ಮಧ್ಯ', lat: 15.458088, lng: 75.007578 },
  { name: 'Kalyan Nagar', nameKn: 'ಕಲ್ಯಾಣ ನಗರ', lat: 15.440138, lng: 74.995516 },
  { name: 'Vidyagiri', nameKn: 'ವಿದ್ಯಾಗಿರಿ', lat: 15.440813, lng: 75.016859 },
  { name: 'Saptapur', nameKn: 'ಸಪ್ತಾಪುರ', lat: 15.451562, lng: 74.993234 },
  { name: 'Gandhinagar', nameKn: 'ಗಾಂಧಿನಗರ', lat: 15.434663, lng: 75.017734 },
  { name: 'Hosayellapur', nameKn: 'ಹೊಸಯಲ್ಲಾಪುರ', lat: 15.449788, lng: 75.011234 },
];

// Outlying places riders still recognise by name alone.
const TOWN_LEVEL = new Set(['Railway Station', 'New Bus Stand', 'IIT Dharwad']);

// ── Pickup hotspots ──

interface Hotspot {
  name: string;
  nameKn: string | null;
  lat: number;
  lng: number;
  sortOrder: number;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        value += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        value += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      out.push(value);
      value = '';
    } else {
      value += ch;
    }
  }
  out.push(value);
  return out.map((v) => v.trim());
}

function loadHotspots(): Hotspot[] {
  const file = path.resolve(
    process.cwd(),
    '../seed_data/Dharwad/dharwad_auto_pickup_hotspots-v2.csv',
  );
  const lines = fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
  // Header: name,name_kn,lat,lng,sort_order
  return lines.slice(1).map((line, i) => {
    const [name, nameKn, lat, lng, sortOrder] = parseCsvLine(line);
    return {
      name,
      nameKn: nameKn || null,
      lat: Number(lat),
      lng: Number(lng),
      sortOrder: Number(sortOrder) || i + 1,
    };
  });
}

const HOTSPOTS = loadHotspots();

// ── People ──

interface DriverSeed {
  phone: string;
  name: string;
  vehicle: string;
  hotspot: number;
  radius: number;
  approved?: boolean;
  lapsed?: boolean;
  gone?: boolean; // inside the WhatsApp window (last_reply_at recent)
}

const DRIVERS: DriverSeed[] = [
  { phone: '+919990000001', name: 'Ramesh Naik', vehicle: 'KA-25-1001', hotspot: 2, radius: 4, gone: true },
  { phone: '+919990000002', name: 'Suresh Patil', vehicle: 'KA-25-1002', hotspot: 7, radius: 3 },
  { phone: '+919990000003', name: 'Mahesh Kulkarni', vehicle: 'KA-25-1003', hotspot: 12, radius: 5, gone: true },
  { phone: '+919990000004', name: 'Lakshmi Hegde', vehicle: 'KA-25-1004', hotspot: 17, radius: 4 },
  { phone: '+919990000005', name: 'Basava Reddy', vehicle: 'KA-25-1005', hotspot: 22, radius: 4, gone: true },
  { phone: '+919990000006', name: 'Ganga Shetty', vehicle: 'KA-25-1006', hotspot: 27, radius: 3, lapsed: true },
  { phone: '+919990000007', name: 'Irfan Mulla', vehicle: 'KA-25-1007', hotspot: 31, radius: 4 },
  { phone: '+919990000008', name: 'Savita Kamble', vehicle: 'KA-25-1008', hotspot: 5, radius: 4, gone: true },
  { phone: '+919448267561', name: 'Manjunath K', vehicle: 'KA-25-1009', hotspot: 10, radius: 4 },
];

const RIDERS = [
  { phone: '+919980000001', name: 'Anita Desai', hotspot: 0 },
  { phone: '+919980000002', name: 'Kiran Bhat', hotspot: 4 },
  { phone: '+919980000003', name: 'Meena Joshi', hotspot: 9 },
  { phone: '+919980000004', name: 'Prakash Rao', hotspot: 14 },
  { phone: '+919980000005', name: 'Ravi Shetty', hotspot: 19 },
  { phone: '+919980000006', name: 'Divya Pai', hotspot: 24 },
  { phone: '+919980000007', name: 'Sunil Gouda', hotspot: 29 },
  { phone: '+919980000008', name: 'Shruti Kulkarni', hotspot: 33 },
];

// Only finished trips. Active ones (open / assigned / in_progress / disputed)
// would block that rider from starting a fresh conversation in the emulator,
// and with no chat history there is nothing to explain why. A live trip should
// come from actually using the bot.
const TRIPS: Array<{
  status: string;
  rider: number;
  driver: number | null;
  minutesAgo: number;
  quoted: number | null;
  hotspot?: number;
}> = [
  { status: 'completed', rider: 0, driver: 0, minutesAgo: 30, quoted: 6000, hotspot: 0 },
  { status: 'completed', rider: 1, driver: 1, minutesAgo: 2 * 60, quoted: 8000, hotspot: 3 },
  { status: 'completed', rider: 2, driver: 2, minutesAgo: 6 * 60, quoted: 5500, hotspot: 8 },
  { status: 'completed', rider: 3, driver: 3, minutesAgo: 26 * 60, quoted: 7000, hotspot: 11 },
  { status: 'completed', rider: 4, driver: 4, minutesAgo: 2 * 24 * 60, quoted: 9000, hotspot: 16 },
  { status: 'completed', rider: 5, driver: 5, minutesAgo: 3 * 24 * 60, quoted: 6500 },
  { status: 'expired', rider: 6, driver: null, minutesAgo: 40, quoted: null, hotspot: 30 },
  { status: 'expired', rider: 7, driver: null, minutesAgo: 45, quoted: null },
  { status: 'expired', rider: 0, driver: null, minutesAgo: 5 * 60, quoted: null, hotspot: 6 },
  { status: 'cancelled', rider: 2, driver: 0, minutesAgo: 50, quoted: 5000, hotspot: 10 },
  { status: 'cancelled', rider: 3, driver: 1, minutesAgo: 3 * 60, quoted: 4000 },
];

async function wipe(): Promise<void> {
  const tables: Array<[string, string, string]> = [
    ['town_interest', 'id', '00000000-0000-0000-0000-000000000000'],
    ['landmarks', 'id', '00000000-0000-0000-0000-000000000000'],
    ['localities', 'id', '00000000-0000-0000-0000-000000000000'],
    ['help_requests', 'id', '00000000-0000-0000-0000-000000000000'],
    ['role_overrides', 'phone', '__none__'],
    ['bot_messages', 'id', '00000000-0000-0000-0000-000000000000'],
    ['events', 'id', '00000000-0000-0000-0000-000000000000'],
    ['ratings', 'id', '00000000-0000-0000-0000-000000000000'],
    ['trip_otps', 'trip_id', '00000000-0000-0000-0000-000000000000'],
    ['lead_dispatches', 'id', '00000000-0000-0000-0000-000000000000'],
    ['quotes', 'id', '00000000-0000-0000-0000-000000000000'],
    ['subscriptions', 'id', '00000000-0000-0000-0000-000000000000'],
    ['conversation_sessions', 'phone', '__none__'],
    ['trips', 'id', '00000000-0000-0000-0000-000000000000'],
    ['driver_daily', 'driver_id', '00000000-0000-0000-0000-000000000000'],
    ['route_daily', 'cell', '__none__'],
    ['daily_summary', 'day', '1900-01-01'],
    ['drivers', 'phone', '__none__'],
    ['riders', 'phone', '__none__'],
    ['service_areas', 'id', '00000000-0000-0000-0000-000000000000'],
  ];
  for (const [table, column, value] of tables) {
    const { error } = await supabaseAdmin.from(table).delete().neq(column, value);
    if (error) throw new Error(`wipe failed on ${table}: ${error.message}`);
  }
}

function hotspotPoint(index: number, dLat = 0, dLng = 0): { lat: number; lng: number } {
  const spot = HOTSPOTS[index % HOTSPOTS.length];
  return { lat: spot.lat + dLat, lng: spot.lng + dLng };
}

async function main(): Promise<void> {
  assertDestructiveAllowed();
  console.log(`Seeding ${process.env.TEST_SUPABASE_URL} (data will be replaced)`);
  await wipe();

  // The one service area: Dharwad.
  const areaId = uuid();
  const { error: areaErr } = await supabaseAdmin
    .from('service_areas')
    .insert({ id: areaId, ...TOWN, active: true });
  if (areaErr) throw new Error(areaErr.message);

  // Localities, each with its centre pin. Places join one by proximity.
  const localityIds = LOCALITIES.map(() => uuid());
  const { error: locErr } = await supabaseAdmin.from('localities').insert(
    LOCALITIES.map((l, i) => ({
      id: localityIds[i],
      area_id: areaId,
      name: l.name,
      name_kn: l.nameKn,
      centre_lat: l.lat,
      centre_lng: l.lng,
      sort_order: i + 1,
    })),
  );
  if (locErr) throw new Error(locErr.message);

  const nearestLocality = (lat: number, lng: number): string => {
    let best = 0;
    let bestD = Infinity;
    LOCALITIES.forEach((l, i) => {
      const d = (l.lat - lat) ** 2 + (l.lng - lng) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return localityIds[best];
  };

  // Every pickup hotspot is a landmark in the town or one of its localities.
  const landmarkIds = HOTSPOTS.map(() => uuid());
  const landmarkLocality = HOTSPOTS.map((spot) =>
    TOWN_LEVEL.has(spot.name) ? null : nearestLocality(spot.lat, spot.lng),
  );
  const { error: lmErr } = await supabaseAdmin.from('landmarks').insert(
    HOTSPOTS.map((spot, i) => ({
      id: landmarkIds[i],
      area_id: areaId,
      locality_id: landmarkLocality[i],
      name: spot.name,
      name_kn: spot.nameKn,
      lat: spot.lat,
      lng: spot.lng,
      sort_order: spot.sortOrder,
    })),
  );
  if (lmErr) throw new Error(lmErr.message);

  // Riders, scattered over the city.
  const riderIds = RIDERS.map(() => uuid());
  const { error: riderErr } = await supabaseAdmin.from('riders').insert(
    RIDERS.map((r, i) => {
      const home = hotspotPoint(r.hotspot, 0.0003, -0.0002);
      return {
        id: riderIds[i],
        phone: r.phone,
        name: r.name,
        area_id: areaId,
        preferred_language: i % 2 === 0 ? 'kannada' : 'english',
        home_lat: home.lat,
        home_lng: home.lng,
        home_text: HOTSPOTS[r.hotspot].name,
      };
    }),
  );
  if (riderErr) throw new Error(riderErr.message);

  // Drivers: already KYC verified and approved, each based near a different
  // hotspot. No documents are stored - the office review is in the past.
  const driverIds = DRIVERS.map(() => uuid());
  const { error: driverErr } = await supabaseAdmin.from('drivers').insert(
    DRIVERS.map((d, i) => {
      const base = hotspotPoint(d.hotspot, i % 2 === 0 ? 0.0004 : -0.0004, 0.0003);
      return {
        id: driverIds[i],
        phone: d.phone,
        name: d.name,
        vehicle_no: d.vehicle,
        area_id: areaId,
        base_lat: base.lat,
        base_lng: base.lng,
        base_text: HOTSPOTS[d.hotspot].name,
        radius_km: d.radius,
        approval_status: d.approved === false ? 'pending' : 'approved',
        preferred_language: i % 2 === 0 ? 'kannada' : 'english',
        vehicle_verified: true,
        vehicle_verified_at: iso(30 * DAY),
        kyc_verified_by: 'office',
        kyc_verified_at: iso(30 * DAY),
        last_reply_at: d.gone ? iso(5 * MIN) : iso(3 * DAY),
        subscription_until: d.lapsed
          ? iso(2 * DAY)
          : new Date(now + 20 * DAY).toISOString(),
        trial_ends_at: new Date(now + 20 * DAY).toISOString(),
        rating_avg: 4.2 + (i % 4) * 0.2,
        rating_count: 8 + i * 3,
      };
    }),
  );
  if (driverErr) throw new Error(driverErr.message);

  // Trips (and their quotes / dispatches / events)
  for (const [i, t] of TRIPS.entries()) {
    const at = iso(t.minutesAgo * MIN);
    const tripId = uuid();
    // A hotspot trip starts exactly at its landmark; a pin trip is scattered.
    const pickup =
      t.hotspot !== undefined
        ? hotspotPoint(t.hotspot)
        : {
            lat: TOWN.centre_lat + (i % 5) * 0.002,
            lng: TOWN.centre_lng - (i % 4) * 0.002,
          };
    // One area-only drop (a locality, no pin) and one typed drop, so the
    // dashboard, analytics and lead rendering all see each shape.
    const areaOnly = i === 5;
    const typedDrop = i === 7;
    const dropLandmark = (i * 3 + 4) % HOTSPOTS.length;
    const dropPlace = HOTSPOTS[dropLandmark];
    const areaOnlyLocality = i % LOCALITIES.length;
    const { error } = await supabaseAdmin.from('trips').insert({
      id: tripId,
      rider_id: riderIds[t.rider],
      driver_id: t.driver === null ? null : driverIds[t.driver],
      area_id: areaId,
      status: t.status,
      pickup_landmark_id: t.hotspot !== undefined ? landmarkIds[t.hotspot] : null,
      pickup_locality_id: t.hotspot !== undefined ? landmarkLocality[t.hotspot] : null,
      pickup_lat: pickup.lat,
      pickup_lng: pickup.lng,
      pickup_text: t.hotspot !== undefined ? HOTSPOTS[t.hotspot].name : `Shared pin ${i + 1}`,
      drop_landmark_id: areaOnly || typedDrop ? null : landmarkIds[dropLandmark],
      drop_locality_id: areaOnly
        ? localityIds[areaOnlyLocality]
        : typedDrop
          ? null
          : landmarkLocality[dropLandmark],
      drop_lat: areaOnly || typedDrop ? null : dropPlace.lat,
      drop_lng: areaOnly || typedDrop ? null : dropPlace.lng,
      drop_text: areaOnly
        ? LOCALITIES[areaOnlyLocality].name
        : typedDrop
          ? `Typed drop ${i + 1}, Dharwad`
          : dropPlace.name,
      distance_km: areaOnly || typedDrop ? null : 3 + (i % 4),
      quoted_amount_paise: t.quoted,
      created_at: at,
      first_quote_at: t.quoted ? at : null,
      assigned_at: t.driver !== null ? at : null,
      completed_at: t.status === 'completed' ? at : null,
    });
    if (error) throw new Error(`trip ${i}: ${error.message}`);

    if (t.driver !== null) {
      await supabaseAdmin.from('quotes').insert({
        id: uuid(),
        trip_id: tripId,
        driver_id: driverIds[t.driver],
        amount_paise: t.quoted ?? 5000,
        status:
          t.status === 'completed' ||
          t.status === 'assigned' ||
          t.status === 'in_progress' ||
          t.status === 'disputed'
            ? 'accepted'
            : 'lapsed',
        created_at: at,
      });
      await supabaseAdmin.from('lead_dispatches').insert({
        id: uuid(),
        trip_id: tripId,
        driver_id: driverIds[t.driver],
        distance_km: 1.2,
        sent_at: at,
        delivered_at: at,
        read_at: at,
      });
    }
    await supabaseAdmin.from('events').insert({
      id: uuid(),
      at,
      actor_role: 'system',
      trip_id: tripId,
      type:
        t.status === 'completed'
          ? 'completed'
          : t.status === 'expired'
            ? 'expired'
            : 'trip_created',
      properties: { seeded: true },
    });
  }

  // Demand for towns not launched yet.
  await supabaseAdmin.from('town_interest').insert([
    { id: uuid(), rider_id: riderIds[0], town_text: 'Hubballi' },
    { id: uuid(), rider_id: riderIds[1], town_text: 'Hubballi' },
    { id: uuid(), rider_id: riderIds[2], town_text: 'Sirsi' },
  ]);

  // Every seeded person starts idle: a half-finished session with no chat
  // history is a trap in the emulator (the bot thinks a flow is in progress).
  await supabaseAdmin.from('conversation_sessions').insert([
    ...RIDERS.map((r) => ({ phone: r.phone, state: 'idle', role: 'rider', data: {} })),
    ...DRIVERS.map((d) => ({ phone: d.phone, state: 'idle', role: 'driver', data: {} })),
  ]);

  // An open help request and a dispute for the office queue.
  await supabaseAdmin.from('help_requests').insert([
    {
      id: uuid(),
      phone: RIDERS[0].phone,
      role: 'rider',
      source: 'help',
      reason: 'Driver took long',
      opened_at: iso(10 * MIN),
    },
    {
      id: uuid(),
      phone: RIDERS[1].phone,
      role: 'rider',
      source: 'dispute',
      reason: 'Fare mismatch',
      opened_at: iso(40 * MIN),
    },
  ]);

  console.log(
    `Seeded Dharwad: 1 town, ${LOCALITIES.length} localities, ${HOTSPOTS.length} places, ${DRIVERS.length} approved drivers, ` +
      `${RIDERS.length} riders, ${TRIPS.length} trips, plus sessions, help and town interest.`,
  );
  console.log('Open the dashboard at http://localhost:5173 (it must be pointed at the same database).');
  console.log('The WhatsApp emulator (npm run emu) lists the same people on its launcher.');
}

main().catch((e: unknown) => {
  console.error((e as Error).message);
  process.exit(1);
});
