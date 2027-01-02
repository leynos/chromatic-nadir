//! Recreate the flight strips and gallery crops with the game's stage renderer.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WIDTH = 768, CAMERA = 480, ROWS = 640, RGBA = 4;
const FRAME = CAMERA * ROWS * RGBA;
const RIGHT = WIDTH - CAMERA;
const OVERLAP = CAMERA - RIGHT;
const TICK = 190;
// Art direction in native pixels, measured from the top of each strip.
// Most boss stages already frame the landmark at the top of the map.
const cropY = { '02': 280, '03': 3430, '06': 1455, '09': 2130, '13': 2200 };

// The last pair of cameras must stay within the map even for a partial panel.
function panels(height) {
  if (!Number.isInteger(height) || height < ROWS || height > 16_384 || height % 2) {
    throw new RangeError('Unsupported stage height ' + height);
  }
  return Array.from({ length: Math.ceil(height / ROWS) },
    (_, i) => Math.min(i * ROWS, height - ROWS));
}

function joinRow(image, y, left, right) {
  if (!left.subarray(RIGHT * RGBA).equals(right.subarray(0, OVERLAP * RGBA))) {
    throw new Error('Camera pixels disagree at stage row ' + y);
  }
  const offset = y * WIDTH * RGBA;
  left.copy(image, offset);
  right.copy(image, offset + CAMERA * RGBA, OVERLAP * RGBA);
}

/**
 * Combine the capture stream in paired left and right camera order.
 * For example, stitch(pair, 640) returns 768 × 640 uncompressed RGBA pixels.
 */
export function stitch(frames, height) {
  const rows = panels(height);
  const expected = rows.length * FRAME * 2;
  if (frames.length !== expected) {
    throw new Error('Expected ' + expected + ' capture bytes, received ' + frames.length);
  }
  const image = Buffer.alloc(height * WIDTH * RGBA);
  for (const [i, top] of rows.entries()) {
    for (let row = 0; row < ROWS; row++) {
      const start = i * FRAME * 2 + row * CAMERA * RGBA;
      const end = start + CAMERA * RGBA;
      joinRow(image, top + row, frames.subarray(start, end),
        frames.subarray(start + FRAME, end + FRAME));
    }
  }
  return image;
}

function capture(root, stage, height) {
  const rows = panels(height);
  const input = rows.map(y => '0 ' + y + ' ' + TICK + '\n' + RIGHT + ' ' + y + ' ' + TICK + '\n');
  const binary = process.platform === 'win32' ? 'map-viewer.exe' : 'map-viewer';
  const viewer = join(root, 'target', 'release', binary);
  return execFileSync(viewer, ['capture', stage, '--height', String(ROWS)], {
    cwd: root, input: input.join(''), maxBuffer: 2 * FRAME * rows.length,
    timeout: 60_000, killSignal: 'SIGKILL'
  });
}

/**
 * Render one complete strip with its preview, e.g. renderField(root, site, '06')
 * creates fields/06.webp and prints/06.webp in the two prepared directories.
 */
export function renderField(root, site, stage) {
  if (!/^(0[1-9]|1[0-3])$/.test(stage)) throw new Error('Unknown stage ' + stage);
  const path = join(root, 'assets/stages', stage + '.tmj');
  const map = JSON.parse(readFileSync(path));
  if (map.tilewidth * map.width !== WIDTH) throw new Error('Unexpected width in ' + path);
  const height = map.tileheight * map.height;
  const input = stitch(capture(root, stage, height), height);
  const crop = cropY[stage] ?? 0;
  if (crop + 440 > height / 2) throw new Error('Preview falls outside ' + path);
  const name = stage + '.webp';
  const write = ['-depth', '8', '-strip', '-define', 'webp:lossless=true', '-define', 'webp:method=4'];
  const limits = { timeout: 60_000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 };
  const field = join(site, 'fields', name);
  execFileSync('magick', [
    '-size', WIDTH + 'x' + height, '-depth', '8', 'rgba:-', '-sample', '50%', '+repage',
    ...write, field
  ], { input, ...limits });
  execFileSync('magick', [
    field, '-crop', '384x440+0+' + crop, '+repage', ...write, join(site, 'prints', name)
  ], limits);
}
