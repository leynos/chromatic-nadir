//! Check graph accounting, absorbing hits and a real delayed-aim counterexample.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createField, stepField } from '../../field.mjs';
import { compare, ORDERS, setup } from './search.mjs';
import { replay, witness } from './witness.mjs';

const script = fileURLToPath(new URL('run.mjs', import.meta.url));
const { patterns } = JSON.parse(readFileSync(new URL('../../../../assets/combat/patterns.json', import.meta.url)));
const scarab = patterns.find(item => item.id === 'scarab');

/** An explicitly aimed rehearsal with its first lock exactly two beats into the flight. */
function fixture(changes) {
  return {
    id: 'tern', cycle: 360,
    rules: [{
      at: 24, every: 1, times: 1, x: 0, y: 0, shot: 'dart', count: 1, step: 0,
      aim: true, angle: 0, turn: 0, speed: 1, ...changes,
    }],
  };
}

test('a clear field has a known number of histories, core positions and simulated ticks', () => {
  const result = compare(setup(fixture({}), 0, 'fixed'));
  const { tree, exact, position } = result.counts;
  assert.deepEqual(tree.live, [1, 3, 9, 27, 81, 243, 729]);
  assert.deepEqual(position.nodes, [1, 3, 5, 7, 9, 11, 13]);
  assert.deepEqual(tree.calls, { prefix: 0, branch: 1092 * 12, coast: 729 * 180 });
  assert.ok(exact.calls.branch < tree.calls.branch);
  assert.equal(exact.clear, 729, 'reconvergence cannot erase multiplicity');
  assert.equal(result.outcomes.size, 729);
  assert.deepEqual(result.errors, { falseClear: 0, falseHit: 0, differentContact: 0 });
});

/** Rebuild every full input from deployment without copying or reusing any prefix. */
function fresh(pattern, seed, word) {
  const field = createField(pattern, seed);
  while (!field.hit && field.tick < 252) {
    const choice = word[Math.floor(field.tick / 12)] ?? 'S';
    stepField(field, ORDERS[choice]);
  }
  return field.hit;
}

test('a hit before a decision ends one history while accounting for every requested word', () => {
  const pattern = fixture({ x: -45, y: 160, speed: 240 });
  const { counts, outcomes } = compare(setup(pattern, 0, 'authored'));
  assert.ok(counts.tree.terminal[4] > 0, 'the central shot must arrive during beat four');
  assert.ok(counts.tree.live[6] < 729);
  assert.ok(counts.tree.clear > 0, 'outcome cannot be constant');
  assert.equal(counts.tree.live[5], counts.tree.live[4] * 3 - counts.tree.terminal[5]);
  for (const [word, hit] of outcomes) {
    assert.match(word, /^[SLR]{6}$/);
    assert.deepEqual(hit, fresh(pattern, 0, word), word);
  }
});

test('Scarab turns a merge after its first lock into a survival error', () => {
  const authored = setup(scarab, 3000, 'authored');
  const fixed = setup(scarab, 3000, 'fixed');
  assert.equal(authored.start, 114);
  assert.equal(fixed.start, authored.start);
  assert.ok(authored.pattern.rules.some(rule => rule.aim), 'control must preserve authored rules');
  assert.ok(fixed.pattern.rules.every(rule => !rule.aim));
  assert.deepEqual(compare(fixed).errors, { falseClear: 0, falseHit: 0, differentContact: 0 });
  const result = compare(authored);
  assert.ok(result.errors.falseClear > 0 && result.errors.falseHit > 0);
  const found = witness(authored, result);
  const direct = replay(authored, 'SSL', 'LLR', 'SSL');
  assert.deepEqual(found.routes, direct.routes);
  assert.deepEqual(direct.merge, { tick: 150, x: 144, y: 264, focus: true });
  assert.deepEqual(direct.routes.map(route => route.aim), [[162, 264], [126, 264]]);
  assert.deepEqual(direct.routes.map(route => route.hit), [null, { tick: 261, id: 57 }]);
  assert.deepEqual(result.projected.get('SSLSSL'), result.projected.get('LLRSSL'));
  assert.ok(direct.routes[0].velocity[0] > 0 && direct.routes[1].velocity[0] < 0,
    'the same dart must pass in different directions');
});

test('malformed and non-converging claims never print a witness', () => {
  assert.throws(() => setup(fixture({ aim: false }), 0, 'fixed'), /lock/);
  assert.throws(() => setup(fixture({ at: 23 }), 0, 'authored'), /lock/);
  const invalid = [
    ['unknown', '3000', 'SSL', 'LLR', 'SSL'],
    ['scarab', '3001', 'SSL', 'LLR', 'SSL'],
    ['scarab', '3000', 'SSL', 'L!R', 'SSL'],
    ['scarab', '3000', 'SSL', 'RRR', 'SSL'],
    ['scarab', '3000', 'SSL', 'LLR', 'SS'],
  ];
  for (const args of invalid) {
    const response = spawnSync(process.execPath, [script, 'replay', ...args], { encoding: 'utf8' });
    assert.equal(response.status, 1, args.join(' '));
    assert.equal(response.stdout, '');
    assert.ok(response.stderr.length);
  }
});

test('the complete matrix and direct witness reproduce from source', () => {
  const expected = JSON.parse(readFileSync(new URL('evidence.json', import.meta.url)));
  const actual = JSON.parse(execFileSync(process.execPath, [script, 'evidence']));
  assert.deepEqual(actual, expected, 'publish only the checked search results');
  for (const arm of ['authored', 'fixed']) {
    const { cases, counts } = actual.totals[arm];
    assert.equal(cases, 36);
    assert.deepEqual(counts.tree.live, counts.exact.live);
    assert.deepEqual(counts.tree.terminal, counts.exact.terminal);
    assert.equal(counts.tree.clear, counts.exact.clear);
    assert.ok(counts.tree.calls.branch > counts.exact.calls.branch);
  }
  const { positionPrediction, ...proof } = actual.witness;
  assert.ok(proof.routes.some(route => Boolean(route.hit) !== Boolean(positionPrediction)));
  const cli = execFileSync(process.execPath, [script, 'replay', 'scarab', '3000', 'SSL', 'LLR', 'SSL']);
  assert.deepEqual(JSON.parse(cli), proof);
});
