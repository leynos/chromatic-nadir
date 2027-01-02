// Build the static preview plate once per background, size or zoom change.
import { bitmap, byId, ctx, drawFrame, icon, padded, stageNames } from './art.mjs';

function grid(c, w, h, unit) {
  const light = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * .65);
  light.addColorStop(0, '#214d79');
  light.addColorStop(1, '#111b3c');
  c.fillStyle = light;
  c.fillRect(0, 0, w, h);
  const r = Math.min(w, h);
  const spacing = Math.max(10, Math.round(r / 12));
  c.lineWidth = unit;
  c.save();
  c.translate(Math.floor(w / 2) + .5, Math.floor(h / 2) + .5);
  c.strokeStyle = '#73baf220';
  c.beginPath();
  for (let j = 0; j * spacing <= Math.max(w, h) / 2; ++j) {
    const v = j * spacing;
    for (const x of [-v,v]) {
      c.moveTo(x, -h / 2); c.lineTo(x, h / 2);
      c.moveTo(-w / 2, x); c.lineTo(w / 2, x);
    }
  }
  c.stroke();
  if (w > 200) {
    c.strokeStyle = '#a6dafa43';
    c.beginPath();
    for (const radius of [.34, .45]) {
      c.moveTo(r * radius, 0); c.arc(0, 0, r * radius, 0, 2 * Math.PI);
    }
    c.moveTo(-w, 0); c.lineTo(w, 0); c.moveTo(0, -h); c.lineTo(0, h);
    c.stroke();
    c.beginPath();
    for (let i = 0; i < 120; ++i) {
      c.rotate(Math.PI / 60);
      c.moveTo(r * .46, 0); c.lineTo(r * (i % 5 ? .468 : .482), 0);
    }
    c.strokeStyle = '#acd7fd6e';
    c.stroke();
  }
  c.restore();
}

function scene(c, w, h, image, unit, scale) {
  if (!image) return grid(c, w, h, unit);
  const fit = Math.max(w / image.width, h / image.height, scale);
  const dw = Math.round(image.width * fit), dh = Math.round(image.height * fit);
  c.drawImage(image, Math.round((w - dw) / 2), Math.round((h - dh) / 2), dw, dh);
  c.fillStyle = '#10132e42';
  c.fillRect(0, 0, w, h);
}

function spriteScale(sprite, width, height, unit, native) {
  const { width: w, height: h } = sprite;
  const annotated = sprite.kind === 'projectile' || sprite.kind === 'effect';
  const target = Math.min(width * .925 / w, height * (annotated ? .62 : 1) / h);
  if (native) return Math.min(unit * 2, width / w, height / h);
  return target >= 2 ? Math.floor(target) : target;
}

export function createStudio(changeStage) {
  const canvas = byId('hero');
  const background = document.createElement('canvas');
  const swatches = new Map();
  let current, selected = 0, frame = 0, scale = 1, native = false;
  const expand = byId('expand-view');
  function draw(index) {
    frame = index;
    const c = ctx(canvas);
    c.drawImage(background, 0, 0);
    if (['player','enemy','boss'].includes(current.kind)) c.shadowColor = '#020a2399';
    c.shadowOffsetY = Math.min(2 * scale, 10);
    c.shadowBlur = Math.min(12, 1.7 * scale);
    drawFrame(c, current, frame, canvas.width / 2, canvas.height / 2, scale);
    c.shadowColor = 'transparent';
  }

  function refresh() {
    if (!current || !canvas.clientWidth) return;
    const unit = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * unit), h = Math.round(canvas.clientHeight * unit);
    canvas.width = background.width = w;
    canvas.height = background.height = h;
    scale = spriteScale(current, w, h, unit, native);
    scene(ctx(background), w, h, swatches.get(selected).image, unit, scale);
    draw(frame);
  }

  function choose(id) {
    selected = id;
    for (const [key, { button }] of swatches) button.setAttribute('aria-pressed', id === key);
    byId('location').textContent = stageNames[id];
    if (id) changeStage(id);
    refresh();
  }

  async function swatch(id) {
    const button = document.createElement('button');
    button.className = 'swatch';
    button.innerHTML = '<canvas width="108" height="74"></canvas><svg aria-hidden="true"><use href="#select"/></svg>';
    button.title = stageNames[id];
    button.setAttribute('aria-label', stageNames[id]);
    button.onclick = () => choose(id);
    const item = { button, image: null };
    swatches.set(id, item);
    byId('swatches').append(button);
    if (id) {
      try {
        item.image = await bitmap('prints/' + padded(id) + '.webp');
      } catch {
        button.disabled = true;
        button.title = stageNames[id] + ' unavailable';
        button.style.opacity = '.4';
        if (selected === id) choose(0);
        return;
      }
    }
    scene(ctx(button.firstChild), 108, 74, item.image, 1, 0);
    if (selected === id) refresh();
  }

  function enlarge(on) {
    document.body.classList.toggle('large', on);
    for (const el of document.querySelectorAll('header,.data,.roster-heading,#roster,footer,.skip-link')) el.inert = on;
    icon(expand, on ? 'contract' : 'expand', on ? 'Shrink preview' : 'Expand preview');
    refresh();
  }
  expand.onclick = () => enlarge(!document.body.classList.contains('large'));
  byId('scale').onclick = () => {
    native = !native;
    byId('scale').textContent = native ? 'Game 2×' : 'Fit';
    refresh();
  };
  for (let id = 0; id < stageNames.length; id++) swatch(id);
  choose(0);
  new ResizeObserver(refresh).observe(canvas);
  return {
    draw, enlarge, refresh, choose, get backdrop() { return selected; }, set(sprite) {
      current = sprite;
      frame = 0;
      canvas.setAttribute('aria-label', current.name + ' sprite preview');
      refresh();
    }
  };
}
