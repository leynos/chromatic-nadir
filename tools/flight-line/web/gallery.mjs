// Inspector, playback clock, and the contact sheet beneath the main artwork.
import { aircraft, byId, ctx, descriptions, drawFrame, loadStrip, padded, playIcon, reduced, setText } from './art.mjs';
import { createStudio } from './studio.mjs';

const rosterGroups = {
  hangar: [['all','All'],['enemy','Enemies'],['boss','Bosses'],['player','Pilots']],
  danmaku: [['all','All'],['enemy','Enemy'],['player','Pilot'],['effect','Effects']]
};

function group(sprite) {
  return sprite.kind === 'projectile' ? sprite.owner : sprite.kind;
}

function badge(sprite) {
  if (sprite.pilot) return 'Pilot · ' + sprite.pilot;
  if (sprite.kind === 'projectile') return sprite.owner === 'enemy' ? 'Enemy fire' : 'Pilot fire';
  return { effect:'Effect', boss:'Boss', enemy:'Enemy' }[sprite.kind];
}

function sample(tile, frame) {
  const { canvas, sprite } = tile;
  if (!sprite.image || !tile.visible) return;
  if (frame === tile.frame && tile.size === canvas.clientWidth) return;
  tile.frame = frame;
  tile.size = canvas.clientWidth;
  const c = ctx(canvas);
  const { width: w, height: h } = canvas;
  c.fillStyle = tile.dark ? '#23385a' : '#e9e7e3';
  c.fillRect(0,0,w,h);
  c.fillStyle = tile.dark ? '#223353' : '#e4e2de';
  for (let j = 0; j < h; j += 14) {
    for (let i = j % 28 ? 0 : 14; i < w; i += 28) c.fillRect(i, j, 14, 14);
  }
  const size = Math.min(w * .84 / sprite.width, h * .83 / sprite.height);
  const factor = Math.min(size, tile.dark ? 6 : 3.8);
  drawFrame(c, sprite, frame, w / 2, h / 2, factor);
}

export function createGallery({ sprites, stages, patterns, stageFor }, state, launchLink) {
  const picker = byId('campaign');
  for (const { stage, name } of stages) picker.add(new Option(stage + ' · ' + name, stage));
  const order = [...patterns.keys(), ...[...sprites.keys()].filter(key => !patterns.has(key))];
  const chosenStage = () => stages.find(item => item.stage === picker.value);
  const studio = createStudio(id => {
    state.stage = id;
    updateLaunch();
  });
  let items = [], tiles = [], groupId, current, page;
  let running = !reduced.matches, index = 0, time = 0, elapsed = 0;
  const thumb = byId('timeline'), play = byId('toggle');
  const active = () => !byId('gallery').hidden;
  const watch = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const tile = tiles.find(item => item.canvas === entry.target);
      if (!tile) continue;
      tile.visible = entry.isIntersecting;
      if (tile.visible) {
        loadStrip(tile.sprite).then(() => sample(tile, tile.sprite === current ? index : 0))
          .catch(() => { tile.button.title = 'Select to retry loading this sprite'; });
      }
    }
  }, { rootMargin: '200px' });

  function changePlayback(on) {
    running = on;
    playIcon(play, on, 'animation');
  }

  function seek(frame) {
    index = (frame + current.frames) % current.frames;
    const number = index + 1;
    thumb.value = number;
    thumb.style.setProperty('--progress', (index * 100 / (current.frames - 1)) + '%');
    thumb.setAttribute('aria-valuetext', number + ' of ' + current.frames);
    setText('counter', padded(number) + ' / ' + padded(current.frames));
    studio.draw(index);
  }

  function stopAt(frame) {
    changePlayback(false);
    time = 0;
    seek(frame);
  }

  function updateLaunch() {
    byId('fly').href = launchLink(current);
  }

  function detail() {
    const directional = current.playback === 'heading';
    byId('name').classList.toggle('compact', current.name.length > 9);
    const home = stages.find(item => item.boss === current.id);
    setText('kind', home ? 'Boss · ' + home.stage : badge(current));
    byId('home-stage').hidden = !home;
    setText('home-stage', home?.name ?? '');
    byId('design').hidden = current.kind !== 'boss';
    setText('name', current.name);
    setText('detail', current.description ?? descriptions[current.id]);
    setText('size', current.width + ' × ' + current.height);
    setText('frames', current.frames);
    setText('count-label', directional ? 'Headings' : 'Frames');
    setText('rate-label', directional ? 'Angle step' : 'Frame rate');
    setText('rate', directional ? '11.25°' : current.fps + ' fps');
    byId('png').href = 'sprites/' + current.id + '.png';
    byId('png').download = current.id + '.png';
    byId('fly').querySelector('span').textContent =
      { enemy: 'Try pattern', boss: 'Try pattern', player: 'Test flight' }[current.kind] || 'See in flight';
    updateLaunch();
  }

  function select(sprite, fromList = false) {
    current = sprite;
    state[page] = sprite.id;
    if (sprite.kind === 'player') state.pilot = sprite.id;
    if (['boss','enemy'].includes(sprite.kind)) {
      state.enemy = sprite.id;
      state.stage = Number(picker.value) || stageFor(sprite.id, state.stage);
      if (studio.backdrop && studio.backdrop !== state.stage) studio.choose(state.stage);
    }
    time = 0;
    thumb.max = sprite.frames;
    detail();
    studio.set(sprite);
    byId('player').setAttribute('aria-busy', String(!sprite.image));
    if (!sprite.image) {
      loadStrip(sprite).then(() => {
        if (sprite !== current) return;
        byId('player').setAttribute('aria-busy', 'false');
        studio.refresh();
        const tile = tiles.find(t => t.sprite === sprite);
        if (tile) sample(tile, index);
      }).catch(() => {
        if (sprite !== current) return;
        byId('player').setAttribute('aria-busy', 'false');
        setText('detail', 'The artwork could not load. Select the sprite again to retry.');
      });
    }
    seek(0);
    for (const tile of tiles) {
      tile.button.setAttribute('aria-pressed', tile.sprite === current);
      sample(tile, tile.sprite === current ? 0 : Math.floor(tile.sprite.frames / 3));
    }
    if (fromList) {
      const suffix = picker.value ? '/' + picker.value : '';
      history.replaceState(null, '', '#' + page + '/' + current.id + suffix);
      if (byId('player').getBoundingClientRect().top < -28) {
        byId('content').scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth' });
      }
    }
  }

  function entry(sprite) {
    const button = document.createElement('button');
    button.className = 'tile';
    button.innerHTML = '<canvas aria-hidden="true"></canvas><svg aria-hidden="true"><use href="#select"/></svg>';
    button.append(document.createTextNode(sprite.name));
    button.onclick = () => select(sprite, true);
    byId('roster').append(button);
    const canvas = button.firstChild;
    canvas.width = 280;
    canvas.height = matchMedia('(max-width:520px)').matches ? 280 : 200;
    watch.observe(canvas);
    return { button, canvas, sprite, dark: !aircraft(sprite), visible: false, frame: -1 };
  }

  function filter(id, fromList = true) {
    groupId = id;
    if (id !== 'stage') picker.value = '';
    const route = chosenStage();
    for (const button of byId('filters').children)
      button.setAttribute('aria-pressed', button.value === id);
    watch.disconnect();
    byId('roster').replaceChildren();
    const roster = route ? [route.boss, ...route.enemies].map(key => sprites.get(key))
      : items.filter(s => id === 'all' || group(s) === id);
    tiles = roster.map(entry);
    if (fromList) {
      const keep = !route && roster.includes(current);
      select(keep ? current : roster[0], true);
    }
  }

  picker.onchange = () => {
    if (picker.value) studio.choose(Number(picker.value));
    filter(picker.value ? 'stage' : 'all');
  };

  function setGroups() {
    byId('filters').replaceChildren();
    for (const [id, title] of rosterGroups[page]) {
      const button = document.createElement('button');
      button.value = id;
      const count = items.filter(s => id === 'all' || group(s) === id).length;
      button.append(title);
      const small = document.createElement('span');
      small.textContent = count;
      button.append(small);
      button.onclick = () => filter(id);
      byId('filters').append(button);
    }
  }

  function open(tab, id, stage) {
    const changed = tab !== page;
    page = tab;
    const hangar = page === 'hangar';
    picker.hidden = !hangar;
    items = order.map(id => sprites.get(id)).filter(s => aircraft(s) === hangar);
    const sprite = items.find(s => s.id === id) || items.find(s => s.id === state[page]) || items[0];
    setText('roster-title', hangar ? 'Sprite roster' : 'Shots & effects');
    if (changed) setGroups();
    const route = hangar && stages.find(s => s.stage === stage && [s.boss, ...s.enemies].includes(sprite.id));
    if (route) {
      picker.value = route.stage;
      studio.choose(Number(stage));
      filter('stage', false);
    } else if (changed || (groupId !== 'all' && groupId !== group(sprite))) {
      filter('all', false);
    }
    select(sprite);
    changePlayback(running);
  }

  function tick(ms) {
    if (!running || !active()) return;
    const delta = ms * Number(byId('speed').value) / 1000;
    elapsed += delta;
    time += delta * current.fps;
    if (time >= 1) {
      seek(index + Math.floor(time));
      time %= 1;
    }
    for (const tile of tiles) {
      const { sprite } = tile;
      sample(tile, current === sprite ? index : Math.floor(elapsed * sprite.fps) % sprite.frames);
    }
  }

  function step(delta) {
    stopAt(index + delta);
    const selected = tiles.find(t => t.sprite === current);
    if (selected) sample(selected, index);
  }

  byId('prev').onclick = () => step(-1);
  byId('next').onclick = () => step(1);
  thumb.oninput = () => step(Number(thumb.value) - 1 - index);
  play.onclick = () => changePlayback(!running);
  reduced.addEventListener('change', () => { if (reduced.matches) changePlayback(false); });
  document.addEventListener('keydown', event => {
    if (!active() || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') studio.enlarge(false);
    if (event.target.closest('select,input') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
    if (event.code === 'Space' && !event.target.closest('button,a')) {
      event.preventDefault();
      if (!event.repeat) changePlayback(!running);
    }
  });
  window.addEventListener('resize', () => {
    if (!active()) return;
    for (const tile of tiles) {
      tile.canvas.height = matchMedia('(max-width:520px)').matches ? 280 : 200;
      tile.size = 0;
      sample(tile, tile.frame);
    }
  });
  return { open, tick, close: () => studio.enlarge(false) };
}
