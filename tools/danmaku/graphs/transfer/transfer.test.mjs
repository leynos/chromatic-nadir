//! Check the frozen inputs, denominators and paired replays against the shared field.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { verifyInputs, marker, study } from './run.mjs';

const read = name => readFileSync(new URL(name, import.meta.url));
const routes = read('../search/evidence.json');
const choices = read('../tuning/choices.json');

/** Check that a route can change fields only after surviving the first one. */
function checkReplay(source, { changes, to }, targets, census) {
  assert.deepEqual(new Set(Object.keys(to)), targets);
  assert.match(changes, /^[012X]{24}$/);
  for (const [key, line] of Object.entries(to)) {
    assert.match(line, /^[EL+-]{24}$/);
    for (const [i, change] of [...changes].entries()) {
      const mark = line[i];
      if (change === 'X') assert.equal(mark, key === source ? 'E' : '-');
      else assert.ok((key === source ? 'L+' : 'EL+').includes(mark));
      if ('01'.includes(change) && 'L+'.includes(mark)) {
        assert.notEqual(census[key].reachable[i], 'E', 'a replay proves the route exists');
        if (mark === '+') assert.equal(census[key].reachable[i], '+');
      }
    }
  }
}

test('both previous experiments are immutable even when a changed file would still parse', () => {
  const extra = Buffer.from(' ');
  assert.throws(() => verifyInputs(Buffer.concat([choices, extra]), routes), /choice file/);
  assert.throws(() => verifyInputs(choices, Buffer.concat([routes, extra])), /route file/);
});

test('contact at a deadline loses and a failed plan never contributes a transferred tape', () => {
  assert.equal(marker(undefined), '-');
  assert.equal(marker({ hit: { tick: 360 } }), 'E');
  assert.equal(marker({ hit: { tick: 361 } }), 'L');
  assert.equal(marker({ hit: { tick: 720 } }), 'L');
  assert.equal(marker({ hit: null }), '+');
});

test('fresh matched starts, one trial per unique setting and no selected lucky shuffle', () => {
  const report = study();
  assert.deepEqual(report, JSON.parse(read('evidence.json')), 'every recorded replay must reproduce');
  const { seeds, attacks, cost } = report;
  assert.equal(new Set(seeds.map(seed => Math.floor(seed / 2))).size, 24);
  assert.deepEqual(Object.keys(attacks), ['tern', 'scarab', 'skate', 'raptor']);
  assert.equal(cost.graph, 11 * 24 * 2160);
  assert.equal(cost.stream, cost.checkStream);
  assert.equal(attacks.tern.settings.nearest, attacks.tern.settings.respond);
  for (const { settings, graph, stream, census } of Object.values(attacks)) {
    const targets = new Set(Object.values(settings));
    assert.deepEqual(new Set(Object.keys(census)), targets);
    for (const rows of [graph, stream]) {
      assert.deepEqual(new Set(Object.keys(rows)), targets);
      for (const [source, row] of Object.entries(rows)) checkReplay(source, row, targets, census);
    }
  }
});

test('the same Scarab start rejects a formerly clean turn and admits a later turn', () => {
  const run = fileURLToPath(new URL('run.mjs', import.meta.url));
  const raw = execFileSync(process.execPath, [run, 'case', 'scarab', '8185'], {
    timeout: 5000, maxBuffer: 65536,
  });
  const { graph, settings, census } = JSON.parse(raw);
  const a = graph[settings.authored];
  const b = graph[settings.respond];
  assert.equal(a.best.tape, 'S'.repeat(22) + 'R'.repeat(8));
  assert.equal(b.best.tape, 'S'.repeat(24) + 'R'.repeat(6));
  assert.equal(a.to[settings.respond].hit.tick, 313);
  assert.equal(b.to[settings.authored].hit.tick, 268);
  assert.equal(census[settings.respond].clean.includes(a.best.tape), false);
  assert.equal(census[settings.respond].clean.includes(b.best.tape), true);
});
