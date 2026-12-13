import { send } from './send';
import { getDriverByPhone, getRiderByPhone } from '../state/queries';
import { langOf, t } from '../whatsapp/i18n';
import * as tpl from '../whatsapp/templates';

/**
 * A flow threw while handling a message. Say so, rather than leave the person
 * with silence: any message they send next lands in the menu again.
 */
export async function flowErrorReply(phone: string, role: 'rider' | 'driver'): Promise<void> {
  const person = role === 'driver' ? await getDriverByPhone(phone) : await getRiderByPhone(phone);
  const lang = langOf(person?.preferred_language);
  await send(phone, role, tpl.text(t('flow_error', lang)), { sessionState: null });
}
