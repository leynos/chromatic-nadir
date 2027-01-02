//! Exercise the camera subprocess boundary on small streams without a compiler.
'use strict';

const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile} = require('node:fs/promises');
const {join, resolve} = require('node:path');
const test = require('node:test');
const {save} = require('./render.cjs');

const shot = {id: 1, stage: 1, frames: 2};
const bytes = 2 * 480 * 720 * 4;

// The stand-in consumes both camera samples before completing its chosen output.
const program = `
  const [stage, length, code] = process.argv.slice(1);
  const input = require('node:fs').readFileSync(0, 'utf8');
  if (stage !== '1' || input !== '176 4440 150\\n110 3540 151') process.exit(9);
  process.stdout.write(Buffer.alloc(Number(length), 15));
  process.exitCode = Number(code);
`;

/** Create a local child with a specified byte count and exit status. */
function viewer(length, code) {
  return stage => spawn(process.execPath, ['-e', program, String(stage), String(length), String(code)], {
    timeout: 10_000, killSignal: 'SIGKILL', stdio: ['pipe', 'pipe', 'inherit'],
  });
}

test('only a successful, complete view replaces a previously rendered shot', async t => {
  const target = resolve(__dirname, '../../../target/trailer');
  await mkdir(target, {recursive: true});
  const directory = await mkdtemp(join(target, 'capture-test-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const file = join(directory, 'view1.rgba');
  await writeFile(file, 'previous');
  for (const [n, code, message] of [
    [bytes - 1, 0, /received .* expected/],
    [bytes + 1, 0, /too many bytes/],
    [bytes, 7, /exited with 7/],
  ]) {
    await assert.rejects(save(shot, directory, viewer(n, code)), message);
    assert.equal(await readFile(file, 'utf8'), 'previous');
    assert.deepEqual(await readdir(directory), ['view1.rgba']);
  }
  await save(shot, directory, viewer(bytes, 0));
  assert.equal((await stat(file)).size, bytes);
  assert.deepEqual(await readdir(directory), ['view1.rgba']);
});
