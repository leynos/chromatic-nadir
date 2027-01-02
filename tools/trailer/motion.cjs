//! Choreograph the pilots in 480 × 720 display pixels before native sprite placement.
'use strict';

const routes = require('./routes.json');
const tau = Math.PI * 2;
const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const lerp = (a, b, u) => a + (b - a) * u;

// Ease both ends of a bank. The speed is zero on arrival at a keyframe.
function soft(t) {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
}

function at(points, t) {
  const next = points.findIndex(([frame]) => frame > t);
  if (next < 0) return points.at(-1).slice(1);
  const [from, x, y] = points[next - 1];
  const [to, ex, ey] = points[next];
  const u = soft((t - from) / (to - from));
  return [lerp(x, ex, u), lerp(y, ey, u)];
}

const windows = {
  5: [
    [104, 161],
    [212, 252],
  ],
  8: [
    [69, 125],
    [174, 233],
  ],
  13: [[38, 100]],
  15: [
    [113, 170],
    [292, 433],
  ],
};
windows[9] = windows[8];
windows[14] = windows[13];

function isFocused(id, t) {
  const holds = windows[id] ?? [
    [72, 122],
    [206, 258],
  ];
  return holds.some(([from, to]) => t >= from && t < to);
}

function remainingPulse(id, t, focus, prior) {
  if (!focus && prior?.charge >= 35) return id === 15 && t === 433 ? 43 : 19;
  return Math.max(0, (prior?.pulse ?? 0) - 1);
}

// For example, the carrier run spends Ren's long charge at frame 433.
function pilotPath({id, pilot, frames}) {
  const points = routes[id - 1],
    path = [];
  let nozzle = 0;
  for (let t = 0; t < frames; t++) {
    const [x, y] = at(points, t);
    const [nextX] = at(points, t + 1);
    const dx = nextX - x;
    const focus = isFocused(id, t);
    if (!focus || pilot !== 1) nozzle = lerp(nozzle, clamp(dx * 0.116, -0.6, 0.6), 0.16);
    const prior = path.at(-1);
    const charge = focus ? (prior?.charge ?? 0) + 1 : 0;
    const pulse = pilot === 2 ? remainingPulse(id, t, focus, prior) : 0;
    path.push({x, y, dx, nozzle, focus, charge, pulse, pilot});
  }
  return path;
}

module.exports = {tau, clamp, soft, lerp, pilotPath};
