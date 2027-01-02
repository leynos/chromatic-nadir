// A visitor can take over the exact same control stream at any tick.
import { bitmap, byId, icon, loadStrip, padded, playIcon, reduced, setText, stageNames, tactics } from './art.mjs';
import { createField, RULES, stepField } from './field.mjs';
import { fireControl } from './paint.mjs';
import { crossing } from './crossing.mjs';
import { flightPattern } from './campaign.mjs';

const profiles = {
  miki: 'Five needles cover a wide arc. Focus to gather the stream down the centre.',
  jo: 'Steer the twin nozzles by moving sideways. Focus to lock their angle as you turn.',
  ren: 'A beam pierces the whole column. Focus to charge it into a wider shaft of light.'
};
const keys = new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Shift','a','s','d','w']);
const clamp = (v, max) => Math.max(-max, Math.min(max, v));

function decode(tape) {
  return tape.inputs.flatMap(([length, dx, dy, focus]) =>
    Array(length).fill({ dx, dy, focus }));
}

export function createFlight({ sprites, patterns, tapes, campaign, stages, stageFor }, state, targetLink) {
  const enemy = byId('enemy'), stage = byId('stage'), screen = byId('battle');
  const run = byId('run'), control = byId('control'), message = byId('contact');
  const focusKey = byId('focusing'), fireKey = byId('firing');
  const pressed = new Set();
  const comparison = crossing(sprites, patterns.get('bastion'));
  let field, path, guns, timer, terrain, target, stageRequest = 0, opponentRequest = 0;
  let running = !reduced.matches, manual = false, firing = true, focus = false, wings = false;
  const active = () => !byId('flight-view').hidden;
  const stopped = () => !!field.hit;
  const address = () => history.replaceState(null, '', targetLink() + (wings ? '/wings' : ''));

  function paint() {
    guns.paint(screen, sprites, field, state.pilot, terrain, firing, wings);
    screen.dataset.tick = field.tick;
    setText('flight-time', 'Tick ' + String(field.tick).padStart(3, '0'));
    focusKey.setAttribute('aria-pressed', manual ? focus || pressed.has('Shift') : field.player.focus);
  }

  function tell(text) {
    message.textContent = text;
    message.hidden = !text;
  }

  function playback(on) {
    running = on;
    if (stopped()) icon(run, 'play', 'Try again');
    else playIcon(run, running, 'flight');
  }

  function setMode(isManual) {
    manual = isManual;
    focus = isManual && field.player.focus && !pressed.size;
    setText('control', isManual ? 'Watch route' : 'Take control');
    setText('mode-title', isManual ? 'You have control' : 'Recorded route');
    setText('mode-help', isManual
      ? 'Use the arrow keys or drag to steer. Hold Shift or tap Focus to slow down. Only the white dot can be hit. Space pauses.'
      : 'Watch a 12-second self-play loop. Take over at any point with the arrow keys or a drag. Pilot fire is for show.');
  }

  function reset() {
    const tape = tapes[state.enemy];
    path = decode(tape);
    field = createField(flightPattern(patterns.get(state.enemy), campaign), tape.seed);
    guns = fireControl();
    timer = 0;
    tell('');
    pressed.clear();
    target = null;
    focus = false;
    paint();
    playback(running);
  }

  function restart() {
    reset();
    playback(true);
  }

  function toggle() {
    if (stopped()) restart();
    else playback(!running);
  }

  function manualInput() {
    const down = (arrow, key) => Number(pressed.has('Arrow' + arrow) || pressed.has(key));
    const focused = focus || pressed.has('Shift');
    const speed = focused ? RULES.focusedSpeed : RULES.speed;
    function toward(offset) {
      return clamp(Math.trunc(offset / speed), 1);
    }
    const dx = target ? toward(target.x - field.player.x) : down('Right','d') - down('Left','a');
    const dy = target ? toward(target.y - field.player.y) : down('Down','s') - down('Up','w');
    return { dx, dy, focus: focused };
  }

  function simulate(input) {
    stepField(field, input);
    guns.step(field, state.pilot, input, firing, wings);
  }

  function tick(elapsed) {
    comparison.tick(elapsed);
    if (!active() || !running || stopped() || !sprites.get(state.enemy).image) return;
    timer += elapsed * RULES.hz / 1000;
    if (timer < 1) return;
    while (timer >= 1) {
      if (!manual && field.tick === path.length) {
        const rest = timer;
        reset();
        timer = rest;
      }
      timer--;
      simulate(manual ? manualInput() : path[field.tick]);
      if (stopped()) {
        tell('Contact at tick ' + field.hit.tick + ' · Press play to retry');
        playback(false);
        break;
      }
    }
    paint();
  }

  function pilot(id) {
    state.pilot = id;
    const sprite = sprites.get(id);
    setText('pilot-name', sprite.name);
    setText('weapon', profiles[id]);
    for (const button of byId('pilots').children) {
      button.setAttribute('aria-pressed', button.value === id);
    }
    if (field) {
      guns = fireControl();
      paint();
    }
  }

  function destination() {
    const chosen = stages[state.stage - 1];
    const home = chosen.boss === state.enemy;
    const next = home ? stages[state.stage % stages.length] : chosen;
    const jump = byId('stage-boss');
    jump.textContent = (home ? 'Next boss' : 'Stage boss') + ' · ' + sprites.get(next.boss).name + ' →';
    jump.value = next.boss;
  }

  function opponent(id) {
    state.enemy = enemy.value = id;
    const spec = patterns.get(id);
    setText('attack', sprites.get(id).weapon);
    setText('tactic', campaign[id]?.hint ?? tactics[id]);
    setText('cycle', (spec.cycle / RULES.hz).toLocaleString('en-GB') + ' s');
    setText('density', spec.rules.reduce((n,r) => n + r.times * r.count, 0));
    setText('seed', tapes[id].seed);
    reset();
    setMode(manual);
    destination();
    const request = ++opponentRequest;
    const sprite = sprites.get(id);
    if (sprite.image) return;
    tell('Loading ' + sprite.name + '…');
    loadStrip(sprite).then(() => {
      if (request !== opponentRequest) return;
      tell('');
      paint();
    }).catch(() => {
      if (request === opponentRequest) tell('Could not load ' + sprite.name + '. Choose another opponent.');
    });
  }

  async function backdrop(id) {
    state.stage = id;
    destination();
    stage.value = String(id);
    const request = ++stageRequest;
    terrain = null;
    paint();
    try {
      const image = await bitmap('fields/' + padded(id) + '.webp');
      if (request !== stageRequest) return;
      terrain = image;
      comparison.scenery(image);
      if (!stopped() && sprites.get(state.enemy).image) tell('');
      paint();
    } catch {
      if (request === stageRequest) tell('Stage unavailable. Choose another stage.');
    }
  }

  function takeover() {
    if (!manual) {
      setMode(true);
      focus = false;
    }
    if (!stopped()) playback(true);
  }

  function point(event) {
    const rect = screen.getBoundingClientRect();
    target = { x: (event.clientX - rect.left) / rect.width * RULES.width,
      y: (event.clientY - rect.top) / rect.height * RULES.height };
  }

  function release() {
    target = null;
    pressed.clear();
  }

  function key(event) {
    if (!active() || document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest('select,input')) return;
    if (event.code === 'Space' && !event.target.closest('button,a')) {
      event.preventDefault();
      if (!event.repeat) toggle();
    }
    const name = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (!keys.has(name)) return;
    event.preventDefault();
    if (event.repeat) return;
    takeover();
    pressed.add(name);
  }

  function pilots() {
    Object.keys(profiles).forEach((id, i) => {
      const button = document.createElement('button');
      button.className = 'portrait';
      button.value = id;
      button.style.setProperty('--x', i * 50 + '%');
      button.append(document.createElement('span'), sprites.get(id).pilot);
      button.onclick = () => { pilot(id); address(); };
      byId('pilots').append(button);
    });
  }

  function fly(id) {
    const home = stageFor(id, state.stage);
    opponent(id);
    if (home !== state.stage) backdrop(home);
    address();
  }
  enemy.onchange = () => fly(enemy.value);
  byId('stage-boss').onclick = event => fly(event.currentTarget.value);
  stage.onchange = () => { backdrop(Number(stage.value)); address(); };
  const menus = [
    ['Stage bosses', stages.map(s => s.boss)],
    ['Shared enemies', [...patterns.keys()].filter(id => campaign[id] && sprites.get(id).kind === 'enemy')],
    ['Original flights', [...patterns.keys()].filter(id => !campaign[id])]
  ];
  for (const [label, ids] of menus) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const id of ids) {
      const route = stages.find(s => s.boss === id);
      group.append(new Option((route ? route.stage + ' · ' : '') + sprites.get(id).name, id));
    }
    enemy.append(group);
  }
  stageNames.forEach((name, i) => {
    if (i) stage.add(new Option(padded(i) + '  ·  ' + name, i));
  });
  pilots();
  run.onclick = toggle;
  byId('reset').onclick = () => { reset(); };
  control.onclick = () => {
    if (manual) { setMode(false); restart(); }
    else takeover();
    screen.focus({ preventScroll: true });
  };
  fireKey.onclick = () => {
    firing = !firing;
    fireKey.setAttribute('aria-pressed', firing);
    guns = fireControl();
    paint();
  };
  byId('wings').onclick = () => {
    wings = !wings;
    byId('wings').setAttribute('aria-pressed', wings);
    guns = fireControl();
    paint();
    address();
  };
  focusKey.onclick = () => {
    const previous = manual ? focus : field.player.focus;
    if (!manual) takeover();
    focus = !previous;
    paint();
  };
  screen.onpointerdown = event => {
    screen.setPointerCapture(event.pointerId);
    takeover();
    point(event);
  };
  screen.onpointermove = event => {
    if (screen.hasPointerCapture(event.pointerId)) point(event);
  };
  screen.onlostpointercapture = () => { target = null; };
  document.addEventListener('keydown', key);
  document.addEventListener('keyup', e => pressed.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
  window.addEventListener('blur', release);
  reduced.addEventListener('change', () => { if (field && reduced.matches) playback(false); });

  function open(enemyId, pilotId, stageId, option) {
    manual = false;
    wings = option === 'wings';
    firing = true;
    fireKey.setAttribute('aria-pressed', firing);
    byId('wings').setAttribute('aria-pressed', wings);
    running = !reduced.matches;
    comparison.show();
    pilot(Object.hasOwn(profiles, pilotId) ? pilotId : state.pilot);
    opponent(patterns.has(enemyId) ? enemyId : state.enemy);
    backdrop(stageNames[Number(stageId)] && Number(stageId) > 0 ? Number(stageId) : stageFor(state.enemy, state.stage));
  }
  return { tick, open, close() { release(); comparison.pause(); } };
}
