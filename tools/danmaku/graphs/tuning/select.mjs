//! Explore a finite graph without inspecting the score of an unvisited neighbour.
import { clears, CUT, DISCOVERY, distance, READERS, ROOT, SIMPLE, vertices } from './arena.mjs';

export const BUDGET = 13;
export const ORDERS = Object.freeze([17,43,97]);
export const METHODS = Object.freeze(['respond','nearest','scatter']);

// A reproducible Fisher–Yates order, independent of scores and flight seeds.
function permutation(seed) {
  let x = seed;
  const rest = vertices.filter(k => k !== ROOT);
  for (let i = rest.length - 1; i > 0; --i) {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    const j = Math.floor((x / 2 ** 32) * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [ROOT, ...rest];
}

/** Reject a partial training matrix before an attack receives a vote. */
function score(row, key) {
  const matches = name => row.hits[name]?.length === DISCOVERY.length &&
    row.hits[name].every(t => t === null || (Number.isInteger(t) && t > 0 && t <= CUT));
  if (row.key !== key || Object.keys(row.hits).length !== SIMPLE.length + READERS.length ||
      ![...SIMPLE, ...READERS].every(matches)) throw new Error('Incomplete discovery record');
  return {
    key, ticks: row.ticks, cheap: SIMPLE.map(id => clears(row, id)),
    readers: READERS.map(id => clears(row, id))
  };
}

function compare(left, right) {
  for (let i = 0; i < left.length; ++i) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

// Only the measurements the method has purchased enter its final choice.
function rank(row, root, order) {
  const cost = root.readers.reduce((n, count, i) => n + Math.max(0, count - row.readers[i]), 0);
  return [cost, Math.max(...row.cheap), row.cheap.reduce((a,b) => a+b),
    distance(row.key), order.indexOf(row.key)];
}

function eligible(ranked) {
  // A more distant change is never used to break an otherwise exact tie.
  return ranked.sort((a, b) => compare(a.rank, b.rank))[0];
}

function best(rows, order) {
  return eligible(rows.map(row => ({ key: row.key, rank: rank(row, rows[0], order) })));
}

// Both responses see only the previous pilot and parent votes. The attack
// choice is restricted to measured vertices with an untested adjacent edit.
function respond(visited, state, order) {
  const frontier = [];
  for (const arm of visited.values()) {
    const neighbour = order.find(k => !visited.has(k) && distance(k, arm.key) === 1);
    if (!neighbour) continue;
    const weighted = arm.cheap.reduce((n,c,i) => n + c * state.votes[i], 0);
    const rank = [weighted, distance(arm.key), order.indexOf(arm.key)];
    frontier.push({ arm, neighbour, rank });
  }
  const { arm, neighbour } = eligible(frontier);
  state.tally = state.tally.map((n,i) => n + arm.cheap[i]);
  const response = state.tally.indexOf(Math.max(...state.tally));
  state.votes[response]++;
  state.steps.push([arm.key, SIMPLE[response]]);
  return neighbour;
}

/**
 * Run one search. For example, search('nearest', 17, observe) buys 13 settings.
 * The observer has no access to reserved starts or reserved pilot measurements.
 */
export function search(method, seed, observe) {
  const all = method === 'all';
  if (!all && !METHODS.includes(method)) throw new RangeError('Unknown search method');
  const order = permutation(seed);
  const schedule = method === 'nearest'
    ? [...order].sort((a,b) => distance(a) - distance(b)) : order;
  const state = { votes: SIMPLE.map(() => 1), tally: SIMPLE.map(() => 0), steps: [] };
  const visited = new Map();
  while (visited.size < (all ? order.length : BUDGET)) {
    const key = method === 'respond' && visited.size > 0
      ? respond(visited, state, order) : schedule[visited.size];
    if (!key || visited.has(key)) throw new Error('Missing or repeated graph purchase');
    visited.set(key, score(observe(key), key));
  }
  const rows = [...visited.values()];
  const choice = best(rows, order);
  return {
    method, order: seed, key: choice.key, rank: choice.rank,
    visited: [...visited.keys()], ticks: rows.reduce((n,r) => n + r.ticks, 0),
    replies: state.steps
  };
}
