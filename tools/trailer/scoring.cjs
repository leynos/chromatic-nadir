//! The edited score, awards and reactor gauge follow fixed cues across the fifteen views.
'use strict';

const {entries} = require('./timeline.cjs');
const {sounds} = require('./cues.json');
const points = require('./points.json');

// A score beat is [local frame, award]. Several explosions can share one beat.
function hitsByFrame() {
  const hits = new Map();
  for (const [frame, cue] of sounds) {
    if (['heavy', 'pop', 'finish'].includes(cue)) {
      hits.set(frame, (hits.get(frame) ?? 0) + 1);
    }
  }
  return hits;
}

function scoreTrack() {
  let score = 0,
    record = 0;
  const hits = hitsByFrame();
  const views = entries.map(({id, start, frames}) => {
    const awards = new Map(points[id - 1]);
    let cool = 0,
      chain = 0;
    return Array.from({length: frames}, (_, t) => {
      if (cool > 0) cool--;
      else chain = 0;
      const hitsNow = hits.get(start + t);
      if (hitsNow) {
        cool = 75;
        chain += hitsNow;
        record = Math.max(record, chain);
      }
      score += awards.get(t) ?? 0;
      return {score, chain, cool};
    });
  });
  return {views, result: {score, record, total: score + 100000 + 2000 * record}};
}

// Reactor bar changes are absolute keyframes followed by loss per tick.
// Integer hundredths keep the displayed gauge stable on a sustained beam.
const damage = [
  [66, 53],
  [107, 0],
  [133, 32],
  [168, 93],
  [169, 32],
  [171, 1200],
  [176, 1261],
  [177, 1200],
  [184, 0],
  [214, 61],
  [215, 0],
  [222, 61],
  [223, 0],
  [231, 61],
  [232, 0],
  [240, 61],
  [241, 0],
  [249, 61],
  [250, 0],
  [251, 61],
  [252, 0],
  [257, 61],
  [258, 0],
  [259, 61],
  [260, 0],
  [265, 114],
  [267, 53],
  [273, 114],
  [275, 53],
  [280, 114],
  [281, 53],
  [288, 114],
  [289, 53],
  [293, 32],
  [297, 93],
  [298, 32],
  [434, 1200],
];

function reactor() {
  const changes = new Map(damage);
  let hp = 41000,
    loss = 0;
  return Array.from({length: entries.at(-1).frames}, (_, t) => {
    loss = changes.get(t) ?? loss;
    hp = Math.max(0, hp - loss);
    return hp / 100;
  });
}

const {views, result} = scoreTrack();
const gauge = reactor();
const finale = entries.at(-1);
const defeat = sounds.find(([, cue]) => cue === 'finish')[0] - finale.start;

// For example, firing stops just after the last flash in view 15.
function scoreAt(cut, t) {
  const isFinal = cut.id === finale.id;
  const firing = !(cut.id === 1 && t < 30) && (!isFinal || t <= defeat);
  return {
    ...views[cut.id - 1][t],
    t,
    firing,
    beam: cut.pilot === 2 && firing,
    hp: isFinal ? gauge[t] : 0,
  };
}

module.exports = {result, sounds, scoreAt, defeat};
