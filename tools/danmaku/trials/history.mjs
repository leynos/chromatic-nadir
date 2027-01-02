//! Explain a loss by changing only a bounded suffix of its actual inputs.
import { createField, stepField } from '../field.mjs';
import { inputs, replay } from './match.mjs';

const BEAT = 12;
const DEPTH = 4;
const CHOICES = {
  S: { dx: 0, dy: 0, focus: false },
  L: { dx: -1, dy: 0, focus: true },
  R: { dx: 1, dy: 0, focus: true },
};

/** Evaluate a complete history from the same deployment, including the aimed shots. */
function evaluate(pattern, seed, prefix, path) {
  const field = createField(pattern, seed);
  for (const order of prefix) stepField(field, order);
  for (const choice of path) {
    for (let i = 0; i < BEAT && !field.hit; ++i) stepField(field, CHOICES[choice]);
  }
  return {
    path, tick: field.tick, hit: field.hit,
    centre: [field.player.x, field.player.y],
  };
}

/** Check the visit log by descending from the root. For example, checkTree([]) rejects a missing root. */
export function checkTree(nodes) {
  const unseen = new Map(nodes.map(node => [node.path, node]));
  if (unseen.size !== nodes.length) throw new Error('duplicate history');
  function visit(path) {
    const node = unseen.get(path);
    if (!node) throw new Error('missing history ' + path);
    unseen.delete(path);
    if (node.hit || path.length === DEPTH) return;
    for (const choice of Object.keys(CHOICES)) visit(path + choice);
  }
  visit('');
  if (unseen.size) throw new Error('history past a terminal or outside the alphabet');
}

/** Branch four beats around the hit. For example, history(bastion, parkLoss) reports a local escape. */
export function history(pattern, row) {
  replay(pattern, row);
  if (!row.hit) throw new Error('a branch requires a recorded hit');
  const stop = Math.ceil(row.ticks / BEAT) * BEAT;
  const start = Math.max(0, stop - BEAT * DEPTH);
  const prefix = inputs(row).slice(0, start);
  const paths = [''];
  const nodes = [];
  for (const path of paths) {
    const node = evaluate(pattern, row.seed, prefix, path);
    nodes.push(node);
    if (!node.hit && path.length < DEPTH) {
      for (const choice of Object.keys(CHOICES)) paths.push(path + choice);
    }
  }
  checkTree(nodes);
  const firstHit = nodes.find(node => node.hit) ?? null;
  const escape = nodes.find(node => !node.hit && node.path.length === DEPTH) ?? null;
  return { start, end: start + BEAT * DEPTH, firstHit, escape, nodes };
}
