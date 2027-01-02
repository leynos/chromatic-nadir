# Work from motion to openings

Use this reference to derive a pattern, diagnose a crossing, or estimate the
cost of a phase. Adapt the equations to the target game's coordinate system,
integrator, input sampling, and order of events. The worked conventions use the
Chromatic Nadir prototype. The curved motion and secondary emitters below are
design options and need explicit support in the target engine.

## Establish a clock and a coordinate system

Work in native pixels on a 240 × 320 field at `H = 60` simulation ticks per
second. Draw at 480 × 640 by doubling each axis once. Keep fractional world
positions between ticks. Round for drawing only. A shot travelling at 120
native pixels per second moves 2 native pixels or 4 output pixels per tick.

Positive `x` points right, positive `y` points down. Angle zero points down and
a positive quarter turn points right. Write the authored units next to each
value. Convert degrees to radians once before trigonometry.

```plaintext
θ = degrees × π / 180
u(θ) = (sin θ, cos θ)
aim = atan2(target.x - muzzle.x, target.y - muzzle.y)
age = (tick - release_tick) / H
position = release_position + speed_per_second × age × u(θ)
```

Check the four cardinals before porting a formula. A function taking
`atan2(y, x)` for a conventional Cartesian heading needs the arguments in the
order above.

Design for separation at release. Keep the muzzle farther from the pilot than
the sum of the damage radii, even when the pilot rushes the emitter. If a shot
would already touch the core at birth, consider withholding it and flagging the
overlap for review. The experimental Chromatic Nadir JavaScript simulation
currently emits the shot and tests contact from the start of that step. A pilot
directly on the muzzle is hit immediately, even when moving away. The reported
tick is the end of the step.

Keep **cue**, **lock**, and **release** distinct. For a locked fan, read the
target once for the whole volley. If the muzzle moves after lock, state whether
the saved value is a bearing or a world point. Those give different headings at
release. Shots already in flight retain their state if the source moves.
Attaching shots to a rotating parent changes the pattern substantially.

## Compose a schedule and a shape

Distinguish the outer sequence of volleys from the simultaneous shots in one
volley. This is the useful composition behind the
[declarative syntax article][syntax] and the
[Danmokou tutorial on repeaters][repeat]. Write down which index owns each
variation. In this schedule, each volley samples its own bearing and all shots
in the volley share that sample.

```plaintext
for k in 0 .. volley_count exclusive
    release = first + k × period_in_ticks
    origin = muzzle_at(release)
    axis = bearing_at_lock(k) + initial_offset + k × turn_per_volley
    for i in 0 .. shots_per_volley exclusive
        relative_angle = (i - (shots_per_volley - 1) / 2) × step
        emit(release, origin, axis + relative_angle, speed, lifetime)
```

Schedule using integer ticks. If the engine consumes variable render deltas,
advance the fixed simulation in order, including all intervening inputs and
collisions. Define the first tick on which a new shot can hit. Test one tick on
either side of a volley, the last repetition, and the first tick after wrap.
Specify whether the turn resets on wrap.

- **Fan.** For `n` shots over a total span `A`, use `step = A / (n - 1)`
  when `n > 1`. Centre a singleton. Odd counts put a bullet on the final fan
  axis after offset and turn. Even counts straddle that axis. Preserve
  fractional half-steps. A five-way fan with a 12° step spans 48°.
- **Ring.** Use `θᵢ = axis + 2πi/n`, for `0 ≤ i < n`. A full turn repeats
  the first spoke, so omit that endpoint. Alternating the axis by half a spoke,
  `π/n`, turns a fixed opening into a weave.
- **Spiral.** Add `kδ` to the starting axis for volley `k`. Each shot flies
  straight from a fixed origin. With constant turn, common speed `v` and period
  `T` seconds, successive volleys differ in radius by `vT`. With a turn of
  `δ ≠ 0` radians per volley, the continuous spiral through one arm's samples
  advances `2πvT/|δ|` in radius per full revolution. For identical spokes, a
  turn of `p/q` of one spoke spacing, in lowest terms, repeats the set of
  headings after `q` volleys. A whole-spoke turn can appear motionless. Check
  the seam and overlapping ages.
- **Flower.** Set `φ = 2πi/n`, `θ = axis + φ`, and
  `vᵢ = v₀ × (1 + b cos(mφ))` for integer lobes `m > 0` and `|b| < 1`. Sample
  several shots per lobe. Rotating the axis turns the whole bloom. Tying the
  speed to the world angle instead can leave the tips stationary. Check whether
  a fast tip overtakes the previous slow valley.
- **Crossfire.** Two sources can draw an apparent lattice yet reach the
  crossing at different times. For muzzle `(x₀,y₀)`, a downward ray reaches row
  `y` at `x = x₀ + (y - y₀) tan θ`, after `(y - y₀)/(v cos θ)` seconds. Reject
  non-positive vertical speed for a lower row. Add the release time. Compare
  both arrival times and the time the pilot needs to leave.
- **Curtain.** Lay out muzzle positions along a rail, omit selected slots,
  and move the omissions between volleys. A sinusoidal opening centre
  `c(t) = c₀ + A sin(ωt + φ)` has peak lateral speed `|Aω|`. Sample at
  *arrival* times, check screen clipping, and inspect quantization to slot
  indices. One rounded slot can jump farther than the pilot can travel.
- **Stack.** Fire several speeds on one bearing. Simultaneous shots separate
  by `|v₂ - v₁|t`. For a faster shot following a slower one on the same ray
  after `T` seconds, they coincide at distance `v₁v₂T/(v₂ - v₁)` for
  `v₂ > v₁ > 0`. Danger shapes overlap earlier. A fast shot emerging from a
  slow, identical sprite can be hard to predict.

For visual experiments compare [Phaser's emitter examples][phaser] with
[npaka's catalogue][forms]. Keep the requested game's conventions for axes,
collision radii, and focus speed.

## Change motion deliberately

Consider a projectile of age `t` seconds with initial bearing `θ`. To change
speed along the same line, add `u(θ)(v₀t + at²/2)` to the release position. For
braking with `a < 0` and `v₀ > 0`, clamp elapsed time at `-v₀/a` if the shot
should stop. Without that clamp it reverses. A reversal deserves its own cue.
In an engine using discrete updates, match its update order and rounding before
comparing the result with this continuous formula.

For constant speed `v` and angular velocity `ω` radians per second, integrate
the velocity vector. With `ω ≠ 0` the displacement is

```plaintext
Δx = (v / ω) × (cos θ - cos(θ + ωt))
Δy = (v / ω) × (sin(θ + ωt) - sin θ)
```

Use the straight-line limit for zero turn. Near zero, a numerically stable
equivalent is `vt × sinc(ωt/2) × u(θ + ωt/2)` with `sinc(z) = sin(z)/z` and
`sinc(0) = 1`. Preserve continuity when changing laws by sampling the position
and bearing at the boundary. Bound steering rate and duration for homing, then
signal release into a predictable line. A clean rehearsal should teach the
player how much time they have to misdirect the next one.

## Measure space at the core

Let `P` be core radius and `B` projectile damage radius. For discs with
inclusive contact, the core centre must stay strictly farther than `P+B` from
the shot centre. For design checks add a separate allowance `m` for control
error, giving `R = P+B+m`. Report physical contact and the design allowance
separately. Do not count a drawn glow as a damage radius.

For two shots a distance `d` apart, the open length *between them along their
joining line* is `max(0, d - R₁ - R₂)`. Its existence says nothing about
whether the opening can be reached in time. For `n ≥ 2` equally spaced shots at
radius `r`, adjacent centres have chord distance `2r sin(π/n)`. A 24-shot ring
with `P = 2`, `B = 3`, and `m = 1` has about 11.49 pixels of open chord at
`r = 90`. For 10 pixels of open chord, solve `r ≥ (10 + 2R)/(2 sin(π/24))`,
about 84.27 pixels. At 120 pixels per second, the first whole tick giving this
much separation is tick 43 after release. Recheck crossings with the next ring.

To budget a lane change, let `d` be the required lateral displacement and
`s > 0` the available lateral speed in pixels per tick. Under ideal horizontal
control a closed target at that distance needs at least `ceil(d/s)` ticks. An
open boundary exactly `d` away needs `floor(d/s) + 1`. Subtract this from the
time between the first distinguishing cue and the deadline, then deduct the
measured input delay. A negative balance rules out a fresh read under those
assumptions. A positive one still needs a swept route test.

For a row at `y`, a shot at `(xᵦ,yᵦ)` excludes a closed interval if
`|y - yᵦ| ≤ R`. Its half-width is `sqrt(R² - (y - yᵦ)²)`. Merge touching
intervals, clip to the allowed core bounds, and take the complement. Keep track
of open endpoints. In successive snapshots expand the previous safe set by the
maximum lateral displacement before intersecting it with the new one. This
gives an optimistic reachability check on a fixed row with continuous steering.
Actual discrete inputs, obstacles between snapshots, and freedom to change
depth can all change the answer.

## Test the route through time

Use relative motion to check the entire tick. Let `a` and `b` be core positions
at its ends and `c` and `d` the corresponding shot positions. For linear motion
over the shared active interval,

```plaintext
r = a - c
w = (b - a) - (d - c)
u = 0 if dot(w,w) == 0 else clamp(-dot(r,w) / dot(w,w), 0, 1)
nearest² = dot(r + u × w, r + u × w)
hit = nearest² ≤ (P + B)²
```

A stationary core at the origin and a shot moving from `(-4,4)` to `(4,4)` with
combined radius 5 pass both endpoint checks and still collide midway. Test
tangency, equal velocities, a birth at the core, and removal on the same tick.
Split the interval at activation, teleports, turns, and control changes. Use
the game's actual boundary rule. Splitting movement at an edge and
interpolating to a clamped destination can yield different paths.

A curved arc can leave the chord between updates. Subdivide an arc into
segments of at most half a turn. For an arc of radius `r` and angular span `α`
the maximum sagitta is `r(1 - cos(α/2))`. Use it as a spatial error bound for a
stationary target. For moving pairs, bound the error at equal times. A bound
`A` on relative acceleration gives maximum linear interpolation error `Ah²/8`
over `h` seconds. Expand the radius by that error to rule out clearly separated
segments and refine ambiguous contacts. A beam needs its own active interval
and shape, often a segment with rounded ends. Test its whole swept area and
transitions as well as its endpoints.

## Keep execution and review bounded

A train of `n` shots every `p` ticks with lifetime `L` ticks occupies at most
`n × ceil(L/p)` simultaneous slots when expiry precedes new births and each
shot lives on `[birth, birth + L)`. If births precede expiry, count both at the
boundary. For multiple periodic schedules, count the largest rolling sum of
births over each applicable lifetime, including previous cycles. Sum per-source
upper bounds if the joint period is impractical. Account for concurrent
enemies, children, and secondary effects. Cap depth, multiplicity, tick count,
and active work. Flag an over-budget design before play. Dropping arbitrary
bullets can destroy the intended rhythm.

Tie random choices to a stable seed and an explicit scope, such as one offset
per volley. Keep unrelated cosmetic draws out of the simulation. Record a
stable release order, including coincident events. Check replay at different
draw rates. For an observed failure, report tick, source, shot index, aim
sample, core position, closest separation, and input. Use the
[workshop](workshop.md) to distinguish geometry, execution, and player
experience.

[syntax]: https://medium.com/swlh/describing-bullet-hell-declarative-danmaku-syntax-d912d0a2ac02
[repeat]: https://dmk.bagoum.com/docs/articles/t01.html
[phaser]: https://phaser.io/tutorials/game-mechanics/bullet-hell-patterns
[forms]: https://note.com/npaka/n/n5d38b7d84173?hl=en
