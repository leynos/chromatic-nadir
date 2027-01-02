# Run a danmaku flight in Rust

The headless engine flies one enemy against one pilot. It accepts the same
[version 1 firing patterns](danmaku-language.md) and digital controls as
[Flight Line](combat-sprites.md). It can play a recording, stop on a collision,
or fork a live encounter to compare two decisions. The command needs no window,
graphics driver, audio device, or JavaScript runtime.

## Compare a recording with a stationary pilot

From the checkout root, build the command and try two runs of the same attack.

```sh
cargo build --locked --release -p nadir-flight --bin danmaku
target/release/danmaku watch bastion
target/release/danmaku idle bastion 7 720 --first-hit
```

The recording lasts 720 ticks, or 12 seconds, and finishes clear. Holding still
at the same starting position produces this result.

```json
{"id":"bastion","seed":7,"tick":147,"serial":42,"live":41,"peak":41,"hit":{"tick":147,"id":14}}
```

Dart 14 touches the pilot during step 147. The emitter has fired 42 shots, 41
remain in play, and the largest observed field has held 41. Without
`--first-hit`, the run continues through tick 720 and keeps the first hit. A
collision is a successful simulation. A malformed request, unknown recording,
or failed stream exits unsuccessfully.

`watch ID` uses a recorded seed and its controls. `idle ID SEED TICKS` tests a
stationary pilot. Both recognize all 42 opponents. The
[original nine](../assets/combat/patterns.json) and
[campaign roster](campaign-fleet.md) use the same units. For example,
`watch moongate` selects the Hong Kong boss and its own schedule. The
[campaign tactics](../assets/combat/campaign/tactics.json) supply its `bastion`
movement path. The binary embeds the packs, paths, and recordings. Rebuild it
after changing those inputs.

## Supply your own pattern and controls

The following Bash pipeline uses `jq` to combine the compiled
[harbour exercise](../examples/danmaku-compile/harbour.dmk) with a focused
slide. The pilot waits 110 ticks, slides left for 20, waits for the return at
tick 288, slides right for 20, then holds still. The result has 50 shots, no
contact, and an empty field at tick 360.

```sh
set -eo pipefail
cargo run --quiet --locked --example danmaku-compile < examples/danmaku-compile/harbour.dmk |
  jq '{pack: ., id: "manta", path: "manta", seed: 0,
       inputs: [[110,0,0,false],[20,-1,0,true],[158,0,0,false],[20,1,0,true],[52,0,0,false]]}' |
  target/release/danmaku run
```

`run` reads one JSON object from standard input through end of file. The
complete request, including whitespace, can occupy up to 1,048,576 bytes.

- `pack` holds a compiled document. The reader checks version 1, 60 Hz,
  unique names, all scalar ranges, and the complete
  [schedule bounds](danmaku-language.md#compile-and-bound-the-schedule). An
  invalid sibling also rejects the chosen pattern.
- `id` selects the pattern inside the supplied pack. `path` selects `tern`,
  `wasp`, `scarab`, `skate`, `ace`, `raptor`, `hermit`, `manta`, or `bastion`.
  A new attack can use an existing path without joining the catalogue.
- `seed` is an integer from 0 to 4,294,967,295. Pair an even seed with the
  following odd seed and negate horizontal inputs to mirror the flight.
- `inputs` lists `[ticks, dx, dy, focus]` holds. Each duration is positive
  and the whole tape takes 1 to 7,200 ticks. Each axis takes −1, 0, or 1. Right
  and down are positive. Focus is a Boolean.

The reader validates the entire tape before writing anything, including orders
beyond an early hit. Use `--trace` with any mode to emit newline-delimited
JSON, one boundary per line. The first record precedes all input. A full
720-tick flight produces 721 records. Inspect an impact with the following
command.

```sh
target/release/danmaku idle bastion 7 720 --first-hit --trace |
  jq -c 'select(.hit != null) | {tick, hit, player, dart: (.bullets[] | select(.id == 14))}'
```

Each record includes `tick`, `player`, `enemy`, `serial`, `bullets`,
`warnings`, and `hit`. Shot velocity is in native pixels per tick. A hit can
identify a shot that retired in the same step. Output is streamed with a 128
KiB buffer. A long trace can occupy hundreds of megabytes. Use the default
summary for bulk trials. A failed write or flush can leave an incomplete
prefix. Check the exit status before replacing a saved trace.

## Mirror a recording

Bastion's recording uses seed 7. Pair it with seed 6 and reverse only the
horizontal axis. This pipeline should complete 720 ticks with 380 shots and a
clear result.

```sh
jq -n --slurpfile packs assets/combat/patterns.json --slurpfile takes assets/combat/watch.json '
  {pack: $packs[0], id: "bastion", path: "bastion", seed: 6,
   inputs: ($takes[0].bastion.inputs | map(.[1] = (0 - .[1])))}' |
  target/release/danmaku run
```

Subtraction keeps a neutral axis at zero. The reader also accepts the integer
`-0` that some tools emit when negating a zero. Fractional inputs, exponents,
and quoted numbers are invalid axes.

## Explore alternative decisions

```sh
cargo run --quiet --locked -p nadir-flight --example harbour
```

The [example](../crates/flight/examples/harbour.rs) tests every departure tick
from 110 to 200 on both mirrored starts. Each side has 61 safe departures in
**three** inclusive windows, 110–128, 138–149, and 164–193. Treating the whole
span as safe would lose pilots in both gaps. The result applies to this 20-tick
slide and its fixed return. See the
[workshop](danmaku-policy.md#2-work-a-crossing-from-first-cue-to-recovery) for
other routes and shortcuts.

The example advances one stationary prefix, clones the complete state before
each decision, and tries the slide on the copy. The immutable schedule is
shared. Each fork owns its clock, pilot, enemy, ordered live shots, running
shot number, and first contact. A returned pilot position alone is an unsafe
[graph key](danmaku-state-graph.md). Two routes can leave differently aimed
bullets behind. An external policy with memory must fork that memory too.

## Use the domain and its ports

[ADR 0002](adrs/adr-0002-headless-flight-engine.md) records the ownership
decision. Dependencies point from each adapter to the domain.

| Owner                                                 | Boundary                                              | Callers                                   |
| ----------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------- |
| [nadir-danmaku](../crates/danmaku/src/lib.rs)         | `Pattern`, `Flight`, `Input` and `drive`              | Game hosts and search policies            |
| [nadir-flight](../crates/flight/src/lib.rs)           | Version 1 packs, catalogue, controls and JSON command | Compiler, analysis tools and replay hosts |
| [nadir-flight-bevy](../crates/flight-bevy/src/lib.rs) | `FlightPlugin`, `ActiveFlight` and `HeldInput`        | A Bevy app with a fixed schedule          |

_Table 1. Rust workspace boundaries. The command and the Bevy adapter can each
run independently._

Construct a checked `Pattern` in Rust or load one with `Pack::select`.
`Flight::new` accepts the pattern, a `FlightPath`, and the seed.
`Flight::step(input)` advances exactly one 60 Hz tick. The domain reads no
clock, input device, file, or environment variable. Hosts borrow the current
state through getters. A renderer can draw the 240 × 320 grid at 480 × 640 by
doubling coordinates at presentation time. Keep fractional positions throughout
the simulation.

The [driving port](../crates/danmaku/src/ports.rs) accepts a `Pilot` that
decides from a shared flight reference and an `Observer` that reads completed
boundaries. Fallible closures implement both ports. Use `Stop::Horizon(n)` for
`n` more steps or `Stop::FirstHit(n)` to stop sooner on a hit. The driver
checks the 32-bit clock before calling either port.

1. Observe the initial or resumed boundary even when the horizon is zero.
   Stop here if the horizon or first-contact condition is satisfied.
2. Ask for one input. A pilot failure leaves this boundary untouched.
3. Lock aim against the old player position. Emit in source and fan order,
   clamp player movement, test relative swept discs, and retire shots. At equal
   hit ticks the lowest birth number wins. A shot gets its last contact test at
   age 360. See the [rules](danmaku-language.md).
4. Commit the new boundary and observe it. An observer failure leaves the
   step committed. The driver reports the tick and cause without retrying
   either port. A resumed drive observes that boundary again.

`Replay::play` creates a fresh flight for a complete tape. Use `drive` with
your own `&mut Flight` to keep the state after a failed callback. See the
[port tests](../crates/danmaku/tests/ports.rs) and
[recording fork](../crates/flight/tests/crossing.rs) for executable examples.

## Connect a Bevy host

Install `FlightPlugin` after the host's time plugins. A bare Bevy 0.19 app
receives `TimePlugin` automatically. The adapter sets the **app-wide** fixed
rate to 60 Hz. Insert `ActiveFlight::new(flight)` before stepping. Replace
`HeldInput` to change the order. It persists across ticks and flight
replacements, so insert its default to release the controls.

The ordered `FlightSystems` sets are `Input`, `Step`, and `Observe` in
`FixedUpdate`. Put a tape reader in `Input` and the recorder in `Observe`.
Capture tick zero before running the schedule. A host frame can deliver zero,
one, or multiple fixed updates. Running `FixedUpdate` explicitly bypasses the
virtual clock, including pause. Contact remains visible while stepping
continues. Remove the active resource between updates to suspend the flight. On
clock exhaustion observers see the error once and the chain stops until
replacement. The [adapter tests](../crates/flight-bevy/tests/fixed.rs) cover
pause, catch-up, and replacement without opening a window.

The map viewer still shows scenery. The film uses scripted choreography. Player
weapons, enemy damage, phase changes, and multi-enemy stage scheduling remain
outside the single-emitter simulation. The
[live combat proposal](live-combat-design.md) works through a stage with two
overlapping escorts and a boss, including a no-fire control and a diagram of
two successful routes.

## Check replay agreement

Run `make test-danmaku` for the full comparison and the frozen JavaScript
studies. To test the release binary directly, use Node.js 26.13.0 from the
checkout root after building the command.

```sh
node tools/danmaku/native-parity.mjs target/release/danmaku --exact
```

The [comparison](../tools/danmaku/native-parity.mjs) checks each boundary
against [Flight Line's field](../tools/danmaku/field.mjs). It exercises
recordings, reflections, stationary pilots, varied holds, tangencies, maximum
density, and retirement near the playfield edge. The default tolerance is 10⁻⁸
for position and velocity components only. `--exact` requires numerical
equality for those components too. The order, hit verdict, and all other fields
must always match exactly.

For reproducibility keep the engine build, target, maths implementation, pack,
path, seed, and input tape together. A comparison on one machine establishes
agreement on the tested corpus. Different processor features and JavaScript
runtimes can round trigonometric functions differently. A last-bit change at an
edge can change the retirement tick.
