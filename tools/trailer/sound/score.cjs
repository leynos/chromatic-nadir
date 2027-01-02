//! Three Up, Three Home. Summer Edition, 64 bars @ 150 bpm.
const { track, exportScore } = require('./midi.cjs');
const keys = track('Jet glass / FM electric piano', 0, 5, 91, 41, 30);
const bass = track('Downstroke / picked bass', 1, 34, 114, 68, 6);
const sub = track('Turbine / synth bass', 2, 38, 99, 61, 2);
const pluck = track('Beacon / square lead', 3, 80, 73, 80, 15);
const lead = track('Contrail / saw lead', 4, 81, 111, 60, 37);
const brass = track('Wing / brass section', 5, 61, 88, 85, 23);
const guitar = track('Furnace / drive guitar', 6, 29, 89, 35, 18);
const pad = track('Glaciers / strings', 7, 48, 81, 77, 32);
const bell = track('Canopy / crystal', 8, 98, 74, 49, 28);
const kit = track('Power kit', 9, 16, 108, 64, 6);
const solo = track('Crosswind / alto sax', 10, 65, 97, 62, 26);
const tom = track('Pulse / synth drum', 11, 118, 85, 72, 8);
let s = 19454;
const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
const swing = (x) => (x % 2 ? 0.047 : 0);
const chord = (f, t, notes, len, v) =>
  notes.forEach((n, i) => f(t + i * 0.027, n, len - i * 0.03, v - 3 * i + 3));
const changes = {
  B: [35, 54, 57, 61, 62, 66],
  E: [40, 55, 59, 62, 66, 71],
  G: [31, 54, 57, 59, 62, 66],
  A: [33, 55, 59, 61, 64, 66],
  D: [38, 54, 57, 61, 64, 69],
  F: [30, 53, 58, 61, 64, 67],
  C: [36, 55, 59, 62, 64, 69],
  Fs: [30, 52, 57, 61, 64, 69],
  Bb: [34, 53, 57, 60, 62, 65],
  Em: [40, 55, 59, 61, 64, 67],
  H: [37, 52, 55, 59, 62, 64],
  As: [33, 55, 57, 62, 64, 69],
  Am: [33, 55, 60, 64, 67, 71],
  Bs: [35, 54, 59, 62, 64, 69],
  Db: [37, 53, 56, 60, 63, 65],
  Ds: [38, 55, 57, 62, 64, 69],
};
const harmony =
  'D G E F | G A Fs B E A D F | Bb C D G A F | B A G E H F | G A Fs B E A D As F | E C B F E C G A F | Bb C D B G A D As F | B E F B G F Bs B F | G A D D'
    .split(/\s+/)
    .filter((a) => a !== '|');
if (harmony.length !== 64) throw Error(harmony.length);
const marks = new Set([
  0, 2, 4, 7, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51, 54, 56, 58, 60, 62,
]);
const drumsFill = [3, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35, 38, 41, 44, 47, 50, 53, 55, 57, 59, 61];
function rhythm(bar, o) {
  let fill = drumsFill.includes(bar);
  let rock = bar >= 51 && bar < 60,
    dnb = (bar >= 15 && bar <= 32) || (bar >= 39 && bar < 51);
  let build = [3, 8, 35, 53, 57].includes(bar);
  let cut = bar === 59 ? 7 : bar === 61 ? 10 : 16;
  if (marks.has(bar)) kit(o, bar % 2 ? 49 : 57, 6, bar === 0 ? 98 : 112);
  if ([0, 1, 33, 34, 51, 62, 63].includes(bar)) {
    kit(o, 36, 1, 105);
    if (bar === 63) return;
    for (let j of [2, 6, 10, 14]) kit(o + j, 42, 0.48, 59 - rnd() * 12);
    if (bar !== 0) {
      kit(o + 8, 38, 1, 94);
      kit(o + 11, 36, 1, 88);
    }
    if (bar === 34) for (let i = 12; i <= 15; i++) kit(o + i, 38, 0.6, 54 + 13 * (i - 12));
    return;
  }
  let kicks = rock
    ? [0, 2, 6, 8, 10, 11, 14]
    : dnb
      ? bar % 2
        ? [0, 3, 7, 10, 14]
        : [0, 6, 9, 10]
      : [0, 3, 6, 8, 11, 14];
  if (bar === 58) kicks = [0, 3, 6, 9, 12, 14];
  for (let j of kicks)
    if (j < cut && !(fill && j >= 11)) kit(o + j + swing(j), 36, 1, (j % 4 === 0 ? 124 : 108) - rnd() * 6);
  if (bar === 59) {
    kit(o + 3, 38, 1, 121);
    kit(o + 6, 49, 8, 108);
    return;
  }
  for (let j of [4, 12]) if (j < cut && !(fill && j > 10)) kit(o + j + 0.045, 38, 1, 117 + rnd() * 8);
  if (dnb)
    for (let j of [3, 7, 9, 15])
      if (rnd() > 0.36 && !(fill && j > 9)) kit(o + j + 0.05, 38, 0.41, 44 + rnd() * 21);
  for (let j = 0; j < cut; j += dnb ? 1 : 2) {
    if ((fill && j >= 12) || (bar === 58 && j % 3)) continue;
    let ride = (bar >= 27 && bar < 33) || (bar >= 45 && bar <= 50) || (bar >= 54 && bar <= 58);
    let open = j === (bar % 2 ? 6 : 14);
    kit(
      o + j + swing(j),
      open ? 46 : ride && j % 2 === 0 ? 51 : 42,
      open ? 1.4 : 0.59,
      (j % 2 === 1 ? 47 : j % 4 === 2 ? 91 : 78) - rnd() * 14,
    );
  }
  if (fill)
    for (let [j, n, v] of build
      ? [
          [8, 38, 73],
          [9, 38, 83],
          [10, 38, 92],
          [11, 38, 104],
          [12, 50, 116],
          [13, 47, 110],
          [13.5, 45, 97],
          [14, 43, 108],
          [15, 41, 118],
        ]
      : bar % 2
        ? [
            [11, 38, 87],
            [12, 38, 123],
            [13.5, 38, 89],
            [14, 45, 109],
            [15, 43, 116],
          ]
        : [
            [10, 50, 107],
            [11, 48, 87],
            [12, 38, 116],
            [14, 38, 86],
            [14.5, 38, 94],
            [15, 38, 110],
          ]) {
      if (j < cut) {
        kit(o + j, n, 0.44, v);
        if (n !== 38) tom(o + j, n + 7, 0.9, v * 0.73);
      }
    }
  if (!fill && bar > 8 && bar % 4 === 1)
    for (let [i, n] of [
      [3, 56],
      [11, 54],
      [14, 56],
    ])
      kit(o + i, n, 0.51, 74);
}
function backing(bar, o) {
  const [root, ...tones] = changes[harmony[bar]],
    next = changes[harmony[(bar + 1) % 64]][0];
  const mellow = bar < 2 || bar === 33 || bar === 34 || bar === 51 || bar >= 62;
  const heavy = (bar >= 18 && bar <= 23) || (bar >= 36 && bar <= 38) || (bar >= 51 && bar < 60);
  const cut = bar === 59 ? 7 : bar === 61 ? 10 : 16;
  const jumps = bar % 2 === 0 ? [0, 3, 6, 8, 10, 11, 14] : [0, 2, 3, 6, 8, 11, 14, 15];
  const turn = next <= root ? next + 1 : next - 1;
  if (mellow) {
    chord(keys, o, tones, bar === 62 ? 12 : 14, 99);
    chord(pad, o, tones.slice(1), 14, 66);
    bass(o, root, 7, 100);
    sub(o, root, 10, 92);
    if (bar !== 63) {
      for (let j = 0; j < 8; j++) bell(o + j * 2, [...tones, ...[...tones].reverse()][j] + 12, 1.65, 76 - j * 3);
      bass(o + 11, root + 12, 2.7, 92);
      bass(o + 14, turn, 1.5, 84);
    }
    return;
  }
  let walk = bar === 58 || bar === 59 ? [0, 3, 6, 9, 12, 14] : jumps;
  for (let [idx, j] of walk.entries()) {
    if (j >= cut) continue;
    let k =
      j === 15
        ? turn
        : j === 6 || j === 11
          ? root + 12
          : j === 2 || j === 10
            ? root + 7
            : j === 14 && bar % 2
              ? root + 10
              : root;
    let len = (walk[idx + 1] ?? 16) - j;
    bass(o + j + swing(j), k, len * (j % 4 ? 0.65 : 0.9), j % 4 ? 94 + rnd() * 13 : 117);
    if (k === root || (heavy && j === 6)) sub(o + j, root, Math.min(len, cut - j) * 0.85, j % 4 ? 87 : 103);
  }
  if (heavy) {
    for (let j of walk)
      if (j < cut && j !== 11 && j !== 15)
        chord(guitar, o + j, [root + 12, root + 19], j === 0 ? 1.84 : 0.88, j % 4 ? 86 : 103);
    if (bar % 2 === 0 || bar >= 54) chord(pad, o, tones.slice(1, 4), cut - 0.35, 73);
  }
  for (let [j, len] of bar % 2
    ? [
        [0, 2.5],
        [6, 1.5],
        [10, 1.4],
        [13, 2.1],
      ]
    : [
        [0, 1.5],
        [3, 2.1],
        [7, 2.1],
        [12, 1.7],
      ]) {
    if (j >= cut) continue;
    chord(keys, o + j + swing(j), tones.slice(0, 4), len, heavy ? 71 : 91 + rnd() * 6);
  }
  if ([2, 3, 7, 9, 11, 14, 17, 19, 23, 28, 31, 36, 38, 41, 44, 48, 53, 54, 58, 59, 60, 61].includes(bar)) {
    for (let j of bar === 58 || bar === 59 ? [0, 3, 6, 9, 12, 14] : [0, 3, 10])
      if (j < cut) chord(brass, o + j, tones.slice(1, 4), j === 0 ? 1.8 : 1.07, 89);
  }
  for (let j of [0, 2, 4, 6, 8, 10, 12, 14]) {
    if (j >= cut) continue;
    let i = ([0, 2, 1, 4, 3, 2, 4, 2][j / 2] + (bar % 2)) % 5;
    let k = tones[i] + 12;
    pluck(o + j + swing(j), k, 0.68, bar < 4 || (bar >= 35 && bar < 39) ? 74 : 56);
    if (j < 12 && (bar < 12 || (bar >= 42 && bar <= 52))) bell(o + j + 3, k, 0.83, 46);
  }
}
for (let i = 0; i < 64; i++) {
  rhythm(i, 16 * i);
  backing(i, 16 * i);
}
// The call starts with a leap to the ninth. The answering line drops into the lower horn.
const verse = [
  '71:3 74:3 81:2 78:3 -:1 76:2 74:2',
  '73:4 76:2 81:3 83:2 76:1 73:2 71:2',
  '69:3 -:1 73:2 76:3 73:2 69:1 68:2 69:2',
  '71:6 -:1 66:2 71:2 73:1 74:2 78:2',
  '79:3 78:2 76:1 71:4 -:1 74:2 76:1 79:2',
  '81:4 73:2 71:2 69:3 73:2 76:2 -:1',
  '78:3 81:1 85:4 83:3 81:1 78:2 76:2',
  '73:5 -:1 70:3 73:2 76:1 79:2 78:2',
];
const hook = [
  '83:3 81:1 78:4 -:1 74:2 78:2 81:1 83:2',
  '85:5 83:1 81:2 76:3 78:2 76:1 73:2',
  '76:2 78:4 69:2 -:1 73:2 76:1 78:2 81:2',
  '83:6 78:1 76:1 74:3 73:2 71:3',
  '71:2 76:2 79:3 78:1 76:2 74:2 71:3 74:1',
  '73:3 76:1 81:5 80:1 81:2 83:2 85:2',
  '86:4 81:2 78:1 76:1 78:3 74:3 73:2',
  '69:4 71:3 73:1 74:6 -:2',
];
function phrase(start, lines, f = lead, shift = 0, volume = 94, second = false) {
  for (let [i, line] of lines.entries()) {
    let j = 0;
    for (let item of line.split(' ')) {
      let [key, len] = item.split(':');
      len = Number(len);
      let n = Number(key) + shift,
        at = 16 * (start + i) + j;
      if (key !== '-') {
        if (len >= 4 && f === lead) {
          f.bend(at, -0.37);
          f.bend(at + 0.24, -0.12);
          f.bend(at + 0.47, 0);
          f.cc(at + 1.4, 1, 21);
          f.cc(at + len - 0.22, 1, 0);
        }
        f(at, n, len * (len < 3 ? 0.83 : 0.93), volume + (j % 4 === 0 ? 9 : 1) - rnd() * 5);
        if (second && len >= 2) solo(at + 0.08, n - 12, len * 0.87, 86);
        if (f === lead && len >= 3 && at < 991) bell(at + 3, n, Math.min(2.6, len * 0.72), 49);
      }
      j += len;
    }
    if (j !== 16) throw Error('bar ' + (start + i) + ' has ' + j);
  }
}
phrase(
  0,
  [
    '-:9 69:1 73:2 74:3 78:1',
    '81:4 83:4 -:2 78:2 74:2 71:2',
    '76:5 -:1 79:2 78:3 76:1 74:2 71:2',
    '73:3 70:1 66:4 -:2 66:2 69:2 70:2',
  ],
  lead,
  0,
  87,
);
phrase(4, verse);
phrase(
  12,
  [
    '-:3 65:3 69:2 72:3 74:1 77:3 76:1',
    '74:4 72:2 67:3 71:1 72:3 76:3',
    '78:6 76:2 74:3 69:1 66:4',
    ...verse.slice(0, 2),
    '70:4 73:3 76:1 79:4 -:2 78:2',
  ],
  solo,
  0,
  107,
);
phrase(
  18,
  [
    '71:4 66:2 69:2 71:3 74:3 78:2',
    '76:3 -:1 69:2 73:2 71:4 69:4',
    '67:2 71:2 74:3 -:1 78:4 76:2 74:2',
    '76:6 -:1 71:1 67:4 66:2 64:2',
    '64:3 67:3 71:2 74:4 -:1 71:2 67:1',
    '70:6 73:2 76:3 79:1 78:2 82:2',
  ],
  lead,
  0,
  95,
);
phrase(24, hook, lead, 0, 99, true);
phrase(32, ['82:4 78:2 73:2 70:3 66:3 -:2']);
phrase(33, ['-:8 71:4 74:4', '76:6 74:1 71:1 67:4 64:4', '66:6 69:2 71:6 -:2'], keys, 0, 110);
phrase(
  36,
  [
    '70:3 73:3 76:2 79:3 78:3 76:2',
    '74:6 71:2 67:3 66:2 64:3',
    '67:3 72:2 76:1 79:4 76:2 74:2 71:2',
    ...hook.slice(0, 2),
    '82:5 -:1 78:3 76:3 73:2 70:2',
  ],
  lead,
  0,
  97,
);
phrase(
  42,
  [
    '70:3 74:3 77:2 -:1 81:3 79:2 77:2',
    '76:5 72:1 67:2 71:2 72:3 74:1 76:2',
    '78:6 81:2 78:4 74:2 73:2',
    '71:5 74:1 78:2 81:4 78:2 74:2',
  ],
  solo,
  0,
  106,
);
phrase(46, [...hook.slice(0, 2), ...hook.slice(6), '70:5 73:2 76:3 78:2 82:2 85:2'], lead, 0, 98, true);
phrase(
  51,
  [
    '83:8 -:4 74:2 71:2',
    '76:4 79:3 83:1 86:6 83:2',
    '82:3 78:3 73:2 70:4 73:2 76:2',
    '78:3 83:3 86:2 85:3 83:3 81:2',
    '79:5 78:1 74:2 71:3 74:2 78:1 81:2',
    '82:4 85:2 88:2 85:3 82:2 78:3',
    '83:4 78:2 76:2 74:4 71:4',
    '71:3 74:3 78:3 83:3 86:2 90:2',
    '88:3 85:3 82:4 -:6',
  ],
  lead,
  0,
  99,
  true,
);
phrase(
  60,
  [...hook.slice(0, 1), '85:4 83:2 81:4 -:6', '78:3 74:3 81:4 83:2 85:4', '86:9 -:7'],
  lead,
  0,
  95,
  true,
);

const [output, originalBank, ...extra] = process.argv.slice(2);
if (!output || extra.length) throw Error('Usage: node score.cjs OUTPUT_DIR [MuseScore_General.sf2]');
exportScore(output, originalBank);
