//! Freeze search choices without loading or measuring a single reserved encounter.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CUT, DISCOVERY, measure, READERS, SIMPLE, vertices } from './arena.mjs';
import { BUDGET, METHODS, ORDERS, search } from './select.mjs';

const releases = '../../../../assets/combat/patterns.json';
const files = [releases, '../../field.mjs', '../../trials/pilots.mjs', '../../trials/match.mjs',
  'arena.mjs', 'select.mjs', 'discovery.mjs'];
const read = path => readFileSync(new URL(path, import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const { patterns, hz, version } = JSON.parse(read(releases));

/** Isolate the nine fixed exercises from any future addition to the pack. */
export function flights() {
  const expected = 'tern wasp scarab skate ace raptor hermit manta bastion';
  if (hz !== 60 || version !== 1 || patterns.map(p => p.id).join(' ') !== expected) {
    throw new Error('Expected the nine published version 1 exercises');
  }
  return patterns;
}

/** Detect changes to the training protocol before reusing saved choices. */
export function specification() {
  return {
    protocol: 'edits-1', budget: BUDGET, horizon: CUT, discovery: DISCOVERY,
    orders: ORDERS, methods: METHODS, cheap: SIMPLE, readers: READERS,
    files: Object.fromEntries(files.map(file => [file, hash(read(file))]))
  };
}

function train(pattern) {
  const cache = new Map();
  function observe(key) {
    if (!cache.has(key)) cache.set(key, measure(pattern, key, DISCOVERY));
    return cache.get(key);
  }
  // Purchase the limited settings first. Only then exhaust the grid to compute regret.
  const arms = ORDERS.flatMap(seed => METHODS.map(method => search(method, seed, observe)));
  const best = ORDERS.map(seed => {
    const { key, rank } = search('all', seed, observe);
    return { order: seed, key, rank };
  });
  if (cache.size !== vertices.length) throw new Error('Incomplete reference grid');
  const measured = vertices.map(key => cache.get(key));
  return {
    id: pattern.id, arms, best, ticks: measured.reduce((sum,x) => sum + x.ticks, 0),
    measurements: hash(JSON.stringify(measured))
  };
}

/** Run the complete discovery grid. Use the stdout record to lock the selections. */
export function trainAll() {
  return { spec: specification(), training: flights().map(train) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(trainAll(), null, 2) + '\n');
}
