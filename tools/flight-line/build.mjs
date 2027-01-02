//! Assemble the static Flight Line site from the same data as the game.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync,
  rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { page } from '../danmaku/graphs/replay/export.mjs';
import { renderField } from './fields.mjs';
import { buildOmake } from './omake/build.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const target = join(root, 'target');
const destination = join(target, 'flight-line');

// Publish only named inputs. Developer files alongside them are private.
function copy(site, from, to) {
  const output = join(site, to);
  mkdirSync(dirname(output), { recursive: true });
  copyFileSync(join(root, from), output);
}

function copyInterface(site) {
  const pages = [
    'index.html', 'base.css', 'campaign.css', 'flight.css', 'gallery.css',
    'art.mjs', 'crossing.mjs', 'flight.mjs', 'gallery.mjs', 'main.mjs',
    'media.mjs', 'paint.mjs', 'studio.mjs'
  ];
  for (const name of pages) copy(site, 'tools/flight-line/web/' + name, name);
  for (const [family, weights] of [['nunito', [600, 700, 800, 900]], ['poppins', [700, 800]]]) {
    const base = 'fonts/' + family + '-';
    for (const suffix of ['LICENSE.txt', ...weights.map(weight => weight + '.woff2')]) {
      copy(site, 'tools/flight-line/' + base + suffix, base + suffix);
    }
  }
  for (const logo of ['masthead', 'flower', 'three-dots', 'flight-mark']) {
    copy(site, 'reference/kit/Chromatic-Nadir/components/' + logo + '.svg', 'art/' + logo + '.svg');
  }
  copy(site, 'assets/brand/pilots.webp', 'art/pilots.webp');
}

function copySprites(site) {
  copy(site, 'assets/combat/manifest.json', 'sprites/manifest.json');
  const { sprites } = JSON.parse(readFileSync(join(site, 'sprites/manifest.json')));
  for (const { id, kind } of sprites) {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id)) {
      throw new Error('Invalid sprite identifier ' + id);
    }
    copy(site, 'assets/combat/' + id + '.png', 'sprites/' + id + '.png');
    if (kind === 'boss') {
      const folder = id === 'bastion' ? 'source/' : 'source/campaign/masters/';
      copy(site, 'assets/combat/' + folder + id + '.webp', 'masters/' + id + '.webp');
    }
  }
}

function copyFlights(site) {
  for (const script of ['field.mjs', 'campaign.mjs']) copy(site, 'tools/danmaku/' + script, script);
  const packs = [
    'watch', 'patterns', 'campaign/stages', 'campaign/watch',
    'campaign/tactics', 'campaign/bosses', 'campaign/enemies'
  ];
  for (const pack of packs) copy(site, 'assets/combat/' + pack + '.json', pack + '.json');
  copy(site, 'docs/campaign-fleet.mp4', 'campaign-fleet.mp4');
  copy(site, 'docs/chromatic-nadir-sprites.zip', 'chromatic-nadir.zip');
  mkdirSync(join(site, 'scarab'));
  writeFileSync(join(site, 'scarab/index.html'), page());
}

function renderCampaign(site) {
  const { stages } = JSON.parse(readFileSync(join(site, 'campaign/stages.json')));
  if (stages.length !== 13 || stages.some(({ stage }, i) => stage !== String(i + 1).padStart(2, '0'))) {
    throw new Error('Expected stages 01 to 13 in campaign order');
  }
  mkdirSync(join(site, 'prints'));
  mkdirSync(join(site, 'fields'));
  for (const { stage } of stages) {
    console.log('Rendering stage ' + stage);
    renderField(root, site, stage);
  }
}

async function build() {
  mkdirSync(target, { recursive: true });
  const site = mkdtempSync(join(target, '.flight-line-'));
  try {
    copyInterface(site);
    copySprites(site);
    copyFlights(site);
    renderCampaign(site);
    await buildOmake(site);
    rmSync(destination, { recursive: true, force: true });
    renameSync(site, destination);
  } catch (error) {
    rmSync(site, { recursive: true, force: true });
    throw error;
  }
  console.log('Built target/flight-line/');
}

await build();
