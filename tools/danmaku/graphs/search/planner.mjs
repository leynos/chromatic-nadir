//! Execute identical trajectory proposals from the root or their deepest exact prefix.
import { isDeepStrictEqual } from 'node:util';
import { createField, stepField } from '../../field.mjs';
import { BEAT, WINDOW, improves, order, outcome, proposal } from './tapes.mjs';

/** Stable arm order for paired results. For example, repair and graph differ only in prefix reuse. */
export const METHODS = Object.freeze(['flat', 'trie', 'repair', 'graph', 'flatPlus']);
const LIMIT = 4096;

/** Copy every mutable part of this field. The compiled pattern is immutable across the trial. */
function snapshot(field) {
  return {
    ...field, player: { ...field.player }, enemy: { ...field.enemy },
    bullets: field.bullets.map(shot => ({ ...shot })), hit: field.hit && { ...field.hit },
  };
}

/** Read an exact command history. A terminal prefix settles every extension without another tick. */
function resume(cache, tape) {
  let state;
  for (let n = 1; n <= tape.length; ++n) {
    const entry = cache.get(tape.slice(0, n));
    if (!entry) break;
    state = entry;
    if (state.hit) break;
  }
  return state;
}

/** Stop at the first hit or budget boundary. Only whole beats and hits enter the cache. */
function simulate(pattern, seed, tape, ledger) {
  const shared = ledger.cache && resume(ledger.cache, tape);
  if (shared) ledger.skipped += shared.tick;
  if (shared?.hit) return outcome(tape, shared.hit);
  const field = shared ? snapshot(shared) : createField(pattern, seed);
  if (shared) ledger.resumes++;
  while (field.tick < WINDOW && !field.hit) {
    const beat = field.tick / BEAT;
    const input = order(tape[beat]);
    for (let i = 0; i < BEAT && !field.hit; ++i) {
      if (!ledger.remaining) return null;
      stepField(field, input);
      ledger.remaining--;
    }
    ledger.cache?.set(tape.slice(0, beat + 1), snapshot(field));
  }
  return outcome(tape, field.hit);
}

/** Conduct one search, e.g. search(bastion, 4000, 'graph', 2160) charges exactly 2,160 field steps. */
export function search(pattern, seed, method, budget) {
  if (!METHODS.includes(method)) throw new Error('unknown search method');
  if (!Number.isSafeInteger(budget) || budget <= 0) throw new Error('expected positive tick budget');
  const adaptive = method === 'repair' || method === 'graph';
  const cache = method === 'trie' || method === 'graph' ? new Map() : null;
  const ledger = { remaining: budget, cache, skipped: 0, resumes: 0 };
  const tried = new Set();
  const history = [];
  let best = null;
  let draws = 0;
  while (ledger.remaining) {
    if (draws >= LIMIT) throw new Error('proposal limit reached before tick budget');
    const tape = proposal(seed, draws++, best, adaptive);
    if (tried.has(tape)) continue;
    tried.add(tape);
    const result = simulate(pattern, seed, tape, ledger);
    if (!result) break;
    history.push(result);
    if (improves(result, best)) best = result;
  }
  if (!best) throw new Error('budget too short for a completed rollout');
  return {
    best, history, draws, spent: budget - ledger.remaining,
    skipped: ledger.skipped, nodes: cache?.size ?? 0, resumes: ledger.resumes,
  };
}

/** Replay a final tape from scratch. For example audit(manta, 4000, best) tests a held key to tick 720. */
export function audit(pattern, seed, result) {
  const field = createField(pattern, seed);
  if (!/^[SLR]{30}$/.test(result.tape)) throw new Error('invalid route tape');
  for (const symbol of result.tape) {
    const input = order(symbol);
    for (let i = 0; i < BEAT && !field.hit; ++i) stepField(field, input);
    if (field.hit) break;
  }
  if (!isDeepStrictEqual(outcome(result.tape, field.hit), result)) {
    throw new Error('route replay mismatch');
  }
  const tail = order(result.tape.at(-1));
  while (!field.hit && field.tick < 2 * WINDOW) stepField(field, tail);
  return { ticks: field.tick, hit: field.hit };
}
