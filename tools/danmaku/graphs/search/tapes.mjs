//! Generate proposals independently of how the planner executes a prefix.

/** Ticks between commands, e.g. a focused lateral beat moves 18 native pixels. */
export const BEAT = 12;
/** Limit a candidate to 30 commands, e.g. one complete Bastion cycle. */
export const WINDOW = 360;
const LENGTH = WINDOW / BEAT;
const alphabet = 'SLR';
const controls = new Map([
  ['S', Object.freeze({ dx: 0, dy: 0, focus: false })],
  ['L', Object.freeze({ dx: -1, dy: 0, focus: true })],
  ['R', Object.freeze({ dx: 1, dy: 0, focus: true })],
]);

/** Resolve a symbol to the shared input contract, e.g. L means focused left. */
export function order(symbol) {
  const input = controls.get(symbol);
  if (!input) throw new Error('unknown order');
  return input;
}

/** Derive a fresh proposal-local random stream so unequal rollout lengths do not shift later draws. */
function stream(seed, index) {
  let state = seed ^ Math.imul(index + 1, 0x9e3779b9);
  return bound => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state * bound / 2 ** 32);
  };
}

/** Both alternatives must be reachable even when the current key is neutral. */
function other(current, draw) {
  return alphabet.replace(current, '')[draw(2)];
}

/** Draw one to six distinct change points, then hold the selected order until the next. */
function sample(draw) {
  const available = Array.from({ length: LENGTH }, (_, i) => i);
  const count = 1 + draw(6);
  const change = new Set();
  while (change.size < count) change.add(available.splice(draw(available.length), 1)[0]);
  let held = 'S';
  return Array.from({ length: LENGTH }, (_, i) => {
    if (change.has(i)) held = other(held, draw);
    return held;
  }).join('');
}

/** Try replacing the tail at one of the last seven decisions before a contact. */
function avoid({ tape, hit }, draw) {
  const last = Math.floor((hit.tick - 1) / BEAT);
  const cut = last - draw(Math.min(last + 1, 7));
  return tape.slice(0, cut) + other(tape[cut], draw).repeat(LENGTH - cut);
}

/** Delete or delay one input change after a successful trial. */
function simplify({ tape }, draw) {
  const points = [];
  for (let i = 0; i < LENGTH; ++i) {
    if (tape[i] !== (tape[i - 1] ?? 'S')) points.push(i);
  }
  if (!points.length) return sample(draw);
  const index = draw(points.length);
  const cut = points[index];
  const available = (points[index + 1] ?? LENGTH) - cut;
  const n = draw(2) ? available : 1 + draw(available);
  return tape.slice(0, cut) + (tape[cut - 1] ?? 'S').repeat(n) + tape.slice(cut + n);
}

/** Share the first three probes and every third draw, e.g. the first probe is always steady. */
export function proposal(seed, index, best, adaptive) {
  if (index < alphabet.length) return alphabet[index].repeat(LENGTH);
  const draw = stream(seed, index);
  if (!adaptive || index % 3 === 0) return sample(draw);
  return best.hit ? avoid(best, draw) : simplify(best, draw);
}

/** Score only played inputs, e.g. 12 ticks of left and 12 more left cost one change. */
export function outcome(tape, hit) {
  const ticks = hit?.tick ?? WINDOW;
  let previous = 'S';
  let changes = 0;
  let held = 0;
  for (let tick = 0; tick < ticks; tick += BEAT) {
    const symbol = tape[tick / BEAT];
    if (symbol !== previous) changes++;
    if (symbol !== 'S') held += Math.min(BEAT, ticks - tick);
    previous = symbol;
  }
  return { tape, hit, changes, held };
}

/** Prefer survival, then fewer switches and fewer held ticks. For example a last-tick loss loses to a clear. */
export function improves(next, best) {
  if (!best) return true;
  const survival = result => result.hit ? result.hit.tick - 1 : WINDOW;
  if (survival(next) !== survival(best)) return survival(next) > survival(best);
  if (next.changes !== best.changes) return next.changes < best.changes;
  return next.held < best.held;
}
