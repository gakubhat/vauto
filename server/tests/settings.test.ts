import { describe, expect, it } from 'vitest';
import { buildSettingsPatch } from '../src/lib/settings';

/**
 * Launch defaults. Removal of tuning knobs (config-and-matching) must not
 * change behaviour for the default case, so the defaults are pinned here:
 * every number below is the value the station runs with when nobody edits
 * Settings. `server/supabase/schema.sql` is the source of these defaults.
 */
const LAUNCH_DEFAULTS: Record<string, number> = {
  quote_window_minutes: 30,
  pick_deadline_minutes: 30,
  max_drivers_per_lead: 25,
  dispute_hours: 24,
  scheduled_confirm_minutes: 90,
};

describe('launch settings defaults', () => {
  it('accepts every default value unchanged', () => {
    const { patch, error } = buildSettingsPatch(LAUNCH_DEFAULTS);
    expect(error).toBeUndefined();
    for (const [key, value] of Object.entries(LAUNCH_DEFAULTS)) {
      expect(patch[key]).toBe(value);
    }
  });

  it('still refuses a zero quote window or a negative dispute clock', () => {
    expect(buildSettingsPatch({ quote_window_minutes: 0 }).error).toMatch(/quote_window_minutes/);
    expect(buildSettingsPatch({ dispute_hours: -1 }).error).toMatch(/dispute_hours/);
  });
});
