// Recreate the three sibling histories in the published Bastion experiment.
import { byId, ctx, playIcon, reduced } from './art.mjs';
import { createField, stepField } from './field.mjs';
import { fireControl } from './paint.mjs';

const start = 108, decision = 144, end = 156;
const lanes = ['left','centre','right'];

function branch(pattern, direction) {
  const field = createField(pattern, 7);
  const frames = [];
  for (let tick = 1; tick <= end; ++tick) {
    if (!field.hit) {
      const dx = tick > decision ? direction : 0;
      stepField(field, { dx, dy: 0, focus: dx !== 0 });
    }
    if (tick >= start) frames.push(structuredClone(field));
  }
  return frames;
}

export function crossing(sprites, pattern) {
  const pad = document.createElement('canvas');
  pad.width = 240;
  pad.height = 320;
  const display = fireControl();
  const slider = byId('scrub'), motion = byId('motion');
  let tracks, stage, running = false, position = end;

  function render(tick) {
    if (!tracks) return;
    slider.value = tick;
    byId('tick-number').textContent = 'Tick ' + tick;
    for (const { frames, canvas, output } of tracks) {
      const f = frames[tick - start];
      display.paint(pad, sprites, f, 'miki', stage, false);
      ctx(canvas).drawImage(pad, 56, 210, 120, 94, 0, 0, 120, 94);
      output.classList.toggle('hit', !!f.hit);
      output.textContent = f.hit ? 'Hit · ' + f.hit.tick : tick === end ? 'Clear · 156' : '';
      canvas.setAttribute('aria-label', 'Tick ' + f.tick + ', ' + (f.hit ? 'dart hit' : 'clear'));
    }
  }

  function pause() {
    running = false;
    playIcon(motion, false, 'comparison');
  }
  motion.onclick = () => {
    if (running) return pause();
    if (position >= end) position = start;
    running = true;
    playIcon(motion, true, 'comparison');
  };
  slider.oninput = () => {
    pause();
    position = Number(slider.value);
    render(position);
  };
  reduced.addEventListener('change', () => { if (reduced.matches) pause(); });

  return {
    show() {
      if (!tracks) {
        tracks = lanes.map((name, i) => {
          const canvas = byId(name);
          return { canvas, output: canvas.parentElement.querySelector('span'), frames: branch(pattern, i - 1) };
        });
      }
      render(Math.floor(position));
    },
    pause,
    scenery(image) { stage = image; render(Math.floor(position)); },
    tick(ms) {
      if (!running) return;
      const last = Math.floor(position);
      position = Math.min(end, position + ms * .012);
      if (Math.floor(position) !== last) render(Math.floor(position));
      if (position === end) pause();
    }
  };
}
