// The address identifies a sprite or the opponent, pilot and stage in a flight.
import { byId, loadAssets, padded } from './art.mjs';
import { createGallery } from './gallery.mjs';
import { createFlight } from './flight.mjs';
import { installMedia } from './media.mjs';

function start(assets) {
  const state = { hangar: 'moongate', danmaku: 'round', enemy: 'moongate', pilot: 'miki', stage: 6 };
  installMedia(assets, state);

  function targetLink(sprite) {
    const pilotFor = { needle:'miki', lance:'jo', beam:'ren', pulse:'ren', corona:'ren' };
    const enemyFor = { dart:'wasp', compass:'tern', round:'scarab' };
    const pilot = pilotFor[sprite?.id] || state.pilot;
    const enemy = enemyFor[sprite?.id] || state.enemy;
    const option = sprite?.id === 'bolt' ? '/wings' : '';
    return '#flight/' + enemy + '/' + pilot + '/' + padded(state.stage) + option;
  }

  const gallery = createGallery(assets, state, targetLink);
  const flight = createFlight(assets, state, targetLink);
  const tabs = [...document.querySelectorAll('[data-tab]')];
  let current;
  function route() {
    const [tab, a, b, c, option] = location.hash.slice(1).split('/');
    if (tab === 'content' && current) return;
    const mode = tabs.some(t => t.dataset.tab === tab) ? tab : 'hangar';
    for (const link of tabs) {
      if (link.dataset.tab === mode) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (current) current.close();
    const fly = mode === 'flight';
    current = fly ? flight : gallery;
    byId('gallery').hidden = fly;
    byId('flight-view').hidden = !fly;
    document.title = tabs.find(t => t.dataset.tab === mode).textContent + ' · Chromatic Nadir';
    if (fly) flight.open(a,b,c,option);
    else gallery.open(mode, a, b);
    window.scrollTo(0,0);
  }

  let last = performance.now();
  function animate(now) {
    const ms = Math.min(100, Math.max(0,now - last));
    last = now;
    if (!document.querySelector('dialog[open]')) current.tick(ms);
    requestAnimationFrame(animate);
  }
  byId('status').hidden = true;
  window.addEventListener('hashchange', route);
  route();
  requestAnimationFrame(animate);
}

loadAssets().then(start).catch(error => {
  console.error(error);
  byId('status').hidden = false;
  byId('status').textContent = 'The flight assets could not load. Reload to try again.';
});
