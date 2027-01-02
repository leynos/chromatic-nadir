//! Camera paths for the Summer Edition. The edit owns stage IDs and shot lengths.
'use strict';

const {entries} = require('../timeline.cjs');

// First and last x, first and last y, initial scenery tick, optional easing.
// Coordinates refer to the top left of the 480 × 720 film frame.
const shots = [
  [176, 110, 4440, 3540, 150],
  [99, 174, 2940, 2140, 538],
  [110, 164, 1430, 0, 1813, 'train'],
  [213, 119, 6630, 5700, 806],
  [14, 189, 1014, 0, 128, 'finish'],
  [235, 147, 3570, 2650, 79],
  [199, 212, 896, 0, 58, 'finish'],
  [175, 264, 1010, 88, 243],
  [182, 111, 5330, 3810, 45],
  [273, 146, 5200, 4230, 74],
  [54, 112, 7390, 6540, 189],
  [60, 211, 3860, 2970, 22],
  [135, 117, 7910, 7350, 80],
  [14, 174, 4160, 3540, 262],
  [62, 158, 1624, 275, 474, 'boss'],
];

/** Slow the approach to a landmark and settle early for the carrier. */
function advance(t, easing) {
  if (easing === 'finish') return 1 - (1 - t) ** 1.24;
  if (easing === 'train') return 1 - (1 - t) ** 1.15;
  if (easing === 'boss') return 1 - (1 - Math.min(1, t * 1.18)) ** 2.28;
  return t;
}

/** Produce absolute integer samples. For example, track(entries[0]) starts at "176 4440 150". */
function track({id, frames}) {
  const [x0, x1, y0, y1, tick, easing] = shots[id - 1];
  return Array.from({length: frames}, (_, frame) => {
    const t = frame / (frames - 1);
    const pan = easing === 'boss' ? Math.min(1, t * 2.55) : t;
    const x = x0 + (x1 - x0) * pan * pan * (3 - 2 * pan);
    const y = y0 + (y1 - y0) * advance(t, easing);
    return [Math.round(x), Math.round(y), tick + frame].join(' ');
  }).join('\n');
}

/** Select each camera once in edit order. For example, select(['15']) gives the carrier shot. */
function select(args) {
  const ids = new Set(args);
  if (ids.size === 0) return entries;
  const selected = entries.filter(shot => ids.has(String(shot.id)));
  if (selected.length !== ids.size) throw new Error('expected camera numbers 1 through ' + entries.length);
  return selected;
}

module.exports = {select, track};
