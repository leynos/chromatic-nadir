//! Test frozen attack edits against fresh routes and replays of the same inputs.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createField, stepField } from '../../field.mjs';
import { SEEDS } from '../../trials/study.mjs';
import { audit, search } from '../search/planner.mjs';
import { BEAT, WINDOW, order, outcome } from '../search/tapes.mjs';
import { verify } from '../tuning/audit.mjs';
import { DISCOVERY, RESERVED, ROOT, duel, edit } from '../tuning/arena.mjs';
import { flights } from '../tuning/discovery.mjs';

const read = path => readFileSync(new URL(path, import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const routeFile = 'd5c71f810de76259003bade3031696250e66a4ef732de17024dd6d86d3701ce6';
const budget = 2160;
const seeds = Array.from({ length: 24 }, (_, k) => 8000 + 37 * k);

/** A shuffle is a tie order, never another vote for the same edit. */
function consensus(arms, method) {
  const records = arms.filter(arm => arm.method === method);
  const edits = new Set(records.map(r => r.key));
  if (edits.size !== 1 || !isDeepStrictEqual(records.map(r => r.order), [17,43,97])) {
    throw new Error('Expected unanimous settings for ' + method);
  }
  return records[0].key;
}

/** Check the two source locks and exclude reflected starts, e.g. seeds 8000 and 8001 share a pair. */
export function verifyInputs(choices, routes) {
  const training = verify(choices);
  if (hash(routes) !== routeFile) throw new Error('The frozen route file has changed');
  const { protocol } = JSON.parse(routes);
  for (const [name, digest] of Object.entries(protocol.files)) {
    if (hash(read('../search/' + name)) !== digest) throw new Error('Route source mismatch ' + name);
  }
  const earlier = [
    ...Object.values(SEEDS).flat(), ...JSON.parse(read('../state/evidence.json')).protocol.seeds,
    ...protocol.discovery, ...protocol.holdout, ...DISCOVERY, ...RESERVED,
  ];
  const pairs = new Set(earlier.map(seed => Math.floor(seed / 2)));
  if (new Set(seeds.map(seed => Math.floor(seed / 2))).size !== seeds.length ||
      seeds.some(seed => pairs.has(Math.floor(seed / 2)))) throw new Error('Repeated entry');
  return training;
}

/** Retain only changed attacks. Identical settings share an actual deployment. */
function deployments(choices, routes) {
  const training = verifyInputs(choices, routes);
  return training.flatMap(({ id, arms }, index) => {
    const settings = { authored: ROOT, nearest: consensus(arms, 'nearest'), respond: consensus(arms, 'respond') };
    const keys = [...new Set(Object.values(settings))];
    const attacks = keys.map(key => [key, edit(flights()[index], key)]);
    return keys.length > 1 ? [{ id, settings, attacks }] : [];
  });
}

/** Project the delayed controller's verified change list onto the same 12-tick grid. */
function observe(pattern, seed) {
  const { hit, ticks, tape } = duel(pattern, seed, 'stream', WINDOW);
  const commands = Array(WINDOW / BEAT).fill('S');
  for (const { tick, ...move } of tape) {
    const symbol = 'LSR'[move.dx + 1];
    if (tick % BEAT || !isDeepStrictEqual(order(symbol), move)) throw new Error('Invalid stream control');
    commands.fill(symbol, tick / BEAT);
  }
  return { best: outcome(commands.join(''), hit), spent: ticks };
}

/** Test a successful route verbatim on another setting, holding its last command after tick 360. */
function transfer(pattern, seed, tape) {
  const f = createField(pattern, seed);
  while (!f.hit && f.tick < 2 * WINDOW) {
    const beat = Math.min(tape.length - 1, Math.floor(f.tick / BEAT));
    stepField(f, order(tape[beat]));
  }
  return { ticks: f.tick, hit: f.hit };
}

/** Recover the first hit on every target. Failed source routes have no transferable suffix. */
function one(attacks, [source, original], seed, pilot) {
  const { best, spent } = pilot === 'graph'
    ? search(original, seed, 'graph', budget) : observe(original, seed);
  if (pilot === 'graph' && spent !== budget) throw new Error('Incomplete graph budget');
  const to = { [source]: audit(original, seed, best) };
  for (const [target, pattern] of attacks) {
    if (target !== source && !best.hit) to[target] = transfer(pattern, seed, best.tape);
  }
  return { best, spent, to };
}

/** Encode contact timing, e.g. a tick 720 hit is a late loss (L). */
export function marker(result) {
  if (!result) return '-';
  if (!result.hit) return '+';
  return result.hit.tick <= WINDOW ? 'E' : 'L';
}

/** Each character is one seed, at the same offset for every setting. */
function compact(cases, attacks) {
  const changes = cases.map(({ best }) => best.hit ? 'X' : Math.min(best.changes, 2)).join('');
  const to = Object.fromEntries(attacks.map(([key]) =>
    [key, cases.map(row => marker(row.to[key])).join('')]));
  return { changes, to };
}

/** Charge search, real decisions, paired playback and blind continuations separately. */
function series(attacks, pilot, cost, digest) {
  return Object.fromEntries(attacks.map(source => {
    const cases = seeds.map(seed => one(attacks, source, seed, pilot));
    digest.update(JSON.stringify(cases));
    for (const row of cases) {
      cost[pilot] += row.spent;
      if (pilot === 'stream') cost.checkStream += row.spent;
      for (const [target, run] of Object.entries(row.to)) {
        cost[target === source[0] ? 'sourceReplay' : 'transfer'] += Math.min(run.ticks, WINDOW);
        cost.tail += Math.max(0, run.ticks - WINDOW);
      }
    }
    return [source[0], compact(cases, attacks)];
  }));
}

/** The post-hoc control covers every possible first change and the neutral route. */
function enumerate(pattern, seed) {
  const length = WINDOW / BEAT;
  const attempts = ['S'.repeat(length)];
  for (let start = 0; start < length; start++) {
    for (const direction of ['L', 'R']) {
      attempts.push('S'.repeat(start) + direction.repeat(length - start));
    }
  }
  const clean = [];
  const held = [];
  let played = 0;
  let tail = 0;
  for (const tape of attempts) {
    const result = transfer(pattern, seed, tape);
    played += Math.min(WINDOW, result.ticks);
    tail += Math.max(0, result.ticks - WINDOW);
    if (!result.hit || result.hit.tick > WINDOW) clean.push(tape);
    if (!result.hit) held.push(tape);
  }
  return { clean, held, played, tail };
}

/** Keep existence separate from the number of different successful input tapes. */
function census(attacks) {
  const full = new Map(attacks.map(([key, p]) => [key, seeds.map(seed => enumerate(p, seed))]));
  const authored = full.get(ROOT);
  return Object.fromEntries(Array.from(full, ([key, rows]) => {
    const count = readValue => rows.reduce((n, r) => n + readValue(r), 0);
    const overlap = rows.filter((r, i) => r.clean.some(t => authored[i].clean.includes(t)));
    return [key, {
      reachable: rows.map(r => r.held.length ? '+' : r.clean.length ? 'L' : 'E').join(''),
      sharedWithAuthored: overlap.length, clean: count(r => r.clean.length), held: count(r => r.held.length),
      played: count(r => r.played), tail: count(r => r.tail),
    }];
  }));
}

const choices = read('../tuning/choices.json');
const routes = read('../search/evidence.json');

/** Recompute every matched row, e.g. study().attacks.tern.graph contains both distinct settings. */
export function study() {
  const cost = { graph: 0, stream: 0, checkStream: 0, sourceReplay: 0, transfer: 0, tail: 0 };
  const digest = createHash('sha256');
  const records = deployments(choices, routes).map(({ id, settings, attacks }) => [id, {
    settings, graph: series(attacks, 'graph', cost, digest), stream: series(attacks, 'stream', cost, digest),
    census: census(attacks),
  }]);
  return {
    version: 'transfer-1', choices: hash(choices), routes: routeFile, source: hash(read('./run.mjs')),
    seeds, budget, cost, tapes: digest.digest('hex'), attacks: Object.fromEntries(records),
  };
}

/** Materialize the actual input tapes for a single predeclared matched comparison. */
function inspect(id, input) {
  const selected = deployments(choices, routes).find(row => row.id === id);
  const seed = seeds.find(n => String(n) === input);
  if (!selected || seed === undefined) throw new Error('Expected a changed attack and a fresh entry');
  const { settings, attacks } = selected;
  const all = pilot => Object.fromEntries(attacks.map(src => [src[0], one(attacks, src, seed, pilot)]));
  const exact = Object.fromEntries(attacks.map(([key, p]) => [key, enumerate(p, seed)]));
  return { id, seed, settings, graph: all('graph'), stream: all('stream'), census: exact };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...args] = process.argv.slice(2);
  if (mode === 'evidence' && !args.length) process.stdout.write(JSON.stringify(study(), null, 2) + '\n');
  else if (mode === 'case' && args.length === 2) process.stdout.write(JSON.stringify(inspect(...args), null, 2) + '\n');
  else throw new Error('Expected evidence or case ATTACK SEED');
}
