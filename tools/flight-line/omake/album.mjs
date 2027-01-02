//! Navigate the paired illustrations without reloading the rest of Flight Line.
import { plates } from './plates.mjs';

const find = selector => document.querySelector(selector);
const slider = find('#position');
const dialog = find('dialog');
const painting = find('#painting');
const strip = find('#strip');
const reel = find('.reel');

function scrollRoute() {
  strip.style.objectPosition = 'center ' + (100 - slider.valueAsNumber) + '%';
  find('#distance').value = slider.value + '%';
  slider.setAttribute('aria-valuetext', slider.value + '% of the way north');
}

function showDetail() {
  const detail = find('#large');
  detail.src = painting.src;
  detail.alt = painting.alt;
  dialog.showModal();
}

function addThumbnail({ stage, name }) {
  const link = document.createElement('a');
  link.href = '#' + stage;
  link.title = name;
  link.setAttribute('aria-label', 'Stage ' + stage + ', ' + name);
  const thumb = new Image();
  thumb.src = 'thumb-' + stage + '.webp';
  thumb.alt = '';
  const number = document.createElement('span');
  number.textContent = stage;
  link.append(thumb, number);
  reel.append(link);
}

function openPage(stages, page) {
  const { stage, name } = stages[page];
  const { position, alt, note } = plates[page];
  document.title = name + ' · Early concept art · Chromatic Nadir';
  find('#id').textContent = stage;
  find('#count').textContent = stage + ' / ' + stages.length;
  find('#name').textContent = name;
  find('#note').textContent = note;
  painting.alt = alt;
  painting.src = stage + '.webp';
  strip.src = '../fields/' + stage + '.webp';
  strip.alt = 'The finished ' + name + ' stage in pixel art';
  slider.value = position;
  scrollRoute();
  for (const [i, link] of [...reel.children].entries()) {
    if (i === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

async function start() {
  const response = await fetch('../campaign/stages.json');
  if (!response.ok) throw new Error('The stage list is unavailable.');
  const { stages } = await response.json();
  if (stages.length !== plates.length) throw new Error('The stage list has changed.');
  stages.forEach(addThumbnail);
  // Open on the flypast when no particular illustration was requested.
  const current = () => {
    const page = stages.findIndex(({ stage }) => location.hash === '#' + stage);
    return page === -1 ? 1 : page;
  };
  const turn = delta => {
    const index = (current() + delta + stages.length) % stages.length;
    location.hash = stages[index].stage;
  };
  slider.addEventListener('input', scrollRoute);
  find('#prev').addEventListener('click', () => turn(-1));
  find('#next').addEventListener('click', () => turn(1));
  find('#open').addEventListener('click', showDetail);
  find('#close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  document.addEventListener('keydown', event => {
    if (event.target === slider || dialog.open || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'ArrowLeft') turn(-1);
    if (event.key === 'ArrowRight') turn(1);
  });
  window.addEventListener('hashchange', () => {
    dialog.close();
    openPage(stages, current());
  });
  openPage(stages, current());
  find('#loading').hidden = true;
  find('#spread').hidden = false;
}

start().catch(error => { find('#loading').textContent = 'Could not open the album. ' + error.message; });
