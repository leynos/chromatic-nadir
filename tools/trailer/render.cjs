#!/usr/bin/env node
//! Offline entry point. A cut or still can be built without mixing any audio.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {timeline, entries} = require('./timeline.cjs');
const {output, captions} = require('./paths.cjs');

const usage =
  'Usage: node tools/trailer/render.cjs list | check | still CUT FRAME | cut CUT | film | assemble | verify';

function number(text, limit, label) {
  const value = Number(text);
  if (!/^(0|[1-9][0-9]*)$/.test(text) || !Number.isInteger(value) || value >= limit) {
    throw Error(`${label} must be a decimal integer from 0 to ${limit - 1}`);
  }
  return value;
}

// For example, still 3 75 selects frame 75 of Miki's profile.
function readArgs(args) {
  const [mode, rawIndex, rawFrame] = args;
  const arity = {list: 1, check: 1, still: 3, cut: 2, film: 1, assemble: 1, verify: 1};
  if (!Object.hasOwn(arity, mode) || args.length !== arity[mode]) throw Error(usage);
  const index = rawIndex === undefined ? undefined : number(rawIndex, timeline.length, 'Cut');
  const frame = rawFrame === undefined ? undefined : number(rawFrame, timeline[index].frames, 'Frame');
  return {mode, index, frame};
}

function checkSources() {
  const {sources} = require('./paper.cjs');
  const {art, spritePath} = require('./flight.cjs');
  const files = [captions, ...sources(), ...Object.keys(art).map(spritePath)];
  const missing = files.filter((file) => !fs.statSync(file, {throwIfNoEntry: false})?.isFile());
  if (missing.length) throw Error(`Missing source files\n${missing.join('\n')}`);
}

function checkViews(scenes) {
  for (const scene of scenes.filter((s) => s.stage)) {
    try {
      require('./compose.cjs').checkCapture(scene);
    } catch (error) {
      throw Error(`${error.message}\nRun bash tools/trailer/capture/build.sh ${scene.id}`);
    }
  }
}

async function still(index, frame) {
  const {pictures} = require('./compose.cjs');
  const {replace} = require('./video.cjs');
  const file = path.join(output, `still-${index}-${frame}.png`);
  for await (const canvas of pictures(index, [frame])) {
    await replace(file, (pending) => fs.writeFileSync(pending, canvas.toBuffer('image/png')));
  }
  console.log(file);
}

async function main(args, tools) {
  const {mode, index, frame} = readArgs(args);
  if (mode === 'list') {
    for (const [i, cut] of timeline.entries()) {
      console.log(i, cut.file ?? `view${cut.id}`, 'at', cut.start, 'for', cut.frames, 'frames');
    }
    return;
  }
  const {assemble, checkMix, verify, movie} = require('./assemble.cjs');
  const {encodeClip, checkEncoder} = require('./video.cjs');
  if (mode === 'verify') {
    verify(movie, tools);
    console.log('Verified pictures, stereo mix, chapters, and English captions in', movie);
    return;
  }
  if (mode === 'assemble') return assemble(tools);
  checkSources();
  if (mode !== 'still') checkEncoder(tools);
  if (mode === 'check') {
    console.log('Found film artwork, captions, FFprobe and the libx264 encoder.');
    return;
  }
  if (mode === 'film') {
    checkViews(entries);
    checkMix(tools);
    for (const n of timeline.keys()) await encodeClip(n, tools);
    return assemble(tools);
  }
  checkViews(require('./compose.cjs').scenes(index));
  return mode === 'still' ? still(index, frame) : encodeClip(index, tools);
}

if (require.main === module) {
  process.env.DISABLE_SYSTEM_FONTS_LOAD = '1';
  const tools = {encoder: process.env.FFMPEG ?? 'ffmpeg', probe: process.env.FFPROBE ?? 'ffprobe'};
  main(process.argv.slice(2), tools).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {readArgs};
