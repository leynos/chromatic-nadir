//! Indexed, hard-edged debris, glowing tips and reactor choreography.
'use strict';
const {sin, cos, round, floor, abs, sqrt, PI, max} = Math;
const {clamp, soft, tau} = require('./motion.cjs');
const {C, box, ring, fresh} = require('./ink.cjs');
const spark = ['#fffcd6', '#ffdb52', '#ff8141', '#e53a20', '#881c36', '#371938'];
function rect(g, x, y, w, h, c) {
  box(g, round(x), round(y), w, h, c);
}
function disk(g, x, y, r, c) {
  x = round(x);
  y = round(y);
  r = round(r);
  if (r <= 0) return;
  for (let j = -r; j <= r; j++) {
    const d = floor(sqrt(r * r - j * j));
    rect(g, x - d, y + j, 2 * d + 1, 1, c);
  }
}
function star(g, x, y, c, r) {
  r = round(r);
  rect(g, x - r, y, r * 2 + 1, 1, c);
  rect(g, x, y - r, 1, r * 2 + 1, c);
  rect(g, x - 1, y - 1, 3, 3, '#fffbd8');
}
function flame(g, x, y, r) {
  disk(g, x, y, r + 1, spark[4]);
  disk(g, x, y, r, spark[3]);
  disk(g, x, y - 1, r * 0.82, spark[2]);
  disk(g, x, y - 2, r * 0.62, spark[1]);
  disk(g, x + 1, y - 3, r * 0.47, spark[0]);
}
const blastCache = new Map();
function explosion(j) {
  if (blastCache.has(j)) return blastCache.get(j);
  const {cv, g} = fresh(92, 92);
  const u = j / 37,
    k = soft(j / 14),
    drift = soft((j - 11) / 26),
    r = 12 * k;
  g.translate(46, 46);
  if (j < 21) {
    g.globalAlpha = clamp(1 - j / 21);
    ring(g, 0, 0, 5 + sqrt(j) * 7, spark[0], 2 - j / 12);
    g.globalAlpha = 1;
  }
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12 + 0.14 * sin(i * i),
      d = r * (0.8 + 0.6 * cos(i * 2.613));
    const x = d * sin(a) + 4 * drift * sin(i * 4),
      y = d * cos(a) - 18 * drift;
    const radius = (5.7 + 3 * cos(i * 13.2)) * (1 - drift);
    if (j >= 9 && radius > 1) {
      g.globalAlpha = 1 - drift;
      disk(g, x, y, radius + 1, '#261835');
      disk(g, x, y, radius, '#50304a');
      disk(g, x + 1, y - 1, radius * 0.8, '#885153');
      disk(g, x + 1, y + 1, radius * 0.6, '#b46756');
      g.globalAlpha = 1;
    }
  }
  if (j < 26) {
    const spread = soft(j / 8),
      fade = 1 - soft((j - 9) / 17);
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8 + 0.08 * cos(i * 3),
        d = r * (0.65 + 0.36 * abs(sin(i * 71)));
      const radius = (6.6 + 2.4 * sin(i * 13.76)) * spread * fade;
      if (radius > 1) flame(g, d * cos(a), d * sin(a), radius);
    }
    flame(g, 0, 0, (3 + 10 * spread) * fade);
    if (j < 12) disk(g, 0, 0, (4 + 8 * spread) * (1 - soft((j - 7) / 5)), spark[0]);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12 + 0.19 * cos(i),
        d = 6 + sqrt(j) * (5 + 2.3 * sin(i * 3.37));
      const x = d * cos(a),
        y = d * sin(a) + u * 6;
      for (let k = 0; k < 6 - j * 0.22; k++) rect(g, x + k * cos(a), y + k * sin(a), 1, 1, spark[k % 3]);
    }
  }
  blastCache.set(j, cv);
  return cv;
}
function burst(g, f, j) {
  const i = floor(j / (f.power > 1.08 ? 1.28 : 0.95));
  if (i > 36) return;
  const d = round(92 * f.power);
  g.drawImage(explosion(i), round(f.x - d / 2), round(f.y + j * 0.38 - d / 2), d, d);
}
function glint(g, x, y, r, fill, strength) {
  const wash = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [stop, alpha] of [
    [0, 'ff'],
    [0.2, 'ac'],
    [0.55, '48'],
    [1, '00'],
  ])
    wash.addColorStop(stop, fill + alpha);
  g.globalAlpha = strength;
  box(g, x - r, y - r, 2 * r, 2 * r, wash);
  g.globalAlpha = 1;
}
function medal(g, f, j, p) {
  if (j > 41) return;
  const k = soft((j - 13) / 28),
    x = round(f.x + (p.x - f.x) * k + 4 * sin(j / 8) * (1 - k)),
    y = round(f.y + (p.y - f.y) * k + j * 0.82 * (1 - k));
  const r = abs(cos(j / 5));
  for (let k = -5; k <= 5; k++) {
    const w = round((5 - abs(k)) * r * 0.71);
    rect(g, x - w - 1, y + k, 2 * w + 3, 1, C.night);
    rect(g, x - w, y + k, 2 * w + 1, 1, k < 0 ? spark[1] : '#ff8116');
  }
  rect(g, x - 1, y - 1, 2, 2, spark[0]);
}
function debris(g, s) {
  for (const f of s.fx) {
    const j = s.t - f.t,
      {kind, x, y} = f;
    if (kind === 'burst') burst(g, f, j);
    else if (kind === 'medal') medal(g, f, j, s.hero);
    else if (kind === 'fire' && j < 5) {
      glint(g, x, y, 13 - j, f.dart ? '#ffc400' : '#ff105a', 0.77 - j * 0.14);
      if (j < 3) star(g, x, y, spark[0], 5 - j);
    } else if (kind === 'spark' && j < 9) {
      const a = f.t * 0.137;
      for (let k = 0; k < 5; k++) {
        const u = a + k * 1.26,
          r = j * 1.8;
        rect(g, x + r * cos(u), y + r * sin(u), j < 4 ? 2 : 1, 2, k % 2 ? spark[0] : spark[1]);
      }
      if (j < 3) star(g, x, y, spark[1], 6 - j);
    } else if (kind === 'cancel' && j < 14) {
      g.globalAlpha = 1 - j / 14;
      if (j < 7) ring(g, x, y, 1 + j * 0.86, '#fffa74', 1);
      star(g, x, y, spark[1], 6 - j * 0.4);
      g.globalAlpha = 1;
    } else if (kind === 'shock') {
      const r = 8 + 4.6 * j;
      g.globalAlpha = clamp(1 - j / 56);
      ring(g, x, y, r, '#fff4a2', max(1, 8 - j * 0.28));
      ring(g, x, y, r * 1.17, '#ff6052', 1.5);
      g.globalAlpha = 1;
      if (j < 15) glint(g, x, y, 55 + 9 * j, '#ffeea4', 0.72 - 0.048 * j);
    }
  }
}
function engine(g, e) {
  if (!e.final) return;
  let {t, x, y} = e;
  y -= 10;
  const k = soft((t - 294) / 125);
  glint(g, x, y, 23 + 13 * k, '#ff6000', 0.24 + 0.1 * sin(t * 0.13) + k * 0.42);
  if (k > 0) {
    for (let i = 0; i < 18; i++) {
      const d = 58 - ((t + i * 34) % 49),
        a = i * 2.39 + 0.035 * t;
      rect(g, x + d * cos(a), y + d * sin(a), 1 + (i % 3), 1, i % 2 ? spark[0] : spark[1]);
    }
    ring(g, x, y, 18 + 3 * cos(t * 0.18), spark[1], 1, -PI / 2, tau * k);
    disk(g, x, y, 3 + 8 * k + 0.66 * sin(t * 0.23), spark[0]);
  }
}
module.exports = {star, disk, glint, debris, engine};
