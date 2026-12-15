import { describe, it, expect } from 'vitest';
import {
  parseLoginCode,
  generateLoginCode,
  hashToken,
  isLive,
} from '../src/lib/driver-app-code';

describe('driver app login', () => {
  it('reads LOGIN <code> in any case and with surrounding spaces', () => {
    expect(parseLoginCode('LOGIN 482913')).toBe('482913');
    expect(parseLoginCode('  login 000001 ')).toBe('000001');
  });

  it('ignores anything that is not exactly LOGIN plus six digits', () => {
    expect(parseLoginCode('login')).toBeNull();
    expect(parseLoginCode('LOGIN 12345')).toBeNull();
    expect(parseLoginCode('LOGIN 1234567')).toBeNull();
    expect(parseLoginCode('hello')).toBeNull();
    expect(parseLoginCode('')).toBeNull();
  });

  it('generates six digits, keeping leading zeros', () => {
    for (let i = 0; i < 50; i++) expect(generateLoginCode()).toMatch(/^\d{6}$/);
  });

  it('hashes the same value to the same digest, and different values differently', () => {
    expect(hashToken('482913')).toBe(hashToken('482913'));
    expect(hashToken('482913')).not.toBe(hashToken('482914'));
    expect(hashToken('482913')).not.toContain('482913');
  });

  it('treats an expiry as live only until it passes, and never once revoked', () => {
    const now = Date.parse('2026-12-15T10:00:00Z');
    expect(isLive('2026-12-15T10:04:59Z', now)).toBe(true);
    expect(isLive('2026-12-15T10:00:00Z', now)).toBe(false);
    expect(isLive('2026-12-15T10:04:59Z', now, '2026-12-15T09:59:00Z')).toBe(false);
  });
});
