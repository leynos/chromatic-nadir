//! Reproduce the route-search ablation, one chosen deployment or the separate timing sample.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';
import { RULES } from '../../field.mjs';
import { allowance, BUDGETS, example, summary } from './experiment.mjs';
import { METHODS, search } from './planner.mjs';
import { BEAT, WINDOW } from './tapes.mjs';

const DISCOVERY = [4000, 4073, 4138];
const HOLDOUT = [4201, 4288, 4355, 4416, 4521, 4634, 4787, 4900];
const PACK = '../../../../assets/combat/patterns.json';

/** Resolve all inputs relative to the experiment so it can run from any directory. */
function load(name) {
  return readFileSync(new URL(name, import.meta.url));
}

/** The published values depend on these source files and the compiled pack only. */
function protocol() {
  const dependencies = ['../../field.mjs', '../../trials/pilots.mjs', PACK,
    'experiment.mjs', 'planner.mjs', 'run.mjs', 'tapes.mjs'];
  const hashes = dependencies.map(file => [file, createHash('sha256').update(load(file)).digest('hex')]);
  return {
    version: 'routes-1', hz: RULES.hz, beat: BEAT, window: WINDOW, auditEnd: 2 * WINDOW,
    budgets: BUDGETS, methods: METHODS, discovery: DISCOVERY, holdout: HOLDOUT,
    flatPlus: BUDGETS.map(budget => allowance('flatPlus', budget)),
    files: Object.fromEntries(hashes),
    columns: ['id', 'seed', 'parkHit', 'streamHit', 'streamChanges', 'plansByBudgetThenMethod'],
    plan: ['tape', 'hit', 'changes', 'held', 'auditHit', 'draws', 'proposals', 'distinct',
      'nodes', 'resumes', 'skipped'],
  };
}

/** Retain every finalist and its costs. Hit entries hold [tick, projectile ID] or null. */
function compact({ id, seed, park, stream, plans }) {
  const hit = row => row.hit ? [row.hit.tick, row.hit.id] : null;
  function pack(plan) {
    const { tape, changes, held, audit, draws, proposals, distinct, nodes, resumes, skipped } = plan;
    return [tape, hit(plan), changes, held, hit(audit), draws, proposals, distinct, nodes, resumes, skipped];
  }
  const results = plans.map(plan => METHODS.map(method => pack(plan[method])));
  return [id, seed, hit(park), hit(stream), stream.changes, results];
}

/** Every pattern and start remains in the denominator. */
function series(patterns, seeds) {
  const cases = patterns.flatMap(pattern => seeds.map(seed => example(pattern, seed)));
  return { summary: summary(cases), cases: cases.map(compact) };
}

/** One warm-up per method, then rotate order across five timed sweeps of the discovery set. */
function time(patterns) {
  const samples = Object.fromEntries(METHODS.map(method => [method, []]));
  for (let round = 0; round <= METHODS.length; ++round) {
    const offset = round % METHODS.length;
    for (const method of [...METHODS.slice(offset), ...METHODS.slice(0, offset)]) {
      const start = performance.now();
      for (const pattern of patterns) {
        for (const seed of DISCOVERY) {
          for (const budget of BUDGETS) search(pattern, seed, method, allowance(method, budget));
        }
      }
      if (round > 0) samples[method].push(Math.round(performance.now() - start));
    }
  }
  return { node: process.version, cpu: cpus()[0].model, milliseconds: samples };
}

/** Restrict the interactive example to registered deployments. */
function inspect(patterns, id, raw) {
  const seed = [...DISCOVERY, ...HOLDOUT].find(item => String(item) === raw);
  const pattern = patterns.find(item => item.id === id);
  if (!pattern || seed === undefined) throw new Error('unknown pattern or seed');
  return example(pattern, seed);
}

/** Keep the reserved comparison out of the discovery workflow. */
function run([mode, ...args]) {
  const { version, hz, patterns } = JSON.parse(load(PACK));
  if (version !== 1 || hz !== RULES.hz || new Set(patterns.map(p => p.id)).size !== 9 || patterns.length !== 9) {
    throw new Error('expected all nine compiled scripts at the shared clock rate');
  }
  if (mode === 'case' && args.length === 2) return inspect(patterns, ...args);
  if (!args.length && mode === 'time') return time(patterns);
  if (!args.length && mode === 'discovery') return series(patterns, DISCOVERY);
  if (!args.length && mode === 'evidence') {
    return { protocol: protocol(), discovery: series(patterns, DISCOVERY), holdout: series(patterns, HOLDOUT) };
  }
  throw new Error('expected discovery, evidence, time or case PATTERN SEED');
}

try {
  process.stdout.write(JSON.stringify(run(process.argv.slice(2))) + '\n');
} catch (error) {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
}
