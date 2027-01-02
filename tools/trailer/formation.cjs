//! An individual formation and score beats for each of the fifteen original camera moves.
// Entries are craft, native anchor x,y, arrival, impact frame, horizontal traverse.
// A negative arrival starts the shot in progress.
'use strict';
const {art, frame, stages} = require('./flight.cjs');
const {soft, clamp, lerp} = require('./motion.cjs');
const {defeat} = require('./scoring.cjs');
const {sin, PI, min, max} = Math;
const formations = [
  [
    // Seed drill over the centre pivots.
    ['pipit', 31, 71, 5, 99, 12],
    ['weevil', 78, 81, 0, 89, 17],
    ['loom', 120, 128, -7, 58, 6],
    ['weevil', 161, 81, 0, 59, -15],
    ['pipit', 208, 71, 5, 82, -10],
    ['pipit', 41, 98, 80, 132, -22],
    ['loom', 112, 104, 87, 146, 7],
    ['pipit', 184, 86, 82, 132, -25],
  ],
  [
    // Two clear outside lanes for the beach fly-by.
    ['petrel', 84, 91, -46, 43, 7],
    ['petrel', 153, 91, -46, 50, -4],
    ['anemone', 120, 148, -50, 29, 0],
    ['pipit', 89, 50, 30, 87, 6],
    ['pipit', 151, 50, 40, 89, -8],
    ['petrel', 52, 88, 88, 145, 4],
    ['anemone', 137, 99, 83, 134, 23],
    ['pipit', 197, 69, 105, 148, -7],
  ],
  [
    // Leave the train and its tunnel visible between lines.
    ['adder', 40, 76, -24, 68, -12],
    ['weevil', 106, 46, -21, 61, -8],
    ['auger', 189, 102, -44, 56, -7],
    ['weevil', 38, 84, 56, 128, 6],
    ['auger', 106, 78, 45, 118, -10],
    ['adder', 194, 113, 53, 140, -10],
  ],
  [
    // Shuttles trail the shears along the river.
    ['loom', 34, 55, -32, 69, -12],
    ['mantis', 111, 94, -40, 71, 20],
    ['kite', 194, 70, -27, 32, -3],
    ['loom', 52, 130, 61, 148, 24],
    ['kite', 125, 88, 61, 142, 8],
    ['mantis', 196, 126, 26, 150, -2],
  ],
  [
    // Straight runs past the start lights.
    ['comet', 38, 95, -29, 23, 4],
    ['slipstream', 121, 72, -24, 108, -10],
    ['comet', 194, 103, -30, 55, 8],
    ['adder', 41, 97, 23, 118, -15],
    ['comet', 196, 85, 53, 123, -12],
    ['comet', 113, 24, 93, 140, -12],
  ],
  [
    // Two broad ribbons separate to reveal the lantern.
    ['kite', 48, 119, -52, 42, -8],
    ['lantern', 123, 88, -28, 86, -8],
    ['kite', 192, 122, -52, 77, 8],
    ['slipstream', 48, 84, 39, 127, 12],
    ['lantern', 127, 93, 85, 144, -26],
    ['slipstream', 198, 86, 72, 138, -6],
  ],
  [
    // Centre rotors flanked by two petrels.
    ['petrel', 36, 112, -45, 46, 7],
    ['osprey', 124, 80, -22, 87, 4],
    ['petrel', 205, 110, -46, 56, -4],
    ['fiddler', 52, 100, 74, 117, 8],
    ['petrel', 125, 75, 80, 128, -3],
    ['fiddler', 192, 113, 73, 128, -8],
  ],
  [
    // Ren fires up through two stacks of dock machines.
    ['auger', 80, 168, -61, 15, 0],
    ['mantis', 75, 93, -60, 64, 0],
    ['fiddler', 80, 18, -47, 29, 0],
    ['mule', 174, 78, -36, 64, 0],
    ['auger', 120, 133, 53, 86, 0],
    ['mantis', 120, 48, 63, 109, 0],
    ['fiddler', 42, 54, 52, 127, 3],
    ['auger', 190, 74, 78, 127, -11],
  ],
  [
    // The dam clears before Miki and Jo cross.
    ['narwhal', 40, 99, -47, 55, 4],
    ['osprey', 125, 66, -31, 88, -3],
    ['skua', 203, 123, -51, 74, -3],
    ['skua', 77, 71, 71, 112, 14],
    ['skua', 166, 101, 74, 128, -12],
    ['skua', 115, 46, 92, 142, -6],
  ],
  [
    // Sonic pulses from a descending triangle.
    ['anemone', 45, 78, -40, 43, -8],
    ['urchin', 124, 134, -45, 24, -16],
    ['anemone', 194, 82, -41, 86, 8],
    ['narwhal', 113, 77, 23, 112, -8],
    ['urchin', 46, 102, 46, 99, 17],
    ['urchin', 183, 87, 76, 146, -18],
  ],
  [
    // A clear central corridor for the orange rescue craft.
    ['mule', 69, 61, -35, 70, -6],
    ['skua', 195, 128, -44, 30, 7],
    ['skua', 197, 59, 31, 97, -5],
    ['relay', 64, 55, 65, 123, 1],
    ['skua', 44, 118, 116, 168, 1],
    ['skua', 202, 88, 96, 168, -6],
  ],
  [
    // Greenland array.
    ['relay', 73, 70, -46, 62, -4],
    ['salamander', 186, 113, -43, 110, 1],
    ['urchin', 78, 149, -60, 38, 8],
    ['lantern', 45, 103, 57, 127, -8],
    ['urchin', 115, 55, 58, 129, 8],
    ['lantern', 183, 56, 103, 137, -9],
  ],
  [
    // The volcanic approach, with a lower and an upper flight.
    ['comet', 34, 92, -32, 48, 6],
    ['salamander', 105, 72, -49, 79, 3],
    ['skua', 196, 119, -35, 98, -19],
    ['comet', 50, 89, 44, 113, 18],
    ['adder', 123, 76, 65, 134, -3],
    ['comet', 196, 69, 84, 125, -4],
  ],
  [
    ['adder', 41, 127, -34, 78, -9],
    ['skua', 111, 66, -32, 59, 0],
    ['salamander', 189, 96, -61, 43, -5],
    ['comet', 99, 78, 53, 104, 13],
    ['skua', 178, 115, 38, 116, -9],
    ['comet', 37, 80, 71, 136, 6],
  ],
  [
    // The other two pilots form up before the final carrier pass.
    ['comet', 39, 92, -29, 64, 5],
    ['skua', 118, 132, -42, 72, 21],
    ['comet', 195, 92, -30, 80, -6],
  ],
];
const arrivals = [144, 146, 144, 150, 142, 146, 132, 133, 172, 145, 205, 139, null, null, 78];
function entourage(cut) {
  const index = cut.id - 1;
  const stage = stages[cut.stage - 1];
  const cast = formations[index].map(([id, x, y, start, impact, drift], i) => {
    if (!stage.enemies.includes(id)) throw Error(`Roster mismatch ${id}`);
    const move = (t) => {
      const age = t - start,
        q = clamp(age / (impact - start));
      const coeff = i % 2 === 0 ? 1 : -1;
      const xx = x + drift * (q - 0.46) + 3 * sin(q * PI) * coeff;
      let yy = lerp(-art[id].height / 2 - 2, y, soft(age / 33)) + min(45, max(0, age - 33)) * 0.51;
      yy += 3 * sin(t / 19 + i);
      const n = frame(id, age + i * 23);
      return {id, x: xx, y: yy, n, age, t, serial: i, impact};
    };
    return {id, move, start, impact};
  });
  if (arrivals[index] !== null) {
    const id = stage.boss,
      start = arrivals[index],
      final = cut.id === 15;
    const impact = final ? defeat : cut.frames + 1;
    const move = (t) => {
      const age = t - start;
      const height = art[id].height;
      const xx =
        120 +
        min(8, (236 - art[id].width) / 2) *
          sin(age / 29 + index) *
          (!final ? 1 : 1 - soft((t - 275) / 55));
      const yy =
        lerp(-height / 2 - 2, height / 2 + 12, soft(age / (final ? 65 : 43))) +
        5 * sin(age / 23 + cut.id);
      return {id, age, x: xx, y: yy, n: frame(id, age), boss: true, t, serial: 99, final, impact};
    };
    cast.push({id, move, start, impact});
  }
  return cast;
}
module.exports = {entourage};
