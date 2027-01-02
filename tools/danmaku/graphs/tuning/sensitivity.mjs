//! Recount novel holds and a wider policy set without buying more flights.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { CUT, READERS, RESERVED, ROOT, SIMPLE, UNSEEN } from './arena.mjs';
import { reduceAudit, verify } from './audit.mjs';

const data = name => readFileSync(new URL(name, import.meta.url));
const policies = [...SIMPLE, ...READERS, ...UNSEEN];

// Only the selected row may contribute. A high-scoring alternative in the
// same recorded table was never an option on the reserved starts.
function selected(attack, plan) {
  if (plan.method === 'authored') return ROOT;
  return attack.arms.find(a => a.method === plan.method && a.order === plan.order).key;
}

function describe(training, rows, plan) {
  const { method, order, horizon } = plan;
  const holds = UNSEEN.map(() => 0);
  const maxima = rows.map(({ table }, i) => {
    const band = table[selected(training[i], plan)];
    const count = name => {
      const codes = band[policies.indexOf(name)];
      return [...codes].filter(c => c === '+' || (c === 'L' && horizon === CUT)).length;
    };
    const novel = UNSEEN.map(count);
    novel.forEach((n,j) => { holds[j] += n; });
    return Math.max(...novel, ...SIMPLE.map(count));
  });
  return { method, order, horizon, holds, maxima, combined: maxima.reduce((a,b) => a + b, 0) };
}

/**
 * For example, sensitivity().results[0].holds counts each new policy over
 * the 216 original starts. The combined maximum is a post hoc diagnostic.
 */
export function sensitivity(record = JSON.parse(data('heldout.json'))) {
  const training = verify(data('choices.json'));
  const scores = reduceAudit(training, record.rows);
  if (!isDeepStrictEqual(record.policies, policies) ||
      !isDeepStrictEqual(record.seeds, RESERVED) ||
      !isDeepStrictEqual(scores, record.scores)) {
    throw new Error('The recorded outcomes do not match their labels or scores');
  }
  const results = scores.map(plan => describe(training, record.rows, plan));
  return { holds: UNSEEN, patterns: training.map(t => t.id), results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(JSON.stringify(sensitivity(), null, 2) + '\n');
}
