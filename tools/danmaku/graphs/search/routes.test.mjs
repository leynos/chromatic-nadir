//! Route-search contracts over real rehearsals and bounded diagnostic cases.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createField, stepField } from '../../field.mjs';
import { BUDGETS, example, summary } from './experiment.mjs';
import { audit, METHODS, search } from './planner.mjs';
import { BEAT, WINDOW, improves, order, outcome } from './tapes.mjs';

const pack = JSON.parse(readFileSync(
  new URL('../../../../assets/combat/patterns.json', import.meta.url), 'utf8'));
const boss = pack.patterns.find(pattern => pattern.id === 'bastion');
const seed = 4000;

test('each search spends its exact budget, including an unfinished final candidate', () => {
  const still = { dx: 0, dy: 0, focus: false };
  const reference = createField(boss, seed);
  while (!reference.hit && reference.tick < WINDOW) stepField(reference, still);
  assert.ok(reference.hit, 'discovery fixture needs a stationary first loss');
  for (const method of METHODS) {
    const result = search(boss, seed, method, reference.tick + 1);
    assert.equal(result.spent, reference.tick + 1, method + ' must charge the partial tick');
    assert.equal(result.history.length, 1, method + ' must discard incomplete prefixes');
    assert.deepEqual(result.best.hit, reference.hit, 'first contact must match the field exactly');
    assert.equal(result.best.changes, 0, 'stationary control is the opening candidate');
  }
});

test('the cache and root see equal feedback for every common candidate', () => {
  for (const [a, b] of [['flat', 'trie'], ['repair', 'graph']]) {
    const plain = search(boss, seed, a, 6 * WINDOW);
    const cached = search(boss, seed, b, 6 * WINDOW);
    assert.deepEqual(cached.history.slice(0, plain.history.length), plain.history, 'proposals drifted');
    assert.equal(plain.nodes, 0, 'root evaluation must not retain snapshots');
    assert.ok(cached.nodes > 0 && cached.skipped > 0, 'fixture needs a real shared prefix');
    assert.ok(cached.history.length > plain.history.length, 'sharing should buy extra proposals');
    assert.deepEqual(search(boss, seed, b, 6 * WINDOW), cached, 'search is seed-repeatable');
  }
});

test('replaying every cached proposal explains the steps skipped by sharing', () => {
  const graph = search(boss, seed, 'graph', 6 * WINDOW);
  let ticks = 0;
  let longest = 0;
  for (const result of graph.history) {
    const field = createField(boss, seed);
    for (const symbol of result.tape) {
      for (let n = 0; n < BEAT && !field.hit; ++n) stepField(field, order(symbol));
      if (field.hit) break;
    }
    assert.deepEqual(field.hit, result.hit, 'cached collision must equal the original shot and tick');
    ticks += field.tick;
    longest = Math.max(longest, field.tick);
  }
  const partial = graph.spent + graph.skipped - ticks;
  assert.equal(longest, WINDOW, 'fixture must cover both complete and failed attempts');
  assert.ok(graph.history.some(row => row.hit), 'fixture needs a terminal history as well');
  assert.ok(partial >= 0 && partial < WINDOW, 'at most one partial candidate can remain');
  assert.ok(graph.nodes <= graph.spent, 'each retained node has a charged incoming edge');
});

test('a discovered single-key route can fail outside the optimizer window', () => {
  const skate = pack.patterns.find(pattern => pattern.id === 'skate');
  const plan = search(skate, seed, 'graph', 6 * WINDOW);
  assert.equal(plan.best.tape, 'S'.repeat(10) + 'L'.repeat(20), 'replay the discovery route');
  assert.equal(plan.best.hit, null, 'the shorter window must admit this candidate');
  assert.equal(audit(skate, seed, plan.best).hit.tick, 470, 'holding left exposes the horizon error');
  assert.throws(() => audit(skate, seed, { ...plan.best, changes: 0 }), /mismatch/, 'silenced key');
  assert.throws(() => audit(skate, seed, { ...plan.best, tape: 'SL' }), /invalid/, 'short tape');
});

test('ties favour fewer changes and then less held movement, even against a rail', () => {
  const still = 'S'.repeat(30);
  const lateHit = outcome(still, { tick: WINDOW, id: 5 });
  const always = outcome('L'.repeat(30), null);
  const shorter = outcome('S'.repeat(5) + 'L'.repeat(25), null);
  const released = outcome('LS' + 'S'.repeat(28), null);
  assert.ok(improves(always, lateHit), 'a hit at the final boundary is still a loss');
  assert.ok(improves(shorter, always), 'a held key at a rail still costs time');
  assert.ok(improves(always, released), 'a release counts as an intervention');
  assert.ok(!improves(always, always), 'tie order must keep the first witness');
});

test('both primary budgets stay paired and extra flat sampling is charged separately', () => {
  const row = example(boss, seed);
  const data = summary([row]);
  for (const [i, budget] of BUDGETS.entries()) {
    const { arms } = data.byBudget[i];
    for (const name of ['flat', 'trie', 'repair', 'graph']) {
      assert.equal(arms[name].spent, budget, name + ' gets the common step cap');
    }
    assert.equal(arms.flatPlus.spent * 3, 5 * budget, 'sensitivity control needs its own cap');
    assert.equal(arms.graph.audit, row.plans[i].graph.audit.ticks, 'verification costs must remain visible');
  }
});

test('incomplete comparisons fail before publishing a ranking', () => {
  assert.throws(() => search(boss, seed, 'graph', 1), /too short/, 'no terminal record');
  assert.throws(() => search(boss, seed, 'unlimited', 60), /unknown/, 'unknown arm');
  assert.throws(() => search(boss, seed, 'graph', 0.5), /positive/, 'fractional step');
  assert.throws(() => order('SL'), /unknown/, 'multi-command input');
});
