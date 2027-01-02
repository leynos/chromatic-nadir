//! Guard the discovery lock, paired observations, manual recount and two losses.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { duel, edit, RESERVED } from './arena.mjs';
import { flights } from './discovery.mjs';
import { reduceAudit, verify } from './audit.mjs';
import { sensitivity } from './sensitivity.mjs';

const read = name => readFileSync(new URL(name, import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const choices = read('choices.json');
const record = JSON.parse(read('heldout.json'));

test('the final table is a paired recount of the locked settings', () => {
  assert.equal(record.choices, digest(choices));
  assert.equal(record.audit, digest(read('audit.mjs')));
  const training = verify(choices);
  assert.deepEqual(reduceAudit(training, record.rows), record.scores);
  const tampered = Buffer.from(choices);
  tampered[50] ^= 1;
  assert.throws(() => verify(tampered), /changed/);
});

test('missing, swapped or malformed flights cannot silently enter a comparison', () => {
  const training = verify(choices);
  const { rows } = record;
  assert.throws(() => reduceAudit(training, rows.slice(1)), /nine/);
  assert.throws(() => reduceAudit(training, [...rows].reverse()), /Unexpected/);
  const broken = structuredClone(rows);
  broken[0].table['0,0'][0] = 'X'.repeat(RESERVED.length);
  assert.throws(() => reduceAudit(training, broken), /Unpaired/);
  const wrong = structuredClone(record);
  wrong.policies.reverse();
  assert.throws(() => sensitivity(wrong), /labels/);
  assert.throws(() => sensitivity({ ...record, scores: [] }), /scores/);
});

test('adding unseen scripts can reverse the ordering between methods', () => {
  const { holds, results } = sensitivity();
  assert.deepEqual(holds, ['L60','R60','L90','R90']);
  for (const [i, plan] of results.entries()) {
    assert.equal(plan.holds.reduce((a,b) => a+b), record.scores[i].novel.total);
  }
  const [root, response, nearest] = results;
  assert.deepEqual([root.combined, response.combined, nearest.combined], [96,92,87]);
  assert.equal(response.maxima[2], 15, 'the stronger blind reply reopens Scarab');
  assert.equal(record.scores[1].worstByAttack[2], 8);
});

test('the same L60 tape passes the first deadline only on the slower Scarab', () => {
  const scarab = flights().find(p => p.id === 'scarab');
  const hits = ['0,0', '-3,0', '-2,0'].map(key =>
    duel(edit(scarab, key), 6001, 'L60', 720).hit);
  assert.deepEqual(hits, [{ tick:254, id:27 }, { tick:533, id:87 }, { tick:256, id:10 }]);
  const row = record.rows.find(r => r.id === 'scarab');
  const index = record.policies.indexOf('L60');
  assert.deepEqual(['0,0', '-3,0', '-2,0'].map(k => row.table[k][index][0]), ['E','L','E']);
});

test('the Tern edit creates a safe blind oscillation for one whole trial', () => {
  const tern = flights().find(p => p.id === 'tern');
  assert.deepEqual(duel(tern, 6001, 'R48', 720).hit, { tick:161, id:2 });
  const slower = duel(edit(tern, '-1,0'), 6001, 'R48', 720);
  assert.equal(slower.hit, null);
  assert.equal(slower.ticks, 720);
});
