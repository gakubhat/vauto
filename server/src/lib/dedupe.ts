const TTL_MS = 10 * 60_000;
const seen = new Map<string, number>();

/**
 * True the first time a message id is seen within the TTL, false on any repeat.
 * In-memory: the app runs as one instance, and a restart only forgets ids that
 * are long past the window Meta redelivers inside.
 */
export function firstTime(id: string, now = Date.now()): boolean {
  for (const [key, at] of seen) {
    if (now - at > TTL_MS) seen.delete(key);
  }
  if (!id) return true;
  if (seen.has(id)) return false;
  seen.set(id, now);
  return true;
}
