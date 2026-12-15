/**
 * Path coverage for a simulated run.
 *
 * Usage (from server/):
 *   npm run ux:coverage -- --phone +919980000101
 *   npm run ux:coverage -- --phone +919980000101 --phone +919990000002 --verbose
 *   npm run ux:coverage -- --file run-trace.json --json
 *
 * Reads the emulator's state trace (`GET /emu/api/trace`) and diffs it against
 * docs/flows/transitions.json: covered paths, missed paths, and transitions
 * that happened but are not documented. No database and no bot involved.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assignRoles, coverageFor, type FlowGraph } from '../src/dev/emulator/coverage';
import type { TraceEntry } from '../src/dev/emulator/trace';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function argValues(name: string): string[] {
  const out: string[] = [];
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === name && argv[i + 1] !== undefined) out.push(argv[++i]);
  }
  return out;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function loadEntries(): Promise<TraceEntry[]> {
  const file = argValues('--file')[0];
  if (file) {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as
      | TraceEntry[]
      | { entries: TraceEntry[] };
    return Array.isArray(parsed) ? parsed : parsed.entries;
  }

  const phones = argValues('--phone');
  if (!phones.length) {
    console.error('Pass --phone <number> (repeatable) or --file <trace.json>.');
    process.exit(2);
  }
  const url = argValues('--url')[0] ?? 'http://localhost:3000';
  const entries: TraceEntry[] = [];
  for (const phone of phones) {
    const res = await fetch(`${url}/emu/api/trace?phone=${encodeURIComponent(phone)}`);
    if (!res.ok) throw new Error(`trace for ${phone} -> ${res.status}: ${await res.text()}`);
    entries.push(...((await res.json()) as { entries: TraceEntry[] }).entries);
  }
  return entries;
}

async function main(): Promise<void> {
  const entries = assignRoles(await loadEntries());
  const flows = JSON.parse(
    fs.readFileSync(path.join(ROOT, '..', 'docs/flows/transitions.json'), 'utf8'),
  ) as Record<string, FlowGraph | string>;

  const report = ['rider', 'driver'].map((role) =>
    coverageFor(role, flows[role] as FlowGraph, entries),
  );

  if (hasFlag('--json')) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  for (const coverage of report) {
    const percent = coverage.total
      ? Math.round((coverage.covered.length / coverage.total) * 100)
      : 0;
    console.log(
      `\n${coverage.role}: ${coverage.covered.length}/${coverage.total} transitions covered (${percent}%)`,
    );

    if (coverage.unexpected.length) {
      console.log('  UNEXPECTED (not in transitions.json):');
      for (const e of coverage.unexpected) {
        console.log(`    ${e.from} -> ${e.to}  [${e.action}]  ${e.phone} @ ${e.at}`);
      }
    }
    if (coverage.missed.length) {
      console.log('  missed:');
      for (const m of coverage.missed) console.log(`    ${m.from} -> ${m.to}  (${m.action})`);
    }
    if (coverage.unvisitedStates.length) {
      console.log(`  states never entered: ${coverage.unvisitedStates.join(', ')}`);
    }
    if (hasFlag('--verbose')) {
      console.log('  covered:');
      for (const c of coverage.covered) {
        console.log(`    ${c.from} -> ${c.to}  x${c.count}  [${c.actions.join(', ')}]`);
      }
    }
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
