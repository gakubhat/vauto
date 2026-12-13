/**
 * Seed the LOCAL stack with viewable demo data.
 *
 *   cd server && npm run seed          # wipe the local DB, then fill it
 *
 * It refuses to run unless TEST_SUPABASE_* point at a throwaway database
 * (the same destructive guard the test suites use), so it can never touch the
 * live project. Everything it writes is fake: two towns, landmarks, drivers
 * with coverage, riders, and a spread of trips in every status so the
 * dashboard, lists, maps and analytics all have something to show.
 */
import { v4 as uuid } from 'uuid';
import { supabaseAdmin } from '../supabase/client';
import { assertDestructiveAllowed } from '../../tests/harness';

const now = Date.now();
const iso = (msAgo: number): string => new Date(now - msAgo).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

// Two towns far enough apart that their circles do not overlap.
const TOWNS = [
  {
    name: 'Hosapete',
    name_kn: 'ಹೊಸಪೇಟೆ',
    centre_lat: 15.2689,
    centre_lng: 76.3909,
    radius_km: 15,
  },
  {
    name: 'Kottur',
    name_kn: 'ಕೊಟ್ಟೂರು',
    centre_lat: 15.2,
    centre_lng: 76.3,
    radius_km: 12,
  },
];

const LANDMARKS: Array<[townIndex: number, name: string, nameKn: string | null, dLat: number, dLng: number]> = [
  [0, 'Bus Stand', 'ಬಸ್ ನಿಲ್ದಾಣ', 0.0021, 0.0033],
  [0, 'Hospital', 'ಆಸ್ಪತ್ರೆ', -0.004, 0.001],
  [0, 'Gandhi Circle', 'ಗಾಂಧಿ ವೃತ್ತ', 0.0015, -0.002],
  [0, 'Railway Station', 'ರೈಲ್ವೆ ನಿಲ್ದಾಣ', 0.006, 0.004],
  [1, 'Market', 'ಸಂತೆ', 0.001, 0.002],
  [1, 'College', 'ಕಾಲೇಜು', -0.003, -0.001],
];

interface DriverSeed {
  phone: string;
  name: string;
  vehicle: string;
  town: number;
  dLat: number;
  dLng: number;
  radius: number;
  approved?: boolean;
  lapsed?: boolean;
  gone?: boolean; // inside the WhatsApp window (last_reply_at recent)
}

const DRIVERS: DriverSeed[] = [
  { phone: '+919990000001', name: 'Ramesh', vehicle: 'KA-35-1001', town: 0, dLat: 0.001, dLng: 0.001, radius: 5, gone: true },
  { phone: '+919990000002', name: 'Suresh', vehicle: 'KA-35-1002', town: 0, dLat: -0.003, dLng: 0.002, radius: 3 },
  { phone: '+919990000003', name: 'Mahesh', vehicle: 'KA-35-1003', town: 0, dLat: 0.004, dLng: -0.002, radius: 8, gone: true },
  { phone: '+919990000004', name: 'Lakshmi', vehicle: 'KA-35-1004', town: 0, dLat: 0, dLng: 0.005, radius: 5, approved: false },
  { phone: '+919990000005', name: 'Basava', vehicle: 'KA-35-1005', town: 1, dLat: 0.002, dLng: 0.001, radius: 5, gone: true },
  { phone: '+919990000006', name: 'Ganga', vehicle: 'KA-35-1006', town: 1, dLat: -0.001, dLng: -0.002, radius: 3, lapsed: true },
];

// Enough riders that every *active* trip (open/assigned/in_progress/disputed)
// has its own rider - one_active_trip_per_rider is enforced by the database.
const RIDERS = [
  { phone: '+919980000001', name: 'Anita', town: 0 },
  { phone: '+919980000002', name: 'Kiran', town: 0 },
  { phone: '+919980000003', name: 'Meena', town: 0 },
  { phone: '+919980000004', name: 'Prakash', town: 1 },
  { phone: '+919980000005', name: 'Ravi', town: 0 },
  { phone: '+919980000006', name: 'Divya', town: 1 },
];

// status, town, rider index, driver index (null = none), minutes ago, quoted
// paise, and (landmark) the LANDMARKS row index the rider tapped, if any.
const TRIPS: Array<{
  status: string;
  town: number;
  rider: number;
  driver: number | null;
  minutesAgo: number;
  quoted: number | null;
  landmark?: number;
}> = [
  { status: 'completed', town: 0, rider: 0, driver: 0, minutesAgo: 30, quoted: 6000, landmark: 0 },
  { status: 'completed', town: 0, rider: 1, driver: 0, minutesAgo: 20 * 60, quoted: 8000, landmark: 0 },
  { status: 'completed', town: 0, rider: 2, driver: 2, minutesAgo: 26 * 60, quoted: 5500, landmark: 1 },
  { status: 'completed', town: 1, rider: 3, driver: 4, minutesAgo: 2 * 60, quoted: 7000, landmark: 4 },
  { status: 'in_progress', town: 0, rider: 4, driver: 2, minutesAgo: 15, quoted: 9000, landmark: 0 },
  { status: 'assigned', town: 0, rider: 1, driver: 0, minutesAgo: 8, quoted: 6500 },
  { status: 'open', town: 0, rider: 2, driver: null, minutesAgo: 5, quoted: null, landmark: 2 },
  { status: 'open', town: 1, rider: 5, driver: null, minutesAgo: 3, quoted: null, landmark: 4 },
  { status: 'disputed', town: 0, rider: 0, driver: 2, minutesAgo: 3 * 60, quoted: 12000, landmark: 0 },
  { status: 'expired', town: 0, rider: 1, driver: null, minutesAgo: 40, quoted: null, landmark: 3 },
  { status: 'expired', town: 1, rider: 3, driver: null, minutesAgo: 45, quoted: null },
  { status: 'cancelled', town: 0, rider: 2, driver: 0, minutesAgo: 50, quoted: 5000, landmark: 1 },
];

async function wipe(): Promise<void> {
  const tables: Array<[string, string, string]> = [
    ['town_interest', 'id', '00000000-0000-0000-0000-000000000000'],
    ['landmarks', 'id', '00000000-0000-0000-0000-000000000000'],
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

async function main(): Promise<void> {
  assertDestructiveAllowed();
  console.log(`Seeding ${process.env.TEST_SUPABASE_URL} (data will be replaced)`);
  await wipe();

  // Towns
  const areaIds = TOWNS.map(() => uuid());
  const { error: areaErr } = await supabaseAdmin.from('service_areas').insert(
    TOWNS.map((t, i) => ({ id: areaIds[i], ...t, active: true })),
  );
  if (areaErr) throw new Error(areaErr.message);

  // Landmarks
  const landmarkIds = LANDMARKS.map(() => uuid());
  const { error: lmErr } = await supabaseAdmin.from('landmarks').insert(
    LANDMARKS.map(([town, name, name_kn, dLat, dLng], i) => ({
      id: landmarkIds[i],
      area_id: areaIds[town],
      name,
      name_kn,
      lat: TOWNS[town].centre_lat + dLat,
      lng: TOWNS[town].centre_lng + dLng,
      sort_order: i,
    })),
  );
  if (lmErr) throw new Error(lmErr.message);

  // Riders
  const riderIds = RIDERS.map(() => uuid());
  const { error: riderErr } = await supabaseAdmin.from('riders').insert(
    RIDERS.map((r, i) => ({
      id: riderIds[i],
      phone: r.phone,
      name: r.name,
      area_id: areaIds[r.town],
      preferred_language: i % 2 === 0 ? 'kannada' : 'english',
    })),
  );
  if (riderErr) throw new Error(riderErr.message);

  // Drivers
  const driverIds = DRIVERS.map(() => uuid());
  const { error: driverErr } = await supabaseAdmin.from('drivers').insert(
    DRIVERS.map((d, i) => ({
      id: driverIds[i],
      phone: d.phone,
      name: d.name,
      vehicle_no: d.vehicle,
      area_id: areaIds[d.town],
      base_lat: TOWNS[d.town].centre_lat + d.dLat,
      base_lng: TOWNS[d.town].centre_lng + d.dLng,
      radius_km: d.radius,
      approval_status: d.approved === false ? 'pending' : 'approved',
      preferred_language: i % 2 === 0 ? 'kannada' : 'english',
      last_reply_at: d.gone ? iso(5 * MIN) : iso(3 * 24 * HOUR),
      subscription_until: d.lapsed
        ? iso(2 * 24 * HOUR)
        : new Date(now + 20 * 24 * HOUR).toISOString(),
      rating_avg: 4.2 + (i % 4) * 0.2,
      rating_count: 8 + i * 3,
    })),
  );
  if (driverErr) throw new Error(driverErr.message);

  // Trips (and their quotes / dispatches / events)
  for (const [i, t] of TRIPS.entries()) {
    const town = TOWNS[t.town];
    const at = iso(t.minutesAgo * MIN);
    const tripId = uuid();
    // A hotspot trip starts exactly at its landmark; a pin trip is scattered.
    const hotspot = t.landmark !== undefined ? LANDMARKS[t.landmark] : undefined;
    const pickupLat = hotspot
      ? TOWNS[hotspot[0]].centre_lat + hotspot[3]
      : town.centre_lat + (i % 5) * 0.002;
    const pickupLng = hotspot
      ? TOWNS[hotspot[0]].centre_lng + hotspot[4]
      : town.centre_lng - (i % 4) * 0.002;
    const { error } = await supabaseAdmin.from('trips').insert({
      id: tripId,
      rider_id: riderIds[t.rider],
      driver_id: t.driver === null ? null : driverIds[t.driver],
      area_id: areaIds[t.town],
      status: t.status,
      pickup_landmark_id: t.landmark !== undefined ? landmarkIds[t.landmark] : null,
      pickup_lat: pickupLat,
      pickup_lng: pickupLng,
      pickup_text: hotspot ? hotspot[1] : `Shared pin ${i + 1}, ${town.name}`,
      drop_lat: pickupLat + 0.01,
      drop_lng: pickupLng + 0.01,
      drop_text: `Drop ${i + 1}, ${town.name}`,
      distance_km: 3 + (i % 4),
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
        status: t.status === 'completed' || t.status === 'assigned' || t.status === 'in_progress' || t.status === 'disputed' ? 'accepted' : 'lapsed',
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
      type: t.status === 'completed' ? 'completed' : t.status === 'expired' ? 'expired' : 'trip_created',
      properties: { seeded: true },
    });
  }

  // Demand for a town not launched yet.
  await supabaseAdmin.from('town_interest').insert([
    { id: uuid(), rider_id: riderIds[0], town_text: 'Sirsi' },
    { id: uuid(), rider_id: riderIds[1], town_text: 'Sirsi' },
    { id: uuid(), rider_id: riderIds[2], town_text: 'Haveri' },
  ]);

  // A couple of live sessions so the Sessions page is not empty.
  await supabaseAdmin.from('conversation_sessions').insert([
    { phone: RIDERS[0].phone, state: 'idle', role: 'rider', data: {} },
    { phone: RIDERS[3].phone, state: 'awaiting_pickup_location', role: 'rider', data: {} },
    { phone: DRIVERS[0].phone, state: 'idle', role: 'driver', data: {} },
  ]);

  // An open help request and a dispute for the office queue.
  await supabaseAdmin.from('help_requests').insert([
    { id: uuid(), phone: RIDERS[0].phone, role: 'rider', source: 'help', reason: 'Driver took long', opened_at: iso(10 * MIN) },
    { id: uuid(), phone: RIDERS[1].phone, role: 'rider', source: 'dispute', reason: 'Fare mismatch', opened_at: iso(40 * MIN) },
  ]);

  console.log(
    `Seeded ${TOWNS.length} towns, ${LANDMARKS.length} landmarks, ${DRIVERS.length} drivers, ` +
      `${RIDERS.length} riders, ${TRIPS.length} trips, plus sessions, help and town interest.`,
  );
  console.log('Open the dashboard at http://localhost:5173 (it must be pointed at the same database).');
}

main().catch((e: unknown) => {
  console.error((e as Error).message);
  process.exit(1);
});
