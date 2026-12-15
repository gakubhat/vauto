import { describe, expect, it } from 'vitest';
import { createHub, emulatorPhone, publishPeer } from '../src/dev/emulator/hub';
import { createTrace } from '../src/dev/emulator/trace';
import { createInbox } from '../src/dev/emulator/inbox';
import { assignRoles, coverageFor, type FlowGraph } from '../src/dev/emulator/coverage';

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

describe('emulator state trace', () => {
  it('records what each turn did, keeping phones apart', () => {
    const trace = createTrace();
    trace.record({
      phone: '+919999000001',
      role: 'rider',
      from: null,
      to: 'awaiting_language',
      action: 'hi',
    });
    trace.record({
      phone: '+919999000001',
      role: 'rider',
      from: 'awaiting_language',
      to: 'awaiting_role',
      action: 'lang_kannada',
    });
    trace.record({
      phone: '+919999000002',
      role: 'driver',
      from: 'idle',
      to: 'idle',
      action: 'job',
    });

    expect(trace.forPhone('+919999000001').map((e) => `${e.from}->${e.to}`)).toEqual([
      'null->awaiting_language',
      'awaiting_language->awaiting_role',
    ]);
    // Self-loops are kept: a re-prompt is a path too.
    expect(trace.forPhone('+919999000002').map((e) => `${e.from}->${e.to}`)).toEqual([
      'idle->idle',
    ]);
    expect(trace.all().map((e) => e.seq)).toEqual([1, 2, 3]);
  });

  it('caps history per phone and clears', () => {
    const trace = createTrace(2);
    for (const action of ['a', 'b', 'c']) {
      trace.record({ phone: '+919999000001', role: 'rider', from: 'idle', to: 'idle', action });
    }
    expect(trace.forPhone('+919999000001').map((e) => e.action)).toEqual(['b', 'c']);

    trace.clear();
    expect(trace.all()).toEqual([]);
  });
});

describe('emulator inbox', () => {
  it('counts unread direct messages per thread and clears them on read', () => {
    const hub = createHub();
    const inbox = createInbox();
    publishPeer(hub, '+919999000001', '+919999000002', 'where are you?');
    publishPeer(hub, '+919999000001', '+919999000002', 'hello?');
    publishPeer(hub, '+919999000003', '+919999000001', 'hi from 3');
    // The bot chat is synced with the turn that caused it, so it never counts.
    hub.publish('+919999000001', 'out', { kind: 'text', body: 'bot reply' });

    const events = hub.eventsFor('+919999000001');
    const threads = inbox.unread(events);
    // Only what arrived: the two messages this phone sent are not unread.
    expect(threads.map((t) => `${t.thread}:${t.unread}`)).toEqual(['+919999000003:1']);
    expect(threads[0].last).toBe('hi from 3');

    inbox.markRead('+919999000001', '+919999000003', threads[0].lastSeq);
    expect(inbox.unread(events)).toEqual([]);
    expect(inbox.cursor('+919999000001', '+919999000003')).toBe(threads[0].lastSeq);
  });

  it('does not leak another phone into the inbox', () => {
    const hub = createHub();
    const inbox = createInbox();
    publishPeer(hub, '+919999000001', '+919999000002', 'for one');
    publishPeer(hub, '+919999000003', '+919999000004', 'for three');

    // The sender has nothing unread; only the recipient does.
    expect(inbox.unread(hub.eventsFor('+919999000001'))).toEqual([]);
    expect(inbox.unread(hub.eventsFor('+919999000002')).map((t) => t.thread)).toEqual([
      '+919999000001',
    ]);
    expect(inbox.unread(hub.eventsFor('+919999000004')).map((t) => t.thread)).toEqual([
      '+919999000003',
    ]);
  });
});

describe('emulator coverage', () => {
  const GRAPH: FlowGraph = {
    initial: 'awaiting_language',
    states: {
      awaiting_language: 'choose language',
      awaiting_role: 'choose role',
      idle: 'menu',
      awaiting_rating: 'rate',
    },
    transitions: [
      { from: '[*]', to: 'awaiting_language', action: 'first message' },
      { from: 'awaiting_language', to: 'awaiting_role', action: 'taps a language' },
      { from: 'awaiting_role', to: 'idle', action: 'taps rider' },
      { from: 'idle', to: 'idle', action: 'menu' },
    ],
  };

  const entry = (seq: number, from: string | null, to: string, action = 'x') => ({
    seq,
    at: '2026-12-15T00:00:00.000Z',
    phone: '+919999000001',
    role: 'rider' as string | null,
    from,
    to,
    action,
  });

  it('credits onboarding lines to the role the phone ends up with', () => {
    const entries = [
      { ...entry(1, null, 'awaiting_language', 'hi'), role: null },
      entry(2, 'awaiting_language', 'awaiting_role', 'lang_kannada'),
    ];
    expect(assignRoles(entries).map((e) => e.role)).toEqual(['rider', 'rider']);
  });

  it('reports covered, missed and undocumented transitions', () => {
    const entries = [
      { ...entry(1, null, 'awaiting_language', 'hi'), role: null },
      entry(2, 'awaiting_language', 'awaiting_role', 'lang_kannada'),
      entry(3, 'awaiting_role', 'idle', 'role_rider'),
      entry(4, 'idle', 'awaiting_rating', 'confirm_yes'),
    ];
    const coverage = coverageFor('rider', GRAPH, assignRoles(entries));

    expect(coverage.total).toBe(4);
    expect(coverage.covered.map((c) => `${c.from}->${c.to}`)).toEqual([
      '[*]->awaiting_language',
      'awaiting_language->awaiting_role',
      'awaiting_role->idle',
    ]);
    expect(coverage.missed.map((m) => `${m.from}->${m.to}`)).toEqual(['idle->idle']);
    expect(coverage.unexpected.map((u) => `${u.from}->${u.to} [${u.action}]`)).toEqual([
      'idle->awaiting_rating [confirm_yes]',
    ]);
    expect(coverage.unvisitedStates).toEqual([]);
  });

  it('counts repeats and keeps other roles out', () => {
    const entries = [
      entry(1, 'idle', 'idle', 'hi'),
      entry(2, 'idle', 'idle', 'help'),
      { ...entry(3, 'idle', 'idle', 'driver hi'), phone: '+919999000002', role: 'driver' },
    ];
    const coverage = coverageFor('rider', GRAPH, entries);
    expect(coverage.covered.find((c) => c.from === 'idle')?.count).toBe(2);
    expect(coverage.covered.find((c) => c.from === 'idle')?.actions).toEqual(['hi', 'help']);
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

  it('delivers a peer message to both people, never to the bot', () => {
    const hub = createHub();
    const { sent, received } = publishPeer(
      hub,
      '+919999000001',
      '+919999000002',
      'where are you?',
    );

    expect(sent.phone).toBe('+919999000001');
    expect(sent.direction).toBe('out');
    expect(received.phone).toBe('+919999000002');
    expect(received.direction).toBe('in');
    expect(received.message).toEqual({
      kind: 'peer',
      from: '+919999000001',
      to: '+919999000002',
      body: 'where are you?',
    });
    // One event each: a direct message is not a bot turn.
    expect(hub.eventsFor('+919999000001')).toHaveLength(1);
    expect(hub.eventsFor('+919999000002')).toHaveLength(1);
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
