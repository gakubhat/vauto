import { v4 as uuid } from 'uuid';
import { supabaseAdmin } from '../../supabase/client';
import { config } from '../../config';
import { recordEvent } from '../../lib/events';
import { send } from '../../lib/send';
import { parseAmount } from '../../lib/money';
import { resolveAddress } from '../../lib/geocode';
import {
  RIDE_RUN_RESET,
  dispatchLeads,
  dropLabelFor,
  noCoverExpire,
  quoteWindowClosed,
  sendRiderQuoteList,
} from '../../lib/matching';
import { handleHelpRequest, isHelpRequest } from '../../lib/help-command';
import { openHelpRequest } from '../../lib/help';
import { langOf, t, type Lang } from '../../whatsapp/i18n';
import type { OutMessage } from '../../whatsapp/spec';
import * as tpl from '../../whatsapp/templates';
import {
  ensureDriver,
  getActiveTripForDriver,
  getRiderById,
  getSettings,
  getTrip,
  updateTrip,
  type Driver,
  type Trip,
} from '../queries';
import { resetSession, upsertSession, type Session } from '../store';

export interface DriverInput {
  text?: string;
  location?: { lat: number; lng: number; name?: string; address?: string };
  imageUrl?: string;
}

const OTP_RE = /^(?:CODE\s+)?(\d{4})$/i;
const OTP_MAX_ATTEMPTS = 10;

/**
 * A locked driver is stuck at the pickup, and so is the rider. Tell the rider
 * and put a request in front of the office, so the rider is not left waiting on
 * a driver who cannot start the ride.
 */
async function onOtpLockout(trip: Trip, driver: Driver): Promise<void> {
  const rider = await getRiderById(trip.rider_id);
  if (rider) {
    await send(
      rider.phone,
      'rider',
      tpl.text(t('rider_driver_locked', langOf(rider.preferred_language))),
      { tripId: trip.id },
    );
  }
  await openHelpRequest({
    phone: driver.phone,
    role: 'driver',
    source: 'help',
    tripId: trip.id,
    reason: 'otp_lockout',
    name: driver.name,
  });
}

async function sendD(
  phone: string,
  msg: Parameters<typeof send>[2],
  state: string,
  tripId?: string | null,
): Promise<void> {
  await send(phone, 'driver', msg, { sessionState: state, tripId: tripId ?? null });
}

export async function handleDriverMessage(phone: string, input: DriverInput): Promise<void> {
  const driver = await ensureDriver(phone);
  const { getSession } = await import('../store');
  const session = (await getSession(phone)) as Session | null;
  const lang: Lang = langOf(driver.preferred_language);
  const text = (input.text ?? '').trim();
  const state = session?.state ?? 'idle';
  const data = session?.data ?? {};

  await supabaseAdmin.from('drivers').update({ last_reply_at: new Date().toISOString() }).eq('id', driver.id);

  // ── Help, from anywhere ─────────────────────────────────────────────
  // Above the signup, gate and active-trip branches. A driver stuck in an OTP
  // loop, or blocked pending approval, is exactly who needs the office - those
  // branches would otherwise swallow this.
  if (isHelpRequest(text)) {
    const reply = await handleHelpRequest(
      phone,
      'driver',
      lang,
      (data.pending_trip_id as string | undefined) ?? null,
      driver.name,
    );
    return sendD(phone, reply, state, (data.pending_trip_id as string | undefined) ?? null);
  }

  // ── Signup ──────────────────────────────────────────────────────────
  if (state === 'awaiting_driver_name') {
    if (!text) return sendD(phone, tpl.askDriverName(lang), state);
    await supabaseAdmin.from('drivers').update({ name: text }).eq('id', driver.id);
    await upsertSession(phone, { state: 'awaiting_vehicle_number', data: { name: text } });
    return sendD(phone, tpl.askVehicle(lang), 'awaiting_vehicle_number');
  }

  if (state === 'awaiting_vehicle_number') {
    if (!text) return sendD(phone, tpl.askVehicle(lang), state);
    await supabaseAdmin.from('drivers').update({ vehicle_no: text.toUpperCase() }).eq('id', driver.id);
    await upsertSession(phone, { state: 'awaiting_base_location', data: { vehicle_no: text } });
    return sendD(phone, tpl.askBaseLocation(lang), 'awaiting_base_location');
  }

  if (state === 'awaiting_base_location') {
    // A base must be a real location: matching runs on coordinates, so a typed
    // area name would leave the driver silently out of every lead.
    if (!input.location) {
      return sendD(phone, tpl.needBaseLocation(lang), state);
    }
    const address = await resolveAddress(input.location.lat, input.location.lng, input.location);
    await supabaseAdmin
      .from('drivers')
      .update({
        base_lat: input.location.lat,
        base_lng: input.location.lng,
        base_text: address,
      })
      .eq('id', driver.id);
    if (!config.driverSelfSignup) {
      // Launch: the office finishes setup. The pin gave us the town and the row
      // already holds the phone, name and vehicle - enough to call him.
      await resetSession(phone, { state: 'idle', role: 'driver' });
      return sendD(phone, tpl.driverSetupByOffice(lang), 'idle');
    }
    const settings = await getSettings();
    await upsertSession(phone, { state: 'awaiting_radius' });
    return sendD(phone, tpl.askRadius(lang, settings.radius_options), 'awaiting_radius');
  }

  if (state === 'awaiting_radius') {
    const m = /^radius_(\d+)$/.exec(text);
    if (!m) {
      const settings = await getSettings();
      return sendD(phone, tpl.askRadius(lang, settings.radius_options), state);
    }
    await supabaseAdmin.from('drivers').update({ radius_km: Number(m[1]) }).eq('id', driver.id);
    await upsertSession(phone, { state: 'awaiting_kyc_aadhaar_front' });
    return sendD(phone, tpl.kycPrompt(lang, 'front'), 'awaiting_kyc_aadhaar_front');
  }

  const kycOrder = [
    'awaiting_kyc_aadhaar_front',
    'awaiting_kyc_aadhaar_back',
    'awaiting_kyc_license',
    'awaiting_kyc_selfie',
  ];
  if (kycOrder.includes(state)) {
    const step = {
      awaiting_kyc_aadhaar_front: 'front',
      awaiting_kyc_aadhaar_back: 'back',
      awaiting_kyc_license: 'license',
      awaiting_kyc_selfie: 'selfie',
    }[state] as 'front' | 'back' | 'license' | 'selfie';
    if (input.imageUrl) {
      if (step === 'front') await upsertSession(phone, { data: { kyc_aadhaar_front_url: input.imageUrl } });
      if (step === 'back') await upsertSession(phone, { data: { kyc_aadhaar_back_url: input.imageUrl } });
      if (step === 'license') await upsertSession(phone, { data: { kyc_license_url: input.imageUrl } });
      await sendD(phone, tpl.kycReceived(lang), state);
    } else if (text !== 'skip_kyc') {
      return sendD(phone, tpl.needImage(lang), state);
    }

    if (step === 'front') {
      await upsertSession(phone, { state: 'awaiting_kyc_aadhaar_back' });
      return sendD(phone, tpl.kycPrompt(lang, 'back'), 'awaiting_kyc_aadhaar_back');
    }
    if (step === 'back') {
      await upsertSession(phone, { state: 'awaiting_kyc_license' });
      return sendD(phone, tpl.kycPrompt(lang, 'license'), 'awaiting_kyc_license');
    }
    if (step === 'license') {
      await upsertSession(phone, { state: 'awaiting_kyc_selfie' });
      return sendD(phone, tpl.kycPrompt(lang, 'selfie'), 'awaiting_kyc_selfie');
    }
    // selfie step finished - persist everything collected
    const fresh = await (async () => {
      const { getSession: gs } = await import('../store');
      return (await gs(phone)) as Session;
    })();
    const d = fresh?.data ?? {};
    // Only write the steps that produced an image. A skipped step must not
    // erase a document the office uploaded while the driver was in the flow.
    const patch: Record<string, unknown> = { approval_status: 'pending' };
    if (d.kyc_aadhaar_front_url) patch.kyc_aadhaar_url = d.kyc_aadhaar_front_url;
    if (d.kyc_aadhaar_back_url) patch.kyc_aadhaar_back_url = d.kyc_aadhaar_back_url;
    if (d.kyc_license_url) patch.kyc_license_url = d.kyc_license_url;
    if (input.imageUrl) patch.kyc_selfie_url = input.imageUrl;
    await supabaseAdmin.from('drivers').update(patch).eq('id', driver.id);
    await resetSession(phone, { state: 'idle', role: 'driver' });
    await sendD(phone, tpl.kycSubmitted(lang), 'idle');
    return sendD(phone, tpl.pendingApproval(lang), 'idle');
  }

  // ── Gate: approval only ─────────────────────────────────────────────
  // Subscription is recorded for the office's renewal tracking, but it does
  // not gate leads at launch: every approved driver can quote and be assigned.
  const gated = driver.approval_status !== 'approved';

  if (gated && state !== 'awaiting_language') {
    return sendD(phone, tpl.pendingApproval(lang), 'idle');
  }

  // ── Stale active-trip state ─────────────────────────────────────────
  // The ride is over but the driver's session still points at a trip that is
  // no longer active (e.g. the rider disputed it, so it left their lookup).
  // Without this, the "awaiting_ride_otp"/"ride_in_progress" branches below
  // have no trip to act on and the driver is stuck sending DONE forever.
  const TRIP_STATES = [
    'trip_assigned',
    'en_route',
    'awaiting_ride_otp',
    'ride_in_progress',
  ];
  if (TRIP_STATES.includes(state) && !(await getActiveTripForDriver(driver.id))) {
    await resetSession(phone, { state: 'idle', role: 'driver' });
    return sendD(phone, tpl.driverHelp(lang), 'idle');
  }

  // ── Active trip states ──────────────────────────────────────────────
  if (state === 'awaiting_quote_amount') {
    const amount = parseAmount(text);
    if (amount === null) return sendD(phone, tpl.quoteInvalid(lang), state);
    const tripId = data.pending_trip_id as string;
    const trip = await getTrip(tripId);
    if (!trip || trip.status !== 'open' || quoteWindowClosed(trip)) {
      await resetSession(phone, { state: 'idle', role: 'driver' });
      return sendD(phone, tripUnavailable(trip, lang), 'idle');
    }
    return submitQuote(phone, driver.id, trip, amount, lang);
  }

  if (state === 'awaiting_ride_otp') {
    const trip = await getActiveTripForDriver(driver.id);
    if (!trip) return sendD(phone, tpl.driverHelp(lang), 'idle');
    // A driver who cannot reach the rider must be able to get out, not just
    // send the code forever (UX-063).
    if (text === 'cancel' || text.startsWith('cancel_trip_')) {
      await upsertSession(phone, { state: 'awaiting_cancel_confirm' });
      return sendD(phone, tpl.cancelConfirm(lang), 'awaiting_cancel_confirm', trip.id);
    }
    return handleRideOtp(phone, driver, lang, text, trip, data);
  }

  if (state === 'ride_in_progress') {
    const trip = await getActiveTripForDriver(driver.id);
    if (!trip) return sendD(phone, tpl.driverHelp(lang), 'idle');
    if (text.toUpperCase() === 'DONE' || text === 'ಆಯಿತು' || text === 'trip_done') {
      // The ride is over for the driver the moment he says so: `done_at` takes
      // him out of every active-trip lookup, so he is free for new leads. The
      // trip itself stays `in_progress` until the rider confirms (→ completed)
      // or a No / the 24h silence turns it into `disputed`; the rider stays
      // blocked meanwhile.
      // If the write fails, do not tell the rider it ended or free the driver -
      // re-prompt DONE so he can retry.
      if (!(await updateTrip(trip.id, { done_at: new Date().toISOString() }))) {
        return sendD(phone, tpl.askDone(lang), 'ride_in_progress', trip.id);
      }
      recordEvent('done_marked', { actorRole: 'driver', actorId: driver.id, tripId: trip.id });

      const rider = await getRiderById(trip.rider_id);

      // Drop his session out of the trip states so new leads reach him
      // immediately. No rating of the rider: nothing reads a rider's rating.
      await resetSession(phone, { state: 'idle', role: 'driver' });
      await sendD(phone, tpl.driverComplete(lang, trip.quoted_amount_paise), 'idle', trip.id);

      // Tell the rider the ride ended; the completion prompt carries both the
      // rating path (Yes) and the dispute path (No).
      if (rider) {
        const rLang = langOf(rider.preferred_language);
        await send(rider.phone, 'rider', tpl.completionConfirm(rLang, driver.name ?? 'Driver', trip.quoted_amount_paise), {
          sessionState: 'awaiting_completion_confirm',
          tripId: trip.id,
        });
        await upsertSession(rider.phone, {
          state: 'awaiting_completion_confirm',
          role: 'rider',
          current_trip_id: trip.id,
          data: { pending_trip_id: trip.id },
        });
      }
      return;
    }
    return sendD(phone, tpl.askDone(lang), state, trip.id);
  }

  if (state === 'awaiting_cancel_confirm') {
    const trip = await getActiveTripForDriver(driver.id);
    if (text === 'cancel_yes' && trip) {
      // The cancel is final first, exactly like the rider's (D-017): a driver
      // who wants out is not held hostage by a reason list. The reason is an
      // optional follow-up that only annotates the reopened trip.
      await finalizeDriverCancel(phone, driver.id, trip.id, null, null, lang);
      await upsertSession(phone, { state: 'awaiting_cancel_reason', data: { cancel_trip_id: trip.id } });
      return sendD(phone, tpl.cancelReasonList(lang, 'driver'), 'awaiting_cancel_reason', trip.id);
    }
    if (text === 'cancel_no' && trip) {
      await upsertSession(phone, { state: 'trip_assigned' });
      return askRiderCode(phone, lang, 'trip_assigned', trip);
    }
    return sendD(phone, tpl.cancelConfirm(lang), state, trip?.id ?? null);
  }

  if (state === 'awaiting_cancel_reason') {
    // The trip is already cancelled and reopened by now - this only records
    // why. Any other message drops the prompt and is handled normally.
    const tripId = (data.cancel_trip_id as string | undefined) ?? null;
    const label = DRIVER_CANCEL_REASONS[text];
    if (label && tripId) {
      await updateTrip(tripId, { cancel_reason: label });
      recordEvent('cancelled', {
        actorRole: 'driver',
        actorId: driver.id,
        tripId,
        properties: { reason_id: text, reason: label, stage: 'driver_cancel_reason' },
      });
    }
    await upsertSession(phone, { state: 'idle' });
  }

  if (state === 'awaiting_language') {
    // Must persist the choice, not just acknowledge it - drivers have a
    // preferred_language column and every lead is rendered in it.
    if (text === 'lang_kannada' || text === 'lang_english') {
      const chosen = text === 'lang_kannada' ? 'kannada' : 'english';
      await supabaseAdmin.from('drivers').update({ preferred_language: chosen }).eq('id', driver.id);
      await resetSession(phone, { state: 'idle', role: 'driver' });
      return sendD(phone, tpl.text(t('language_set', chosen as Lang)), 'idle');
    }
    return sendD(phone, tpl.languageMenu(lang), 'awaiting_language');
  }

  // ── Idle / trip_assigned: priority order ────────────────────────────
  const activeTrip = await getActiveTripForDriver(driver.id);
  if (activeTrip) {
    // "I am on the way" - tells the rider someone is actually moving.
    if (text === 'start_trip' || text === 'started') {
      if (activeTrip.status === 'assigned') {
        await recordEvent('pickup_started', {
          actorRole: 'driver',
          actorId: driver.id,
          tripId: activeTrip.id,
        });
        // Stops the no-show nudge: the rider can see the auto is moving.
        await updateTrip(activeTrip.id, { driver_on_way_at: new Date().toISOString() });
        const rider = await getRiderById(activeTrip.rider_id);
        if (rider) {
          await send(
            rider.phone,
            'rider',
            tpl.riderEnRoute(langOf(rider.preferred_language), driver.name ?? 'Driver', driver.vehicle_no ?? '-'),
            { tripId: activeTrip.id },
          );
        }
        await upsertSession(phone, { state: 'en_route' });
        return sendD(phone, tpl.askArrived(lang, activeTrip.id), 'en_route', activeTrip.id);
      }
      return askRiderCode(phone, lang, state, activeTrip);
    }

    if (text.startsWith('arrived_') || text === 'arrived') {
      // No separate arrived step: entering the rider's code is the arrival.
      // This just asks for it - and repeats the code to the rider, who may have
      // lost the assignment message.
      // Typing "arrived" before tapping On the way is tolerated, but the rider
      // must still hear that the auto started - otherwise they get the arrival
      // notice without ever being told it was coming.
      // Only when the start was never announced: tapping arrived after "I am
      // on the way" must not repeat the rider's notice (UX-041).
      if (activeTrip.status === 'assigned' && !activeTrip.driver_on_way_at) {
        await recordEvent('pickup_started', {
          actorRole: 'driver',
          actorId: driver.id,
          tripId: activeTrip.id,
        });
        await updateTrip(activeTrip.id, { driver_on_way_at: new Date().toISOString() });
        const rider = await getRiderById(activeTrip.rider_id);
        if (rider) {
          await send(
            rider.phone,
            'rider',
            tpl.riderEnRoute(
              langOf(rider.preferred_language),
              driver.name ?? 'Driver',
              driver.vehicle_no ?? '-',
            ),
            { tripId: activeTrip.id },
          );
        }
      }
      await upsertSession(phone, { state: 'awaiting_ride_otp' });
      const rider = await getRiderById(activeTrip.rider_id);
      if (rider && activeTrip.code_4digit) {
        await send(
          rider.phone,
          'rider',
          tpl.text(
            t('driver_arrived_code', langOf(rider.preferred_language), {
              name: driver.name ?? 'Driver',
              code: activeTrip.code_4digit,
            }),
          ),
          { tripId: activeTrip.id },
        );
      }
      return askRiderCode(phone, lang, 'awaiting_ride_otp', activeTrip);
    }
    if (text === 'cancel' || text.startsWith('cancel_trip_')) {
      await upsertSession(phone, { state: 'awaiting_cancel_confirm' });
      return sendD(phone, tpl.cancelConfirm(lang), 'awaiting_cancel_confirm', activeTrip.id);
    }
    // The code is the arrival: a driver who already has it from the rider can
    // enter it without tapping through On the way (UX-069).
    if (activeTrip.status === 'assigned' && OTP_RE.test(text)) {
      await upsertSession(phone, { state: 'awaiting_ride_otp' });
      return handleRideOtp(phone, driver, lang, text, activeTrip, data);
    }
    if (activeTrip.status === 'assigned') {
      const heading = (await getSession(phone))?.state === 'en_route';
      return heading
        ? sendD(phone, tpl.askArrived(lang, activeTrip.id), 'en_route', activeTrip.id)
        : sendD(phone, tpl.askStart(lang, activeTrip.id), 'trip_assigned', activeTrip.id);
    }
    return sendD(phone, tpl.askDone(lang), 'ride_in_progress', activeTrip.id);
  }

  if (text.startsWith('quote_')) {
    const tripId = text.slice('quote_'.length);
    const trip = await getTrip(tripId);
    if (!trip || trip.status !== 'open' || quoteWindowClosed(trip)) {
      return sendD(phone, tripUnavailable(trip, lang), 'idle');
    }
    await upsertSession(phone, { state: 'awaiting_quote_amount', data: { pending_trip_id: tripId } });
    return sendD(phone, tpl.quotePrompt(lang), 'awaiting_quote_amount', tripId);
  }

  const amount = parseAmount(text);
  if (amount !== null) {
    const openTrips = await openDispatchedTrips(driver.id);
    if (openTrips.length === 0) return sendD(phone, tpl.driverHelp(lang), 'idle');
    // A bare number is only unambiguous with exactly one open trip. With
    // several, each lead has its own Quote button - never guess which trip.
    if (openTrips.length === 1) {
      return submitQuote(phone, driver.id, openTrips[0], amount, lang);
    }
    return sendD(phone, tpl.text(t('quote_tap_button', lang)), 'idle');
  }

  // Case-insensitive, matching the rider flow: a driver who typed "Language"
  // or "LANGUAGE" was falling through to the catch-all below.
  const lower = text.toLowerCase();
  if (lower === 'language' || text === 'ಭಾಷೆ') {
    await upsertSession(phone, { state: 'awaiting_language' });
    return sendD(phone, tpl.languageMenu(lang), 'awaiting_language');
  }

  const open = await openDispatchedTrips(driver.id);

  // A greeting, or anything unrecognised, shows the menu - never the old
  // "reply with a number to quote" text, which a driver with no trips cannot act on.
  return sendD(phone, tpl.driverMenu(lang, open.length), 'idle');
}

// ── helpers ─────────────────────────────────────────────────────────────

async function openDispatchedTrips(driverId: string): Promise<Trip[]> {
  const { data } = await supabaseAdmin
    .from('lead_dispatches')
    .select('trip_id')
    .eq('driver_id', driverId);
  const ids = ((data ?? []) as Array<{ trip_id: string }>).map((r) => r.trip_id);
  if (ids.length === 0) return [];
  const { data: trips } = await supabaseAdmin
    .from('trips')
    .select('*')
    .in('id', ids)
    .eq('status', 'open');
  return ((trips ?? []) as Trip[])
    .filter((tr) => !quoteWindowClosed(tr))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}


/**
 * The right "this trip is gone" message. A trip nobody took is not the same
 * as one another driver won, and telling a driver "it was taken" when it
 * simply expired is confusing.
 */
function tripUnavailable(trip: Trip | null, lang: Lang): OutMessage {
  if (!trip) return tpl.tripTaken(lang);
  if (trip.status === 'expired' || trip.status === 'cancelled') return tpl.tripExpired(lang);
  if (trip.status === 'open' && quoteWindowClosed(trip)) return tpl.tripExpired(lang);
  return tpl.tripTaken(lang);
}


const DRIVER_CANCEL_REASONS: Record<string, string> = {
  creason_unreachable: 'Rider not answering',
  creason_too_far: 'Too far',
  creason_vehicle_problem: 'Vehicle problem',
  creason_not_available: 'Not available now',
};

/**
 * A driver dropping out reopens the trip AND re-notifies drivers. Without the
 * re-dispatch the rider waits out the whole quote window with nobody alerted.
 */
async function finalizeDriverCancel(
  phone: string,
  driverId: string,
  tripId: string,
  reasonLabel: string | null,
  reasonId: string | null,
  lang: Lang,
): Promise<void> {
  const settings = await getSettings();
  await updateTrip(tripId, {
    ...RIDE_RUN_RESET,
    status: 'open',
    leads_dispatched: false,
    // Why the driver dropped out - kept even though the trip is reopened.
    ...(reasonLabel ? { cancel_reason: reasonLabel } : {}),
    quote_window_closes_at: new Date(
      Date.now() + settings.quote_window_minutes * 60_000,
    ).toISOString(),
  });
  await supabaseAdmin.from('quotes').update({ status: 'lapsed' }).eq('trip_id', tripId);
  await supabaseAdmin.from('trip_otps').delete().eq('trip_id', tripId);
  // A reopened trip starts a fresh dispatch: forget who was offered before, or
  // staged dispatch would find everyone already notified and expire it.
  await supabaseAdmin.from('lead_dispatches').delete().eq('trip_id', tripId);

  recordEvent('cancelled', {
    actorRole: 'driver',
    actorId: driverId,
    tripId,
    properties: {
      reopened: true,
      ...(reasonId ? { reason_id: reasonId, reason: reasonLabel } : {}),
      stage: 'driver_cancelled',
    },
  });

  const trip = await getTrip(tripId);
  if (trip) {
    const reopened: Trip = { ...trip, status: 'open', leads_dispatched: false };
    // Never offer the trip back to the driver who just dropped it: he cancelled
    // for a reason (vehicle, distance) and asking him to quote again is noise.
    const { notified, failed } = await dispatchLeads(reopened, { excludeDriverIds: [driverId] });
    if (notified === 0) {
      // A send failure is ours, not "no autos here": leave the trip open so its
      // window closes it with an accurate message.
      if (failed === 0) await noCoverExpire(reopened);
    } else {
      const rider = await getRiderById(trip.rider_id);
      if (rider) {
        await send(
          rider.phone,
          'rider',
          tpl.driverDroppedOut(langOf(rider.preferred_language), tripId),
          { tripId },
        );
        await upsertSession(rider.phone, {
          state: 'collecting_quotes',
          role: 'rider',
          current_trip_id: tripId,
          data: { pending_trip_id: tripId },
        });
      }
    }
  }

  await resetSession(phone, { state: 'idle', role: 'driver' });
  await sendD(phone, tpl.driverCancelled(lang), 'idle');
}


/** The code prompt, with the rider's number when we have it (UX-040). */
async function askRiderCode(phone: string, lang: Lang, state: string, trip: Trip): Promise<void> {
  const rider = await getRiderById(trip.rider_id);
  await sendD(phone, tpl.askOtp(lang, rider?.phone, trip.id), state, trip.id);
}

/**
 * The rider's code, from any state where the driver already has it. The code
 * is the arrival, so entering it right after accepting starts the ride instead
 * of only showing the start prompt (UX-069).
 */
async function handleRideOtp(
  phone: string,
  driver: Driver,
  lang: Lang,
  text: string,
  trip: Trip,
  data: Record<string, unknown>,
): Promise<void> {
  const state = 'awaiting_ride_otp';
  // Locked: stays locked for every message until the office resets the
  // session. Resetting here would hand a fresh ten guesses to anyone who
  // sends "arrived" again.
  const priorAttempts = (data.otp_attempts as number) ?? 0;
  if (priorAttempts >= OTP_MAX_ATTEMPTS) {
    return sendD(phone, tpl.otpBlocked(lang, (await getSettings()).helpline), state, trip.id);
  }
  const m = OTP_RE.exec(text);
  if (!m) return askRiderCode(phone, lang, state, trip);
  const { data: otp } = await supabaseAdmin
    .from('trip_otps')
    .select('code')
    .eq('trip_id', trip.id)
    .maybeSingle();
  // Fall back to the code kept on the trip so a missing/cron-deleted row can
  // never make the driver's correct code look wrong.
  const expected = (otp as { code: string } | null)?.code ?? trip.code_4digit;
  const attempts = priorAttempts + 1;
  if (expected !== m[1]) {
    await upsertSession(phone, { data: { otp_attempts: attempts } });
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await onOtpLockout(trip, driver);
      return sendD(phone, tpl.otpBlocked(lang, (await getSettings()).helpline), state, trip.id);
    }
    return sendD(phone, tpl.otpWrong(lang), state, trip.id);
  }
  // The code is the arrival: entering it starts the ride, so there is no
  // separate "arrived" status to move through first.
  await updateTrip(trip.id, {
    status: 'in_progress',
    arrived_at: trip.arrived_at ?? new Date().toISOString(),
    started_at: new Date().toISOString(),
  });
  recordEvent('otp_verified', { actorRole: 'driver', actorId: driver.id, tripId: trip.id });
  await upsertSession(phone, { state: 'ride_in_progress', data: { otp_attempts: 0 } });
  // Onward to the drop once the rider is aboard.
  await sendNavigation(phone, lang, 'drop', trip);
  const rider = await getRiderById(trip.rider_id);
  if (rider) {
    await send(rider.phone, 'rider', tpl.tripStarted(langOf(rider.preferred_language)), {
      tripId: trip.id,
    });
    await upsertSession(rider.phone, { state: 'ride_in_progress' });
  }
  return sendD(phone, tpl.otpOk(lang, await dropLabelFor(trip, lang)), 'ride_in_progress', trip.id);
}

/** A separate message: a URL button cannot share a message with reply buttons. */
async function sendNavigation(
  phone: string,
  lang: Lang,
  kind: 'pickup' | 'drop',
  trip: Trip,
): Promise<void> {
  const lat = kind === 'pickup' ? trip.pickup_lat : trip.drop_lat;
  const lng = kind === 'pickup' ? trip.pickup_lng : trip.drop_lng;
  if (typeof lat !== 'number' || typeof lng !== 'number') return;
  await sendD(phone, tpl.navigateTo(lang, kind, lat, lng), 'idle', trip.id);
}

async function submitQuote(
  phone: string,
  driverId: string,
  trip: Trip,
  amountPaise: number,
  lang: Lang,
): Promise<void> {
  const { data: existing } = await supabaseAdmin
    .from('quotes')
    .select('id, amount_paise, status')
    .eq('trip_id', trip.id)
    .eq('driver_id', driverId)
    .maybeSingle();
  // A quote that is still live blocks a second one. A lapsed or withdrawn quote
  // is void (the trip was reopened, or the driver took another ride), so the
  // driver may price the trip again on the same row.
  const live = existing && !['lapsed', 'withdrawn'].includes((existing as { status: string }).status);
  if (live) {
    await resetSession(phone, { state: 'idle', role: 'driver' });
    return sendD(phone, tpl.alreadyQuoted(lang, (existing as { amount_paise: number }).amount_paise), 'idle');
  }

  if (quoteWindowClosed(trip) || trip.status !== 'open') {
    await resetSession(phone, { state: 'idle', role: 'driver' });
    return sendD(phone, tripUnavailable(trip, lang), 'idle');
  }

  if (existing) {
    await supabaseAdmin
      .from('quotes')
      .update({ amount_paise: amountPaise, status: 'pending' })
      .eq('id', (existing as { id: string }).id);
  } else {
    await supabaseAdmin.from('quotes').insert({
      id: uuid(),
      trip_id: trip.id,
      driver_id: driverId,
      amount_paise: amountPaise,
      status: 'pending',
    });
  }

  const patch: Record<string, unknown> = {};
  if (!trip.first_quote_at) patch.first_quote_at = new Date().toISOString();
  if (Object.keys(patch).length) await updateTrip(trip.id, patch);

  recordEvent('quote_received', {
    actorRole: 'driver',
    actorId: driverId,
    tripId: trip.id,
    properties: { amount_paise: amountPaise },
  });

  await sendRiderQuoteList(trip);

  await resetSession(phone, { state: 'idle', role: 'driver' });
  await sendD(phone, tpl.quoteSent(lang, amountPaise), 'idle');
}
