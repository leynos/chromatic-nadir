//! Reproduce paired state graphs and replay misleading merges in the live field.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { compare, setup, WINDOW } from './search.mjs';
import { replay, witness } from './witness.mjs';

const seeds = [3000, 3002, 3004, 3006];
const arms = ['authored', 'fixed'];
const packPath = '../../../../assets/combat/patterns.json';
const read = path => readFileSync(new URL(path, import.meta.url));
const pack = JSON.parse(read(packPath));

/** Fingerprint inputs, including the shared transition and the experiment itself. */
function protocol() {
  const sources = [packPath, '../../field.mjs', 'run.mjs', 'search.mjs', 'witness.mjs'];
  const hashes = sources.map(path => [path, createHash('sha256').update(read(path)).digest('hex')]);
  return { version: 1, seeds, ...WINDOW, sources: Object.fromEntries(hashes) };
}

/** Add identically shaped numeric counters, including array entries by decision depth. */
function add(target, source) {
  for (const [key, child] of Object.entries(source)) {
    if (typeof child === 'number') target[key] = (target[key] ?? 0) + child;
    else add(target[key] ??= Array.isArray(child) ? [] : {}, child);
  }
  return target;
}

/** Aggregate only entire paired deployments. Histories within a row are dependent. */
function summarize(rows) {
  const totals = {};
  const patterns = {};
  for (const { arm, id, counts, errors } of rows) {
    const switched = Number(errors.falseClear + errors.falseHit > 0);
    add(totals[arm] ??= {}, { cases: 1, switched, counts, errors });
    const calls = Object.fromEntries(Object.entries(counts).map(([key, value]) => [
      key, Object.values(value.calls).reduce((a, b) => a + b, 0),
    ]));
    add((patterns[arm] ??= {})[id] ??= {}, {
      calls, clear: counts.tree.clear, switched, errors,
    });
  }
  return { totals, patterns };
}

/** Generate the complete trial set and only then emit the selected view. */
function survey(mode) {
  if (pack.version !== 1 || pack.hz !== 60 || pack.patterns.length !== 9 ||
      new Set(pack.patterns.map(p => p.id)).size !== 9) throw new Error('unexpected rehearsal pack');
  const rows = [];
  let proof = null;
  for (const pattern of pack.patterns) {
    for (const seed of seeds) {
      for (const arm of arms) {
        const trial = setup(pattern, seed, arm);
        const result = compare(trial);
        const { counts, errors } = result;
        rows.push({ id: pattern.id, arm, seed, start: trial.start, end: trial.end, counts, errors });
        if (arm === 'authored' && !proof) proof = witness(trial, result);
      }
    }
  }
  const data = mode === 'rows' ? { rows } : summarize(rows);
  return { protocol: protocol(), ...data, witness: proof };
}

/** Reconstruct a pair of raw histories, with no state cache or speculative simulation. */
function play([id, number, left, right, suffix]) {
  const pattern = pack.patterns.find(item => item.id === id);
  if (!pattern || !seeds.map(String).includes(number)) throw new Error('unknown deployment');
  const proof = replay(setup(pattern, Number(number), 'authored'), left, right, suffix);
  if (!proof) throw new Error('no change in survival from a live first-lock shot');
  return proof;
}

function run([mode, ...args]) {
  if (args.length === 0 && ['evidence', 'rows'].includes(mode)) return survey(mode);
  if (args.length === 5 && mode === 'replay') return play(args);
  throw new Error('expected evidence, rows, or replay PATTERN SEED FIRST SECOND SUFFIX');
}

try {
  process.stdout.write(JSON.stringify(run(process.argv.slice(2))) + '\n');
} catch (error) {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
}
