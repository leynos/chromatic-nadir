//! Export two real Scarab counterexamples as a portable offline replay.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { createField, stepField } from '../../field.mjs';
import { BEAT, order } from '../search/tapes.mjs';
import { replay } from '../state/witness.mjs';
import { setup } from '../state/search.mjs';
import { edit, ROOT } from '../tuning/arena.mjs';
import { verify } from '../tuning/audit.mjs';
import { flights } from '../tuning/discovery.mjs';

const directory = '../../../../assets/combat/';
const read = path => readFileSync(new URL(path, import.meta.url));
const scarab = flights().find(p => p.id === 'scarab');

// Pixel indices have one zero representation across the JSON boundary.
function pixel(coordinate) {
  const index = Math.round(coordinate);
  return Object.is(index, -0) ? 0 : index;
}

// A presentation snapshot contains no future inputs. Retain the already
// quantized strip heading, so the page never has to approximate the physics.
function snapshot({ tick, player, enemy, hit, bullets }) {
  const position = ({ x, y }) => [pixel(x), pixel(y)];
  return {
    tick, player: position(player), enemy: position(enemy), focus: player.focus,
    hit: hit?.id ?? null,
    shots: bullets.map(b => {
      const heading = Math.round(Math.atan2(b.vx, b.vy) * 16 / Math.PI);
      const frame = b.shot === 'round' ? -1 : (heading + 32) % 32;
      return [b.id, ...position(b), frame, b.age];
    })
  };
}

function route(pattern, seed, start, end, command) {
  const f = createField(pattern, seed);
  const frames = [];
  while (true) {
    if (f.tick >= start) frames.push(snapshot(f));
    if (f.tick === end || f.hit) return frames;
    stepField(f, order(command(f.tick)));
  }
}

function converging() {
  const { witness } = JSON.parse(read('../state/evidence.json'));
  const check = replay(setup(scarab, 3000, 'authored'), 'SSL', 'LLR', 'SSL');
  if (!isDeepStrictEqual(witness, { ...check, positionPrediction: null })) {
    throw new Error('The two histories no longer match the checked example');
  }
  return witness.routes.map(({ prefix }) => {
    const word = prefix + witness.suffix;
    return route(scarab, witness.seed, witness.start, witness.end, tick =>
      word[Math.floor((tick - witness.start) / BEAT)] ?? 'S');
  });
}

function transfer() {
  const selection = verify(read('../tuning/choices.json')).find(t => t.id === scarab.id);
  const keys = new Set(selection.arms.filter(a => a.method === 'respond').map(a => a.key));
  if (!isDeepStrictEqual(keys, new Set(['-3,0']))) throw new Error('Unexpected Scarab selection');
  return [264, 288].map(start => [ROOT, ...keys].map(key =>
    route(edit(scarab, key), 8185, 228, 360, t => t < start ? 'S' : 'R')));
}

/** Return the exact two histories and both transfer pairs, e.g. studies()[0][0][0].tick is 114. */
export function studies() {
  const pairs = [converging(), ...transfer()];
  const endpoints = pairs.map(pair => pair.map(frames => frames.at(-1).tick));
  if (!isDeepStrictEqual(endpoints, [[366,261],[360,313],[268,360]])) {
    throw new Error('Unexpected replay length');
  }
  return pairs;
}

function images() {
  const ids = ['scarab','miki','focus','core','round','dart','compass'];
  const { sprites } = JSON.parse(read(directory + 'manifest.json'));
  return ids.map(id => {
    const sprite = sprites.find(s => s.id === id);
    const png = read(directory + id + '.png').toString('base64');
    return { ...sprite, url: 'data:image/png;base64,' + png };
  });
}

/** Pack one offline page, e.g. use node export.mjs with stdout redirected to a new HTML file. */
export function page() {
  const data = JSON.stringify({ pairs: studies(), sprites: images() }).replaceAll('<', '\\u003c');
  return read('study.html').toString()
    .replace('/* STYLES */', () => read('study.css').toString())
    .replace('/* FLIGHTS */', () => data)
    .replace('/* PLAYER */', () => read('play.js').toString());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(page());
}
