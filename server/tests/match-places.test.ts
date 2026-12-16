import { describe, it, expect } from 'vitest';
import { matchPlaces, normalizePlace } from '../src/lib/match-places';

/**
 * Elastic matching for a typed place. The rider's exact words are never
 * replaced silently: a match only ever becomes a "Did you mean?" question, so
 * these tests cover ranking, not booking.
 */

const places = [
  { id: 'p1', name: 'Jubilee Circle', name_kn: 'ಜುಬಿಲಿ ಸರ್ಕಲ್', kind: 'place' },
  { id: 'p2', name: 'Bus Stand', name_kn: 'ಬಸ್ ನಿಲ್ದಾಣ', kind: 'place' },
  { id: 'p3', name: 'Old Bus Stand', name_kn: null, kind: 'place' },
  { id: 'a1', name: 'Vidyagiri', name_kn: 'ವಿದ್ಯಾಗಿರಿ', kind: 'area' },
];

describe('normalisation', () => {
  it('trims, lowercases, strips punctuation and collapses spaces', () => {
    expect(normalizePlace('  Jubilee-Circle!! ')).toBe('jubilee circle');
    expect(normalizePlace('ಬಸ್   ನಿಲ್ದಾಣ')).toBe('ಬಸ್ ನಿಲ್ದಾಣ');
  });
});

describe('matchPlaces', () => {
  it('finds an exact English name', () => {
    const r = matchPlaces('Bus Stand', places);
    expect(r[0]).toMatchObject({ id: 'p2', exact: true });
  });

  it('finds an exact Kannada name', () => {
    const r = matchPlaces('ಜುಬಿಲಿ ಸರ್ಕಲ್', places);
    expect(r[0]).toMatchObject({ id: 'p1', exact: true });
  });

  it('tolerates a typo', () => {
    const r = matchPlaces('jublee circel', places);
    expect(r[0].id).toBe('p1');
    expect(r[0].exact).toBe(false);
  });

  it('ranks several plausible matches and keeps them all', () => {
    const r = matchPlaces('bus stand', places);
    expect(r.map((m) => m.id).slice(0, 2)).toEqual(['p2', 'p3']);
  });

  it('returns nothing for unrelated text', () => {
    expect(matchPlaces('xyzzy', places)).toEqual([]);
    expect(matchPlaces('   ', places)).toEqual([]);
  });

  it('keeps the area candidates when asked for them', () => {
    const r = matchPlaces('vidyagiri', places);
    expect(r[0]).toMatchObject({ id: 'a1', kind: 'area' });
  });
});
