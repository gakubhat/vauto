/**
 * Read or change the time thresholds a simulated run needs.
 *
 * Usage (from server/):
 *   npm run ux:settings                        # show the current values
 *   npm run ux:settings -- --quote 1 --pick 1  # short window, to reach expiry
 *   npm run ux:settings -- --reset            # back to the defaults
 *
 * Local test database only. With NODE_ENV=test the app config points at
 * TEST_SUPABASE_URL (the local stack); anything else is refused so a stray
 * run can never retune the live project.
 */

import { config } from '../src/config';
import { supabaseAdmin } from '../src/supabase/client';

const DEFAULTS = { quote_window_minutes: 30, pick_deadline_minutes: 30 };

function argValue(name: string): number | undefined {
  const argv = process.argv.slice(2);
  const index = argv.indexOf(name);
  if (index === -1 || argv[index + 1] === undefined) return undefined;
  const value = Number(argv[index + 1]);
  return Number.isFinite(value) ? value : undefined;
}

function isLocal(url: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);
}

async function main() {
  if (!isLocal(config.supabaseUrl)) {
    throw new Error(
      `refusing to touch settings at ${config.supabaseUrl} - run through "npm run ux:settings" (NODE_ENV=test) so it uses the local stack`,
    );
  }

  const patch: Record<string, number> = {};
  if (process.argv.includes('--reset')) Object.assign(patch, DEFAULTS);
  const quote = argValue('--quote');
  const pick = argValue('--pick');
  if (quote !== undefined) patch.quote_window_minutes = quote;
  if (pick !== undefined) patch.pick_deadline_minutes = pick;

  if (Object.keys(patch).length) {
    const { error } = await supabaseAdmin.from('settings').update(patch).eq('id', true);
    if (error) throw error;
  }

  const { data, error } = await supabaseAdmin
    .from('settings')
    .select('quote_window_minutes, pick_deadline_minutes')
    .limit(1);
  if (error) throw error;
  console.log(`local settings: ${JSON.stringify(data?.[0])}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
