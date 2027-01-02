//! Compare two reductions of the same attack-by-start-by-input table.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createField, stepField } from '../../field.mjs';
import { BEAT, WINDOW, order } from '../search/tapes.mjs';
import { verifyInputs } from '../transfer/run.mjs';
import { READERS, ROOT, distance, duel, edit, vertices } from '../tuning/arena.mjs';
import { flights } from '../tuning/discovery.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const serialize = data => JSON.stringify(data, null, 2) + '\n';
const hash = text => createHash('sha256').update(text).digest('hex');
const discovery = Array.from({ length: 12 }, (_, k) => 10000 + 73 * k);
const reserve = Array.from({ length: 24 }, (_, k) => 12000 + 41 * k);
const neighbourhood = vertices.filter(key => distance(key) <= 2);
const controls = [...READERS, 'stream'];
const attacks = flights().filter(p => ['tern', 'scarab', 'skate', 'raptor'].includes(p.id));

/** At most one change from neutral, e.g. [12, 'L'] waits one beat then holds left. */
export const scripts = Object.freeze([[0, 'S'], ...Array.from({ length: WINDOW / BEAT },
  (_, i) => [[BEAT * i, 'L'], [BEAT * i, 'R']]).flat()].map(Object.freeze));

/** Each probe owns a fresh field so a change in input can change subsequent aim. */
function probe(pattern, seed, [start, direction], limit, cost) {
  const field = createField(pattern, seed);
  const idle = order('S');
  const move = order(direction);
  while (!field.hit && field.tick < limit) stepField(field, field.tick < start ? idle : move);
  cost.tapes++;
  cost.tapeTicks += Math.min(WINDOW, field.tick);
  cost.tailTicks += Math.max(0, field.tick - WINDOW);
  return field.hit?.tick ?? null;
}

/** Reduce a matrix of first hits. For instance [[null, 240], [240, null]] gives fixed 1 and exact 2. */
export function countReplies(hits) {
  const clean = tick => tick === null || tick > WINDOW;
  const columns = hits[0].map((_, i) => hits.filter(row => clean(row[i])).length);
  const latest = hits.map(row => Math.max(...row.map(t => t ?? 2 * WINDOW)));
  return {
    fixed: Math.max(...columns),
    exact: hits.filter(row => row.some(clean)).length,
    successes: columns.reduce((a,b) => a+b),
    reachable: hits.map(row => row.includes(null) ? '+' : row.some(clean) ? 'L' : 'E').join(''),
    held: hits.flat().filter(t => t === null).length,
    bestTicks: latest.reduce((a,b) => a+b),
  };
}

/** Apply each floor separately. For example a gain for reader cannot offset a loss for near. */
export function choose(rows) {
  const root = rows.find(r => r.key === ROOT);
  const safe = rows.filter(r => controls.every(name => r[name] >= root[name]));
  const best = metric => safe.toSorted((a, b) =>
    a[metric] - b[metric] || a.successes - b.successes || distance(a.key) - distance(b.key) ||
    vertices.indexOf(a.key) - vertices.indexOf(b.key))[0].key;
  return { authored: ROOT, fixed: best('fixed'), exact: best('exact') };
}

/** Each observer has a second field driven by its recorded inputs for verification. */
function countControl(pattern, seeds, name, cost) {
  const attempts = seeds.map(seed => duel(pattern, seed, name, WINDOW));
  for (const { ticks } of attempts) {
    cost.controls++;
    cost.controlTicks += ticks;
    cost.checkTicks += ticks;
  }
  return attempts.filter(run => !run.hit).length;
}

/** Keep the discovery ranking independent of every continuation statistic. */
function measure(pattern, key, seeds, cost) {
  const attack = edit(pattern, key);
  const limit = seeds === discovery ? WINDOW : 2 * WINDOW;
  const hits = seeds.map(seed => scripts.map(script => probe(attack, seed, script, limit, cost)));
  const { fixed, exact, successes, ...tail } = countReplies(hits);
  const row = { key, fixed, exact, successes };
  for (const name of controls) row[name] = countControl(attack, seeds, name, cost);
  return seeds === discovery ? row : { ...row, ...tail };
}

/** Count physical deployments once, even where two selectors chose the same key. */
function collect(seeds, frozen) {
  const cost = { tapes: 0, controls: 0, tapeTicks: 0, controlTicks: 0, checkTicks: 0, tailTicks: 0 };
  const table = {};
  for (const pattern of attacks) {
    const settings = frozen?.attacks[pattern.id].choices;
    const keys = settings ? [...new Set(Object.values(settings))] : neighbourhood;
    const scores = keys.map(key => measure(pattern, key, seeds, cost));
    const choices = settings ?? choose(scores);
    table[pattern.id] = { choices, rows: Object.fromEntries(scores.map(row => [row.key, row])) };
  }
  return { seeds, cost, attacks: table };
}

/** Generate the shared training table only, e.g. discover().cost.tapes is 38,064. */
export function discover() {
  verifyInputs(read('../tuning/choices.json'), read('../search/evidence.json'));
  const fresh = [...discovery, ...reserve];
  const previous = JSON.parse(read('../transfer/evidence.json')).seeds;
  const all = [...previous, ...fresh];
  if (new Set(all.map(seed => Math.floor(seed / 2))).size !== all.length ||
      Math.min(...fresh) < 10000) throw new Error('Repeated entry');
  return { source: hash(read('run.mjs')), ...collect(discovery) };
}

/** Require the original serialized training record, e.g. evaluate(discover()) audits all four attacks. */
export function evaluate(training) {
  const lock = hash(serialize(training));
  if (lock !== read('choices.sha256').trim()) throw new Error('Unexpected discovery digest');
  return { lock, discoveryCost: training.cost, ...collect(reserve, training) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...extra] = process.argv.slice(2);
  if (extra.length || !['discovery', 'evidence'].includes(mode)) throw new Error('Expected discovery or evidence');
  const training = discover();
  process.stdout.write(serialize(mode === 'discovery' ? training : evaluate(training)));
}
