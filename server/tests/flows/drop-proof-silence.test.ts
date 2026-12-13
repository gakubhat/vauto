import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { supabaseAdmin } from '../../src/supabase/client';
import {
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

async function askingForDropProof(proofNext: 'completed' | 'disputed'): Promise<string> {
  const riderId = await seedRider();
  const tripId = crypto.randomUUID();
  await supabaseAdmin.from('trips').insert({
    id: tripId,
    rider_id: riderId,
    status: proofNext === 'disputed' ? 'disputed' : 'completed',
    pickup_lat: 12.9716,
    pickup_lng: 77.5946,
  });
  await supabaseAdmin
    .from('conversation_sessions')
    .update({
      state: 'awaiting_drop_proof',
      current_trip_id: tripId,
      data: { pending_trip_id: tripId, proof_next: proofNext },
    })
    .eq('phone', RIDER_PHONE);
  return tripId;
}

function bodiesToRider(): string[] {
  return messageLog
    .filter((m) => m.to === RIDER_PHONE)
    .map((m) => (m.msg as { body?: string }).body ?? '');
}

describe('skipping the drop location on a disputed trip', () => {
  it('answers Skip with where the dispute stands, not silence', async () => {
    await askingForDropProof('disputed');
    messageLog.length = 0;

    await riderStep({ text: 'drop_proof_skip' });

    expect(bodiesToRider().length).toBeGreaterThan(0);
    expect(bodiesToRider().join('\n')).toMatch(/dispute/i);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);

  it('answers any other text the same way', async () => {
    await askingForDropProof('disputed');
    messageLog.length = 0;

    await riderStep({ text: 'hello' });

    expect(bodiesToRider().join('\n')).toMatch(/dispute/i);
    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
  }, 60000);

  it('keeps the completed-trip path moving to the rating prompt on Skip', async () => {
    await askingForDropProof('completed');
    messageLog.length = 0;

    await riderStep({ text: 'drop_proof_skip' });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_rating');
  }, 60000);
});
