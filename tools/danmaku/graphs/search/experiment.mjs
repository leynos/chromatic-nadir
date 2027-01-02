//! Keep paired planner budgets, fixed controls and verification costs separate.
import { isDeepStrictEqual } from 'node:util';
import { createField, stepField } from '../../field.mjs';
import { controller } from '../../trials/pilots.mjs';
import { audit, METHODS, search } from './planner.mjs';
import { BEAT, WINDOW, order, outcome } from './tapes.mjs';

/** Both caps count simulated ticks, e.g. the first pays for six full trials without a cache. */
export const BUDGETS = Object.freeze([6 * WINDOW, 18 * WINDOW]);

/** Charge the discovery-calibrated sensitivity control separately, e.g. flatPlus gets 3,600 for 2,160. */
export function allowance(method, budget) {
  return method === 'flatPlus' ? 5 * budget / 3 : budget;
}

/** Score the delayed reader and wait control on the same decision grid, without hypothetical rolls. */
function control(pattern, seed, name) {
  const pilot = controller(name);
  const field = createField(pattern, seed);
  let tape = '';
  while (!field.hit && field.tick < WINDOW) {
    const decision = pilot(field);
    if (field.tick % BEAT === 0) tape += 'LSR'[decision.dx + 1];
    if (!isDeepStrictEqual(decision, order(tape.at(-1)))) throw new Error('control left the action set');
    stepField(field, decision);
  }
  const result = outcome(tape, field.hit);
  return { ticks: field.tick, hit: field.hit, changes: result.changes };
}

/** Equal candidate feedback is required up to the last rollout paid by both evaluators. */
function comparePrefix(plain, cached) {
  if (!isDeepStrictEqual(plain.history, cached.history.slice(0, plain.history.length))) {
    throw new Error('shared and root proposal histories diverged');
  }
}

/** Count distinct played paths separately from proposed tails cut off by an earlier loss. */
function measurement(pattern, seed, result) {
  const { best, history, ...cost } = result;
  const paths = new Set(history.map(row => row.tape.slice(0, Math.ceil((row.hit?.tick ?? WINDOW) / BEAT))));
  const replay = audit(pattern, seed, best);
  return {
    ...best, ...cost, audit: replay, proposals: history.length, distinct: paths.size,
  };
}

/** Compare four equal arms and one sensitivity control, e.g. compare(bastion, 4000, 2160). */
export function compare(pattern, seed, budget) {
  if (!BUDGETS.includes(budget)) throw new Error('unknown budget');
  const runs = Object.fromEntries(METHODS.map(method =>
    [method, search(pattern, seed, method, allowance(method, budget))]));
  comparePrefix(runs.flat, runs.trie);
  comparePrefix(runs.flat, runs.flatPlus);
  comparePrefix(runs.repair, runs.graph);
  if (METHODS.some(method => runs[method].spent !== allowance(method, budget))) {
    throw new Error('budget mismatch');
  }
  return Object.fromEntries(METHODS.map(method => [method, measurement(pattern, seed, runs[method])]));
}

/** Inspect one start, e.g. example(bastion, 4000) includes controls and plans at both budgets. */
export function example(pattern, seed) {
  const park = control(pattern, seed, 'park');
  const stream = control(pattern, seed, 'stream');
  const plans = BUDGETS.map(budget => compare(pattern, seed, budget));
  return { id: pattern.id, seed, park, stream, plans };
}

/** Sum successes and costs without counting a late failure as survival. */
function totals(rows) {
  const clean = rows.filter(row => !row.hit);
  const simple = clean.filter(row => row.changes <= 1);
  const sum = key => rows.reduce((n, item) => n + item[key], 0);
  return {
    clean: clean.length, simple: simple.length,
    held: clean.filter(row => !row.audit.hit).length,
    simpleHeld: simple.filter(row => !row.audit.hit).length,
    spent: sum('spent'), skipped: sum('skipped'), draws: sum('draws'),
    proposals: sum('proposals'), distinct: sum('distinct'),
    nodes: sum('nodes'), resumes: sum('resumes'),
    audit: rows.reduce((n, row) => n + row.audit.ticks, 0),
  };
}

/** Count clean reversals and change savings only when both routes survive. */
function paired(cases, index, baseline) {
  const counts = { gains: 0, losses: 0, both: 0, fewer: 0, more: 0 };
  for (const row of cases) {
    const test = row.plans[index].graph;
    const ref = row[baseline] ?? row.plans[index][baseline];
    if (!test.hit && ref.hit) counts.gains++;
    if (test.hit && !ref.hit) counts.losses++;
    if (!test.hit && !ref.hit) {
      counts.both++;
      if (test.changes < ref.changes) counts.fewer++;
      if (test.changes > ref.changes) counts.more++;
    }
  }
  return counts;
}

/** Produce one aggregate per budget, e.g. summary(cases).controls.stream.clean includes all starts. */
export function summary(cases) {
  const controls = Object.fromEntries(['park', 'stream'].map(name => [name, {
    clean: cases.filter(row => !row[name].hit).length,
    spent: cases.reduce((sum, row) => sum + row[name].ticks, 0),
  }]));
  const byBudget = BUDGETS.map((budget, index) => {
    const arms = METHODS.map(method => [method, totals(cases.map(row => row.plans[index][method]))]);
    const baselines = ['stream', 'flat', 'trie', 'repair', 'flatPlus'];
    const pairs = baselines.map(name => [name, paired(cases, index, name)]);
    return { budget, arms: Object.fromEntries(arms), graphAgainst: Object.fromEntries(pairs) };
  });
  return { count: cases.length, controls, byBudget };
}
