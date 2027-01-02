//! Render one camera at a time and replace a previous shot only after a complete write.
'use strict';

const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {createWriteStream} = require('node:fs');
const {mkdir, mkdtemp, rename, rm} = require('node:fs/promises');
const {join, resolve} = require('node:path');
const {Readable} = require('node:stream');
const {pipeline} = require('node:stream/promises');
const {select, track} = require('./tracks.cjs');

const target = resolve(__dirname, '../../../target');
const viewer = join(target, 'release', 'map-viewer');
const output = join(target, 'trailer', 'shots');
const bytesPerFrame = 480 * 720 * 4;

/** Bound the output even if the viewer produces too many frames. */
function checkSize(expected) {
  return async function* check(source) {
    let bytes = 0;
    for await (const chunk of source) {
      bytes += chunk.length;
      if (bytes > expected) throw new Error('camera emitted too many bytes');
      yield chunk;
    }
    if (bytes !== expected) throw new Error('received ' + bytes + ' bytes, expected ' + expected);
  };
}

/** Allow the longest view to write 796 MB even on a slow volume. */
function launch(stage) {
  return spawn(viewer, ['capture', String(stage)], {
    stdio: ['pipe', 'pipe', 'inherit'], timeout: 300_000, killSignal: 'SIGKILL',
  });
}

/** A short write, rejected track, or failed child invalidates this whole shot. */
async function render(shot, path, start) {
  const samples = track(shot);
  const child = start(shot.stage);
  const closed = once(child, 'close');
  const input = pipeline(Readable.from([samples]), child.stdin);
  const outputFile = createWriteStream(path, {flags: 'wx'});
  const frames = pipeline(child.stdout, checkSize(shot.frames * bytesPerFrame), outputFile);
  try {
    const [[code, signal]] = await Promise.all([closed, input, frames]);
    if (code !== 0) throw new Error('map-viewer exited with ' + (signal ?? code));
  } catch (error) {
    child.kill('SIGKILL');
    await Promise.allSettled([closed, input, frames]);
    throw error;
  }
}

/**
 * Publish one complete camera file on the same filesystem as its temporary copy.
 * For example, await save(select(['1'])[0], output) replaces view1.rgba.
 * A test can supply a local stand-in for the viewer as the third argument.
 */
async function save(shot, directory, start = launch) {
  const name = 'view' + shot.id + '.rgba';
  const temp = await mkdtemp(join(directory, '.capture-'));
  const pending = join(temp, name);
  try {
    await render(shot, pending, start);
    await rename(pending, join(directory, name));
  } catch (error) {
    throw new Error(name + ' failed. ' + error.message, {cause: error});
  } finally {
    await rm(temp, {recursive: true, force: true});
  }
}

/** Resolve every requested camera number before opening any output. */
async function main(args) {
  const shots = select(args);
  await mkdir(output, {recursive: true});
  for (const shot of shots) {
    await save(shot, output);
    console.log('view' + shot.id + '.rgba', shot.frames, 'frames');
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {save};
