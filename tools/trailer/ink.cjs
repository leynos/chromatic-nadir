//! Summer Edition paper art and native-cell flight graphics.
'use strict';
const {createCanvas, loadImage, GlobalFonts} = require('@napi-rs/canvas');
const {paper} = require('./paper.cjs');
const {art, stages, frame, pose, spritePath} = require('./flight.cjs');
const C = {
  paper: '#FAF7ED',
  ink: '#191A32',
  teal: '#007572',
  ind: '#262781',
  red: '#CC201F',
  blue: '#1855A0',
  plum: '#7C316F',
  pink: '#BA286E',
  lime: '#A6C62C',
  sun: '#F6AB22',
  white: '#FFFFFF',
  night: '#101630',
  ice: '#9AFAFF',
  hot: '#FF3F88',
  gold: '#FFE15D',
};
for (const [font, alias] of [
  ['poppins', 'Poppins'],
  ['inter', 'Transit'],
]) {
  const file = require.resolve(`@fontsource/${font}/files/${font}-latin-700-normal.woff2`);
  if (!GlobalFonts.registerFromPath(file, alias)) throw Error(`Cannot register ${font}`);
}
function dot(g, x, y, r, color) {
  if (r <= 0) return;
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
function ring(g, x, y, r, color, w = 1, start = 0, span = Math.PI * 2) {
  if (r <= 0) return;
  g.lineWidth = w;
  g.strokeStyle = color;
  g.beginPath();
  g.arc(x, y, r, start, start + span);
  g.stroke();
}
function box(g, x, y, w, h, color, r = 0) {
  g.fillStyle = color;
  if (!r) {
    g.fillRect(x, y, w, h);
    return;
  }
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}
function poly(g, v, c) {
  g.beginPath();
  g.moveTo(v[0], v[1]);
  for (let i = 2; i < v.length; i += 2) g.lineTo(v[i], v[i + 1]);
  g.closePath();
  g.fillStyle = c;
  g.fill();
}
function label(g, text, x, y, size, c, align = 'left', font = 'Poppins', max = 700, stroke = null) {
  g.font = `${size}px ${font}`;
  g.textAlign = align;
  g.lineJoin = 'round';
  if (stroke) {
    g.lineWidth = Math.ceil(size * 0.21);
    g.strokeStyle = stroke;
    g.strokeText(text, x, y, max);
  }
  g.fillStyle = c;
  g.fillText(text, x, y, max);
}
function image(g, i, x, y, scale = 1) {
  const w = i.width * 0.5 * scale,
    h = i.height * 0.5 * scale;
  g.drawImage(i, x - w / 2, y - h / 2, w, h);
}
function fresh(w, h) {
  const cv = createCanvas(w, h),
    g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  return {cv, g};
}
function silhouette(ink, tint) {
  const {cv, g} = fresh(ink.width, ink.height);
  g.drawImage(ink, 0, 0);
  g.globalCompositeOperation = 'source-in';
  box(g, 0, 0, ink.width, ink.height, tint);
  return cv;
}
async function loadAssets(cut, before) {
  const D = {};
  for (const key of ['digits', 'press', 'selected']) D[key] = await paper(key);
  const flights = [cut, before].filter((c) => c?.stage);
  if (!flights.length) return D;
  const list = Object.values(art)
    .filter((r) => !['boss', 'enemy'].includes(r.kind))
    .map((r) => r.id);
  for (const c of flights) {
    const s = stages[c.stage - 1];
    list.push(s.boss, ...s.enemies);
  }
  for (const key of new Set(list)) {
    const sheet = await loadImage(spritePath(key));
    const {height, width, frames} = art[key];
    if (sheet.width !== width || sheet.height !== height * frames) throw Error(`strip mismatch ${key}`);
    D[key] = {sheet};
    if (['boss', 'enemy', 'guest', 'player'].includes(art[key].kind)) {
      D[key].shade = silhouette(sheet, '#080621a4');
      D[key].hit = silhouette(sheet, '#fffac8');
    }
  }
  return D;
}
function show(g, D, a, what = 'sheet', dy = 0, dx = 0) {
  const {left, top, n, width, height} = pose(a);
  if (!D[a.id]?.[what]) throw Error(`unloaded ${a.id} ${what}`);
  g.drawImage(D[a.id][what], 0, n * height, width, height, left + dx, top + dy, width, height);
}
function actor(g, D, a) {
  show(g, D, a, 'shade', a.boss ? 6 : 4, 2);
  show(g, D, a);
  if (a.struck && (!a.boss || a.t % 5 === 0)) {
    g.globalAlpha = a.boss ? 0.095 : 0.31;
    show(g, D, a, 'hit');
    g.globalAlpha = 1;
  }
}
function moving(g, D, id, t, x, y, a = 0) {
  const n = frame(id, t);
  if (!a) {
    show(g, D, {id, n, x, y});
    return;
  }
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.rotate(a);
  show(g, D, {id, n, x: 0, y: 0});
  g.restore();
}
module.exports = {
  C,
  box,
  ring,
  dot,
  poly,
  label,
  image,
  createCanvas,
  loadAssets,
  fresh,
  actor,
  moving,
  show,
};
