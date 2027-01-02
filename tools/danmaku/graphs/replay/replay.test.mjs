//! Check the actual offline artefact against both experiments' field observations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import test from 'node:test';
import { page, studies } from './export.mjs';

const html = page();
const data = JSON.parse(html.match(/id="data">([^<]+)<\/script>/)[1]);

test('the offline page embeds each required game strip and the complete flights', () => {
  assert.deepEqual(data.pairs, studies());
  assert.deepEqual(data.sprites.map(s => s.id), ['scarab','miki','focus','core','round','dart','compass']);
  for (const { id, url } of data.sprites) {
    const path = new URL('../../../../assets/combat/' + id + '.png', import.meta.url);
    assert.deepEqual(Buffer.from(url.split(',')[1], 'base64'), readFileSync(path), id);
  }
  assert.doesNotMatch(html, /\/\* (PLAYER|FLIGHTS|STYLES) \*\/|<script src|<link rel="stylesheet"/);
  const script = html.match(/<script>([\s\S]+)<\/script>/)[1];
  assert.doesNotThrow(() => new Script(script), 'embedded player should parse in a browser');
});

test('the merge matches core and focus but retains the diverging shot', () => {
  const paths = data.pairs[0];
  const at = tick => paths.map(path => path.find(r => r.tick === tick));
  assert.deepEqual(at(138).map(f => f.player[0]), [162,126]);
  for (const field of at(150)) {
    assert.deepEqual(field.player,[144,264]);
    assert.equal(field.focus,true);
  }
  assert.deepEqual(at(150).map(f => f.shots.find(b => b[0] === 57)[1]),[153,149]);
  assert.deepEqual(at(261).map(f => f.hit),[null,57]);
});

test('two extra beats reverse the hit and the survivor, without extending a failed flight', () => {
  const endpoints = data.pairs.map(pair => pair.map(path => {
    for (const [i,frame] of path.entries()) {
      assert.equal(frame.tick, path[0].tick + i);
      if (i < path.length - 1) assert.equal(frame.hit,null);
    }
    const { hit, tick } = path.at(-1);
    return [tick,hit];
  }));
  assert.deepEqual(endpoints, [
    [[366,null],[261,57]], [[360,null],[313,44]], [[268,57],[360,null]]
  ]);
});
