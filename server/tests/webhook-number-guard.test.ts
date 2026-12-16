import { describe, it, expect } from 'vitest';
import { config } from '../src/config';
import { isOwnDelivery } from '../src/routes/webhook';

/**
 * The webhook serves exactly one WhatsApp number, but a Meta app can be
 * subscribed to more than one WABA - and dev and prod share a WABA. Without
 * this guard a delivery for the other environment's number would run against
 * this environment's database.
 *
 * Pure: no HTTP and no database. `value` is the payload Meta puts in
 * entry[].changes[].value for both messages and statuses.
 */

function delivery(phoneNumberId: unknown): Record<string, unknown> {
  return {
    messaging_product: 'whatsapp',
    metadata: { display_phone_number: '919999999999', phone_number_id: phoneNumberId },
    messages: [{ from: '919448267561', id: 'wamid.TEST', type: 'text', text: { body: 'hi' } }],
  };
}

describe('webhook phone_number_id guard', () => {
  it('accepts a delivery for the number this app is configured to serve', () => {
    expect(isOwnDelivery(delivery(config.whatsappPhoneNumberId))).toBe(true);
  });

  it('accepts a payload with no phone_number_id', () => {
    // Other webhook fields (template status, account alerts) carry no
    // metadata.phone_number_id, and they must keep flowing.
    expect(isOwnDelivery(undefined)).toBe(true);
    expect(isOwnDelivery({})).toBe(true);
    expect(isOwnDelivery({ metadata: {} })).toBe(true);
  });

  it('rejects a delivery for another number', () => {
    expect(isOwnDelivery(delivery('1234567890'))).toBe(false);
  });

  it('rejects a number that merely contains the configured one', () => {
    expect(isOwnDelivery(delivery(`${config.whatsappPhoneNumberId}0`))).toBe(false);
    expect(isOwnDelivery(delivery(`0${config.whatsappPhoneNumberId}`))).toBe(false);
  });

  it('compares as text, so a numeric id is not rejected by its type', () => {
    expect(isOwnDelivery(delivery(Number(config.whatsappPhoneNumberId)))).toBe(true);
  });
});
