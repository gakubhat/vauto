import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { reopenTrip } from '../../src/lib/matching';
import { getTrip, type Trip } from '../../src/state/queries';
import {
  DRIVER_A_PHONE,
  PICKUP,
  driverStep,
  messageLog,
  postTrip,
  seedDriver,
  seedRider,
  setAutoPickCheapest,
  setQuietWindow,
  setupMockSendMessage,
  stateOf,
  truncateAll,
} from '../engine';

beforeAll(async () => {
  setupMockSendMessage();
  await truncateAll();
});
beforeEach(async () => {
  messageLog.length = 0;
  await truncateAll();
  await setAutoPickCheapest(false);
  await setQuietWindow(0, 0);
});
afterAll(async () => {
  await truncateAll();
});

function lastTo(phone: string): string {
  const mine = messageLog.filter((m) => m.to === phone);
  return ((mine[mine.length - 1]?.msg as { body?: string })?.body ?? '') as string;
}

describe('a driver who quoted before a Try again can quote again', () => {
  it('accepts a fresh price on the reopened trip', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5, language: 'english' });
    const tripId = await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });

    await supabaseAdmin.from('trips').update({ status: 'expired' }).eq('id', tripId);
    expect(await reopenTrip((await getTrip(tripId)) as Trip)).toBe(true);

    messageLog.length = 0;
    await driverStep(DRIVER_A_PHONE, { text: '80' });

    expect(lastTo(DRIVER_A_PHONE)).not.toContain('already quoted');
    const { data: pending } = await supabaseAdmin
      .from('quotes')
      .select('amount_paise')
      .eq('trip_id', tripId)
      .eq('driver_id', (await driverIdOf(DRIVER_A_PHONE)))
      .eq('status', 'pending');
    expect(pending).toHaveLength(1);
    expect((pending?.[0] as { amount_paise: number }).amount_paise).toBe(8000);
  }, 60000);

  it('still refuses a second quote while the first one is live', async () => {
    await seedRider();
    await seedDriver(DRIVER_A_PHONE, { lat: PICKUP.lat, lng: PICKUP.lng, radiusKm: 5, language: 'english' });
    await postTrip();
    await driverStep(DRIVER_A_PHONE, { text: '70' });

    messageLog.length = 0;
    await driverStep(DRIVER_A_PHONE, { text: '80' });
    expect(lastTo(DRIVER_A_PHONE)).toContain('already quoted');
    expect((await stateOf(DRIVER_A_PHONE))?.state).toBe('idle');
  }, 60000);
});

async function driverIdOf(phone: string): Promise<string> {
  const { data } = await supabaseAdmin.from('drivers').select('id').eq('phone', phone).single();
  return (data as { id: string }).id;
}
