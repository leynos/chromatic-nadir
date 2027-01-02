//! A comparison is valid only as a complete paired series. A loss stays in its denominator.
import { createHash } from 'node:crypto';
import { RULES } from '../field.mjs';
import { HORIZON, play } from './match.mjs';
import { PILOTS } from './pilots.mjs';

const IDS = ['tern', 'wasp', 'scarab', 'skate', 'ace', 'raptor', 'hermit', 'manta', 'bastion'];
const VERSION = 'evasion-1';
const ARMS = ['authored', 'slower'];

/** Predeclared split, e.g. SEEDS.pilot[0] is the showcase start. No mirrored twins. */
export const SEEDS = Object.freeze({
  pilot: Object.freeze([7, 44, 203]),
  holdout: Object.freeze([19, 58, 157, 298, 631, 844, 1151, 1618]),
});

/** Fingerprint exact serialized values from this build, including their order. */
function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/** Create an in-memory comparison, e.g. variants(pack).slower[0] preserves Tern's firing clock. */
export function variants(pack, build = {}) {
  if (pack.version !== 1 || pack.hz !== RULES.hz ||
      pack.patterns.length !== IDS.length || !IDS.every(id => pack.patterns.some(p => p.id === id))) {
    throw new Error('expected the complete version 1 rehearsal set');
  }
  const candidate = structuredClone(pack);
  for (const pattern of candidate.patterns) {
    for (const rule of pattern.rules) {
      rule.speed = Math.round(rule.speed * 85 / 100);
    }
  }
  const packs = { authored: digest(pack), slower: digest(candidate) };
  const protocol = {
    version: VERSION, build, packs, hz: RULES.hz, horizon: HORIZON, pilots: PILOTS, splits: SEEDS,
  };
  return { authored: pack.patterns, slower: candidate.patterns, protocol, stamp: digest(protocol) };
}

/** Enumerate matched keys before running any case. */
function* deployments(arms, split) {
  if (!Object.hasOwn(SEEDS, split)) throw new Error('unknown split');
  for (const seed of SEEDS[split]) {
    for (const pilot of PILOTS) {
      for (const arm of ARMS) {
        for (const pattern of arms[arm]) yield { pattern, seed, pilot, arm };
      }
    }
  }
}

/** Aggregate measured exposure rather than treating an early loss as idle play. */
function totals(rows) {
  const sum = key => rows.reduce((acc, row) => acc + row[key], 0);
  const ticks = sum('ticks');
  return {
    games: rows.length,
    clean: rows.filter(row => !row.hit).length,
    ticks,
    changes: sum('changes'), close: sum('close'),
    incidents: sum('incidents'), recoveries: sum('recoveries'),
    quietMax: Math.max(...rows.map(row => row.longestQuiet)),
  };
}

/** Accumulate outcomes by matching the same start and pilot on both arms. */
function effects(pairs) {
  return {
    improved: pairs.filter(([a, b]) => a.hit && !b.hit).length,
    regressed: pairs.filter(([a, b]) => !a.hit && b.hit).length,
    authored: totals(pairs.map(pair => pair[0])),
    slower: totals(pairs.map(pair => pair[1])),
  };
}

/** Include the speed variant so each matched pair still has two unique rows. */
function key(id, seed, pilot, arm) {
  return [id, seed, pilot, arm].join('/');
}

/** A hit exactly on the boundary remains a loss. */
function terminal(row) {
  if (!Number.isInteger(row.ticks) || row.ticks < 1 || row.ticks > HORIZON) return false;
  if (row.hit === null) return row.ticks === HORIZON;
  return row.hit?.tick === row.ticks && Number.isInteger(row.hit.id) && row.hit.id > 0;
}

/** Reject mixed or partial experiments, e.g. compare(arms, 'pilot', []) fails closed. */
export function compare(arms, split, rows) {
  const schedule = [...deployments(arms, split)];
  const expected = new Set(schedule.map(({ pattern, seed, pilot, arm }) => key(pattern.id, seed, pilot, arm)));
  const seen = new Map();
  for (const row of rows) {
    const id = key(row.id, row.seed, row.pilot, row.arm);
    if (row.stamp !== arms.stamp) throw new Error('mixed protocol at ' + id);
    if (!terminal(row)) throw new Error('non-terminal row ' + id);
    if (!expected.has(id)) throw new Error('unexpected row ' + id);
    if (seen.has(id)) throw new Error('duplicate row ' + id);
    seen.set(id, row);
  }
  if (seen.size !== expected.size) throw new Error('missing scheduled row');
  const pairs = schedule.filter(item => item.arm === 'authored').map(({ pattern, seed, pilot }) =>
    ARMS.map(arm => seen.get(key(pattern.id, seed, pilot, arm))));
  return {
    byPattern: Object.fromEntries(IDS.map(id => [id, effects(pairs.filter(([a]) => a.id === id))])),
    byPilot: Object.fromEntries(PILOTS.map(pilot => [pilot, effects(pairs.filter(([a]) => a.pilot === pilot))])),
    total: effects(pairs),
    bypass: rows.filter(row => ['park', 'left', 'right'].includes(row.pilot) && !row.hit)
      .map(row => key(row.id, row.seed, row.pilot, row.arm)),
  };
}

/** Execute and check a whole split, e.g. study(arms, 'pilot') yields 432 replayed trials. */
export function study(arms, split) {
  const rows = Array.from(deployments(arms, split), ({ pattern, seed, pilot, arm }) => ({
    ...play(pattern, seed, pilot), arm, stamp: arms.stamp,
  }));
  return { split, seeds: SEEDS[split], rows, metrics: compare(arms, split, rows) };
}
