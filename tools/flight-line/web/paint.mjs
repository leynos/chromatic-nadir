// All world layers are composed on the 240 × 320 artwork grid.
import { ctx, drawFrame } from './art.mjs';
import { RULES, warnings } from './field.mjs';

function scenery(c, image, tick, finale) {
  const { width, height } = RULES;
  if (image) {
    const x = (image.width - width) / 2;
    // On each map the Finale marker is the centre of its last visible screen.
    const y = finale ? Math.round(32 * (1 + Math.cos(Math.PI * Math.min(1, tick / 420))))
      : image.height - height - Math.floor(tick * .75) % (image.height - height);
    c.drawImage(image, x, y, width, height, 0, 0, width, height);
  }
  c.fillStyle = image ? '#13183652' : '#173252';
  c.fillRect(0, 0, width, height);
}

function highlight(c, { x, y, inTicks, shot }) {
  const d = Math.ceil(inTicks / 4) + 2;
  const u = Math.round(x), v = Math.round(y);
  c.fillStyle = shot === 'dart' ? '#ffdf51' : '#ff639e';
  for (const sign of [-1, 1]) {
    c.fillRect(u - 1, v + sign * d, 3, 1);
    c.fillRect(u + sign * d, v - 1, 1, 3);
  }
  c.fillStyle = '#fffeed';
  c.fillRect(u, v, 1, 1);
}

function advances(sprite, clock) {
  return Math.floor(clock * sprite.fps / RULES.hz) % sprite.frames;
}

function spriteAt(c, sprite, tick, target) {
  drawFrame(c, sprite, advances(sprite, tick), target.x, target.y);
}

function ray(c, sprites, player, tick) {
  const type = sprites.get(player.focus ? 'pulse' : 'beam');
  const [sx, sy, sw, sh] = type.repeat;
  const x = Math.round(player.x), end = Math.round(player.y) - 20;
  const row = advances(type, tick) * type.height + sy;
  for (let y = end - sh; y > -sh; y -= sh) {
    c.drawImage(type.image, sx, row, sw, sh, x - sw / 2, y, sw, sh);
  }
  spriteAt(c, sprites.get('corona'), tick, { x, y: end });
}

function tracer(c, sprite, tick, shot) {
  c.save();
  c.translate(Math.round(shot.x), Math.round(shot.y));
  c.rotate(shot.angle);
  drawFrame(c, sprite, advances(sprite, tick), 0, 0);
  c.restore();
}

function hostile(c, sprites, shot) {
  if (shot.shot === 'round') return spriteAt(c, sprites.get('round'), shot.age, shot);
  const compass = sprites.get('compass');
  const heading = Math.atan2(shot.vx, shot.vy) * compass.frames / (2 * Math.PI);
  const frame = (Math.round(heading) + compass.frames) % compass.frames;
  if (frame === 0) return spriteAt(c, sprites.get('dart'), shot.age, shot);
  drawFrame(c, compass, frame, shot.x, shot.y);
}

export function fireControl() {
  let shots = [], steer = 0, tilt = 0;
  const shot = (type, x, y, angle, speed) => {
    shots.push({ type, x, y, angle, dx: speed * Math.sin(angle), dy: -speed * Math.cos(angle) });
  };

  function step(field, pilot, input, firing, wings) {
    const { x, y, focus } = field.player;
    tilt += (input.dx - tilt) * .23;
    if (!focus) steer += (input.dx * .55 - steer) * .16;
    for (const item of shots) {
      item.x += item.dx;
      item.y += item.dy;
    }
    shots = shots.filter(s => s.y > -16 && s.x > -12 && s.x < RULES.width + 12);
    if (!firing) return;
    if (wings && field.tick % 8 === 0) {
      for (const side of [-1, 1]) shot('bolt', x + 39 * side, y - 36, side * .023, 9.5);
    }
    if (pilot === 'miki' && field.tick % 5 === 0) {
      for (let i = -2; i <= 2; ++i) shot('needle', x + i * 3, y - 12, i * (focus ? .047 : .168), 8.9);
    }
    if (pilot === 'jo' && field.tick % 4 === 0) {
      for (const side of [-1, 1]) shot('lance', x + side * 9, y - 8, steer + side * .086, 10.1);
    }
  }

  function paint(canvas, sprites, field, pilot, stage, firing, wings = false) {
    const c = ctx(canvas);
    const { player, enemy, tick, bullets, pattern } = field;
    scenery(c, stage, tick, pattern.sprite && pattern.id === 'bastion');
    c.shadowColor = '#070523a0';
    c.shadowOffsetY = 4;
    const opponent = sprites.get(pattern.sprite ?? pattern.id);
    if (pattern.sprite && field.sign < 0) {
      // A mirrored pixel centre at p + d belongs on p - d, including the pivot.
      c.save();
      c.translate(2 * Math.round(enemy.x) + 1, 0);
      c.scale(-1, 1);
      spriteAt(c, opponent, tick, enemy);
      c.restore();
    } else {
      spriteAt(c, opponent, tick, enemy);
    }
    if (wings) {
      const escorts = ['miki','jo','ren'].filter(id => id !== pilot);
      escorts.forEach((id, i) => spriteAt(c, sprites.get(id), tick + i * 38,
        { x: player.x + (i * 2 - 1) * 39, y: player.y - 24 }));
    }
    const craft = sprites.get(pilot);
    const lean = pilot === 'jo' ? steer / .55 : tilt;
    const frame = Math.round(8 * lean + 1.3 * Math.sin(tick / 6));
    drawFrame(c, craft, (craft.frames + frame) % craft.frames, player.x, player.y);
    c.shadowColor = 'transparent';
    if (firing && pilot === 'ren') ray(c, sprites, player, tick);
    for (const s of shots) tracer(c, sprites.get(s.type), tick, s);
    for (const cue of warnings(field)) highlight(c, cue);
    if (player.focus) spriteAt(c, sprites.get('focus'), tick, player);
    for (const b of bullets) hostile(c, sprites, b);
    spriteAt(c, sprites.get('core'), tick, player);
  }

  return { step, paint };
}
