import { v4 as uuid } from 'uuid';
import { supabaseAdmin } from '../supabase/client';
import { recordEvent } from './events';

/**
 * Store one party's rating of a trip, then recompute the target's average from
 * every rating row. Recomputing (rather than adding to the stored average) means
 * a repeated or changed rating for the same trip can never be counted twice.
 */
export async function recordRating(
  tripId: string,
  byRole: 'rider' | 'driver',
  targetId: string,
  stars: number,
): Promise<void> {
  await supabaseAdmin.from('ratings').upsert(
    { id: uuid(), trip_id: tripId, by_role: byRole, target_id: targetId, stars },
    { onConflict: 'trip_id,by_role' },
  );

  const { data: rows } = await supabaseAdmin
    .from('ratings')
    .select('stars')
    .eq('target_id', targetId)
    .eq('by_role', byRole);
  const all = (rows ?? []) as Array<{ stars: number }>;
  const count = all.length;
  const avg = count === 0 ? 0 : all.reduce((sum, r) => sum + r.stars, 0) / count;

  const table = byRole === 'rider' ? 'drivers' : 'riders';
  await supabaseAdmin.from(table).update({ rating_avg: avg, rating_count: count }).eq('id', targetId);
  recordEvent('rated', { actorRole: byRole, actorId: targetId, tripId, properties: { stars } });
}
