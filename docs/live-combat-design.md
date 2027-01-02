# Live combat on a scrolling stage

**Proposed, 2027-01-02.** Give a stage one pilot, one 60 Hz clock, and one
ordered field of hostile shots. Let enemies join and leave that field. A pilot
who destroys a gun stops its next volley and still has to dodge its last one.

The [Rust engine](headless-engine.md) runs one attack. The
[map viewer](stage-maps.md) paints the scenery. This proposal connects them and
takes its visual direction from the [film](build-trailer.md). The stage format
and controls below are design examples. [ADR 0003][decision] explains why the
simulation owns time.

## 1. Play the last rooftops in Hong Kong

Kite descends on the left above the city. Its ribbons invite a slow move to the
right. Lantern appears across the screen before Kite finishes. A pilot can take
the long way round or slip left and come back sooner. Chasing an early kill
means leaving that comfortable line. Each route should lead to Moon Gate
without firing.

Figure 1 aligns the two firing clocks with the horizontal position of the
pilot. Time runs to the right. Each white dot marks a volley.

![Kite and Lantern overlap above two routes around a central hit][timeline]

*Figure 1. Two focused routes on the first start, with the pilot at y = 264.*

Start at (120, 264) in a clear field. Focus during each move, then wait. Each
interval includes its start and excludes its end. Swap left and right on seed 1.

- **Long dodge.** Move right on `[3680, 3708)` and left on `[3810, 3838)`.
- **Short dodge.** Move left on `[3689, 3701)` and right on `[3810, 3822)`.

The [worked schedule][specimen] uses the campaign's [Kite and Lantern][escorts]
and [Moon Gate][bosses]. Run the two design checks from the repository root
with Node.js 22 or later.

```sh
node --test tools/danmaku/rooftops.test.mjs \
  tools/danmaku/weapon-calibration.test.mjs
```

The [crossing check][crossing] runs the existing JavaScript fields side by
side. Without player fire or body contact, each gun only needs the same
pre-move pilot position and its own clock. Scale the flight paths, stop
releases after one escort cycle, and let every shot travel.

- A stationary pilot loses to Kite's local shot 14 at completed tick 3741.
  Both routes survive all 49 combinations of shifting departure and return by
  up to three ticks each, on both starts. The smallest swept clearance on the
  four unshifted routes is about 1.89 native pixels.
- At tick 3611 Kite already has eight shots in flight. At 3754 the two counts
  are 31 and 19. At 3845 they are six and 26. The peak is 53. The last shot
  leaves at 4048. Resetting at either cycle boundary changes the challenge.
- The pilot returns to centre. Moon Gate enters at 4288. Its firing clock
  and the [delayed reader][pilot] start at 4378. The first volley is at 4401.
  The reader survives all 372 shots. The field clears at 5193 on both seeds.
  The stationary control loses 241 ticks into the attack. The check keeps
  running after first contact to measure the whole field.

The live stage must carry in the actual position, weapon state, and shots.
Repeat the test with reachable entries before adding an earlier wave. Watch
players try the turn over the animated roofs. An input tape cannot say whether
a person spotted the opening.

## 2. Put time and decisions in the domain

Retain [ADR 0002](adrs/adr-0002-headless-flight-engine.md). Add a `StageRun`
alongside `Flight`. One call to `StageRun::step` accepts a `StageInput`
containing the existing digital `Input` and held Fire. It commits one tick or
leaves the run unchanged. A quiet stretch still advances the pilot, weapons,
camera, and pending entries.

| Owner                     | Proposed responsibility                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [nadir-danmaku][domain]   | Validate a resolved schedule. Own actors, pilot, weapons, shots, cues, outcomes, and checkpoints. Reuse the existing path, volley, movement, and contact maths. |
| [nadir-flight][adapter]   | Resolve files, stage bindings, and names. Adapt recordings, search, and command output to the domain.                                                           |
| [nadir-flight-bevy][bevy] | Sample held input, step the active stage once, and observe the result in the ordered fixed sets.                                                                |
| Presentation host         | Resolve art, draw a completed boundary, and manage the window. It can run on a different cadence from the pilot.                                                |

*Table 1. Proposed responsibilities at the stage boundary.*

Preserve the [single-flight API][flight] and version 1 recordings. Give each
actor an immutable pattern, path, stable ID, local clock, and life state. Share
emitter operations inside the domain. Keep a stage driver beside
[`drive`][ports] because its ports see a stage and its input includes Fire.

Observe the initial or resumed boundary first. Reject an invalid horizon before
calling either port. A failed pilot leaves that boundary intact. A failed
observer reports the committed tick. Resume by observing it again, without
repeating input or advancing twice. Give each event a tick and ordinal so
recorders can recognize a repeated delivery. Borrow poses, health, shots, cues,
and events until the next step. A recorder must copy any data it retains.

### Record and fork

Use a distinct `stageReplayVersion: 1` envelope with stage ID, schedule and
pack digests, engine rules version, pilot, difficulty, seed, and
`[ticks, dx, dy, focus, fire]` holds. Record resolved inputs after remapping
and auto-fire. Reject unknown fields, mismatched content, zero runs, invalid
axes, and overflow before simulation. Bound the first format to 1 MiB and 7,200
ticks, as for [flight recordings](headless-engine.md). The worked schedule fits
even with the full drain. Record build and target for numerical comparisons.

Share immutable content between checkpoints. Copy the schedule cursor, consumed
IDs, frozen variants, camera, actors, health, weapon timers and steering,
pilot, shots in birth order, serials, hit, outcome, and any pending
transitions. Save controller history separately when resuming a delayed pilot.
[Matching the pilot's position alone](danmaku-state-graph.md) can merge two
different futures.

## 3. Schedule the ground and the aircraft separately

Keep [`.dmk`](danmaku-language.md) for bounded firing rules. The stage ID
selects a [map][map] and [roster][roster]. Each encounter binds a trigger and a
set of consumed object IDs to one or more actors. Resolve each
`(pack, pattern)` pair to a compiled attack, [tactics][tactics] path, and
[sprite][strips]. Using the pattern name alone would confuse the two Manta
attacks. A missing ID, repeated claim, unexpected object shape, unknown
property, or version mismatch rejects the stage before play. Report the stage,
marker, actor slot, and offending field.

### Resolve the camera

Use the hidden `Flight plan` object layer. Bind by stage and
[Tiled object ID][tiled], never by a repeated name or a painted animation. The
13 maps contain 26 camera points, 22 cues, 30 zones, three pivots, 12 routes,
and one basin. The first format supports point cues and the final camera stop.
Leave unbound annotations inert. Adding a trigger for a polygon, route, or area
needs a choice of crossing edge and tests for that shape.

The maps are 768 display pixels wide. Cameras 1 and 2 mark the centres of the
launch and finale views. Use a 480 × 640 crop with left edge 144. For map height
`H` and boundary `t`, compute the vertical origin and first crossing in
display pixels.

```text
top(t) = max(0, H − 640 − 2t)
activation(y) = max(0, ceil((H − 640 − y) / 2))
field point = ((mapX − 144) / 2, (mapY − top(t)) / 2)
```

Check both camera endpoints against the map. Use the last transform only for
terrain anchors. The actors below fly in 240 × 320 native space independent of
the scroll. The camera takes 3,232 to 5,056 ticks to settle across the current
maps. Keep the scenery clock running when the scroll stops.

At launch, consume bound cues in `[top(0), H)`. Stages 01, 05, 06, and 10
already have a visible cue. Subsequently process `newTop ≤ y < oldTop` in
descending Y, breaking ties by object ID. Horizontal position never gates a
crossing. Reserve the whole `consume` set once, including its trigger. A pause,
a pan, or a checkpoint restore cannot rearm it. Start `settled` on the first
boundary with `top = 0`, after the row crossings. Treating the finale centre at
y = 320 as a cue would start the boss 160 ticks early.

### Turn a trigger into a flight

Let `A` be the activation boundary and `F = A + entry`. Number actors by
activation order and slot in the encounter. Resolve seed and difficulty once at
entry. For the example, use the [existing seed pair][geometry] throughout.
Opposite signs reflect the formation, ports, and pilot together.

1. **Enter.** From `A` to `F` slide the pivot vertically from just above the
   crop to its first pose, linearly over `entry` ticks. Keep the craft dim and
   invulnerable. Reject zero entry, non-positive cycles, or zero exit.
2. **Attack.** For `F ≤ t < E`, let `u = t − F` and
   `E = F + cycles × cycle`. Evaluate the existing path at `u`. Replace its X
   with `120 + sign × (lane − 120) + travelScale × (pathX − 120)`. Keep path Y.
   Only rule time wraps, at `u mod cycle`. If repeated, Lantern's 234-tick
   cycle must leave the 240-tick motion continuous. The escorts travel 20
   pixels each side of lanes 60 and 180. Keep muzzle offsets at full size.
3. **Leave.** An undefeated craft at `E` turns its guns off and flies back
   above the crop from its pose at `E` over `exit` ticks. Remove its hurt discs
   immediately. A kill replaces the craft with a visual effect. Either way,
   fired shots retain their original serial, owner, and velocity.

| Actor and marker | A    | F    | First warning | First release | Last release | E    |
| ---------------- | ---: | ---: | ------------: | ------------: | -----------: | ---: |
| Kite, 6          | 3490 | 3550 | 3557          | 3575          | 3718         | 3754 |
| Lantern, 7       | 3551 | 3611 | 3614          | 3632          | 3794         | 3845 |
| Moon Gate, 2     | 4288 | 4378 | 4383          | 4401          | 5042         | 5098 |

*Table 2. Global ticks for the three actors when no gun is interrupted.*

The two escorts bind separate markers outside the crop, at (137, 1597) and
(660, 1475). The [alternative harbour exercise][policy] consumes both for
Manta. Never install both schedules in the same run.

### Reject excess work before launch

Start with at most 128 actor activations, eight concurrent craft including
entry and exit, and four hurt discs per craft. Validate each disc's positive
radius, finite offsets, and fit within the frame. Allow only positive bounded
integer health. Bound the schedule file to 1 MiB and the complete run to 7,200
ticks. Load only known campaign IDs under the supplied asset directory. Resolve
references before replacing the active stage. Report input and mapping errors
separately from I/O failures. These proposed budgets reserve space for the
current campaign and need profiling. Check all additions and products in wide
integers.

Run the [pattern validator][validator] first. Then expand the finite release
times across actors. For each tick sum every possible birth in `[t−359, t]`
using a rolling count. Reject any total over 600 with the interval and the
contributing guns. Count a release even if a player could silence it. Reject an
invisible muzzle or an opening without 18 full warning ticks. Enforce at least
18 ticks between releases of the same rule, including cycle seams. Budget the
selected variants together. The example has no branches.

## 4. Resolve a tick without losing a shot

A boundary at `t` means that exactly `t` inputs have committed. Compute
scheduled entries, exits, and cancellations for that boundary before exposing
its view. At tick zero this is part of construction. For the transition to
`t + 1`, use the following order.

1. Sample one order. Compute the pilot's clamped displacement and each
   craft's next pivot. Resolve aim against the pilot at `t`. A warning follows
   its muzzle over `[release − 18, release)`. Only show it for a scheduled
   release inside the actor's attack interval.
2. Following the [fairness policy][fair], suppress a whole volley when
   `distance ≤ R + 12 × (3 + v/60)`. Here `R` combines the pilot and shot radii
   and `v` is native pixels per second. For a 120 px/s dart the threshold is
   64. Extinguish the cue, consume the ordinal, and allocate no serial.
   Otherwise append hostile births in activation, slot, rule, and fan order.
   Issue friendly shots from the old pilot pivot.
3. Advance existing and newborn shots. Test the full relative segments before
   retirement, including age 360. The earliest completed tick wins a hostile
   hit, then the lowest global birth serial as in `Flight`. Preserve the impact
   position even if that shot leaves the field.
4. Resolve friendly hits against targets alive at `t`. Sum damage per target,
   then apply it once. A lethal hit on a firing tick cannot undo the volley.
   Cancel later releases and pending cues on death. Emit one defeat event per
   destroyed craft. Resolve newly reached schedule boundaries and publish the
   result.

The first pilot hit ends live play, including a simultaneous boss kill. A
surviving pilot can defeat the boss or outlast it. On either path, keep
controls active and test the remaining hostile fire until the field is empty
and the last actor has gone. Record defeat of the boss separately from
survival. After its last release at 5042 even a full-lifetime shot retires by
5402. An empty field between waves cannot end the stage. Do not add contact
damage, bombs, companions, scoring, or hidden shot removal in this first
experiment.

## 5. Give each pilot a different reason to move

Use the [pilot profiles](flight-preview.md) for identity. Keep movement
identical for the first comparison. Normalize digital diagonals, move 3 native
pixels per tick or 1.5 with Focus, and clamp the radius-2 pivot to
`[6, 234] × [6, 314]`. Use remappable arrows, Z for Fire, Shift for Focus, and
Escape to pause. Sample held Fire once per tick. Auto-fire supplies the same
bit. Offer hold or toggle for Focus. Consume the selection press before play.

Use native offsets from the pivot, with Y down. Friendly angles are radians
from up towards right. Velocity is `speed × (sin θ, −cos θ)` per tick. Enemy
rules keep their existing degrees from down and pixels per second. Fire a
ballistic volley on the first ready tick and again every period while held.
Releasing Fire leaves the next ready tick unchanged. Never redirect shots
already in flight.

### Miki · Wide shot

Give the Wyvern five ports at `(3k, −12)` for `k = −2…2`. Fire a radius-1.5
needle for 10 damage at speed 8.9 every five ticks. Set `θ = 0.168k`, or
`0.047k` in Focus. Aim wide to catch a crossing pair. Focus to put three lanes
through a small target in front. All five together deliver 600 damage per
second.

### Jo · Twin arc

Steer the F-47's guns while moving. Start at zero. Before firing on any
unfocused tick apply `a ← a + 0.16 × (0.55dx − a)` using the requested axis,
even at a rail. Focus freezes the previous angle. Two right ticks give 0.16192
radians. Hold Focus and dodge left to keep that bearing.

Every four ticks fire two radius-2 lances for 22 damage each at speed 10.1. Use
`(8s, −8)` and `θ = a − s × atan(0.05)` for sides `s = ±1`. The
[gallery pose][paint] spreads both shots around a small central target. The
proposed neutral pair passes through `x = s × (8 − D/20)` relative to Jo at
distance `D` above the guns. Both reach centre at 160 pixels. Check the new
angle against the painted barrels. Peak output is 660 per second.

### Ren · Piercing beam

While Fire is on, cast a vertical capsule from `(0, −20)` to the top edge. Skip
the ray when its muzzle is above the field. Deal 13 damage per tick with
half-width 2. Hit each actor along the column once, even with overlapping
discs. Ren can line up several targets but has to stay underneath them.

- Hold Fire and Focus for 35 ticks at 10 damage. Holding longer keeps the
  charge ready and restores 13 damage. Show readiness at the muzzle.
- Release Focus early to return to plain fire with no charge. Release it
  when ready to pulse for 19 ticks at 24 damage and half-width 5, including
  that release tick. Then spend 24 ticks recovering at base power.
- Ignore recharge during pulse and recovery. Releasing Fire clears the
  charge, cancels a pulse into full recovery, and lets existing recovery count
  down. Show the remaining recovery even with Fire off.

A perfect 78-tick cycle deals `35 × 10 + 19 × 24 + 24 × 13 = 1118` damage, or
860 per second. Steady fire gives 780 and wins on a short exposure.

### Check the hit, then the damage

An actor's `hurt` list contains explicit `[dx, dy, radius]` discs. Reflect the
offsets with the sprite. Ignore shadows, fins, and transparent trim. For a shot
and disc over a tick, let `r` be their relative start, `d` the difference of
their actual displacements, and `R` their summed radii. Find the earliest `q` in
`[0, 1]` with `|r + qd|² ≤ R²`. Initial overlap hits at zero. With zero
relative movement, separation stays constant. Otherwise use the first root of
the quadratic and include tangency. Closest approach alone cannot order two
targets.

Consume the shot at the first impact, breaking exact ties by actor ID then disc
index. Mark damage before removing any target. For Ren, fix the beam at its
firing pivot for that tick. Test the shortest distance between each moving
disc's centre segment and the beam segment against the combined radius. Save
the tested beam endpoints for the painter.

The [range check][range] computes entry distances independently of the game
loop. Table 3 gives completed ticks to defeat a stationary centred target 160
pixels above the pilot. Start ready, with zero steer and no charge. Hold Fire
continuously. The last column releases each charge immediately.

| Health / radius | Miki wide | Miki focused | Jo neutral | Ren steady | Ren pulsing |
| --------------- | --------: | -----------: | ---------: | ---------: | ----------: |
| 180 / 10        | 101       | 41           | 30         | 14         | 18          |
| 450 / 16        | 235       | 85           | 54         | 35         | 40          |
| 960 / 24        | 489       | 109          | 97         | 74         | 66          |
| 4200 / 40       | 708       | 428          | 391        | 324        | 292         |

*Table 3. Proposed calibration on a single target with uninterrupted aim.*

Ren can stop the first volley of an aligned scout. Miki benefits from several
simultaneous targets. Test both cases with moving enemies before changing
health. Track time on target, volleys prevented, shots that remain dangerous
after a kill, and the safe routes available without firing.

## 6. Draw the same boundary the pilot saw

Lift the [viewer's scenery pass][stage] into a shared presentation module in
the application package when a second host needs it. Keep the
[map capture protocol](map-capture.md) and viewer controls working. Pass an
asset directory capability at load time and an absolute origin, tick, and
exactly 1,228,800 writable RGBA bytes at draw time. Reject a wrong buffer
before painting. The simulation has no access to this module.

1. Paint terrain, water, mist, ground traffic, crossings, and deck actors
   through the existing pass. Composite all aircraft afterwards. A bridge must
   still hide a boat, and water distortion must never bend a bullet.
2. Draw airborne shadows and contrails, aircraft, friendly fire, hit flashes,
   muzzle warnings, and the focus ring. Paint hostile fire over all of them and
   the white core last. Keep score text out of the dodge area. Reduce scenery
   contrast before sacrificing a warning or core. Use shape as well as colour
   to distinguish a dart from a round.
3. Use the [strip layout][art] at its native resolution. Round the pivot once,
   then put native column `u` at `round(x) + sign × (u − pivotX)`. Simply
   reversing an even-width strip shifts the gun by one pixel. Double each
   resulting pixel on both axes, clip signed coordinates on all four sides, and
   blend over the opaque map. The film's extra 80 display rows stay outside the
   playfield.
4. For loops use `floor(age × fps / 60) mod frames` with a widened product.
   Choose bank frames from steering. Resolve gold darts to the 32 `compass`
   headings from velocity, south 0, east 8, north 16, west 24. Repeat only the
   manifest's frame-local beam rectangle and anchor `corona` at the tested
   muzzle. Fade a cancelled cue without extending its damaging time.

### Keep the window out of the clock

Host the existing Bevy app inside a new `winit` and `pixels` executable.
Advance virtual time once per host update and use the [fixed schedule][fixed]
for `Input → Step → Observe`. Guard it on a running stage, including empty
waves. The rehearsal plugin guards on `ActiveFlight` and would stall in a gap.
Present the latest completed view when asked to redraw. Never advance again on
redraw or interpolate a hostile position ahead of collision.

Do at most four fixed steps per update. If a stall would need a fifth, pause
before spending the interval, preserve the last committed tick, and require
resume with a fresh time origin. On focus loss, clear held keys, Fire, and
Focus and pause. A restart also clears pending effects. While paused, allow
redraws but consume no tape. Keep the terminal hit visible even if several
steps fell between presentations. If presenting fails, pause and report the
last tick. Retrying a frame must never repeat a shot.

On Linux preserve [native Wayland startup][window], including the early
re-execution without `DISPLAY`, WSLg window settings, logical keys, and
[`pre_present_notify`][notify] immediately before presenting. Defer zero sizes
and resize only the surface. Keep integer scaling and letterboxing. Leave map
inspection on its existing 16 ms redraw loop.

The optional [`bevy_pixels` manifest][plugin] matches the Bevy 0.19 and
`pixels` 0.17 lines. Its defaults include X11. Require a separate trial with
defaults off, Wayland enabled, and an explicit presentation choice. Its
[draw and render schedules][plugin-draw] follow `PostUpdate`. Accept a switch
only after checking the resolved `winit` features, actual Wayland connection,
resize, and repeated Right presses under WSLg.

### Bound work per frame

Load and validate one map and its assigned strips before the first input. At
four bytes per pixel all 56 strips take 50.4 MiB. Selecting just the stage
cast, three pilots, and common effects takes 4.1 to 6.6 MiB. A terrain atlas
adds 21.8 to 31.5 MiB. These figures exclude scenery actors, masks, working
buffers, and graphics resources. Retire the previous stage's assets when its
last borrowed view ends.

Preallocate the 600 hostile slots and 40 friendly slots. With the top cutoff at
−16 and the widest firing angle, at most eight five-shot Miki volleys or ten
two-shot Jo volleys coexist. Ren uses a beam record. Reserve bounded event
space from the validated schedule. A capacity violation is a stage error. Never
shed hostile bullets to recover frame time. Profile simulation, scenery,
composition, and presentation separately. Report median, 95th and 99th
percentiles, missed frames, and peak allocations on named hardware against a
16.67 ms frame budget. These are design limits. The artwork targets an arcade
look at double density, without claiming original-board performance.

## 7. Prove each addition on the same crossing

1. **Schedule without weapons.** Read the specimen and reproduce Table 2,
   both signs, the 196 shifted routes, stationary hits, and all live counts.
   Fork just before 3611 and at 3845. Compare the complete continuation with
   uninterrupted play. Reject duplicate consumption, a cue at the wrong edge, a
   warning cut short at wrap, and 601 simultaneous births across individually
   valid packs. Accept exactly 600.
2. **Add damage.** Reproduce Table 3 independently in Rust. Test an initial
   overlap, grazing tangent, two moving targets in reversed storage order,
   overlapping discs, release on a lethal tick, a simultaneous boss loss, rail
   steering, rapid Fire toggling, and Ren's 34th, 35th, and 36th held ticks.
   Compare earliest kill, latest kill, and timeout with the next wave active.
   Confirm all three pilots have a no-fire route.
3. **Draw offline.** Check the map alone against existing capture bytes.
   Test clipped corners, reflected muzzle pivots, heading boundaries, a beam
   crossing two targets, a warning over the Hong Kong lights, and the core
   inside an impact. Keep a small set of review images at native scale.
4. **Run live.** Feed the same tape headlessly and through Bevy with zero,
   one, and several ticks per redraw, pause, resume, resize, and input loss.
   Compare every committed boundary. Exercise the Wayland checks above and
   measure a busy scene. Record which cue a first-time player noticed and where
   the return route became visible. Rework an unreadable turn before tuning
   speed or density.

Keep `make test-danmaku` green through all four steps. It includes the two
design checks, the existing native comparison, and the frozen studies. Use
[paired trials](danmaku-evaluation.md) to test a change, then give a fresh
pilot a chance to [find another route](danmaku-graphs.md). Retain the authored
attack until a person can read and enjoy the new decision.

[decision]: adrs/adr-0003-shared-stage-clock.md
[timeline]: examples/rooftop-timing.svg
[specimen]: examples/hong-kong-rooftops.json
[escorts]: ../assets/combat/campaign/enemies.dmk
[bosses]: ../assets/combat/campaign/bosses.dmk
[crossing]: ../tools/danmaku/rooftops.test.mjs
[pilot]: ../tools/danmaku/trials/pilots.mjs
[domain]: ../crates/danmaku/src/lib.rs
[adapter]: ../crates/flight/src/lib.rs
[bevy]: ../crates/flight-bevy/src/lib.rs
[flight]: ../crates/danmaku/src/field/mod.rs
[ports]: ../crates/danmaku/src/ports.rs
[map]: ../assets/stages/06.tmj
[roster]: ../assets/combat/campaign/stages.json
[tactics]: ../assets/combat/campaign/tactics.json
[strips]: ../assets/combat/manifest.json
[tiled]: https://doc.mapeditor.org/en/stable/reference/json-map-format/#object
[geometry]: ../crates/danmaku/src/geometry.rs
[policy]: danmaku-policy.md#an-encounter-record-above-the-firing-language
[validator]: ../crates/danmaku/src/pattern/mod.rs
[fair]: danmaku-policy.md#4-enforce-fairness-at-the-boundary
[paint]: ../tools/flight-line/web/paint.mjs
[range]: ../tools/danmaku/weapon-calibration.test.mjs
[stage]: ../src/bin/map-viewer/stage/mod.rs
[art]: combat-sprites.md
[fixed]: https://docs.rs/bevy_app/0.19.1/bevy_app/struct.FixedUpdate.html
[window]: ../src/bin/map-viewer/main.rs
[notify]: https://docs.rs/winit/0.30.13/winit/window/struct.Window.html#method.pre_present_notify
[plugin]: https://github.com/dtcristo/bevy_pixels/blob/main/Cargo.toml
[plugin-draw]: https://github.com/dtcristo/bevy_pixels/blob/main/src/plugin.rs
