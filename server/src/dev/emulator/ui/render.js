/**
 * Renders one emulator event as a WhatsApp-style bubble.
 *
 * Outbound events carry the real OutMessage spec, so this file is also the
 * reference for what each message kind looks like: text, buttons, list,
 * location request, location and CTA link. Inbound events are the person's
 * own messages, mirrored on the right.
 */

import { el } from './dom.js';
import { waText } from './format.js';
import { createLocationPicker } from './location.js';

function timeOf(iso) {
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function meta(event) {
  const row = el('div', 'wa-meta');
  row.append(el('span', 'wa-time', timeOf(event.at)));
  return row;
}

function bodyText(value) {
  const node = el('div', 'wa-text');
  node.append(waText(value));
  return node;
}

/** WhatsApp's hard caps: reply button 20, list row 24, list section title 24. */
const CAPS = { button: 20, row: 24, section: 24 };

/** The real client never shows more than the cap - truncate like it. */
function clip(value, cap) {
  return value.length > cap ? `${value.slice(0, cap - 1)}…` : value;
}

/**
 * A list message is one button in the bubble; the rows live in a bottom sheet,
 * and picking one takes two taps (select, then Send) on a real client. Here a
 * row tap is the send, but the sheet itself is drawn like WhatsApp's.
 */
function openSheet(title, sections, onPick) {
  const overlay = el('div', 'wa-sheet-overlay');
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) overlay.remove();
  });
  const sheet = el('div', 'wa-sheet');
  const head = el('div', 'wa-sheet-head');
  head.append(el('span', 'wa-sheet-title', clip(title, CAPS.button)));
  const close = el('button', 'wa-sheet-close', '×');
  close.type = 'button';
  close.addEventListener('click', () => overlay.remove());
  head.append(close);
  sheet.append(head);
  for (const section of sections) {
    sheet.append(el('div', 'wa-sheet-section', clip(section.title, CAPS.section)));
    for (const row of section.rows) {
      const item = el('button', 'wa-sheet-row');
      item.type = 'button';
      item.append(el('div', 'wa-sheet-row-title', clip(row.title, CAPS.row)));
      if (row.description) item.append(el('div', 'wa-sheet-row-desc', row.description));
      item.addEventListener('click', () => {
        overlay.remove();
        onPick(row);
      });
      sheet.append(item);
    }
  }
  overlay.append(sheet);
  document.body.append(overlay);
}

function replyButton(label, onClick) {
  const button = el('button', 'wa-reply', clip(label, CAPS.button));
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function templateText(message) {
  const params = (message.components ?? []).flatMap((component) =>
    Array.isArray(component.parameters) ? component.parameters : [],
  );
  const values = params.map((p) => p.text ?? JSON.stringify(p));
  return values.length ? values.join(' · ') : '(no parameters)';
}

function renderMessage(message, onAction, eventPhone) {
  const content = el('div', 'wa-content');

  switch (message.kind) {
    case 'text':
      content.append(bodyText(message.body));
      break;

    case 'location_request':
      content.append(
        bodyText(message.body),
        createLocationPicker((point) => onAction({ kind: 'location', ...point })),
      );
      break;

    case 'cta_url': {
      content.append(bodyText(message.body));
      const link = el('a', 'wa-reply', message.button);
      link.href = message.url;
      link.target = '_blank';
      link.rel = 'noreferrer';
      content.append(link);
      break;
    }

    case 'buttons':
      if (message.header) content.append(el('div', 'wa-msg-header', message.header));
      content.append(bodyText(message.body));
      if (message.footer) content.append(el('div', 'wa-footer', message.footer));
      for (const button of message.buttons) {
        content.append(
          replyButton(button.title, () =>
            onAction({ kind: 'button', id: button.id, title: button.title }),
          ),
        );
      }
      break;

    case 'list':
      if (message.header) content.append(el('div', 'wa-msg-header', message.header));
      content.append(bodyText(message.body));
      if (message.footer) content.append(el('div', 'wa-footer', message.footer));
      content.append(
        replyButton(message.button, () =>
          openSheet(message.button, message.sections, (row) =>
            onAction({ kind: 'list', id: row.id, title: row.title }),
          ),
        ),
      );
      break;

    case 'location': {
      const card = el('div', 'wa-loc');
      card.append(el('div', 'wa-loc-pin', '📍'));
      const info = el('div');
      if (message.name) info.append(el('div', 'wa-loc-name', message.name));
      if (message.address) info.append(el('div', 'wa-loc-address', message.address));
      info.append(el('div', 'wa-loc-coords', `${message.lat}, ${message.lng}`));
      card.append(info);
      content.append(card);
      break;
    }

    case 'template':
      content.append(el('div', 'wa-chip', `template: ${message.templateName}`));
      content.append(bodyText(templateText(message)));
      break;

    case 'button':
    case 'list': {
      const prefix = message.kind === 'button' ? '⚡' : '☰';
      content.append(bodyText(`${prefix} ${message.title}`));
      break;
    }

    case 'image':
      content.append(bodyText(`📷 ${message.filename}`));
      break;

    case 'peer': {
      const outgoing = message.from === eventPhone;
      content.append(
        el('div', 'wa-chip', outgoing ? `direct message to ${message.to}` : `direct message from ${message.from}`),
      );
      content.append(bodyText(message.body));
      break;
    }

    default:
      content.append(bodyText(JSON.stringify(message)));
  }

  return content;
}

function rowSide(event) {
  // A direct message is the person's own bubble when they sent it and an
  // incoming one when they received it - the opposite of the bot's direction
  // convention, where "in" is the person talking.
  if (event.message.kind === 'peer') {
    return event.message.from === event.phone ? 'user' : 'bot';
  }
  return event.direction === 'in' ? 'user' : 'bot';
}

export function renderEvent(event, { onAction }) {
  const row = el('div', `wa-row ${rowSide(event)}`);
  const bubble = el('div', 'wa-bubble');
  bubble.append(renderMessage(event.message, onAction, event.phone), meta(event));
  row.append(bubble);
  return row;
}
