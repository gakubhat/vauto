/**
 * WhatsApp's text formatting, rendered the way the real client does it:
 * *bold*, _italic_, ~strikethrough~, ```monospace``` and `inline code`.
 *
 * Built as DOM nodes with textContent, never innerHTML - the text comes from
 * the bot and the person, and must never be parsed as markup.
 */

const MARKERS = [
  { marker: '```', tag: 'code' },
  { marker: '*', tag: 'strong' },
  { marker: '_', tag: 'em' },
  { marker: '~', tag: 'del' },
  { marker: '`', tag: 'code' },
];

// WhatsApp only treats a marker as formatting at a word boundary, which is why
// a snake_case id stays plain instead of turning its middle word italic.
const opensHere = (text, i) => i === 0 || /[\s([{>]/.test(text[i - 1]);
const closesHere = (text, end) =>
  end >= text.length || /[\s.,!?;:)\]}<]/.test(text[end]);

export function waText(input) {
  const frag = document.createDocumentFragment();
  let plain = '';
  let i = 0;

  const flush = () => {
    if (plain) frag.append(document.createTextNode(plain));
    plain = '';
  };

  while (i < input.length) {
    const spec = MARKERS.find((m) => input.startsWith(m.marker, i) && opensHere(input, i));
    if (!spec) {
      plain += input[i];
      i += 1;
      continue;
    }
    const start = i + spec.marker.length;
    let close = -1;
    for (let j = start + 1; j < input.length; j += 1) {
      if (
        input.startsWith(spec.marker, j) &&
        !/\s/.test(input[j - 1]) &&
        closesHere(input, j + spec.marker.length)
      ) {
        close = j;
        break;
      }
    }
    if (close === -1) {
      plain += input.slice(i, start);
      i = start;
      continue;
    }
    flush();
    const node = document.createElement(spec.tag);
    node.append(waText(input.slice(start, close)));
    frag.append(node);
    i = close + spec.marker.length;
  }
  flush();
  return frag;
}
