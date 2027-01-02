# Test a design with two moving gates

Start with a falsifiable question. Can the player read a lane change, leave the
first gap, and reach the second while staying at firing depth? A different
question is whether *any* movement can survive. Run both. The distinction
changes which parameter to tune.

## Build the exercise

Use this paper exercise independently of an engine's supported syntax. It uses
Chromatic Nadir's prototype movement units and circular collision model. The
rows below have fixed world origins. They are an isolated drill outside the
normal enemy roster.

- Simulate 200 ticks at 60 ticks per second on a 240 × 320 field. Time zero is
  the start of the first movement. An input on `[a,b)` acts for `b - a` ticks.
  Spawn before moving. Report a contact in `[t,t+1]` at the end of that step.
- Start the pilot at `(100,260)`. The core radius is 2. Use digital directions
  and normalize diagonals. Speed is 3 pixels per tick or 1.5 in focus. Clamp
  the endpoint to `6 ≤ x ≤ 234` and `6 ≤ y ≤ 314`. Sweep the segment between
  the starting and clamped positions. Count tangency as contact.
- At tick 0 release a horizontal row at `y = 80`. Each pink round has radius 3
  and velocity `(0,2)` pixels per tick. Place centres at `5 + 10i` for
  `i = 0,…,23`. Omit `x = 95` and `105`. At tick 12 release the second row with
  the same rules, this time omitting `155` and `165`. Each row has 22 shots.
  Retire shots after `y > 328`. No other shots or resources intervene.
- Show both gaps clearly as the rows arrive. In a staged encounter, warn
  before the first release and decide which approach depths are legal. Spawning
  an entire row through a pilot is a separate failure.

The two rows reach `y = 260` at ticks `(260 - 80)/2 = 90` and `90 + 12 = 102`.
At those instants each round excludes five pixels on either side of its centre.
The ordinary ten-pixel spacing closes the row, including the edges. The first
gap is the open interval `(90,110)` and the second is `(150,170)`.

Even with no safety allowance, the shortest horizontal transfer requires *more
than* 40 pixels. At full speed the pilot can cover at most `12 × 3 = 36`.
Staying at this depth fails even with perfect information. Both gaps look
generous in a still frame.

## Try a different line

Make a copy of the initial state. Move right for two ticks from tick 94,
diagonally down and right for 18, then right for five. Hold full speed for all
three motions. The pilot travels with the second row, delaying its arrival. At
tick 119 the position is approximately

```plaintext
x = 100 + 2×3 + 18×3/√2 + 5×3 = 159.18
y = 260 + 18×3/√2              = 298.18
```

Check every segment with
[swept relative motion](motion.md#test-the-route-through-time). The smallest
centre separation over the run is about 9.85 pixels, giving 4.85 pixels beyond
contact. Now start at `y = 290`. Shift every input 15 ticks later to match the
new first arrival. The downward movement runs into the field boundary. This
route fails at tick 128.

A designer teaching vertical timing might keep the shorter interval and change
the entrance to leave room below. A designer teaching a sideways sweep would
lose that lesson. For the latter goal, change only the second release to tick
60. Its arrival is now tick 150. The pilot can cross the 60-pixel distance
between gap centres in 40 focused ticks.

| Second release | Input from the original start                          | First contact through tick 200 |
| -------------: | ------------------------------------------------------ | ------------------------------ |
| 12             | Right on [94,114) at full speed                        | Tick 100                       |
| 12             | Right, diagonal, right on [94,96), [96,114), [114,119) | Clear                          |
| 60             | Stay at the first gap                                  | Tick 150                       |
| 60             | Focus right on [94,134)                                | Clear                          |
| 60             | Right on [113,130), then focus right on [130,136)      | Clear                          |

*Table 1. Timed inputs for the two rows. Hold still outside the indicated
intervals. The diagonal points down and right. Unmarked movement uses full
speed.*

Both successful horizontal routes finish at `(160,260)`. The minimum distance
beyond contact is 10 pixels in each. For the early route, the pilot sees the
second row for 34 ticks before moving. For the late route, the pilot can spend
longer at the first target but must change speed. Whether the extra time on
target earns anything depends on the weapon and enemy placement.

The two versions teach different skills. Check that the repaired version still
asks for movement. The stationary control touches the second row exactly at its
centre line. Missing that hit suggests a contact convention or endpoint error.

## Check a real attack past the end of its cycle

In a Chromatic Nadir checkout with the rehearsal set, run this optional example
from the project root with Node.js. The first Tern fan in set 1 locks at tick
30. Its next two volleys use fresh bearings at ticks 78 and 126. The following
test compares three single decisions without changing the emitter, seed, or
subsequent inputs.

```sh
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs'
import { createField, stepField } from './tools/danmaku/field.mjs'
const pack = JSON.parse(readFileSync('assets/combat/patterns.json', 'utf8'))
const tern = pack.patterns.find(p => p.id === 'tern')
for (const [begin, end] of [[0, 0], [35, 65], [137, 143]]) {
  const f = createField(tern, 0)
  while (f.tick < 360 && !f.hit) {
    const dx = f.tick >= begin && f.tick < end ? 1 : 0
    stepField(f, { dx, dy: 0, focus: true })
  }
  console.log(begin, end, f.player.x, f.hit)
}
JS
```

With three darts spaced by 14° at 96 native pixels per second, the stationary
pilot loses to dart 2 at tick 160. The early move reaches `x = 165`, survives
the first 180-tick cycle, then meets dart 5 at tick 209. The six-tick move
reaches `x = 129` and survives until tick 347. Review the first two moves
against the emitter's position at each lock. Changing the preceding input
changes the bearing of later volleys. Playing back a fixed movie of the bullets
would invalidate the comparison.

To see the holes in a timing window, set the deadline to tick 240. For each
hold length `h`, try every integer `begin` from 0 through `240 - h` with
`end = begin + h`. Reset the field on each attempt. For 39 ticks of focused
rightward movement, the safe starts are 42–71, 78–120, and 128–158 inclusive.
For 40 ticks they are 41–70, 77–120, and 128–158. A pilot starting at tick 75
loses in both cases, despite earlier and later successes. Repeat through a
longer horizon before treating a window as a route through the next wave.

Use this as a regression check for the specified fixture. New parameters,
flight paths, or a different seed may change the results. It demonstrates
neither the best route nor a human skill ceiling.

## Evaluate a candidate without teaching to the test

1. **Declare the question.** Record the rules version, pattern digest, pilot
   and weapon, entry region, seed set, horizon, and end conditions. Decide
   which requirement could fail. A successful passage can still leave the pilot
   trapped by the following attack.
2. **Choose several opponents.** Try a stationary pilot, an edge follower, a
   slow continuous drift, a timing script, and a reader who estimates motion
   from delayed visible samples. Give them the same legal controls. Include one
   policy that searches for a low-effort bypass. Keep privileged search results
   separate from players that must infer the next volley.
3. **Search for a decision.** Replay a loss to a fixed prefix. Branch on a
   small vocabulary of inputs over fixed windows. For instance, 4 windows and 3
   choices give at most `1 + 3 + 9 + 27 + 81 = 121` histories. Rebuild each
   prefix from the start if there is doubt about captured state. Stop each
   terminal history. Check every allowed child of every live prefix exactly
   once. A surviving leaf proves only that the prefix is survivable through
   that horizon. If all leaves lose, other inputs may still work.
4. **Compare matched trials.** Repeat the same deployment with one parameter
   changed. Retain losses and record which individual outcomes improved or
   worsened, where the first necessary input changed, and whether a missed beat
   could be recovered. Keep related branches and mirrored seeds grouped.
   Counting siblings as independent samples exaggerates certainty.
5. **Freeze the proposed change.** Review a fresh set of starts and seeds.
   Keep a trace of inputs, cue times, offending shot, and contact tick. Replay
   without calling the controller. Reject incomplete comparisons or replay
   divergence. Reserve new cases for the next hypothesis.
6. **Ask whether the trade was worth it.** Report route options, recovery
   after small timing errors, useful warning time, time without a decision, and
   cheap wins separately. Fewer inputs can mean understanding, paralysis, or an
   exploit. Pair traces with
   [player observations](play.md#observe-fun-directly) before recommending a
   change.

A controller that reads exact positions and identifiers can track bullets that
a person loses against foam or behind a sprite. Simulated survival and
on-screen readability require separate evidence.
