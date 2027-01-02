//! Record each campaign encounter for the gallery with the delayed pilot.
//! For example, node tools/danmaku/record-campaign.mjs prints all 33 seed-7 takes.
import { readFileSync } from 'node:fs';
import { flightPattern } from './campaign.mjs';
import { HORIZON, play } from './trials/match.mjs';

/** The recorder consumes the same two compiled packs and path table as the gallery. */
function read(name) {
  const url = new URL('../../assets/combat/campaign/' + name + '.json', import.meta.url);
  return JSON.parse(readFileSync(url));
}

/** Reject incomplete encounters before serializing any of the new takes. */
function record(pattern, tactics) {
  const flight = flightPattern(pattern, tactics);
  if (flight.sprite !== pattern.id) throw new Error('Missing tactics for ' + pattern.id);
  const { seed, pilot, tape, ticks, hit } = play(flight, 7, 'reader');
  if (hit || ticks !== HORIZON) throw new Error(pattern.id + ' failed at tick ' + ticks);
  return [pattern.id, { seed, policy: pilot, inputs: tape, hit }];
}

const tactics = read('tactics');
const patterns = [...read('enemies').patterns, ...read('bosses').patterns];
const takes = Object.fromEntries(patterns.map(pattern => record(pattern, tactics)));
if (Object.keys(takes).length !== patterns.length) throw new Error('Duplicate campaign ID');
console.log(JSON.stringify(takes));
