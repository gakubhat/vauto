import { formatRupees, type Paise } from '../lib/money';
import { formatDistance } from '../lib/geo';
import {
  dayDiff,
  hourLabel,
  istYmd,
  slotLabel,
  ymdKey,
  type ScheduleSlot,
  type Ymd,
} from '../lib/schedule';
import { callSuffix, t, type Lang } from './i18n';
import type { Button, ListRow, ListSection, OutMessage } from './spec';

function btn(key: string, id: string, lang: Lang): Button {
  return { id, title: t(key, lang) };
}

// ─────────────────────────── Shared ───────────────────────────

export function roleSelection(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('role_prompt', lang),
    buttons: [btn('role_rider', 'role_rider', lang), btn('role_driver', 'role_driver', lang)],
  };
}

/**
 * First message to a number we have never seen. Inherently bilingual - we do
 * not know their language yet, so the body shows both and the buttons are
 * language names.
 */
export function welcomeAndLanguage(): OutMessage {
  return {
    kind: 'buttons',
    body: [
      t('welcome', 'english'),
      t('welcome', 'kannada'),
      '',
      `${t('language_menu', 'english')} / ${t('language_menu', 'kannada')}`,
    ].join('\n'),
    buttons: [
      { id: 'lang_kannada', title: 'ಕನ್ನಡ' },
      { id: 'lang_english', title: 'English' },
    ],
  };
}

export function languageMenu(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('language_menu', lang),
    buttons: [
      { id: 'lang_kannada', title: 'ಕನ್ನಡ' },
      { id: 'lang_english', title: 'English' },
    ],
  };
}

export function text(body: string): OutMessage {
  return { kind: 'text', body };
}

// ─────────────────────────── Rider ───────────────────────────

/**
 * The name WhatsApp already has, offered before asking anyone to type it.
 * Yes stores it; Change falls back to the typed question.
 */
export function confirmName(lang: Lang, name: string): OutMessage {
  return {
    kind: 'buttons',
    body: t('confirm_name', lang, { name }),
    buttons: [btn('yes', 'name_yes', lang), btn('change', 'name_change', lang)],
  };
}

export function askName(lang: Lang): OutMessage {
  return { kind: 'text', body: t('ask_name', lang) };
}

/**
 * What a rider can do from a resting point. A WhatsApp reply message holds at
 * most three buttons, and Change city makes four - so the menu is a list.
 * Tappable, never typed.
 */
function riderMenuMessage(lang: Lang, body: string): OutMessage {
  // Booking is the one thing a rider almost always wants, so it is a button,
  // not a row behind "Open menu". The rest fits in a short second list, which
  // keeps the menu at two taps at worst (D-012 was the all-in-one list).
  return {
    kind: 'buttons',
    body,
    buttons: [
      { id: 'book_auto', title: t('book_auto', lang) },
      { id: 'more_menu', title: t('more', lang) },
    ],
  };
}

/** The second half of the menu: everything that is not booking. */
export function riderMoreMenu(lang: Lang): OutMessage {
  return {
    kind: 'list',
    body: t('more_menu_body', lang),
    button: t('open_more', lang),
    sections: [
      {
        title: t('more_menu_title', lang),
        rows: [
          { id: 'change_city', title: t('change_city', lang) },
          { id: 'my_name', title: t('my_name', lang) },
          { id: 'menu_language', title: t('menu_language', lang) },
          { id: 'menu_help', title: t('menu_help', lang) },
        ],
      },
    ],
  };
}

/** End of signup: clear next actions, no keyword to remember. */
export function riderReady(lang: Lang): OutMessage {
  return riderMenuMessage(lang, t('rider_ready', lang));
}

/**
 * First-run orientation, sent once when a rider chooses "Book an auto": the
 * promo line plus the three steps, in their language (WhatsApp markdown).
 */
export function riderOrientation(lang: Lang, name?: string): OutMessage {
  const hi = name?.trim()
    ? t('orientation_hi', lang, { name })
    : t('orientation_hi_anon', lang);
  return { kind: 'text', body: `${hi}\n\n${t('orientation_body', lang)}` };
}

/** Closing message for a rider - same menu, so the next action is always visible. */
export function riderPostComplete(lang: Lang): OutMessage {
  return riderMenuMessage(lang, t('post_complete', lang));
}

/** Shown for any unrecognised idle input, so nobody has to learn keywords. */
export function riderMenu(lang: Lang): OutMessage {
  return riderMenuMessage(lang, t('rider_menu', lang));
}

export interface AreaOption {
  id: string;
  name: string;
}

/** The town picker: one row per active town, plus Not listed at the end. */
export function cityList(lang: Lang, areas: AreaOption[]): OutMessage {
  return {
    kind: 'list',
    body: t('choose_city', lang),
    button: t('choose_city_title', lang),
    sections: [
      {
        title: t('choose_city_title', lang),
        rows: [
          ...areas.map((a) => ({ id: `city_${a.id}`, title: a.name })),
          { id: 'city_not_listed', title: t('city_not_listed', lang) },
        ],
      },
    ],
  };
}

/** After Not listed: the interest is already recorded, this asks for a name. */
export function notListedReply(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('not_listed_reply', lang),
    buttons: [btn('skip', 'skip_town_name', lang)],
  };
}

/** A shared pin fell in a different town than the rider chose. */
export function citySwitchPrompt(lang: Lang, city: string): OutMessage {
  return {
    kind: 'buttons',
    body: t('in_other_city', lang, { city }),
    buttons: [btn('switch_yes', 'switch_city_yes', lang), btn('switch_no', 'switch_city_no', lang)],
  };
}

export function outsideCity(lang: Lang, city: string): OutMessage {
  return { kind: 'text', body: t('outside_city', lang, { city }) };
}

export interface PlaceOption {
  id: string;
  name: string;
  description?: string;
}

export interface PlacePickerOptions {
  step: 'pickup' | 'drop';
  view: 'town' | 'areas' | 'area';
  places: PlaceOption[];
  /** Town-level page only: the town has localities, so "Choose area" is shown. */
  hasAreas: boolean;
  hasMore: boolean;
  hasPrev: boolean;
  /** Area view: the locality being browsed. */
  localityName?: string;
}

/**
 * The rider's place picker, one list per question. WhatsApp caps a list at 10
 * rows, so a page is 5 places and the rest are navigation: More/Previous,
 * Choose area (or Back), Share my location (pickup only), Cancel.
 */
export function placeList(lang: Lang, opts: PlacePickerOptions): OutMessage {
  const places: ListRow[] = opts.places.map((p) =>
    opts.view === 'areas'
      ? { id: `area_${p.id}`, title: p.name }
      : { id: `landmark_${p.id}`, title: `📍 ${p.name}`, description: p.description },
  );
  // Actions are their own section, so "where can I go" never mixes with
  // "what else can I do". WhatsApp rows have no icon field; the emoji in the
  // title is the only visual marker there is.
  const actions: ListRow[] = [];
  const push = (id: string, title: string, description?: string): void => {
    actions.push({ id, title, ...(description ? { description } : {}) });
  };
  let body: string;
  let button = t('open_places', lang);
  let title: string;

  if (opts.view === 'areas') {
    body = t('choose_area', lang);
    button = t('open_areas', lang);
    title = t('choose_area_title', lang);
    if (opts.hasMore) push('more_places', `➡️ ${t('more_places', lang)}`);
    if (opts.hasPrev) push('prev_places', `⬅️ ${t('prev_places', lang)}`);
    push('back_to_town', `⬅️ ${t('back', lang)}`);
  } else if (opts.view === 'area') {
    const area = opts.localityName ?? '';
    // The same list is sent for pickup and drop; say which step it is, or a
    // second tap on the same row silently becomes the destination (UX-049).
    body = opts.places.length
      ? t(opts.step === 'drop' ? 'places_in_area_drop' : 'places_in_area', lang, { area })
      : t(opts.step === 'drop' ? 'no_places_here' : 'no_places_here_pickup', lang);
    title = area;
    if (opts.hasMore) push('more_places', `➡️ ${t('more_places', lang)}`);
    if (opts.hasPrev) push('prev_places', `⬅️ ${t('prev_places', lang)}`);
    // Straight to town, not one level up: the list is at the 10-row cap and
    // Choose area from town re-opens this list in one tap anyway.
    push('back_to_town', `⬅️ ${t('back_to_town', lang)}`);
    if (opts.step === 'drop') {
      // The description carries "(area only)": at 24 chars the full label used
      // to be cut mid-word, leaving a dangling "(".
      push('use_area', `✅ ${t('use_area', lang, { area })}`.slice(0, 24), t('area_only_desc', lang));
    }
  } else {
    body = opts.step === 'pickup' ? t('choose_place', lang) : t('choose_drop_place', lang);
    title = opts.step === 'pickup' ? t('choose_place_title', lang) : t('choose_drop_title', lang);
    if (opts.hasMore) push('more_places', `➡️ ${t('more_places', lang)}`);
    if (opts.hasPrev) push('prev_places', `⬅️ ${t('prev_places', lang)}`);
    if (opts.hasAreas) {
      // Once the town page ends, the areas are the only way to the rest of
      // the town - so they continue the places instead of hiding in actions
      // (UX-056). While there are more pages, browsing stays in the places.
      if (opts.hasMore) {
        push('choose_area', `🏘️ ${t('choose_area', lang)}`, t('choose_area_desc', lang));
      } else {
        places.push({
          id: 'choose_area',
          title: `➡️ ${t('more_places', lang)}`,
          description: t('choose_area_desc', lang),
        });
      }
    }
    if (opts.step === 'pickup') push('share_my_location', `📡 ${t('share_my_location', lang)}`);
  }
  // Always a way out. At pickup nothing is booked yet, so it says what it
  // does - goes to the menu (UX-033) - while drop/confirm keep Cancel.
  push(
    'cancel_booking',
    opts.step === 'pickup' ? `☰ ${t('menu_row', lang)}` : `✖️ ${t('cancel_booking', lang)}`,
  );

  const sections: ListSection[] = [{ title, rows: places }];
  if (actions.length) sections.push({ title: t('actions', lang), rows: actions });
  return {
    kind: 'list',
    body,
    button,
    sections,
  };
}

/**
 * Options for the drop step. A location request cannot carry a reply button, so
 * this is sent as a second bubble: it tells the rider that typing the area name
 * works, and offers Cancel. Typing is the path itself, not an option behind a
 * button.
 */
export function dropOptions(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('drop_options', lang),
    buttons: [btn('cancel_booking', 'cancel_booking', lang)],
  };
}

/**
 * A way out when a rider is stuck on the pickup step (typed instead of tapping
 * the location button). Sent as a second bubble - a location request cannot
 * carry a reply button.
 */
export function pickupOptions(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('pickup_options', lang),
    buttons: [btn('cancel_booking', 'cancel_booking', lang)],
  };
}

export function askPickup(lang: Lang): OutMessage {
  return {
    kind: 'location_request',
    body: `${t('ask_pickup', lang)}\n\n${t('location_hint_select', lang)}`,
  };
}

/** Re-prompt when pickup arrives as text. Matching needs coordinates. */
export function needLocation(lang: Lang): OutMessage {
  return { kind: 'location_request', body: t('need_location', lang) };
}

/**
 * "Did you mean X?" for one strong match. The id is carried on the button, so
 * the rider's tap resolves the same place without another lookup key; the
 * name shown is already in the rider's language.
 */
export function didYouMean(
  lang: Lang,
  kind: 'place' | 'area',
  id: string,
  name: string,
): OutMessage {
  return {
    kind: 'buttons',
    body: t('did_you_mean', lang, { name }),
    buttons: [
      { id: `${kind}_yes_${id}`, title: t('yes_that_one', lang).slice(0, 20) },
      { id: 'place_no', title: t('no_keep_typing', lang).slice(0, 20) },
    ],
  };
}

/** Several plausible matches: a short list plus "keep what I typed". */
export function placeSuggestions(
  lang: Lang,
  rows: Array<{ id: string; kind: string; name: string }>,
): OutMessage {
  return {
    kind: 'list',
    body: t('which_place', lang),
    button: t('pick_one', lang),
    sections: [
      {
        title: t('pick_one', lang),
        rows: [
          ...rows.map((r) => ({ id: `${r.kind}_pick_${r.id}`, title: r.name })),
          { id: 'place_no', title: t('keep_typed', lang) },
        ],
      },
    ],
  };
}

/**
 * The drop step's text prompt. It is not a location request: the drop may be a
 * place, an area or typed text, and Send Location was removed from this step
 * (D6). A rider who sends a location anyway is still accepted.
 */
export function askDrop(lang: Lang): OutMessage {
  return {
    kind: 'text',
    body: `${t('ask_drop', lang)}\n\n${t('location_hint_type', lang)}`,
  };
}

export function tripConfirm(
  lang: Lang,
  pickup: string,
  drop: string,
  distanceKm: number | null,
  scheduling = false,
): OutMessage {
  return {
    kind: 'buttons',
    body: t('confirm_card', lang, {
      pickup,
      drop,
      // Always with a unit ("About 2.4 km" / "About 400 m"), never a bare number.
      distance: distanceKm != null ? t('confirm_distance', lang, { distance: formatDistance(distanceKm) }) : '',
    }),
    // Scheduling is hidden while supply is thin - one clear action is better
    // than two, and an unfulfilled scheduled trip costs more trust than it buys.
    buttons: scheduling
      ? [btn('book_now', 'book_now', lang), btn('schedule', 'schedule', lang), btn('cancel_booking', 'cancel_booking', lang)]
      : [btn('book_now', 'book_now', lang), btn('cancel_booking', 'cancel_booking', lang)],
  };
}

/** Rolling 3-hour slots, each labelled with its day ("3–6 PM today"). */
export function scheduleSlot(lang: Lang, slots: ScheduleSlot[], now: Date): OutMessage {
  const today = istYmd(now);
  return {
    kind: 'list',
    body: t('schedule_slot', lang),
    button: t('choose_time', lang),
    sections: [
      {
        title: t('choose_time', lang),
        rows: slots.map((s) => ({
          id: `slot_${ymdKey(s.ymd)}_${s.start}`,
          title: `${slotLabel(s.start)} ${dayWord(today, s.ymd, lang)}`,
        })),
      },
    ],
  };
}

/** One day word for a slot/row label. Rolls at most into tomorrow. */
function dayWord(today: Ymd, ymd: Ymd, lang: Lang): string {
  return dayDiff(today, ymd) <= 0 ? t('today', lang) : t('tomorrow', lang);
}

/** Sent when an early-morning trip will be offered to drivers the evening before. */
export function overnightNote(lang: Lang): OutMessage {
  return { kind: 'text', body: t('schedule_overnight_note', lang) };
}

/** Sent shortly before an overnight pickup that still has no driver. */
export function scheduleAtRisk(lang: Lang, time: string, phone: string | null): OutMessage {
  return { kind: 'text', body: t('schedule_at_risk', lang, { time }) + callSuffix(lang, phone) };
}

/**
 * The exact hours inside a chosen slot. One list, at most 3 rows, labelled in
 * 12-hour form and carrying the day.
 */
export function scheduleHour(lang: Lang, ymd: Ymd, hours: number[], now: Date): OutMessage {
  const word = dayWord(istYmd(now), ymd, lang);
  return {
    kind: 'list',
    body: t('schedule_hour', lang),
    button: t('schedule_hour', lang),
    sections: [
      {
        title: t('schedule_hour', lang),
        rows: hours.map((h) => ({
          id: `hour_${ymdKey(ymd)}_${h}`,
          title: `${hourLabel(h)} ${word}`,
        })),
      },
    ],
  };
}

/**
 * Carries a Cancel button - a rider must never have to type "cancel".
 * `notified` is the driver count dispatch actually reached, or undefined when
 * it is not known yet (scheduled trip, leads still held back).
 */
export function findingAuto(lang: Lang, tripId: string, notified?: number): OutMessage {
  const body =
    notified == null
      ? t('finding_auto', lang)
      : t(notified === 1 ? 'finding_auto_told_one' : 'finding_auto_told', lang, {
          count: notified,
        });
  return {
    kind: 'buttons',
    body,
    buttons: [btn('cancel', `cancel_trip_${tripId}`, lang)],
  };
}

export interface QuoteListItem {
  id: string;
  name: string;
  vehicle: string;
  amountPaise: Paise;
  rating: number;
}

/** One tappable list of pending quotes. WhatsApp caps a list at 10 rows, so we
 *  show 9 quotes plus Cancel. Each new quote re-sends the whole list. */
export function quoteList(
  lang: Lang,
  tripId: string,
  quotes: QuoteListItem[],
  windowClosed: boolean,
  askedDrivers = 0,
): OutMessage {
  const shown = quotes.slice(0, 9);
  const key = windowClosed
    ? 'quote_list_closed'
    : quotes.length === 1
      ? 'quote_list_body_one'
      : shown.length < quotes.length
        ? 'quote_list_body_more'
        : 'quote_list_body';
  // A lone quote has nothing to compare against: say how many drivers were
  // asked and that waiting can bring more, while the request is still open.
  const waitHint =
    !windowClosed && quotes.length === 1 && askedDrivers > 0
      ? `\n${
          askedDrivers > 1
            ? t('quote_wait_hint', lang, { asked: askedDrivers })
            : t('quote_wait_hint_one', lang)
        }`
      : '';
  return {
    kind: 'list',
    body: `${t(key, lang, { count: quotes.length, shown: shown.length })}${waitHint}\n\n_${t('quote_explain', lang)}_`,
    button: t('pick_auto', lang),
    sections: [
      {
        title: t('quote_list_title', lang),
        rows: shown.map((q) => ({
          id: `accept_quote_${q.id}`,
          // Price first: a long driver name must never cut off the amount.
          title: `${formatRupees(q.amountPaise)} · ${q.name}`,
          // A labelled rating, not a bare number - otherwise
          // "KA-05-1234 · 4.5" could read as anything.
          description: `${q.vehicle} · ${
            q.rating > 0
              ? t('quote_rating', lang, { rating: q.rating.toFixed(1) })
              : t('new_driver', lang)
          }`,
        })),
      },
      // Cancel is destructive: its own section keeps it away from the quotes
      // a rider is scanning (UX-058).
      { title: t('actions', lang), rows: [{ id: `cancel_trip_${tripId}`, title: t('cancel', lang) }] },
    ],
  };
}

export function noQuotes(lang: Lang, tripId: string): OutMessage {
  return {
    kind: 'buttons',
    body: t('no_quotes', lang),
    buttons: [
      btn('try_again', `retry_${tripId}`, lang),
      btn('change_details', `change_trip_${tripId}`, lang),
    ],
  };
}

/** The rider had quotes and a deadline to pick, and did not. */
export function pickTimeout(lang: Lang, tripId: string): OutMessage {
  return {
    kind: 'buttons',
    body: t('pick_timeout', lang),
    buttons: [
      btn('try_again', `retry_${tripId}`, lang),
      btn('change_details', `change_trip_${tripId}`, lang),
    ],
  };
}

/** A rider's chosen driver was taken by another rider first. */
export function driverTaken(lang: Lang): OutMessage {
  return { kind: 'text', body: t('driver_taken', lang) };
}

/** Our sends failed - distinct from "no autos here" and "nobody quoted". */
export function couldNotSend(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('could_not_send', lang),
    buttons: [btn('menu_help', 'help', lang)],
  };
}

/** Nobody was even notified - distinct from "notified but nobody quoted". */
export function noCover(lang: Lang, tripId: string): OutMessage {
  return {
    kind: 'buttons',
    body: t('no_cover', lang),
    buttons: [
      btn('try_again', `retry_${tripId}`, lang),
      btn('change_details', `change_trip_${tripId}`, lang),
    ],
  };
}

export function assignedRider(
  lang: Lang,
  name: string,
  vehicle: string,
  phone: string,
  code: string,
  tripId: string,
  farePaise: number | null,
): OutMessage {
  return {
    kind: 'buttons',
    body: t('assigned_rider', lang, {
      name,
      vehicle,
      phone,
      code,
      fare: farePaise != null ? formatRupees(farePaise as Paise) : '-',
    }),
    // Two reply buttons fit the limit: the rider can always leave or get help.
    buttons: [btn('cancel', `cancel_trip_${tripId}`, lang), btn('menu_help', 'help', lang)],
  };
}

export function driverArrived(lang: Lang, name: string): OutMessage {
  return { kind: 'text', body: t('driver_arrived', lang, { name }) };
}

export function tripStarted(lang: Lang): OutMessage {
  return { kind: 'text', body: t('trip_started', lang) };
}

export function completionConfirm(lang: Lang, name: string, farePaise?: number | null): OutMessage {
  const fare = farePaise != null ? `\n\n${t('agreed_fare', lang, { fare: formatRupees(farePaise as Paise) })}` : '';
  return {
    kind: 'buttons',
    body: t('done_confirm', lang, { name }) + fare,
    // A plain "No" was too easy to tap and hid its consequence. "Report a
    // problem" says what it does. Yes comes first: confirming a normal ride is
    // the common action, and the first button is the one people reach for.
    buttons: [btn('yes', 'confirm_yes', lang), btn('report_problem', 'report_problem', lang)],
  };
}

export function disputed(lang: Lang, phone: string | null): OutMessage {
  return { kind: 'text', body: t('disputed', lang) + callSuffix(lang, phone) };
}

export function disputeResolved(lang: Lang): OutMessage {
  return { kind: 'text', body: t('dispute_resolved', lang) };
}

/** Answer to "help". Always replies - a helpline that stays silent is worse
 *  than none, so with no number configured it falls back to the chat itself. */
export function helpReply(lang: Lang, phone: string | null, appUrl = ''): OutMessage {
  const body = phone ? t('help_reply', lang, { phone }) : t('help_no_number', lang);
  // The driver app link is optional: only drivers get it, and only when
  // DRIVER_APP_URL is configured.
  return {
    kind: 'text',
    body: appUrl ? `${body}\n\n${t('help_driver_app', lang, { url: appUrl })}` : body,
  };
}

export function rateList(lang: Lang, name: string): OutMessage {
  return {
    kind: 'buttons',
    body: t('rate_prompt', lang, { name }),
    buttons: [
      { id: 'rate_1', title: '★1' },
      { id: 'rate_3', title: '★3' },
      { id: 'rate_5', title: '★5' },
    ],
  };
}

export function thanksForRating(lang: Lang): OutMessage {
  return { kind: 'text', body: t('thanks_rating', lang) };
}

/** The office closed the trip from the dashboard. */
export function officeClosed(
  lang: Lang,
  kind: 'cancelled' | 'completed' | 'expired',
): OutMessage {
  const key =
    kind === 'cancelled'
      ? 'office_cancelled'
      : kind === 'completed'
        ? 'office_completed'
        : 'office_expired';
  return { kind: 'text', body: t(key, lang) };
}

export function officeClosedDriver(lang: Lang): OutMessage {
  return { kind: 'text', body: t('office_closed_driver', lang) };
}

/** Predefined reasons; the last row asks for a typed reason instead. */
export function cancelReasonList(lang: Lang, kind: 'rider' | 'driver'): OutMessage {
  const rows =
    kind === 'rider'
      ? [
          ['reason_got_another_auto', 'creason_got_another_auto'],
          ['reason_changed_mind', 'creason_changed_mind'],
          ['reason_long_wait', 'creason_long_wait'],
          ['reason_mistake', 'creason_mistake'],
        ]
      : [
          ['reason_unreachable', 'creason_unreachable'],
          ['reason_too_far', 'creason_too_far'],
          ['reason_vehicle_problem', 'creason_vehicle_problem'],
          ['reason_not_available', 'creason_not_available'],
        ];
  return {
    kind: 'list',
    body: t(kind === 'rider' ? 'cancel_reason_prompt_rider' : 'cancel_reason_prompt', lang),
    button: t('cancel_reason_title', lang),
    sections: [
      {
        title: t('cancel_reason_title', lang),
        // Tap-only on both sides: no typed "Other" reason.
        rows: rows.map(([key, id]) => ({ id, title: t(key, lang) })),
      },
    ],
  };
}

export function cancelReasonTyped(lang: Lang): OutMessage {
  return { kind: 'text', body: t('cancel_reason_typed_prompt', lang) };
}

export function driverDroppedOut(lang: Lang, tripId: string): OutMessage {
  // The rider is put back in the search, so the message must carry its own way
  // out: the Cancel button on older messages may be pages up.
  return {
    kind: 'buttons',
    body: t('driver_dropped_out', lang),
    buttons: [btn('cancel', `cancel_trip_${tripId}`, lang)],
  };
}

export function cancelConfirm(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('cancel_confirm', lang),
    // Explicit labels: the trip is cancelled the moment Yes is tapped, before
    // any reason is asked, so the buttons must say exactly what happens.
    buttons: [btn('yes_cancel_trip', 'cancel_yes', lang), btn('keep_auto', 'cancel_no', lang)],
  };
}

// ─────────────────────────── Driver ───────────────────────────

/** Driver app sign-in: replies to the `LOGIN <code>` message. */
export function appLoginOk(lang: Lang): OutMessage {
  return { kind: 'text', body: t('app_login_ok', lang) };
}

export function appLoginBadCode(lang: Lang): OutMessage {
  return { kind: 'text', body: t('app_login_bad_code', lang) };
}

export function appLoginNotDriver(lang: Lang): OutMessage {
  return { kind: 'text', body: t('app_login_not_driver', lang) };
}

export function askDriverName(lang: Lang): OutMessage {
  return { kind: 'text', body: t('ask_driver_name', lang) };
}

export function askVehicle(lang: Lang): OutMessage {
  return { kind: 'text', body: t('ask_vehicle', lang) };
}

export function askBaseLocation(lang: Lang): OutMessage {
  return {
    kind: 'location_request',
    body: `${t('ask_base_location', lang)}\n\n${t('location_hint_select', lang)}`,
  };
}

/** Re-prompt when a base location arrives as text. Matching needs coordinates. */
export function needBaseLocation(lang: Lang): OutMessage {
  return { kind: 'location_request', body: t('need_base_location', lang) };
}

export function askRadius(lang: Lang, options: number[]): OutMessage {
  return {
    kind: 'buttons',
    body: t('ask_radius', lang),
    buttons: options.slice(0, 3).map((n) => ({
      id: `radius_${n}`,
      title: t('radius_km', lang, { n }),
    })),
  };
}

export function kycPrompt(lang: Lang, step: 'front' | 'back' | 'license' | 'selfie'): OutMessage {
  const key = { front: 'kyc_front', back: 'kyc_back', license: 'kyc_license', selfie: 'kyc_selfie' }[step];
  return {
    kind: 'buttons',
    body: t(key, lang),
    buttons: [btn('skip', 'skip_kyc', lang)],
  };
}

export function kycReceived(lang: Lang): OutMessage {
  return { kind: 'text', body: t('kyc_received', lang) };
}

export function kycSubmitted(lang: Lang): OutMessage {
  return { kind: 'text', body: t('kyc_submitted', lang) };
}

/** Sent by the office when they approve a driver's KYC. */
export function kycVerified(lang: Lang): OutMessage {
  return { kind: 'text', body: t('kyc_verified', lang) };
}

export function kycRejected(lang: Lang, phone: string | null): OutMessage {
  return { kind: 'text', body: t('kyc_rejected', lang) + callSuffix(lang, phone) };
}

/**
 * Closing message after any completed action. Tells a low-literacy user what
 * to do next instead of leaving them at a dead end.
 */
export function postComplete(lang: Lang): OutMessage {
  return { kind: 'text', body: t('post_complete', lang) };
}

export function pendingApproval(lang: Lang): OutMessage {
  return { kind: 'text', body: t('pending_approval', lang) };
}

export function needImage(lang: Lang): OutMessage {
  return { kind: 'text', body: t('kyc_need_image', lang) };
}

/** The upload failed on our side - say so rather than re-prompting. */
export function kycUploadFailed(lang: Lang): OutMessage {
  return { kind: 'text', body: t('kyc_upload_failed', lang) };
}

export function leadMessage(
  lang: Lang,
  tripId: string,
  from: string,
  nearText: string,
  to: string,
  distanceText: string,
  when: string,
): OutMessage {
  return {
    kind: 'buttons',
    body: `${t('lead', lang, { from, near: nearText, to, distance: distanceText ? t('lead_distance', lang, { distance: distanceText }) : '', when })}\n${t('quote_hint', lang)}`,
    buttons: [btn('quote_btn', `quote_${tripId}`, lang)],
  };
}

export function quoteSent(lang: Lang, amountPaise: Paise): OutMessage {
  return { kind: 'text', body: t('quote_sent', lang, { amount: formatRupees(amountPaise) }) };
}

export function quoteInvalid(lang: Lang): OutMessage {
  return { kind: 'text', body: t('quote_invalid', lang) };
}

export function alreadyQuoted(lang: Lang, amountPaise: Paise): OutMessage {
  return { kind: 'text', body: t('already_quoted', lang, { amount: formatRupees(amountPaise) }) };
}

export function tripTaken(lang: Lang): OutMessage {
  return { kind: 'text', body: t('trip_taken', lang) };
}

/** Distinct from "taken": nobody took it, the rider's window just closed. */
export function tripExpired(lang: Lang): OutMessage {
  return { kind: 'text', body: t('trip_expired', lang) };
}

/** Deep link straight into turn-by-turn navigation. */
export function navigateTo(lang: Lang, kind: 'pickup' | 'drop', lat: number, lng: number): OutMessage {
  return {
    kind: 'cta_url',
    body: t(kind === 'pickup' ? 'navigate_pickup' : 'navigate_drop', lang),
    button: t('navigate', lang),
    url: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
  };
}

export function quotePrompt(lang: Lang): OutMessage {
  return { kind: 'text', body: t('quote_prompt', lang) };
}

export function youGotTrip(
  lang: Lang,
  amountPaise: Paise,
  rider: string,
  phone: string,
  pickup: string,
  tripId: string,
  drop?: string | null,
  dropPinned = true,
): OutMessage {
  const dropLine = drop
    ? `\n\n*${t('drop_label', lang)}*\n${drop}${dropPinned ? '' : `\n${t('drop_unpinned_hint', lang)}`}`
    : '';
  return {
    kind: 'buttons',
    body:
      t('you_got_trip', lang, {
        amount: formatRupees(amountPaise),
        rider: rider.trim() || t('rider_generic', lang),
        phone,
        pickup,
      }) + dropLine,
    footer: t('start_hint', lang),
    buttons: [
      btn('start_btn', 'start_trip', lang),
      btn('cancel', `cancel_trip_${tripId}`, lang),
    ],
  };
}

/**
 * After a driver wins a ride, his other pending quotes were withdrawn (he can
 * only be on one ride). Said plainly so the vanished rides are not a mystery.
 */
export function otherQuotesWithdrawn(lang: Lang): OutMessage {
  return { kind: 'text', body: t('other_quotes_withdrawn', lang) };
}

export function askStart(lang: Lang, tripId: string): OutMessage {
  return {
    kind: 'buttons',
    body: t('ask_start', lang),
    buttons: [
      btn('start_btn', 'start_trip', lang),
      btn('cancel', `cancel_trip_${tripId}`, lang),
    ],
  };
}

export function askArrived(lang: Lang, tripId: string): OutMessage {
  return {
    kind: 'buttons',
    body: t('ask_arrived', lang),
    buttons: [
      btn('arrived_btn', 'arrived', lang),
      btn('cancel', `cancel_trip_${tripId}`, lang),
    ],
  };
}

export function riderEnRoute(lang: Lang, name: string, vehicle: string): OutMessage {
  return { kind: 'text', body: t('rider_en_route', lang, { name, vehicle }) };
}

/** The assigned auto has not started - remind the rider and offer a way out. */
export function driverNoShow(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('driver_no_show', lang),
    buttons: [btn('find_another_auto', 'find_another_auto', lang), btn('menu_help', 'help', lang)],
  };
}

/**
 * The code prompt. With the rider's number it repeats it alone on its own line
 * (clients auto-link that) so a driver at the pickup can call her - never as an
 * empty "call:" line when there is no number.
 */
export function askOtp(
  lang: Lang,
  riderPhone?: string | null,
  tripId?: string | null,
): OutMessage {
  const call = riderPhone ? `\n\n${t('ask_otp_call', lang, { phone: riderPhone })}` : '';
  const body = t('ask_otp', lang) + call;
  // With a trip there is also a way out: a driver who cannot reach the rider
  // must not be trapped in this state (UX-063).
  if (tripId) {
    return { kind: 'buttons', body, buttons: [btn('cancel', `cancel_trip_${tripId}`, lang)] };
  }
  return { kind: 'text', body };
}

/** What a driver reads after dropping the rider: the trip is over, this is owed. */
export function driverComplete(lang: Lang, farePaise?: number | null): OutMessage {
  const fare =
    farePaise != null ? `\n\n${t('collect_fare', lang, { fare: formatRupees(farePaise as Paise) })}` : '';
  return { kind: 'text', body: t('driver_trip_done', lang) + fare };
}

/** Carries the DONE button: the driver must be able to end the trip
 *  without knowing to type DONE. */
export function otpOk(lang: Lang, drop?: string | null): OutMessage {
  return {
    kind: 'buttons',
    body: t('otp_ok', lang) + (drop ? `\n\n*${t('drop_label', lang)}:* ${drop}` : ''),
    buttons: [btn('trip_done', 'trip_done', lang)],
  };
}

export function otpWrong(lang: Lang): OutMessage {
  return { kind: 'text', body: t('otp_wrong', lang) };
}

export function otpBlocked(lang: Lang, phone: string | null): OutMessage {
  return { kind: 'text', body: t('otp_blocked', lang) + callSuffix(lang, phone) };
}

export function askDone(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('ask_done', lang),
    buttons: [btn('trip_done', 'trip_done', lang)],
  };
}

/** Self-signup is off: the office finishes setup in person. */
export function driverSetupByOffice(lang: Lang): OutMessage {
  return { kind: 'text', body: t('driver_setup_by_office', lang) };
}

export function driverCancelled(lang: Lang): OutMessage {
  return { kind: 'text', body: t('driver_cancelled', lang) };
}

export function updateBase(lang: Lang): OutMessage {
  return {
    kind: 'buttons',
    body: t('update_base', lang),
    buttons: [btn('yes', 'base_yes', lang), btn('no', 'base_no', lang)],
  };
}

export function baseUpdated(lang: Lang): OutMessage {
  return { kind: 'text', body: t('base_updated', lang) };
}

export function driverHelp(lang: Lang): OutMessage {
  return { kind: 'text', body: t('driver_help', lang) };
}

/** A driver at rest: Help and Language. Quoting is the Quote button on a lead. */
export function driverMenu(lang: Lang, openTrips: number): OutMessage {
  const buttons: Button[] = [btn('menu_help', 'help', lang), btn('menu_language', 'language', lang)];
  return {
    kind: 'buttons',
    body:
      openTrips > 0
        ? t('driver_menu_open', lang, { n: openTrips })
        : t('driver_menu_none', lang),
    buttons,
  };
}
