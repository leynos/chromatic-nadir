//! One authored attack, one adjacent edit, one matched set of pilot observations.
import { createField, stepField } from '../../field.mjs';
import { controller } from '../../trials/pilots.mjs';
import { HORIZON } from '../../trials/match.mjs';

export const CUT = 360;
export const ROOT = '0,0';
export const DISCOVERY = Object.freeze(Array.from({ length: 12 }, (_, k) => 5000 + 23 * k));
export const RESERVED = Object.freeze(Array.from({ length: 24 }, (_, k) => 6001 + 31 * k));
const axis = [-3,-2,-1,0,1,2,3];
export const vertices = Object.freeze(axis.flatMap(i => axis.map(j => [i, j].join(','))));

/** Number of single-knob edits, e.g. distance('1,0', '1,-1') is one. */
export function distance(a, b = ROOT) {
  const [x,y] = a.split(',').map(Number);
  const [u,v] = b.split(',').map(Number);
  return Math.abs(x - u) + Math.abs(y - v);
}

/** Change only the two declared controls. For example, '1,-1' means +5% and −3°. */
export function edit(pattern, key) {
  if (!vertices.includes(key)) throw new RangeError('Unknown graph vertex ' + key);
  const [i,j] = key.split(',').map(Number);
  const rules = pattern.rules.map(rule => ({
    ...rule,
    angle: rule.angle + 3 * j,
    speed: Math.round(rule.speed * (100 + 5 * i) / 100)
  }));
  if (rules.some(r => Math.abs(r.angle) > 360 || r.speed < 1 || r.speed > 240)) {
    throw new RangeError('The edit exceeds the version 1 firing limits');
  }
  return { ...pattern, rules };
}

function holds(periods) {
  return periods.flatMap(period => ['L', 'R'].map(side => side + period));
}

export const SIMPLE = Object.freeze(['park','left','right','sweep',...holds([48,72,112])]);
export const READERS = Object.freeze(['reader','near']);
export const UNSEEN = Object.freeze(holds([60,90]));
const blind = new Set([...SIMPLE, ...UNSEEN].slice(4));

function pilot(name) {
  if (!blind.has(name)) return controller(name);
  const sign = name.startsWith('L') ? -1 : 1;
  const period = Number(name.slice(1));
  return ({ tick }) => ({
    dx: sign * (Math.floor(tick / period) % 2 === 0 ? 1 : -1),
    dy: 0, focus: true
  });
}

function sameShot(a, b) {
  return a.id === b.id && a.x === b.x && a.y === b.y &&
    a.vx === b.vx && a.vy === b.vy && a.shot === b.shot &&
    a.age === b.age && a.radius === b.radius;
}

// A second field sees only the recorded controls. Check every transition,
// including the contact that may have retired a shot on its last tick.
function equalFields(a, b) {
  if (a.tick !== b.tick || a.serial !== b.serial ||
      a.player.x !== b.player.x || a.player.y !== b.player.y ||
      a.player.focus !== b.player.focus || a.player.radius !== b.player.radius ||
      a.enemy.x !== b.enemy.x || a.enemy.y !== b.enemy.y ||
      a.hit?.id !== b.hit?.id || a.hit?.tick !== b.hit?.tick ||
      a.bullets.length !== b.bullets.length) return false;
  for (let i = 0; i < a.bullets.length; ++i) {
    if (!sameShot(a.bullets[i], b.bullets[i])) return false;
  }
  return true;
}

/** Deploy a named policy, e.g. duel(attack, 5000, 'park', 360) plays six seconds. */
export function duel(attack, seed, name, limit) {
  if (limit !== CUT && limit !== HORIZON) throw new RangeError('Unknown exposure');
  const decide = pilot(name);
  const source = createField(attack, seed);
  const check = createField(attack, seed);
  const tape = [];
  while (source.tick < limit && !source.hit) {
    const action = decide(source);
    const last = tape.at(-1);
    if (last?.dx !== action.dx || last.dy !== action.dy || last.focus !== action.focus) {
      tape.push({ tick: source.tick, ...action });
    }
    stepField(source, action);
    stepField(check, tape.at(-1));
    if (!equalFields(source, check)) throw new Error('Trajectory diverged at tick ' + source.tick);
  }
  return { hit: source.hit, ticks: source.tick, tape };
}

/** Keep a first hit for each seed, e.g. hit 360 loses at both deadlines. */
export function measure(pattern, key, split) {
  if (split !== DISCOVERY && split !== RESERVED) throw new Error('Expected a frozen split');
  const attack = edit(pattern, key);
  const testing = split === RESERVED;
  const pilots = [...SIMPLE, ...READERS, ...(testing ? UNSEEN : [])];
  const limit = testing ? HORIZON : CUT;
  const hits = {};
  let ticks = 0;
  for (const name of pilots) {
    hits[name] = split.map(seed => {
      const result = duel(attack, seed, name, limit);
      ticks += result.ticks;
      return result.hit?.tick ?? null;
    });
  }
  return { key, hits, ticks };
}

/** Count completed clean runs. For example, a hit on 361 clears cutoff 360. */
export function clears(row, name, cutoff = CUT) {
  return row.hits[name].filter(t => t === null || t > cutoff).length;
}
