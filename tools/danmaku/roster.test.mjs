//! Check the link from a real map's finale through to a drawable, flyable opponent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createField, stepField, RULES } from './field.mjs';
import { flightPattern } from './campaign.mjs';

const json = file => JSON.parse(readFileSync(new URL('../../assets/' + file, import.meta.url)));
const { sprites } = json('combat/manifest.json');
const byId = new Map(sprites.map(sprite => [sprite.id, sprite]));
const campaign = file => json('combat/campaign/' + file + '.json');
const regulars = campaign('enemies').patterns;
const bosses = campaign('bosses').patterns;
const tactics = campaign('tactics');

test('each map has a different boss at its authored finale and draws on a shared fleet', () => {
  const { stages } = campaign('stages');
  const encounters = new Map(regulars.map(({ id }) => [id, 0]));
  assert.equal(encounters.size, 20);
  assert.equal(stages.length, 13);
  assert.equal(new Set(stages.map(map => map.boss)).size, stages.length);
  assert.deepEqual(stages.map(stage => stage.boss), bosses.map(p => p.id));
  for (const [index, group] of stages.entries()) {
    const id = String(index + 1).padStart(2, '0');
    assert.equal(group.stage, id);
    const map = json('stages/' + id + '.tmj');
    const plan = map.layers.find(layer => layer.name === 'Flight plan');
    const cue = plan.objects.find(entry => entry.id === group.marker);
    assert.equal(cue?.name, 'Finale', group.name);
    assert.equal(byId.get(group.boss)?.kind, 'boss', group.name);
    assert.ok(group.enemies.length > 0, group.name);
    assert.equal(new Set(group.enemies).size, group.enemies.length, group.name);
    for (const enemy of group.enemies) {
      assert.ok(encounters.has(enemy), enemy);
      assert.equal(byId.get(enemy)?.kind, 'enemy', enemy);
      encounters.set(enemy, encounters.get(enemy) + 1);
    }
  }
  for (const [id, count] of encounters) assert.ok(count >= 2, id + ' should recur');
});

test('even the most extreme position keeps the whole native frame visible', () => {
  // One complete period includes the extrema of both sine waves.
  for (const pattern of [...regulars, ...bosses]) {
    const { id } = pattern;
    const sprite = byId.get(id);
    assert.ok(sprite?.description, 'missing campaign description for ' + id);
    assert.equal(sprite.weapon, tactics[id].weapon, id);
    const field = createField(flightPattern(pattern, tactics), 0);
    for (let i = 0; i < 240; ++i) {
      const [x, y] = sprite.pivot;
      const { x: cx, y: cy } = field.enemy;
      assert.ok(cx >= x && cx + x <= RULES.width, id + ' clips a wing');
      assert.ok(cy >= y && cy + y <= RULES.height, id + ' clips its tail');
      stepField(field, { dx: 0, dy: 0, focus: false });
    }
  }
});
