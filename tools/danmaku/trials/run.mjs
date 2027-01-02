//! Headless CLI for training comparisons, replay examples and decision witnesses.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { contest, fit } from './contest.mjs';
import { history } from './history.mjs';
import { play } from './match.mjs';
import { SEEDS, study, variants } from './study.mjs';

const path = new URL('../../../assets/combat/patterns.json', import.meta.url);
const pack = JSON.parse(readFileSync(path, 'utf8'));

/** Preserve raw source fingerprints and runtime independently of the compiled pack. */
function identify() {
  const files = ['../field', 'contest', 'history', 'match', 'pilots', 'run', 'study'];
  const sources = files.map(file => file + '.mjs').concat([
    '../../../assets/combat/patterns.dmk', '../../../assets/combat/patterns.json',
  ]);
  const hashes = sources.map(file => {
    const bytes = readFileSync(new URL(file, import.meta.url));
    return [file, createHash('sha256').update(bytes).digest('hex')];
  });
  return { node: process.version, files: Object.fromEntries(hashes) };
}

/** These are deliberate demonstrations from pilot seed 7. Keep any future loss in the export. */
function watch(patterns) {
  return Object.fromEntries(patterns.map(pattern => {
    const { seed, pilot, tape, hit } = play(pattern, SEEDS.pilot[0], 'reader');
    return [pattern.id, {
      seed, policy: pilot, inputs: tape, hit: hit && { id: hit.id, tick: hit.tick },
    }];
  }));
}

/** Fit before running the reserved series. Training consumes the authored pilot arm alone. */
function report(arms, split) {
  const pilot = study(arms, 'pilot');
  const weights = fit(pilot);
  if (split === 'evidence') return evidence(arms, pilot, weights);
  const series = split === 'pilot' ? pilot : study(arms, split);
  return { protocol: arms.protocol, weights, contest: contest(weights, series), ...series };
}

/** Keep a single loss and both of its continuations next to the matched totals. */
function evidence(arms, pilot, weights) {
  function summarize(series) {
    const { metrics, rows } = series;
    const { authored, slower } = contest(weights, series);
    const held = rows.filter(row => row.pilot === 'stream');
    const stream = weights.ids.map(id => ['authored', 'slower'].map(arm =>
      held.filter(row => row.id === id && row.arm === arm && !row.hit).length));
    return { metrics, stream, contest: { authored, slower } };
  }
  const { row, tree } = inspect(arms, 'tree', ['bastion', '7', 'authored', 'park']);
  const { nodes, ...fork } = tree;
  const hitLeaves = nodes.filter(node => node.hit).length;
  return {
    protocol: arms.protocol, weights,
    pilot: summarize(pilot), holdout: summarize(study(arms, 'holdout')),
    witness: { row, ...fork, visited: nodes.length, hitLeaves },
  };
}

/** Rebuild an individual trace or inspect the last four decisions of a loss. */
function inspect(arms, mode, [id, rawSeed, arm, pilot]) {
  if (!['authored', 'slower'].includes(arm)) throw new Error('expected authored or slower');
  const pattern = arms[arm].find(item => item.id === id);
  if (!pattern) throw new Error('unknown pattern ' + id);
  if (!/^(0|[1-9][0-9]{0,9})$/.test(rawSeed)) throw new Error('expected a decimal seed');
  const row = { ...play(pattern, Number(rawSeed), pilot), arm, stamp: arms.stamp };
  const tree = mode === 'tree' ? history(pattern, row) : undefined;
  return { protocol: arms.protocol, row, tree };
}

/** Only entire batches are accepted for comparisons. */
function run([mode, ...args]) {
  const arms = variants(pack, identify());
  if (args.length === 0 && mode === 'watch') return watch(arms.authored);
  if (args.length === 0 && (Object.hasOwn(SEEDS, mode) || mode === 'evidence')) return report(arms, mode);
  if (args.length === 4 && ['trace', 'tree'].includes(mode)) return inspect(arms, mode, args);
  throw new Error('expected pilot, holdout, evidence, watch or (trace|tree) PATTERN SEED ARM PILOT');
}

try {
  const result = run(process.argv.slice(2));
  process.stdout.write(JSON.stringify(result) + '\n');
} catch (error) {
  process.stderr.write(error.message + '\n');
  process.exitCode = 1;
}
