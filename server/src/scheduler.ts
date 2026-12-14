import { supabaseAdmin } from './supabase/client';
import {
  atRiskExpire,
  closeQuoteWindow,
  dispatchLeads,
  dispatchScheduledLeads,
  pickDeadlineExpire,
} from './lib/matching';
import { clearSettingsCache, getRiderById, getSettings, updateTrip, type Trip } from './state/queries';
import { dispatchAt, inQuietWindow, istHour, type LeadPlan } from './lib/schedule';
import { notifyOffice, openHelpRequest } from './lib/help';
import { send } from './lib/send';
import { langOf } from './whatsapp/i18n';
import * as tpl from './whatsapp/templates';

/**
 * Everything that must send a WhatsApp message runs here, because pg_cron
 * cannot. Runs every 60 seconds.
 */
export function startScheduler(intervalMs = 60_000): NodeJS.Timeout {
  void runSchedulerTick();
  return setInterval(() => void runSchedulerTick(), intervalMs);
}

const ALERT_MAX_ATTEMPTS = 8;
const ALERT_RETRY_MS = 15 * 60_000;
// How long an assigned auto may sit without On the way before the rider is nudged.
const NO_SHOW_REMIND_MS = 10 * 60_000;

/**
 * Re-send the office alert for open help requests that were never accepted.
 * Backs off by attempt count so a permanently closed window is not hammered.
 */
async function retryUnalertedHelp(officeNumber: string | null): Promise<void> {
  if (!officeNumber) return;
  const { data } = await supabaseAdmin
    .from('help_requests')
    .select('*')
    .is('closed_at', null)
    .is('alerted_at', null)
    .lt('alert_attempts', ALERT_MAX_ATTEMPTS);

  for (const row of (data ?? []) as Array<{
    id: string;
    phone: string;
    role: 'rider' | 'driver' | null;
    source: 'help' | 'dispute';
    reason: string | null;
    trip_id: string | null;
    alert_attempts: number;
    last_alert_at: string | null;
  }>) {
    // Wait longer after each failed attempt.
    const waitMs = ALERT_RETRY_MS * Math.max(1, row.alert_attempts);
    if (row.last_alert_at && Date.now() - new Date(row.last_alert_at).getTime() < waitMs) continue;

    await notifyOffice({
      source: row.source,
      role: row.role ?? 'rider',
      phone: row.phone,
      name: null,
      tripId: row.trip_id,
      reason: row.reason,
      requestId: row.id,
      attemptsAfter: row.alert_attempts + 1,
    });
  }
}

/** One pass of the scheduler. Exported so tests can drive it directly. */
export async function runSchedulerTick(): Promise<void> {
  try {
    clearSettingsCache();
    const settings = await getSettings();

    // 1. Scheduled trips: send leads when their dispatch time arrives. For
    // early-morning pickups that is the evening before (quiet-window rule), not
    // 3 AM. The look-back is implicit: anything already due goes out now, which
    // also recovers a dispatch missed during an outage.
    const plan: LeadPlan = {
      leadHours: settings.scheduled_lead_hours,
      quietStart: settings.quiet_hours_start,
      quietEnd: settings.quiet_hours_end,
      eveningHour: settings.evening_dispatch_hour,
    };
    const horizon = new Date(Date.now() + 24 * 3_600_000).toISOString();
    const { data: scheduled } = await supabaseAdmin
      .from('trips')
      .select('*')
      .eq('status', 'open')
      .eq('leads_dispatched', false)
      .not('pickup_at', 'is', null)
      .lte('pickup_at', horizon);

    for (const trip of (scheduled ?? []) as Trip[]) {
      if (!trip.pickup_at) continue;
      // Hard rule: never message drivers on a scheduled trip inside the quiet
      // window. A trip that comes due then was either handled the evening
      // before or is not serviceable (and was never offered).
      if (inQuietWindow(istHour(new Date()), plan.quietStart, plan.quietEnd)) continue;
      if (dispatchAt(new Date(trip.pickup_at), plan).getTime() <= Date.now()) {
        await dispatchScheduledLeads(trip);
      }
    }

    // 1b. A dispatch whose sends all failed is retried: the trip stayed open and
    // a retry was scheduled. This is the only thing that sets next_lead_batch_at
    // now that everyone covering a pickup is offered in one batch.
    const { data: retry } = await supabaseAdmin
      .from('trips')
      .select('*')
      .eq('status', 'open')
      .eq('leads_dispatched', true)
      .not('next_lead_batch_at', 'is', null)
      .lte('next_lead_batch_at', new Date().toISOString());

    for (const trip of (retry ?? []) as Trip[]) {
      await dispatchLeads(trip);
    }

    // 1c. A scheduled trip close to pickup with no quote at all: warn the rider
    // now so they can arrange a backup, rather than failing at pickup time.
    // Skipped for last-minute bookings, which have not had a fair chance.
    const confirmMs = settings.scheduled_confirm_minutes * 60_000;
    const soon = new Date(Date.now() + confirmMs).toISOString();
    const { data: atRisk } = await supabaseAdmin
      .from('trips')
      .select('*')
      .eq('status', 'open')
      .eq('leads_dispatched', true)
      .not('pickup_at', 'is', null)
      .gt('pickup_at', new Date().toISOString())
      .lte('pickup_at', soon);

    for (const trip of (atRisk ?? []) as Trip[]) {
      if (!trip.pickup_at) continue;
      const bookedAheadMs =
        new Date(trip.pickup_at).getTime() - new Date(trip.created_at).getTime();
      if (bookedAheadMs < confirmMs) continue;
      const { count } = await supabaseAdmin
        .from('quotes')
        .select('id', { count: 'exact', head: true })
        .eq('trip_id', trip.id)
        .eq('status', 'pending');
      if ((count ?? 0) === 0) await atRiskExpire(trip);
    }

    // 2. Open trips past their quote window. A scheduled trip's window is
    // its pickup time (quote_window_closes_at = pickup_at), so it must never
    // be expired before then - the leads were only just sent. `or` keeps
    // immediate trips (pickup_at is null) on the plain window comparison.
    const now = new Date().toISOString();
    const { data: expired } = await supabaseAdmin
      .from('trips')
      .select('*')
      .eq('status', 'open')
      .not('quote_window_closes_at', 'is', null)
      .lt('quote_window_closes_at', now)
      .or(`pickup_at.is.null,pickup_at.lte.${now}`);

    for (const trip of (expired ?? []) as Trip[]) {
      await closeQuoteWindow(trip);
    }

    // 2b. The rider was shown quotes and given a deadline to pick one, and did
    // not. Expire so the trip stops blocking them from booking again, and tell
    // them. The deadline is set when the list is sent (closeQuoteWindow).
    const { data: timedOut } = await supabaseAdmin
      .from('trips')
      .select('*')
      .eq('status', 'open')
      .not('pick_deadline_at', 'is', null)
      .lt('pick_deadline_at', new Date().toISOString());

    for (const trip of (timedOut ?? []) as Trip[]) {
      await pickDeadlineExpire(trip);
    }

    // 2c. The assigned auto never started (no On the way, not arrived). A rider
    // can be left waiting on a driver who is not moving, so after 10 minutes
    // remind them once and offer Find another auto. The reminder is stamped so
    // it is sent exactly once; On the way or the code clears the condition.
    const noShowBefore = new Date(Date.now() - NO_SHOW_REMIND_MS).toISOString();
    const { data: stalled } = await supabaseAdmin
      .from('trips')
      .select('*')
      .eq('status', 'assigned')
      .is('arrived_at', null)
      .is('driver_on_way_at', null)
      .is('no_show_reminded_at', null)
      .lt('assigned_at', noShowBefore);

    for (const trip of (stalled ?? []) as Trip[]) {
      const rider = await getRiderById(trip.rider_id);
      if (!rider) continue;
      await send(rider.phone, 'rider', tpl.driverNoShow(langOf(rider.preferred_language)), {
        sessionState: 'trip_assigned',
        tripId: trip.id,
      });
      await updateTrip(trip.id, { no_show_reminded_at: new Date().toISOString() });
    }

    // 3. A real dispute (the rider tapped Report a problem) must reach the
    // office. A silent completion is no longer a dispute - pg_cron marks it
    // `unconfirmed`, which needs no office action - so only `disputed` trips
    // are considered here.
    const { data: disputed } = await supabaseAdmin
      .from('trips')
      .select('*')
      .eq('status', 'disputed');

    for (const trip of (disputed ?? []) as Trip[]) {
      const [{ data: byTrip }, rider] = await Promise.all([
        supabaseAdmin.from('help_requests').select('id').eq('trip_id', trip.id).limit(1),
        getRiderById(trip.rider_id),
      ]);
      if ((byTrip ?? []).length > 0 || !rider) continue;
      // Idempotent and escalating: creates the request, or upgrades an open
      // plain help request to an urgent dispute. Repeats are no-ops.
      await openHelpRequest({
        phone: rider.phone,
        role: 'rider',
        source: 'dispute',
        tripId: trip.id,
        name: rider.name,
      });
    }

    // 4. A help request whose office alert was not accepted (outside the 24h
    // window Meta drops free-form messages). Retry with backoff while the
    // request is open. A retry only lands once the office has messaged the bot
    // again, so the attempt cap keeps it finite - the dashboard shows the rest.
    await retryUnalertedHelp(settings.office_number);
  } catch (e) {
    console.error('[SCHEDULER ERROR]', e);
  }
}
