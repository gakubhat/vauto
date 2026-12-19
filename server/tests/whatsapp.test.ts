import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { t, T, type Lang } from '../src/whatsapp/i18n';
import * as tpl from '../src/whatsapp/templates';
import { renderWhatsApp } from '../src/whatsapp/api';
import { nextSlots } from '../src/lib/schedule';
import { nominatimLabel, shortenAddress } from '../src/lib/geocode';
import { formatRupees } from '../src/lib/money';

/**
 * WhatsApp rejects the whole message when a label is too long, and silently
 * shows the raw id when a translation key is missing. Both shipped to real
 * users, so both are asserted here rather than trusted.
 *
 * Pure - no database, no network.
 */

const ROOT = path.resolve(process.cwd(), '..');
const templatesSrc = fs.readFileSync(
  path.join(ROOT, 'server/src/whatsapp/templates.ts'),
  'utf8',
);

const LANGS: Lang[] = ['english', 'kannada'];
const TRIP = '11111111-1111-1111-1111-111111111111';
const HELPLINE = '+91 94482 67561';
// 3 Oct 2026, 2:30 PM IST - fixed so slot labels are deterministic.
const NOW = new Date('2026-10-03T09:00:00.000Z');
const YMD = { y: 2026, mo: 9, d: 3 };

/** WhatsApp's hard caps: reply button 20, list row 24, list section title 24. */
const LIMITS = { button: 20, row: 24, section: 24 };

function payload(msg: ReturnType<typeof tpl.askDone>): any {
  return renderWhatsApp('+910000000000', msg);
}

/** The text body of a text/buttons/list message, narrowed for the type checker. */
function bodyOf(msg: ReturnType<typeof tpl.askDone>): string {
  return 'body' in msg ? msg.body : '';
}

function allMessages(): Array<[string, any]> {
  const out: Array<[string, any]> = [];
  for (const lang of LANGS) {
    out.push(
      ['roleSelection', tpl.roleSelection(lang)],
      ['riderReady', tpl.riderReady(lang)],
      ['riderMenu', tpl.riderMenu(lang)],
      ['dropOptions', tpl.dropOptions(lang)],
      ['pickupOptions', tpl.pickupOptions(lang)],
      ['tripConfirm', tpl.tripConfirm(lang, 'A', 'B', 2, true)],
      ['scheduleSlot', tpl.scheduleSlot(lang, nextSlots(NOW), NOW)],
      ['findingAuto', tpl.findingAuto(lang, TRIP, 3)],
      ['noQuotes', tpl.noQuotes(lang, TRIP)],
      ['pickTimeout', tpl.pickTimeout(lang, TRIP)],
      ['driverTaken', tpl.driverTaken(lang)],
      ['noCover', tpl.noCover(lang, TRIP)],
      ['assignedRider', tpl.assignedRider(lang, 'N', 'V', 'P', '1234', TRIP, 7000)],
      ['completionConfirm', tpl.completionConfirm(lang, 'N')],
      ['disputed', tpl.disputed(lang, HELPLINE)],
      ['otpBlocked', tpl.otpBlocked(lang, HELPLINE)],
      ['kycRejected', tpl.kycRejected(lang, HELPLINE)],
      ['helpReply', tpl.helpReply(lang, HELPLINE)],
      ['cancelConfirm', tpl.cancelConfirm(lang)],
      ['kycPrompt', tpl.kycPrompt(lang, 'front')],
      ['kycPrompt-license', tpl.kycPrompt(lang, 'license')],
      ['leadMessage', tpl.leadMessage(lang, TRIP, 'F', 'N', 'T', '2 km', 'Now')],
      ['youGotTrip', tpl.youGotTrip(lang, 7000, 'R', 'P', 'PU', TRIP)],
      ['otherQuotesWithdrawn', tpl.otherQuotesWithdrawn(lang)],
      ['askStart', tpl.askStart(lang, TRIP)],
      ['askArrived', tpl.askArrived(lang, TRIP)],
      ['otpOk', tpl.otpOk(lang)],
      ['askDone', tpl.askDone(lang)],
      ['driverMenu-open', tpl.driverMenu(lang, 2)],
      ['driverMenu-none', tpl.driverMenu(lang, 0)],
      ['updateBase', tpl.updateBase(lang)],
      ['scheduleHour', tpl.scheduleHour(lang, YMD, [15, 16, 17], NOW)],
      ['overnightNote', tpl.overnightNote(lang)],
      ['scheduleAtRisk', tpl.scheduleAtRisk(lang, '5:00 AM', HELPLINE)],
      ['cancelReasonList-rider', tpl.cancelReasonList(lang, 'rider')],
      ['cancelReasonList-driver', tpl.cancelReasonList(lang, 'driver')],
      [
        'quoteList',
        tpl.quoteList(
          lang,
          TRIP,
          [{ id: 'q', name: 'Ramesh', vehicle: 'KA-05-1234', amountPaise: 7000, rating: 4.5 }],
          false,
        ),
      ],
    );
  }
  return out;
}

describe('whatsapp message labels', () => {
  it('every button label key exists in i18n', () => {
    const keys = [...new Set([...templatesSrc.matchAll(/btn\('([a-z_]+)'/g)].map((m) => m[1]))];
    // t() echoes the key back when it is missing - that is exactly how the
    // DONE button shipped reading "trip_done".
    const missing = keys.filter((k) => t(k, 'english') === k || t(k, 'kannada') === k);
    expect(missing).toEqual([]);
  });

  it('the DONE button reads as words, not the raw id', () => {
    for (const lang of LANGS) {
      const p = payload(tpl.askDone(lang));
      expect(p.interactive.action.buttons[0].reply.title).not.toBe('trip_done');
      expect(p.interactive.action.buttons[0].reply.title.length).toBeGreaterThan(0);
    }
  });

  it('hides the Schedule button unless scheduling is enabled', () => {
    const off = payload(tpl.tripConfirm('english', 'A', 'B', 2));
    expect(off.interactive.action.buttons.map((b: { reply: { id: string } }) => b.reply.id)).toEqual([
      'book_now',
      'cancel_booking',
    ]);
    const on = payload(tpl.tripConfirm('english', 'A', 'B', 2, true));
    expect(on.interactive.action.buttons.map((b: { reply: { id: string } }) => b.reply.id)).toEqual([
      'book_now',
      'schedule',
      'cancel_booking',
    ]);
  });

  it('cancel reason list section title fits the 24-char cap', () => {
    // Meta rejects the whole message with 131009 when this is too long, so the
    // driver never receives the cancellation prompt at all.
    for (const lang of LANGS) {
      const p = payload(tpl.cancelReasonList(lang, 'driver'));
      expect(p.interactive.action.sections[0].title.length).toBeLessThanOrEqual(LIMITS.section);
      expect(p.interactive.action.button.length).toBeLessThanOrEqual(LIMITS.button);
    }
  });

  it('every "contact the office" message carries the helpline number', () => {
    // A user sent to a human with no number to dial is a dead end.
    for (const lang of LANGS) {
      const withPhone: Array<[string, any]> = [
        ['disputed', tpl.disputed(lang, HELPLINE)],
        ['otpBlocked', tpl.otpBlocked(lang, HELPLINE)],
        ['kycRejected', tpl.kycRejected(lang, HELPLINE)],
        ['helpReply', tpl.helpReply(lang, HELPLINE)],
      ];
      for (const [name, msg] of withPhone) {
        expect(msg.body, `${name} (${lang})`).toContain(HELPLINE);
      }
      // And with nothing configured it must still say something useful.
      expect(tpl.helpReply(lang, null).body.length).toBeGreaterThan(10);
    }
  });

  it('adds the driver app link to help only when one is configured', () => {
    const APP = 'https://vauto.example/driver/';
    for (const lang of LANGS) {
      const withLink = tpl.helpReply(lang, HELPLINE, APP);
      expect(withLink.body).toContain(APP);
      expect(withLink.body).toContain(HELPLINE);
      // Without it the reply is the plain helpline text - no empty line, no dash.
      expect(tpl.helpReply(lang, HELPLINE).body).not.toContain('http');
      expect(tpl.helpReply(lang, null, APP).body).toContain(APP);
    }
  });

  it('never shows "call: -" when the helpline is unset', () => {
    // A dash where a phone number belongs reads as a broken app.
    for (const lang of LANGS) {
      const msgs = [
        tpl.disputed(lang, null),
        tpl.otpBlocked(lang, null),
        tpl.kycRejected(lang, null),
        tpl.scheduleAtRisk(lang, '9:00 AM', null),
      ];
      for (const m of msgs) expect(bodyOf(m)).not.toMatch(/call:\s*-/i);
    }
  });

  it('shows distance with a unit on the confirm card', () => {
    const km = tpl.tripConfirm('english', 'A', 'B', 2.4);
    const m = tpl.tripConfirm('english', 'A', 'B', 0.4);
    expect(bodyOf(km)).toContain('km');
    expect(bodyOf(m)).toContain(' m');
    expect(bodyOf(km)).not.toMatch(/About 2\.4(?!\d* ?km)/);
  });

  it('tells the rider on the confirm card that drivers will quote', () => {
    const body = bodyOf(tpl.tripConfirm('english', 'A', 'B', 2));
    expect(body).toContain('drivers send their prices');
    // It must set the expectation without anchoring a price.
    expect(body).not.toMatch(/₹/);
  });

  it('tells the driver what happens after a quote', () => {
    const body = bodyOf(tpl.quoteSent('english', 7000));
    // UX-054: what the price does next, and what it cannot do.
    expect(body).toContain('stands until');
    expect(body).toContain('cannot change it');
    expect(body).toContain('other trips');
  });

  it('no label in any message exceeds the WhatsApp caps', () => {
    const over: string[] = [];
    for (const [name, msg] of allMessages()) {
      const p = payload(msg);
      for (const b of p.interactive?.action?.buttons ?? []) {
        if (b.reply.title.length > LIMITS.button) over.push(`${name} button "${b.reply.title}"`);
      }
      for (const s of p.interactive?.action?.sections ?? []) {
        if ((s.title ?? '').length > LIMITS.section) over.push(`${name} section "${s.title}"`);
        for (const r of s.rows ?? []) {
          if (r.title.length > LIMITS.row) over.push(`${name} row "${r.title}"`);
        }
      }
    }
    expect(over).toEqual([]);
  });

  it("no list message exceeds WhatsApp's 10-row cap", () => {
    // Meta rejects the WHOLE list message over 10 rows (across all sections),
    // so the user receives nothing. Keep this guard: the 06:00-22:00 hour
    // picker shipped with 17 rows and was silently dropped.
    const over: string[] = [];
    for (const [name, msg] of allMessages()) {
      const p = payload(msg);
      if (p.interactive?.type !== 'list') continue;
      const rows = (p.interactive.action.sections ?? []).reduce(
        (n: number, s: { rows?: unknown[] }) => n + (s.rows?.length ?? 0),
        0,
      );
      if (rows > 10) over.push(`${name} has ${rows} rows`);
    }
    expect(over).toEqual([]);
  });
});

/**
 * The lead shipped with an unclosed `_` before the near distance and, when the
 * drop has no coordinates, an empty "(approximately )" - both read to the
 * driver on his first lead (docs/reviews/ux-issues.md, UX-030).
 */
describe('lead copy', () => {
  it('never leaves an unclosed marker or an empty parenthetical', () => {
    for (const lang of LANGS) {
      const withDistance = bodyOf(tpl.leadMessage(lang, TRIP, 'F', '500 m', 'T', '1.2 km', 'Now'));
      expect(withDistance, lang).not.toContain('_');
      // UX-052: the To distance is the ride length, and says so.
      expect(withDistance, lang).toContain(
        lang === 'kannada' ? '(ಸುಮಾರು 1.2 km ಪ್ರಯಾಣ)' : '(About 1.2 km ride)',
      );
      expect(withDistance, lang).toContain(lang === 'kannada' ? 'ನಿಮ್ಮಿಂದ 500 m ದೂರ' : '500 m from you');

      // No drop coordinates: say nothing about the distance rather than
      // rendering "(approximately )" with nothing in it.
      const noDistance = bodyOf(tpl.leadMessage(lang, TRIP, 'F', '500 m', 'T', '', 'Now'));
      expect(noDistance, lang).not.toContain('_');
      expect(noDistance, lang).not.toMatch(/\(\s*\)/);
      expect(noDistance, lang).not.toContain('ಸುಮಾರು');
      expect(noDistance, lang).not.toContain('About');
      // One blank line at most between the trip and the quote hint.
      expect(noDistance, lang).not.toContain('\n\n\n');
    }
  });
});

describe('place picker copy', () => {
  const list = (msg: ReturnType<typeof tpl.placeList>) => {
    if (msg.kind !== 'list') throw new Error('expected a list');
    return { body: msg.body, rows: msg.sections.flatMap((s) => s.rows) };
  };

  it('describes what Choose area does', () => {
    for (const lang of LANGS) {
      const { rows } = list(
        tpl.placeList(lang, {
          step: 'pickup',
          view: 'town',
          places: [],
          hasAreas: true,
          hasMore: false,
          hasPrev: false,
        }),
      );
      const row = rows.find((r) => r.id === 'choose_area');
      expect(row?.description, lang).toBeTruthy();
      expect(row?.description, lang).toMatch(lang === 'kannada' ? /ಏರಿಯಾ/ : /area/i);
    }
  });

  it('never promises Use area at pickup', () => {
    for (const lang of LANGS) {
      const { body, rows } = list(
        tpl.placeList(lang, {
          step: 'pickup',
          view: 'area',
          places: [],
          hasAreas: true,
          hasMore: false,
          hasPrev: false,
          localityName: 'City Centre',
        }),
      );
      expect(rows.some((r) => r.id === 'use_area'), lang).toBe(false);
      expect(body, lang).not.toContain(t('use_area', lang, { area: 'City Centre' }));
    }
  });

  it('tells the rider the driver will ask for the code', () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.assignedRider(lang, 'Ramesh', 'KA-01', '+919876543210', '1234', TRIP, 7000));
      expect(body, lang).toMatch(lang === 'kannada' ? /ಕೇಳುತ್ತಾರೆ/ : /will ask/);
      expect(body, lang).toContain('1234');
    }
  });

  it('names the drop on the trip card and when the ride starts, and omits it cleanly', () => {
    for (const lang of LANGS) {
      const card = bodyOf(tpl.youGotTrip(lang, 7000, 'Sita', '+919876543210', 'Bus Stand', TRIP, 'Jubilee Circle'));
      expect(card, lang).toContain('Jubilee Circle');
      const started = bodyOf(tpl.otpOk(lang, 'Jubilee Circle'));
      expect(started, lang).toContain('Jubilee Circle');
      expect(bodyOf(tpl.otpOk(lang)), lang).not.toContain(t('drop_label', lang));
    }
  });

  it('warns the driver when the drop has no exact point, and gives the call number', () => {
    for (const lang of LANGS) {
      const unpinned = bodyOf(
        tpl.youGotTrip(lang, 7000, 'Sita', '+919876543210', 'Bus Stand', TRIP, 'City Centre', false),
      );
      expect(unpinned, lang).toContain(t('drop_unpinned_hint', lang));
      expect(unpinned, lang).toContain('+919876543210');
      const pinned = bodyOf(
        tpl.youGotTrip(lang, 7000, 'Sita', '+919876543210', 'Bus Stand', TRIP, 'Jubilee Circle', true),
      );
      expect(pinned, lang).not.toContain(t('drop_unpinned_hint', lang));
    }
  });
});

describe('driver welcome and suggestions', () => {
  it('keeps a new driver welcome short', () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.driverSetupByOffice(lang));
      // A wall of text before he has done anything is the issue (UX-047).
      expect(body.split('\n').filter((l) => l.trim()).length, lang).toBeLessThanOrEqual(6);
      expect(body.length, lang).toBeLessThan(320);
      expect(body, lang).toMatch(lang === 'kannada' ? /ಬೆಲೆ ಹೇಳಿ/ : /Quote/);
    }
  });

  it('opens a suggestion list with a pick-one button, not "see places"', () => {
    for (const lang of LANGS) {
      const msg = tpl.placeSuggestions(lang, [{ id: 'p1', kind: 'place', name: 'Bus Stand' }]);
      if (msg.kind !== 'list') throw new Error('expected a list');
      expect(msg.button, lang).toBe(t('pick_one', lang));
    }
  });
});

describe('callable numbers', () => {
  // UX-035: an interactive message has no tel: button, so the number must be
  // alone on its line in E.164 - that is what WhatsApp clients auto-link.
  it('puts the number alone on its line for the rider and the driver', () => {
    const PHONE = '+919876543210';
    for (const lang of LANGS) {
      const msgs = [
        tpl.assignedRider(lang, 'Ramesh', 'KA-01-1234', PHONE, '1234', TRIP, 7000),
        tpl.youGotTrip(lang, 7000, 'Sita', PHONE, 'Bus Stand', TRIP),
      ];
      for (const m of msgs) {
        expect(bodyOf(m).split('\n'), lang).toContain(PHONE);
      }
    }
  });
});

describe('driver copy', () => {
  it('the quote hint names what the Quote button does', () => {
    for (const lang of LANGS) {
      const hint = t('quote_hint', lang);
      expect(hint, lang).toContain(t('quote_btn', lang));
      expect(hint, lang).toContain(lang === 'kannada' ? 'ಮೊತ್ತ' : 'amount');
      expect(hint, lang).toContain('70');
    }
  });

  it('the code prompt repeats the rider number alone on its line, and omits it cleanly', () => {
    const PHONE = '+919876543210';
    for (const lang of LANGS) {
      expect(bodyOf(tpl.askOtp(lang, PHONE)).split('\n'), lang).toContain(PHONE);
      expect(bodyOf(tpl.askOtp(lang)), lang).not.toMatch(/call:/i);
    }
  });

  it('the driver completion names the fare and never the rider post-trip copy', () => {
    for (const lang of LANGS) {
      const withFare = bodyOf(tpl.driverComplete(lang, 7000));
      expect(withFare, lang).toContain(formatRupees(7000));
      expect(withFare, lang).not.toBe(bodyOf(tpl.postComplete(lang)));
      // No fare at hand: no dangling "Collect  from the rider."
      expect(bodyOf(tpl.driverComplete(lang, null)), lang).not.toContain('  ');
    }
  });
});

describe('readable addresses', () => {
  const DISPLAY = '6th Block, Sir MV Layout, Bengaluru, Karnataka 560110, India';

  it('names the area and the town, not just one field', () => {
    // Used to render as a bare "6th Block", which a driver cannot act on.
    expect(nominatimLabel({ neighbourhood: '6th Block', city: 'Bengaluru' }, DISPLAY)).toBe(
      '6th Block, Bengaluru',
    );
  });

  it('uses road, area and town when all three are known', () => {
    expect(
      nominatimLabel(
        { road: '6th Cross Road', neighbourhood: '6th Block', city: 'Bengaluru' },
        DISPLAY,
      ),
    ).toBe('6th Cross Road, 6th Block, Bengaluru');
  });

  it('falls back to the trimmed display name when only one field is known', () => {
    expect(nominatimLabel({ neighbourhood: '6th Block' }, DISPLAY)).toBe(
      '6th Block, Sir MV Layout, Bengaluru',
    );
  });

  it('never repeats the same place twice', () => {
    expect(
      nominatimLabel({ village: 'Hosapete', city: 'Hosapete' }, 'Hosapete, Karnataka 583201, India'),
    ).toBe('Hosapete');
  });

  it('drops country, state/PIN and plus codes from a raw address blob', () => {
    expect(shortenAddress(DISPLAY)).toBe('6th Block, Sir MV Layout, Bengaluru');
  });
});

/**
 * The product was renamed VAuto. A string left saying VJobs reaches a rider
 * directly, and nothing else would fail - the flow tests assert behaviour, not
 * branding. Scanning the source catches a new key written with the old name,
 * which is how the rename would creep back.
 */
describe('brand name', () => {
  const i18nSrc = fs.readFileSync(path.join(ROOT, 'server/src/whatsapp/i18n.ts'), 'utf8');

  it('never says VJobs in a user-facing string', () => {
    expect(i18nSrc).not.toMatch(/VJobs/);
    expect(i18nSrc).not.toContain('ವಿಜಾಬ್ಸ್');
  });

  it('names the product VAuto in both languages', () => {
    expect(t('welcome', 'english')).toContain('VAuto');
    expect(t('welcome', 'kannada')).toContain('ವಿಆಟೋ');
    expect(t('post_complete', 'english')).toContain('VAuto');
    expect(t('post_complete', 'kannada')).toContain('ವಿಆಟೋ');
  });
});

/**
 * Every rupee amount a rider or driver sees comes from formatRupees - the quote
 * list, the fare check, the quote confirmation, the renewal notice. Asserting
 * the sign here means a stray "Rs" or a stray space cannot creep back in.
 */
describe('money formatting', () => {
  it('uses the rupee sign, not "Rs"', () => {
    expect(formatRupees(7000)).toBe('₹70');
    expect(formatRupees(19900)).toBe('₹199');
    expect(formatRupees(7000)).not.toContain('Rs');
  });

  it('rounds paise and never shows a decimal', () => {
    expect(formatRupees(7050)).toBe('₹71');
    expect(formatRupees(1)).toBe('₹0');
  });

  it('leaves room in WhatsApp 24-character list rows', () => {
    expect(`Ramesh · ${formatRupees(7000)}`.length).toBeLessThanOrEqual(24);
  });
});

describe('a stale quote pick', () => {
  // UX-066: the follow-up may be the wait message, so do not promise a list.
  it('does not promise other quotes when the list may be empty', () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.driverTaken(lang));
      expect(body, lang).not.toMatch(lang === 'kannada' ? /ಇತರ ಬೆಲೆ/ : /other quotes/i);
    }
  });
});

/**
 * The 2026-12-17 paired run (docs/reviews/ux-free-runs/2026-12-17/paired/).
 * Each case is the Done-when of a register row.
 */
describe('paired-run copy and lists (2026-12-17)', () => {
  // UX-055
  it('the waiting message says what happens if nobody replies', () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.findingAuto(lang, TRIP, 3));
      expect(body, lang).toMatch(lang === 'kannada' ? /ಕಾಯ/ : /wait/i);
      expect(body, lang).toMatch(lang === 'kannada' ? /ಯಾರೂ/ : /nobody|no driver/i);
      expect(body, lang).toMatch(lang === 'kannada' ? /ರದ್ದು/ : /cancel/i);
    }
  });

  // UX-056
  it('the town list offers the areas as more places when the page ends', () => {
    for (const lang of LANGS) {
      const msg = tpl.placeList(lang, {
        step: 'pickup',
        view: 'town',
        places: [{ id: 'p1', name: 'Bus Stand' }],
        hasAreas: true,
        hasMore: false,
        hasPrev: false,
      });
      if (msg.kind !== 'list') throw new Error('expected a list');
      const placeRows = msg.sections[0].rows;
      const last = placeRows[placeRows.length - 1];
      expect(last.id, lang).toBe('choose_area');
      expect(last.title, lang).toContain(t('more_places', lang));
      const all = msg.sections.flatMap((s) => s.rows);
      expect(all.filter((r) => r.id === 'choose_area'), lang).toHaveLength(1);
    }
  });

  it('keeps Choose area in the actions while there are more place pages', () => {
    for (const lang of LANGS) {
      const msg = tpl.placeList(lang, {
        step: 'pickup',
        view: 'town',
        places: [{ id: 'p1', name: 'Bus Stand' }],
        hasAreas: true,
        hasMore: true,
        hasPrev: false,
      });
      if (msg.kind !== 'list') throw new Error('expected a list');
      expect(msg.sections[0].rows.some((r) => r.id === 'choose_area'), lang).toBe(false);
      expect(msg.sections[1].rows.some((r) => r.id === 'choose_area'), lang).toBe(true);
    }
  });

  // UX-057 - the accepted arrangement, guarded so it cannot drift back
  it('keeps places and actions in separate sections, with Menu last', () => {
    for (const lang of LANGS) {
      const msg = tpl.placeList(lang, {
        step: 'pickup',
        view: 'town',
        places: [
          { id: 'p1', name: 'A' },
          { id: 'p2', name: 'B' },
        ],
        hasAreas: true,
        hasMore: false,
        hasPrev: false,
      });
      if (msg.kind !== 'list') throw new Error('expected a list');
      expect(
        msg.sections[0].rows.every((r) => r.id.startsWith('landmark_') || r.id === 'choose_area'),
        lang,
      ).toBe(true);
      expect(msg.sections[1].title, lang).toBe(t('actions', lang));
      const all = msg.sections.flatMap((s) => s.rows);
      expect(all[all.length - 1].id, lang).toBe('cancel_booking');
    }
  });

  // UX-059
  it('no i18n message has a double space', () => {
    for (const [key, entry] of Object.entries(T)) {
      expect(entry.en, `${key} (en)`).not.toMatch(/  +/);
      expect(entry.kn, `${key} (kn)`).not.toMatch(/  +/);
    }
  });

  // UX-060
  it("the assignment says the rider chose the driver's price", () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.youGotTrip(lang, 7000, 'Asha', '+919876543210', 'Bus Stand', TRIP));
      expect(body, lang).toContain('Asha');
      expect(body, lang).toMatch(lang === 'kannada' ? /ಆರಿಸಿ/ : /chose/i);
      expect(body, lang).toContain(formatRupees(7000));
    }
  });

  // UX-061
  it('the code prompt says how long to wait before calling', () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.askOtp(lang, '+919876543210'));
      expect(body, lang).toMatch(lang === 'kannada' ? /2 ನಿಮಿಷ/ : /2 minutes/);
      expect(body.split('\n'), lang).toContain('+919876543210');
      // The rider may be a man - no gendered pronoun.
      expect(body, lang).not.toMatch(/\b(she|her|he|his)\b/i);
    }
  });

  // UX-063
  it('the code prompt carries a way out when it knows the trip', () => {
    for (const lang of LANGS) {
      const msg = tpl.askOtp(lang, '+919876543210', TRIP);
      if (msg.kind !== 'buttons') throw new Error('expected buttons');
      expect(msg.buttons.some((b) => b.id === `cancel_trip_${TRIP}`), lang).toBe(true);
      // The number is still alone on its line.
      expect(msg.body.split('\n'), lang).toContain('+919876543210');
    }
  });

  // UX-065
  it('the orientation names the location row the rider will see', () => {
    for (const lang of LANGS) {
      expect(bodyOf(tpl.riderOrientation(lang, 'Asha')), lang).toContain(
        t('share_my_location', lang),
      );
    }
  });
});

describe('rider orientation', () => {
  it('greets by name, names the product and lists 3 bold steps', () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.riderOrientation(lang, 'Asha'));
      expect(body, lang).toContain('Asha');
      expect(body, lang).toContain('VAuto');
      // WhatsApp markdown: each step heading is bold.
      expect(body, lang).toMatch(/\*1\.[^*]+\*/);
      expect(body, lang).toMatch(/\*2\.[^*]+\*/);
      expect(body, lang).toMatch(/\*3\.[^*]+\*/);
      expect(body, lang).toContain('WhatsApp');
    }
  });

  it('greets without a name when WhatsApp has none', () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.riderOrientation(lang));
      expect(body, lang).not.toContain('{name}');
      expect(body, lang).not.toMatch(/  +/);
      expect(body, lang).toContain('VAuto');
    }
  });
});

describe('the rider name is optional', () => {
  it('offers My name in the More menu', () => {
    for (const lang of LANGS) {
      const msg = tpl.riderMoreMenu(lang);
      if (msg.kind !== 'list') throw new Error('expected a list');
      const ids = msg.sections.flatMap((s) => s.rows).map((r) => r.id);
      expect(ids, lang).toContain('my_name');
    }
  });

  it('labels a nameless rider instead of leaving a gap', () => {
    for (const lang of LANGS) {
      const body = bodyOf(tpl.youGotTrip(lang, 7000, '', '+919876543210', 'Bus Stand', TRIP));
      expect(body, lang).toContain(t('rider_generic', lang));
      expect(body, lang).toMatch(lang === 'kannada' ? /ಆರಿಸಿದ್ದಾರೆ/ : /chose/i);
    }
  });
});
