import { v4 as uuid } from 'uuid';
import { config } from '../config';
import { supabaseAdmin } from '../supabase/client';
import { recordEvent } from './events';
import { removeObject } from './storage';
import { reopenTrip } from './matching';
import { closeTripByOffice } from './close-trip';
import type { Trip } from '../state/queries';

export interface DeleteResult {
  ok: boolean;
  deleted: Record<string, number>;
}

const LIVE_TRIP_STATUSES = ['assigned', 'arrived', 'in_progress'];

async function liveTripsOfDriver(driverId: string): Promise<Trip[]> {
  const { data } = await supabaseAdmin
    .from('trips')
    .select('*')
    .eq('driver_id', driverId)
    .in('status', LIVE_TRIP_STATUSES);
  return (data ?? []) as Trip[];
}

/**
 * The driver no longer exists, so their live trip must not stay assigned to
 * nobody: the rider would be blocked by one_active_trip_per_rider forever and
 * no driver could ever advance the trip. A ride that has not started goes back
 * on the road for the other drivers; one already under way is closed by the
 * office and the rider told, because sending a second auto mid-ride is worse.
 */
async function releaseLiveTrips(trips: Trip[]): Promise<void> {
  for (const trip of trips) {
    if (trip.status === 'in_progress') {
      await closeTripByOffice(trip, 'cancelled', { reason: 'driver_account_deleted' });
      continue;
    }
    await reopenTrip(trip);
  }
}

async function removeFromStorage(url: string | null, bucket: string): Promise<void> {
  await removeObject(url, bucket);
}

async function deleteTripsOfRider(riderId: string): Promise<number> {
  const { data } = await supabaseAdmin.from('trips').select('id').eq('rider_id', riderId);
  const ids = ((data ?? []) as Array<{ id: string }>).map((t) => t.id);
  if (ids.length === 0) return 0;
  // Quotes, dispatches, ratings, events, messages and OTPs all cascade.
  const { error } = await supabaseAdmin.from('trips').delete().in('id', ids);
  if (error) throw new Error(`trips: ${error.message}`);
  return ids.length;
}

/** Everything a rider owns. Their trips go with them. */
export async function deleteRiderCompletely(riderId: string): Promise<DeleteResult> {
  const { data: rider } = await supabaseAdmin
    .from('riders')
    .select('phone')
    .eq('id', riderId)
    .maybeSingle();
  const phone = (rider as { phone: string } | null)?.phone;

  const trips = await deleteTripsOfRider(riderId);

  await supabaseAdmin.from('ratings').delete().eq('target_id', riderId);
  await supabaseAdmin.from('conversation_sessions').delete().eq('phone', phone ?? '__none__');

  const { error } = await supabaseAdmin.from('riders').delete().eq('id', riderId);
  if (error) throw new Error(`riders: ${error.message}`);

  recordEvent('user_deleted', {
    actorRole: 'office',
    properties: { kind: 'rider', rider_id: riderId, trips },
  });

  return { ok: true, deleted: { trips } };
}

/**
 * Everything a driver owns, including their KYC documents.
 * Trips they drove are anonymised (driver_id -> NULL) rather than deleted,
 * because those trips are part of a rider's history and of the analytics.
 * Driver-owned rows are removed explicitly: the schema must not be relied on
 * to cascade, or a rebuilt database leaves deletion failing on an FK.
 */
export async function deleteDriverCompletely(driverId: string): Promise<DeleteResult> {
  const { data: driver } = await supabaseAdmin
    .from('drivers')
    .select('phone, kyc_aadhaar_url, kyc_aadhaar_back_url, kyc_license_url, kyc_selfie_url')
    .eq('id', driverId)
    .maybeSingle();

  const d = driver as {
    phone: string;
    kyc_aadhaar_url: string | null;
    kyc_aadhaar_back_url: string | null;
    kyc_license_url: string | null;
    kyc_selfie_url: string | null;
  } | null;

  const { data: driven } = await supabaseAdmin
    .from('trips')
    .select('id')
    .eq('driver_id', driverId);
  const drivenIds = ((driven ?? []) as Array<{ id: string }>).map((t) => t.id);
  const liveTrips = await liveTripsOfDriver(driverId);

  const removeOwned = async (table: string): Promise<void> => {
    const { error } = await supabaseAdmin.from(table).delete().eq('driver_id', driverId);
    if (error) throw new Error(`${table}: ${error.message}`);
  };

  // Detach trips before removing the driver. They stay in the rider's history.
  const { error: tripError } = await supabaseAdmin
    .from('trips')
    .update({ driver_id: null })
    .eq('driver_id', driverId);
  if (tripError) throw new Error(`trips: ${tripError.message}`);

  for (const table of ['quotes', 'lead_dispatches', 'subscriptions', 'driver_daily']) {
    await removeOwned(table);
  }

  await supabaseAdmin.from('ratings').delete().eq('target_id', driverId);
  await supabaseAdmin.from('conversation_sessions').delete().eq('phone', d?.phone ?? '__none__');

  if (d) {
    await removeFromStorage(d.kyc_aadhaar_url, config.storageBucketKyc);
    await removeFromStorage(d.kyc_aadhaar_back_url, config.storageBucketKyc);
    await removeFromStorage(d.kyc_license_url, config.storageBucketKyc);
    await removeFromStorage(d.kyc_selfie_url, config.storageBucketKyc);
  }

  const { error } = await supabaseAdmin.from('drivers').delete().eq('id', driverId);
  if (error) {
    // The trips are already detached; never leave them assigned to nobody.
    await releaseLiveTrips(liveTrips);
    throw new Error(`drivers: ${error.message}`);
  }

  await releaseLiveTrips(liveTrips);

  recordEvent('user_deleted', {
    actorRole: 'office',
    properties: { kind: 'driver', driver_id: driverId, trips_anonymised: drivenIds.length },
  });

  return { ok: true, deleted: { trips_anonymised: drivenIds.length } };
}

export { uuid as newId };
