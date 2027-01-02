//! Pipe one bounded RGBA frame at a time to FFmpeg. Replace only verified media.
'use strict';

const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const {pipeline} = require('node:stream/promises');
const {clip} = require('./paths.cjs');
const {timeline, FPS} = require('./timeline.cjs');
const {pictures, WIDTH, HEIGHT} = require('./compose.cjs');

const limit = 600_000;
const settings = {encoding: 'utf8', timeout: limit, killSignal: 'SIGKILL', maxBuffer: 2_000_000};
const colour = [
  '-color_primaries',
  'bt709',
  '-colorspace',
  'bt709',
  '-color_trc',
  'bt709',
  '-color_range',
  'tv',
];
const flags = ['-v', 'error', '-xerror', '-nostdin', '-y'];

// Probe local inputs, e.g. a cut reports exactly one video stream.
function probe(file, tools) {
  const args = ['-v', 'error', '-show_streams', '-show_chapters', '-of', 'json', file];
  return JSON.parse(execFileSync(tools.probe, args, settings));
}

// Check the selected binaries before starting expensive capture work.
function checkEncoder(tools) {
  const list = execFileSync(tools.encoder, ['-hide_banner', '-encoders'], settings);
  if (!/\blibx264\s/.test(list)) throw Error('Set FFMPEG to an executable with libx264 support');
  execFileSync(tools.probe, ['-version'], settings);
}

// Each 60 Hz picture spans 256 units of the chosen MP4 timescale.
function checkVideo(stream, frames, file) {
  const matches =
    stream?.codec_name === 'h264' &&
    stream.width === WIDTH &&
    stream.height === HEIGHT &&
    stream.pix_fmt === 'yuv420p' &&
    stream.avg_frame_rate === `${FPS}/1` &&
    stream.time_base === '1/15360' &&
    Number(stream.start_time) === 0 &&
    Number(stream.duration_ts) === frames * 256 &&
    Number(stream.nb_frames) === frames &&
    stream.color_space === 'bt709' &&
    stream.color_range === 'tv';
  if (!matches) throw Error(`Expected ${frames} frames of 1440p60 BT.709 video in ${file}`);
}

// A ready clip is a single H.264 track. There is no per-cut audio lead-in.
function checkClip(file, index, tools) {
  const {streams} = probe(file, tools);
  if (streams.length !== 1) throw Error(`Expected one video stream in ${file}`);
  checkVideo(streams[0], timeline[index].frames, file);
}

// Write into the destination filesystem, e.g. a partial cut never replaces its predecessor.
async function replace(file, write) {
  const folder = path.dirname(file);
  fs.mkdirSync(folder, {recursive: true});
  const tmp = fs.mkdtempSync(path.join(folder, '.render-'));
  const pending = path.join(tmp, path.basename(file));
  try {
    await write(pending);
    fs.renameSync(pending, file);
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
  }
}

async function* pixels(index) {
  for await (const canvas of pictures(index)) {
    const bytes = canvas.data();
    if (bytes.length !== WIDTH * HEIGHT * 4) throw Error(`Incomplete frame in cut ${index}`);
    // A pipe can still be draining when the next draw overwrites the canvas.
    yield Buffer.from(bytes);
  }
}

async function encode(index, pending, tools) {
  const args = [
    ...flags,
    '-threads',
    '1',
    '-f',
    'rawvideo',
    '-s',
    `${WIDTH}x${HEIGHT}`,
    '-pix_fmt',
    'rgba',
    '-r',
    String(FPS),
    '-i',
    'pipe:0',
    '-an',
    '-filter_threads',
    '2',
    '-vf',
    'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1',
    '-c:v',
    'libx264',
    '-threads',
    '5',
    '-crf',
    '15.5',
    '-preset',
    'fast',
    '-g',
    '120',
    '-keyint_min',
    '24',
    '-bf',
    '2',
    '-video_track_timescale',
    '15360',
    ...colour,
    '-bsf:v',
    'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0:sample_aspect_ratio=1/1',
    '-movflags',
    '+faststart+write_colr',
    pending,
  ];
  const encoder = spawn(tools.encoder, args, {
    stdio: ['pipe', 'ignore', 'inherit'],
    timeout: limit,
    killSignal: 'SIGKILL',
  });
  const exit = once(encoder, 'close');
  const input = pipeline(pixels(index), encoder.stdin);
  try {
    const [[code, signal]] = await Promise.all([exit, input]);
    if (code !== 0) throw Error(`FFmpeg exited with ${signal ?? code} for cut ${index}`);
  } catch (error) {
    encoder.kill('SIGKILL');
    await Promise.allSettled([exit, input]);
    throw error;
  }
}

// For example, cut 0 produces a silent, 192-frame cover animation.
async function encodeClip(index, tools) {
  const file = clip(index);
  await replace(file, async (pending) => {
    await encode(index, pending, tools);
    checkClip(pending, index, tools);
  });
  console.log(file, timeline[index].frames, 'frames');
}

module.exports = {
  settings,
  colour,
  flags,
  probe,
  checkEncoder,
  checkVideo,
  checkClip,
  replace,
  encodeClip,
};
