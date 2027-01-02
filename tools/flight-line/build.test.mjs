//! Verify the built static tree and rehearse the routes with its own modules.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { page } from '../danmaku/graphs/replay/export.mjs';
import { HORIZON, inputs } from '../danmaku/trials/match.mjs';
import { stitch } from './fields.mjs';

const root = new URL('../../', import.meta.url);
const site = new URL('target/flight-line/', root);
const built = file => readFileSync(new URL(file, site));
const data = name => JSON.parse(built(name + '.json'));
const source = file => readFileSync(new URL(file, root));

/** Compare the public download with the file someone would use in the game. */
function matches(file, original) {
  assert.ok(built(file).equals(source(original)), file + ' differs from ' + original);
}

test('the two cameras must agree across every pixel of their shared area', () => {
  const frame = 480 * 640 * 4;
  const pair = Buffer.alloc(2 * frame);
  pair[0] = 1;
  pair[pair.length - 1] = 2;
  const image = stitch(pair, 640);
  assert.equal(image.length, 768 * 640 * 4, 'the overlapping columns appear only once');
  assert.equal(image[0], 1, 'the left edge comes from the first camera');
  assert.equal(image.at(-1), 2, 'the right edge comes from the second camera');
  pair[frame] = 3;
  assert.throws(() => stitch(pair, 640), /disagree/, 'a mismatched seam must stop the build');
  assert.throws(() => stitch(pair.subarray(1), 640), /bytes/, 'short captures must fail');
});

test('the last camera stops at the map edge, even for a partial panel', () => {
  const frame = 480 * 640 * 4;
  const stream = Buffer.alloc(4 * frame);
  // A stage 736 rows high needs the second pair at 96, overlapping the first.
  for (const [index, top] of [0, 0, 96, 96].entries()) {
    for (let row = 0; row < 640; row++) {
      const start = index * frame + row * 480 * 4;
      stream.fill((top + row) % 251, start, start + 480 * 4);
    }
  }
  const image = stitch(stream, 736);
  for (const y of [95, 96, 639, 640, 735]) {
    assert.equal(image[y * 768 * 4], y % 251, 'world row ' + y + ' stays in order');
  }
});

test('every local navigation, stylesheet, module and font target is present', () => {
  const index = built('index.html').toString();
  for (const path of ['omake/', 'scarab/', 'chromatic-nadir.zip']) {
    assert.ok(index.includes('href="' + path + '"'), 'missing link to ' + path);
  }
  const links = [...index.matchAll(/(?:src|href)="([^"#]+)"/g)];
  for (const file of readdirSync(site)) {
    if (file.endsWith('.css')) {
      links.push(...built(file).toString().matchAll(/url\(["']?(?!data:)([^"')]+)["']?\)/g));
    }
    if (file.endsWith('.mjs')) {
      links.push(...built(file).toString().matchAll(/from ['"]([^'"]+)['"]/g));
    }
  }
  for (const [, path] of links) {
    assert.ok(new URL(path, site).href.startsWith(site.href), 'outside the site ' + path);
    assert.ok(built(path.endsWith('/') ? path + 'index.html' : path).length, 'empty ' + path);
  }
  for (const name of ['nunito', 'poppins']) {
    assert.match(built('fonts/' + name + '-LICENSE.txt').toString(), /SIL OPEN FONT LICENSE/);
  }
});

test('the download, film, playable study, pilot art, strips and masters ship together', () => {
  matches('chromatic-nadir.zip', 'docs/chromatic-nadir-sprites.zip');
  matches('campaign-fleet.mp4', 'docs/campaign-fleet.mp4');
  matches('art/pilots.webp', 'assets/brand/pilots.webp');
  matches('sprites/manifest.json', 'assets/combat/manifest.json');
  assert.ok(built('scarab/index.html').equals(Buffer.from(page())), 'rebuild the Scarab study');
  const { sprites } = data('sprites/manifest');
  assert.equal(sprites.length, 56, 'the complete roster is available');
  for (const { id, kind } of sprites) {
    matches('sprites/' + id + '.png', 'assets/combat/' + id + '.png');
    if (kind === 'boss') {
      const art = (id === 'bastion' ? '' : 'campaign/masters/') + id + '.webp';
      matches('masters/' + id + '.webp', 'assets/combat/source/' + art);
    }
  }
});

/** Decode the actual WebP payload. Cropping a corrupt image must fail. */
function pixels(path) {
  return execFileSync('magick', [fileURLToPath(new URL(path, site)), '-depth', '8', 'rgba:-'], {
    timeout: 15_000, maxBuffer: 10 * 1024 * 1024
  });
}

test('every swatch shows a complete 440-row crop of its own stage', () => {
  matches('campaign/stages.json', 'assets/combat/campaign/stages.json');
  const { stages } = data('campaign/stages');
  assert.equal(stages.length, 13, 'one scenery pair per campaign stage');
  for (const { stage } of stages) {
    const map = JSON.parse(source('assets/stages/' + stage + '.tmj'));
    const field = pixels('fields/' + stage + '.webp');
    const print = pixels('prints/' + stage + '.webp');
    assert.equal(field.length, 384 * map.height * map.tileheight * 2, 'full field ' + stage);
    assert.equal(print.length, 384 * 440 * 4, 'gallery crop ' + stage);
    assert.equal(field.indexOf(print) % (384 * 4), 0, 'crop aligns to a row in ' + stage);
  }
});

test('Omake pairs each stage with a painting, thumbnail and distinct note', async () => {
  const { stages } = data('campaign/stages');
  const { plates } = await import(new URL('omake/plates.mjs', site));
  for (const name of ['index.html', 'album.css', 'album.mjs', 'plates.mjs']) {
    matches('omake/' + name, 'tools/flight-line/omake/' + name);
  }
  assert.equal(plates.length, stages.length, 'the book covers the full campaign');
  assert.equal(new Set(plates.map(p => p.note)).size, stages.length, 'one note per spread');
  for (const [i, { stage }] of stages.entries()) {
    const { alt, note, position } = plates[i];
    assert.ok(alt.trim() && note.trim(), 'empty description for ' + stage);
    assert.ok(position >= 0 && position <= 100, 'landmark off the map for ' + stage);
    for (const prefix of ['', 'thumb-']) {
      const file = 'omake/' + prefix + stage + '.webp';
      const image = built(file);
      assert.equal(image.toString('ascii', 8, 12), 'WEBP', file);
      assert.equal(image.readUInt32LE(4) + 8, image.length, 'truncated ' + file);
    }
  }
});

test('all 42 recorded routes clear 720 ticks on the shipped flight engine', async () => {
  for (const file of ['field.mjs', 'campaign.mjs']) matches(file, 'tools/danmaku/' + file);
  const { flightPattern } = await import(new URL('campaign.mjs', site));
  const { createField, stepField } = await import(new URL('field.mjs', site));
  const tapes = { ...data('watch'), ...data('campaign/watch') };
  const tactics = data('campaign/tactics');
  const packs = ['patterns', 'campaign/bosses', 'campaign/enemies'];
  const patterns = packs.flatMap(name => data(name).patterns);
  assert.equal(new Set(patterns.map(p => p.id)).size, 42, 'all opponents have patterns');
  for (const pattern of patterns) {
    const { seed, inputs: tape } = tapes[pattern.id];
    const field = createField(flightPattern(pattern, tactics), seed);
    for (const hold of inputs({ ticks: HORIZON, tape })) stepField(field, hold);
    assert.equal(field.hit, null, 'recording hit during ' + pattern.id);
    assert.equal(field.tick, HORIZON, 'incomplete run for ' + pattern.id);
  }
});
