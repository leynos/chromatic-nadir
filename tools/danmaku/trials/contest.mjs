//! Finite adversarial exercise. The selector sees aggregate performance, never the future of a run.
import { HORIZON } from './match.mjs';
import { PILOTS } from './pilots.mjs';
import { RULES } from '../field.mjs';

const ROUNDS = 96;
const SECONDS = HORIZON / RULES.hz;

/** Give every clean exposure priority over a loss. Fewer commands then earn a bounded bonus. */
function utility({ ticks, hit, changes }) {
  return hit ? (ticks - 1) / HORIZON : 1 + SECONDS / (SECONDS + changes);
}

/** Aggregate each pattern versus pilot cell over the entire split. */
function matrix(series, arm, ids) {
  const rows = series.rows.filter(row => row.arm === arm);
  return ids.map(id => PILOTS.map(pilot => {
    const cell = rows.filter(row => row.id === id && row.pilot === pilot);
    if (cell.length !== series.seeds.length) throw new Error('incomplete response matrix');
    return cell.reduce((score, row) => score + utility(row), 0) / cell.length;
  }));
}

/** Divide by actual votes since each side starts with a different number of options. */
function distribution(counts) {
  const sum = counts.reduce((total, x) => total + x, 0);
  return counts.map(count => count / sum);
}

/** Compute expected values in the protocol's fixed row or column order. */
function dot(a, b) {
  return a.reduce((total, x, i) => total + x * b[i], 0);
}

/** Compute both replies against the previous round's empirical mixtures. */
function replies(payoffs, patterns, pilots) {
  const p = distribution(patterns);
  const q = distribution(pilots);
  const byPattern = payoffs.map(row => dot(row, q));
  const byPilot = q.map((_, j) => dot(p, payoffs.map(row => row[j])));
  const low = Math.min(...byPattern);
  const high = Math.max(...byPilot);
  return {
    attacker: byPattern.indexOf(low), evader: byPilot.indexOf(high),
    mean: dot(p, byPattern), gap: high - low,
  };
}

/** Fit on pilot rows only. For example, fit(pilot) returns counts that can be frozen for the holdout. */
export function fit(pilot) {
  if (pilot.split !== 'pilot') throw new Error('cannot fit on the holdout');
  const ids = Object.keys(pilot.metrics.byPattern);
  const payoffs = matrix(pilot, 'authored', ids);
  const patterns = ids.map(() => 1);
  const pilots = PILOTS.map(() => 1);
  for (let round = 0; round < ROUNDS; ++round) {
    const { attacker, evader } = replies(payoffs, patterns, pilots);
    patterns[attacker]++;
    pilots[evader]++;
  }
  return { rounds: ROUNDS, ids, patterns, pilots };
}

/** Score both arms without learning. For example, contest(weights, holdout).slower.gap measures regret. */
export function contest({ ids, patterns, pilots }, series) {
  function evaluate(arm) {
    const cells = matrix(series, arm, ids);
    const { mean, gap, attacker, evader } = replies(cells, patterns, pilots);
    return { mean, gap, pattern: ids[attacker], policy: PILOTS[evader], cells };
  }
  return { authored: evaluate('authored'), slower: evaluate('slower') };
}
