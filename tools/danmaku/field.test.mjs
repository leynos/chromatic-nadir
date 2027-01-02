//! Observable contracts at the same tick boundary as Flight Line and self-play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flightPattern } from './campaign.mjs';
import { createField, stepField, warnings, RULES } from './field.mjs';

const still = { dx: 0, dy: 0, focus: false };

function shot(overrides = {}) {
  return {
    at: 0, every: 1, times: 1, x: 0, y: 0, shot: 'dart', count: 1,
    angle: 0, aim: false, step: 0, turn: 0, speed: 60, ...overrides
  };
}

function rehearsal(...rules) {
  return createField({ id: 'tern', cycle: 120, rules }, 0);
}

function advance(field, ticks, input = still) {
  for (let i = 0; i < ticks; ++i) stepField(field, input);
}

test('local time includes the first event and the last repeat only once', () => {
  const f = rehearsal(shot({ at: 18, every: 5, times: 2 }));
  assert.equal(warnings(f).length, 1);
  advance(f, 18);
  assert.deepEqual(f.bullets, []);
  assert.equal(warnings(f).length, 1, 'the second volley now has a cue');
  stepField(f, still);
  assert.equal(f.bullets[0].age, 1);
  advance(f, 119);
  assert.equal(f.bullets.length, 2);
  stepField(f, still);
  assert.deepEqual(f.bullets.map(b => b.id), [1, 2, 3]);
});

test('muzzle order, centred even fan, locked aim and turn are independent', () => {
  const f = rehearsal(shot({ count: 2, step: 60, times: 2, every: 2, turn: 90 }),
    shot({ aim: true, x: 12, y: 8, speed: 120 }));
  const start = { ...f.enemy };
  const dx = f.player.x - start.x - 12, dy = f.player.y - start.y - 8;
  const input = { ...still, dx: 1 };
  stepField(f, input);
  const [left, right, locked] = f.bullets;
  assert.ok(Math.abs(left.vx + 0.5) < 1e-9);
  assert.ok(Math.abs(right.vx - 0.5) < 1e-9);
  assert.ok(Math.abs(locked.vx - 2 * dx / Math.hypot(dx, dy)) < 1e-9);
  const before = { ...locked };
  advance(f, 2, input);
  assert.equal(locked.vx, before.vx);
  assert.ok(f.bullets[3].vy > 0 && f.bullets[4].vy < 0);
});

test('focused and normal diagonals travel the same distance as cardinal input', () => {
  for (const focus of [true, false]) {
    const f = rehearsal(shot({ at: 100 }));
    const start = { ...f.player };
    const input = { dx: -1, dy: -1, focus };
    stepField(f, input);
    const distance = Math.hypot(f.player.x - start.x, f.player.y - start.y);
    assert.ok(Math.abs(distance - (focus ? 1.5 : 3)) < 1e-9);
    advance(f, 300, input);
    assert.deepEqual([f.player.x, f.player.y], [6, 6]);
  }
});

test('a glancing crossing between clear endpoints counts, a near miss does not', () => {
  for (const [gap, hit] of [[3.9, true], [4, true], [4.1, false]]) {
    const f = rehearsal(shot({ speed: 240, angle: -90 }));
    f.player.x = f.enemy.x - 3.5;
    f.player.y = f.enemy.y + gap;
    stepField(f, { ...still, dx: 1 });
    assert.ok(Math.hypot(3.5, gap) > 4);
    assert.deepEqual(f.hit, hit ? { id: 1, tick: 1 } : null, 'gap ' + gap);
    const first = f.hit;
    advance(f, 5);
    assert.deepEqual(f.hit, first);
  }
});

test('the clock bounds even an almost stationary bullet and retires strays', () => {
  const f = rehearsal(shot({ speed: 1 }), shot({ angle: 180, speed: 240 }));
  f.pattern.cycle = 720;
  advance(f, 359);
  assert.deepEqual(f.bullets.map(b => b.id), [1]);
  stepField(f, still);
  assert.equal(f.bullets.length, 0);
});

test('input and seed mistakes fail before advancing the encounter', () => {
  const f = rehearsal(shot());
  for (const seed of [-1, 0.5, 2 ** 32]) {
    assert.throws(() => createField(f.pattern, seed), RangeError);
  }
  for (const input of [{ ...still, dx: 2 }, { ...still, focus: 1 }, {}]) {
    assert.throws(() => stepField(f, input), RangeError);
  }
  assert.equal(f.tick, 0);
});

/** Load the same compiled data in the project root and the Makefile test directory. */
function read(name) {
  return JSON.parse(readFileSync(new URL('../../assets/combat/' + name + '.json', import.meta.url)));
}

const packs = [['patterns', 9], ['campaign/enemies', 20], ['campaign/bosses', 13]];
const tactics = read('campaign/tactics');

test('every released opponent has exactly one script across the three packs', () => {
  const ids = packs.flatMap(([name]) => read(name).patterns.map(p => p.id));
  const opponents = read('manifest').sprites.filter(s => ['enemy', 'boss'].includes(s.kind));
  assert.equal(new Set(ids).size, ids.length, 'sprite IDs must be unique across packs');
  assert.deepEqual(ids.sort(), opponents.map(s => s.id).sort(), 'match each script by sprite ID');
});

/** Compare shots by birth order at a pair of reflected starts. */
function checkReflection(field, mirror, id) {
  assert.ok(field.bullets.length <= 600, id + ' exceeds the live shot budget');
  assert.equal(field.bullets.length, mirror.bullets.length, id + ' lost a reflected shot');
  for (const [i, bullet] of field.bullets.entries()) {
    const other = mirror.bullets[i];
    assert.equal(bullet.id, other.id, id + ' reordered a reflected shot');
    assert.ok(Math.abs(bullet.x + other.x - RULES.width) < 1e-8, id + ' lost horizontal symmetry');
    assert.ok(Math.abs(bullet.y - other.y) < 1e-8, id + ' changed reflected height');
  }
}

/** Replay a whole cycle using the same route adaptation as the gallery. */
function checkCycle(pattern) {
  const flight = flightPattern(pattern, tactics);
  const field = createField(flight, 0);
  const mirror = createField(flight, 1);
  const births = new Set();
  while (field.tick < pattern.cycle) {
    stepField(field, still);
    stepField(mirror, still);
    checkReflection(field, mirror, pattern.id);
    for (const bullet of field.bullets) {
      if (bullet.age === 1) births.add(bullet.id);
    }
  }
  const expected = pattern.rules.reduce((sum, r) => sum + r.times * r.count, 0);
  assert.equal(births.size, expected, pattern.id + ' must emit the full cycle');
  const replay = createField(flight);
  advance(replay, pattern.cycle);
  assert.deepEqual(replay, field, pattern.id + ' changed on replay');
}

for (const [name, count] of packs) {
  test('all flights in ' + name + ' reproduce from mirrored starts', () => {
    const { patterns, version, hz } = read(name);
    assert.equal(version, 1, name + ' needs the supported format');
    assert.equal(hz, RULES.hz, name + ' needs the simulation clock');
    assert.equal(patterns.length, count, name + ' needs the complete roster');
    for (const pattern of patterns) checkCycle(pattern);
  });
}
