# A bullet pattern policy for Chromatic Nadir

**Proposed design for encounter authors, artists and gameplay programmers.**
The [stage brief][brief] defines the settings. The [language][language] defines
the working firing rules. [ADR 0001][adr] proposes how to keep the tools in
agreement. The [Rust engine](headless-engine.md) and the [rehearsal][gallery]
run one continuous emitter. Sections 3 to 5 propose wider game behaviour. The
map viewer still interprets scenery alone.

## 1. Give the pilot something worth learning

The first time through a good attack, a pilot can explain a mistake. On the
second attempt they can see the opening earlier. With practice, that opening
can buy a longer burst on the target, a rescue, or a deliberate pause while the
rest of the screen fills with fire.

Give each encounter one sentence about the player's decision. For example,
"Draw the wing guns towards the pier, then cross under the slower pink row
while the other wing reloads." Sketch the useful empty space at three instants.
Label the first cue, the last safe departure, the return lane and what an
expert can gain by leaving later. Build the pattern around that sketch. If an
instruction only describes the emitter, the encounter still needs a player
decision.

The supplied [analysis of expert play][reading] distinguishes reading flight,
[quick routing][route] over the next few moments, and a rehearsed strategy.
Take that as a testable design hypothesis. A pilot might remember to start
left, see the nearer crossing reverse, and choose to wait. The wait is an
active decision. A short movement tape can equally reflect mastery, a
stationary exploit or an empty screen. Watch the inputs alongside the threats.

### Give each attack a job

The [nine baseline rehearsals][source] introduce the following movement
vocabulary. One tick is 1/60 second. A cycle ends when the schedule repeats.
Shots can still be crossing the pilot's row.

| Enemy   | Shots / ticks | Read and respond                                         | Failure to watch for                                |
| ------- | ------------: | -------------------------------------------------------- | --------------------------------------------------- |
| Tern    | 9 / 180       | Bait the middle dart, step late and recover centre.      | A permanent rail hold.                              |
| Wasp    | 14 / 180      | Enter an even fan's seam, then sidestep the sting.       | The sting looks like another seam.                  |
| Scarab  | 59 / 216      | Change gaps between rings. Save room for the aimed tail. | The final dart punishes both sensible exits.        |
| Skate   | 39 / 210      | Follow one blade of the sweep and turn back.             | Both blades shut on the same tick.                  |
| Ace     | 78 / 240      | Track the turning spokes while placing the triplet.      | A fast dart disappears under a slow round.          |
| Raptor  | 33 / 210      | Shift attention to the next wing before it fires.        | A late cue demands an unseen reversal.              |
| Hermit  | 54 / 240      | Read the two claws as a moving crossing.                 | A destructible claw is mandatory for survival.      |
| Manta   | 70 / 300      | Choose a broad outside slide or a short diagonal.        | The second wing seals the route from the last wave. |
| Bastion | 190 / 360     | Place the aimed volleys, then ride a gap in the iris.    | A new cycle arrives before the pilot can reset.     |

_Table 1. Current firing schedules and proposed design checks. A shot count
describes workload. It cannot rank difficulty._

The [campaign fleet](campaign-fleet.md) adds 33 rehearsals. Keep a shared
enemy's movement cue consistent across maps. Petrel's two floats start the
crossing fans on both the beach and the shipyard. Change the terrain to test
whether the same gap reads against white surf and dark water. On a boss, tie
each change in the pattern to a visible part of the machine. Perihelion
switches from the wings to the core for the first ring at tick 151. Check that
all three positions are readable before adding more fire.

The three [fighters][gallery] should make different use of the same openings.
Let Miki sweep a spread over flank targets before tightening it on a gun. Give
Jo a reason to keep the guns angled through a sideways retreat. Give Ren a
column of vulnerable targets worth lining up beneath. Test with the weakest
available fire and no allies first. Any shortcut from destroying a gun should
have a visible cost or a deliberate teaching purpose.

### Give the eye a reliable order

Use the Summer Edition palette and [sprite drawing order][gallery]. Keep the
small white core visible over everything. Bound the glow of a hostile shot with
a dark keyline. Use pink circles for the main moving structure, pointed gold
darts for the contrasting thread and cyan for friendly fire. A dart's point
shows travel. Either hostile shape can use fixed or aimed fire. The muzzle
warning tells the pilot which gun is about to commit.

Judge the complete moving scene at 480 × 640. Switch weapons and wingmen on,
then compare with them off. Try greyscale, reduced effects, daylight surf and
night signs. Preserve inside and outside edges of an opening during muzzle
flashes, hit effects, foreground passes and bomb recovery. Suppress local glare
or reduce background contrast before increasing hostile brightness. Recheck the
same region with the camera off centre.

## 2. Work a crossing from first cue to recovery

[Lights across the harbour][harbour] is a separate Manta exercise for Hong
Kong. It reuses Manta's flight path, with an alternative firing schedule. Keep
it out of the nine-attack comparison. Start at (120, 264) in an empty field on
seed 0. Each wing releases five volleys of five shots, 28 ticks apart. The left
warning starts at 12, the right at 42. Faster darts from the right cross the
pink rows from the left.

[![Fighter sliding left between pink rounds and gold darts][plate]][plate]

_Figure 1. A focused slide at ticks 105, 158 and 207. The lower row removes
colour. This study uses a darkened map sample and simplified muzzle cues.
Street lights near a warning merit a moving contrast check._

With a left-wing turn of 6° per volley, waiting through the entire cycle works.
The slide below loses at 166 and the climb at 157. Change **only** that turn to
8°. The stationary pilot now meets round 17 on tick 196. Two responses survive
to 360 and finish in the starting position. Use half-open input intervals,
waiting everywhere else.

- **Ordinary slide.** Focus left on `[110,130)` to reach (90, 264). Focus
  right on `[288,308)`. The closest pass leaves 4.30 native pixels outside
  contact with dart 49. Holding the first move for 18 through 23 ticks and
  matching the return duration also works. The adjacent 17 and 24 fail.
- **Precision climb.** Fly up and right at full speed on `[127,135)`, reaching
  roughly (136.97, 247.03). Return down and left on `[288,296)`. The spare
  distance against round 8 is 2.30 pixels. Seven ticks also work. Six and nine
  fail. A future scoring objective could reward the climb.

To check spare distance, subtract the pilot and shot radii from closest centre
separation. On each tick use the relative starting displacement `r` and
relative displacement over the tick `v`. Evaluate `|r + uv|` at
`u = clamp(−dot(r,v) / dot(v,v), 0, 1)`. Set `u = 0` for zero relative motion.
Take the minimum across shots and ticks. A value of zero after subtracting the
radii is a hit. Use the actual clamped pilot motion at a rail. Re-simulate
later aimed shots for each new input history.

Changing only the starting tick of the 20-tick slide in 110…200 gives three
inclusive windows, **110–128, 138–149 and 164–193**. Reporting only the first
and last departure would invent two safe intervals. The [tests][test] also
reflect both routes on seed 1 and check that no bullet remains at 360. The
experiment also exposes a shortcut. Hold left the entire time, focused or at
full speed. On seed 0 the pilot reaches X = 6 unharmed. Holding right on seed 1
works at the other rail. On seed 4 even waiting works. The edit teaches the
intended crossing from the centre, but a designer needs to decide whether to
reward leaving the rail or close that shortcut before using this encounter.

Run `cargo run --locked -p nadir-flight --example harbour` for a
[native search](../crates/flight/examples/harbour.rs) over the 91 departures on
each mirrored start. It forks the live flight before moving and checks that
each surviving pilot returns home with an empty field. The reported intervals
include both endpoints.

## 3. Bind fights to the thirteen stages

Treat Tiled's hidden `Flight plan` as an authoring surface. The names below
come from the actual maps. Each suggestion pairs a movement with a reason for
the player to notice it. Stage mechanics are proposals. In particular, the
current language has no wind, deflection, rescuing, damage or changing speed.

| Stage and marker                          | Proposed action and relief                                                                                                                     |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 Farms · Lock-on drones                 | Isolate Tern's three locks between irrigation sweeps. Leave the return to the silo clear.                                                      |
| 02 Bondi · Surf spray                     | Show Wasp's empty centre on sand, repeat over surf, then let the flypast clear the lane. Spray can hide the source briefly, never a live shot. |
| 03 Pilbara · Pit arena                    | Teach Skate beside the train. Open the pit for a larger second sweep. Shooting an ore car buys a wider return.                                 |
| 04 Ho Chi Minh City · Scaffold deflection | Show a marked reflection point before changing a row's path. Start with two fixed fans on either side of the tower.                            |
| 05 Kuala Lumpur · Draft entry             | Place Raptor's alternating muzzle flashes on opposite sides of the racing line. Offer a faster exit through the draft.                         |
| 06 Hong Kong · Rooftop crossfire          | Try the harbour exercise first. Keep the koi hologram behind the gold thread. Reserve the climb for bonus damage.                              |
| 07 Imabari · Twin hull                    | Offset Manta's wings across the hulls. Weave through one side while the nearest gantry retracts.                                               |
| 08 Vladivostok · Mech ambush              | Reveal Hermit's claws above the stacks before the first crossing. Let a destroyed claw open an escort lane.                                    |
| 09 Bering Strait Dam · Crosswind          | Telegraph drift with spray, show it on slow rounds alone, then add an aimed tail. Hold fire through the allied crossing.                       |
| 10 `Charriot Harbor` · Crater rim         | Rotate Scarab's rings around the crater. Let the pilot break towards the harbour wall between blooms.                                          |
| 11 Iqaluit · Civilian defence             | Pull the aimed volley away from the convoy. Offer the north and south rescues as optional detours with a visible rejoin.                       |
| 12 Daneborg · EMP pulse                   | Teach Ace's spoke speed before the radar pulse. Dim the grid during interference and preserve silhouette and core.                             |
| 13 Bárðarbunga · Carrier final form       | Reprise the wing locks and turning ring over lava. Hold back the next phase until the ash and old fire leave a readable exit.                  |

_Table 2. Proposed sequence mapped to the [stage maps][maps]. Match a cue by
stage and object ID. Display names can repeat._

### An encounter record above the firing language

A proposed stage binding would name the map object, entrance, flight path,
compiled attack, repetition count, exit, cancellation policy and any mutually
exclusive alternative. Keep the stage scheduler responsible for enemy movement,
deployment, ally events and victory conditions. A gun can only resolve a
bounded firing rule. The renderer consumes poses, warnings, shots and contact
events without making decisions about damage.

For example, the following record is **illustrative**, outside the `.dmk`
grammar. The [Hong Kong map][map06] has two `Rooftop crossfire` cues, IDs 6 and
7. The author selects one leader and spends both cues on a single enemy. The
rehearsal pack and harbour exercise each use the identifier `manta`, so the
binding must also identify the pack.

```json
{
  "stage": "06",
  "trigger": 6,
  "consume": [6, 7],
  "path": "manta",
  "pack": "harbour",
  "pattern": "manta",
  "cycles": 1,
  "entry": "clear",
  "exit": "drain",
  "on_kill": "stop_emission"
}
```

The [live combat proposal](live-combat-design.md) tests a different choice. It
assigns one cue to Kite and one to Lantern. Replacing the record above with
that pair lets the second aircraft fire while the first is still on screen.
Keep the two exercises separate.

Trigger on the camera's first northbound crossing of the marker's Y coordinate
with its leading edge. Process skipped rows in travel order. Reserve the
consumed IDs together and save the set in checkpoints. Do not retrigger on
lateral panning, pause or recovery. Choose a visible entry path even when a
marker lies outside the horizontal crop. For a point anchored to terrain,
subtract the camera's top left in display pixels and divide both axes by two
before handing it to the native field. The cue position need not be a muzzle.

The example assumes clear entry. It does not teleport the live pilot to the
test fixture. Validate the whole set of reachable positions at the hand-off or
add an earlier approach that teaches the alignment. If an entry cannot be made
safe, choose a prevalidated lighter branch or continue the quiet exit. Record
the reason in the replay.

## 4. Enforce fairness at the boundary

These are proposed game constraints. The compiler guarantees finite syntax,
ranges and single-emitter bounds. The current [field][field] deliberately lets
a coincident muzzle hit immediately. A stage needs stronger checks.

1. **Before release**, resolve all bindings and variants, reject duplicate
   consumption, unknown paths or unsupported effects, and check the combined
   schedule. Require a visible muzzle and a distinct 18-tick warning before
   each damaging volley. If the opening is earlier than tick 18, start warning
   in an explicit lead-in or reject the placement. Version 1 shows only the
   next volley per rule. Require at least 18 ticks between its releases,
   including across wrap, or design a new cue for the whole burst. An aimed cue
   cannot promise the target position before lock.
2. **At entry**, lock the difficulty variant and seed. Count a declared
   preparation interval before starting the firing clock. Once shown, retain
   the cue's timing and tell the player when a killed or suppressed gun goes
   dark. No hidden retargeting or per-frame difficulty response.
3. **On each tick**, apply scheduled phase transitions, cancellations and
   input-triggered protection first. Resolve enabled guns in encounter, rule
   and child order using the current poses. Test the complete movement before
   retiring shots. Apply newly earned kills for the next tick. Document this
   order in any new field version and test simultaneous kills and contacts.
4. **When a pilot seals a gun**, suppress its whole volley if the muzzle
   is too near. As a conservative starting experiment, require
   `distance > R + 12 × (3 + v/60)`, with combined radius `R` and projectile
   speed `v` in native pixels per second. This buys twelve ticks against direct
   closure at maximum pilot speed. The warning precedes this travel time. At
   120 pixels per second a dart needs more than 64 pixels. Advance the
   scheduled index even on suppression. Test whether repeated sealing empties a
   phase. Treat the constant as a proposed tuning choice.
5. **On death of an emitter**, stop new emissions and pending warnings. Live
   shots keep their trajectories unless an explicit, visible phase clear
   cancels them. A bomb clears eligible shots before collision and gives a
   marked recovery period. End protection only on a readable field. A survival
   route must work without a bomb, pickup, companion or damage threshold.
6. **At hand-off**, carry surviving shots and the pilot into the next
   decision. Check the latest normal kill, earliest kill and timeout with the
   next encounter active. Test both sides of the cycle seam. Never infer
   recovery from the time between emissions alone.

### Bound work without changing the pattern

Start with 600 hostile shots as the rehearsal's **combined** working ceiling
for a proposed first implementation. This is an authoring limit, unrelated to a
measured hardware ceiling. Sum all emissions across the current and preceding
359 ticks, counting simultaneous guns, abrupt restarts and overlapping exits.
For mutually exclusive branches maximize over reachable schedules. A direct
implementation uses a 360-slot array of counts and a running total. Reject an
over-budget combination before spawning it. Dropping just the last few bullets
could seal the wrong opening or create an exploit.

Give presentation effects and friendly shots separate measured bounds. Profile
the densest legal scene with the carrier, beams, wingmen, lava and ash on the
intended hardware. Report simulation, drawing and presentation time separately
against 16.67 ms at 60 Hz, together with peak live shots, allocations and
missed frames. Preserve fixed steps under visual load. No CV1000 timing claim
follows from a desktop rehearsal.

## 5. Decide what enters the game

1. **Author.** Use the [design skill][skill]. Write the intended movement,
   cue, ordinary exit, reward for risk and recovery. Link one plausible losing
   tape and two successful alternatives. Record the intended skill level and
   entry state. Change one dimension at a time.
2. **Probe.** Compile, replay, mirror and test nearby departure times.
   Try waiting, rail holds, one-change inputs, delayed readers and the
   [graph search][graphs]. Put every surprising route back through the original
   field without a controller. Test the next wave. A search miss leaves the
   question open.
3. **Review difficulty.** Prefer a wider useful time window, fewer competing
   threads or longer recovery for an introductory version. Increase one demand
   at a time. Offer expert score risk through alignment, rescue timing or early
   destruction. Keep cue meaning and contact geometry stable across variants.
   The [paired speed test][evaluation] found that a blanket speed reduction
   took away some clean routes.
4. **Watch people play.** Counterbalance the original and candidate across
   players, using fresh and practised runs. Before showing the solution, ask
   where the shot was aimed, when they decided to move and which alternative
   looked possible. Repeat after one cue explanation. Ask which version they
   want to replay and why. Log inputs, missed cues, recovery after a mistake,
   unintended safe spots, time on target and route choice by aircraft.
5. **Promote explicitly.** Require the combined budgets, readable live scene,
   replay parity and a demonstrated ordinary route across the supported starts.
   Have a designer review both gains and lost routes with the human responses.
   Preserve the old pack, new pack, versioned bindings, seeds, input tapes and
   decision. Reject the change if it wins by hiding the shot or collapsing
   choices. No automated score publishes content.

Community [pattern sketches][ideas] are useful for tying geometry to a place.
[Pattern classifications][types] suggest which movement a mixed-speed wave
might teach. [Developers' accounts][maths] motivate the simple vector update in
the [working language][language]. The [discussion of skill transfer][hg] also
illustrates why a claim about learning should be tested on a new stage. These
are design prompts. The measurements above concern this game's field.

[brief]: ../reference/stages.md
[language]: danmaku-language.md
[adr]: adrs/adr-0001-shared-pattern-experiments.md
[gallery]: combat-sprites.md
[reading]: https://www.youtube.com/watch?v=UYYws1JluMY&t=1248s
[route]: https://www.youtube.com/watch?v=UYYws1JluMY&t=1376s
[source]: ../assets/combat/patterns.dmk
[harbour]: ../examples/danmaku-compile/harbour.dmk
[plate]: harbour-crossing.png
[test]: ../tools/danmaku/harbour.test.mjs
[maps]: stage-maps.md
[map06]: ../assets/stages/06.tmj
[field]: ../tools/danmaku/field.mjs
[skill]: ../.agents/skills/danmaku-design/SKILL.md
[graphs]: danmaku-graphs.md
[evaluation]: danmaku-evaluation.md
[ideas]: https://www.shrinemaiden.org/forum/index.php?topic=246.0
[types]: https://www.shrinemaiden.org/forum/index.php?topic=7779.0
[maths]: https://www.reddit.com/r/gamedev/comments/udxxjb/shmup_devs_how_much_math_do_you_need_to_make_a/
[hg]: https://hg101.proboards.com/thread/6982/oh-bullet-danmaku
