//! Edit points use 96-frame bars at 150 beats/minute and four beats per bar.
'use strict';

const FRAMES = 6144;
const FPS = 60;
const BAR = 96;
const flights = [9, 15, 18, 21, 24, 27, 30, 36, 39, 42, 45, 48, 51, 52.5, 54];
const pilots = [0, 1, 1, 0, 1, 0, 0, 2, 2, 1, 0, 2, 2];
const sheets = [
  [0, 'cover'],
  [2, 'index'],
  [3, 'roster'],
  [4, 'card0'],
  [7, 'intro'],
  [12, 'card1'],
  [33, 'card2'],
  [60, 'clear'],
  [62, 'end'],
];

// The two approach shots and the last engagement all fly over stage 13.
function scene(bar, index) {
  const stage = Math.min(pilots.length, index + 1);
  return {id: index + 1, start: bar * BAR, stage, pilot: pilots[stage - 1]};
}

const pages = sheets.map(([bar, file]) => ({file, start: bar * BAR}));
const order = [...flights.map(scene), ...pages].sort((a, b) => a.start - b.start);

// Cut indices start at zero. Camera identifiers start at one. For example,
// timeline[5] and entries[0] refer to the same 288 frames of Automated Farms.
const timeline = order.map((cut, i) => ({
  ...cut,
  frames: (order[i + 1]?.start ?? FRAMES) - cut.start,
}));
const entries = timeline.filter((cut) => cut.id);

module.exports = {timeline, entries, FRAMES, FPS};
