//! Play synchronized field observations. The browser has no graph search or collision code.
'use strict';
const get = id => document.getElementById(id);
const { pairs, sprites } = JSON.parse(get('data').textContent);
const strips = new Map();
const views = document.querySelectorAll('canvas');
const time = get('time');
const play = get('play');
let study, track, frame, position, running = false, prior = 0, request = 0;

// Each entry ties one visible landmark to a tick on the shared control tape.
const aims = [
  [114, 'Start', 'Two ways in', 'On the left, Miki waits for 24 ticks. On the right she heads left straight away. Each focused move lasts 12 ticks.'],
  [138, 'Aim', 'A gap of 36 pixels', 'The gun takes aim now. Miki is at X = 162 in the first flight and X = 126 in the second. The two pilots turn towards one another.'],
  [150, 'Meet', 'Same pilot, different shot', 'The pilots meet at (144, 264) on tick 150. Their controls now match. Dart 57 drifts right in the first flight and left in the second.'],
  [261, 'Hit', 'One dart hits home', 'Both pilots stopped at X = 126. Only the second gun aimed there. Its dart catches the white core on tick 261. The struck flight freezes.'],
  [366, 'End', 'A false clear', 'The first path survives the test. A search that merged both flights at tick 150 would reuse this clear for the second pilot.']
];
const timings = [
  [228, 'Start', 'Same pilot, slower shots', 'Focus right at tick 264 and keep holding. The two fields start from the same seed. The right field uses the speed selected by self-play.'],
  [264, 'Move', 'Go before the dart arrives', 'The pilot leaves the centre of the dart’s path on the left. The slower pink round on the right is still crossing the escape lane.'],
  [313, 'Hit', 'The old route fails', 'Round 44 hits the pilot on the right. Try moving at tick 288 instead. The extra wait lets the round pass.'],
  [360, 'End', 'Does that close the lane?', 'The original attack lets this route through. Switch to the later move to test a different way out.']
];
const later = [
  [228, 'Start', 'Wait two extra beats', 'Keep the same direction and hold it from tick 288. Only the departure tick has changed.'],
  [268, 'Hit', 'A dart gets there first', 'Before the later move can start, dart 57 reaches Miki on the left. On the right that dart has further to go.'],
  [288, 'Move', 'Now take the opening', 'On the right, move at focused speed past the slower shots. The pilot can leave the lane ahead of the dart.'],
  [360, 'End', 'A different way out', 'Delaying the move by 24 ticks reverses the result. The edited attack defeats the old route but leaves another one open.']
];
const modes = [aims, timings, later];

async function load(sprite) {
  const image = new Image();
  image.src = sprite.url;
  await image.decode();
  strips.set(sprite.id, { ...sprite, image });
}

function draw(c, id, [x,y], tick, pose) {
  const s = strips.get(id);
  const n = pose ?? Math.floor(tick * s.fps / 60) % s.frames;
  c.drawImage(s.image, 0, s.height * n, s.width, s.height,
    x - s.pivot[0], y - s.pivot[1], s.width, s.height);
}

function grid(c) {
  c.fillStyle = '#132746';
  c.fillRect(0,0,240,320);
  c.fillStyle = '#20385a';
  for (let x = 0; x < 240; x += 20) c.fillRect(x,0,1,320);
  for (let y = 4; y < 320; y += 20) c.fillRect(0,y,240,1);
  c.fillStyle = '#375777';
  c.fillRect(0,264,240,1);
}

function circle(c, x, y, r, colour) {
  c.strokeStyle = colour;
  c.beginPath();
  c.arc(x,y,r,0,2*Math.PI);
  c.stroke();
}

// The dotted line is a replay aid. It uses the recorded positions of the
// selected projectile up to the last displayed tick or its retirement.
function trail(c, points, tick) {
  c.save();
  c.lineWidth = 1.4;
  c.setLineDash([3,4]);
  c.strokeStyle = tick >= 138 ? '#ffdc70' : '#ffdc7070';
  c.beginPath();
  for (const [,x,y] of points) c.lineTo(x,y);
  c.stroke();
  c.restore();
}

function drawShot(c, [,x,y,n,age]) {
  const id = n < 0 ? 'round' : n === 0 ? 'dart' : 'compass';
  draw(c, id, [x,y], age, n > 0 ? n : undefined);
}

function paint(row, i, points) {
  const { tick, player, enemy, shots, focus, hit } = row;
  const c = views[i].getContext('2d');
  const selected = study === 1 ? 44 : 57;
  const target = shots.find(s => s[0] === selected);
  grid(c);
  if (target || (study === 0 && tick === 138)) trail(c, points, tick);
  draw(c,'scarab',enemy,tick);
  draw(c,'miki',player,tick,0);
  if (focus) draw(c,'focus',player,tick);
  if (!get('solo').checked) {
    for (const shot of shots) if (shot !== target) drawShot(c,shot);
  }
  if (target) {
    drawShot(c,target);
    circle(c,target[1],target[2],9,'#ffeb7a');
  }
  if (hit) {
    circle(c,...player,13,'#ff635f');
    circle(c,...player,15,'#ff635f');
  }
  draw(c,'core',player,tick);
  const status = hit ? 'Hit · ' + tick : tick === Number(time.max) ? 'Clear · ' + tick : 'Flying';
  const label = get(i === 0 ? 'a' : 'b');
  label.textContent = status;
  label.classList.toggle('hit', !!hit);
  const readout = 'Pilot X ' + player[0] + (target ? '  ·  Shot X ' + target[1] : '');
  get('x' + (i + 1)).textContent = readout;
  views[i].setAttribute('aria-label', [get(i ? 'second' : 'first').textContent, status, readout].join(', '));
}

function show(tick) {
  frame = tick;
  time.value = String(frame);
  get('clock').textContent = 'Tick ' + tick;
  get('back').disabled = tick === Number(time.min);
  get('next').disabled = tick === Number(time.max);
  track.forEach(({ rows, points }, i) => {
    const row = rows[Math.min(tick - Number(time.min), rows.length - 1)];
    paint(row,i,points);
  });
  const index = modes[study].findLastIndex(([t]) => t <= frame);
  const [, ,title, note] = modes[study][index];
  get('event').textContent = title;
  get('note').textContent = note;
  [...get('events').children].forEach((b,i) => b.setAttribute('aria-pressed', i === index));
}

function pause() {
  running = false;
  cancelAnimationFrame(request);
  play.textContent = frame === Number(time.max) ? 'Replay' : 'Play';
}

function seek(tick) {
  position = tick;
  show(tick);
  pause();
}

function select(n, tick) {
  const tuning = n !== 0;
  study = n;
  get('seed').textContent = tuning ? 'Seed 8185' : 'Seed 3000';
  get('title').textContent = tuning ? 'An escape moves' : 'One place, two futures';
  get('brief').textContent = tuning
    ? 'Slow every shot by 15%. Try the same move in both flights, then delay it by two beats.'
    : 'Both pilots reach the same spot on tick 150. Only one will survive. Follow the gold dart to see why.';
  get('options').hidden = !tuning;
  get('number').textContent = n === 1 ? 44 : 57;
  get('first').textContent = tuning ? 'Original' : 'Wait first';
  get('second').textContent = tuning ? 'Slower' : 'Move first';
  get('question').textContent = tuning ? 'Did the edit fix the shortcut?' : 'What can the search reuse?';
  get('answer').textContent = tuning
    ? 'In 96 fresh starts the tuned attacks broke 39 known routes. A new search found a way through all 39. These flights test six seconds of survival. A full wave can still catch the pilot later.'
    : 'If the search keeps only the pilot’s position, it predicts two clears. Storing the shots in flight preserves the hit. Position alone reversed 951 outcomes across 26,244 input sequences.';
  get('memory').setAttribute('aria-pressed', !tuning);
  get('timing').setAttribute('aria-pressed', tuning);
  get('early').setAttribute('aria-pressed', n === 1);
  get('late').setAttribute('aria-pressed', n === 2);
  track = pairs[n].map(rows => ({
    rows, points: rows.map(r => r.shots.find(s => s[0] === (n === 1 ? 44 : 57))).filter(Boolean)
  }));
  const events = modes[n];
  time.min = events[0][0];
  time.max = events.at(-1)[0];
  get('events').replaceChildren(...events.map(([t,text]) => {
    const button = document.createElement('button');
    button.textContent = text;
    button.setAttribute('aria-label', text + ' at tick ' + t);
    button.onclick = () => seek(t);
    return button;
  }));
  seek(tick);
}

function animate(now) {
  if (!running) return;
  const step = Math.min(100, now - prior) * .06 * Number(get('speed').value);
  prior = now;
  position = Math.min(Number(time.max), position + step);
  if (Math.floor(position) !== frame) show(Math.floor(position));
  if (position === Number(time.max)) pause();
  else request = requestAnimationFrame(animate);
}

function start() {
  if (location.protocol === 'file:') get('saveLink').hidden = true;
  else document.querySelector('.home').href = '../#flight/scarab/miki/06';
  const reset = () => select(location.hash === '#timing' ? 1 : 0, location.hash === '#timing' ? 264 : 150);
  window.addEventListener('hashchange', reset);
  get('memory').onclick = () => { location.hash = 'aim'; };
  get('timing').onclick = () => { location.hash = 'timing'; };
  get('early').onclick = () => select(1, Math.min(frame,360));
  get('late').onclick = () => select(2, Math.min(frame,360));
  time.oninput = () => seek(Number(time.value));
  get('solo').onchange = () => show(frame);
  get('back').onclick = () => seek(frame - 1);
  get('next').onclick = () => seek(frame + 1);
  play.onclick = () => {
    if (running) return pause();
    if (frame === Number(time.max)) seek(Number(time.min));
    running = true;
    play.textContent = 'Pause';
    prior = performance.now();
    request = requestAnimationFrame(animate);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  reset();
}

Promise.all(sprites.map(load)).then(start).catch(() => {
  get('brief').textContent = 'The recorded sheets could not be read. Open the complete replay again.';
});
