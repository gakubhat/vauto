import { supabaseAdmin } from '../supabase/client';
import {
  LOGIN_TTL_MS,
  SESSION_TTL_MS,
  generateLoginCode,
  generateSessionToken,
  hashToken,
  isLive,
} from './driver-app-code';

/**
 * Driver app sign-in, database half. The browser starts a login (a code plus a
 * poll secret), the driver sends `LOGIN <code>` on WhatsApp, and the browser
 * polls until the message claims the code - then it gets a session cookie.
 * Only hashes are stored, so a database leak hands out nothing usable.
 */

export async function startLogin(now = Date.now()): Promise<{ code: string; pollToken: string }> {
  const code = generateLoginCode();
  const pollToken = generateSessionToken();
  const { error } = await supabaseAdmin.from('driver_login_codes').insert({
    code_hash: hashToken(code),
    poll_hash: hashToken(pollToken),
    expires_at: new Date(now + LOGIN_TTL_MS).toISOString(),
  });
  if (error) throw new Error(error.message);
  // Expired rows are dead weight; clear them opportunistically.
  void supabaseAdmin
    .from('driver_login_codes')
    .delete()
    .lt('expires_at', new Date(now - 86_400_000).toISOString())
    .then(() => undefined);
  return { code, pollToken };
}

/**
 * Called from the webhook with the driver who sent the message. Returns false
 * when the code is unknown, expired, already used, or claimed by someone else.
 * The conditional update is what makes a code single-use under a double send.
 */
export async function claimLoginCode(
  code: string,
  driverId: string,
  now = Date.now(),
): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from('driver_login_codes')
    .update({ claimed_at: new Date(now).toISOString(), driver_id: driverId })
    .eq('code_hash', hashToken(code))
    .is('claimed_at', null)
    .is('used_at', null)
    .gt('expires_at', new Date(now).toISOString())
    .select('code_hash');
  return Boolean(data && data.length > 0);
}

export type PollResult =
  | { pending: true }
  | { pending: false; sessionToken: string; driverId: string };

/**
 * The browser's half of the handoff. Once the WhatsApp message has claimed the
 * code, the first poll creates the session and burns the code; later polls and
 * a second tab get null and must start again.
 */
export async function pollLogin(pollToken: string, now = Date.now()): Promise<PollResult | null> {
  if (!pollToken) return null;
  const pollHash = hashToken(pollToken);
  const { data: row } = await supabaseAdmin
    .from('driver_login_codes')
    .select('driver_id, claimed_at, used_at, expires_at')
    .eq('poll_hash', pollHash)
    .maybeSingle();
  if (!row || row.used_at || !isLive(row.expires_at, now)) return null;
  if (!row.claimed_at || !row.driver_id) return { pending: true };

  const { data: marked } = await supabaseAdmin
    .from('driver_login_codes')
    .update({ used_at: new Date(now).toISOString() })
    .eq('poll_hash', pollHash)
    .is('used_at', null)
    .select('driver_id');
  if (!marked || marked.length === 0) return null;

  const sessionToken = await createSession(row.driver_id as string, now);
  return { pending: false, sessionToken, driverId: row.driver_id as string };
}

export async function createSession(driverId: string, now = Date.now()): Promise<string> {
  const token = generateSessionToken();
  const { error } = await supabaseAdmin.from('driver_app_sessions').insert({
    token_hash: hashToken(token),
    driver_id: driverId,
    expires_at: new Date(now + SESSION_TTL_MS).toISOString(),
  });
  if (error) throw new Error(error.message);
  return token;
}

export async function driverForSession(
  token: string,
  now = Date.now(),
): Promise<{ id: string } | null> {
  if (!token) return null;
  const { data } = await supabaseAdmin
    .from('driver_app_sessions')
    .select('driver_id, expires_at, revoked_at')
    .eq('token_hash', hashToken(token))
    .maybeSingle();
  if (!data || !isLive(data.expires_at, now, data.revoked_at)) return null;
  return { id: data.driver_id as string };
}

export async function revokeSession(token: string, now = Date.now()): Promise<void> {
  if (!token) return;
  await supabaseAdmin
    .from('driver_app_sessions')
    .update({ revoked_at: new Date(now).toISOString() })
    .eq('token_hash', hashToken(token));
}
