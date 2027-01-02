//! Exercise the actual arrangement, meter readings and picture-length contract.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { check, filter } = require('./meter.cjs');
const { session } = require('./bank.cjs');

const root = join(__dirname, '../../..');
const source = join(root, 'assets/preview');

test('the 64 bars regenerate the published notes, twelve presets and RMIDI', (t) => {
  const target = join(root, 'target');
  mkdirSync(target, { recursive: true });
  const run = mkdtempSync(join(target, 'test-score-'));
  t.after(() => rmSync(run, { recursive: true, force: true }));
  execFileSync(process.execPath, [join(__dirname, 'score.cjs'), run], {
    cwd: run,
    timeout: 30_000,
    maxBuffer: 1024 * 1024,
  });
  for (const suffix of ['mid', 'rmi']) {
    const name = 'three-up-three-home.' + suffix;
    const actual = readFileSync(join(run, name));
    const expected = readFileSync(join(source, name));
    assert.ok(expected.equals(actual), name + ' must reproduce byte for byte');
  }
});

test('a damaged sound bank cannot become an empty arrangement', () => {
  const score = readFileSync(join(source, 'three-up-three-home.rmi'));
  assert.equal(session(score).toString('ascii', 8, 12), 'sfbk');
  assert.throws(() => session(score.subarray(0, -1)), /truncated sound bank/);
  assert.throws(() => session(Buffer.from('RIFF1234WAVE')), /expected RMIDI/);
});

test('the second pass uses the first pass measurements including the offset', () => {
  const data = {
    input_i: '-18.19',
    input_tp: '-3.59',
    input_lra: '1.60',
    input_thresh: '-28.25',
    target_offset: '-0.04',
  };
  const log = () => 'ffmpeg\n' + JSON.stringify(data) + '\n';
  assert.equal(
    filter(log()),
    'loudnorm=I=-14.8:LRA=8:TP=-1.5:linear=true:' +
      'measured_I=-18.19:measured_TP=-3.59:measured_LRA=1.60:measured_thresh=-28.25:offset=-0.04',
  );
  data.input_tp = '-inf';
  assert.throws(() => filter(log()), /invalid measurement measured_TP/);
  assert.throws(() => filter('no data'), /expected loudnorm/);
});

test('reject a missing frame of sound, unexpected streams or the wrong format', () => {
  const stream = {
    codec_name: 'pcm_s24le',
    channels: 2,
    sample_rate: '48000',
    time_base: '1/48000',
    duration_ts: 4_915_200,
  };
  assert.doesNotThrow(() => check([stream]));
  assert.throws(() => check([{ ...stream, duration_ts: 4_914_400 }]), /102.4 seconds/);
  assert.throws(() => check([{ ...stream, channels: 1 }]), /stereo/);
  assert.throws(() => check([stream, stream]), /one stream/);
});

test('every sound event falls inside the edit', () => {
  const { sounds } = require('../cues.json');
  assert.equal(sounds.length, 676);
  for (const [frame, key, pan, gain] of sounds) {
    assert.ok(Number.isInteger(frame) && frame >= 0 && frame < 6144, 'cue frame ' + frame);
    assert.match(key, /^[a-z]+$/);
    assert.ok(Number.isFinite(pan), 'finite position for ' + key);
    assert.ok(Number.isFinite(gain) && gain > 0, 'positive gain for ' + key);
  }
});
