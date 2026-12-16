/**
 * Elastic matching for a place the rider typed.
 *
 * Latin-to-Kannada transliteration is deliberately out of scope: the bilingual
 * name fields cover the common case, and a wrong guess is worse than no guess.
 * A match is only ever a suggestion - the rider confirms it, and "no" keeps
 * exactly what they typed.
 */

export interface MatchCandidate {
  id: string;
  name: string;
  name_kn?: string | null;
  kind?: string;
}

export interface PlaceMatch {
  id: string;
  name: string;
  name_kn: string | null;
  kind: string;
  /** 0..1 - exact name matches are 1. */
  score: number;
  exact: boolean;
}

/**
 * Trim, lowercase, strip punctuation and collapse spaces. Kannada keeps its
 * script; it has no case, so lowercasing is a no-op there.
 */
export function normalizePlace(s: string): string {
  return s
    .trim()
    .toLowerCase()
    // \p{M} keeps Kannada's combining marks - without it every vowel sign is
    // stripped and two different Kannada names normalise to the same skeleton.
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Levenshtein distance over code units. Names are short, so this is cheap. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

const similarity = (a: string, b: string): number =>
  1 - editDistance(a, b) / Math.max(a.length, b.length, 1);

/**
 * Compare word by word, so a typo inside a word ("jublee") still matches while
 * a shared word ("bus stand" vs "old bus stand") ranks the shorter name first.
 */
function tokenScore(qTokens: string[], nTokens: string[]): number {
  if (qTokens.length === 0 || nTokens.length === 0) return 0;
  const used = new Set<number>();
  let total = 0;
  for (const qt of qTokens) {
    let best = 0;
    let bestAt = -1;
    nTokens.forEach((nt, i) => {
      if (used.has(i)) return;
      const s = similarity(qt, nt);
      if (s > best) {
        best = s;
        bestAt = i;
      }
    });
    if (bestAt >= 0) used.add(bestAt);
    total += best;
  }
  const coverage = total / qTokens.length;
  // A name with words the rider did not say is a weaker match than a tight one.
  const leftover = (nTokens.length - used.size) / nTokens.length;
  return coverage * (1 - 0.3 * leftover);
}

/** Word-level closeness blended with plain token overlap. */
function scoreName(query: string, name: string): { score: number; exact: boolean } {
  if (query === name) return { score: 1, exact: true };
  const qTokens = query.split(' ').filter(Boolean);
  const nTokens = name.split(' ').filter(Boolean);
  const q = new Set(qTokens);
  const n = new Set(nTokens);
  const shared = [...q].filter((tok) => n.has(tok)).length;
  const jaccard = shared / Math.max(1, new Set([...q, ...n]).size);
  return { score: 0.7 * tokenScore(qTokens, nTokens) + 0.3 * jaccard, exact: false };
}

const MIN_SCORE = 0.45;

/**
 * Ranked candidates for a typed query, best first. Empty when nothing is
 * close enough - the caller then keeps the typed text as today.
 */
export function matchPlaces(query: string, candidates: MatchCandidate[]): PlaceMatch[] {
  const q = normalizePlace(query);
  if (!q) return [];
  return candidates
    .map((c) => {
      const names = [c.name, c.name_kn ?? ''].filter(Boolean).map(normalizePlace);
      let best = { score: 0, exact: false };
      for (const name of names) {
        const s = scoreName(q, name);
        if (s.exact) best = s;
        else if (!best.exact && s.score > best.score) best = s;
      }
      return {
        id: c.id,
        name: c.name,
        name_kn: c.name_kn ?? null,
        kind: c.kind ?? 'place',
        score: best.score,
        exact: best.exact,
      };
    })
    .filter((m) => m.exact || m.score >= MIN_SCORE)
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score);
}

/**
 * True when the best match is safe to show alone: exact, or clearly ahead of
 * the runner-up. Otherwise several matches are offered as a short list.
 */
export function isStrongMatch(matches: PlaceMatch[]): boolean {
  const [best, second] = matches;
  if (!best) return false;
  if (best.exact) return true;
  return best.score >= 0.7 && (!second || best.score - second.score >= 0.15);
}
