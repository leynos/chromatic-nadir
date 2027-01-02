//! Check the campaign at the same simulation boundary as Flight Line.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { flightPattern } from './campaign.mjs';
import { createField, stepField, warnings, RULES } from './field.mjs';
import { HORIZON, inputs } from './trials/match.mjs';

/** Resolve packs from either the project root or the Makefile's test directory. */
function read(name) {
  return JSON.parse(readFileSync(new URL('../../assets/combat/' + name + '.json', import.meta.url)));
}

const enemies = read('campaign/enemies');
const bosses = read('campaign/bosses');
const patterns = [...enemies.patterns, ...bosses.patterns];
const tactics = read('campaign/tactics');
const watch = read('campaign/watch');

test('legacy flights keep their identity and campaign drills keep their sprite', () => {
  for (const original of read('patterns').patterns) {
    assert.equal(flightPattern(original, tactics), original, original.id + ' retains its old route');
  }
  const inherited = { id: 'constructor' };
  assert.equal(flightPattern(inherited, {}), inherited, 'only explicit tactics select a path');
  const first = Object.freeze(enemies.patterns[0]);
  const adapted = flightPattern(first, tactics);
  assert.deepEqual(adapted, { ...first, id: 'tern', sprite: 'pipit' }, 'Pipit flies the Tern route');
  assert.equal(adapted.rules, first.rules, 'changing the path must retain the compiled rules');
});

test('each campaign aircraft has one attack, a hint and a matching recording', () => {
  for (const [pack, total] of [[enemies, 20], [bosses, 13]]) {
    assert.equal(pack.version, 1, 'the field consumes version 1');
    assert.equal(pack.hz, RULES.hz, 'the clock must match the cues');
    assert.equal(pack.patterns.length, total, 'the full roster should be available');
  }
  const ids = patterns.map(pattern => pattern.id).sort();
  assert.deepEqual(Object.keys(tactics).sort(), ids, 'assign tactics once per aircraft');
  assert.deepEqual(Object.keys(watch).sort(), ids, 'record each drill once');
  const weapons = new Set();
  const attacks = new Set();
  for (const { id, rules } of patterns) {
    const { weapon, hint } = tactics[id];
    assert.ok(weapon.trim() && hint.trim(), id + ' needs a title and a piloting hint');
    weapons.add(weapon);
    const signature = rules.map(({ x, y, ...rest }) => rest);
    attacks.add(JSON.stringify(signature));
  }
  assert.equal(weapons.size, ids.length, 'each weapon has its own title');
  assert.equal(attacks.size, ids.length, 'moving the guns alone cannot create a new attack');
  for (const { id } of bosses.patterns) {
    assert.equal(tactics[id].path, 'bastion', id + ' needs the wide boss flight envelope');
  }
});

/** Derive a gun key from a moving flash or a bullet at its original position. */
function gun(pose, x, y) {
  return Math.round(x - pose.x) + ',' + Math.round(y - pose.y);
}

/** A moving gun must show one continuous countdown before each release. */
function observeCues(field, pending) {
  const guns = new Set();
  for (const { x, y, shot, inTicks } of warnings(field)) {
    const key = gun(field.enemy, x, y);
    const label = field.pattern.sprite + ' at ' + field.tick + ' gun ' + key;
    assert.ok(x >= 0 && x < RULES.width && y >= 0 && y < RULES.height, label + ' cue offscreen');
    assert.ok(!guns.has(key), label + ' countdown concealed by a second cue');
    guns.add(key);
    const target = [field.tick + inTicks, key, shot].join('/');
    const seen = pending.get(target) ?? 0;
    assert.equal(inTicks, 18 - seen, label + ' countdown skipped a tick');
    pending.set(target, seen + 1);
  }
}

/** Recover the original muzzle before the first movement of a new shot. */
function* launches(field, pose) {
  for (const bullet of field.bullets) {
    if (bullet.age !== 1) continue;
    const key = gun(pose, bullet.x - bullet.vx, bullet.y - bullet.vy);
    yield { key, bullet };
  }
}

/** Every fan consumes one completed warning, regardless of its size. */
function checkBirths(field, pose, pending) {
  const births = new Set();
  for (const { key, bullet } of launches(field, pose)) {
    births.add([field.tick - 1, key, bullet.shot].join('/'));
  }
  for (const key of births) {
    assert.equal(pending.get(key), 18, field.pattern.sprite + ' unannounced shot ' + key);
    pending.delete(key);
  }
}

test('every release has an unobscured 18-tick cue, including across the loop', () => {
  for (const pattern of patterns) {
    const field = createField(flightPattern(pattern, tactics), 7);
    const pending = new Map();
    while (field.tick < 2 * pattern.cycle) {
      const pose = { ...field.enemy };
      observeCues(field, pending);
      stepField(field, { dx: 0, dy: 0, focus: false });
      checkBirths(field, pose, pending);
    }
    assert.equal(pending.size, 0, pattern.id + ' incomplete warning at the seam');
    const shots = pattern.rules.reduce((n, rule) => n + rule.count * rule.times, 0);
    assert.ok(shots > 0 && field.serial === 2 * shots, pattern.id + ' fired two complete cycles');
  }
});

test('Caldera casts its rings outwards from the gems around an open centre', () => {
  const pattern = bosses.patterns.find(({ id }) => id === 'caldera');
  const field = createField(flightPattern(pattern, tactics), 7);
  const gems = new Set();
  const cannons = new Set();
  while (field.tick < pattern.cycle) {
    const pose = { ...field.enemy };
    stepField(field, { dx: 0, dy: 0, focus: false });
    for (const { key, bullet } of launches(field, pose)) {
      if (bullet.shot === 'dart') {
        cannons.add(key);
        continue;
      }
      gems.add(key);
      const { x, y, vx, vy } = bullet;
      const outward = (x - vx - pose.x) * vx + (y - vy - pose.y) * vy;
      assert.ok(outward > 0, 'round ' + bullet.id + ' crosses the crater from ' + key);
    }
  }
  assert.deepEqual(gems, new Set([
    '0,31', '22,22', '31,0', '22,-22', '0,-31', '-22,-22', '-31,0', '-22,22'
  ]), 'the eight gems each supply one arc of the shock wave');
  assert.deepEqual(cannons, new Set(['-65,32', '65,32']), 'both side guns release darts');
});

test('holding still or running straight to either rail cannot clear these rehearsals', () => {
  for (const pattern of patterns) {
    for (const dx of [0, -1, 1]) {
      const field = createField(flightPattern(pattern, tactics), 7);
      const input = { dx, dy: 0, focus: false };
      while (!field.hit && field.tick < HORIZON) stepField(field, input);
      assert.ok(field.hit, pattern.id + ' allowed a constant horizontal input of ' + dx);
    }
  }
});

test('each clean twelve-second take also clears the reflected start', () => {
  for (const pattern of patterns) {
    const { id } = pattern;
    const { seed, policy, inputs: tape, hit } = watch[id];
    assert.deepEqual([seed, policy, hit], [7, 'reader', null], id + ' recording provenance');
    const flight = flightPattern(pattern, tactics);
    const live = createField(flight, seed);
    const mirror = createField(flight, seed - 1);
    for (const move of inputs({ tape, ticks: HORIZON })) {
      stepField(live, move);
      stepField(mirror, { ...move, dx: -move.dx });
    }
    assert.equal(live.tick, 720, id + ' cut short');
    assert.equal(live.hit, null, id + ' recorded a hit');
    assert.equal(mirror.hit, null, id + ' reflected trajectory took a hit');
    assert.ok(Math.abs(live.player.x + mirror.player.x - RULES.width) < 1e-8, id + ' lost symmetry');
  }
});

test('regenerating the gallery takes from the delayed pilot reproduces the inputs', () => {
  const script = fileURLToPath(new URL('./record-campaign.mjs', import.meta.url));
  const actual = execFileSync(process.execPath, [script], { timeout: 60_000 });
  assert.deepEqual(JSON.parse(actual), watch, 'recorded controls must match the current attacks');
});
