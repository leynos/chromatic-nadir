//! Score locked choices on new flights. This entry point cannot select a new edit.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { CUT, measure, READERS, RESERVED, ROOT, SIMPLE, UNSEEN } from './arena.mjs';
import { flights, specification } from './discovery.mjs';
import { METHODS, ORDERS } from './select.mjs';
import { HORIZON } from '../../trials/match.mjs';

const lock = '176528b6ddd9119cad51ac9eb30d97b1e517ab733e321b97717a106bddce2726';
const names = [...SIMPLE, ...READERS, ...UNSEEN];
const hash = value => createHash('sha256').update(value).digest('hex');

/** Verify both the measured choices and their provenance before opening the audit. */
export function verify(bytes) {
  if (hash(bytes) !== lock) throw new Error('The frozen choice file has changed');
  const saved = JSON.parse(bytes);
  if (!isDeepStrictEqual(saved.spec, specification())) throw new Error('Discovery source mismatch');
  if (!isDeepStrictEqual(saved.training.map(t => t.id), flights().map(p => p.id))) {
    throw new Error('Incomplete selection');
  }
  return saved.training;
}

// E records an early loss, L a late loss and + a full clear. Preserve order so
// readers can independently reconstruct every paired flip from the result file.
function outcomes(row) {
  return names.map(name => {
    const hits = row.hits[name];
    if (hits.length !== RESERVED.length) throw new Error('Missing reserved encounter');
    return hits.map(tick => tick === null ? '+' : tick <= CUT ? 'E' : 'L').join('');
  });
}

function evaluate({ id, arms }, index) {
  const pattern = flights()[index];
  const keys = new Set([ROOT,...arms.map(a => a.key)]);
  const rows = Array.from(keys, key => measure(pattern, key, RESERVED));
  return {
    id, ticks: rows.reduce((n,r) => n + r.ticks, 0),
    digest: hash(JSON.stringify(rows)),
    table: Object.fromEntries(rows.map(r => [r.key, outcomes(r)]))
  };
}

function pair(base, chosen, deadline) {
  const before = [], after = [], gained = [], lost = [];
  const ok = value => value === '+' || (value === 'L' && deadline === CUT);
  for (const [i, original] of base.entries()) {
    const arm = chosen[i];
    before[i] = after[i] = gained[i] = lost[i] = 0;
    for (const [j, value] of [...original].entries()) {
      const a = ok(value), b = ok(arm[j]);
      before[i] += Number(a);
      after[i] += Number(b);
      gained[i] += Number(!a && b);
      lost[i] += Number(a && !b);
    }
  }
  return { before, after, gained, lost };
}

function counts(data, pilots) {
  const select = column => pilots.map(name => column[names.indexOf(name)]);
  const sum = column => select(column).reduce((a,b) => a+b);
  return {
    worst: Math.max(...select(data.after)), total: sum(data.after),
    gains: sum(data.gained), losses: sum(data.lost)
  };
}

function choice(training, method, order) {
  if (method === 'authored') return ROOT;
  const selected = training.arms.filter(a => a.order === order && a.method === method);
  if (selected.length !== 1) throw new Error('Missing or repeated selection');
  return selected[0].key;
}

function combine(rows) {
  return Object.fromEntries(Object.keys(rows[0]).map(k => [
    k, rows.reduce((sum,r) => sum + r[k], 0)
  ]));
}

function summarize(training, observations, method, order, horizon) {
  const paired = observations.map(({ table }, i) =>
    pair(table[ROOT], table[choice(training[i], method, order)], horizon));
  const tally = ids => combine(paired.map(row => counts(row, ids)));
  return {
    method, order, horizon, simple: tally(SIMPLE), novel: tally(UNSEEN),
    reader: tally(['reader']), near: tally(['near']),
    worstByAttack: paired.map(row => counts(row, SIMPLE).worst)
  };
}

/** Recount the paired endpoints, for example reduceAudit(choices, evidence.rows). */
export function reduceAudit(training, rows) {
  const plans = [['authored', null], ...ORDERS.flatMap(o => METHODS.map(m => [m,o]))];
  if (rows.length !== training.length) throw new Error('Expected all nine flight groups');
  for (const [i, { id, table }] of rows.entries()) {
    const settings = new Set([ROOT,...training[i].arms.map(a => a.key)]);
    if (id !== training[i].id || !isDeepStrictEqual(new Set(Object.keys(table)), settings)) {
      throw new Error('Unexpected flight or graph setting');
    }
    for (const band of Object.values(table)) {
      if (band.length !== names.length || band.some(s => s.length !== RESERVED.length ||
        !/^[EL+]+$/.test(s))) throw new Error('Unpaired reserved result');
    }
  }
  return [CUT,HORIZON].flatMap(t => plans.map(([m,o]) => summarize(training,rows,m,o,t)));
}

/** Measure only the choices committed by discovery, retaining every paired outcome. */
export function audit() {
  const training = verify(readFileSync(new URL('choices.json', import.meta.url)));
  const rows = training.map(evaluate);
  return {
    choices: lock, audit: hash(readFileSync(new URL(import.meta.url))),
    seeds: RESERVED, policies: names, scores: reduceAudit(training,rows), rows
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(audit(), null, 2) + '\n');
}
