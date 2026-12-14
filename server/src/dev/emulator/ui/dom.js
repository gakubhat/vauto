/** Tiny DOM helpers shared by the emulator UI. */

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function toast(text) {
  const node = el('div', 'wa-toast', text);
  document.body.append(node);
  setTimeout(() => node.remove(), 3500);
}
