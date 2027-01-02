//! Check the saved deployments and witnesses independently of any prefix cache.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createField, stepField } from '../../field.mjs';
import { SEEDS } from '../../trials/study.mjs';
import { BUDGETS } from './experiment.mjs';
import { METHODS } from './planner.mjs';

const saved = JSON.parse(readFileSync(new URL('evidence.json', import.meta.url), 'utf8'));
const source = new URL('../../../../assets/combat/patterns.json', import.meta.url);
const { patterns } = JSON.parse(readFileSync(source, 'utf8'));

test('the experiment has every deployment with fresh, unmatched seed pairs', () => {
  const protocol = saved.protocol;
  assert.deepEqual(protocol.budgets, BUDGETS, 'budgets must match the paired runner');
  assert.deepEqual(protocol.methods, METHODS, 'arm order must match the compact encoding');
  for (const [path, digest] of Object.entries(protocol.files)) {
    const data = readFileSync(new URL(path, import.meta.url));
    assert.equal(createHash('sha256').update(data).digest('hex'), digest, 'different source ' + path);
  }
  const previous = Object.values(SEEDS).flat().map(seed => Math.floor(seed / 2));
  const pairs = new Set(previous);
  for (const split of ['discovery', 'holdout']) {
    const seeds = protocol[split];
    for (const seed of seeds) {
      const pair = Math.floor(seed / 2);
      assert.ok(!pairs.has(pair), 'seed mirrors an earlier start ' + seed);
      pairs.add(pair);
    }
    const expected = patterns.flatMap(p => seeds.map(seed => [p.id, seed]));
    assert.deepEqual(saved[split].cases.map(row => row.slice(0, 2)), expected,
      split + ' must include every case once');
  }
});

/** Decode only the public tape format, then run the entire audit from a fresh field. */
function replay(pattern, seed, [tape, hit, changes, held, audit]) {
  assert.match(tape, /^[SLR]{30}$/, 'expected thirty complete orders');
  const field = createField(pattern, seed);
  let previous = 'S';
  let switches = 0;
  let duration = 0;
  while (!field.hit && field.tick < 720) {
    const key = tape[Math.min(29, Math.floor(field.tick / 12))];
    if (field.tick < 360) {
      if (key !== previous) switches++;
      if (key !== 'S') duration++;
      previous = key;
    }
    stepField(field, { dx: 'LSR'.indexOf(key) - 1, dy: 0, focus: key !== 'S' });
  }
  const impact = field.hit && [field.hit.tick, field.hit.id];
  assert.deepEqual(audit, impact, pattern.id + ' audit must match the striking bullet');
  assert.deepEqual(hit, field.tick <= 360 ? impact : null, 'first window verdict changed');
  assert.equal(switches, changes, 'claim on command cost changed');
  assert.equal(duration, held, 'command duration changed');
  return field.tick;
}

test('all finalists replay from deployment, including the blind extension', () => {
  for (const split of ['discovery', 'holdout']) {
    const { cases, summary } = saved[split];
    for (const [i, budget] of BUDGETS.entries()) {
      for (const [j, name] of METHODS.entries()) {
        const arms = summary.byBudget[i].arms[name];
        const plans = cases.map(row => row[5][i][j]);
        const ticks = plans.reduce((total, plan, index) => {
          const [id, seed] = cases[index];
          return total + replay(patterns.find(p => p.id === id), seed, plan);
        }, 0);
        const clean = plans.filter(plan => !plan[1]);
        const cap = name === 'flatPlus' ? budget * 5 / 3 : budget;
        assert.equal(arms.spent, cap * cases.length, name + ' has the wrong total budget');
        assert.equal(arms.audit, ticks, name + ' replay charge is incomplete');
        assert.equal(arms.clean, clean.length, name + ' lost a verdict');
        assert.equal(arms.simple, clean.filter(p => p[2] <= 1).length, name + ' input totals drifted');
        assert.equal(arms.held, plans.filter(p => !p[4]).length, name + ' extension totals drifted');
      }
    }
  }
});

test('the CLI rebuilds an example from the same script and observed controls', () => {
  const file = fileURLToPath(new URL('run.mjs', import.meta.url));
  const run = JSON.parse(execFileSync(process.execPath, [file, 'case', 'bastion', '4355']));
  const row = saved.holdout.cases.find(([id, seed]) => id === 'bastion' && seed === 4355);
  assert.deepEqual([run.stream.ticks, run.stream.hit.id], row[3], 'delayed response has changed');
  assert.equal(run.plans[0].graph.tape, row[5][0][3][0], 'the route must match the saved example');
  assert.ok(run.plans[0].repair.hit, 'the example needs a genuine root-replay failure');
  assert.equal(run.plans[0].graph.hit, null, 'a shared history must improve this start');
});
