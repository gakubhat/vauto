import { describe, it, expect } from 'vitest';
import { firstTime } from '../src/lib/dedupe';

describe('inbound message dedupe', () => {
  it('accepts a message id once, then drops its redelivery', () => {
    const id = `wamid.dedupe-${Math.random()}`;
    expect(firstTime(id, 1_000)).toBe(true);
    expect(firstTime(id, 2_000)).toBe(false);
  });

  it('forgets ids after the redelivery window, so the map cannot grow forever', () => {
    const id = `wamid.old-${Math.random()}`;
    expect(firstTime(id, 1_000)).toBe(true);
    expect(firstTime(id, 1_000 + 11 * 60_000)).toBe(true);
  });

  it('never drops a message that has no id', () => {
    expect(firstTime('', 1_000)).toBe(true);
    expect(firstTime('', 1_001)).toBe(true);
  });
});
