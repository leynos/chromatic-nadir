//! Assemble the 24 silent cuts, stereo mix, English captions, and 19 chapter marks.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {mix, captions, output, clip} = require('./paths.cjs');
const {timeline, FPS, FRAMES} = require('./timeline.cjs');
const {flags, colour, settings, probe, checkClip, checkVideo, replace} = require('./video.cjs');

// Chapter numbers point to the first cut of each new section.
const titles = [
  [0, 'Summer Edition'],
  [3, 'Miki • Saab Wyvern'],
  [4, 'Automated Farms'],
  [6, 'Jo • Boeing F-47'],
  [7, 'Bondi Beach'],
  [8, 'Pilbara Ore Train'],
  [9, 'Ho Chi Minh City'],
  [10, 'Kuala Lumpur'],
  [11, 'Hong Kong'],
  [12, 'Imabari'],
  [13, 'Ren • MiG-41'],
  [14, 'Vladivostok'],
  [15, 'Bering Strait Dam'],
  [16, 'Charriot Harbor'],
  [17, 'Iqaluit'],
  [18, 'Daneborg'],
  [19, 'Bárðarbunga'],
  [21, 'Carrier engagement'],
  [22, 'Three home'],
];

const chapters = titles.map(([index, title], i) => ({
  title,
  start: timeline[index].start,
  end: timeline[titles[i + 1]?.[0]]?.start ?? FRAMES,
}));

function chapterText() {
  const lines = [
    ';FFMETADATA1',
    'title=Chromatic Nadir • Summer Edition',
    'artist=Chromatic Nadir',
    'comment=Scripted flight preview with the original score Three Up, Three Home',
  ];
  for (const {start, end, title} of chapters) {
    lines.push('[CHAPTER]', `TIMEBASE=1/${FPS}`, `START=${start}`, `END=${end}`, `title=${title}`);
  }
  return `${lines.join('\n')}\n`;
}

function checkSound(stream) {
  const expected = FRAMES * (48000 / FPS);
  if (
    stream?.codec_type !== 'audio' ||
    stream.sample_rate !== '48000' ||
    stream.channels !== 2 ||
    stream.time_base !== '1/48000' ||
    Number(stream.duration_ts) !== expected
  ) {
    throw Error(`Expected a 48 kHz stereo mix with exactly ${expected} sample frames`);
  }
}

function checkMix(tools) {
  const {streams} = probe(mix, tools);
  if (streams.length !== 1 || !streams[0].codec_name.startsWith('pcm_')) {
    throw Error(`Expected one PCM stream in ${mix}`);
  }
  checkSound(streams[0]);
}

function checkChapters(actual) {
  if (actual.length !== chapters.length) throw Error('Incomplete chapter index');
  for (const [i, {start, end, title}] of chapters.entries()) {
    const chapter = actual[i];
    if (
      chapter.tags?.title !== title ||
      Number(chapter.start_time) !== start / FPS ||
      Number(chapter.end_time) !== end / FPS
    ) {
      throw Error(`Incorrect chapter title or timing at ${title}`);
    }
  }
}

function checkCaptions(file, tools) {
  const normalized = (text) => text.replaceAll('\r\n', '\n').trim();
  const actual = execFileSync(
    tools.encoder,
    ['-v', 'error', '-nostdin', '-i', file, '-map', '0:s:0', '-c:s', 'srt', '-f', 'srt', 'pipe:1'],
    settings,
  );
  if (normalized(actual) !== normalized(fs.readFileSync(captions, 'utf8'))) {
    throw Error(`Embedded captions differ from ${captions}`);
  }
}

// Decode both tracks so a plausible container header cannot hide truncated output.
function verify(file, tools) {
  const film = probe(file, tools);
  const [video, audio, subtitles] = film.streams;
  checkVideo(video, FRAMES, file);
  checkSound(audio);
  if (
    audio.codec_name !== 'aac' ||
    Number(audio.start_time) !== 0 ||
    subtitles?.codec_name !== 'mov_text' ||
    subtitles.tags.language !== 'eng'
  ) {
    throw Error('Expected synchronized AAC and an English timed-text track');
  }
  checkChapters(film.chapters);
  checkCaptions(file, tools);
  const report = execFileSync(
    tools.encoder,
    [
      ...flags,
      '-threads',
      '5',
      '-i',
      file,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0',
      '-progress',
      'pipe:1',
      '-f',
      'null',
      '-',
    ],
    settings,
  );
  const decoded = Array.from(report.matchAll(/^frame=(\d+)/gm)).at(-1);
  if (Number(decoded?.[1]) !== FRAMES) throw Error(`Incomplete decode of ${file}`);
}

function mux(pending, tools) {
  const dir = path.dirname(pending);
  const list = path.join(output, `${path.basename(dir)}.ffconcat`);
  const meta = path.join(dir, 'chapters.txt');
  const files = timeline.map((_, i) => `file cuts/${path.basename(clip(i))}`);
  fs.writeFileSync(meta, chapterText());
  fs.writeFileSync(list, ['ffconcat version 1.0', ...files, ''].join('\n'), {flag: 'wx'});
  try {
    execFileSync(
      tools.encoder,
      [
        ...flags,
        '-f',
        'concat',
        '-safe',
        '1',
        '-i',
        list,
        '-i',
        mix,
        '-i',
        captions,
        '-f',
        'ffmetadata',
        '-i',
        meta,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-map',
        '2:s:0',
        '-map_metadata',
        '3',
        '-map_chapters',
        '3',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '320k',
        '-ar',
        '48000',
        '-c:s',
        'mov_text',
        '-metadata:s:a:0',
        'language=eng',
        '-metadata:s:s:0',
        'language=eng',
        '-metadata:s:s:0',
        'title=English',
        '-disposition:s:0',
        '0',
        '-video_track_timescale',
        '15360',
        ...colour,
        '-movflags',
        '+faststart+write_colr',
        pending,
      ],
      settings,
    );
  } finally {
    fs.unlinkSync(list);
  }
}

const movie = path.join(output, 'chromatic-nadir.mp4');

// The checked master replaces a previous master only after a complete decode.
async function assemble(tools) {
  checkMix(tools);
  for (const i of timeline.keys()) checkClip(clip(i), i, tools);
  await replace(movie, (pending) => {
    mux(pending, tools);
    verify(pending, tools);
  });
  console.log(movie, FRAMES, 'frames,', chapters.length, 'chapters');
}

module.exports = {assemble, verify, movie, checkMix, checkSound, chapterText};
