//! Decision and budget contracts for the predeclared attack graph.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createField, stepField } from '../../field.mjs';
import { DISCOVERY, RESERVED, SIMPLE, READERS, CUT, ROOT, edit, duel, vertices, distance } from './arena.mjs';
import { METHODS, BUDGET, ORDERS, search } from './select.mjs';
import { flights } from './discovery.mjs';

function observation(key, easy = true) {
  const entries = [...SIMPLE, ...READERS].map(name => [
    name, DISCOVERY.map(() => easy || READERS.includes(name) ? null : CUT)
  ]);
  return { key, hits: Object.fromEntries(entries), ticks: 1 };
}

test('all 49 edits stay inside the trusted angle and speed ranges', () => {
  assert.equal(vertices.length, 49);
  for (const pattern of flights()) {
    const original = structuredClone(pattern);
    assert.deepEqual(edit(pattern, ROOT), pattern);
    const points = new Set(vertices.map(v => JSON.stringify(edit(pattern, v))));
    assert.equal(points.size, 49);
    assert.deepEqual(pattern, original);
    const a = edit(pattern, '1,-1').rules[0];
    assert.equal(a.speed, Math.round(pattern.rules[0].speed * 1.05));
    assert.equal(a.angle, pattern.rules[0].angle - 3);
  }
  assert.throws(() => edit(flights()[0], '0,4'), RangeError);
});

test('no shared mirror pair, reserved sequence or partial split enters training', () => {
  const seeds = [...DISCOVERY,...RESERVED];
  assert.equal(new Set(seeds.map(n => Math.floor(n/2))).size, seeds.length);
  assert.throws(() => search('scatter',17,key => {
    const row = observation(key);
    row.hits.park.pop();
    return row;
  }), /Incomplete/);
});

test('the graph buys exactly one adjacent new vertex per round at equal cost', () => {
  for (const order of ORDERS) for (const method of METHODS) {
    const asked = [];
    const answer = search(method,order,key => {
      asked.push(key);
      return observation(key);
    });
    assert.equal(answer.key, ROOT, 'similar scores should preserve the design');
    assert.equal(asked.length, BUDGET);
    assert.equal(new Set(asked).size,BUDGET);
    assert.deepEqual(answer.visited, asked);
    if (method === 'respond') {
      assert.equal(answer.replies.length,BUDGET-1);
      for (const [i,[parent,pilot]] of answer.replies.entries()) {
        assert.equal(distance(parent,asked[i+1]),1);
        assert.ok(asked.indexOf(parent) >= 0 && asked.indexOf(parent) <= i);
        assert.ok(SIMPLE.includes(pilot));
      }
    }
  }
});

test('a single lost reader prevents promotion even when all cheap pilots lose', () => {
  for (const method of METHODS) {
    const result = search(method,17,key => {
      const row = observation(key, key === ROOT);
      if (key !== ROOT) row.hits.reader[0] = CUT;
      return row;
    });
    assert.equal(result.key, ROOT);
    const positive = search(method,17,key => observation(key, key === ROOT));
    assert.notEqual(positive.key, ROOT);
  }
});

test('the emitted controls reproduce the same encounter in an unobserved field', () => {
  const pattern = flights().at(-1);
  for (const id of [...SIMPLE,...READERS]) {
    const seed = DISCOVERY[0];
    const { hit,ticks,tape } = duel(pattern, seed, id, CUT);
    const f = createField(pattern, seed);
    let step = 0;
    while (!f.hit && f.tick < CUT) {
      if (tape[step+1]?.tick === f.tick) ++step;
      stepField(f,tape[step]);
    }
    assert.equal(ticks, f.tick);
    assert.deepEqual(hit, f.hit);
    assert.equal(step, tape.length - 1);
  }
});
