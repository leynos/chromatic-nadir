//! Analytic range card for the proposed weapons. No stage or damage engine is needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const specimen = new URL('../../docs/examples/hong-kong-rooftops.json', import.meta.url);
const { encounters } = JSON.parse(readFileSync(specimen));
const miki = {
  ports: [-2, -1, 0, 1, 2], pitch: 3, height: 12,
  speed: 8.9, damage: 10, radius: 1.5, period: 5
};
const jo = {
  ports: [-1, 1], pitch: 8, height: 8,
  speed: 10.1, damage: 22, radius: 2, period: 4
};

/** Intersect a forward ray with a stationary disc enlarged by the shot radius. */
function firstArrival(gun, port, angle, target) {
  const x = gun.pitch * port;
  const d = 160 - gun.height;
  const along = d * Math.cos(angle) - x * Math.sin(angle);
  const across = x * Math.cos(angle) + d * Math.sin(angle);
  const square = (target + gun.radius) ** 2 - across ** 2;
  if (square < 0) return null;
  const distance = along - Math.sqrt(square);
  assert.ok(distance > 0, 'the measured disc must lie ahead of the muzzle');
  return Math.ceil(distance / gun.speed);
}

/** Sort actual arrival ticks, including a slow lane overtaken by a later salvo. */
function defeat(gun, step, hp, target) {
  const lanes = gun.ports.map(k => firstArrival(gun, k, k * step, target))
    .filter(t => t !== null);
  const hits = Math.ceil(hp / gun.damage);
  const ticks = Array.from({ length: hits }, (_, n) => lanes.map(t => t + n * gun.period));
  return ticks.flat().sort((a, b) => a - b)[hits - 1];
}

/** Count full wind, pulse and recovery phases, then the partial last cycle. */
function pulsed(hp) {
  const phases = [[35, 10], [19, 24], [24, 13]];
  const damage = phases.reduce((sum, [ticks, amount]) => sum + ticks * amount, 0);
  const cycles = Math.floor((hp - 1) / damage);
  let remaining = hp - cycles * damage;
  let elapsed = cycles * 78;
  for (const [duration, amount] of phases) {
    const count = Math.min(duration, Math.ceil(remaining / amount));
    elapsed += count;
    remaining -= amount * count;
    if (remaining <= 0) break;
  }
  return elapsed;
}

test('stationary range card measures completed ticks from a cold start', () => {
  const targets = encounters.map(({ actors: [a] }) => [a.hp, a.hurt]);
  assert.deepEqual(targets, [[180, [[0, 0, 10]]], [180, [[0, 0, 10]]], [4200, [[0, 0, 40]]]]);
  for (const [hp, radius, times] of [
    [180, 10, [101, 41, 30, 14, 18]],
    [450, 16, [235, 85, 54, 35, 40]],
    [960, 24, [489, 109, 97, 74, 66]],
    [4200, 40, [708, 428, 391, 324, 292]]
  ]) {
    assert.deepEqual([
      defeat(miki, 0.168, hp, radius), defeat(miki, 0.047, hp, radius),
      defeat(jo, -Math.atan(0.05), hp, radius), Math.ceil(hp / 13), pulsed(hp)
    ], times, 'time to defeat ' + hp + ' HP at radius ' + radius);
  }
});

test('neutral twin arc covers the centre that the gallery pose misses', () => {
  const step = -Math.atan(0.05);
  for (const s of jo.ports) {
    assert.equal(firstArrival({ ...jo, pitch: 9 }, s, 0.086 * s, 10), null);
    assert.equal(firstArrival(jo, s, step * s, 10), 14);
    for (const distance of [0, 160, 320]) {
      const x = s * jo.pitch + distance * Math.tan(s * step);
      assert.ok(Math.abs(x) <= 8.0000001, 'centre lane missed at ' + distance);
    }
  }
});

test('a full-height flight at the widest angle fits the proposed shot pool', () => {
  for (const [gun, angle, slots] of [[miki, 0.336, 40], [jo, 0.55 + Math.atan(0.05), 20]]) {
    const duration = Math.ceil((314 - gun.height + 16) / (gun.speed * Math.cos(angle)));
    assert.equal(Math.ceil(duration / gun.period) * gun.ports.length, slots);
  }
});
