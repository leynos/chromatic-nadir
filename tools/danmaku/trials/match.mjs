//! Run one finite exposure, preserving a tape that can be verified without a pilot.
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { createField, stepField, RULES } from '../field.mjs';
import { controller } from './pilots.mjs';

/** Each deployment is cut off after this many ticks, e.g. 720 at 60 Hz is 12 seconds. */
export const HORIZON = 720;

/** Append run lengths to keep a deliberate pause distinguishable from missing data. */
function record(tape, { dx, dy, focus }) {
  const last = tape.at(-1);
  if (last && last[1] === dx && last[2] === dy && last[3] === focus) {
    last[0] += 1;
  } else {
    tape.push([1, dx, dy, focus]);
  }
}

/** Expand the recorded holds for independent playback, e.g. [2,1,0,false] gives two right ticks. */
export function inputs({ ticks, tape }) {
  const orders = [];
  for (const [count, dx, dy, focus] of tape) {
    if (!Number.isInteger(count) || count <= 0 || count + orders.length > HORIZON) {
      throw new Error('invalid tape length');
    }
    for (let i = 0; i < count; ++i) orders.push({ dx, dy, focus });
  }
  if (orders.length !== ticks) throw new Error('incomplete or trailing tape');
  return orders;
}

/** Group nearby shots into one incident until half a second of relief. */
function pressure() {
  let calm = 0;
  let recovering = false;
  const metrics = { close: 0, incidents: 0, recoveries: 0, longestQuiet: 0 };
  function observe({ player, bullets, hit }) {
    const close = hit || bullets.some(bullet => {
      const range = bullet.radius + player.radius + 8;
      return (bullet.x - player.x) ** 2 + (bullet.y - player.y) ** 2 <= range ** 2;
    });
    if (close) {
      if (!recovering) metrics.incidents++;
      recovering = true;
      calm = 0;
      metrics.close++;
    } else {
      calm++;
      metrics.longestQuiet = Math.max(metrics.longestQuiet, calm);
      if (recovering && calm === 30) {
        metrics.recoveries++;
        recovering = false;
      }
    }
  }
  return { metrics, observe };
}

/** Preserve a contact's identity, launch clock and the last sampled positions. */
function contact({ hit, bullets, tick, player }, retiring) {
  if (!hit) return null;
  const matches = item => item.id === hit.id;
  const bullet = bullets.find(matches) ?? retiring.find(matches);
  if (!bullet || hit.tick !== tick) throw new Error('contact lacks the striking bullet');
  return {
    ...hit, shot: bullet.shot, fired: tick - bullet.age,
    centre: [player.x, player.y], position: [bullet.x, bullet.y],
  };
}

/** The field owns spawning, bounds and contact. Measurements never alter its state. */
function run(pattern, seed, decide) {
  const field = createField(pattern, seed);
  const tape = [];
  const digest = createHash('sha256');
  const { metrics, observe } = pressure();
  let retiring;
  while (!field.hit && field.tick < HORIZON) {
    const order = decide(field);
    record(tape, order);
    // A shot can strike on the very tick the field discards it.
    retiring = field.bullets.filter(bullet => bullet.age === RULES.lifetime - 1);
    stepField(field, order);
    observe(field);
    digest.update(JSON.stringify([field.tick, field.player, field.enemy, field.bullets, field.hit]));
  }
  const [, dx, dy, focus] = tape[0];
  return {
    ticks: field.tick, hit: contact(field, retiring), ...metrics,
    changes: tape.length - Number(!dx && !dy && !focus), tape, trace: digest.digest('hex'),
  };
}

/** Check the tape against a fresh deployment. For example, replay(pattern, row) rejects a shifted key. */
export function replay(pattern, row) {
  const orders = inputs(row);
  const played = run(pattern, row.seed, ({ tick }) => {
    if (!orders[tick]) throw new Error('tape ended before termination');
    return orders[tick];
  });
  if (pattern.id !== row.id || Object.keys(played).some(key => !isDeepStrictEqual(played[key], row[key]))) {
    throw new Error('replay diverged for ' + row.id + '/' + row.seed);
  }
}

/** Run twice, then replay the inputs. For example, play(tern, 7, 'park') attributes the first hit. */
export function play(pattern, seed, pilot) {
  const first = run(pattern, seed, controller(pilot));
  const second = run(pattern, seed, controller(pilot));
  if (!isDeepStrictEqual(first, second)) throw new Error('pilot is not reproducible');
  const row = { id: pattern.id, seed, pilot, ...first };
  replay(pattern, row);
  return row;
}
