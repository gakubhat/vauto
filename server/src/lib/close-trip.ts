import { supabaseAdmin } from '../supabase/client';
import { recordEvent } from './events';
import { resolveDispute } from './dispute';
import { send } from './send';
import {
  getDriverById,
  getRiderById,
  getSettings,
  updateTrip,
  type Trip,
} from '../state/queries';
import { getSession, resetSession, type Role } from '../state/store';
import { langOf } from '../whatsapp/i18n';
import * as tpl from '../whatsapp/templates';

export type OfficeCloseStatus = 'cancelled' | 'completed' | 'expired' | 'disputed';

/**
 * States that only make sense while the person is on the trip being closed.
 * A rider or driver can hold only one live trip, so if the session is in one of
 * these the trip is this one - even when the session never stored the trip id.
 */
const RIDER_TRIP_STATES = [
  'collecting_quotes',
  'trip_assigned',
  'ride_in_progress',
  'awaiting_completion_confirm',
  'awaiting_drop_proof',
  'awaiting_cancel_confirm',
  'awaiting_cancel_reason',
  'awaiting_cancel_reason_text',
];

const DRIVER_TRIP_STATES = [
  'trip_assigned',
  'en_route',
  'awaiting_ride_otp',
  'ride_in_progress',
  'awaiting_cancel_confirm',
  'awaiting_cancel_reason',
  'awaiting_cancel_reason_text',
];

async function resetIfOnTrip(
  phone: string,
  role: Role,
  tripId: string,
  tripStates: string[],
): Promise<void> {
  const session = await getSession(phone);
  if (!session) return;
  const onTrip =
    session.current_trip_id === tripId ||
    session.data?.pending_trip_id === tripId ||
    tripStates.includes(session.state);
  if (!onTrip) return;
  await resetSession(phone, { state: 'idle', role });
}

/**
 * Close a trip from the office: write the status, tell both people, and put
 * their conversations back to a usable state.
 *
 * Without this an office cancel or completion only changed the row: the rider
 * stayed in `trip_assigned` (so the bot answered every message with a cancelled
 * trip's status and the rider could not book again), the driver was never told,
 * and a resolved dispute left the rider's stale completion prompt able to
 * overwrite the office's ruling.
 */
export async function closeTripByOffice(
  trip: Trip,
  status: OfficeCloseStatus,
  opts: { reason?: string | null; note?: string } = {},
): Promise<boolean> {
  // Already there: the office re-submitting must not message anyone twice.
  if (trip.status === status) return true;

  const note = (opts.note ?? '').trim().slice(0, 500);
  // Resolving a dispute has its own wording and event; reusing them keeps the
  // trip timeline identical to the one the office has always produced.
  const resolvingDispute =
    trip.status === 'disputed' && (status === 'completed' || status === 'cancelled');

  const patch: Record<string, unknown> = { status };
  if (status === 'cancelled') {
    patch.cancelled_at = new Date().toISOString();
    patch.cancelled_by = 'office';
    patch.cancel_reason = opts.reason ?? null;
  }
  if (status === 'completed') patch.completed_at = new Date().toISOString();
  if (note) patch.resolution_note = note;

  if (!(await updateTrip(trip.id, patch))) return false;

  // The trip is gone: a pending quote must not stay acceptable, and the list
  // the rider is holding must not keep offering it.
  if (status === 'cancelled' || status === 'expired') {
    await supabaseAdmin
      .from('quotes')
      .update({ status: 'lapsed' })
      .eq('trip_id', trip.id)
      .eq('status', 'pending');
  }

  const settings = await getSettings();
  const rider = await getRiderById(trip.rider_id);
  if (rider) {
    const lang = langOf(rider.preferred_language);
    if (resolvingDispute) {
      await resolveDispute(trip, status, note);
    } else if (status === 'disputed') {
      await send(rider.phone, 'rider', tpl.disputed(lang, settings.helpline ?? '-'), {
        tripId: trip.id,
      });
    } else {
      await send(rider.phone, 'rider', tpl.officeClosed(lang, status), { tripId: trip.id });
    }
    await resetIfOnTrip(rider.phone, 'rider', trip.id, RIDER_TRIP_STATES);
  }

  const driver = trip.driver_id ? await getDriverById(trip.driver_id) : null;
  if (driver) {
    // A completed trip is already over for the driver (he sent DONE); only
    // closing a live trip needs his attention.
    if (status !== 'completed') {
      await send(driver.phone, 'driver', tpl.officeClosedDriver(langOf(driver.preferred_language)), {
        tripId: trip.id,
      });
    }
    await resetIfOnTrip(driver.phone, 'driver', trip.id, DRIVER_TRIP_STATES);
  }

  if (!resolvingDispute) {
    recordEvent(status, {
      actorRole: 'office',
      tripId: trip.id,
      properties: { reason: opts.reason ?? null },
    });
  }

  return true;
}
