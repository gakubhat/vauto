import { v4 as uuid } from 'uuid';
import { isStrongMatch, matchPlaces } from '../../lib/match-places';
import { nearestPlace } from '../../lib/places';
import { supabaseAdmin } from '../../supabase/client';
import { recordEvent } from '../../lib/events';
import { estimateRoadKm } from '../../lib/geo';
import { resolveAddress } from '../../lib/geocode';
import { send } from '../../lib/send';
import { recordRating } from '../../lib/ratings';
import { closeQuoteWindow, dispatchLeads, noCoverExpire, placeLabel, quoteWindowClosed, reopenTrip, sendRiderQuoteList } from '../../lib/matching';
import { openHelpRequest } from '../../lib/help';
import { handleHelpRequest, isHelpRequest } from '../../lib/help-command';
import { langOf, t, type Lang } from '../../whatsapp/i18n';
import * as tpl from '../../whatsapp/templates';
import { istInstant, needsEarlyNotice, nextSlots, slotsForDay, type LeadPlan, type Ymd } from '../../lib/schedule';
import {
  ensureRider,
  getActiveTripForRider,
  getDriverById,
  getRiderById,
  getSettings,
  getTrip,
  areaAtPoint,
  getArea,
  listAreas,
  listLandmarks,
  listLocalities,
  recentPlaceIds,
  recordTownInterest,
  updateTrip,
  updateTripWhile,
  type Landmark,
  type Locality,
  type Rider,
  type ServiceArea,
  type Trip,
} from '../queries';
import { getSession, resetSession, upsertSession, type Session } from '../store';

export interface RiderInput {
  text?: string;
  location?: { lat: number; lng: number; name?: string; address?: string };
  /** The name WhatsApp reports for the sender's profile, if any. */
  profileName?: string;
}

async function sendR(
  phone: string,
  msg: Parameters<typeof send>[2],
  state: string,
  tripId?: string | null,
): Promise<void> {
  await send(phone, 'rider', msg, { sessionState: state, tripId: tripId ?? null });
}

/** Friendly, translated trip status - never the raw database enum. */
function statusWord(status: string, lang: Lang): string {
  return t(`trip_status_${status}`, lang);
}

/**
 * The pickup code, repeated while an auto is assigned but the ride has not
 * started - so a rider who lost the assignment message still has it.
 */
function pickupCodeLine(trip: Trip, lang: Lang): string {
  if (trip.status !== 'assigned' && trip.status !== 'arrived') return '';
  if (!trip.code_4digit) return '';
  return t('trip_status_code', lang, { code: trip.code_4digit });
}

/** After a completed ride: the optional rating, and nothing else. The drop
 *  location was already taken at booking, so it is never asked for again. */
async function afterCompletion(phone: string, tripId: string, lang: Lang): Promise<void> {
  const trip = await getTrip(tripId);
  const driver = trip?.driver_id ? await getDriverById(trip.driver_id) : null;
  await upsertSession(phone, { state: 'awaiting_rating' });
  return sendR(phone, tpl.rateList(lang, driver?.name ?? 'Driver'), 'awaiting_rating', tripId);
}

/** `slot_20261003_15` / `hour_20261003_15` -> the IST date part. */
function ymdFromMatch(m: RegExpExecArray): Ymd {
  return { y: Number(m[1]), mo: Number(m[2]) - 1, d: Number(m[3]) };
}

/** The lead-time / quiet-window plan from current settings. */
async function leadPlan(): Promise<LeadPlan> {
  const s = await getSettings();
  return {
    leadHours: s.scheduled_lead_hours,
    quietStart: s.quiet_hours_start,
    quietEnd: s.quiet_hours_end,
    eveningHour: s.evening_dispatch_hour,
  };
}




/**
 * "hi" and friends are advertised as the universal way in, so during the
 * booking steps (never during a live trip) a greeting drops what was half-built
 * and shows the menu again.
 */
const GREETING_RE = /^(hi|hello|hey|ನಮಸ್ಕಾರ|ಹಾಯ್|ನಮಸ್ತೆ)$/i;
const BOOKING_STATES = new Set([
  'awaiting_pickup_location',
  'awaiting_drop_location',
  'awaiting_trip_confirm',
  'awaiting_schedule_slot',
  'awaiting_schedule_time',
]);

const RIDER_CANCEL_REASONS: Record<string, string> = {
  creason_got_another_auto: 'Got another auto',
  creason_changed_mind: 'Changed my mind',
  creason_long_wait: 'Waiting too long',
  creason_mistake: 'Booked by mistake',
};

/**
 * Cancel the trip now. The reason is asked afterwards and never gates it: a
 * rider who booked by mistake must not have to answer questions first, and
 * ignoring the prompt just leaves the trip cancelled.
 */
async function finalizeRiderCancel(
  phone: string,
  riderId: string,
  tripId: string,
  lang: Lang,
): Promise<void> {
  await updateTrip(tripId, {
    status: 'cancelled',
    cancelled_at: new Date().toISOString(),
    cancelled_by: 'rider',
  });
  recordEvent('cancelled', {
    actorRole: 'rider',
    actorId: riderId,
    tripId,
    properties: { stage: 'rider_cancelled' },
  });
  const trip = await getTrip(tripId);
  if (trip?.driver_id) {
    const driver = await getDriverById(trip.driver_id);
    if (driver) {
      await send(driver.phone, 'driver', tpl.text(t('rider_cancelled', lang)), { tripId });
      // The trip is gone, so the driver must not stay half-way through it
      // (typically `awaiting_ride_otp`). Otherwise his next message lands in a
      // state whose trip no longer exists.
      await resetSession(driver.phone, { state: 'idle', role: 'driver' });
    }
  }

  // The optional reason leads: its prompt says the trip is cancelled, so it is
  // the confirmation. The menu follows once it is answered or ignored. Sending
  // the "book again" card first made the reason look like a second, unrelated
  // flow.
  await upsertSession(phone, { state: 'awaiting_cancel_reason', role: 'rider', data: { pending_trip_id: tripId } });
  await sendR(phone, tpl.cancelReasonList(lang, 'rider'), 'awaiting_cancel_reason', tripId);
}

async function createTrip(
  riderId: string,
  session: Session,
  pickupAt: Date | null,
): Promise<Trip | null> {
  const settings = await getSettings();
  const d = session.data;
  const pickupLat = (d.pickup_lat as number | null) ?? null;
  const pickupLng = (d.pickup_lng as number | null) ?? null;
  const dropLat = (d.drop_lat as number | null) ?? null;
  const dropLng = (d.drop_lng as number | null) ?? null;

  let distance: number | null = null;
  if (
    typeof pickupLat === 'number' &&
    typeof pickupLng === 'number' &&
    typeof dropLat === 'number' &&
    typeof dropLng === 'number'
  ) {
    distance = estimateRoadKm({ lat: pickupLat, lng: pickupLng }, { lat: dropLat, lng: dropLng });
  }

  const closesAt = pickupAt
    ? pickupAt.toISOString()
    : new Date(Date.now() + settings.quote_window_minutes * 60_000).toISOString();

  const rider = await getRiderById(riderId);
  const row = {
    id: uuid(),
    rider_id: riderId,
    area_id: rider?.area_id ?? null,  // the town at booking: matching filters on it
    status: 'open',
    pickup_lat: pickupLat,
    pickup_lng: pickupLng,
    pickup_text: (d.pickup_text as string | null) ?? null,
    pickup_landmark_id: (d.pickup_landmark_id as string | null) ?? null,
    pickup_locality_id: (d.pickup_locality_id as string | null) ?? null,
    drop_landmark_id: (d.drop_landmark_id as string | null) ?? null,
    drop_locality_id: (d.drop_locality_id as string | null) ?? null,
    drop_lat: dropLat,
    drop_lng: dropLng,
    drop_text: (d.drop_text as string | null) ?? null,
    distance_km: distance,
    pickup_at: pickupAt ? pickupAt.toISOString() : null,
    quote_window_closes_at: closesAt,
  };
  const { error } = await supabaseAdmin.from('trips').insert(row);
  if (error) {
    // Usually one_active_trip_per_rider: a second booking while one is live.
    console.error('[TRIP INSERT ERROR]', error.message);
    return null;
  }
  return getTrip(row.id);
}

export async function handleRiderMessage(phone: string, input: RiderInput): Promise<void> {
  const rider = await ensureRider(phone);
  const session = (await getSession(phone)) as Session;
  const lang: Lang = langOf(rider.preferred_language);
  const text = (input.text ?? '').trim();
  const state = session?.state ?? 'idle';
  const data = session?.data ?? {};

  // ── Help, from anywhere ─────────────────────────────────────────────
  // Before every state branch on purpose: a rider stuck mid-trip with an auto
  // that never arrived is exactly who needs the office, and every active state
  // below has its own handler that would otherwise swallow this.
  if (isHelpRequest(text)) {
    const reply = await handleHelpRequest(
      phone,
      'rider',
      lang,
      (data.pending_trip_id as string | undefined) ?? null,
      rider.name,
    );
    return sendR(phone, reply, state, (data.pending_trip_id as string | undefined) ?? null);
  }

  // A greeting is the advertised way back to the menu. Only the booking steps
  // obey it - a live trip keeps its status answer, and signup keeps its input.
  if (BOOKING_STATES.has(state) && GREETING_RE.test(text)) {
    await resetSession(phone, { state: 'idle', role: 'rider' });
    return sendR(phone, tpl.riderMenu(lang), 'idle');
  }

  // ── Signup ──────────────────────────────────────────────────────────
  if (state === 'awaiting_name') {
    // From the More menu a name is an edit: save it and return to the menu,
    // not into the signup town question.
    const saveName = (name: string): Promise<void> =>
      data.name_from_menu
        ? saveNameFromMenu(phone, rider, lang, name)
        : saveRiderName(phone, rider, lang, name);
    // WhatsApp already knows a display name, so offer it before asking anyone
    // to type. It is only a suggestion: the rider confirms or changes it, and
    // a typed name always wins. Kept for sessions that were mid-signup before
    // D-046 (signup no longer enters this state).
    const waName =
      (input.profileName ?? '').trim() ||
      (typeof data.wa_name === 'string' ? data.wa_name : '');
    if (text === 'name_yes') {
      if (waName) return saveName(waName);
      return sendR(phone, tpl.askName(lang), 'awaiting_name');
    }
    if (text === 'name_change') {
      await upsertSession(phone, { data: { name_prompt_done: true } });
      return sendR(phone, tpl.askName(lang), 'awaiting_name');
    }
    if (waName && !data.name_prompt_done) {
      await upsertSession(phone, { data: { wa_name: waName, name_prompt_done: true } });
      return sendR(phone, tpl.confirmName(lang, waName), 'awaiting_name');
    }
    if (!text) return sendR(phone, tpl.askName(lang), 'awaiting_name');
    return saveName(text);
  }

  if (state === 'awaiting_city') {
    return handleCityChoice(phone, rider.id, lang, text, 'awaiting_city');
  }

  if (state === 'awaiting_town_name') {
    // The interest row already exists; this only enriches it for planning, and
    // typed text is never used for routing.
    if (text && text !== 'skip_town_name') {
      await recordTownInterest({ riderId: rider.id, townText: text.slice(0, 120) });
    }
    await resetSession(phone, { state: 'idle', role: 'rider' });
    return sendR(phone, tpl.text(t('not_listed_thanks', lang)), 'idle');
  }

  // ── Booking: pickup and drop ────────────────────────────────────────
  if (state === 'awaiting_pickup_location') {
    if (text === 'cancel_booking' || text.toLowerCase() === 'cancel') {
      await resetSession(phone, { state: 'idle', role: 'rider' });
      return sendR(phone, tpl.riderMenu(lang), 'idle');
    }
    // A place is a tappable row the office already gave coordinates.
    if (text.startsWith('landmark_')) {
      return pickPlace(phone, rider, lang, data, 'pickup', text.slice('landmark_'.length));
    }
    if (isSuggestReply(text)) return resolveTypedMatch(phone, rider, lang, data, 'pickup', text);
    if (await pickerNav(phone, rider, lang, data, 'pickup', text)) return;
    if (text === 'share_my_location') {
      return sendR(phone, tpl.askPickup(lang), 'awaiting_pickup_location');
    }
    // Pickup must be a real location: matching runs on coordinates, so a typed
    // name would leave the rider invisible to every driver in range.
    if (!input.location) {
      // A typed name that matches a saved place is offered, never replaced.
      if (await offerTypedMatch(phone, rider, lang, data, 'pickup', text)) return;
      // Typed instead of tapping: say why, then put the place list back. The
      // rider can still pick a saved place without starting over.
      await sendR(phone, tpl.needLocation(lang), 'awaiting_pickup_location');
      if (await hasPickerRows(rider)) return sendPickupPicker(phone, rider, lang, data);
      // Nothing to list: keep the explicit way out.
      return sendR(phone, tpl.pickupOptions(lang), 'awaiting_pickup_location');
    }
    // A shared pin must fall in the rider's town: a pickup no driver there can
    // reach would surface as a false "No autos cover this area".
    const check = await checkPickupArea(rider, input.location.lat, input.location.lng, lang);
    if (check === 'outside') return sendPickupPicker(phone, rider, lang, data);
    if (check === 'switch_prompt') return; // the prompt is already sent
    return setPickupFromCoords(
      phone,
      rider,
      lang,
      input.location.lat,
      input.location.lng,
      undefined,
      input.location,
    );
  }

  if (state === 'awaiting_city_switch') {
    const pending = data.pending_pin as { lat: number; lng: number } | undefined;
    if (text === 'switch_city_yes' && pending) {
      await supabaseAdmin.from('riders').update({ area_id: data.switch_area_id as string }).eq('id', rider.id);
      // Continue with the pin they already shared, now that it is in their town.
      return setPickupFromCoords(phone, rider, lang, pending.lat, pending.lng);
    }
    // Stay, or anything else: back to the pickup choices for their current town.
    return sendPickupPicker(phone, rider, lang, data);
  }

  if (state === 'awaiting_drop_location') {
    // One-tap escape: a wrong pickup is usually noticed here.
    if (text === 'cancel_booking' || text.toLowerCase() === 'cancel') {
      await resetSession(phone, { state: 'idle', role: 'rider' });
      return sendR(phone, tpl.riderMenu(lang), 'idle');
    }
    if (text.startsWith('landmark_')) {
      return pickPlace(phone, rider, lang, data, 'drop', text.slice('landmark_'.length));
    }
    if (isSuggestReply(text)) return resolveTypedMatch(phone, rider, lang, data, 'drop', text);
    if (await pickerNav(phone, rider, lang, data, 'drop', text)) return;
    let patch: Record<string, unknown>;
    if (input.location) {
      const address = await resolveAddress(input.location.lat, input.location.lng, input.location);
      patch = {
        drop_landmark_id: null,
        drop_locality_id: null,
        drop_lat: input.location.lat,
        drop_lng: input.location.lng,
        ...(address ? { drop_text: address } : {}),
      };
    } else if (text) {
      if (await offerTypedMatch(phone, rider, lang, data, 'drop', text)) return;
      // Typed area name: no pin, so the lead carries the words and no distance.
      patch = {
        drop_landmark_id: null,
        drop_locality_id: null,
        drop_lat: null,
        drop_lng: null,
        drop_text: text,
      };
    } else {
      return sendDropPicker(phone, rider, lang, data);
    }
    const next = { ...data, ...patch };
    await upsertSession(phone, { state: 'awaiting_trip_confirm', data: next });
    return sendConfirmCard(phone, lang, next, (await getSettings()).scheduling_enabled);
  }

  // ── Confirm card ────────────────────────────────────────────────────
  if (state === 'awaiting_trip_confirm') {
    if (text === 'book_now') return createAndOpen(phone, rider.id, session, null);
    if (text === 'cancel_booking' || text.toLowerCase() === 'cancel') {
      await resetSession(phone, { state: 'idle', role: 'rider' });
      return sendR(phone, tpl.riderMenu(lang), 'idle');
    }
    if (text === 'schedule') {
      const settings = await getSettings();
      if (settings.scheduling_enabled) {
        const now = new Date();
        const plan = await leadPlan();
        await upsertSession(phone, { state: 'awaiting_schedule_slot' });
        return sendR(phone, tpl.scheduleSlot(lang, nextSlots(now, plan), now), 'awaiting_schedule_slot');
      }
      // Scheduling is hidden and must not be reachable: fall through to the
      // confirm card, which only offers Book now.
    }
    if (text === 'change_pickup') {
      return sendPickupPicker(phone, rider, lang, data);
    }
    if (text === 'change_drop') {
      return sendDropPicker(phone, rider, lang, data);
    }
    return sendConfirmCard(phone, lang, data, (await getSettings()).scheduling_enabled);
  }

  if (state === 'awaiting_schedule_slot') {
    if (!(await getSettings()).scheduling_enabled) {
      await upsertSession(phone, { state: 'awaiting_trip_confirm' });
      return sendConfirmCard(phone, lang, data, false);
    }
    const now = new Date();
    const plan = await leadPlan();
    const m = /^slot_(\d{4})(\d{2})(\d{2})_(\d{1,2})$/.exec(text);
    const slot = m
      ? slotsForDay(ymdFromMatch(m), now, plan).find((s) => s.start === Number(m[4]))
      : undefined;
    if (!slot) {
      // Unknown, aged out, or no longer serviceable - re-offer the list.
      return sendR(phone, tpl.scheduleSlot(lang, nextSlots(now, plan), now), 'awaiting_schedule_slot');
    }
    await upsertSession(phone, {
      state: 'awaiting_schedule_time',
      data: { schedule_ymd: slot.ymd, schedule_slot_start: slot.start },
    });
    return sendR(phone, tpl.scheduleHour(lang, slot.ymd, slot.hours, now), 'awaiting_schedule_time');
  }

  if (state === 'awaiting_schedule_time') {
    if (!(await getSettings()).scheduling_enabled) {
      await upsertSession(phone, { state: 'awaiting_trip_confirm' });
      return sendConfirmCard(phone, lang, data, false);
    }
    const now = new Date();
    const plan = await leadPlan();
    const m = /^hour_(\d{4})(\d{2})(\d{2})_(\d{1,2})$/.exec(text);
    const ymd = m ? ymdFromMatch(m) : null;
    const hour = m ? Number(m[4]) : -1;
    const start = hour - (hour % 3);
    // Re-derive the slot so a time that slipped past (or past the quiet cutoff)
    // is refused rather than booked.
    const slot = ymd ? slotsForDay(ymd, now, plan).find((s) => s.start === start) : undefined;
    if (!slot || !slot.hours.includes(hour)) {
      const stored = data.schedule_ymd as Ymd | undefined;
      const storedStart = data.schedule_slot_start as number | undefined;
      if (stored && typeof storedStart === 'number') {
        const current = slotsForDay(stored, now, plan).find((s) => s.start === storedStart);
        if (current) {
          return sendR(phone, tpl.scheduleHour(lang, stored, current.hours, now), 'awaiting_schedule_time');
        }
      }
      return sendR(phone, tpl.scheduleSlot(lang, nextSlots(now, plan), now), 'awaiting_schedule_slot');
    }
    await upsertSession(phone, { data: { schedule_hour: hour } });
    return createAndOpen(phone, rider.id, session, istInstant(ymd as Ymd, hour));
  }

  // ── Active trip states ──────────────────────────────────────────────
  if (state === 'collecting_quotes') {
    if (text.startsWith('accept_quote_')) {
      const quoteId = text.slice('accept_quote_'.length);
      const { acceptQuote } = await import('../../lib/matching');
      const res = await acceptQuote(quoteId);
      if (res.ok) {
        // pending_trip_id must survive the reset - status and cancel both
        // read it, and losing it silently breaks cancel after assignment.
        await resetSession(phone, {
          state: 'trip_assigned',
          role: 'rider',
          current_trip_id: res.tripId ?? null,
          data: { pending_trip_id: res.tripId ?? null },
        });
        return;
      }
      if (res.reason === 'conflict') {
        // The driver was won by another rider in the same instant. Say so, and
        // refresh the list - the taken driver's quote was withdrawn, so the
        // stale list must not keep showing him.
        await sendR(phone, tpl.driverTaken(lang), 'collecting_quotes');
        const tripId = data.pending_trip_id as string | undefined;
        const trip = tripId ? await getTrip(tripId) : null;
        if (trip) {
          if (await sendRiderQuoteList(trip)) return;
          if (!quoteWindowClosed(trip)) {
            return sendR(phone, tpl.findingAuto(lang, trip.id), 'collecting_quotes', trip.id);
          }
          // No other quotes and the window has closed: expire with Try again.
          await closeQuoteWindow(trip);
          return;
        }
      }
      return sendR(phone, tpl.text(t('trip_taken', lang)), 'collecting_quotes');
    }
    if (text === 'cancel' || text.startsWith('cancel_trip_')) {
      await upsertSession(phone, { state: 'awaiting_cancel_confirm' });
      return sendR(phone, tpl.cancelConfirm(lang), 'awaiting_cancel_confirm');
    }
    const tripId = data.pending_trip_id as string | undefined;
    if (tripId) {
      const trip = await getTrip(tripId);
      if (trip) {
        // The rider asked again, so give them the full deadline on the new list.
        const sent = await sendRiderQuoteList(trip, { extendDeadline: true });
        if (sent) return;
        return sendR(phone, tpl.findingAuto(lang, tripId), 'collecting_quotes', tripId);
      }
    }
    return sendR(phone, tpl.riderMenu(lang), 'idle');
  }

  if (state === 'trip_assigned' || state === 'ride_in_progress') {
    // The auto never started and the rider wants out: reopen and re-dispatch
    // the same trip, rather than making them cancel and re-enter the details.
    if (text === 'find_another_auto' && state === 'trip_assigned') {
      const tripId = data.pending_trip_id as string | undefined;
      const trip = tripId ? await getTrip(tripId) : null;
      if (trip && (trip.status === 'assigned' || trip.status === 'arrived')) {
        await reopenTrip(trip);
        return;
      }
      return sendR(phone, tpl.riderMenu(lang), 'idle');
    }
    if (text === 'cancel' || text.startsWith('cancel_trip_')) {
      if (state === 'ride_in_progress') {
        return sendR(phone, tpl.text(t('cannot_cancel', lang)), state, data.pending_trip_id as string);
      }
      await upsertSession(phone, { state: 'awaiting_cancel_confirm' });
      return sendR(phone, tpl.cancelConfirm(lang), 'awaiting_cancel_confirm');
    }
    const tripId = data.pending_trip_id as string | undefined;
    const trip = tripId ? await getTrip(tripId) : null;
    if (trip) {
      const driver = trip.driver_id ? await getDriverById(trip.driver_id) : null;
      return sendR(
        phone,
        tpl.text(
          t('trip_status', lang, {
            status: statusWord(trip.status, lang),
            name: driver?.name ?? '-',
            vehicle: driver?.vehicle_no ?? '-',
            phone: driver?.phone ?? '-',
            code: pickupCodeLine(trip, lang),
          }),
        ),
        state,
        trip.id,
      );
    }
    return sendR(phone, tpl.riderMenu(lang), 'idle');
  }

  if (state === 'awaiting_completion_confirm') {
    const tripId = data.pending_trip_id as string;
    const trip = await getTrip(tripId);
    // Only an in-progress trip is the rider's to answer. Anything else was
    // closed by the office or by the 24h silence, and a late Yes or No must not
    // reverse that ruling.
    if (trip && trip.status !== 'in_progress') return answerClosedTrip(phone, lang, tripId, input);
    if (text === 'confirm_yes') {
      // The rider's confirmation closes the trip. The driver was already freed
      // when he sent DONE; the trip stayed `in_progress` so the rider could not
      // start a second booking or slip past the 24h dispute.
      if (!(await updateTripWhile(tripId, { status: 'completed', completed_at: new Date().toISOString() }, ['in_progress']))) {
        return answerClosedTrip(phone, lang, tripId, input);
      }
      recordEvent('completed', { actorRole: 'rider', actorId: rider.id, tripId });
      return afterCompletion(phone, tripId, lang);
    }
    // A problem is the only road to a dispute - the plain "No" is gone, because
    // it was too easy to tap and never said what it would do.
    if (text === 'report_problem' || text === 'confirm_no') {
      if (!(await updateTripWhile(tripId, { status: 'disputed' }, ['in_progress']))) {
        return answerClosedTrip(phone, lang, tripId, input);
      }
      recordEvent('disputed', { actorRole: 'rider', actorId: rider.id, tripId });
      // A dispute is a person needing a human - put it in front of the office.
      await openHelpRequest({ phone, role: 'rider', source: 'dispute', tripId, name: rider.name });
      const help = (await getSettings()).helpline;
      await resetSession(phone, { state: 'idle', role: 'rider' });
      return sendR(phone, tpl.disputed(lang, help), 'idle');
    }
    return sendR(phone, tpl.completionConfirm(lang, 'Driver', trip?.quoted_amount_paise), 'awaiting_completion_confirm', tripId);
  }

  if (state === 'awaiting_rating') {
    const m = /^rate_([1-5])$/.exec(text);
    const tripId = data.pending_trip_id as string;
    if (m) {
      const trip = await getTrip(tripId);
      if (trip?.driver_id) await recordRating(tripId, 'rider', trip.driver_id, Number(m[1]));
      await resetSession(phone, { state: 'idle', role: 'rider' });
      await sendR(phone, tpl.thanksForRating(lang), 'idle');
      return sendR(phone, tpl.riderPostComplete(lang), 'idle');
    }
    // Rating is optional and must never trap the rider: anything else drops the
    // prompt and is handled normally below. Full reset, not a merge: the trip is
    // completed, so an idle session must not keep pointing at it.
    await resetSession(phone, { state: 'idle', role: 'rider' });
  }

  if (state === 'awaiting_cancel_confirm') {
    const tripId = data.pending_trip_id as string;
    if (text === 'cancel_yes') {
      return finalizeRiderCancel(phone, rider.id, tripId, lang);
    }
    if (text === 'cancel_no') {
      // Go back to whatever the trip actually is. Forcing the quote list onto an
      // assigned ride showed the rider an empty search and hid their driver.
      const live = await getActiveTripForRider(rider.id);
      if (!live) {
        await resetSession(phone, { state: 'idle', role: 'rider' });
        return sendR(phone, tpl.riderMenu(lang), 'idle');
      }
      if (live.status !== 'open') return showActiveTrip(phone, rider.id, live, lang, session);
      await upsertSession(phone, { state: 'collecting_quotes' });
      return sendR(phone, tpl.text(t('finding_auto', lang)), 'collecting_quotes', tripId);
    }
    return sendR(phone, tpl.cancelConfirm(lang), 'awaiting_cancel_confirm', tripId);
  }

  if (state === 'awaiting_cancel_reason') {
    // The trip is already cancelled. Only a reason button does anything here;
    // anything else drops the prompt and is handled normally below.
    const tripId = data.pending_trip_id as string | undefined;
    const label = RIDER_CANCEL_REASONS[text];
    if (label && tripId) {
      await updateTrip(tripId, { cancel_reason: label });
      recordEvent('cancelled', {
        actorRole: 'rider',
        actorId: rider.id,
        tripId,
        properties: { reason_id: text, reason: label, stage: 'rider_cancel_reason' },
      });
      await resetSession(phone, { state: 'idle', role: 'rider' });
      return sendR(phone, tpl.riderPostComplete(lang), 'idle');
    }
    await upsertSession(phone, { state: 'idle' });
  }

  if (state === 'awaiting_retry_choice') {
    const tripId = text.startsWith('retry_')
      ? text.slice('retry_'.length)
      : text.startsWith('change_trip_')
        ? text.slice('change_trip_'.length)
        : null;
    if (tripId && text.startsWith('change_trip_')) {
      return sendPickupPicker(phone, rider, lang, {});
    }
    if (tripId && text.startsWith('retry_')) {
      // Only this rider's own expired trip can come back. An old button for a
      // completed ride, or someone else's trip, must not reopen anything.
      const trip = await getTrip(tripId);
      if (trip && trip.rider_id === rider.id && trip.status === 'expired') {
        await reopenTrip(trip);
        return;
      }
    }
    // Ignoring the prompt must drop it. sendR only labels the state in the log;
    // without this write the session stays here and the menu's buttons loop.
    await resetSession(phone, { state: 'idle', role: 'rider' });
    return sendR(phone, tpl.riderMenu(lang), 'idle');
  }

  if (state === 'awaiting_language') {
    if (text === 'lang_kannada' || text === 'lang_english') {
      await supabaseAdmin
        .from('riders')
        .update({ preferred_language: text === 'lang_kannada' ? 'kannada' : 'english' })
        .eq('id', rider.id);
      await resetSession(phone, { state: 'idle', role: 'rider' });
      // Ack in the language just chosen, not the one in force before the change,
      // then show the menu again: a bare "Language set." left the rider with
      // nothing to tap.
      const chosen: Lang = text === 'lang_kannada' ? 'kannada' : 'english';
      await sendR(phone, tpl.text(t('language_set', chosen)), 'idle');
      return sendR(phone, tpl.riderMenu(chosen), 'idle');
    }
    return sendR(phone, tpl.languageMenu(lang), 'awaiting_language');
  }

  // ── Idle: priority order ────────────────────────────────────────────
  const activeTrip = await getActiveTripForRider(rider.id);
  if (activeTrip) {
    // Never start a second booking while a trip is live.
    return showActiveTrip(phone, rider.id, activeTrip, lang, session);
  }

  if (text.startsWith('accept_quote_')) {
    const { acceptQuote } = await import('../../lib/matching');
    const res = await acceptQuote(text.slice('accept_quote_'.length));
    if (res.ok) {
      await resetSession(phone, {
        state: 'trip_assigned',
        role: 'rider',
        current_trip_id: res.tripId ?? null,
        data: { pending_trip_id: res.tripId ?? null },
      });
      return;
    }
    return sendR(phone, tpl.text(t('trip_taken', lang)), 'idle');
  }

  const lower = text.toLowerCase();
  if (input.location) {
    const address = await resolveAddress(input.location.lat, input.location.lng, input.location);
    const next = {
      pickup_lat: input.location.lat,
      pickup_lng: input.location.lng,
      ...(address ? { pickup_text: address } : {}),
    };
    await upsertSession(phone, { state: 'awaiting_drop_location', role: 'rider', data: next });
    return sendDropPicker(phone, rider, lang, next);
  }

  if (text === 'change_city') {
    return askCity(phone, lang, 'awaiting_city', rider.area_id);
  }

  if (
    text === 'book_auto' ||
    lower === 'auto' ||
    lower === 'book' ||
    text === 'ಆಟೋ' ||
    text === 'ಬುಕ್'
  ) {
    // Landmarks and matching are per town. A rider without one (an old row, or
    // one whose town was removed) is asked only when there is a choice.
    const areaId = await resolveRiderArea(phone, rider, lang);
    if (areaId === 'asked') return;
    await upsertSession(phone, { state: 'awaiting_pickup_location', role: 'rider', data: {} });
    return sendPickupPicker(phone, { ...rider, area_id: areaId }, lang, {});
  }

  if (text === 'more_menu') {
    return sendR(phone, tpl.riderMoreMenu(lang), 'idle');
  }

  if (text === 'my_name') {
    await upsertSession(phone, {
      state: 'awaiting_name',
      role: 'rider',
      data: { name_from_menu: true },
    });
    return sendR(phone, tpl.askName(lang), 'awaiting_name');
  }

  if (text === 'menu_language') {
    await upsertSession(phone, { state: 'awaiting_language', role: 'rider' });
    return sendR(phone, tpl.languageMenu(lang), 'awaiting_language');
  }

  // Status has no keyword or row of its own: an active trip always shows itself.
  return sendR(phone, tpl.riderMenu(lang), 'idle');
}

// ── helpers ─────────────────────────────────────────────────────────────

/** Kannada name when the reader wants Kannada and one exists, else English. */
function areaName(a: ServiceArea, lang: Lang): string {
  return lang === 'kannada' && a.name_kn ? a.name_kn : a.name;
}

/** A place's name in the reader's language, falling back to the other one. */
function placeName(p: Landmark, lang: Lang): string {
  return lang === 'kannada' ? (p.name_kn ?? p.name) : (p.name || (p.name_kn ?? ''));
}

function localityName(l: Locality, lang: Lang): string {
  return lang === 'kannada' ? (l.name_kn ?? l.name) : (l.name || (l.name_kn ?? ''));
}

/**
 * Recent-first, then the office's order. Only a rider has this: the ids come
 * from her own last trips, so a place she uses often is one tap away. The sort
 * is stable, so everything not recent keeps `sort_order`.
 */
function orderRecent<T extends { id: string }>(items: T[], recent: string[]): T[] {
  const rank = new Map(recent.map((id, i) => [id, i]));
  return [...items].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
}

/** One page of a list, clamped to the last page so a stale number is harmless. */
function paginate<T>(
  items: T[],
  requested: unknown,
  pageSize = 5,
): { page: number; slice: T[]; hasMore: boolean; hasPrev: boolean } {
  const last = Math.max(0, Math.ceil(items.length / pageSize) - 1);
  const page = Math.min(Math.max(0, Number(requested ?? 0) || 0), last);
  return {
    page,
    slice: items.slice(page * pageSize, (page + 1) * pageSize),
    hasMore: page < last,
    hasPrev: page > 0,
  };
}

type PickerStep = 'pickup' | 'drop';
type PickerView = 'town' | 'areas' | 'area';

const pickerState = (step: PickerStep): string =>
  step === 'pickup' ? 'awaiting_pickup_location' : 'awaiting_drop_location';

/** Is there anything to list after a typed step? (Then it is re-sent.) */
async function hasPickerRows(rider: Rider): Promise<boolean> {
  if (!rider.area_id) return false;
  const [localities, places] = await Promise.all([
    listLocalities(rider.area_id),
    listLandmarks(rider.area_id),
  ]);
  return localities.length > 0 || places.length > 0;
}

/**
 * The rider's town for this message, asking only when there is a real choice.
 * Already set -> that id. No towns at all -> null (single-town: behave exactly
 * as before, no filter). Exactly one active town -> assign it silently. Two or
 * more -> send the picker and return 'asked'.
 */
async function resolveRiderArea(
  phone: string,
  rider: Rider,
  lang: Lang,
): Promise<string | null | 'asked'> {
  if (rider.area_id) return rider.area_id;
  const areas = await listAreas();
  if (areas.length === 0) return null;
  if (areas.length === 1) {
    await supabaseAdmin.from('riders').update({ area_id: areas[0].id }).eq('id', rider.id);
    return areas[0].id;
  }
  await askCity(phone, lang, 'awaiting_city');
  return 'asked';
}

/** Store the rider's name (when there is one), then assign the town silently or ask for it. */
export async function saveRiderName(
  phone: string,
  rider: Rider,
  lang: Lang,
  name: string | null,
): Promise<void> {
  if (name) await supabaseAdmin.from('riders').update({ name }).eq('id', rider.id);
  // A town is needed before booking (landmarks and matching are per town), so
  // it is asked once at signup and changeable later from the menu. With one
  // town there is nothing to choose, so it is assigned silently.
  const areas = await listAreas();
  if (areas.length <= 1) {
    if (areas.length === 1) {
      await supabaseAdmin.from('riders').update({ area_id: areas[0].id }).eq('id', rider.id);
    }
    await resetSession(phone, { state: 'idle', role: 'rider' });
    return sendR(phone, tpl.riderReady(lang), 'idle');
  }
  return askCity(phone, lang, 'awaiting_city');
}

/** A name edit from the More menu: save it and go back to the menu. */
async function saveNameFromMenu(
  phone: string,
  rider: Rider,
  lang: Lang,
  name: string,
): Promise<void> {
  await supabaseAdmin.from('riders').update({ name }).eq('id', rider.id);
  await resetSession(phone, { state: 'idle', role: 'rider' });
  return sendR(phone, tpl.riderMenu(lang), 'idle');
}

/** Send the town picker. `keepId` keeps a rider's current town in the list. */
async function askCity(
  phone: string,
  lang: Lang,
  state: 'awaiting_city',
  keepId: string | null = null,
): Promise<void> {
  const areas = await listAreas({ includeId: keepId });
  await upsertSession(phone, { state, role: 'rider' });
  return sendR(phone, tpl.cityList(lang, areas.map((a) => ({ id: a.id, name: areaName(a, lang) }))), state);
}

/** One town tap. Returns to the rider's next step, or records "Not listed". */
async function handleCityChoice(
  phone: string,
  riderId: string,
  lang: Lang,
  text: string,
  state: 'awaiting_city',
): Promise<void> {
  if (text.startsWith('city_')) {
    const value = text.slice('city_'.length);
    if (value === 'not_listed') {
      // Interest is recorded before any typing, so a low-literacy rider is not
      // asked to spell a town name to be heard.
      await recordTownInterest({ riderId });
      await upsertSession(phone, { state: 'awaiting_town_name', role: 'rider' });
      return sendR(phone, tpl.notListedReply(lang), 'awaiting_town_name');
    }
    const area = await getArea(value);
    if (area) {
      await supabaseAdmin.from('riders').update({ area_id: area.id }).eq('id', riderId);
      await resetSession(phone, { state: 'idle', role: 'rider' });
      await sendR(phone, tpl.text(t('city_set', lang, { city: areaName(area, lang) })), 'idle');
      return sendR(phone, tpl.riderReady(lang), 'idle');
    }
  }
  // Unknown or stale row: re-offer the list rather than guessing.
  return askCity(phone, lang, state);
}

/**
 * One list for the rider's current step: town-level places, the area list, or
 * one area's places. The view and page live in the session, so More, Back and a
 * re-sent list after a stale tap all land where the rider was.
 */
async function sendPlacePicker(
  phone: string,
  rider: Rider,
  lang: Lang,
  data: Record<string, unknown>,
  step: PickerStep,
): Promise<void> {
  const state = pickerState(step);
  if (!rider.area_id) {
    await upsertSession(phone, { state, role: 'rider' });
    await sendR(phone, step === 'pickup' ? tpl.askPickup(lang) : tpl.askDrop(lang), state);
    return sendR(
      phone,
      step === 'pickup' ? tpl.pickupOptions(lang) : tpl.dropOptions(lang),
      state,
    );
  }
  const [localities, places, recent] = await Promise.all([
    listLocalities(rider.area_id),
    listLandmarks(rider.area_id),
    recentPlaceIds(rider.id),
  ]);
  if (places.length === 0 && localities.length === 0) {
    await upsertSession(phone, { state, role: 'rider' });
    if (step === 'drop') {
      await sendR(phone, tpl.askDrop(lang), state);
      return sendR(phone, tpl.dropOptions(lang), state);
    }
    await sendR(phone, tpl.text(t('no_landmarks', lang)), state);
    return sendR(phone, tpl.askPickup(lang), state);
  }

  // The place already chosen as pickup is not a destination (UX-046/049).
  const pickupPlaceId =
    step === 'drop' && typeof data.pickup_landmark_id === 'string' ? data.pickup_landmark_id : null;
  const ordered = orderRecent(places, recent).filter((p) => p.id !== pickupPlaceId);
  let view: PickerView =
    data.place_view === 'areas' ? 'areas' : data.place_view === 'area' ? 'area' : 'town';
  let localityId = typeof data.area_id === 'string' ? data.area_id : null;
  let locality = view === 'area' ? localities.find((l) => l.id === localityId) : undefined;
  if (view === 'area' && !locality) {
    // The area was hidden or removed while the list was on screen.
    view = localities.length > 0 ? 'areas' : 'town';
    localityId = null;
  }

  let paged: ReturnType<typeof paginate<{ id: string; name: string; description?: string }>>;
  let localityLabel: string | undefined;
  if (view === 'areas') {
    paged = paginate(
      localities.map((l) => ({ id: l.id, name: localityName(l, lang) })),
      data.landmark_page,
    );
  } else if (view === 'area' && locality) {
    localityLabel = localityName(locality, lang);
    paged = paginate(
      ordered
        .filter((p) => p.locality_id === locality.id)
        .map((p) => ({ id: p.id, name: placeName(p, lang), description: localityLabel })),
      data.landmark_page,
    );
  } else {
    view = 'town';
    paged = paginate(
      ordered
        .filter((p) => !p.locality_id)
        .map((p) => ({ id: p.id, name: placeName(p, lang), description: t('town_level', lang) })),
      data.landmark_page,
    );
  }

  await upsertSession(phone, {
    state,
    role: 'rider',
    data: { place_view: view, area_id: localityId, landmark_page: paged.page },
  });
  return sendR(
    phone,
    tpl.placeList(lang, {
      step,
      view,
      places: paged.slice,
      hasAreas: localities.length > 0,
      hasMore: paged.hasMore,
      hasPrev: paged.hasPrev,
      localityName: localityLabel,
    }),
    state,
  );
}

const sendPickupPicker = (
  phone: string,
  rider: Rider,
  lang: Lang,
  data: Record<string, unknown>,
): Promise<void> => sendPlacePicker(phone, rider, lang, data, 'pickup');

const sendDropPicker = (
  phone: string,
  rider: Rider,
  lang: Lang,
  data: Record<string, unknown>,
): Promise<void> => sendPlacePicker(phone, rider, lang, data, 'drop');

/**
 * Move through the picker's own rows. Returns false for anything else, so the
 * caller keeps handling places, locations and typed text.
 */
async function pickerNav(
  phone: string,
  rider: Rider,
  lang: Lang,
  data: Record<string, unknown>,
  step: PickerStep,
  text: string,
): Promise<boolean> {
  if (text === 'more_places' || text === 'prev_places') {
    const delta = text === 'more_places' ? 1 : -1;
    await sendPlacePicker(
      phone,
      rider,
      lang,
      { ...data, landmark_page: Math.max(0, Number(data.landmark_page ?? 0) + delta) },
      step,
    );
    return true;
  }
  if (text === 'choose_area') {
    await sendPlacePicker(phone, rider, lang, { ...data, place_view: 'areas', landmark_page: 0 }, step);
    return true;
  }
  if (text === 'back_to_town') {
    await sendPlacePicker(phone, rider, lang, { ...data, place_view: 'town', area_id: null, landmark_page: 0 }, step);
    return true;
  }
  if (text === 'back_to_areas') {
    await sendPlacePicker(phone, rider, lang, { ...data, place_view: 'areas', area_id: null, landmark_page: 0 }, step);
    return true;
  }
  if (text.startsWith('area_')) {
    await sendPlacePicker(
      phone,
      rider,
      lang,
      { ...data, place_view: 'area', area_id: text.slice('area_'.length), landmark_page: 0 },
      step,
    );
    return true;
  }
  if (text === 'use_area') {
    if (step === 'pickup') {
      // A pickup must be a point: matching runs on coordinates.
      await sendR(phone, tpl.text(t('cannot_use_area_pickup', lang)), pickerState(step));
      await sendPlacePicker(phone, rider, lang, data, step);
      return true;
    }
    const localities = rider.area_id ? await listLocalities(rider.area_id) : [];
    const locality = localities.find((l) => l.id === data.area_id);
    if (!locality) {
      await sendPlacePicker(phone, rider, lang, { ...data, place_view: 'town', area_id: null }, step);
      return true;
    }
    const next = {
      ...data,
      drop_landmark_id: null,
      drop_locality_id: locality.id,
      drop_lat: null,
      drop_lng: null,
      drop_text: localityName(locality, lang),
    };
    await upsertSession(phone, { state: 'awaiting_trip_confirm', data: next });
    await sendConfirmCard(phone, lang, next, (await getSettings()).scheduling_enabled);
    return true;
  }
  return false;
}

/**
 * A tapped place. Re-checked against the live list first: the place may have
 * been hidden while the list was on screen, and booking a removed place is the
 * one thing the picker must never allow.
 */
async function pickPlace(
  phone: string,
  rider: Rider,
  lang: Lang,
  data: Record<string, unknown>,
  step: PickerStep,
  placeId: string,
): Promise<void> {
  const places = rider.area_id ? await listLandmarks(rider.area_id) : [];
  const place = places.find((p) => p.id === placeId);
  if (!place) {
    await sendR(phone, tpl.text(t('place_removed', lang)), pickerState(step));
    return sendPlacePicker(phone, rider, lang, data, step);
  }
  // A stale list could still carry the pickup as a drop: never a zero-length trip.
  if (step === 'drop' && place.id === data.pickup_landmark_id) {
    await sendR(phone, tpl.text(t('same_as_pickup', lang)), 'awaiting_drop_location');
    return sendPlacePicker(phone, rider, lang, data, step);
  }
  const name = placeName(place, lang);
  if (step === 'pickup') {
    const next = {
      ...data,
      pickup_landmark_id: place.id,
      pickup_locality_id: place.locality_id,
      pickup_lat: place.lat,
      pickup_lng: place.lng,
      pickup_text: name,
    };
    await upsertSession(phone, { state: 'awaiting_drop_location', data: next });
    return sendDropPicker(phone, rider, lang, next);
  }
  const next = {
    ...data,
    drop_landmark_id: place.id,
    drop_locality_id: place.locality_id,
    drop_lat: place.lat,
    drop_lng: place.lng,
    drop_text: name,
  };
  await upsertSession(phone, { state: 'awaiting_trip_confirm', data: next });
  return sendConfirmCard(phone, lang, next, (await getSettings()).scheduling_enabled);
}

const isSuggestReply = (text: string): boolean =>
  text === 'place_no' ||
  text.startsWith('place_yes_') ||
  text.startsWith('place_pick_') ||
  text.startsWith('area_yes_') ||
  text.startsWith('area_pick_');

/**
 * A typed place is never silently replaced. If it matches a place (or, at drop,
 * a locality), ask which one. Returns false when nothing matched, so the caller
 * keeps its usual behaviour for free text.
 */
async function offerTypedMatch(
  phone: string,
  rider: Rider,
  lang: Lang,
  data: Record<string, unknown>,
  step: PickerStep,
  text: string,
): Promise<boolean> {
  if (!rider.area_id || !text) return false;
  const [places, localities] = await Promise.all([
    listLandmarks(rider.area_id),
    step === 'drop' ? listLocalities(rider.area_id) : Promise.resolve([]),
  ]);
  const matches = matchPlaces(text, [
    ...places
      .filter((p) => !(step === 'drop' && p.id === data.pickup_landmark_id))
      .map((p) => ({ id: p.id, name: p.name, name_kn: p.name_kn, kind: 'place' })),
    ...localities.map((l) => ({ id: l.id, name: l.name, name_kn: l.name_kn, kind: 'area' })),
  ]);
  if (matches.length === 0) return false;

  const shown = (m: { name: string; name_kn: string | null }): string =>
    lang === 'kannada' ? (m.name_kn ?? m.name) : (m.name || (m.name_kn ?? ''));
  await upsertSession(phone, { data: { suggest_text: text } });
  if (isStrongMatch(matches)) {
    const m = matches[0];
    await sendR(
      phone,
      tpl.didYouMean(lang, m.kind === 'area' ? 'area' : 'place', m.id, shown(m)),
      pickerState(step),
    );
    return true;
  }
  await sendR(
    phone,
    tpl.placeSuggestions(
      lang,
      matches.slice(0, 4).map((m) => ({ id: m.id, kind: m.kind, name: shown(m) })),
    ),
    pickerState(step),
  );
  return true;
}

/** Yes / No / a row from the suggestion list. */
async function resolveTypedMatch(
  phone: string,
  rider: Rider,
  lang: Lang,
  data: Record<string, unknown>,
  step: PickerStep,
  text: string,
): Promise<void> {
  if (text === 'place_no') {
    const typed = typeof data.suggest_text === 'string' ? data.suggest_text : '';
    if (step === 'pickup') {
      // Exactly what a typed pickup did before matching existed.
      await sendR(phone, tpl.needLocation(lang), 'awaiting_pickup_location');
      return sendPlacePicker(phone, rider, lang, { ...data, suggest_text: null }, 'pickup');
    }
    const next = {
      ...data,
      suggest_text: null,
      drop_landmark_id: null,
      drop_locality_id: null,
      drop_lat: null,
      drop_lng: null,
      drop_text: typed,
    };
    await upsertSession(phone, { state: 'awaiting_trip_confirm', data: next });
    return sendConfirmCard(phone, lang, next, (await getSettings()).scheduling_enabled);
  }
  const m = /^(place|area)_(?:yes|pick)_(.+)$/.exec(text);
  if (!m) return;
  const kind = m[1];
  const id = m[2];
  if (kind === 'area') {
    if (step === 'pickup') {
      await sendR(phone, tpl.text(t('cannot_use_area_pickup', lang)), 'awaiting_pickup_location');
      return sendPlacePicker(phone, rider, lang, data, 'pickup');
    }
    const localities = rider.area_id ? await listLocalities(rider.area_id) : [];
    const locality = localities.find((l) => l.id === id);
    if (!locality) return sendPlacePicker(phone, rider, lang, { ...data, place_view: 'town' }, step);
    const next = {
      ...data,
      suggest_text: null,
      drop_landmark_id: null,
      drop_locality_id: locality.id,
      drop_lat: null,
      drop_lng: null,
      drop_text: localityName(locality, lang),
    };
    await upsertSession(phone, { state: 'awaiting_trip_confirm', data: next });
    return sendConfirmCard(phone, lang, next, (await getSettings()).scheduling_enabled);
  }
  return pickPlace(phone, rider, lang, { ...data, suggest_text: null }, step, id);
}

/**
 * A shared pin's human label. If a place is within the town's `place_snap_km`,
 * say "near <place>, <area>" - never that the pin *is* the place. Otherwise
 * fall back to the geocoded address. Matching always uses the pin itself.
 */
async function labelForPin(
  rider: Rider,
  lang: Lang,
  lat: number,
  lng: number,
  loc?: { lat: number; lng: number; name?: string; address?: string },
): Promise<string | null | undefined> {
  if (rider.area_id) {
    const [area, places, localities] = await Promise.all([
      getArea(rider.area_id),
      listLandmarks(rider.area_id),
      listLocalities(rider.area_id),
    ]);
    const near = nearestPlace({ lat, lng }, places, Number(area?.place_snap_km ?? 1));
    if (near) {
      const locality = near.locality_id
        ? localities.find((l) => l.id === near.locality_id)
        : undefined;
      return locality
        ? t('near_place_area', lang, { place: placeName(near, lang), area: localityName(locality, lang) })
        : t('near_place', lang, { place: placeName(near, lang) });
    }
  }
  return resolveAddress(lat, lng, loc);
}

/** Store a pickup from coordinates, then move on to the destination. */
async function setPickupFromCoords(
  phone: string,
  rider: Rider,
  lang: Lang,
  lat: number,
  lng: number,
  text?: string,
  loc?: { lat: number; lng: number; name?: string; address?: string },
): Promise<void> {
  const pickupText = text ?? (await labelForPin(rider, lang, lat, lng, loc));
  const current = (await getSession(phone))?.data ?? {};
  const next = {
    ...current,
    pickup_landmark_id: null,
    pickup_locality_id: null,
    pickup_lat: lat,
    pickup_lng: lng,
    ...(pickupText ? { pickup_text: pickupText } : {}),
  };
  await upsertSession(phone, { state: 'awaiting_drop_location', data: next });
  return sendDropPicker(phone, rider, lang, next);
}

/**
 * Bounds check for a shared pickup pin. Inside the rider's town: proceed.
 * Inside another active town: offer to switch rather than reject a rider who
 * simply moved or is travelling. In no town: say so and re-prompt.
 */
async function checkPickupArea(
  rider: Rider,
  lat: number,
  lng: number,
  lang: Lang,
): Promise<'ok' | 'outside' | 'switch_prompt'> {
  const home = rider.area_id ? await getArea(rider.area_id) : null;
  const found = await areaAtPoint(lat, lng);
  if (!home) {
    // No town chosen and the pin is in one: adopt it. No town at all is
    // configured: nothing to be outside of - proceed exactly as before towns.
    if (found) {
      await supabaseAdmin.from('riders').update({ area_id: found }).eq('id', rider.id);
      return 'ok';
    }
    return (await listAreas()).length === 0 ? 'ok' : 'outside';
  }
  if (!found || found === home.id) {
    if (!found) {
      await sendR(rider.phone, tpl.outsideCity(lang, areaName(home, lang)), 'awaiting_pickup_location');
      return 'outside';
    }
    return 'ok';
  }
  const other = await getArea(found);
  if (!other) return 'ok';
  await upsertSession(rider.phone, {
    state: 'awaiting_city_switch',
    data: { pending_pin: { lat, lng }, switch_area_id: other.id },
  });
  await sendR(rider.phone, tpl.citySwitchPrompt(lang, areaName(other, lang)), 'awaiting_city_switch');
  return 'switch_prompt';
}

function confirmDistance(d: Record<string, unknown>): number | null {
  const a = d.pickup_lat as number | undefined;
  const b = d.pickup_lng as number | undefined;
  const c = d.drop_lat as number | undefined;
  const e = d.drop_lng as number | undefined;
  if ([a, b, c, e].every((v) => typeof v === 'number')) {
    return estimateRoadKm({ lat: a as number, lng: b as number }, { lat: c as number, lng: e as number });
  }
  return null;
}

/**
 * A Yes/No on a trip that is no longer the rider's to answer. Tell them where
 * it stands and drop the prompt, so the same buttons cannot be tapped again.
 */
async function answerClosedTrip(
  phone: string,
  lang: Lang,
  tripId: string,
  retry?: RiderInput,
): Promise<void> {
  const trip = await getTrip(tripId);
  await resetSession(phone, { state: 'idle', role: 'rider' });
  if (trip?.status === 'disputed') {
    return sendR(phone, tpl.disputed(lang, (await getSettings()).helpline), 'idle', tripId);
  }
  if (trip?.status === 'completed') return sendR(phone, tpl.riderPostComplete(lang), 'idle', tripId);
  if (trip?.status === 'cancelled' || trip?.status === 'expired') {
    return sendR(phone, tpl.officeClosed(lang, trip.status), 'idle', tripId);
  }
  // Silence already closed this trip as `unconfirmed` (or it moved on some
  // other way): it no longer owns the conversation. Run the message again as
  // a fresh turn instead of swallowing it and showing a menu.
  if (retry) return handleRiderMessage(phone, retry);
  return sendR(phone, tpl.riderMenu(lang), 'idle');
}

/** No picker data for this town: the text prompt plus a Cancel button. */
async function sendDropPrompt(phone: string, lang: Lang): Promise<void> {
  await sendR(phone, tpl.askDrop(lang), 'awaiting_drop_location');
  return sendR(phone, tpl.dropOptions(lang), 'awaiting_drop_location');
}

/** The confirm card, with the Schedule button only while scheduling is enabled. */
async function sendConfirmCard(
  phone: string,
  lang: Lang,
  d: Record<string, unknown>,
  scheduling: boolean,
): Promise<void> {
  return sendR(
    phone,
    tpl.tripConfirm(
      lang,
      placeLabel((d.pickup_lat as number) ?? null, (d.pickup_lng as number) ?? null, (d.pickup_text as string) ?? null),
      placeLabel((d.drop_lat as number) ?? null, (d.drop_lng as number) ?? null, (d.drop_text as string) ?? null, 'Destination'),
      confirmDistance(d),
      scheduling,
    ),
    'awaiting_trip_confirm',
  );
}

async function createAndOpen(
  phone: string,
  riderId: string,
  session: Session,
  pickupAt: Date | null,
): Promise<void> {
  const rider = await ensureRider(phone);
  const lang: Lang = langOf(rider.preferred_language);
  const trip = await createTrip(riderId, session, pickupAt);
  if (!trip) {
    // The booking was refused, so the rider must hear about the trip they
    // already have, not a silence or a stale "finding an auto".
    const live = await getActiveTripForRider(riderId);
    if (live) return showActiveTrip(phone, riderId, live, lang, session);
    await resetSession(phone, { state: 'idle', role: 'rider' });
    return sendR(phone, tpl.riderMenu(lang), 'idle');
  }
  await upsertSession(phone, {
    state: 'collecting_quotes',
    role: 'rider',
    current_trip_id: trip.id,
    data: { pending_trip_id: trip.id },
  });
  recordEvent('trip_created', {
    actorRole: 'rider',
    actorId: riderId,
    tripId: trip.id,
    properties: { pickup_at: trip.pickup_at, distance_km: trip.distance_km },
  });
  if (!pickupAt) {
    const { notified, failed } = await dispatchLeads(trip);
    if (notified === 0) {
      // Nobody was actually reached. If no driver was even in range, expire as
      // no-cover; if our sends failed, say so now (the trip stays open for the
      // retry) instead of leaving the rider to wait out the window in silence.
      if (failed === 0) {
        await noCoverExpire(trip);
      } else {
        await sendR(phone, tpl.couldNotSend(lang), 'collecting_quotes', trip.id);
      }
      return;
    }
    await sendR(phone, tpl.findingAuto(lang, trip.id, notified), 'collecting_quotes', trip.id);
    return;
  }
  // Scheduled: leads go out later (evening-before for early pickups). Warn the
  // rider honestly when that means a driver is not guaranteed overnight.
  const settings = await getSettings();
  if (pickupAt) {
    const plan = {
      leadHours: settings.scheduled_lead_hours,
      quietStart: settings.quiet_hours_start,
      quietEnd: settings.quiet_hours_end,
      eveningHour: settings.evening_dispatch_hour,
    };
    await sendR(phone, tpl.findingAuto(lang, trip.id), 'collecting_quotes', trip.id);
    if (needsEarlyNotice(pickupAt, plan)) {
      return sendR(phone, tpl.overnightNote(lang), 'collecting_quotes', trip.id);
    }
    return;
  }
  await sendR(phone, tpl.findingAuto(lang, trip.id), 'collecting_quotes', trip.id);
}

async function showActiveTrip(
  phone: string,
  riderId: string,
  trip: Trip,
  lang: Lang,
  session: Session | null,
): Promise<void> {
  const driver = trip.driver_id ? await getDriverById(trip.driver_id) : null;

  // A dispute belongs to the office, not to a trip step: show the dispute
  // message (with the helpline) and drop to idle rather than nudging the rider
  // back into `trip_assigned`. The trip still blocks a new booking.
  if (trip.status === 'disputed') {
    const help = (await getSettings()).helpline;
    await resetSession(phone, { state: 'idle', role: 'rider' });
    return sendR(phone, tpl.disputed(lang, help), 'idle', trip.id);
  }

  const stateFor =
    trip.status === 'open'
      ? 'collecting_quotes'
      : trip.status === 'in_progress'
        ? 'ride_in_progress'
        : 'trip_assigned';
  await upsertSession(phone, {
    state: stateFor,
    role: 'rider',
    current_trip_id: trip.id,
    data: { pending_trip_id: trip.id },
  });
  // Never show the rider the raw database enum.
  const status = statusWord(trip.status, lang);
  const body = tpl.text(
    t('trip_status', lang, {
      status,
      name: driver?.name ?? '-',
      vehicle: driver?.vehicle_no ?? '-',
      phone: driver?.phone ?? '-',
      code: pickupCodeLine(trip, lang),
    }),
  );
  await sendR(phone, body, stateFor, trip.id);
  void session;
}
