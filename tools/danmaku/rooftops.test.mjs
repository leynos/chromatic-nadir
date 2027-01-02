//! Check the design specimen against real maps and v1 flights, without a stage runtime.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { flightPattern } from './campaign.mjs';
import { createField, RULES, stepField, warnings } from './field.mjs';
import { controller } from './trials/pilots.mjs';

const read = path => JSON.parse(readFileSync(new URL('../../' + path, import.meta.url)));
const plan = read('docs/examples/hong-kong-rooftops.json');
const map = read('assets/stages/06.tmj');
const campaign = key => read('assets/combat/campaign/' + key + '.json');
const roster = campaign('stages').stages.find(entry => entry.stage === plan.stage);
const tactics = campaign('tactics');
const packs = { enemies: campaign('enemies'), bosses: campaign('bosses') };
const markers = map.layers.find(layer => layer.name === 'Flight plan').objects;
const marker = id => markers.find(object => object.id === id);
const top = marker(plan.camera.launch).y - RULES.height;
const stop = (top - marker(plan.camera.finale).y + RULES.height) / plan.camera.advance;
const idle = { dx: 0, dy: 0, focus: false };
const right = { dx: 1, start: 3680, length: 28, back: 3810 };
const left = { dx: -1, start: 3689, length: 12, back: 3810 };

test('the camera centres and initial cue rule hold across the campaign', () => {
  const opening = [];
  const outside = [];
  const durations = [];
  const { stages } = campaign('stages');
  assert.equal(stages.length, 13);
  for (const { stage, marker: finale } of stages) {
    const tiled = read('assets/stages/' + stage + '.tmj');
    const height = tiled.height * tiled.tileheight;
    const bottom = height - 2 * RULES.height;
    assert.equal(tiled.width * tiled.tilewidth, 768);
    const layer = tiled.layers.find(l => l.name === 'Flight plan');
    assert.equal(layer.visible, false);
    const cameras = layer.objects.filter(o => o.type === 'Camera');
    assert.deepEqual(cameras.map(o => [o.id, o.x, o.y]), [
      [plan.camera.launch, 384, height - RULES.height], [finale, 384, RULES.height]
    ], 'camera endpoints for ' + stage);
    durations.push(bottom / plan.camera.advance);
    for (const cue of layer.objects.filter(o => o.type === 'Cue')) {
      if (cue.y >= bottom && cue.y < height) opening.push([stage, cue.id]);
      if (cue.x < 144 || cue.x >= 624) outside.push([stage, cue.id]);
    }
  }
  assert.deepEqual(opening, [['01', 3], ['05', 3], ['06', 3], ['10', 3]]);
  assert.deepEqual(outside, [['06', 6], ['06', 7]]);
  assert.deepEqual([Math.min(...durations), Math.max(...durations)], [3232, 5056]);
});

/** Resolve only the two types and one actor per event used in this worked example. */
function bind(event) {
  const point = marker(event.trigger);
  assert.deepEqual(event.consume, [point.id]);
  const arrival = event.when === 'settled' ? stop : Math.ceil((top - point.y) / plan.camera.advance);
  assert.equal(event.actors.length, 1);
  const [actor] = event.actors;
  const source = packs[actor.pack].patterns.find(p => p.id === actor.pattern);
  const pattern = flightPattern(source, tactics);
  const start = arrival + actor.entry;
  return { ...actor, pattern, arrival, start, end: start + pattern.cycle * actor.cycles };
}

const [kite, lantern, moon] = plan.encounters.map(bind);

test('the two off-screen rooftop cues and the camera stop bind different actors', () => {
  assert.equal(plan.stageVersion, 1);
  assert.equal(plan.stage, '06');
  assert.equal(map.height * map.tileheight, 9216);
  assert.equal(map.width * map.tilewidth, 768);
  assert.equal(top, 8576);
  assert.equal(stop, 4288);
  assert.deepEqual(plan.encounters.map(e => [e.when, marker(e.trigger).type, e.trigger]),
    [['cross', 'Cue', 6], ['cross', 'Cue', 7], ['settled', 'Camera', roster.marker]]);
  assert.ok(marker(6).x < 144 && marker(7).x >= 624);
  assert.deepEqual([kite, lantern, moon].map(a =>
    [a.pattern.sprite, a.pattern.id, a.lane, a.travelScale, a.arrival, a.start, a.end]), [
    ['kite', 'skate', 60, 0.25, 3490, 3550, 3754],
    ['lantern', 'skate', 180, 0.25, 3551, 3611, 3845],
    [roster.boss, 'bastion', 120, 1, 4288, 4378, 5098]
  ]);
  for (const escort of [kite, lantern]) assert.ok(roster.enemies.includes(escort.pattern.sprite));
  assert.equal(roster.boss, 'moongate');
});

/** Reflect the input with the whole formation, including the two lane centres. */
function move(route, t, sign) {
  if (!route) return idle;
  const { dx, start, length, back } = route;
  if (t >= start && t < start + length) return { dx: sign * dx, dy: 0, focus: true };
  if (t >= back && t < back + length) return { dx: -sign * dx, dy: 0, focus: true };
  return idle;
}

/** Measure swept separation rather than the spacing between two rendered frames. */
function clearance(b, pilot, next) {
  const x = b.x - b.vx - pilot.x;
  const y = b.y - b.vy - pilot.y;
  const dx = b.vx - (next.x - pilot.x);
  const dy = b.vy - (next.y - pilot.y);
  const speed2 = dx * dx + dy * dy;
  const u = speed2 === 0 ? 0 : Math.max(0, Math.min(1, -(x * dx + y * dy) / speed2));
  return Math.hypot(x + u * dx, y + u * dy) - b.radius - pilot.radius;
}

/** The sampled flights must stay far enough from every muzzle to avoid suppression. */
function checkRelease(field) {
  for (const rule of field.pattern.rules) {
    const n = (field.tick % field.pattern.cycle - rule.at) / rule.every;
    if (!Number.isInteger(n) || n < 0 || n >= rule.times) continue;
    const x = field.enemy.x + rule.x * field.sign;
    const y = field.enemy.y + rule.y;
    const combined = RULES.radius + (rule.shot === 'dart' ? 2 : 3);
    assert.ok(x >= 0 && x < RULES.width && y >= 0 && y < RULES.height);
    assert.ok(Math.hypot(field.player.x - x, field.player.y - y) >
      combined + 12 * (RULES.speed + rule.speed / RULES.hz), 'pilot sealed the muzzle');
  }
}

/** Leave already released shots in the original field after its final cycle. */
function retire(field) {
  field.pattern = { ...field.pattern, rules: [] };
}

/** Share the same pre-move pilot sample across independent no-damage flights. */
function stepEscort(escort, pilot, input, t, detail) {
  const { spec, field } = escort;
  if (t < spec.start) return;
  assert.equal(field.tick, t - spec.start);
  if (t === spec.end) retire(field);
  field.player = { ...pilot };
  const centre = RULES.width / 2;
  field.enemy.x = centre + field.sign * (spec.lane - centre)
    + (field.enemy.x - centre) * spec.travelScale;
  checkRelease(field);
  if (detail) {
    for (const cue of warnings(field)) {
      if (cue.inTicks === RULES.cueTicks) escort.cues.push(t);
    }
  }
  const serial = field.serial;
  stepField(field, input);
  if (detail && field.serial !== serial) escort.releases.push(t);
}

/** Probe a known clear entry. Observing a loss never changes either firing schedule. */
function crossing(seed, route, detail = false) {
  const pair = [kite, lantern].map(spec => ({
    spec, field: createField(spec.pattern, seed), cues: [], releases: []
  }));
  const [a, b] = pair.map(escort => escort.field);
  const result = { pair, gap: Infinity, peak: 0, clear: 0, live: [] };
  for (let t = kite.start; t < stop; ++t) {
    const before = a.player;
    const input = move(route, t, a.sign);
    for (const escort of pair) stepEscort(escort, before, input, t, detail);
    if (t >= lantern.start) {
      assert.equal(a.player.x, b.player.x);
      assert.equal(a.player.y, b.player.y);
    }
    if (!detail) {
      if (a.hit || b.hit) return false;
      continue;
    }
    const size = a.bullets.length + b.bullets.length;
    result.peak = Math.max(result.peak, size);
    if (size > 0) result.clear = t + 2;
    if ([lantern.start, kite.end, lantern.end].includes(t + 1)) {
      result.live.push([a.bullets.length, b.bullets.length]);
    }
    for (const field of [a, b]) {
      for (const shot of field.bullets) {
        // No age expiry here. Guard-band exits are far from this central route.
        assert.ok(shot.age < RULES.lifetime - 1);
        result.gap = Math.min(result.gap, clearance(shot, before, a.player));
      }
    }
  }
  assert.deepEqual(a.player, { x: 120, y: 264, radius: 2, focus: false });
  return detail ? result : true;
}

for (const seed of [0, 1]) {
  test('a stationary pilot meets Kite 14 at boundary 3741, seed ' + seed, () => {
    const { pair: [a, b] } = crossing(seed, null, true);
    assert.deepEqual(a.field.hit, { tick: 3741 - kite.start, id: 14 });
    assert.ok(!b.field.hit || b.field.hit.tick + lantern.start > 3741);
  });

  test('both routes carry live fire across waves and tolerate independent shifts, seed ' + seed, () => {
    for (const route of [right, left]) {
      const result = crossing(seed, route, true);
      for (const { field, releases, cues } of result.pair) {
        assert.equal(field.hit, null);
        assert.equal(field.serial, 33);
        assert.deepEqual(cues.map(t => t + 18), releases);
      }
      assert.deepEqual(result.pair.map(e => [e.cues[0], e.releases[0], e.releases.at(-1)]),
        [[3557, 3575, 3718], [3614, 3632, 3794]]);
      assert.deepEqual(result.live, [[8, 0], [31, 19], [6, 26]]);
      assert.equal(result.peak, 53);
      assert.equal(result.clear, 4048);
      assert.ok(Math.abs(result.gap - 1.889) < 0.0001, 'closest clearance was ' + result.gap);
      for (let start = route.start - 3; start <= route.start + 3; ++start) {
        for (let back = route.back - 3; back <= route.back + 3; ++back) {
          assert.ok(crossing(seed, { ...route, start, back }), 'hit at ' + start + '/' + back);
        }
      }
    }
  });

  test('Moon Gate drains after two cycles, with a delayed reader and a control, seed ' + seed, () => {
    for (const name of ['reader', 'park']) {
      const field = createField(moon.pattern, seed);
      const decide = controller(name);
      const cues = [];
      const releases = [];
      let peak = 0;
      let empty = 0;
      for (let t = moon.start; t < moon.end + RULES.lifetime; ++t) {
        if (t === moon.end) retire(field);
        checkRelease(field);
        for (const cue of warnings(field)) {
          if (cue.inTicks === RULES.cueTicks) cues.push(t);
        }
        const serial = field.serial;
        stepField(field, decide(field));
        if (serial !== field.serial) releases.push(t);
        peak = Math.max(peak, field.bullets.length);
        if (field.bullets.length) empty = t + 2;
      }
      const hit = name === 'park' ? { tick: 241, id: 99 } : null;
      assert.deepEqual(field.hit, hit);
      assert.deepEqual(cues.map(t => t + 18), releases);
      assert.deepEqual([cues[0], releases[0], releases.at(-1)], [4383, 4401, 5042]);
      assert.equal(field.serial, 372);
      assert.equal(peak, 90);
      assert.equal(empty, 5193);
      assert.equal(field.bullets.length, 0);
    }
  });
}
