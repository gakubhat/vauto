import { describe, expect, it } from 'vitest';
import { createHub, emulatorPhone } from '../src/dev/emulator/hub';

describe('emulatorPhone', () => {
  it('accepts the forms a person actually types', () => {
    expect(emulatorPhone('+91 99990 00001')).toBe('+919999000001');
    expect(emulatorPhone('9999000001')).toBe('+919999000001');
    expect(emulatorPhone('919999000001')).toBe('+919999000001');
    expect(emulatorPhone('+1 (555) 010-9999')).toBe('+15550109999');
  });

  it('returns empty for empty input', () => {
    expect(emulatorPhone('')).toBe('');
    expect(emulatorPhone('   ')).toBe('');
    expect(emulatorPhone('abc')).toBe('');
  });
});

describe('emulator hub', () => {
  it('keeps history per phone', () => {
    const hub = createHub();
    hub.publish('+919999000001', 'out', { kind: 'text', body: 'hi rider' });
    hub.publish('+919999000002', 'out', { kind: 'text', body: 'hi driver' });

    expect(hub.eventsFor('+919999000001').map((e) => e.message)).toEqual([
      { kind: 'text', body: 'hi rider' },
    ]);
    expect(hub.eventsFor('+919999000002')).toHaveLength(1);
    expect(hub.eventsFor('+910000000000')).toEqual([]);
  });

  it('replays history then delivers live events only for that phone', () => {
    const hub = createHub();
    hub.publish('+919999000001', 'out', { kind: 'text', body: 'before' });

    const seen: string[] = [];
    const unsubscribe = hub.subscribe('+919999000001', (event) => {
      if (event.message.kind === 'text') seen.push(event.message.body);
    });

    expect(hub.eventsFor('+919999000001')).toHaveLength(1);
    hub.publish('+919999000002', 'out', { kind: 'text', body: 'other phone' });
    hub.publish('+919999000001', 'in', { kind: 'text', body: 'after' });

    expect(seen).toEqual(['after']);

    unsubscribe();
    hub.publish('+919999000001', 'out', { kind: 'text', body: 'ignored' });
    expect(seen).toEqual(['after']);
  });

  it('caps the history so a long session cannot grow forever', () => {
    const hub = createHub(3);
    for (let i = 0; i < 5; i++) {
      hub.publish('+919999000001', 'out', { kind: 'text', body: `m${i}` });
    }
    expect(hub.eventsFor('+919999000001').map((e) => e.message)).toEqual([
      { kind: 'text', body: 'm2' },
      { kind: 'text', body: 'm3' },
      { kind: 'text', body: 'm4' },
    ]);
  });

  it('numbers events in order across phones', () => {
    const hub = createHub();
    const a = hub.publish('+919999000001', 'out', { kind: 'text', body: 'a' });
    const b = hub.publish('+919999000002', 'out', { kind: 'text', body: 'b' });
    expect(b.seq).toBe(a.seq + 1);
  });

  it('slices a transcript by sequence number', () => {
    const hub = createHub();
    const first = hub.publish('+919999000001', 'in', { kind: 'text', body: 'a' });
    hub.publish('+919999000001', 'out', { kind: 'text', body: 'b' });
    hub.publish('+919999000002', 'out', { kind: 'text', body: 'c' });

    expect(hub.eventsAfter('+919999000001', first.seq).map((e) => e.message)).toEqual([
      { kind: 'text', body: 'b' },
    ]);
  });

  it('serves the whole board from one subscription', () => {
    const hub = createHub();
    hub.publish('+919999000001', 'out', { kind: 'text', body: 'one' });
    hub.publish('+919999000002', 'out', { kind: 'text', body: 'two' });

    expect(hub.allEvents().map((e) => e.phone)).toEqual(['+919999000001', '+919999000002']);

    const seen: string[] = [];
    const unsubscribe = hub.subscribeAll((event) => seen.push(event.phone));
    hub.publish('+919999000001', 'in', { kind: 'text', body: 'three' });
    unsubscribe();
    hub.publish('+919999000002', 'in', { kind: 'text', body: 'four' });

    expect(seen).toEqual(['+919999000001']);
  });
});
