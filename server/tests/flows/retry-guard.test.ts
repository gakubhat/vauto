import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import { getTrip } from '../../src/state/queries';
import {
  PICKUP,
  RIDER_PHONE,
  messageLog,
  riderStep,
  seedRider,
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
});
afterAll(async () => {
  await truncateAll();
});

async function insertTrip(riderId: string, status: string): Promise<string> {
  const id = crypto.randomUUID();
  await supabaseAdmin.from('trips').insert({
    id,
    rider_id: riderId,
    status,
    pickup_lat: PICKUP.lat,
    pickup_lng: PICKUP.lng,
    quoted_amount_paise: 7000,
    completed_at: status === 'completed' ? new Date().toISOString() : null,
  });
  return id;
}

async function sessionAwaitingRetry(): Promise<void> {
  await supabaseAdmin
    .from('conversation_sessions')
    .update({ state: 'awaiting_retry_choice', data: {} })
    .eq('phone', RIDER_PHONE);
}

describe('Try again only reopens the trip it was offered for', () => {
  it('does not revive a completed trip from an old Try again button', async () => {
    const riderId = await seedRider();
    const completedId = await insertTrip(riderId, 'completed');
    await sessionAwaitingRetry();

    await riderStep({ text: `retry_${completedId}` });

    expect((await getTrip(completedId))?.status).toBe('completed');
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);

  it('does not reopen another rider’s expired trip', async () => {
    const riderId = await seedRider();
    const otherRiderId = crypto.randomUUID();
    await supabaseAdmin.from('riders').insert({
      id: otherRiderId,
      phone: '+919999000099',
      name: 'Other',
      preferred_language: 'english',
    });
    const foreignId = await insertTrip(otherRiderId, 'expired');
    await sessionAwaitingRetry();

    await riderStep({ text: `retry_${foreignId}` });

    expect((await getTrip(foreignId))?.status).toBe('expired');
  }, 60000);
});
