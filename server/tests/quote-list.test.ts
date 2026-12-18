import { describe, it, expect } from 'vitest';
import { quoteList, type QuoteListItem } from '../src/whatsapp/templates';
import type { OutMessage } from '../src/whatsapp/spec';

function quotes(n: number): QuoteListItem[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `q${i}`,
    name: `Driver ${i}`,
    vehicle: 'KA-05-0000',
    amountPaise: 5000 + i * 100,
    rating: 4,
  }));
}

function listOf(msg: OutMessage): { body: string; rows: Array<{ id: string }> } {
  if (msg.kind !== 'list') throw new Error('expected a list');
  return { body: msg.body, rows: msg.sections.flatMap((s) => s.rows) };
}

describe('the quote list says how many it shows', () => {
  it('counts only the quotes that are actually in the list when there are more than fit', () => {
    const { body, rows } = listOf(quoteList('english', 'trip-1', quotes(12), false));

    const quoteRows = rows.filter((r) => r.id.startsWith('accept_quote_'));
    expect(quoteRows).toHaveLength(9);
    expect(body).toMatch(/^12 autos quoted\. Showing the cheapest 9/);
  });

  it('still reports the true count when everything fits', () => {
    const { body, rows } = listOf(quoteList('english', 'trip-1', quotes(3), false));
    expect(rows.filter((r) => r.id.startsWith('accept_quote_'))).toHaveLength(3);
    expect(body).toMatch(/^3 autos/);
  });

  it('puts the price first in a row, so a long name cannot cut it off', () => {
    const msg = quoteList('english', 'trip-1', quotes(1), false);
    if (msg.kind !== 'list') throw new Error('expected a list');
    const row = msg.sections[0].rows.find((r) => r.id.startsWith('accept_quote_'));
    expect(row?.title.startsWith('₹')).toBe(true);
  });

  it('explains that drivers set the price and payment is direct', () => {
    const { body } = listOf(quoteList('english', 'trip-1', quotes(1), false));
    expect(body).toContain('Drivers quote their own prices');
    expect(body).toContain('does not collect the fare');
  });

  // UX-034: one quote and no context reads as "is this all?" - say how many
  // were asked and that waiting can bring more.
  it('gives a lone quote context: how many drivers were asked', () => {
    const { body } = listOf(quoteList('english', 'trip-1', quotes(1), false, 8));
    expect(body).toContain('8 drivers');
    expect(body).toContain('more may reply');
  });

  it('keeps the hint grammatical when only one driver was asked', () => {
    const { body } = listOf(quoteList('english', 'trip-1', quotes(1), false, 1));
    expect(body).toContain('More may reply');
    expect(body).not.toContain('1 drivers');
  });

  it('does not promise more replies once the window is closed', () => {
    const { body } = listOf(quoteList('english', 'trip-1', quotes(1), true, 8));
    expect(body).not.toContain('more may reply');
  });

  it('stays quiet when the driver count is unknown', () => {
    const { body } = listOf(quoteList('english', 'trip-1', quotes(1), false));
    expect(body).not.toContain('drivers - more');
  });

  // UX-058: Cancel is destructive - it must not sit in the quote rows' section.
  it('keeps the cancel row out of the quotes section', () => {
    const msg = quoteList('english', 'trip-1', quotes(3), false);
    if (msg.kind !== 'list') throw new Error('expected a list');
    const [quotesSection, ...rest] = msg.sections;
    expect(quotesSection.rows.every((r) => r.id.startsWith('accept_quote_'))).toBe(true);
    expect(rest.some((s) => s.rows.some((r) => r.id.startsWith('cancel_trip_')))).toBe(true);
  });
});
