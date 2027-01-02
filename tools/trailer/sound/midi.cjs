//! Type 1 MIDI score. One unit is a semiquaver and every bar is 96 film frames.
const fs = require('node:fs'),
  { bank, rmid, session } = require('./bank.cjs');
const { join } = require('node:path');
const word = (x) => [x >> 8, x & 255],
  long = (x) => [...word(x >> 16), ...word(x & 65535)];
function vlq(n) {
  let b = [n & 127];
  while ((n >>= 7)) b.unshift(128 | (n & 127));
  return b;
}
function meta(k, t) {
  let bytes = [...Buffer.from(t)];
  return [255, k, ...vlq(bytes.length), ...bytes];
}
function block(s, bytes) {
  return Buffer.from([...Buffer.from(s), ...long(bytes.length), ...bytes]);
}
let tracks = [],
  used = new Set(),
  length = 64 * 16;
function add(events, tick, m, priority = 5) {
  events.push({ tick: Math.round(tick * 120), m, priority });
}
const musical = (ch, note, velo) => [144 + ch, note, Math.min(127, Math.max(1, Math.round(velo)))];
const leader = [];
tracks.push(leader);
add(leader, 0, meta(3, 'Three Up, Three Home'));
add(leader, 0, [255, 81, 3, 6, 26, 128]); // 400,000 microseconds per beat
add(leader, 0, [255, 88, 4, 4, 2, 24, 8]);
add(leader, 0, [255, 89, 2, 2, 0]);
for (let [bar, label] of [
  [0, 'Summer Edition'],
  [4, 'Miki'],
  [9, 'Pivot'],
  [12, 'Jo'],
  [18, 'Ore'],
  [24, 'Formula'],
  [30, 'Castle'],
  [33, 'Ren'],
  [39, 'Crosswinds'],
  [45, 'Rescue'],
  [51, 'Ice'],
  [54, 'Carrier'],
  [60, 'Clear'],
  [62, 'Home'],
])
  add(leader, bar * 16, meta(6, label));
function track(name, ch, patch, volume, pan, space = 19) {
  let list = [];
  used.add((ch === 9 ? 128 : 0) * 128 + patch);
  tracks.push(list);
  add(list, 0, meta(3, name), 0);
  add(list, 0, [192 + ch, patch], 1);
  for (let [type, val] of [
    [7, volume],
    [10, pan],
    [91, space],
    [93, 0],
    [11, 122],
  ])
    add(list, 0, [176 + ch, type, val], 2);
  const note = (at, key, len, v = 100) => {
    if (at >= length || at < 0 || key < 1 || key > 127 || isNaN(key + v + len + at) || len <= 0)
      throw Error([name, at, key, len, v]);
    add(list, at, musical(ch, key, v), 6);
    add(list, Math.min(length, at + len), [128 + ch, key, 40], 4);
  };
  note.cc = (at, id, val) => add(list, at, [176 + ch, id, Math.round(val)], 3);
  note.bend = (at, semitones) => {
    let val = Math.round(8192 + 4095 * semitones);
    add(list, at, [224 + ch, val & 127, val >> 7], 3);
  };
  return note;
}
function serialize(entries) {
  let result = [],
    now = 0;
  for (let { tick, m } of entries.toSorted((a, b) => a.tick - b.tick || a.priority - b.priority)) {
    if (tick > length * 120) throw Error('past end ' + tick);
    result.push(...vlq(tick - now), ...m);
    now = tick;
  }
  return block('MTrk', result.concat(vlq(length * 120 - now), [255, 47, 0]));
}
// For example, exportScore("target/take") writes the edit and a playable bank.
function exportScore(output, originalBank) {
  const midi = Buffer.concat([
    block('MThd', [...word(1), ...word(tracks.length), ...word(480)]),
    ...tracks.map(serialize),
  ]);

  const sf = originalBank
    ? bank(fs.readFileSync(originalBank), used)
    : session(fs.readFileSync(join(__dirname, '../../../assets/preview/three-up-three-home.rmi')));
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(join(output, 'three-up-three-home.mid'), midi);
  fs.writeFileSync(join(output, 'three-up-three-home.rmi'), rmid(midi, sf));
  console.log('MIDI', midi.length, tracks.length, 'tracks');
}
module.exports = { track, exportScore };
