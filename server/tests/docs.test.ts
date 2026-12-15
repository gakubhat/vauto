import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Docs drift guard.
 *
 * The flow diagrams are generated from transitions.json and stay in sync by
 * construction. Everything else - states tables, button tables, the admin route
 * list, the event list - is written by hand, and that is exactly where this
 * repo has drifted before. These checks fail the suite instead of relying on
 * someone remembering.
 */

const ROOT = path.resolve(process.cwd(), '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const transitions = JSON.parse(read('docs/flows/transitions.json')) as Record<
  string,
  { states: Record<string, string>; transitions: Array<{ from: string; to: string }> }
>;

function statesTable(doc: string): string[] {
  // JS `.` does not cross newlines - capture with [\s\S].
  const m = /^## States\n([\s\S]*?)^## /m.exec(doc);
  if (!m) return [];
  return [...m[1].matchAll(/^\| `([a-z_]+)`/gm)].map((r) => r[1]);
}

describe('docs stay in sync with the code', () => {
  for (const role of ['rider', 'driver'] as const) {
    const doc = read(`docs/flows/${role}.md`);
    const inDoc = new Set(statesTable(doc));
    const inJson = new Set(Object.keys(transitions[role].states));

    it(`${role}: every documented state exists in transitions.json`, () => {
      expect([...inDoc].filter((s) => !inJson.has(s))).toEqual([]);
    });

    it(`${role}: every state in transitions.json is in the states table`, () => {
      expect([...inJson].filter((s) => !inDoc.has(s))).toEqual([]);
    });

    it(`${role}: every state referenced in the flow code is in transitions.json`, () => {
      const flow = read(`server/src/state/flows/${role}.ts`);
      const used = new Set(
        [...flow.matchAll(/state\s*(?:===|!==)\s*'([a-z_]+)'/g)].map((m) => m[1]),
      );
      expect([...used].filter((s) => !inJson.has(s))).toEqual([]);
    });

    it(`${role}: every state named in an edge is a known state`, () => {
      const unknown = transitions[role].transitions
        .flatMap((t) => [t.from, t.to])
        .filter((s) => s !== '[*]' && !inJson.has(s));
      expect([...new Set(unknown)]).toEqual([]);
    });
  }

  it('every state the flows assign exists in one of the two machines', () => {
    const known = new Set([
      ...Object.keys(transitions.rider.states),
      ...Object.keys(transitions.driver.states),
    ]);
    const assigned = ['rider', 'driver'].flatMap((role) =>
      [...read(`server/src/state/flows/${role}.ts`).matchAll(/state:\s*'([a-z_]+)'/g)].map(
        (m) => m[1],
      ),
    );
    expect([...new Set(assigned)].filter((s) => !known.has(s))).toEqual([]);
  });

  it('every button the code can send is documented', () => {
    const sources = [
      read('server/src/whatsapp/templates.ts'),
      read('server/src/state/flows/rider.ts'),
      read('server/src/state/flows/driver.ts'),
    ].join('\n');

    const ids = new Set<string>();
    for (const m of sources.matchAll(/btn\('[a-z_]+',\s*'([a-z_]+)'/g)) ids.add(m[1]);
    for (const m of sources.matchAll(/startsWith\('([a-z_]+)'\)/g)) ids.add(m[1]);
    for (const m of sources.matchAll(/id:\s*'([a-z_]+)'/g)) ids.add(m[1]);

    const docs = read('docs/flows/rider.md') + read('docs/flows/driver.md');
    expect([...ids].filter((id) => !docs.includes(id))).toEqual([]);
  });

  it('every admin route is documented', () => {
    const src = read('server/src/routes/admin.ts');
    const routes = [...src.matchAll(/adminRouter\.(?:get|post|put|patch|delete)\('([^']+)'/g)].map(
      (m) => m[1],
    );
    const doc = read('docs/admin.md');
    expect(routes.filter((r) => !doc.includes(r))).toEqual([]);
  });

  it('every analytics event is listed in overview.md, and the list is real', () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? walk(full) : e.name.endsWith('.ts') ? [full] : [];
      });
    const src = walk(path.join(ROOT, 'server/src'))
      .map((f) => fs.readFileSync(f, 'utf8'))
      .join('\n');
    const emitted = new Set([...src.matchAll(/recordEvent\('([a-z_]+)'/g)].map((m) => m[1]));

    const overview = read('docs/overview.md');
    const line = overview.split('\n').find((l) => l.startsWith('Event types:'));
    const documented = new Set(
      (line ?? '')
        .replace('Event types:', '')
        .split('·')
        .map((t) => t.replace(/[`\s]/g, ''))
        .filter(Boolean),
    );

    expect([...emitted].filter((t) => !overview.includes(t))).toEqual([]);
    expect([...documented].filter((t) => !emitted.has(t))).toEqual([]);
  });

  it('every test file is listed in testing.md', () => {
    const dir = path.join(ROOT, 'server/tests');
    const lists = (sub: string): string[] =>
      fs
        .readdirSync(path.join(dir, sub))
        .filter((f) => f.endsWith('.test.ts'))
        .map((f) => (sub ? `${sub}/${f}` : f));
    const files = [...lists(''), ...lists('flows')];
    const doc = read('docs/testing.md');
    expect(files.filter((f) => !doc.includes(f))).toEqual([]);
  });

  it('no doc carries a reference to the previous project', () => {
    const docs = [
      'docs/overview.md',
      'docs/admin.md',
      'docs/testing.md',
      'docs/local-setup.md',
      'docs/flows/rider.md',
      'docs/flows/driver.md',
      'AGENTS.md',
    ];
    const offenders = docs.filter((file) => {
      // stateDiagram-v2 is Mermaid syntax; jsonv2 is a Nominatim API param.
      const stripped = read(file).replace(/stateDiagram-v2/g, '').replace(/jsonv2/g, '');
      return /\bV2\b|\.v2-backup/.test(stripped);
    });
    expect(offenders).toEqual([]);
  });

  // AGENTS.md files are progressive disclosure: the root indexes the first
  // level, each directory doc indexes its own children. A doc nobody links is
  // dead weight, and a link to a deleted doc sends an agent nowhere.
  const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'public', 'backups', 'supabase']);
  const boundaries: string[] = [];
  (function walk(rel: string): void {
    for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      if (!e.isDirectory() || SKIP_DIRS.has(e.name)) continue;
      const child = rel ? `${rel}/${e.name}` : e.name;
      // Exact filename: existsSync on a case-insensitive filesystem also
      // matches a lowercase `agents.md` from an installed third-party skill,
      // which is not this repo's AGENTS.md convention.
      if (fs.readdirSync(path.join(ROOT, child)).includes('AGENTS.md')) boundaries.push(child);
      walk(child);
    }
  })('');

  function parentAgentsDoc(dir: string): string {
    const parts = dir.split('/');
    for (let i = parts.length - 1; i > 0; i--) {
      const candidate = parts.slice(0, i).join('/');
      if (fs.existsSync(path.join(ROOT, candidate, 'AGENTS.md'))) return `${candidate}/AGENTS.md`;
    }
    return 'AGENTS.md';
  }

  it('every AGENTS.md is linked from its nearest parent AGENTS.md', () => {
    const unlinked = boundaries.filter(
      (dir) => !read(parentAgentsDoc(dir)).includes(`${dir}/AGENTS.md`),
    );
    expect(unlinked).toEqual([]);
  });

  it('every AGENTS.md path mentioned in a doc exists', () => {
    const docs = ['AGENTS.md', ...boundaries.map((dir) => `${dir}/AGENTS.md`)];
    const mentioned = new Set<string>();
    for (const doc of docs) {
      for (const m of read(doc).matchAll(/((?:[A-Za-z0-9_.-]+\/)+AGENTS\.md)/g)) mentioned.add(m[1]);
    }
    expect([...mentioned].filter((p) => !fs.existsSync(path.join(ROOT, p)))).toEqual([]);
  });

  it('every decision entry is well formed and numbered in order', () => {
    const doc = read('docs/decisions.md');
    // The template is indented, so only real entries match at column 0.
    const ids = [...doc.matchAll(/^## (D-\d{3}) - .+$/gm)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).toEqual(ids.map((_, i) => `D-${String(i + 1).padStart(3, '0')}`));

    const malformed = doc
      .split(/^## D-\d{3} - /m)
      .slice(1)
      .map((block, i) => ({ id: ids[i], block }))
      .filter(
        ({ block }) =>
          !/- Status: (accepted|proposed|superseded|rejected)/.test(block) ||
          !/- Date: \S/.test(block) ||
          !/\*\*Context\*\*/.test(block) ||
          !/\*\*Decision\*\*/.test(block) ||
          !/\*\*Consequences\*\*/.test(block),
      )
      .map(({ id }) => id);
    expect(malformed).toEqual([]);
  });

  it('every plan file, in any topic folder, is listed in docs/plans/README.md', () => {
    const dir = path.join(ROOT, 'docs/plans');
    const files: string[] = [];
    (function walk(rel: string): void {
      for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
        const child = path.join(rel, e.name);
        if (e.isDirectory()) walk(child);
        else if (e.name.endsWith('.md') && e.name !== 'README.md') files.push(e.name);
      }
    })('');
    expect(files.length).toBeGreaterThan(0);
    const index = read('docs/plans/README.md');
    expect(files.filter((f) => !index.includes(f))).toEqual([]);
  });
});
