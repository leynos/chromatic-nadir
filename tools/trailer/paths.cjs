//! All film inputs belong to this checkout. Only target/trailer holds render output.
'use strict';

const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'target', 'trailer');
const art = path.join(root, 'assets', 'combat');
const reference = path.join(root, 'reference');
const captions = path.join(root, 'docs', 'chromatic-nadir.srt');
const mix = path.join(output, 'sound', 'mix.wav');

// For example, camera 1 supplies target/trailer/shots/view1.rgba.
function capture(id) {
  return path.join(output, 'shots', `view${id}.rgba`);
}

// For example, cut 0 is the opening cover, stored as cut00.mp4.
function clip(index) {
  return path.join(output, 'cuts', `cut${String(index).padStart(2, '0')}.mp4`);
}

module.exports = {root, output, art, reference, captions, mix, capture, clip};
