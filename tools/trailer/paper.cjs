//! Rasterize the outlined Summer Edition layouts from local photographs and profile SVGs.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {Resvg} = require('@resvg/resvg-js');
const {createCanvas, loadImage} = require('@napi-rs/canvas');
const {reference, root} = require('./paths.cjs');
const {entries, timeline} = require('./timeline.cjs');

const artwork = path.join(reference, 'kit', 'Chromatic-Nadir', 'art');
const photographs = {
  'pilots.png': path.join(root, 'assets', 'brand', 'pilots.webp'),
  'bondi.png': path.join(artwork, 'bondi.png'),
  'stratosphere.png': path.join(artwork, 'stratosphere.png'),
};
const cards = ['Miki', 'Jo', 'Ren'].map((name) =>
  path.join(reference, 'pilots', `Chromatic-Nadir-${name}.svg`),
);
const folder = path.join(__dirname, 'paper');

async function photo(filename) {
  if (!Object.hasOwn(photographs, filename)) throw Error(`Unknown page photograph ${filename}`);
  const bytes = fs.readFileSync(photographs[filename]);
  if (filename !== 'pilots.png') return bytes;
  // The illustrated pilot plate is shared with Flight Line as lossless WebP.
  const decoded = await loadImage(bytes);
  const canvas = createCanvas(decoded.width, decoded.height);
  canvas.getContext('2d').drawImage(decoded, 0, 0);
  return canvas.toBuffer('image/png');
}

async function layout(key) {
  let svg = fs.readFileSync(path.join(folder, `${key}.svg`), 'utf8');
  const images = new Set(Array.from(svg.matchAll(/xlink:href="([^"]+)"/g), (m) => m[1]));
  for (const filename of images) {
    const bytes = await photo(filename);
    svg = svg.replaceAll(
      `xlink:href="${filename}"`,
      `xlink:href="data:image/png;base64,${bytes.toString('base64')}"`,
    );
  }
  return svg;
}

// A page such as card0 uses the full pilot reference. The score tiles use
// a compact strip at twice their 640 × 64 logical resolution.
async function paper(key) {
  const profile = /^card([0-2])$/.exec(key);
  const svg = profile ? fs.readFileSync(cards[Number(profile[1])]) : await layout(key);
  const fitTo = profile ? {mode: 'width', value: 2560} : {mode: 'zoom', value: 2};
  const raster = new Resvg(svg, {font: {loadSystemFonts: false}, fitTo}).render();
  return loadImage(raster.asPng());
}

// List the external inputs required even when a single test isolates one page.
function sources() {
  const layouts = new Set(['digits', 'sky', 'press', 'selected']);
  for (const {file} of timeline) if (file && !file.startsWith('card')) layouts.add(file);
  for (const {pilot, stage} of entries) {
    layouts.add(`left${pilot}`);
    layouts.add(`right${stage}`);
  }
  const templates = Array.from(layouts, (key) => path.join(folder, `${key}.svg`));
  return [...templates, ...cards, ...Object.values(photographs)];
}

module.exports = {paper, sources};
