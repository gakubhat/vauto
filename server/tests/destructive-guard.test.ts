import { describe, it, expect } from 'vitest';
import { destructiveGuardError } from './harness';

/**
 * truncateAll() wipes every table. The guard must refuse when the "test"
 * project is the live one, including when TEST_SUPABASE_URL was pasted with a
 * trailing slash or different case. Pure: no database.
 */
const LIVE = 'https://axxxvqbsrrxzycqxnzom.supabase.co';
const TEST = 'https://zzzztestproject.supabase.co';

describe('destructive guard', () => {
  it('refuses without ALLOW_DESTRUCTIVE_TESTS', () => {
    expect(
      destructiveGuardError({ allowDestructiveTests: false, testSupabaseUrl: TEST, liveSupabaseUrl: LIVE }),
    ).toMatch(/ALLOW_DESTRUCTIVE_TESTS/);
  });

  it('allows a separate test project', () => {
    expect(
      destructiveGuardError({ allowDestructiveTests: true, testSupabaseUrl: TEST, liveSupabaseUrl: LIVE }),
    ).toBeNull();
  });

  it('refuses when TEST_SUPABASE_URL is the live project', () => {
    expect(
      destructiveGuardError({ allowDestructiveTests: true, testSupabaseUrl: LIVE, liveSupabaseUrl: LIVE }),
    ).toMatch(/LIVE project/);
  });

  it('refuses the live project even with a trailing slash or different case', () => {
    expect(
      destructiveGuardError({
        allowDestructiveTests: true,
        testSupabaseUrl: 'HTTPS://AXXXVQBSRRXZYCQXNZOM.supabase.co/',
        liveSupabaseUrl: LIVE,
      }),
    ).toMatch(/LIVE project/);
  });

  it('refuses when either URL is missing', () => {
    expect(
      destructiveGuardError({ allowDestructiveTests: true, testSupabaseUrl: '', liveSupabaseUrl: LIVE }),
    ).toMatch(/must both be set/);
    expect(
      destructiveGuardError({ allowDestructiveTests: true, testSupabaseUrl: TEST, liveSupabaseUrl: '' }),
    ).toMatch(/must both be set/);
  });
});
