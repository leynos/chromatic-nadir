//! A cut owns its scenery handles. The opening wipe may hold one previous image.
'use strict';

const fs = require('node:fs');
const {capture} = require('./paths.cjs');
const {timeline} = require('./timeline.cjs');
const {flight} = require('./rehearsal.cjs');
const {page, turn} = require('./pages.cjs');
const {play} = require('./play.cjs');
const {paper} = require('./paper.cjs');
const {loadAssets, createCanvas} = require('./ink.cjs');

const WIDTH = 2560,
  HEIGHT = 1440;
const SCENERY_BYTES = 480 * 720 * 4;

// A card after a flight, such as cut 6, needs the last frame of that flight.
function scenes(index) {
  const current = timeline[index],
    prior = timeline[index - 1];
  return prior && (current.file || prior.file) ? [current, prior] : [current];
}

function checkCapture(cut) {
  const file = capture(cut.id);
  const actual = fs.statSync(file).size;
  const expected = SCENERY_BYTES * cut.frames;
  if (actual !== expected) throw Error(`${file} needs ${expected} bytes, got ${actual}`);
}

async function paintScene(cut, g, art, handles) {
  if (cut.file) {
    art[cut.file] = await paper(cut.file);
    if (cut.file === 'intro') art.sky = await paper('sky');
    return (t) => page(g, art, cut.file, t, cut.frames);
  }
  checkCapture(cut);
  for (const key of [`left${cut.pilot}`, `right${cut.stage}`]) art[key] = await paper(key);
  const replay = flight(cut);
  const fd = fs.openSync(capture(cut.id), 'r');
  handles.push(fd);
  return (t) => play(g, art, cut, replay[t], fd);
}

async function painter(index, handles) {
  const [current, before] = scenes(index);
  const canvas = createCanvas(WIDTH, HEIGHT);
  const g = canvas.getContext('2d');
  g.scale(2, 2);
  const art = await loadAssets(current, before);
  const draw = await paintScene(current, g, art, handles);
  const prior = before && (await paintScene(before, g, art, handles));
  const change = current.file === 'intro' || before?.file === 'intro' ? 12 : 14;
  return (t) => {
    draw(t);
    if (prior && t < change) turn(g, (t + 1) / change, () => prior(before.frames - 1));
    return canvas;
  };
}

// For example, passing [27] captures only frame 27. The consumer must finish
// reading each canvas before requesting the next frame from this generator.
async function* pictures(index, selection) {
  const handles = [];
  try {
    const draw = await painter(index, handles);
    const frames = selection ?? Array.from({length: timeline[index].frames}, (_, i) => i);
    for (const frame of frames) yield draw(frame);
  } finally {
    for (const fd of handles) fs.closeSync(fd);
  }
}

module.exports = {pictures, scenes, checkCapture, WIDTH, HEIGHT};
