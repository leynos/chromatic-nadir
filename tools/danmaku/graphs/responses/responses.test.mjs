//! Check the two choices of information, the three floors and the sealed comparison.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { choose, countReplies, discover, evaluate, scripts } from './run.mjs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');

test('one script may cover two starts while choosing per start covers three', () => {
  const data = countReplies([[null, 360], [null, 120], [360, 361]]);
  assert.equal(data.fixed, 2);
  assert.equal(data.exact, 3);
  assert.equal(data.successes, 3);
  assert.deepEqual(countReplies([[360], [361], [720], [null]]), {
    fixed: 3, exact: 3, successes: 3, reachable: 'ELL+', held: 1, bestTicks: 2161,
  });
});

test('each controller floor binds even if the other two improve', () => {
  const root = { key: '0,0', fixed: 3, exact: 3, successes: 4, reader: 2, near: 2, stream: 2 };
  const spread = { ...root, key: '0,1', fixed: 1, successes: 3 };
  const narrow = { ...root, key: '1,1', fixed: 2, exact: 2, successes: 2 };
  const tempting = ['reader', 'near', 'stream'].map((pilot, i) => ({
    key: (i - 1) + ',-1', fixed: 0, exact: 0, successes: 0, reader: 3, near: 3, stream: 3, [pilot]: 1,
  }));
  const settings = choose([root, spread, narrow, ...tempting]);
  assert.deepEqual(settings, { authored: '0,0', fixed: '0,1', exact: '1,1' });
  assert.equal(choose([root, { ...root, key: '-1,0' }]).exact, '0,0');
});

test('61 distinct wait and hold inputs include each edge of the 12-tick grid', () => {
  assert.equal(new Set(scripts.map(row => JSON.stringify(row))).size, 61);
  assert.deepEqual(scripts.slice(0, 3), [[0, 'S'], [0, 'L'], [0, 'R']]);
  assert.deepEqual(scripts.slice(-2), [[348, 'L'], [348, 'R']]);
});

test('a changed discovery cannot unlock the reserved starts', () => {
  assert.throws(() => evaluate({ attacks: {} }), /discovery digest/);
});

test('regenerate the complete paired evidence with one deployment per distinct key', () => {
  const discovery = discover();
  const result = evaluate(discovery);
  assert.deepEqual(result, JSON.parse(read('evidence.json')));
  const seeds = [...discovery.seeds, ...result.seeds];
  assert.equal(new Set(seeds.map(seed => Math.floor(seed / 2))).size, 36);
  assert.equal(discovery.cost.tapes + discovery.cost.controls, 39936);
  let settings = 0;
  for (const [id, { choices, rows }] of Object.entries(result.attacks)) {
    assert.equal(Object.keys(discovery.attacks[id].rows).length, 13);
    assert.deepEqual(new Set(Object.keys(rows)), new Set(Object.values(choices)));
    settings += Object.keys(rows).length;
    for (const row of Object.values(rows)) {
      assert.match(row.reachable, /^[EL+]{24}$/);
      assert.equal(row.exact, row.reachable.replaceAll('E', '').length);
      assert.ok(row.fixed <= row.exact && row.exact <= row.successes);
    }
  }
  assert.equal(result.cost.tapes, settings * 24 * 61);
  assert.equal(result.cost.controls, settings * 24 * 3);
  assert.equal(result.cost.controlTicks, result.cost.checkTicks);
});
