//! Compare literal input histories with two ways of sharing live field states.
import { isDeepStrictEqual } from 'node:util';
import { createField, stepField } from '../../field.mjs';

/** Each letter commits a digital direction for 12 ticks, e.g. L moves 18 pixels left at most. */
export const ORDERS = Object.freeze({
  S: { dx: 0, dy: 0, focus: false },
  L: { dx: -1, dy: 0, focus: true },
  R: { dx: 1, dy: 0, focus: true },
});

/** A lock at tick 30 gives decisions at 6, 18, 30, 42, 54 and 66, then a wait through 258. */
export const WINDOW = Object.freeze({ lead: 24, beat: 12, depth: 6, coast: 180 });

const letters = Object.keys(ORDERS);

/** Pair both arms at the authored lock, e.g. setup(tern, 3000, 'fixed'). */
export function setup(authored, seed, arm) {
  if (!['authored', 'fixed'].includes(arm)) throw new Error('unknown control');
  const lock = Math.min(...authored.rules.filter(rule => rule.aim).map(rule => rule.at));
  if (!Number.isInteger(lock) || lock < WINDOW.lead) throw new Error('no suitable first lock');
  const pattern = arm === 'authored' ? authored : {
    ...authored, rules: authored.rules.map(rule => ({ ...rule, aim: false })),
  };
  const start = lock - WINDOW.lead;
  return { pattern, seed, arm, lock, start, end: start + WINDOW.beat * WINDOW.depth + WINDOW.coast };
}

/** Count only actual field calls, including the step on which the core was hit. */
function hold(field, letter, ticks) {
  const before = field.tick;
  while (!field.hit && field.tick - before < ticks) stepField(field, ORDERS[letter]);
  return field.tick - before;
}

/** Rebuild every deployment, avoiding a common mutable root across the three searches. */
function begin({ pattern, seed, start }) {
  const field = createField(pattern, seed);
  const prefix = hold(field, 'S', start);
  if (field.hit) throw new Error('contact before branching');
  const levels = () => Array(WINDOW.depth + 1).fill(0);
  const counts = {
    calls: { prefix, branch: 0, coast: 0 },
    live: levels(), terminal: levels(), nodes: levels(), coastHits: 0, clear: 0,
  };
  // Each full word receives the result of its first terminal prefix.
  return { field, counts, outcomes: new Map() };
}

/** Audit the three edges below every live history and the compulsory wait below every survivor. */
function check({ counts, outcomes }) {
  let expected = 1;
  for (let d = 0; d <= WINDOW.depth; ++d) {
    if (counts.live[d] + counts.terminal[d] !== expected) throw new Error('lost path at ' + d);
    expected = counts.live[d] * letters.length;
  }
  if (counts.clear + counts.coastHits !== counts.live.at(-1)) throw new Error('lost coast');
  if (outcomes.size !== letters.length ** WINDOW.depth) throw new Error('missing full word');
}

/** Expand early termination only in the audit ledger, never as extra simulated choices. */
function finish(ledger, word, hit) {
  if (word.length === WINDOW.depth) {
    if (ledger.has(word)) throw new Error('duplicate word ' + word);
    ledger.set(word, hit);
    return;
  }
  for (const letter of letters) finish(ledger, word + letter, hit);
}

/** Depth-first reference. Each distinct prefix is simulated exactly once. */
function histories(trial) {
  const study = begin(trial);
  const { counts, outcomes } = study;
  function visit(field, word) {
    const depth = word.length;
    if (field.hit) {
      ++counts.terminal[depth];
      finish(outcomes, word, field.hit);
      return;
    }
    ++counts.live[depth];
    ++counts.nodes[depth];
    if (depth === WINDOW.depth) {
      counts.calls.coast += hold(field, 'S', WINDOW.coast);
      if (field.hit) ++counts.coastHits;
      else ++counts.clear;
      finish(outcomes, word, field.hit);
      return;
    }
    for (const letter of letters) {
      const child = structuredClone(field);
      counts.calls.branch += hold(child, letter, WINDOW.beat);
      visit(child, word + letter);
    }
  }
  visit(study.field, '');
  check(study);
  return { counts, outcomes };
}

/** Index a layer. The full-state index is only a lookup hint, verified before every merge. */
function address(field, mode) {
  const { tick, player, enemy, bullets, serial } = field;
  if (mode === 'position') return JSON.stringify([tick, player.x, player.y]);
  return JSON.stringify([tick, player, enemy, bullets, serial], (_, value) =>
    Object.is(value, -0) ? '-0' : value);
}

/** Keep each incoming word for an independent per-word audit. The first owns the representative. */
function addLive(layer, child, words, mode, pairs) {
  const key = address(child, mode);
  const first = layer.get(key);
  if (!first) {
    layer.set(key, { field: child, words });
    return;
  }
  if (mode === 'exact' && !isDeepStrictEqual(first.field, child)) {
    throw new Error('unequal fields at an exact merge');
  }
  if (mode === 'position' && first.field.player.focus === child.player.focus &&
    !isDeepStrictEqual(first.field.bullets, child.bullets)) {
    pairs.push([first.words[0], words[0]]);
  }
  first.words.push(...words);
}

/** Traverse each retained node once per letter, carrying the multiplicity of its incoming paths. */
function graph(trial, mode) {
  const study = begin(trial);
  const { counts, outcomes } = study;
  const pairs = [];
  let layer = [{ field: study.field, words: [''] }];
  counts.live[0] = counts.nodes[0] = 1;
  for (let d = 1; d <= WINDOW.depth; ++d) {
    const next = new Map();
    for (const { field, words } of layer) {
      for (const letter of letters) {
        const child = structuredClone(field);
        counts.calls.branch += hold(child, letter, WINDOW.beat);
        const paths = words.map(word => word + letter);
        if (child.hit) {
          counts.terminal[d] += paths.length;
          for (const path of paths) finish(outcomes, path, child.hit);
        } else {
          counts.live[d] += paths.length;
          addLive(next, child, paths, mode, pairs);
        }
      }
    }
    counts.nodes[d] = next.size;
    layer = [...next.values()];
  }
  for (const { field, words } of layer) {
    counts.calls.coast += hold(field, 'S', WINDOW.coast);
    if (field.hit) counts.coastHits += words.length;
    else counts.clear += words.length;
    for (const word of words) finish(outcomes, word, field.hit);
  }
  check(study);
  return { counts, outcomes, pairs };
}

/** Compare the same requested six-letter input, irrespective of when a search stopped. */
function differences(truth, result) {
  const errors = { falseClear: 0, falseHit: 0, differentContact: 0 };
  for (const [word, actual] of truth) {
    if (!result.has(word)) throw new Error('missing word ' + word);
    const predicted = result.get(word);
    if (actual && !predicted) ++errors.falseClear;
    else if (!actual && predicted) ++errors.falseHit;
    else if (!isDeepStrictEqual(actual, predicted)) ++errors.differentContact;
  }
  return errors;
}

/** Search one cell of the paired design, e.g. compare(setup(tern, 3000, 'authored')). */
export function compare(trial) {
  const tree = histories(trial);
  const exact = graph(trial, 'exact');
  const position = graph(trial, 'position');
  if (!isDeepStrictEqual(tree.outcomes, exact.outcomes) ||
      !isDeepStrictEqual(tree.counts.live, exact.counts.live) ||
      !isDeepStrictEqual(tree.counts.terminal, exact.counts.terminal)) {
    throw new Error('exact state reuse changed the result');
  }
  return {
    counts: { tree: tree.counts, exact: exact.counts, position: position.counts },
    errors: differences(tree.outcomes, position.outcomes),
    outcomes: tree.outcomes, projected: position.outcomes, pairs: position.pairs,
  };
}
