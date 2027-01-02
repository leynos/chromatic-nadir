//! Turn FFmpeg's measured loudness into the gain pass, then check the take.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

// FFmpeg prints its meter object after the human-readable stream descriptions.
function filter(log) {
  const start = log.indexOf('{');
  const end = log.lastIndexOf('}');
  assert(start >= 0 && end > start, 'expected loudnorm measurements');
  const data = JSON.parse(log.slice(start, end + 1));
  const options = {
    measured_I: data.input_i,
    measured_TP: data.input_tp,
    measured_LRA: data.input_lra,
    measured_thresh: data.input_thresh,
    offset: data.target_offset,
  };
  const parts = ['loudnorm=I=-14.8:LRA=8:TP=-1.5:linear=true'];
  for (const [key, number] of Object.entries(options)) {
    assert.match(number, /^-?\d+(\.\d+)?$/, 'invalid measurement ' + key);
    parts.push(key + '=' + number);
  }
  return parts.join(':');
}

// A valid take ends on the final picture boundary without padding.
function check(streams) {
  assert.equal(streams.length, 1, 'expected one stream');
  const [take] = streams;
  assert.equal(take.codec_name, 'pcm_s24le', 'expected 24-bit PCM');
  assert.equal(take.channels, 2, 'expected a stereo mix');
  assert.equal(take.sample_rate, '48000', 'expected 48 kHz');
  assert.equal(take.time_base, '1/48000', 'expected sample-aligned timestamps');
  assert.equal(take.duration_ts, 6144 * 800, 'expected exactly 102.4 seconds');
}

if (require.main === module) {
  const report = readFileSync(0, 'utf8');
  if (process.argv[2] === '--check') check(JSON.parse(report).streams);
  else console.log(filter(report));
}

module.exports = { filter, check };
