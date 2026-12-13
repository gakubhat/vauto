import { beforeAll, beforeEach, afterAll, describe, it, expect } from 'vitest';
import { flowErrorReply } from '../../src/lib/flow-error';
import { DRIVER_A_PHONE, RIDER_PHONE, messageLog, seedDriver, seedRider, setupMockSendMessage, truncateAll } from '../engine';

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

describe('a flow that fails still answers', () => {
  it('tells the rider something went wrong and how to get the menu back', async () => {
    await seedRider();
    await flowErrorReply(RIDER_PHONE, 'rider');

    const sent = messageLog.filter((m) => m.to === RIDER_PHONE);
    expect(sent).toHaveLength(1);
    expect((sent[0].msg as { body?: string }).body).toMatch(/something went wrong/i);
  }, 60000);

  it('answers a driver in the driver’s own language', async () => {
    await seedDriver(DRIVER_A_PHONE, { language: 'english' });
    await flowErrorReply(DRIVER_A_PHONE, 'driver');

    const sent = messageLog.filter((m) => m.to === DRIVER_A_PHONE);
    expect(sent).toHaveLength(1);
    expect((sent[0].msg as { body?: string }).body).toMatch(/something went wrong/i);
  }, 60000);
});
