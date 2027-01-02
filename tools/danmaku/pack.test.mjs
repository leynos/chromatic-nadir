//! Check the player-facing download against the same sheets, inputs and rules used in trials.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';

const path = name => fileURLToPath(new URL(name, import.meta.url));
const archive = path('../../docs/chromatic-nadir-sprites.zip');
const options = { timeout: 15_000, maxBuffer: 8 * 1024 * 1024 };
const member = name => execFileSync('unzip', ['-p', archive, name], options);
const release = name => readFileSync(path('../../assets/combat/' + name));
const { sprites } = JSON.parse(release('manifest.json'));

function match(name, expected) {
  assert.ok(member(name).equals(expected), 'download differs from the rehearsal at ' + name);
}

test('the offline pack contains the live script, trusted field and nine genuine input tapes', () => {
  execFileSync('unzip', ['-tqq', archive], options);
  match('patterns/field.mjs', readFileSync(path('field.mjs')));
  for (const suffix of ['json', 'dmk']) {
    const name = 'patterns.' + suffix;
    match('patterns/' + name, release(name));
  }
  const tapes = execFileSync(process.execPath, [path('trials/run.mjs'), 'watch'], options);
  assert.deepEqual(release('watch.json'), tapes, 'native built-ins use the same nine recordings');
  match('patterns/watch.json', tapes);
});

test('the offline campaign uses the published routes, attacks and recordings byte for byte', () => {
  match('patterns/campaign.mjs', readFileSync(path('campaign.mjs')));
  match('game/campaign/stages.json', release('campaign/stages.json'));
  for (const file of [
    'enemies.dmk', 'enemies.json', 'bosses.dmk', 'bosses.json', 'tactics.json', 'watch.json'
  ]) {
    const name = 'campaign/' + file;
    match('patterns/' + name, release(name));
  }
});

// Read the animation control chunk before the image data. PNG ancillary
// chunks may be added before it without moving the logical frame boundary.
function animationCount(file) {
  for (let p = 8; p + 12 <= file.length; p += 12 + file.readUInt32BE(p)) {
    const name = file.toString('ascii', p + 4, p + 8);
    if (name === 'IDAT') break;
    if (name === 'acTL') return file.readUInt32BE(p + 8);
  }
  return 0;
}

test('every native strip in the archive has its matching still and animated frame count', () => {
  match('game/manifest.json', release('manifest.json'));
  for (const { id, width, height, frames } of sprites) {
    const file = id + '.png';
    match('game/' + file, release(file));
    for (const [folder, count] of [['stills', 0], ['loops', frames]]) {
      const name = folder + '/' + file;
      const image = member(name);
      assert.equal(image.toString('ascii', 12, 16), 'IHDR', name);
      assert.equal(image.readUInt32BE(16), width, name);
      assert.equal(image.readUInt32BE(20), height, name);
      assert.equal(animationCount(image), count, name);
    }
  }
});
