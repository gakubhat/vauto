import crypto from 'crypto';

/** How long a login code waits for the driver's WhatsApp message. */
export const LOGIN_TTL_MS = 5 * 60_000;
/** How long a signed-in browser stays signed in. */
export const SESSION_TTL_MS = 30 * 86_400_000;

/** `LOGIN 482913` - the message a driver sends from WhatsApp to sign in. */
const LOGIN_RE = /^login\s+(\d{6})$/i;

/**
 * The driver app signs in through WhatsApp: the browser shows a code, the
 * driver sends `LOGIN <code>` from their own number, and WhatsApp proves who
 * they are. This module is the pure half - no database, no config - so the
 * rules are unit-tested without a stack.
 */
export function parseLoginCode(text: string): string | null {
  const match = LOGIN_RE.exec(text.trim());
  return match ? match[1] : null;
}

export function generateLoginCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Codes and session tokens are stored hashed: a database leak must not hand out live logins. */
export function hashToken(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/** A stored expiry is live only when it is in the future and has not been revoked. */
export function isLive(
  expiresAt: string | Date,
  now = Date.now(),
  revokedAt: string | Date | null = null,
): boolean {
  if (revokedAt) return false;
  return new Date(expiresAt).getTime() > now;
}
