//! Test the Hong Kong two-fan workshop over one complete, fixed-entry phrase.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createField, stepField } from './field.mjs';

const url = new URL('../../examples/danmaku-compile/harbour.json', import.meta.url);
const [candidate] = JSON.parse(readFileSync(url)).patterns;
const still = { dx: 0, dy: 0, focus: false };
const slide = { dx: -1, dy: 0, focus: true, start: 110, length: 20 };
const climb = { dx: 1, dy: -1, focus: false, start: 127, length: 8 };

function input(tick, route, sign) {
  if (!route) return still;
  const { start, length, dx, dy, focus } = route;
  if (tick >= start && tick < start + length) return { dx: sign * dx, dy, focus };
  if (tick >= 288 && tick < 288 + length) return { dx: -sign * dx, dy: -dy, focus };
  return still;
}

function attempt(route, pattern = candidate, seed = 0) {
  const field = createField(pattern, seed);
  while (!field.hit && field.tick < pattern.cycle) {
    stepField(field, input(field.tick, route, field.sign));
  }
  return field;
}

test('a two-degree change closes the stationary bypass while opening two routes', () => {
  const baseline = structuredClone(candidate);
  baseline.rules[0].turn = 6;
  assert.equal(attempt(null, baseline).hit, null, 'holding still used to work');
  assert.equal(attempt(slide, baseline).hit.tick, 166);
  assert.equal(attempt(climb, baseline).hit.tick, 157);
  assert.deepEqual(attempt(null).hit, { id: 17, tick: 196 });
  for (const route of [slide, climb]) {
    for (const seed of [0, 1]) {
      const result = attempt(route, candidate, seed);
      assert.equal(result.hit, null);
      assert.equal(result.tick, 360);
      assert.equal(result.serial, 50);
      assert.equal(result.bullets.length, 0, 'the next phrase starts clear');
      assert.ok(Math.hypot(result.player.x - 120, result.player.y - 264) < 1e-8,
        'the pilot should finish where the phrase began');
    }
  }
});

test('sample every start around the closures, including the last viable step', () => {
  const safe = [];
  for (let start = 110; start <= 200; ++start) {
    if (!attempt({ ...slide, start }).hit) safe.push(start);
  }
  const range = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i);
  assert.deepEqual(safe, [...range(110, 128), ...range(138, 149), ...range(164, 193)]);
  assert.equal(attempt({ ...climb, start: 193 }).hit, null);
  assert.equal(attempt({ ...climb, start: 194 }).hit.tick, 195);
});

test('a ninth tick overshoots the diagonal exit', () => {
  assert.equal(attempt({ ...climb, length: 6 }).hit.tick, 230);
  assert.equal(attempt({ ...climb, length: 7 }).hit, null);
  assert.equal(attempt({ ...climb, length: 9 }).hit.tick, 157);
  for (let length = 18; length <= 23; ++length) {
    assert.equal(attempt({ ...slide, length }).hit, null, 'slide length ' + length);
  }
  assert.equal(attempt({ ...slide, length: 17 }).hit.tick, 269);
  assert.equal(attempt({ ...slide, length: 24 }).hit.tick, 201);
});

test('a safe edge and a new entry defeat the stationary-only check', () => {
  assert.equal(attempt(null).hit.tick, 196, 'waiting at the intended entry must fail');
  assert.equal(attempt(null, candidate, 4).hit, null, 'seed 4 still permits waiting');
  for (const focus of [false, true]) {
    const hold = { ...slide, start: 0, length: 360, focus };
    for (const [seed, edge] of [[0, 6], [1, 234]]) {
      const field = attempt(hold, candidate, seed);
      assert.equal(field.tick, 360);
      assert.equal(field.hit, null, 'the mirrored edge hold should survive this exercise');
      assert.equal(field.player.x, edge);
    }
  }
});
