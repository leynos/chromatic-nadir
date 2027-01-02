//! Contract tests for bounded play using the same patterns and field as Flight Line.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createField, stepField, RULES } from '../field.mjs';
import { contest, fit } from './contest.mjs';
import { history, checkTree } from './history.mjs';
import { play, replay, HORIZON } from './match.mjs';
import { controller, PILOTS } from './pilots.mjs';
import { compare, study, SEEDS, variants } from './study.mjs';

const source = new URL('../../../assets/combat/patterns.json', import.meta.url);
const pack = JSON.parse(readFileSync(source, 'utf8'));
const script = fileURLToPath(new URL('run.mjs', import.meta.url));

test('nearby invisible and future threats cannot inform a delayed decision', () => {
  const observed = controller('reader');
  const empty = controller('reader');
  const unseen = controller('reader');
  const fast = controller('reader');
  const input = createField(pack.patterns[0], 7);
  input.player.y = 100;
  const { x, y } = input.player;
  // The arrow would hit in twenty ticks. Its declared velocity is intentionally wrong.
  const bullet = { x, y: y - 20, vx: 10, vy: 0, radius: 2, id: 1 };
  for (let tick = 0; tick <= 12; tick++) {
    input.tick = tick;
    bullet.y = y - 20 + tick;
    const output = observed({ ...input, bullets: [bullet] });
    const idle = empty({ ...input, bullets: [] });
    const invisible = unseen({ ...input, bullets: [{ ...bullet, y: -49 + 4 * tick }] });
    const visible = fast({ ...input, bullets: [{ ...bullet, y: 3 + 4 * tick }] });
    assert.deepEqual(invisible, idle, 'off-screen data must not change the orders');
    if (tick < 12) {
      assert.deepEqual(output, idle, 'a reader must wait for two delayed positions');
    } else {
      assert.notDeepEqual(output, idle, 'the visible pair should now provoke an evade');
      assert.notDeepEqual(visible, idle, 'the fast shot matters when sampled inside the boundary');
    }
  }
});

test('a report must retain all scheduled partners, including the losses', () => {
  const arms = variants(pack);
  const data = study(arms, 'pilot');
  assert.equal(data.rows.length, 9 * 2 * PILOTS.length * SEEDS.pilot.length,
    'every combination should have an outcome');
  const loss = data.rows.find(row => row.hit);
  assert.ok(loss, 'the fixture needs a detectable failure');
  const without = data.rows.filter(row => row !== loss);
  assert.throws(() => compare(arms, 'pilot', without), /missing/, 'loss removed');
  assert.throws(() => compare(arms, 'pilot', [...data.rows, loss]), /duplicate/, 'row duplicated');
  assert.throws(() => compare(arms, 'pilot', [{ ...loss, ticks: 0 }, ...without]),
    /terminal/, 'partial row');
  assert.throws(() => compare(arms, 'pilot', [{ ...loss, stamp: 'other' }, ...without]),
    /protocol/, 'mixed runs');
  assert.throws(() => compare(arms, 'pilot', [{ ...loss, seed: SEEDS.holdout[0] }, ...without]),
    /unexpected/, 'pilot and holdout mixed');
  const weights = fit(data);
  const votes = values => values.reduce((a, b) => a + b, 0);
  assert.equal(votes(weights.patterns), 9 + weights.rounds, 'one attack vote per round');
  assert.equal(votes(weights.pilots), PILOTS.length + weights.rounds, 'one pilot vote per round');
  assert.throws(() => fit({ ...data, split: 'holdout' }), /holdout/, 'no tuning on the holdout');
  const scores = contest(weights, data);
  assert.ok(scores.authored.gap >= 0, 'best replies must bound the mixture');
  const isolated = { ...data, rows: data.rows.filter(row => row.arm === 'authored') };
  assert.deepEqual(fit(isolated), weights, 'slower outcomes cannot select the contest');
});

test('a CLI trace plays back without a controller and detects an edited tape', () => {
  const output = execFileSync(process.execPath,
    [script, 'trace', 'bastion', '7', 'authored', 'park'], { encoding: 'utf8' });
  const { row } = JSON.parse(output);
  const pattern = pack.patterns.find(item => item.id === row.id);
  replay(pattern, row);
  const changed = structuredClone(row);
  changed.tape[0][1] = 1;
  assert.throws(() => replay(pattern, changed), /tape ended/, 'moving right outlives the old tape');
  const focused = structuredClone(row);
  focused.tape[0][3] = true;
  assert.throws(() => replay(pattern, focused), /replay/, 'even a static focus change alters the trace');
  const extended = structuredClone(row);
  extended.tape.push([1, 0, 0, false]);
  assert.throws(() => replay(pattern, extended), /tape/, 'terminal inputs must be rejected');
});

test('the proposer favours the harder script and the evader favours clean sparse inputs', () => {
  const byPattern = { easy: {}, hard: {} };
  const rows = Object.keys(byPattern).flatMap(id => PILOTS.map(pilot => ({
    id, pilot, arm: 'authored', ticks: HORIZON,
    hit: pilot === 'reader' ? null : { tick: HORIZON, id: 1 },
    changes: id === 'easy' ? 0 : 12,
  })));
  const weights = fit({ split: 'pilot', metrics: { byPattern }, seeds: [7], rows });
  assert.deepEqual(weights.patterns, [1, 1 + weights.rounds], 'each round must propose hard');
  const expected = PILOTS.map(name => name === 'reader' ? 1 + weights.rounds : 1);
  assert.deepEqual(weights.pilots, expected, 'a clean run must beat any late loss');
});

test('tree expansion detects missing descendants and keeps live leaves separate', () => {
  const pattern = pack.patterns.find(item => item.id === 'bastion');
  const row = play(pattern, 7, 'park');
  assert.ok(row.hit, 'a stationary player needs a collision for attribution');
  const tree = history(pattern, row);
  const maximum = 1 + 3 + 9 + 27 + 81;
  assert.ok(tree.nodes.length <= maximum, 'every edge costs a full choice');
  assert.ok(tree.nodes.some(node => node.hit), 'the death route should still be present');
  assert.ok(tree.nodes.some(node => !node.hit && node.path.length === 4),
    'at least one route should outlast the original death');
  checkTree(tree.nodes);
  assert.throws(() => checkTree(tree.nodes.slice(0, -1)), /missing/, 'a child cannot be dropped');
  assert.throws(() => checkTree([...tree.nodes, tree.nodes[0]]), /duplicate/, 'each path has one key');
});

test('a first hit on the last tick is still a loss', () => {
  const shot = {
    at: HORIZON - RULES.lifetime, every: 1, times: 1, x: 0, y: 0, shot: 'dart',
    count: 1, step: 0, angle: 0, turn: 0, aim: true, speed: 39,
  };
  const pattern = { id: 'tern', cycle: HORIZON, rules: [shot] };
  const row = play(pattern, 12, 'park');
  assert.equal(row.hit?.tick, HORIZON, 'a retiring dart still strikes before it disappears');
  assert.equal(row.hit.fired, shot.at, 'attribution recovers the original fire tick');
  const slower = { ...pattern, rules: [{ ...shot, speed: 38 }] };
  assert.equal(play(slower, 12, 'park').hit, null, 'a slightly slower dart must miss the deadline');
});

test('the flight demonstration uses distinct pilot and holdout starts', () => {
  const seeds = Object.values(SEEDS).flat();
  assert.equal(new Set(seeds.map(n => Math.floor(n / 2))).size, seeds.length,
    'mirrored seeds must never count twice');
  const demos = JSON.parse(execFileSync(process.execPath, [script, 'watch']));
  for (const pattern of pack.patterns) {
    const { seed, policy, inputs, hit } = demos[pattern.id];
    assert.ok(SEEDS.pilot.includes(seed), 'the showcase cannot select held-out starts');
    assert.equal(policy, 'reader', 'the showcase should demonstrate the delayed predictive reader');
    const field = createField(pattern, seed);
    for (const [count, dx, dy, focus] of inputs) {
      for (let i = 0; i < count; ++i) stepField(field, { dx, dy, focus });
    }
    assert.equal(field.tick, HORIZON, pattern.id + ' must cover the entire demo');
    assert.deepEqual(field.hit, hit, pattern.id + ' playback must match the reported result');
    assert.equal(hit, null, pattern.id + ' lost the demonstrated safe input sequence');
  }
});

test('invalid replays cannot leave partial evidence on standard output', () => {
  for (const args of [['trace', 'bastion', '-1', 'authored', 'park'],
    ['trace', 'tern', '7', 'slower', 'missing'], ['pilot', 'partial'],
    ['tree', 'tern', '7', 'authored', 'reader']]) {
    const error = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
    assert.equal(error.status, 1, 'expected a diagnostic for ' + args.join(' '));
    assert.ok(error.stderr.length, 'an invalid request must explain the failure');
    assert.equal(error.stdout, '', 'no partial result should be published');
  }
});

test('the published paired results and local escape reproduce from the compiled scripts', () => {
  const file = new URL('evidence.json', import.meta.url);
  const archived = JSON.parse(readFileSync(file, 'utf8'));
  const current = JSON.parse(execFileSync(process.execPath, [script, 'evidence']));
  assert.deepEqual(current.protocol.build.files, archived.protocol.build.files, 'experiment sources changed');
  assert.deepEqual(current.protocol.packs, archived.protocol.packs, 'speed variants changed');
  assert.deepEqual(current.weights, archived.weights, 'evidence must retain the pilot-only mixtures');
  for (const split of ['pilot', 'holdout']) {
    assert.deepEqual(current[split], archived[split], 'paired outcomes changed in ' + split);
  }
  assert.deepEqual(current.witness.escape, archived.witness.escape, 'branch evidence changed');
  if (current.protocol.build.node === archived.protocol.build.node) {
    assert.deepEqual(current, archived, 'on the reference runtime every digest should agree');
  }
});
