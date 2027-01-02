//! Animate the cover, contents, flying pages, score tally and closing credits.
'use strict';
const {sin, cos} = Math;
const {tau, clamp, soft, lerp} = require('./motion.cjs');
const {C, dot, ring, box, poly, image} = require('./ink.cjs');
const {scoreCells} = require('./play.cjs');
const {result} = require('./scoring.cjs');
function sheet(g, name, x = 0, y = 0, w = 1280, h = 720, dx = 0, dy = 0) {
  if (w > 0 && h > 0) g.drawImage(name, 2 * x, 2 * y, 2 * w, 2 * h, x + dx, y + dy, w, h);
}
function entrance(g, art, x, y, w, h, pos, dx = 0, dy = 38, c = C.paper) {
  const a = soft(pos);
  if (a === 1) return;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  box(g, x, y, w, h, c);
  g.globalAlpha = a;
  sheet(g, art, x, y, w, h, dx * (1 - a), dy * (1 - a));
  g.restore();
}
function blink(g, x, y, r, t, c) {
  const q = clamp(t / 24);
  if (q >= 1 || q <= 0) return;
  g.save();
  g.globalAlpha = 0.88 * (1 - q);
  ring(g, x, y, r + q * 15, c, 4 - q * 3);
  g.restore();
}
function page(g, D, file, t, n) {
  const plate = D[file];
  sheet(g, plate);
  if (file === 'intro') {
    // The bare cover photograph leads into a 200 / 2200 / 200 ms panel.
    sheet(g, D.sky);
    const dx = -746 * (1 - Math.min(soft((t - 36) / 12), soft((n - t) / 12)));
    if (dx > -745) {
      g.save();
      g.translate(dx, 0);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(573, 0);
      g.quadraticCurveTo(737, 0, 737, 164);
      g.lineTo(737, 527);
      g.quadraticCurveTo(737, 575, 689, 575);
      g.lineTo(0, 575);
      g.closePath();
      g.clip();
      sheet(g, plate);
      g.restore();
      g.save();
      g.translate(dx, 0);
      g.beginPath();
      g.roundRect(46, 625, 234, 54, 27);
      g.clip();
      sheet(g, plate);
      g.restore();
    }
  } else if (file === 'cover') {
    entrance(g, plate, 22, 105, 747, 249, t / 20, -113, 0);
    entrance(g, plate, 38, 350, 741, 60, (t - 7) / 18, -80, 0);
    entrance(g, plate, 36, 408, 612, 74, (t - 12) / 18, -90, 0);
    entrance(g, plate, 28, 493, 643, 124, (t - 19) / 19, 0, 46);
    if (t > 38) {
      const active = t >= 168,
        k = active ? 0.96 : 1 + 0.022 * sin((t * tau) / 48);
      box(g, 36, 509, 434, 97, C.paper);
      image(g, active ? D.selected : D.press, 253.5, 557.5, k);
      for (let i = 0; i < 3; i++) {
        const d = active ? 1 : clamp(0.5 + 0.5 * cos(t * 0.13 - i));
        dot(g, 494 + 19 * 2.85 * i, 558, 21, C.paper);
        dot(g, 494 + 19 * 2.85 * i, 558, 14 + d * 5, active ? C.teal : C.red);
      }
    }
  } else if (file === 'index') {
    entrance(g, plate, 30, 193, 700, 158, t / 12, -95, 0);
    for (let i = 0; i < 5; i++) entrance(g, plate, 29, 357 + i * 54, 702, 54, (t - i * 2) / 14, 43, 0);
    blink(g, 872, 671, 17, t - 70, C.red);
  } else if (file === 'roster') {
    for (let i = 0; i < 3; i++) {
      const x = 47 + i * 267;
      entrance(g, plate, x, 120, 258, 516, (t - 2 * i) / 13, 0, 40);
    }
    blink(g, 872, 671, 17, t - 68, C.red);
  } else if (file.startsWith('card')) {
    // Corresponding photographs and bylines stay fixed while the ratings fill.
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 5; j++) {
        if (t < 18 + 3 * j + i * 4) box(g, 1019 + j * 44, 487 + i * 56, 41, 27, C.paper, 3);
      }
    blink(g, 872, 671, 17, t - (n - 34), C.red);
  } else if (file === 'clear') {
    const k = clamp(t / 36);
    const total = result.score + Math.round((result.total - result.score) * (1 - (1 - k) ** 2));
    scoreCells(g, D, 786, 484, total, 49);
    if (t >= 36 && t < 55) {
      g.save();
      g.globalAlpha = clamp((55 - t) / 19);
      g.beginPath();
      g.roundRect(777, 475, 436, 67, 13);
      g.strokeStyle = C.teal;
      g.lineWidth = 3;
      g.stroke();
      g.restore();
    }
  } else if (file === 'end') {
    for (let i = 0; i < 3; i++) entrance(g, plate, 778, 20 + 227 * i, 493, 226, (t - 4 * i) / 16, 75, 0);
    if (t > n - 16) {
      g.globalAlpha = soft((t - n + 16) / 15);
      box(g, 0, 0, 1280, 720, C.night);
      g.globalAlpha = 1;
    }
  }
}
function turn(g, u, prior) {
  const x = lerp(-251, 1499, u);
  g.save();
  g.beginPath();
  g.moveTo(x + 175, 0);
  g.lineTo(1280, 0);
  g.lineTo(1280, 720);
  g.lineTo(x - 116, 720);
  g.closePath();
  g.clip();
  prior();
  g.restore();
  function strip(offset, w, color) {
    const a = x + 175 + offset,
      b = x - 116 + offset;
    poly(g, [a, -1, a + w, -1, b + w, 721, b, 721], color);
  }
  strip(-56, 104, C.paper);
  strip(-50, 5, C.lime);
  strip(-38, 39, C.teal);
  strip(-1, 43, C.ind);
}
module.exports = {page, turn};
