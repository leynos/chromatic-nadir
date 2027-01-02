//! The magazine is 1280 × 720 at reading size, with each arcade pixel doubled.
'use strict';
const {art, frame, pilots} = require('./flight.cjs');
const {clamp, tau} = require('./motion.cjs');
const {C, box, ring, label, createCanvas, show, moving, actor, fresh} = require('./ink.cjs');
const {debris, glint, star, engine, disk} = require('./fire.cjs');
const {atan2, sin, cos, round, PI} = Math;
const fs = require('node:fs');
const field = createCanvas(480, 720),
  pixels = field.getContext('2d'),
  bitmap = pixels.createImageData(480, 720);
const fieldBytes = Buffer.from(bitmap.data.buffer, bitmap.data.byteOffset, bitmap.data.byteLength);
const cockpit = fresh(240, 360);
function scoreCells(g, D, x, y, value, size) {
  const s = Math.round(value).toString().padStart(8, 0);
  if (s.length > 8) throw Error('score overflow');
  for (const [i, c] of [...s].entries())
    g.drawImage(D.digits, 128 * Number(c), 0, 128, 128, x + 1.09 * i * size, y, size, size);
}
function margins(g, D, cut, s, hi) {
  const {pilot, stage} = cut,
    {score, hero: p, chain, cool, enemy} = s;
  g.drawImage(D[`left${pilot}`], 0, 0, 400, 720);
  g.drawImage(D[`right${stage}`], 880, 0, 400, 720);
  scoreCells(g, D, 36, 96, score, 37);
  label(g, Math.max(hi, score).toString().padStart(8, 0), 356, 181, 32, C.ind, 'right', 'Poppins', 198);
  lifeIcons(g, D, pilot);
  const level = p.focus
    ? pilot === 2
      ? 'CHARGE'
      : pilot === 1
        ? 'LOCK'
        : 'FOCUS'
    : p.pulse
      ? 'PULSE'
      : null;
  if (level) {
    box(g, 230, 648, 126, 36, C.teal, 18);
    label(g, level, 293, 673, 19, C.white, 'center');
  }
  const hue = chain < 15 ? C.ind : chain < 22 ? C.plum : C.red;
  label(g, `× ${chain}`, 922, 596, 83, hue);
  for (let j = 0; j < 12; j++)
    box(g, 926 + j * 26, 624, 21, 34, cool * 12 > 75 * j ? C.teal : '#DDD9CC', 5);
  const boss = enemy.find((e) => e.final);
  if (boss && boss.y > 0) {
    label(g, 'CORE', 924, 449, 19, C.red);
    box(g, 990, 435, 243, 13, '#ddd9cc', 4);
    box(g, 990, 435, 243 * clamp((s.hp ?? 0) / 410), 13, C.red, 4);
  }
}
function lifeIcons(g, D, pilot) {
  const id = pilots[pilot];
  g.save();
  g.imageSmoothingEnabled = false;
  // Leave room for all three silhouettes inside the printed margin.
  g.scale(0.75, 0.75);
  for (let j = 0; j < 3; j++) show(g, D, {id, n: 0, x: (173 + 40 * j) / 0.75, y: 511 / 0.75});
  g.restore();
}
function terrain(g, fd, t) {
  let offset = 0;
  while (offset < fieldBytes.length) {
    const count = fs.readSync(
      fd,
      fieldBytes,
      offset,
      fieldBytes.length - offset,
      t * fieldBytes.length + offset,
    );
    if (!count) throw Error(`Scenery ended early on frame ${t}`);
    offset += count;
  }
  pixels.putImageData(bitmap, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(field, 0, 0, 480, 720);
  box(g, 0, 0, 480, 720, '#0d12374b');
}
function aircrew(g, D, p) {
  actor(g, D, p);
  if (p.id === 'rescue') {
    for (const k of [-1, 1]) {
      ring(g, p.x, p.y, 24, '#60ffdd', 1, k < 0 ? 0.3 * PI : 1.3 * PI, PI * 0.4);
    }
  }
}
function ordnance(g, D, s) {
  const {hero: p, t, shots} = s;
  if (p.id === 'jo')
    for (const d of [-1, 1]) {
      const x = round(p.x) + d * 10,
        y = round(p.y) - 5;
      g.save();
      g.translate(x, y);
      g.rotate(p.nozzle + d * 0.086);
      box(g, -2, -8, 4, 10, C.night);
      box(g, -1, -7, 2, 6, C.gold);
      box(g, 0, -7, 1, 4, C.white);
      if (t % 4 < 2) star(g, 0, -8, C.ice, 3);
      g.restore();
    }
  for (const b of shots) moving(g, D, b.id, t - b.t, b.x, b.y, b.a);
  if (s.beam) laser(g, D, p, t);
  if (p.focus) moving(g, D, 'focus', t, p.x, p.y);
}
function laser(g, D, p, t) {
  const id = p.pulse ? 'pulse' : 'beam';
  const [sx, sy, w, h] = art[id].repeat;
  const n = frame(id, t),
    x = round(p.x),
    y = round(p.y) - 18;
  const dy = n * art[id].height + sy;
  for (let j = y; j >= 0; j -= h) g.drawImage(D[id].sheet, sx, dy, w, h, x - w / 2, j - h, w, h);
  const k = clamp(p.charge / 45);
  if (p.focus) {
    ring(g, p.x, p.y, 20, C.night, 2);
    ring(g, p.x, p.y, 20, C.gold, 1.2, -PI / 2, tau * k);
    for (let i = 0; i < 10; i++) {
      const a = t * 0.04 + i * 2.39,
        d = 23 * (1 - (((t % 26) + i * 7) % 26) / 26);
      disk(g, x + cos(a) * d, y + sin(a) * d, 0.67 + k, C.ice);
    }
  }
  glint(g, x, y, 12 + k * 10, '#22fafa', p.pulse ? 0.85 : 0.56);
  moving(g, D, 'corona', t, x, y);
}
function hostile(g, D, s) {
  for (const b of s.ammo) {
    const n = (32 + round((atan2(b.vx, b.vy) * 32) / tau)) % 32;
    if (b.dart && n) show(g, D, {id: 'compass', n, x: b.x, y: b.y});
    else moving(g, D, b.dart ? 'dart' : 'round', s.t - b.t, b.x, b.y);
  }
}
function fieldLayer(g, D, s) {
  g.clearRect(0, 0, 240, 360);
  for (const a of s.enemy) {
    actor(g, D, a);
    engine(g, a);
  }
  debris(g, s);
  for (const a of s.guests) aircrew(g, D, a);
  aircrew(g, D, s.hero);
  ordnance(g, D, s);
  hostile(g, D, s);
  moving(g, D, 'core', s.t, s.hero.x, s.hero.y);
}
function legends(g, cut, s) {
  for (const a of s.guests)
    if (a.id === 'rescue' && a.y >= 2 && a.y <= 320)
      label(g, 'RESCUE', 2 * a.x, 2 * a.y + 65, 14, C.white, 'center', 'Transit', 70, C.night);
  if (cut.id === 11 && s.t >= 196 && s.t < 255) {
    g.globalAlpha = clamp((255 - s.t) / 14);
    label(
      g,
      'RESCUE  +50,000',
      240,
      379 - (s.t - 196) * 0.27,
      23,
      C.gold,
      'center',
      'Poppins',
      225,
      C.night,
    );
    g.globalAlpha = 1;
  }
  if (cut.id === 15 && s.t >= 459 && s.t < 500) {
    g.globalAlpha = clamp((500 - s.t) / 12);
    label(g, '+1,300,000', 240, 183 - (s.t - 459) * 0.5, 26, C.gold, 'center', 'Poppins', 192, C.night);
    g.globalAlpha = 1;
  }
}
function play(g, D, cut, s, fd) {
  margins(g, D, cut, s, 2468000);
  g.save();
  g.translate(400, 0);
  g.beginPath();
  g.rect(0, 0, 480, 720);
  g.clip();
  terrain(g, fd, s.t);
  fieldLayer(cockpit.g, D, s);
  g.drawImage(cockpit.cv, 0, 0, 480, 720);
  g.imageSmoothingEnabled = true;
  legends(g, cut, s);
  g.restore();
}
module.exports = {play, scoreCells};
