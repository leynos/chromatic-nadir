//! Compare complete native traces against Flight Line, with no build or network step.
//! Run node tools/danmaku/native-parity.mjs target/debug/danmaku from the checkout.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flightPattern } from './campaign.mjs';
import { createField, stepField, warnings } from './field.mjs';

const tolerance = process.argv[3] === '--exact' ? 0 : 1e-8;
const coordinates = new Set(['x', 'y', 'vx', 'vy']);
const anyHit = Symbol('contact required');
const still = ticks => [[ticks, 0, 0, false]];

/** Bound one deployment, including a malfunctioning process or an unbounded trace. */
function invoke(binary, args, input) {
  if (input && Buffer.byteLength(input) > 1024 * 1024) throw new Error('request exceeds 1 MiB');
  const result = spawnSync(binary, args, {
    input, encoding: 'utf8', timeout: 15_000, killSignal: 'SIGKILL', maxBuffer: 24 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error('child exit ' + (result.signal ?? result.status) + ' ' + result.stderr.slice(0, 1024));
  }
  return result.stdout;
}

/** Include the differing item without dumping hundreds of moving objects. */
function describe(value) {
  if (Array.isArray(value)) return 'array of length ' + value.length;
  if (value && typeof value === 'object') return 'keys ' + Object.keys(value).join(',').slice(0, 128);
  return String(JSON.stringify(value)).slice(0, 128);
}

/** Tolerate numeric drift only on position and velocity components. */
function equivalent(key, expected, actual) {
  if (expected === actual) return true;
  return coordinates.has(key) && Number.isFinite(actual) && Math.abs(expected - actual) <= tolerance;
}

/** Keep array order, scalar types, radii, clocks and IDs exact across the wire. */
function compare(expected, actual, path) {
  if (expected === actual) return;
  const mismatch = () => new Error(path + ' expected ' + describe(expected) + ', got ' + describe(actual));
  if (!expected || !actual || typeof expected !== 'object' || typeof actual !== 'object') {
    throw mismatch();
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) throw mismatch();
    for (let i = 0; i < expected.length; ++i) compare(expected[i], actual[i], path + '[' + i + ']');
    return;
  }
  const keys = Object.keys(expected);
  if (Array.isArray(actual) || keys.length !== Object.keys(actual).length) throw mismatch();
  for (const key of keys) {
    if (!equivalent(key, expected[key], actual[key])) {
      compare(expected[key], actual[key], path + '.' + key);
    }
  }
}

/** Yield one record at a time, preserving blank lines and unexpected trailing output. */
function* frames(text) {
  let start = 0;
  while (start < text.length) {
    const end = text.indexOf('\n', start);
    yield JSON.parse(text.slice(start, end < 0 ? text.length : end));
    if (end < 0) return;
    start = end + 1;
  }
}

/** Project the public frame only. The comparison reads it before the next mutation. */
function frame(field) {
  const { tick, player, enemy, bullets, hit, serial } = field;
  return { tick, player, enemy, bullets, hit, serial, warnings: warnings(field) };
}

/** The first frame precedes input. A scored hit remains observable through the last hold. */
function* reference(field, inputs) {
  yield frame(field);
  for (const [duration, dx, dy, focus] of inputs) {
    const move = { dx, dy, focus };
    for (let t = 0; t < duration; ++t) {
      stepField(field, move);
      yield frame(field);
    }
  }
}

/** Compare before advancing, so a short trace identifies its first missing tick. */
function checkTrace(text, field, inputs) {
  const native = frames(text);
  for (const expected of reference(field, inputs)) {
    const record = native.next();
    if (record.done) throw new Error('native trace ended early');
    compare(expected, record.value, 'frame');
  }
  if (!native.next().done) throw new Error('native trace continued after the last hold');
}

/** A probe can require a precise witness, any contact or a clean recording. */
function checkContact(expected, hit) {
  if (expected === undefined) return;
  if (expected === anyHit) {
    if (!hit) throw new Error('stationary control unexpectedly escaped');
    return;
  }
  compare(expected, hit, 'expected reference hit');
}

/** Check embedded inputs and path bindings independently from custom pack loading. */
function nativeTrace(binary, label, request) {
  if (label === 'recorded') return invoke(binary, ['watch', request.id, '--trace']);
  if (label === 'stationary') {
    const ticks = request.inputs[0][0];
    return invoke(binary, ['idle', request.id, String(request.seed), String(ticks), '--trace']);
  }
  return invoke(binary, ['run', '--trace'], JSON.stringify(request));
}

/** Send the original ID and its route separately, as for a pilot selecting an opponent. */
function deploy(binary, scenario) {
  const { label, pack, pattern, seed, inputs, contact } = scenario;
  const field = createField(pattern, seed);
  const id = pattern.sprite ?? pattern.id;
  const request = { pack, id, path: pattern.id, seed, inputs };
  try {
    const trace = nativeTrace(binary, label, request);
    checkTrace(trace, field, inputs);
    checkContact(contact, field.hit);
  } catch (error) {
    throw new Error([label, id, 'seed', seed, 'tick', field.tick, error.message].join(' '), { cause: error });
  }
  return { frames: field.tick + 1, hit: field.hit !== null };
}

/** Exercise all nine axis pairs at both speeds in a reproducible, uneven rhythm. */
function variedHolds(seed) {
  return Array.from({ length: 36 }, (_, i) => {
    const code = (5 * i + seed) % 18;
    return [1 + (17 * i + seed) % 31, code % 3 - 1, Math.floor(code / 3) % 3 - 1, code >= 9];
  });
}

/** Reverse only the horizontal axis when changing to the matched even seed. */
function reflected(inputs) {
  return inputs.map(([ticks, dx, dy, focus]) => [ticks, -dx, dy, focus]);
}

/** Use the complete pack even for a single flight to exercise native ID selection. */
function* flights(pack, tapes, tactics) {
  for (const [i, source] of pack.patterns.entries()) {
    const tape = tapes[source.id];
    if (tape?.seed !== 7 || tape.hit !== null || tape.inputs.reduce((n, row) => n + row[0], 0) !== 720) {
      throw new Error('expected a complete clean seed-7 recording for ' + source.id);
    }
    const flight = { pack, pattern: flightPattern(source, tactics) };
    yield { ...flight, label: 'recorded', seed: 7, inputs: tape.inputs, contact: null };
    yield { ...flight, label: 'reflected', seed: 6, inputs: reflected(tape.inputs), contact: null };
    const contact = source.id === 'bastion' ? { tick: 147, id: 14 } : anyHit;
    yield { ...flight, label: 'stationary', seed: 7, inputs: still(360), contact };
    if (i === 0 || source.id === 'bastion') {
      yield { ...flight, label: 'reflected stationary', seed: 6, inputs: still(360), contact };
    }
    if (!flight.pattern.sprite || i === 0) {
      const seed = 0xffff_ffff - i;
      yield { ...flight, label: 'generated', seed, inputs: variedHolds(seed) };
    }
  }
}

/** Read the exact release inputs independently of any Rust-side asset lookup. */
function read(name) {
  return JSON.parse(readFileSync(new URL('../../assets/combat/' + name + '.json', import.meta.url)));
}

/** Recreate the original tapes with the same command used to publish the download. */
function* gallery() {
  const recorder = fileURLToPath(new URL('./trials/run.mjs', import.meta.url));
  const originals = JSON.parse(invoke(process.execPath, [recorder, 'watch']));
  const campaign = read('campaign/watch');
  const tactics = read('campaign/tactics');
  const packs = [read('patterns'), read('campaign/enemies'), read('campaign/bosses')];
  const ids = packs.flatMap(pack => pack.patterns.map(pattern => pattern.id));
  if (ids.length !== 42 || new Set(ids).size !== 42) throw new Error('expected 42 distinct flights');
  for (const [index, pack] of packs.entries()) {
    yield* flights(pack, index === 0 ? originals : campaign, tactics);
  }
}

/** The first pivot of the unreflected Bastion path is (120, 77). */
function shot(overrides) {
  return {
    at: 0, every: 1, times: 1, x: 0, y: 0, shot: 'dart', count: 1, step: 0,
    aim: false, angle: 0, turn: 0, speed: 240, ...overrides,
  };
}

/** Give each probe its own valid compiled pack and stable diagnostic name. */
function probe(id, rules, inputs, { cycle = 720, seed = 0, path = 'bastion', contact } = {}) {
  const source = { id, cycle, rules };
  const pack = { version: 1, hz: 60, patterns: [source] };
  const pattern = flightPattern(source, { [id]: { path } });
  return { label: 'probe', pack, pattern, seed, inputs, contact };
}

/** Independent verdicts keep the edge cases meaningful even if both engines change. */
function* contacts() {
  // At tick 6.75 a dart passes four pixels from the pilot. Both integer endpoints are clear.
  for (const seed of [0, 1]) {
    yield probe('tangent', [shot({ x: 4, y: 160 })], still(12), { seed, contact: { tick: 7, id: 1 } });
    yield probe('near-miss', [shot({ x: 5, y: 160 })], still(12), { seed, contact: null });
  }
  // The round touches earlier within tick six, but the first child in source order wins.
  yield probe('same-tick', [shot({ y: 159 }), shot({ y: 159, shot: 'round' })], still(20),
    { contact: { tick: 6, id: 1 } });
  yield probe('last-instant', [shot({ y: 3, speed: 30 })], still(361),
    { contact: { tick: 360, id: 1 } });
  // At tick 60 the pilot is at (120, 237) and the gun at (116, 237).
  // Their rims touch only at the start of the interval as they move apart.
  const approach = [[9, 0, -1, false], ...still(51)];
  yield probe('first-instant', [shot({ at: 60, x: -13, y: 160, angle: -90 })],
    [...approach, [3, 1, 0, false]], { contact: { tick: 61, id: 1 } });
  // The core and the new dart share both position and velocity on the first active tick.
  yield probe('coincident', [shot({ at: 60, x: -9, y: 160, aim: true, speed: 180 })],
    [...approach, [3, 0, 1, false]], { contact: { tick: 61, id: 1 } });
}

/** Exercise exact retirement edges, cue wrap, 600 live shots and the longest legal tape. */
function* limits() {
  // One last-bit difference in the vertical velocity changes retirement on tick 5.
  yield probe('guard-rounding', [shot({ y: -51, angle: 194, speed: 48 })],
    still(6), { path: 'tern', seed: 232, contact: null });
  yield probe('inclusive-edges', [
    shot({ x: -120, angle: -90 }), shot({ x: 120, angle: 90 }),
    shot({ y: -81, angle: 180 }), shot({ x: 7, y: 159 }),
  ], still(26), { contact: null });
  yield probe('cue-wrap', [
    shot({ count: 4, step: 11, aim: true, turn: -9, every: 18, times: 2 }),
    shot({ at: 19, x: 13, count: 2, step: 19, shot: 'round' }),
  ], variedHolds(23), { cycle: 20, seed: 23 });
  // A legal turn fits a signed 16-bit field. Its 511th multiple does not.
  yield probe('winding', [shot({ times: 512, turn: -359, angle: 360, x: 120, y: 160 })],
    still(513), { seed: 1, contact: { tick: 311, id: 280 } });
  const burst = Array.from({ length: 7 }, (_, i) =>
    shot({ count: i < 6 ? 48 : 12, step: 7, angle: i, speed: 1 }));
  yield probe('live-budget', burst, still(181), { cycle: 180, contact: null });
  yield probe('rails', [shot({ at: 719, angle: 180 })], [
    [150, -1, -1, false], [170, 1, 0, true], [160, 1, 1, false], [6720, 0, 0, false],
  ], { seed: 0xffff_ffff });
}

/** Run deployments serially to keep only one bounded native response in memory. */
function run(args) {
  if (args.length !== 1 && !(args.length === 2 && args[1] === '--exact')) {
    throw new Error('usage: node tools/danmaku/native-parity.mjs PREBUILT_BINARY [--exact]');
  }
  const binary = resolve(args[0]);
  let cases = 0, frames = 0, hits = 0;
  for (const group of [contacts(), limits(), gallery()]) {
    for (const trial of group) {
      const result = deploy(binary, trial);
      cases++;
      frames += result.frames;
      hits += Number(result.hit);
    }
  }
  console.log('Native parity passed for ' + cases + ' traces, ' + frames + ' frames and ' + hits +
    ' hits (coordinate tolerance ' + tolerance + ').');
}

try {
  run(process.argv.slice(2));
} catch (error) {
  console.error('Native parity failed. ' + error.message);
  process.exitCode = 1;
}
