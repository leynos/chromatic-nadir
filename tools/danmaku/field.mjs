// Shared by Flight Line and its headless trials. Only validated, compiled
// patterns enter this model. Neither the camera nor the pilot art affects it.
export const RULES = Object.freeze({
  width: 240, height: 320, hz: 60, speed: 3, focusedSpeed: 1.5,
  radius: 2, margin: 6, lifetime: 360, cueTicks: 18
});

// Each flight path stays inside the field with the full strip at its pivot.
// Values are horizontal travel either side of centre, then cruising height.
const paths = new Map([
  ['tern', [76, 43]], ['wasp', [73, 45]], ['scarab', [58, 48]],
  ['skate', [80, 53]], ['ace', [58, 57]], ['raptor', [57, 59]],
  ['hermit', [41, 62]], ['manta', [32, 68]], ['bastion', [9, 77]]
]);
const radians = Math.PI / 180;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Use matching even and odd seeds to replay a flight reflected about x = 120.
function pose(field) {
  const [travel, height] = paths.get(field.pattern.id);
  const angle = (field.phase + field.tick * 1.5) * radians;
  field.enemy.x = RULES.width / 2 + field.sign * travel * Math.sin(angle);
  field.enemy.y = height + 4 * Math.sin(2 * angle);
}

/**
 * Start a flight at a decision boundary, with a fresh bullet list.
 * For example, createField(pack.patterns[0], 2) starts at tick zero.
 * The caller owns the state and must treat the compiled input as immutable.
 */
export function createField(pattern, seed = 0) {
  if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32) {
    throw new RangeError('Expected an unsigned 32-bit seed');
  }
  if (!paths.has(pattern.id)) throw new RangeError('Unknown flight ' + pattern.id);
  const sign = seed % 2 === 0 ? 1 : -1;
  const pair = Math.floor(seed / 2);
  const field = {
    pattern, seed, tick: 0, sign, phase: (pair * 137) % 360,
    player: {
      x: RULES.width / 2 + sign * ((pair * 31 + 44) % 89 - 44),
      y: 264, radius: RULES.radius, focus: false
    },
    enemy: { x: 0, y: 0 }, bullets: [], hit: null, serial: 0
  };
  pose(field);
  return field;
}

// Each rule is a finite arithmetic progression within the current cycle.
function volley(rule, local) {
  const elapsed = local - rule.at;
  if (elapsed < 0 || elapsed % rule.every !== 0) return -1;
  const ordinal = elapsed / rule.every;
  return ordinal < rule.times ? ordinal : -1;
}

function muzzle(field, rule) {
  return { x: field.enemy.x + field.sign * rule.x, y: field.enemy.y + rule.y };
}

/**
 * Return the next cue per active rule in source order, attached to the gun.
 * For example, warnings(field)[0]?.inTicks is 1 on the last pre-fire tick.
 */
export function warnings(field) {
  const { cycle, rules } = field.pattern;
  const cues = [];
  for (const rule of rules) {
    for (let t = 1; t <= RULES.cueTicks; ++t) {
      if (volley(rule, (field.tick + t) % cycle) === -1) continue;
      cues.push({ ...muzzle(field, rule), inTicks: t, shot: rule.shot });
      break;
    }
  }
  return cues;
}

function fire(field, rule, index) {
  const { x, y } = muzzle(field, rule);
  const bearing = rule.aim ? Math.atan2(field.player.x - x, field.player.y - y) : 0;
  const centre = rule.angle + index * rule.turn;
  const speed = rule.speed / RULES.hz;
  for (let i = 0; i < rule.count; ++i) {
    const offset = centre + (i - (rule.count - 1) / 2) * rule.step;
    const angle = bearing + field.sign * offset * radians;
    field.bullets.push({
      id: ++field.serial, shot: rule.shot, age: 0,
      x, y, vx: speed * Math.sin(angle), vy: speed * Math.cos(angle),
      radius: rule.shot === 'dart' ? 2 : 3
    });
  }
}

function emit(field) {
  const local = field.tick % field.pattern.cycle;
  for (const rule of field.pattern.rules) {
    const index = volley(rule, local);
    if (index >= 0) fire(field, rule, index);
  }
}

function travel(player, { dx, dy, focus }) {
  const speed = (focus ? RULES.focusedSpeed : RULES.speed) / (Math.hypot(dx, dy) || 1);
  const { margin, width, height } = RULES;
  const x = clamp(player.x + dx * speed, margin, width - margin);
  const y = clamp(player.y + dy * speed, margin, height - margin);
  return { x, y, dx: x - player.x, dy: y - player.y };
}

// A relative segment catches crossings missed by sampling only its endpoints.
// The closest point includes t = 0, t = 1 and the zero-relative-speed case.
function contact(player, move, bullet) {
  const x = bullet.x - player.x, y = bullet.y - player.y;
  const vx = bullet.vx - move.dx, vy = bullet.vy - move.dy;
  const square = vx * vx + vy * vy;
  const t = square === 0 ? 0 : clamp(-(x * vx + y * vy) / square, 0, 1);
  return (x + t * vx) ** 2 + (y + t * vy) ** 2 <= (player.radius + bullet.radius) ** 2;
}

function active({ age, x, y }) {
  return age < RULES.lifetime && x >= -8 && x <= RULES.width + 8 &&
    y >= -8 && y <= RULES.height + 8;
}

// Compact in stable order. Array order breaks ties when several shots hit.
function fly(field, move) {
  let count = 0;
  for (const bullet of field.bullets) {
    if (!field.hit && contact(field.player, move, bullet)) {
      field.hit = { tick: field.tick + 1, id: bullet.id };
    }
    bullet.x += bullet.vx;
    bullet.y += bullet.vy;
    ++bullet.age;
    if (active(bullet)) field.bullets[count++] = bullet;
  }
  field.bullets.length = count;
}

function direction(value) {
  return value === 0 || value === 1 || value === -1;
}

/**
 * Commit a single input. For example, stepField(f, {dx:1, dy:0, focus:true})
 * moves right 1.5 pixels on a clear field. The first contact stays recorded.
 * A trial can stop there. A rehearsal can keep showing the rest of the wave.
 */
export function stepField(field, input) {
  if (!direction(input?.dx) || !direction(input.dy) || typeof input.focus !== 'boolean') {
    throw new RangeError('Use digital axes and a boolean focus flag');
  }
  emit(field);
  const move = travel(field.player, input);
  fly(field, move);
  field.player.x = move.x;
  field.player.y = move.y;
  field.player.focus = input.focus;
  ++field.tick;
  pose(field);
}
