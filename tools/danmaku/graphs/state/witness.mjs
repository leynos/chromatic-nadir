//! Replay two converging approaches without either graph or a controller.
import { isDeepStrictEqual } from 'node:util';
import { createField, stepField } from '../../field.mjs';
import { ORDERS, WINDOW } from './search.mjs';

/** Recreate the field at the lock, the merge, and the end of the common continuation. */
function fly(trial, prefix, suffix) {
  const field = createField(trial.pattern, trial.seed);
  const word = prefix + suffix;
  const boundary = trial.start + prefix.length * WINDOW.beat;
  let aim, merge;
  while (!field.hit && field.tick < trial.end) {
    if (field.tick === trial.lock) aim = [field.player.x, field.player.y];
    if (field.tick === boundary) merge = structuredClone(field);
    const beat = Math.floor((field.tick - trial.start) / WINDOW.beat);
    stepField(field, ORDERS[word[beat] ?? 'S']);
  }
  if (!merge) throw new Error('first contact precedes merge');
  return { prefix, aim, merge, hit: field.hit };
}

/** Locate an already airborne threat in both continuations, irrespective of its later fate. */
function describe(path, id, tick) {
  const bullet = path.merge.bullets.find(item => item.id === id);
  if (!bullet || path.merge.tick - bullet.age !== tick) return null;
  const { prefix, aim, hit } = path;
  return { prefix, aim, position: [bullet.x, bullet.y], velocity: [bullet.vx, bullet.vy], hit };
}

/** Replay a claimed alias, e.g. replay(trial, 'SSL', 'LLR', 'SSS') for a six-beat pair. */
export function replay(trial, first, second, suffix) {
  if (![first, second, suffix].every(text => typeof text === 'string' && /^[SLR]*$/.test(text)) ||
      first.length !== second.length || first.length + suffix.length !== WINDOW.depth ||
      first === second || first.length * WINDOW.beat <= WINDOW.lead) {
    throw new Error('expected divergent equal-length prefixes after the lock and a common suffix');
  }
  const a = fly(trial, first, suffix);
  const b = fly(trial, second, suffix);
  if (!isDeepStrictEqual(a.merge.player, b.merge.player)) {
    throw new Error('expected the same pilot at the merge');
  }
  if (isDeepStrictEqual(a.aim, b.aim) || Boolean(a.hit) === Boolean(b.hit)) return null;
  const { id } = a.hit ?? b.hit;
  const routes = [describe(a, id, trial.lock), describe(b, id, trial.lock)];
  if (routes.includes(null) || isDeepStrictEqual(routes[0].velocity, routes[1].velocity)) return null;
  const { player, tick } = a.merge;
  return {
    id: trial.pattern.id, seed: trial.seed, start: trial.start, lock: trial.lock,
    merge: { tick, x: player.x, y: player.y, focus: player.focus },
    suffix, end: trial.end, bullet: id, routes,
  };
}

/** Find a counterexample, e.g. witness(trial, compare(trial)) in breadth-first merge order. */
export function witness(trial, { pairs, outcomes, projected }) {
  for (const [first, second] of pairs) {
    for (const [word, hit] of outcomes) {
      if (!word.startsWith(first)) continue;
      const suffix = word.slice(first.length);
      if (Boolean(hit) === Boolean(outcomes.get(second + suffix))) continue;
      const proof = replay(trial, first, second, suffix);
      if (!proof) continue;
      const predicted = projected.get(word);
      for (const route of proof.routes) {
        const input = route.prefix + suffix;
        if (!isDeepStrictEqual(route.hit, outcomes.get(input)) ||
            !isDeepStrictEqual(predicted, projected.get(input))) {
          throw new Error('claimed divergence did not reproduce');
        }
      }
      return { ...proof, positionPrediction: predicted };
    }
  }
  return null;
}
