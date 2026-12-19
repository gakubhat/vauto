import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import {
  DRIVER_A_PHONE,
  PICKUP,
  RIDER_PHONE,
  driverStep,
  findButtonId,
  messageLog,
  riderStep,
  seedDriver,
  setupMockSendMessage,
  startAsNewDriver,
  startAsNewRider,
  stateOf,
  truncateAll,
} from '../engine';

const NEW_RIDER = '+919999000011';
const NEW_DRIVER = '+919999000012';

beforeAll(async () => {
  setupMockSendMessage();
  await truncateAll();
});
beforeEach(async () => {
  messageLog.length = 0;
  await truncateAll();
});
afterAll(async () => {
  await truncateAll();
});

describe('signup', () => {
  it('asks only for a name, then offers a Book button', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');

    await handleRiderMessage(NEW_RIDER, { text: 'Sita' });

    // No home-location step - straight to idle.
    expect((await stateOf(NEW_RIDER))?.state).toBe('idle');

    const last = messageLog.filter((m) => m.to === NEW_RIDER).slice(-1)[0];
    // Booking is a button, not a row behind a list: the common action is one tap.
    expect(last.msg.kind).toBe('buttons');
    // A brand-new rider defaults to Kannada before choosing a language.
    expect((last.msg as { body: string }).body).toContain('ಆಟೋ');
    const ids = (last.msg as { buttons: Array<{ id: string }> }).buttons.map((b) => b.id);
    expect(ids).toEqual(['book_auto', 'more_menu']);

    // The rest lives one tap deeper, still as a list.
    await handleRiderMessage(NEW_RIDER, { text: 'more_menu' });
    const more = messageLog.filter((m) => m.to === NEW_RIDER).slice(-1)[0];
    expect(more.msg.kind).toBe('list');
    const moreIds = (more.msg as { sections: Array<{ rows: Array<{ id: string }> }> }).sections
      .flatMap((s) => s.rows)
      .map((r) => r.id);
    expect(moreIds).toEqual(expect.arrayContaining(['change_city', 'menu_help', 'menu_language']));

    const { data } = await supabaseAdmin.from('riders').select('*').eq('phone', NEW_RIDER).single();
    expect((data as { name: string } | null)?.name).toBe('Sita');
  }, 60000);

  it('offers the WhatsApp profile name instead of asking for it to be typed', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');

    // "hi" is not taken as the name: the profile name is offered first.
    await handleRiderMessage(NEW_RIDER, { text: 'hi', profileName: 'Asha' });
    expect(findButtonId('name_yes', NEW_RIDER)).toBeTruthy();

    await handleRiderMessage(NEW_RIDER, { text: 'name_yes', profileName: 'Asha' });
    const { data } = await supabaseAdmin.from('riders').select('name').eq('phone', NEW_RIDER).single();
    expect((data as { name: string }).name).toBe('Asha');
  }, 60000);

  it('a typed name wins over the offered profile name', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');

    await handleRiderMessage(NEW_RIDER, { text: 'hi', profileName: 'gakubhat' });
    expect(findButtonId('name_yes', NEW_RIDER)).toBeTruthy();

    await handleRiderMessage(NEW_RIDER, { text: 'Ganesh', profileName: 'gakubhat' });

    expect((await stateOf(NEW_RIDER))?.state).toBe('idle');
    const { data } = await supabaseAdmin.from('riders').select('name').eq('phone', NEW_RIDER).single();
    expect((data as { name: string }).name).toBe('Ganesh');
  }, 60000);

  it('updates the name from the More menu', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');
    await handleRiderMessage(NEW_RIDER, { text: 'Sita' });
    expect((await stateOf(NEW_RIDER))?.state).toBe('idle');

    await handleRiderMessage(NEW_RIDER, { text: 'more_menu' });
    await handleRiderMessage(NEW_RIDER, { text: 'my_name' });
    expect((await stateOf(NEW_RIDER))?.state).toBe('awaiting_name');

    await handleRiderMessage(NEW_RIDER, { text: 'Ganesh' });

    // Back to the menu, not into the town question.
    expect((await stateOf(NEW_RIDER))?.state).toBe('idle');
    const { data } = await supabaseAdmin.from('riders').select('name').eq('phone', NEW_RIDER).single();
    expect((data as { name: string }).name).toBe('Ganesh');
  }, 60000);

  it('Change asks for the name and the typed name wins', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');

    await handleRiderMessage(NEW_RIDER, { text: 'hi', profileName: 'Rocky' });
    await handleRiderMessage(NEW_RIDER, { text: 'name_change' });
    await handleRiderMessage(NEW_RIDER, { text: 'Sita' });

    const { data } = await supabaseAdmin.from('riders').select('name').eq('phone', NEW_RIDER).single();
    expect((data as { name: string }).name).toBe('Sita');
  }, 60000);

  it('starts a booking from the Book button', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');
    await handleRiderMessage(NEW_RIDER, { text: 'Sita' });

    await handleRiderMessage(NEW_RIDER, { text: 'book_auto' });
    expect((await stateOf(NEW_RIDER))?.state).toBe('awaiting_pickup_location');
  }, 60000);

  it('shows the menu on hi instead of starting a booking', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');
    await handleRiderMessage(NEW_RIDER, { text: 'Sita' });
    messageLog.length = 0;

    await handleRiderMessage(NEW_RIDER, { text: 'hi' });

    expect((await stateOf(NEW_RIDER))?.state).toBe('idle');
    const last = messageLog.filter((m) => m.to === NEW_RIDER).slice(-1)[0];
    expect(last.msg.kind).toBe('buttons');
    const ids = (last.msg as { buttons: Array<{ id: string }> }).buttons.map((b) => b.id);
    expect(ids).toEqual(['book_auto', 'more_menu']);
  }, 60000);

  it('drops the status and language keywords - the menu covers them', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');
    await handleRiderMessage(NEW_RIDER, { text: 'Sita' });

    const lastKind = (): string => {
      const last = messageLog.filter((m) => m.to === NEW_RIDER).slice(-1)[0];
      return last.msg.kind;
    };

    // A keyword no longer has its own branch: each falls through to the menu.
    // (`language` lands on the menu, not the picker - only the menu row opens it.)
    for (const text of ['status', 'my trip', 'language', 'kannada', 'english']) {
      messageLog.length = 0;
      await handleRiderMessage(NEW_RIDER, { text });
      expect((await stateOf(NEW_RIDER))?.state).toBe('idle');
      expect(lastKind()).toBe('buttons');
    }

    // The menu rows still reach them - they are the only way in now.
    await handleRiderMessage(NEW_RIDER, { text: 'menu_language' });
    expect((await stateOf(NEW_RIDER))?.state).toBe('awaiting_language');

    messageLog.length = 0;
    await handleRiderMessage(NEW_RIDER, { text: 'menu_help' });
    const help = messageLog.filter((m) => m.to === NEW_RIDER).slice(-1)[0];
    expect(help.msg.kind).toBe('text');
  }, 60000);

  it('rejects text where a pickup location is expected, and explains why', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');
    await handleRiderMessage(NEW_RIDER, { text: 'Sita' });
    await handleRiderMessage(NEW_RIDER, { text: 'book_auto' });

    const locReq = (): string => {
      const m = [...messageLog]
        .reverse()
        .find((x) => x.to === NEW_RIDER && x.msg.kind === 'location_request');
      return (m?.msg as { body: string } | undefined)?.body ?? '';
    };
    const first = locReq();

    await handleRiderMessage(NEW_RIDER, { text: 'bus stand' });

    // Matching runs on coordinates, so a typed pickup must never advance.
    expect((await stateOf(NEW_RIDER))?.state).toBe('awaiting_pickup_location');
    // The re-prompt is deliberately different from the first, so it does not
    // read as "the bot did not hear me".
    expect(locReq()).not.toBe(first);
    expect(locReq().length).toBeGreaterThan(0);

    // And offers a way out.
    const sent = messageLog.filter((m) => m.to === NEW_RIDER);
    const last = sent[sent.length - 1].msg as { buttons?: Array<{ id: string }> };
    expect(last.buttons?.map((b) => b.id)).toEqual(expect.arrayContaining(['cancel_booking']));

    await handleRiderMessage(NEW_RIDER, { text: 'cancel_booking' });
    expect((await stateOf(NEW_RIDER))?.state).toBe('idle');
  }, 60000);

  it('takes a typed destination directly at the drop step', async () => {
    await startAsNewRider(NEW_RIDER);
    const { handleRiderMessage } = await import('../../src/state/flows/rider');
    await handleRiderMessage(NEW_RIDER, { text: 'Sita' });
    await handleRiderMessage(NEW_RIDER, { text: 'book_auto' });
    await handleRiderMessage(NEW_RIDER, { location: PICKUP });

    // Two bubbles: the map picker, then an explanation plus Cancel. There is no
    // separate "type it" button - typing is the path, not an option behind one.
    const sent = messageLog.filter((m) => m.to === NEW_RIDER);
    const opts = sent[sent.length - 1].msg as { buttons?: Array<{ id: string }> };
    expect(opts.buttons?.map((b) => b.id)).toEqual(['cancel_booking']);

    await handleRiderMessage(NEW_RIDER, { text: 'bus stand' });
    expect((await stateOf(NEW_RIDER))?.state).toBe('awaiting_trip_confirm');
  }, 60000);

  it('captures name, vehicle and base, then hands off to the office (self-signup off)', async () => {
    // DRIVER_SELF_SIGNUP is off for launch (the default), so no radius or KYC.
    const { config } = await import('../../src/config');
    if (config.driverSelfSignup) return; // the full flow tests below cover it

    await startAsNewDriver(NEW_DRIVER);
    await driverStep(NEW_DRIVER, { text: 'Ramesh' });
    await driverStep(NEW_DRIVER, { text: 'KA-05-1234' });
    await driverStep(NEW_DRIVER, { location: PICKUP });

    // Back to idle straight away - the office finishes setup.
    expect((await stateOf(NEW_DRIVER))?.state).toBe('idle');

    // What the office has to work with: the number, name, vehicle and the pin.
    const { data } = await supabaseAdmin
      .from('drivers')
      .select('phone, name, vehicle_no, base_lat, base_lng, approval_status')
      .eq('phone', NEW_DRIVER)
      .single();
    const row = data as {
      phone: string;
      name: string;
      vehicle_no: string;
      base_lat: number;
      base_lng: number;
      approval_status: string;
    };
    expect(row.phone).toBe(NEW_DRIVER);
    expect(row.name).toBe('Ramesh');
    expect(row.vehicle_no).toBe('KA-05-1234');
    expect(row.base_lat).toBeCloseTo(PICKUP.lat);
    expect(row.approval_status).not.toBe('approved');
  }, 60000);

  // The full self-signup path only exists with DRIVER_SELF_SIGNUP=true;
  // launch runs the shorter path tested above.
  it.runIf(process.env.DRIVER_SELF_SIGNUP === 'true')('walks a driver through signup and KYC, ending pending approval', async () => {
    await startAsNewDriver(NEW_DRIVER);

    await driverStep(NEW_DRIVER, { text: 'Ramesh' });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_vehicle_number');

    await driverStep(NEW_DRIVER, { text: 'KA-05-1234' });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_base_location');

    await driverStep(NEW_DRIVER, { location: PICKUP });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_radius');

    await driverStep(NEW_DRIVER, { text: 'radius_5' });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_kyc_aadhaar_front');

    await driverStep(NEW_DRIVER, { imageUrl: 'https://example.com/front.jpg' });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_kyc_aadhaar_back');

    await driverStep(NEW_DRIVER, { imageUrl: 'https://example.com/back.jpg' });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_kyc_license');

    await driverStep(NEW_DRIVER, { imageUrl: 'https://example.com/license.jpg' });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_kyc_selfie');

    await driverStep(NEW_DRIVER, { imageUrl: 'https://example.com/selfie.jpg' });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('idle');

    const { data } = await supabaseAdmin.from('drivers').select('*').eq('phone', NEW_DRIVER).single();
    const d = data as Record<string, unknown> | null;
    expect(d?.name).toBe('Ramesh');
    expect(d?.vehicle_no).toBe('KA-05-1234');
    expect(d?.radius_km).toBe(5);
    expect(d?.kyc_aadhaar_url).toBe('https://example.com/front.jpg');
    expect(d?.kyc_aadhaar_back_url).toBe('https://example.com/back.jpg');
    expect(d?.kyc_license_url).toBe('https://example.com/license.jpg');
    expect(d?.kyc_selfie_url).toBe('https://example.com/selfie.jpg');
    expect(d?.approval_status).toBe('pending');
  }, 60000);

  it.runIf(process.env.DRIVER_SELF_SIGNUP === 'true')('rejects text where a KYC image is expected', async () => {
    await startAsNewDriver(NEW_DRIVER);
    await driverStep(NEW_DRIVER, { text: 'Ramesh' });
    await driverStep(NEW_DRIVER, { text: 'KA-05-1234' });
    await driverStep(NEW_DRIVER, { location: PICKUP });
    await driverStep(NEW_DRIVER, { text: 'radius_5' });

    await driverStep(NEW_DRIVER, { text: 'here is my aadhaar' });
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_kyc_aadhaar_front');
  }, 60000);

  it('does not let a driver move his base or radius from idle - the office sets them', async () => {
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5 });
    const before = (await supabaseAdmin
      .from('drivers')
      .select('base_lat, radius_km')
      .eq('phone', DRIVER_A_PHONE)
      .single()).data as { base_lat: number; radius_km: number };

    // A location while idle no longer asks "update your base?".
    await driverStep(DRIVER_A_PHONE, { location: { lat: PICKUP.lat + 0.05, lng: PICKUP.lng } });
    expect((await stateOf(DRIVER_A_PHONE))?.state).toBe('idle');

    // Radius buttons are gone from idle.
    await driverStep(DRIVER_A_PHONE, { text: 'radius_8' });

    const after = (await supabaseAdmin
      .from('drivers')
      .select('base_lat, radius_km')
      .eq('phone', DRIVER_A_PHONE)
      .single()).data as { base_lat: number; radius_km: number };
    expect(after.base_lat).toBeCloseTo(before.base_lat);
    expect(after.radius_km).toBe(before.radius_km);
  }, 60000);

  it('rejects text where a driver base location is expected', async () => {
    await startAsNewDriver(NEW_DRIVER);
    await driverStep(NEW_DRIVER, { text: 'Ramesh' });
    await driverStep(NEW_DRIVER, { text: 'KA-05-1234' });

    await driverStep(NEW_DRIVER, { text: 'bus stand' });

    // A bare area name would leave the driver silently out of every lead.
    expect((await stateOf(NEW_DRIVER))?.state).toBe('awaiting_base_location');
    const last = messageLog.filter((m) => m.to === NEW_DRIVER).slice(-1)[0];
    expect(last.msg.kind).toBe('location_request');
  }, 60000);

  it('lets a driver skip every KYC step', async () => {
    await startAsNewDriver(NEW_DRIVER);
    await driverStep(NEW_DRIVER, { text: 'Ramesh' });
    await driverStep(NEW_DRIVER, { text: 'KA-05-1234' });
    await driverStep(NEW_DRIVER, { location: PICKUP });
    await driverStep(NEW_DRIVER, { text: 'radius_5' });
    await driverStep(NEW_DRIVER, { text: 'skip_kyc' });
    await driverStep(NEW_DRIVER, { text: 'skip_kyc' });
    await driverStep(NEW_DRIVER, { text: 'skip_kyc' });
    await driverStep(NEW_DRIVER, { text: 'skip_kyc' });

    expect((await stateOf(NEW_DRIVER))?.state).toBe('idle');
    const { data } = await supabaseAdmin.from('drivers').select('*').eq('phone', NEW_DRIVER).single();
    expect((data as { approval_status: string } | null)?.approval_status).toBe('pending');
  }, 60000);

  it('tells a pending driver they are not verified yet', async () => {
    await startAsNewDriver(NEW_DRIVER);
    await driverStep(NEW_DRIVER, { text: 'Ramesh' });
    await driverStep(NEW_DRIVER, { text: 'KA-05-1234' });
    await driverStep(NEW_DRIVER, { location: PICKUP });
    await driverStep(NEW_DRIVER, { text: 'radius_5' });
    await driverStep(NEW_DRIVER, { text: 'skip_kyc' });
    await driverStep(NEW_DRIVER, { text: 'skip_kyc' });
    await driverStep(NEW_DRIVER, { text: 'skip_kyc' });
    await driverStep(NEW_DRIVER, { text: 'skip_kyc' });

    const before = messageLog.length;
    await driverStep(NEW_DRIVER, { text: '70' });
    const sent = messageLog.slice(before).filter((m) => m.to === NEW_DRIVER);

    // Told why, in Kannada (drivers default to Kannada), and no quote created.
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.some((m) => m.msg.kind === 'text' && m.msg.body.includes('ಪರಿಶೀಲನೆ'))).toBe(true);

    const { data: quotes } = await supabaseAdmin.from('quotes').select('id');
    expect(quotes?.length ?? 0).toBe(0);
  }, 60000);
});
