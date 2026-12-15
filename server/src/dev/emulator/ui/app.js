import { el, toast } from './dom.js';
import { createPane } from './pane.js';

const RECENT_KEY = 'wa-emulator-instances';
const MAX_RECENT = 12;

const params = new URLSearchParams(location.search);
// Prefilled composer text, e.g. the driver app's `LOGIN 482913` handoff.
const initialText = params.get('text') ?? '';
const root = document.getElementById('app');

function normalisePhone(raw) {
  const input = String(raw ?? '').trim();
  const digits = input.replace(/\D/g, '');
  if (!digits) return '';
  if (input.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

function readRecents() {
  try {
    const value = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value)
      ? value.filter((v) => typeof v === 'string' && /^\+\d{8,15}$/.test(v))
      : [];
  } catch {
    return [];
  }
}

function rememberInstance(phone) {
  const next = [phone, ...readRecents().filter((p) => p !== phone)].slice(0, MAX_RECENT);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

function forgetInstance(phone) {
  localStorage.setItem(RECENT_KEY, JSON.stringify(readRecents().filter((p) => p !== phone)));
}

function forgetAllInstances() {
  localStorage.removeItem(RECENT_KEY);
}

function boardUrl(phones) {
  const search = new URLSearchParams();
  for (const phone of phones) search.append('phone', phone);
  // Carried through so choosing a number on the launcher keeps the text.
  if (initialText) search.set('text', initialText);
  return `/emu?${search.toString()}`;
}

/**
 * Everyone already in the database (normally the Dharwad seed): open a person
 * with one click instead of typing a phone number. Green dot = rider, orange =
 * driver, matching the pane headers.
 */
async function loadUsers(container, recentsList) {
  try {
    const res = await fetch('/emu/api/users');
    if (!res.ok) return;
    const data = await res.json();
    const groups = [
      { label: 'Drivers', role: 'driver', items: data.drivers ?? [] },
      { label: 'Riders', role: 'rider', items: data.riders ?? [] },
    ].filter((group) => group.items.length);
    if (!groups.length) return;

    // Recents are stored as phone numbers only; the directory gives them a
    // name and a role colour, the same language as the seeded list below.
    const directory = new Map();
    for (const driver of data.drivers ?? []) {
      directory.set(driver.phone, { name: driver.name, role: 'driver' });
    }
    for (const rider of data.riders ?? []) {
      if (!directory.has(rider.phone)) {
        directory.set(rider.phone, { name: rider.name, role: 'rider' });
      }
    }
    if (recentsList) {
      for (const row of recentsList.querySelectorAll('.wa-recent')) {
        const entry = directory.get(row.dataset.phone);
        if (!entry) continue;
        row.querySelector('.wa-role-dot').className = `wa-role-dot ${entry.role}`;
        row.querySelector('.wa-user-name').textContent = entry.name ?? row.dataset.phone;
        row.querySelector('.wa-user-phone').textContent = entry.name ? row.dataset.phone : '';
      }
    }

    // Pick several people - or everyone - then open them all as panes on one
    // board.
    const selected = new Set();
    const rows = [];
    const everyPhone = [...new Set(groups.flatMap((group) => group.items.map((u) => u.phone)))];

    const selectAll = el('button', 'wa-inline-action', 'Select all');
    selectAll.type = 'button';
    const head = el('div', 'wa-seeded-head');
    head.append(el('div', 'wa-recents-title', 'Seeded users'), selectAll);
    container.append(head);

    const actions = el('div', 'wa-board-actions');
    const openBoard = el('button', 'wa-primary', 'Open board');
    openBoard.type = 'button';
    openBoard.disabled = true;
    actions.append(openBoard);
    // Above the list: the action belongs to the whole selection, and it stays
    // in reach when the seeded list is long.
    container.append(actions);

    const refresh = () => {
      openBoard.disabled = selected.size === 0;
      openBoard.textContent =
        selected.size > 1 ? `Open board with ${selected.size} users` : 'Open board';
      selectAll.textContent = selected.size === everyPhone.length ? 'Clear all' : 'Select all';
    };

    const setSelected = (phone, on) => {
      if (on) selected.add(phone);
      else selected.delete(phone);
      const entry = rows.find((r) => r.phone === phone);
      if (!entry) return;
      entry.row.classList.toggle('selected', on);
      entry.check.textContent = on ? '✓' : '';
    };

    selectAll.addEventListener('click', () => {
      const clear = selected.size === everyPhone.length;
      for (const phone of everyPhone) setSelected(phone, !clear);
      refresh();
    });

    openBoard.addEventListener('click', () => {
      const phones = [...selected];
      for (const phone of phones) rememberInstance(phone);
      location.href = boardUrl(phones);
    });

    for (const group of groups) {
      container.append(el('div', 'wa-group-title', group.label));
      const list = el('div', 'wa-users');
      for (const user of group.items) {
        const row = el('button', 'wa-user');
        row.type = 'button';
        const check = el('span', 'wa-check');
        row.append(
          check,
          el('span', `wa-role-dot ${group.role}`),
          el('span', 'wa-user-name', user.name ?? '(no name)'),
          el('span', 'wa-user-phone', user.phone),
        );
        row.addEventListener('click', () => {
          setSelected(user.phone, !selected.has(user.phone));
          refresh();
        });
        rows.push({ phone: user.phone, row, check });
        list.append(row);
      }
      container.append(list);
    }
    refresh();
  } catch {
    // No database behind the emulator - leave the section out.
  }
}

// ── Launcher ───────────────────────────────────────────────────────────────

function renderLauncher() {
  root.innerHTML = '';
  const page = el('div', 'wa-launcher-page');
  const card = el('div', 'wa-launcher');

  card.append(el('div', 'wa-launcher-logo', '💬'));
  card.append(el('h1', '', 'WhatsApp Emulator'));
  card.append(
    el(
      'p',
      'wa-launcher-sub',
      'Open a user, then add more from the board. Every user gets its own chat pane, all talking to the same bot.',
    ),
  );

  const form = el('form', 'wa-launch-form');
  const input = el('input');
  input.type = 'tel';
  input.placeholder = '+91 99990 00001';
  input.value = '+91';
  input.autofocus = true;
  const submit = el('button', 'wa-primary', 'Open');
  submit.type = 'submit';
  form.append(input, submit);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const phone = normalisePhone(input.value);
    if (!phone) return;
    rememberInstance(phone);
    location.href = boardUrl([phone]);
  });
  card.append(form);

  const recents = readRecents();
  let recentList = null;
  if (recents.length) {
    const clearAll = el('button', 'wa-inline-action', 'Clear all');
    clearAll.type = 'button';
    clearAll.addEventListener('click', () => {
      forgetAllInstances();
      renderLauncher();
    });
    const recentsHead = el('div', 'wa-recents-head');
    recentsHead.append(el('div', 'wa-recents-title', 'Recent instances'), clearAll);
    card.append(recentsHead);
    recentList = el('div', 'wa-recents');
    for (const phone of recents) {
      const row = el('div', 'wa-recent');
      row.dataset.phone = phone;
      const open = el('button', 'wa-recent-open');
      open.type = 'button';
      open.append(
        el('span', 'wa-role-dot'),
        el('span', 'wa-user-name', phone),
        el('span', 'wa-user-phone'),
      );
      open.addEventListener('click', () => {
        rememberInstance(phone);
        location.href = boardUrl([phone]);
      });
      const newTab = el('button', 'wa-recent-action', '↗');
      newTab.type = 'button';
      newTab.title = 'Open in a new tab';
      newTab.addEventListener('click', () => {
        rememberInstance(phone);
        window.open(boardUrl([phone]), '_blank');
      });
      const remove = el('button', 'wa-recent-action', '×');
      remove.type = 'button';
      remove.title = 'Forget';
      remove.addEventListener('click', () => {
        forgetInstance(phone);
        renderLauncher();
      });
      row.append(open, newTab, remove);
      recentList.append(row);
    }
    card.append(recentList);
  }

  const seeded = el('div', 'wa-seeded');
  card.append(
    seeded,
    el(
      'p',
      'wa-launcher-note',
      'Messages are captured by the emulator - nothing reaches Meta. History lives in the server process and is lost on restart.',
    ),
  );
  void loadUsers(seeded, recentList);

  page.append(card);
  root.append(page);
}

// ── Board ──────────────────────────────────────────────────────────────────

function renderBoard(initialPhones) {
  root.innerHTML = '';

  const board = el('div', 'wa-board');

  const bar = el('header', 'wa-board-bar');
  const home = el('a', 'wa-icon-btn', '←');
  home.href = '/emu';
  home.title = 'Instances';
  const heading = el('div', 'wa-board-title');
  heading.append(document.createTextNode('WhatsApp Emulator'));
  const count = el('span', 'wa-board-count');
  heading.append(count);

  const addForm = el('form', 'wa-add-user');
  const addInput = el('input');
  addInput.type = 'tel';
  addInput.placeholder = '+91 99990 00001';
  const addButton = el('button', 'wa-primary', 'Add user');
  addButton.type = 'submit';
  addForm.append(addInput, addButton);

  bar.append(home, heading, addForm);

  const grid = el('div', 'wa-grid');
  board.append(bar, grid);
  root.append(board);

  const panes = new Map();

  // One SSE connection for the whole board, routed to panes by phone. One
  // EventSource per pane would exhaust the browser's per-host connection
  // pool at six users and leave sends queued forever.
  const eventLog = new Map();
  const watchers = new Map();

  function historyFor(phone) {
    return [...(eventLog.get(phone) ?? [])];
  }

  function subscribePhone(phone, fn) {
    let set = watchers.get(phone);
    if (!set) {
      set = new Set();
      watchers.set(phone, set);
    }
    set.add(fn);
    return () => {
      set.delete(fn);
      if (!set.size) watchers.delete(phone);
    };
  }

  function store(event) {
    const list = eventLog.get(event.phone) ?? [];
    list.push(event);
    eventLog.set(event.phone, list);
  }

  function notify(phone, payload) {
    for (const fn of watchers.get(phone) ?? []) fn(payload);
  }

  const source = new EventSource('/emu/api/stream');
  source.addEventListener('history', (event) => {
    eventLog.clear();
    for (const item of JSON.parse(event.data)) store(item);
    for (const phone of [...watchers.keys()]) notify(phone, { reset: true });
  });
  source.addEventListener('update', (event) => {
    const item = JSON.parse(event.data);
    store(item);
    notify(item.phone, { event: item });
  });
  source.addEventListener('open', () => {
    board.dataset.connected = 'true';
  });
  source.addEventListener('error', () => {
    board.dataset.connected = 'false';
  });

  // Phone-sized panes in at most two rows: 1-2 users share a row, 3+ split
  // into ceil(n/2) columns. Columns are dropped when the window is too narrow
  // for readable phones, so the board wraps instead of squeezing them.
  function layout() {
    const count = panes.size;
    const desired = count <= 2 ? Math.max(count, 1) : Math.min(4, Math.ceil(count / 2));
    const fits = Math.max(1, Math.floor((window.innerWidth - 48) / 320));
    grid.style.gridTemplateColumns = `repeat(${Math.min(desired, fits)}, minmax(0, 390px))`;
  }

  window.addEventListener('resize', layout);

  function syncUrl() {
    history.replaceState(null, '', boardUrl([...panes.keys()]));
  }

  function updateCount() {
    count.textContent = `${panes.size} user${panes.size === 1 ? '' : 's'}`;
  }

  function addPane(phone) {
    if (panes.has(phone)) {
      toast(`${phone} is already open`);
      return;
    }
    rememberInstance(phone);
    const wrapper = el('div', 'wa-pane');
    const pane = createPane(phone, {
      onClose: () => removePane(phone),
      history: () => historyFor(phone),
      subscribe: (fn) => subscribePhone(phone, fn),
      initialText,
    });
    wrapper.append(pane.el);
    grid.append(wrapper);
    panes.set(phone, { pane, wrapper });
    updateCount();
    layout();
    syncUrl();
  }

  function removePane(phone) {
    const entry = panes.get(phone);
    if (!entry) return;
    entry.pane.close();
    entry.wrapper.remove();
    panes.delete(phone);
    updateCount();
    layout();
    syncUrl();
  }

  addForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const phone = normalisePhone(addInput.value);
    if (!phone) return;
    addInput.value = '';
    addPane(phone);
  });

  const seen = new Set();
  for (const raw of initialPhones) {
    const phone = normalisePhone(raw);
    if (!phone || seen.has(phone)) continue;
    seen.add(phone);
    addPane(phone);
  }
}

const initialPhones = params.getAll('phone');
if (initialPhones.length) renderBoard(initialPhones);
else renderLauncher();
