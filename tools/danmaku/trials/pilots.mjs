//! Controllers have access to their own core and two delayed samples of visible shots.
import { RULES } from '../field.mjs';

const IDLE = Object.freeze({ dx: 0, dy: 0, focus: false });
const directions = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const moves = [IDLE, ...[true, false].flatMap(focus =>
  directions.map(([dx, dy]) => ({ dx, dy, focus })))];
const horizontal = moves.filter(move => move === IDLE || (move.focus && move.dy === 0));
const SAMPLE = 4;
const LAG = 2 * SAMPLE;

/** Capture positions by value. A live bullet reference would leak the next eight ticks. */
function snapshot(bullets) {
  const visible = new Map();
  for (const { x, y, id, radius } of bullets) {
    if (x >= 0 && x < RULES.width && y >= 0 && y < RULES.height) {
      visible.set(id, { x, y, radius });
    }
  }
  return visible;
}

/** Estimate straight-line flight from two sightings, including the perception delay. */
function project(older, newer) {
  const tracks = [];
  for (const [id, { x, y, radius }] of newer) {
    const last = older.get(id);
    if (!last) continue;
    const vx = (x - last.x) / SAMPLE;
    const vy = (y - last.y) / SAMPLE;
    tracks.push({ x: x + LAG * vx, y: y + LAG * vy, vx, vy, radius });
  }
  return tracks;
}

/** Find closest centre separation over a closed time interval at relative velocity. */
function nearest(x, y, vx, vy, ticks) {
  const speedSquared = vx * vx + vy * vy;
  const time = speedSquared === 0 ? 0 : -(x * vx + y * vy) / speedSquared;
  const t = Math.max(0, Math.min(ticks, time));
  return Math.sqrt((x + vx * t) ** 2 + (y + vy * t) ** 2);
}

/** Compare a held move followed by a stop. Crossing a rail spoils that prediction. */
function safety(player, shots, move, hold, ahead) {
  const { dx, dy, focus } = move;
  const speed = (focus ? RULES.focusedSpeed : RULES.speed) / (Math.hypot(dx, dy) || 1);
  const vx = dx * speed;
  const vy = dy * speed;
  const endX = player.x + vx * hold;
  const endY = player.y + vy * hold;
  const edge = Math.min(endX, endY, RULES.width - endX, RULES.height - endY);
  if (edge < RULES.margin) return -Infinity;
  let gap = 8;
  for (const shot of shots) {
    const x = shot.x - player.x;
    const y = shot.y - player.y;
    const rx = shot.vx - vx;
    const ry = shot.vy - vy;
    const approach = nearest(x, y, rx, ry, hold);
    const rest = nearest(x + rx * hold, y + ry * hold, shot.vx, shot.vy, ahead - hold);
    gap = Math.min(gap, Math.min(approach, rest) - player.radius - shot.radius);
  }
  return gap;
}

/** Prefer holding still, then a focused move, once eight pixels of clearance suffice. */
function evade(player, shots, { hold, ahead, choices }) {
  let selected = IDLE;
  let best = -Infinity;
  for (const move of choices) {
    const gap = safety(player, shots, move, hold, ahead);
    if (gap > best) {
      best = gap;
      selected = move;
    }
    if (gap >= 8) break;
  }
  return selected;
}

/** Sample on the same clock even when some controllers act less often. */
function reader(hold, ahead, choices = moves) {
  const history = [];
  let held = IDLE;
  return ({ player, bullets, tick }) => {
    if (tick % SAMPLE !== 0) return held;
    if (history.length === 3) {
      if (tick % hold === 0) {
        held = evade(player, project(history[0], history[1]), { hold, ahead, choices });
      }
      history.shift();
    }
    history.push(snapshot(bullets));
    return held;
  };
}

/** Sweep by position alone, reversing twelve pixels before either rail. */
function sweep() {
  let dx = 1;
  return ({ player }) => {
    if (player.x >= RULES.width - RULES.margin - 12) dx = -1;
    if (player.x <= RULES.margin + 12) dx = 1;
    return { dx, dy: 0, focus: true };
  };
}

const factories = {
  park: () => () => IDLE,
  left: () => () => ({ ...IDLE, dx: -1 }),
  right: () => () => ({ ...IDLE, dx: 1 }),
  sweep,
  stream: () => reader(12, 42, horizontal),
  near: () => reader(12, 12),
  reader: () => reader(12, 42),
  quick: () => reader(4, 42),
};

/** Named policies in stable tie order, e.g. PILOTS[0] is the stationary control. */
export const PILOTS = Object.freeze(Object.keys(factories));

/** Start a fresh pilot for a single deployment, e.g. controller('park')(field) holds still. */
export function controller(name) {
  if (!PILOTS.includes(name)) throw new Error('unknown pilot ' + name);
  return factories[name]();
}
