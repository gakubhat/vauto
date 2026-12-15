/**
 * One chat pane = one simulated WhatsApp user.
 *
 * Each pane owns its own EventSource, transcript and composer, so several
 * panes can run side by side on the same page with no shared state beyond the
 * server-side hub and database.
 */

import { el, toast } from './dom.js';
import { createLocationPicker } from './location.js';
import { renderEvent } from './render.js';

export function createPane(phone, { onClose, history, subscribe, initialText = '' } = {}) {
  const chat = el('section', 'wa-chat');

  // ── Header ──
  const header = el('header', 'wa-header');
  const avatar = el('div', 'wa-avatar', phone.slice(-2));
  const identity = el('div', 'wa-identity');
  const title = el('div', 'wa-title', phone);
  const status = el('div', 'wa-status', 'connecting…');
  identity.append(title, status);
  const dot = el('span', 'wa-dot');
  const close = el('button', 'wa-icon-btn', '×');
  close.type = 'button';
  close.title = 'Close instance';
  header.append(avatar, identity, dot, close);

  // ── Conversations ──
  // Like WhatsApp, the bot chat and each 1:1 chat are separate threads. Only
  // the active one is shown; peer messages are direct messages between two
  // people and never reach the bot.
  const threadBar = el('div', 'wa-threads');
  const threads = new Map([['bot', { label: 'VAuto', unread: 0 }]]);
  let activeThread = 'bot';

  // ── Session debug ──
  const debug = el('details', 'wa-debug');
  const debugSummary = el('summary', '', 'session · none');
  debug.append(debugSummary);
  const debugBody = el('pre', 'wa-debug-body', '{}');
  debug.append(debugBody);

  // ── Transcript ──
  const body = el('div', 'wa-body');

  // ── Composer ──
  const composer = el('div', 'wa-composer');
  const attach = el('button', 'wa-attach', '＋');
  attach.type = 'button';
  attach.title = 'Attach';
  const text = el('input');
  text.type = 'text';
  text.placeholder = 'Type a message';
  // Prefilled, never auto-sent: the user still chooses the phone and sends.
  if (initialText) text.value = initialText;
  const send = el('button', 'wa-send', '➤');
  send.type = 'button';
  composer.append(attach, text, send);

  // ── Attach panel (location / image) ──
  const attachPanel = el('div', 'wa-attach-panel');
  attachPanel.hidden = true;
  const imageButton = el('button', 'wa-secondary', 'Send image');
  imageButton.type = 'button';
  const imageInput = el('input');
  imageInput.type = 'file';
  imageInput.accept = 'image/*';
  imageInput.hidden = true;
  const media = el('div', 'wa-attach-row');
  media.append(imageButton, imageInput);
  attachPanel.append(media);

  chat.append(header, threadBar, debug, body, attachPanel, composer);

  // ── State ──
  function initials(name) {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => word[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }

  function setIdentity(data) {
    const role = data?.role ?? data?.session?.role ?? null;
    const name = data?.driver?.name ?? data?.rider?.name;
    const session = data?.session;
    const state = data?.state ?? session?.state;
    title.textContent = name ?? phone;
    status.textContent = `${phone}${role ? ` · ${role}` : ''}${state ? ` · ${state}` : ''}`;
    avatar.textContent = name ? initials(name) : phone.slice(-2);
    chat.dataset.role = role ?? 'new';

    // Only worth the space when there is something to see: open it mid-flow,
    // keep it a one-line label (and collapsed) when the session is idle.
    const trip = session?.current_trip_id ?? null;
    const hasData = Object.keys(session?.data ?? {}).length > 0;
    debugSummary.textContent = `session · ${state ?? 'none'}${trip ? ' · trip' : ''}`;
    debugBody.textContent = JSON.stringify(
      { role, state: state ?? null, current_trip_id: trip, data: session?.data ?? {} },
      null,
      2,
    );
    debug.open = Boolean(trip || hasData);
  }

  async function refreshState() {
    const res = await fetch(`/emu/api/state?phone=${encodeURIComponent(phone)}`);
    if (!res.ok) return;
    setIdentity(await res.json());
  }

  async function sendInbound(payload) {
    // Taking an action means you want to see the answer: re-pin to the bottom.
    pinned = true;
    const res = await fetch('/emu/api/inbound', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, ...payload }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(data.error ?? `send failed (${res.status})`);
      return;
    }
    setIdentity(data);
  }

  const onAction = (payload) => {
    void sendInbound(payload);
  };

  // ── Threads ──
  function threadOf(event) {
    const message = event.message;
    if (message.kind !== 'peer') return 'bot';
    return message.from === phone ? message.to : message.from;
  }

  function ensureThread(id) {
    if (threads.has(id)) return;
    threads.set(id, { label: id, unread: 0 });
    renderThreadBar();
    // The person's name if the emulator knows them; the number until then.
    fetch(`/emu/api/state?phone=${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const name = data?.driver?.name ?? data?.rider?.name;
        if (!name || !threads.has(id)) return;
        threads.get(id).label = `${name} · ${id.slice(-4)}`;
        renderThreadBar();
      })
      .catch(() => {});
  }

  function renderThreadBar() {
    threadBar.innerHTML = '';
    for (const [id, thread] of threads) {
      const label = thread.unread ? `${thread.label} · ${thread.unread}` : thread.label;
      const tab = el('button', `wa-thread${id === activeThread ? ' active' : ''}`, label);
      tab.type = 'button';
      tab.title = id === 'bot' ? 'VAuto bot chat' : id;
      tab.addEventListener('click', () => switchThread(id));
      threadBar.append(tab);
    }
  }

  function switchThread(id) {
    if (activeThread === id) return;
    activeThread = id;
    if (threads.has(id)) threads.get(id).unread = 0;
    attachPanel.hidden = true;
    attach.hidden = id !== 'bot';
    debug.hidden = id !== 'bot';
    text.placeholder = id === 'bot' ? 'Type a message' : `Message ${id}`;
    renderThreadBar();
    renderAll();
  }

  // ── Composer wiring ──
  function sendText() {
    const value = text.value.trim();
    if (!value) return;
    text.value = '';
    if (activeThread === 'bot') {
      void sendInbound({ kind: 'text', text: value });
      return;
    }
    // A 1:1 thread: the message goes to the other person, not the bot.
    void fetch('/emu/api/peer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: phone, to: activeThread, text: value }),
    }).then(async (res) => {
      if (res.ok) return;
      const data = await res.json().catch(() => ({}));
      toast(data.error ?? `send failed (${res.status})`);
    });
  }

  send.addEventListener('click', sendText);
  text.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      sendText();
    }
  });

  let locationPicker = null;
  attach.addEventListener('click', () => {
    attachPanel.hidden = !attachPanel.hidden;
    // Build the map lazily: Leaflet cannot measure a hidden container.
    if (!attachPanel.hidden && !locationPicker) {
      locationPicker = createLocationPicker((point) => {
        void sendInbound({ kind: 'location', ...point });
      });
      attachPanel.prepend(locationPicker);
    }
  });

  imageButton.addEventListener('click', () => imageInput.click());
  imageInput.addEventListener('change', async () => {
    const file = imageInput.files?.[0];
    if (!file) return;
    imageInput.value = '';
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    const comma = dataUrl.indexOf(',');
    void sendInbound({
      kind: 'image',
      filename: file.name,
      mimeType: file.type || 'image/jpeg',
      dataBase64: dataUrl.slice(comma + 1),
    });
  });

  // ── Transcript ──
  // `pinned` tracks whether the person is at the bottom. It is updated on
  // their own scrolls, not measured after a message arrives - by then the new
  // content has already changed scrollHeight.
  let pinned = true;

  body.addEventListener('scroll', () => {
    pinned = body.scrollHeight - body.scrollTop - body.clientHeight < 60;
  });

  function scrollToBottom(force = false) {
    if (!force && !pinned) return;
    pinned = true;
    // A tick later, the message (and any inline map) has its final size.
    // setTimeout rather than rAF: rAF does not run in a hidden tab.
    setTimeout(() => {
      body.scrollTop = body.scrollHeight;
    }, 0);
  }

  function append(item) {
    const id = threadOf(item);
    ensureThread(id);
    if (id !== activeThread) {
      // Like a WhatsApp badge: count what arrived in a thread you are not
      // looking at, clear it when you open the thread.
      threads.get(id).unread += 1;
      return;
    }
    body.append(renderEvent(item, { onAction }));
  }

  function renderAll() {
    body.innerHTML = '';
    for (const thread of threads.values()) thread.unread = 0;
    for (const item of history?.() ?? []) append(item);
    renderThreadBar();
    scrollToBottom(true);
  }

  renderThreadBar();
  renderAll();
  // One shared stream feeds every pane on the board; this pane only hears
  // about its own phone. A reset means the stream reconnected and replayed.
  const unsubscribe =
    subscribe?.(({ reset, event }) => {
      if (reset) {
        renderAll();
        return;
      }
      append(event);
      renderThreadBar();
      scrollToBottom();
    }) ?? (() => {});

  close.addEventListener('click', () => {
    unsubscribe();
    onClose?.();
  });

  void refreshState();

  return {
    el: chat,
    close: unsubscribe,
  };
}
