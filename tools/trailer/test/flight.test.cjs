//! Exercise the production choreography at native scale, including the final flash.
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {entries, timeline, FRAMES} = require('../timeline.cjs');
const {stages, pose, hasInk} = require('../flight.cjs');
const {flight} = require('../rehearsal.cjs');
const {entourage} = require('../formation.cjs');
const {result, defeat} = require('../scoring.cjs');
const {scenes} = require('../compose.cjs');

test('close each cut on the next downbeat, including the two half-length approaches', () => {
  assert.equal(timeline.length, 24);
  assert.equal(entries.length, 15);
  let start = 0;
  for (const cut of timeline) {
    assert.equal(cut.start, start, `gap or overlap at ${start}`);
    assert.ok(cut.frames > 0);
    start += cut.frames;
  }
  assert.equal(start, 6144);
  assert.equal(start, FRAMES);
  assert.deepEqual(
    entries.slice(-3).map((c) => [c.stage, c.frames]),
    [
      [13, 144],
      [13, 144],
      [13, 576],
    ],
  );
  assert.deepEqual(
    scenes(6).map((c) => c.file ?? c.id),
    ['card1', 1],
  );
  assert.equal(scenes(8).length, 1, 'adjacent flights cut directly');
});

test('every campaign boss and escort appears above its own stage', () => {
  assert.equal(stages.length, 13);
  for (const stage of stages) {
    const visits = entries.filter((c) => c.stage === Number(stage.stage));
    const cast = new Set(visits.flatMap(entourage).map((e) => e.id));
    assert.deepEqual(cast, new Set([...stage.enemies, stage.boss]), stage.name);
  }
});

function checkSeparation(a, b, frame) {
  const u = pose(a),
    v = pose(b);
  const left = Math.max(0, u.left, v.left),
    right = Math.min(240, u.left + u.width, v.left + v.width);
  const top = Math.max(0, u.top, v.top),
    bottom = Math.min(360, u.top + u.height, v.top + v.height);
  if (left >= right || top >= bottom) return;
  for (let x = left; x < right; x++)
    for (let y = top; y < bottom; y++) {
      if (hasInk(a, x, y) && hasInk(b, x, y)) assert.fail(`${a.id} overlaps ${b.id} on frame ${frame}`);
    }
}

function checkCast(state, inventory, frame) {
  const actors = [...state.enemy, state.hero, ...state.guests];
  for (const [index, actor] of actors.entries()) {
    if (!inventory.has(actor.id)) inventory.set(actor.id, new Set());
    inventory.get(actor.id).add(actor.n);
    const f = pose(actor);
    assert.ok(f.left >= 0 && f.left + f.width <= 240, `${actor.id} clipped on frame ${frame}`);
    for (const other of actors.slice(index + 1)) checkSeparation(actor, other, frame);
  }
}

// Check the relative segment as well as the displayed, rounded endpoints.
function checkMisses(previous, state) {
  const p = state.hero;
  for (const b of state.ammo) {
    const radius = b.dart ? 4 : 5;
    const rounded = Math.hypot(Math.round(b.x) - Math.round(p.x), Math.round(b.y) - Math.round(p.y));
    assert.ok(rounded > radius, `rounded contact on tick ${state.t}`);
    if (!previous || b.t === state.t) continue;
    const dx = b.x - b.vx - previous.x,
      dy = b.y - b.vy - previous.y;
    const du = b.vx - (p.x - previous.x),
      dv = b.vy - (p.y - previous.y);
    const u = Math.min(1, Math.max(0, -(dx * du + dy * dv) / (du * du + dv * dv || 1)));
    assert.ok(Math.hypot(dx + du * u, dy + dv * u) > radius, `swept contact on tick ${state.t}`);
  }
}

test('all 4,320 flight frames retain clear silhouettes, motion and a safe core', () => {
  const inventory = new Map();
  let frames = 0;
  for (const cut of entries) {
    const replay = flight(cut);
    assert.equal(replay.length, cut.frames);
    assert.ok(
      replay.some((s) => s.ammo.length > 0),
      `missing enemy fire on view ${cut.id}`,
    );
    assert.ok(
      replay.some((s) => s.shots.length || s.beam),
      `missing player fire on view ${cut.id}`,
    );
    for (const s of replay) {
      checkCast(s, inventory, cut.start + s.t);
      checkMisses(replay[s.t - 1]?.hero, s);
      frames++;
    }
  }
  assert.equal(frames, 4320);
  assert.equal(inventory.size, 37, 'three pilots, 33 adversaries and rescue aircraft');
  assert.equal(inventory.get('rescue').size, 9);
  for (const [id, frames] of inventory) assert.ok(frames.size >= 4, `${id} needs visible movement`);
});

test('Ren discharges as both escorts close in, the carrier cancels and the tally settles', () => {
  const final = flight(entries.at(-1));
  assert.equal(defeat, 445);
  assert.equal(final[432].hero.pulse, 0);
  assert.equal(final[433].hero.pulse, 43);
  assert.deepEqual(
    final[433].guests.map((actor) => actor.id),
    ['miki', 'jo'],
  );
  assert.ok(final[444].ammo.length > 0);
  assert.equal(final[445].ammo.length, 0);
  assert.ok(final[445].fx.some((event) => event.kind === 'shock'));
  assert.equal(final.at(-1).score, result.score);
  assert.deepEqual(result, {score: 4549700, record: 26, total: 4701700});
});
