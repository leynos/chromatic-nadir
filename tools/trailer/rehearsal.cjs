//! Keep the score, life tally, steering, and audio timing of the Summer Edition edit.
// Choreograph each visible gun mount from its authored campaign rows.
'use strict';
const {baseline, art, patterns, hasInk} = require('./flight.cjs');
const {clamp} = require('./motion.cjs');
const {sounds, defeat} = require('./scoring.cjs');
const {entourage} = require('./formation.cjs');
const {sin, cos, atan2, PI, round, abs} = Math;
const rad = PI / 180;
// Use the rehearsed track to choose lanes at the muzzle. A launched round
// keeps its velocity and, over the dam, the small crosswind acceleration.
function crossesPilot(cut, replay, shot) {
  const {t, x, y, vx, vy, wind, dart} = shot;
  for (let u = Math.max(t, 0); u < replay.length && u - t < 360; u++) {
    if (cut.id === 15 && u >= defeat) break;
    const j = u - t,
      px = x + j * vx + (j * (j + 1) * wind) / 2,
      py = y + j * vy;
    if (px < -8 || px > 248 || py < -8 || py > 368) break;
    const {hero} = replay[u];
    if ((hero.x - px) ** 2 + (hero.y - py) ** 2 < (dart ? 8 : 7.5) ** 2) {
      return true;
    }
  }
  return false;
}

function muzzle(cut, replay, t, ammo, flashes) {
  return function fan(x, y, bearing, count, step, speed, dart) {
    if (y < 3 || x < 1 || x > 239) return;
    const before = ammo.length;
    for (let i = 0; i < count; i++) {
      const a = bearing + rad * step * (i - (count - 1) / 2);
      const vx = (sin(a) * speed) / 60,
        vy = (cos(a) * speed) / 60;
      const wind = cut.id === 9 ? 0.0018 : 0;
      const shot = {x, y, vx, vy, dart, t, wind};
      if (!crossesPilot(cut, replay, shot)) ammo.push(shot);
    }
    if (ammo.length > before) flashes.push({kind: 'fire', x, y, t, dart});
  };
}

function scriptedVolleys(e, aimed, fan) {
  const {age, id} = e;
  const pattern = patterns[id],
    clock = age % pattern.cycle;
  for (const r of pattern.rules) {
    const nth = (clock - r.at) / r.every;
    if (!Number.isInteger(nth) || nth < 0 || nth >= r.times) continue;
    const x = e.x + r.x,
      y = e.y + r.y;
    const lock = r.aim ? atan2(aimed.x - x, aimed.y - y) : 0;
    fan(x, y, lock + rad * (r.angle + nth * r.turn), r.count, r.step, r.speed, r.shot === 'dart');
  }
}

function beatAccents(cut, e, aimed, fan) {
  const {age} = e;
  const pattern = patterns[e.id];
  // Additional beat accents bridge short extracts from the longer score attack.
  if (!e.boss && age === 36) {
    const anchor = pattern.rules.find((r) => r.x === 0) ?? pattern.rules[0];
    const x = e.x + anchor.x,
      y = e.y + anchor.y;
    fan(x, y, atan2(aimed.x - x, aimed.y - y), cut.id === 1 ? 5 : 7, 14, 97, e.serial % 3 === 1);
  }
  if (e.boss && !e.final && [56, 101].includes(age)) {
    const centres = pattern.rules.filter((r) => r.x === 0 && r.y > 0);
    const source = centres.at(-1) ?? pattern.rules[0];
    const x = e.x + source.x,
      y = e.y + source.y;
    const theta = atan2(aimed.x - x, aimed.y - y);
    fan(x, y, theta, 7, 14, 111, true);
  }
}

function reactor(e, aimed, fan) {
  const {age} = e;
  if (e.final && age >= 60) {
    const j = age - 60;
    if (j < 102 && j % 12 === 0) {
      for (const dir of [-1, 1])
        fan(e.x + dir * 46, e.y + 52, dir * (-0.34 + 0.37 * sin(j / 26)), 5, 11, 93, false);
    } else if (j >= 102 && j < 217 && j % 16 === 0) {
      fan(e.x, e.y - 10, j * 0.012, 22, 360 / 22, 91, false);
      if (j % 32 === 0) fan(e.x, e.y + 45, atan2(aimed.x - e.x, aimed.y - e.y - 45), 7, 13, 126, true);
    } else if (j >= 217) {
      if (j % 24 === 0) fan(e.x, e.y - 10, j * 0.021, 32, 360 / 32, 82, false);
      if (j % 14 === 0)
        for (const dir of [-1, 1])
          fan(e.x + dir * 46, e.y + 52, dir * 0.46 * sin(j * 0.03), 3, 13, 115, true);
    }
  }
}

// For example, Perihelion adds two wing fans to the campaign score.
function emit(cut, replay, e, ammo, flashes) {
  if (e.final && e.t >= 420) return;
  const aimed = replay[Math.max(0, e.t)].hero;
  const fan = muzzle(cut, replay, e.t, ammo, flashes);
  scriptedVolleys(e, aimed, fan);
  beatAccents(cut, e, aimed, fan);
  reactor(e, aimed, fan);
}

function friendly(state, shots) {
  const {hero: p, guests, t, firing} = state;
  function gun(id, x, y, a, v) {
    shots.push({id, x, y, a, vx: sin(a) * v, vy: -cos(a) * v, t});
  }
  if (firing && p.id === 'miki' && t % 5 === 0) {
    for (let k = -2; k <= 2; k++)
      gun('needle', p.x + 4 * k, p.y - 13, k * (p.focus ? 0.047 : 0.168), 8.9);
  }
  if (firing && p.id === 'jo' && t % 4 === 0) {
    for (const d of [-1, 1]) gun('lance', p.x + d * 10, p.y - 12, p.nozzle + d * 0.086, 10.1);
  }
  for (const a of guests)
    if (a.fire && t % 8 === 0)
      for (const d of [-1, 1]) {
        gun('bolt', a.x + d * 8, a.y - 12, a.bearing + d * 0.023, 9.5);
      }
}
function contact(state, shots, fx) {
  const {hero: p, t, enemy, beam} = state;
  const ordered = enemy.slice().sort((a, b) => b.y - a.y);
  const spark = (a, x, y) => {
    if (a.struck) return;
    a.struck = true;
    if (!a.boss || t % 2 === 0) fx.push({kind: 'spark', x, y, t});
  };
  if (beam) {
    for (const a of ordered) {
      for (
        let y = round(a.y + art[a.id].height * 0.5);
        y > a.y - art[a.id].height * 0.5 && y >= 0;
        y -= 2
      ) {
        if (hasInk(a, p.x, y)) {
          spark(a, p.x, y);
          break;
        }
      }
    }
  }
  return shots.filter((b) => {
    const dx = b.vx / 4,
      dy = b.vy / 4;
    for (let q = 0; q < 4; q++) {
      b.x += dx;
      b.y += dy;
      const x = b.x + dx * 2,
        y = b.y + dy * 2;
      for (const a of ordered)
        if (hasInk(a, x, y, 145)) {
          spark(a, x, y);
          return false;
        }
    }
    return b.x >= -17 && b.x <= 257 && b.y >= -22;
  });
}
function burst(e, fx) {
  const {x, y, t} = e;
  fx.push({kind: 'burst', x, y, t, power: e.final ? 3.15 : art[e.id].width > 70 ? 1.3 : 0.92});
  if (!e.final) {
    fx.push({kind: 'medal', x, y, t});
    return;
  }
  for (let k = 0; k < 14; k++) {
    const a = k * 2.4;
    fx.push({
      kind: 'burst',
      x: x + sin(a) * (k % 2 ? 48 : 84),
      y: y + cos(a) * 38,
      power: 1.04 + (k % 4) * 0.29,
      t: t + 3 * k,
    });
  }
  fx.push({kind: 'shock', x, y, t});
}
function markImpacts(start, state, impacts, cast, fx) {
  const {t, enemy} = state;
  for (const [n, key, x] of impacts) {
    if (n !== start + t || cast.some((c) => c.impact === t)) continue;
    const nearest = enemy.filter((e) => e.y > 2).sort((a, b) => abs(a.x - x / 2) - abs(b.x - x / 2))[0];
    if (!nearest) continue;
    const dx = clamp(x / 2 - nearest.x, -0.35 * art[nearest.id].width, 0.35 * art[nearest.id].width);
    const y = nearest.y + art[nearest.id].height * 0.21;
    fx.push({kind: key === 'heavy' ? 'burst' : 'spark', x: nearest.x + dx, y, power: 0.62, t});
  }
}

// The negative run-up includes aircraft already descending when the camera
// cuts. For example, flight(entries[0]) returns 288 visible farm frames.
function flight(cut) {
  const replay = baseline(cut),
    cast = entourage(cut);
  let shots = [],
    ammo = [],
    fx = [];
  const impacts = sounds.filter(
    ([n, k]) => n >= cut.start && n < cut.start + cut.frames && ['heavy', 'pop'].includes(k),
  );
  for (let t = -70; t < cut.frames; t++) {
    const s = replay[t];
    ammo = ammo.filter((b) => {
      b.vx += b.wind;
      b.x += b.vx;
      b.y += b.vy;
      return b.x >= -8 && b.x <= 248 && b.y >= -8 && b.y <= 368 && t - b.t < 360;
    });
    const enemy = [];
    for (const c of cast) {
      if (t < c.start || t > c.impact) continue;
      const e = c.move(t);
      if (t === c.impact) burst(e, fx);
      else {
        enemy.push(e);
        emit(cut, replay, e, ammo, fx);
      }
    }
    if (!s) continue;
    s.enemy = enemy;
    if (cut.id === 15 && t === defeat) {
      for (const b of ammo) fx.push({kind: 'cancel', x: b.x, y: b.y, t});
      ammo = [];
    }
    markImpacts(cut.start, s, impacts, cast, fx);
    friendly(s, shots);
    shots = contact(s, shots, fx);
    s.shots = shots.map((b) => ({...b}));
    s.ammo = ammo.map((b) => ({...b}));
    fx = fx.filter((f) => t - f.t < 65);
    s.fx = fx.filter((f) => f.t <= t);
  }
  return replay;
}
module.exports = {flight};
