//! Native flight timeline and vertical sprite strip readout.
'use strict';
const fs = require('node:fs'),
  {PNG} = require('pngjs');
const {art: folder} = require('./paths.cjs');
const {pilotPath, clamp, soft, lerp, tau} = require('./motion.cjs');
const {scoreAt, defeat} = require('./scoring.cjs');
const {stages} = require('../../assets/combat/campaign/stages.json');
const {sprites} = require('../../assets/combat/manifest.json');
const art = Object.fromEntries(sprites.map((s) => [s.id, {...s}]));
const pilots = ['miki', 'jo', 'ren'];
const patterns = Object.fromEntries(
  ['enemies', 'bosses'].flatMap((file) =>
    require(`${folder}/campaign/${file}.json`).patterns.map((p) => [p.id, p]),
  ),
);
const {round, floor, sin, cos, min} = Math;
function frame(key, t) {
  const {frames, fps} = art[key];
  return (frames + (floor((t * fps) / 60) % frames)) % frames;
}
function pose(a) {
  const {id, x, y, n} = a;
  const {pivot, width, height} = art[id];
  return {left: round(x) - pivot[0], top: round(y) - pivot[1], width, height, n};
}
function ink(id) {
  const record = art[id];
  if (!record.alpha) {
    const rgba = PNG.sync.read(fs.readFileSync(spritePath(id))).data;
    record.alpha = Buffer.alloc(rgba.length / 4);
    for (let i = 0; i < record.alpha.length; i++) record.alpha[i] = rgba[i * 4 + 3];
  }
  return record.alpha;
}
function hasInk(a, x, y, minAlpha = 110) {
  const {left, top, width, height, n} = pose(a);
  const i = round(x) - left,
    j = round(y) - top;
  return (
    i >= 0 && i < width && j >= 0 && j < height && ink(a.id)[(n * height + j) * width + i] >= minAlpha
  );
}
function banked(id, t, x, y, dx) {
  const n = (32 + round(clamp(dx * 0.17, -1, 1) * 8 + 1.15 * sin(0.2 * t))) % 32;
  return {id, x, y, n};
}
function assist(cut, t, p) {
  const family = [];
  function add(k, x, y, d, fire) {
    family.push({...banked(pilots[k], t, x, y, d), fire, bearing: d * 0.03});
  }
  if ([2, 9].includes(cut.id))
    for (const side of [-1, 1]) {
      const k = (t - (cut.id === 9 ? 68 : 0) - 7 * side) / 107;
      if (k > -0.04 && k < 1.04) {
        const x = 120 + side * (86 + 7 * cos(k * tau));
        add(
          side < 0 ? 0 : cut.id === 9 ? 1 : 2,
          x,
          410 - k * 473,
          -side * 3 * sin(k * tau),
          k > 0.14 && k < 0.75,
        );
      }
    }
  if (cut.id === 11 && t < 229)
    family.push({id: 'rescue', n: t % 9, x: 129 + 23 * sin(t / 50), y: 394 - (455 * t) / 226});
  if (cut.id === 15 && t > 65) {
    const k = soft((t - 65) / 85),
      z = 1 - soft((t - defeat) / 40);
    for (const side of [-1, 1]) {
      const spread = 59 + 11 * z + 2 * sin(t / 14);
      const x = clamp(p.x + side * spread, 25, 215);
      const y = lerp(416, min(322, p.y + 31 + 5 * side * sin(t / 16)), k);
      add(side < 0 ? 0 : 1, x, y, -side * 2 * z, t >= 142 && t < 432);
    }
  }
  return family;
}
art.rescue = {id: 'rescue', kind: 'guest', width: 40, height: 40, pivot: [20, 20], frames: 9, fps: 60};

function spritePath(id) {
  return id === 'rescue'
    ? require('node:path').join(folder, '../preview/rescue-flight.png')
    : `${folder}/${id}.png`;
}

function baseline(cut) {
  return pilotPath(cut).map((p, t) => {
    const hero = {...p, ...banked(pilots[p.pilot], t, p.x / 2, p.y / 2, p.dx)};
    return {hero, guests: assist(cut, t, hero), ...scoreAt(cut, t)};
  });
}
module.exports = {art, patterns, stages, frame, pose, hasInk, baseline, pilots, spritePath};
