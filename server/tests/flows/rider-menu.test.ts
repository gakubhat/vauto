import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import {
  RIDER_PHONE,
  findButtonId,
  messageLog,
  riderStep,
  seedRider,
  setupMockSendMessage,
  stateOf,
  truncateAll,
} from '../engine';

/**
 * The rider menu is the only place the actions live (D-012), so every path that
 * claims to lead back to it must actually show it - a bare acknowledgement
 * leaves a less tech-literate rider with nothing to tap.
 */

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

describe('the rider menu is always reachable', () => {
  it('a greeting during booking drops the half-built booking', async () => {
    await seedRider();
    await riderStep({ text: 'auto' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_pickup_location');

    await riderStep({ text: 'hi' });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
    expect(findButtonId('book_auto', RIDER_PHONE)).toBeTruthy();
  });

  it('a greeting at the drop step also returns to the menu', async () => {
    await seedRider();
    await riderStep({ text: 'auto' });
    await riderStep({ location: { lat: 12.9716, lng: 77.5946 } });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_drop_location');

    await riderStep({ text: 'hi' });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
    expect(findButtonId('book_auto', RIDER_PHONE)).toBeTruthy();
  });

  it('changing language shows the menu again, in the new language', async () => {
    await seedRider();
    await riderStep({ text: 'menu_language' });
    expect((await stateOf(RIDER_PHONE))?.state).toBe('awaiting_language');

    await riderStep({ text: 'lang_english' });

    expect((await stateOf(RIDER_PHONE))?.state).toBe('idle');
    expect(findButtonId('book_auto', RIDER_PHONE)).toBeTruthy();
    const last = messageLog.filter((m) => m.to === RIDER_PHONE).slice(-1)[0];
    expect(last.msg.kind === 'buttons' ? last.msg.body : '').toContain('What would you like');
  });
});
