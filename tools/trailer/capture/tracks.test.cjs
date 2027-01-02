//! Check the camera edit and all samples against the original fifteen track lists.
'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const test = require('node:test');
const {select, track} = require('./tracks.cjs');

test('all 4,320 camera samples reproduce the original Summer Edition tracks', () => {
  const hash = createHash('sha256');
  let count = 0;
  for (const shot of select([])) {
    const rows = track(shot);
    const samples = rows.split('\n');
    assert.equal(samples.length, shot.frames, 'view' + shot.id + ' has one row per frame');
    count += samples.length;
    hash.update(shot.id + ' ' + shot.stage + '\n' + rows + '\n');
  }
  assert.equal(count, 4320);
  assert.equal(hash.digest('hex'), '65b8f98e1dbc502e404ad4624ba7f3b47eb9d6569b2eeb209590b6278f44bd1d');
});

test('camera numbers select cuts in order, including all three Iceland shots', () => {
  const chosen = select(['15', '13', '14', '15']);
  assert.deepEqual(chosen.map(c => [c.id, c.stage, c.frames]), [
    [13, 13, 144], [14, 13, 144], [15, 13, 576],
  ]);
  for (const invalid of ['0', '16', '1.5', '-1', '', 'bad']) {
    assert.throws(() => select(['1', invalid]), /camera numbers/);
  }
});
