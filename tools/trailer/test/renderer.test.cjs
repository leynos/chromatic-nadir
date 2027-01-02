//! Offline asset and output contracts. No encoder or camera recordings are needed.
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const {readArgs} = require('../render.cjs');
const {output} = require('../paths.cjs');
const {chapterText, checkSound} = require('../assemble.cjs');
const {pictures} = require('../compose.cjs');
const {replace, checkVideo} = require('../video.cjs');

test('cut and local frame selectors reject out-of-bounds and malformed input', () => {
  assert.deepEqual(readArgs(['still', '21', '575']), {mode: 'still', index: 21, frame: 575});
  for (const args of [
    ['still', '21', '576'],
    ['cut', '24'],
    ['cut', '-1'],
    ['cut', '01'],
    ['cut', '1e1'],
    ['still', '1'],
    ['film', 'now'],
    ['__proto__'],
    [],
  ])
    assert.throws(() => readArgs(args), /Usage|must be a decimal integer/, args.join(' '));
});

test('render the actual opening cover and activate its button without a display', async () => {
  const inks = [];
  for await (const canvas of pictures(0, [55, 170])) {
    assert.deepEqual([canvas.width, canvas.height], [2560, 1440]);
    const g = canvas.getContext('2d');
    inks.push([...g.getImageData(220, 1070, 1, 1).data]);
    const [r, gValue, b] = g.getImageData(1820, 250, 1, 1).data;
    assert.ok(b > r && b > gValue, 'cover must include the sky photograph');
  }
  assert.deepEqual(inks, [
    [204, 32, 31, 255],
    [0, 117, 114, 255],
  ]);
});

test('all 19 chapter titles span exactly 6,144 frames, including the final tally', () => {
  const text = chapterText();
  assert.equal(text.match(/^\[CHAPTER\]$/gm)?.length, 19);
  assert.match(text, /START=5184\nEND=5760\ntitle=Carrier engagement/);
  assert.match(text, /END=6144\ntitle=Three home\n$/);
});

test('a one-sample change or a one-frame truncation invalidates the edit', () => {
  const sound = {
    codec_type: 'audio',
    time_base: '1/48000',
    duration_ts: 4915200,
    sample_rate: '48000',
    channels: 2,
  };
  checkSound(sound);
  assert.throws(() => checkSound({...sound, duration_ts: 4915199}), /4915200/);
  const video = {
    codec_name: 'h264',
    width: 2560,
    height: 1440,
    pix_fmt: 'yuv420p',
    avg_frame_rate: '60/1',
    time_base: '1/15360',
    start_time: '0.0',
    duration_ts: 73728,
    nb_frames: '288',
    color_range: 'tv',
    color_space: 'bt709',
  };
  checkVideo(video, 288, 'flight');
  assert.throws(() => checkVideo({...video, nb_frames: '287'}, 288, 'flight'), /288 frames/);
});

test('a failed render preserves an older film and removes the incomplete replacement', async (t) => {
  fs.mkdirSync(output, {recursive: true});
  const dir = fs.mkdtempSync(path.join(output, '.test-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'flight.mp4');
  fs.writeFileSync(file, 'previous');
  await assert.rejects(
    replace(file, (pending) => {
      fs.writeFileSync(pending, 'damaged');
      throw Error('truncated camera');
    }),
    /truncated camera/,
  );
  assert.deepEqual(fs.readdirSync(dir), ['flight.mp4']);
  assert.equal(fs.readFileSync(file, 'utf8'), 'previous');
});
