//! Original 150 bpm RMIDI, Fish dialogue and Audiogen one-shots at 48 kHz.
const fs = require('node:fs');
const { sounds } = require('../cues.json');
if (require('node:os').endianness() !== 'LE') throw Error('This mixer expects a little-endian host');
const sr = 48000,
  N = 6144 * 800,
  left = new Float32Array(N),
  right = new Float32Array(N),
  vL = new Float32Array(N),
  vR = new Float32Array(N),
  duck = new Float32Array(N);
const gain = (db) => Math.pow(10, db / 20),
  frames = (t) => Math.round(t * sr);
const sat = (t) => Math.min(1, Math.max(0, t)),
  smooth = (t) => {
    let n = sat(t);
    return n * n * (3 - 2 * n);
  };
// Compare the loudest 35 ms window across takes, preserving each envelope.
const samples = {};
function load(file) {
  let buf = fs.readFileSync(file);
  if (!buf.length || buf.length % 4) throw Error('Incomplete 32-bit signal: ' + file);
  return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
}
function extract(name, begin, end) {
  const b = (samples[name] ??= load('raw/' + name + '.f32'));
  const a = b.subarray(frames(begin), end === null ? b.length : frames(end));
  let peak = 0;
  for (let x = 0; x < a.length; x += 1680) {
    let sum = 0;
    for (let j = x; j < Math.min(x + 1680, a.length); j++) sum += a[j] ** 2;
    peak = Math.max(peak, Math.sqrt(sum / 1680));
  }
  if (peak < 0.003) throw Error('low sample ' + name);
  return { a, peak };
}
const takes = {
  coin: ['ui', 0.268, 0.99, -23.8],
  ok: ['ui', 1.5, 2.14, -25.6],
  click: ['ui', 2.62, 2.88, -25.2],
  jump: ['ui', 3.57, 5.58, -24],
  fan: ['fire', 0, 0.29, -33],
  twin: ['fire', 1.11, 1.54, -34.2],
  ray: ['fire', 2.35, 2.71, -35],
  charge: ['fire', 4.14, 5.55, -27.4],
  pulse: ['fire', 5.65, 7.45, -22.3],
  salvo: ['fire', 7.83, 8.4, -34.1],
  pop: ['bursts', 0, 0.32, -29],
  hit: ['bursts', 1.43, 1.78, -28.4],
  impact: ['bursts', 2, 2.42, -29.2],
  collect: ['bursts', 3.05, 3.41, -34],
  medal: ['bursts', 2.97, 3.96, -26],
  alarm: ['bursts', 4.57, 5.92, -28.2],
  finish: ['bursts', 6.38, 10, -14.3],
  sweep: ['fly', 0.16, 1.92, -26.8],
  flyby: ['fly', 2.2, 4.3, -25.1],
  crack: ['fly', 5.3, 5.69, -29.3],
  shot: ['fly', 6.76, 7.1, -31],
  heavy: ['fly', 8.09, 8.97, -24.2],
};
let bank = {};
for (let [id, [name, a, b, vol]] of Object.entries(takes)) bank[id] = { ...extract(name, a, b), vol };
// Play a one-shot at fractional speed with equal-power stereo panning.
function play(buffer, when, speed, db, pan = 0, speech = false) {
  let { a, peak } = buffer;
  let start = frames(when),
    duration = Math.floor((a.length - 1) / speed),
    detune = 1 / Math.max(0.012, peak);
  let base = detune * gain(db),
    l = Math.sqrt(1 - pan) * base,
    r = Math.sqrt(1 + pan) * base;
  let lo = speech ? vL : left,
    hi = speech ? vR : right;
  let attack = speech ? 54 : 68,
    tail = speech ? 630 : Math.min(3400, duration * 0.14);
  for (let j = 0; j < duration && j + start < N; j++) {
    let idx = start + j;
    if (idx < 0) continue;
    let pos = j * speed,
      at = Math.floor(pos),
      f = pos - at;
    let s = (a[at] * (1 - f) + a[at + 1] * f) * Math.min(1, j / attack, (duration - j) / tail);
    lo[idx] += s * l;
    hi[idx] += s * r;
  }
}
function fx(key, time, x = 240, power = 1, speed = 1) {
  let s = bank[key];
  if (!s) throw Error('sound unknown ' + key);
  play(s, time, speed, s.vol + 20 * Math.log10(power), Math.min(0.69, Math.max(-0.69, ((x - 240) / 480) * 0.93)));
}
// Keep dialogue separate so cockpit reflections duck the world only once.
let voice = [
  [0.56, 'title', 'Miki', 'Chromatic Nadir!', 1.57],
  [7.23, 'miki_select', 'Miki', 'I like a crowd.', 1.55],
  [12.37, 'launch', 'Miki', 'Wyvern, launching!', 1.8],
  [20.12, 'jo_select', 'Jo', 'Race you to the reef.', 1.77],
  [36.83, 'sides', 'Miki', 'Jo, both sides!', 1.57],
  [38.53, 'guns', 'Jo', 'Good. I’ve got two guns.', 2.01],
  [53.73, 'ren_select', 'Ren', 'I only need one gap.', 2.06],
  [58.49, 'beam', 'Ren', 'Hold that line. Firing!', 2.17],
  [74.79, 'rescue', 'Miki', 'Rescue flight is clear!', 2.07],
  [83.62, 'carrier', 'Jo', 'Carrier’s turning!\nRen, take the centre!', 2.94],
  [87.78, 'wing', 'Miki', 'We’ve got your wings.', 1.72],
  [92.17, 'now', 'Ren', 'Charging. Now!', 2.31],
  [96.52, 'home', 'Jo', 'Three up. Three home.', 2.38],
];
let captions = [];
for (let [time, key, who, words, duration] of voice) {
  let take = extract(key, 0, null);
  let centre = who === 'Jo' ? 0.08 : who === 'Miki' ? -0.08 : 0;
  let level = ['now', 'title', 'beam'].includes(key) ? -15.9 : -16.8;
  play(take, time, 1, level, centre, true);
  // One short cockpit reflection on the dry read.
  play(take, time + 0.069, 1, level - 20, -centre * 3, true);
  let end = time + take.a.length / sr - 0.13;
  for (let j = frames(time - 0.24); j < frames(end + 0.37); j++) {
    let u = j / sr;
    duck[j] = Math.max(duck[j], smooth((u - time + 0.24) / 0.21) * smooth((end + 0.37 - u) / 0.39));
  }
  captions.push([time - 0.03, time + duration, who + ': ' + words]);
}
let menus = [
  ['coin', 0.04],
  ['ok', 2.82],
  ['click', 3.34, 1.15],
  ['click', 4.39, 0.97],
  ['ok', 4.78, 1.1],
  ['click', 5.97, 1.12],
  ['medal', 6.45, 1.3],
  ['ok', 10.64, 1.25],
  ['sweep', 10.98, 0.88],
  ['jump', 13.76, 1],
  ['medal', 19.19, 1.2],
  ['flyby', 22.95, 1.09],
  ['sweep', 28.68, 1.32],
  ['sweep', 33.41, 1.5],
  ['sweep', 42.92, 1.24],
  ['sweep', 47.82, 1.31],
  ['medal', 52.76, 1.05],
  ['jump', 56.73, 1.23],
  ['sweep', 66.88, 1.04],
  ['sweep', 71.85, 1.41],
  ['sweep', 76.64, 1.6],
  ['jump', 81.2, 1.09],
  ['sweep', 86.22, 0.89],
  ['impact', 94.41, 0.62],
  ['heavy', 94.54, 0.79],
  ['coin', 96.03, 1.28],
  ['medal', 99.11, 1],
  ['ok', 100.67, 0.83],
];
for (let [name, t, rate = 1] of menus) fx(name, t, 240, 1, rate);
for (let i = 0; i < 6; i++) fx('click', 96 + i * 0.085, 240, 0.5, 1 + 0.1 * i);
// Density limits suppress repeated transients from a single burst.
let stats = {},
  last = {},
  pops = ['pop', 'hit', 'shot', 'impact', 'crack'];
for (let [i, [frame, key, x, power]] of sounds.entries()) {
  let tick = frame / 60;
  if (tick - (last[key] ?? -9) < ({ pop: 0.06, collect: 0.24, heavy: 0.25, salvo: 0.44 }[key] ?? 0.01)) continue;
  last[key] = tick;
  let pitch = 1 + Math.sin(i * 13.23) * 0.091;
  if (['fan', 'twin', 'ray'].includes(key)) pitch += 0.12;
  if (key === 'pop') key = pops[(i + frame) % pops.length];
  if (key === 'charge') pitch = tick > 90 ? 0.69 : 1.57;
  if (key === 'pulse') pitch = tick > 93 ? 1 : 1.92;
  if (key === 'finish') {
    tick -= 0.077;
    pitch = 0.89;
    fx('alarm', tick + 0.06, 240, 2.3, 0.79);
    fx('finish', tick + 0.32, 343, 0.44, 1.22);
  }
  if (key === 'flyby') tick -= 0.21;
  stats[key] = (stats[key] || 0) + 1;
  fx(key, tick, x, power, pitch);
}
for (let a of [
  [2.8, 5.81, '[Upbeat arcade music and selection chimes]'],
  [14.48, 16.67, '[Jet engines rise over rapid laser fire]'],
  [24.09, 26.89, '[Two jets sweep past]'],
  [43.38, 45.29, '[Laser bursts and impacts]'],
  [60.8, 62.55, '[Piercing beam]'],
  [81.61, 83.5, '[Engines accelerate]'],
  [90.11, 91.99, '[Gunfire and a rising hum]'],
  [94.49, 96.36, '[Reactor explodes]'],
  [99.24, 102.08, '[Victory chime. Music resolves.]'],
])
  captions.push(a);
const format = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ',');
let stamps = captions
  .sort((a, b) => a[0] - b[0])
  .map(([a, b, text], i) => {
    if (a < 0 || a > b || b > 102.4 || (i && captions[i - 1][1] > a)) throw Error('caption ' + i);
    return i + 1 + '\n' + format(a) + ' --> ' + format(b) + '\n' + text + '\n';
  });
fs.writeFileSync('chromatic-nadir.srt', stamps.join('\n'));
let score = load('home.f32'),
  mix = new Float32Array(N * 2);
if (score.length !== N * 2) throw Error('The score must span 6144 film frames');
for (let j = 0; j < N; j++) {
  let end = smooth((N - j) / frames(0.53));
  let music = gain(
    -5.3 * duck[j] -
      4.4 * smooth((j - frames(93.93)) / frames(0.18)) * smooth((frames(95.91) - j) / frames(0.41)),
  );
  let env = gain(-3.8 * duck[j]);
  for (let k = 0; k < 2; k++) {
    let world = (k ? right : left)[j],
      speech = (k ? vR : vL)[j];
    mix[2 * j + k] = end * (score[2 * j + k] * music + world * env + speech);
  }
}
if (!mix.every(Number.isFinite)) throw Error('Non-finite signal in mix');
fs.writeFileSync('mix.f32', Buffer.from(mix.buffer));
console.log(stats, stamps.length, mix.length / 96000);
