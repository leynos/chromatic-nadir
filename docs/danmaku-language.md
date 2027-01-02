# A declarative language for enemy fire

A pattern author can specify **when a gun fires**, **which directions the shots
take together**, and **how the next burst differs** in one rule. The Rust
example checks the whole file and emits a small, ordered set of rules that the
flight rehearsal and the offline trials share. The same gun can sweep a lane in
one phase and invite a deliberate sidestep in another.

This is an experimental design and an executable version 1 prototype.
[The proposed decision](adrs/adr-0001-shared-pattern-experiments.md) covers the
scope of the experiment. [ADR 0002](adrs/adr-0002-headless-flight-engine.md)
records the native implementation. The [game policy](danmaku-policy.md) covers
when to use each attack. The
[design skill](../.agents/skills/danmaku-design/SKILL.md) covers the maths and
the decisions a pilot can make.

## Try a turning triplet

Run the example from the root of the checkout. This variation on Tern slows the
darts and rotates each successive burst five degrees to the right.

```sh
cargo run --quiet --locked --example danmaku-compile <<'END_PATTERN'
pattern tern cycle 180t {
  at 30t every 48t times 3 from (0,12)
    fire dart fan 3 step 14deg aim 0deg turn 5deg speed 72pps
}
END_PATTERN
```

The gun sits 12 native pixels below the aircraft's pivot. On the first pass,
the middle dart points directly at the pilot. Moving after that dart leaves the
gun draws the **next** burst towards the new position. The first three darts
keep flying on their original bearings. An early commitment can leave room to
double back.

| Tick | Seconds | Bearings relative to the aim at this tick |
| ---: | ------: | ----------------------------------------- |
| 30   | 0.5     | −14°, 0°, +14°                            |
| 78   | 1.3     | −9°, +5°, +19°                            |
| 126  | 2.1     | −4°, +10°, +24°                           |
| 210  | 3.5     | −14°, 0°, +14°                            |

_Table 1. The first three volleys and the next cycle's opener in an ordinary,
unreflected flight._

At 60 ticks per second the darts travel 1.2 native pixels per tick. Keeping
fractions in the simulation lets a renderer snap a sprite to the pixel grid
without slowing the dart. The console emits this JSON record on one line, shown
here with line breaks for readability.

```json
{
  "version": 1,
  "hz": 60,
  "patterns": [
    {
      "id": "tern",
      "cycle": 180,
      "rules": [
        {
          "at": 30, "every": 48, "times": 3,
          "x": 0, "y": 12, "shot": "dart",
          "count": 3, "step": 14, "aim": true, "angle": 0,
          "turn": 5, "speed": 72
        }
      ]
    }
  ]
}
```

The [source pack](../assets/combat/patterns.dmk) contains the nine baseline
patterns. Its Tern fires faster and centres each volley directly on the pilot.
Compare a fresh compilation with the
[record used by the rehearsal](../assets/combat/patterns.json) before
publishing a change.

```sh
cargo run --quiet --locked --example danmaku-compile < assets/combat/patterns.dmk
```

The [campaign enemies](../assets/combat/campaign/enemies.dmk) and
[stage bosses](../assets/combat/campaign/bosses.dmk) use the same language.
Compile each file separately. This preserves the original nine attacks and the
input bytes used in the [comparison](danmaku-evaluation.md).

## Read and write a rule

The domain-specific language (DSL) has one kind of declaration, a named
pattern. A pattern owns a cycle length and one or more independent rules. Each
rule owns one muzzle and one finite train of volleys. Writing the rules beside
one another layers their fire. Line breaks can group a phrase by timing and
geometry, as in the example.

The grammar below uses braces for repetition, square brackets for an optional
term, and quoted text for literal characters. `w` permits an empty gap. `EOF`
is the end of the input.

```plaintext
file    = w pattern { gap pattern } w EOF
pattern = "pattern" gap id gap "cycle" gap nat "t" w "{" w rule { gap rule } w "}"
rule    = "at" gap nat "t" gap "every" gap nat "t" gap "times" gap nat gap
          "from" gap "(" w int w "," w int w ")" gap
          "fire" gap ("round" | "dart") gap "fan" gap nat gap
          "step" gap nat "deg" gap ("aim" | "fixed") gap int "deg" gap
          "turn" gap int "deg" gap "speed" gap nat "pps"
id      = lower { lower | digit | "_" | "-" }
nat     = digit { digit }
int     = [ "+" | "-" ] nat
gap     = space { space }
w       = [ gap ]
space   = " " | tab | CR | LF | comment
comment = "#" { any character except CR and LF }
```

Use ASCII lower-case letters and decimal digits for `lower` and `digit`.
Identifiers are case-sensitive, unique across the file, and at most 32 bytes. A
comment can contain any UTF-8 text up to the line ending. Unit suffixes touch
the number. An integer may have leading zeroes. A sign is legal only on `int`.
There are no floating-point literals, expressions, lookups, includes, or
embedded scripts.

| Source           | JSON field     | Domain, inclusive                             |
| ---------------- | -------------- | --------------------------------------------- |
| `pattern`        | `id`           | Identifier                                    |
| `cycle`          | `cycle`        | 1–720 ticks                                   |
| `at`             | `at`           | 0–719 ticks, before cycle end                 |
| `every`          | `every`        | 1–720 ticks                                   |
| `times`          | `times`        | 1–512 volleys, including the first            |
| `from`           | `x`, `y`       | −120…120 and −160…160 native pixels           |
| `fire`           | `shot`         | `round` or `dart`                             |
| `fan`            | `count`        | 1–48 shots in each volley                     |
| `step`           | `step`         | 0–360 degrees between neighbours              |
| `aim` or `fixed` | `aim`, `angle` | Boolean and signed offset of −360…360 degrees |
| `turn`           | `turn`         | −360…360 degrees per successive volley        |
| `speed`          | `speed`        | 1–240 native pixels per second                |

_Table 2. Version 1 consumes all fields in the given order. Only the source
carries the unit suffixes._

A single shot conventionally uses `step 0deg`. For two or more shots the step
must be positive and `(count - 1) × step` must be below 360°. This rejects a
duplicated endpoint. A ring with 12 evenly spaced spokes uses
`fan 12 step 30deg fixed 15deg` to place one spoke vertically down. A fan with
four shots at 15° intervals straddles its centre at ±7.5° and ±22.5°. Integer
input therefore allows half-degree output. Exact regular rings require a step
that divides 360°.

## Resolve a tick

The [shared field](../tools/danmaku/field.mjs) uses a 240 × 320 plane with the
origin at the top left. Right is positive X and down is positive Y. One native
pixel spans two screen pixels on each axis in the
[480 × 640 stage view](stage-maps.md). The schedule uses an integer clock
independent of animation frames, display refresh, and scrolling.

1. Let `t` be the number of completed ticks since the start of the flight,
   initially zero. Evaluate rules in file order at `q = t mod cycle`. A rule
   fires exactly when `q = at + k × every` for an integer `0 ≤ k < times`. Each
   cycle restarts `k` at zero. Existing bullets live across the boundary.
2. The flight path supplies the current enemy pivot `E`. An ordinary
   flight has reflection sign `s = +1`. An odd trial seed reflects the flight
   horizontally with `s = −1`. The muzzle is `M = E + (s × x, y)`. Sample the
   current pilot position `P` before either actor moves. A fixed fan uses
   bearing zero. An aimed fan uses `atan2(P.x - M.x, P.y - M.y)` in radians. A
   coincident muzzle and target already overlap at the start of the tick.
3. For each child `i` from zero through `count - 1`, calculate the offset
   in degrees and then the velocity in native pixels per tick.

   ```plaintext
   d = angle + k × turn + (i − (count − 1) / 2) × step
   a = bearing + s × d × π / 180
   v = (sin(a), cos(a)) × speed / 60
   ```

   In the ordinary flight 0° points down and +90° points right. Reflection
   changes the offsets once. The sampled aim already uses world positions.
   Children inherit the muzzle position and keep their launch velocity.
4. Append the children in that order, assign increasing shot identifiers,
   and move all shots, including the newborns. Test swept contact with the
   moving pilot across the tick. The earlier child wins a first-contact tie. A
   dart has radius 2, a round 3, and the pilot core 2. Record a hit at the
   completed tick `t + 1`. After contact, retire shots aged 360 ticks or
   outside the inclusive rectangle `[-8, 248] × [-8, 328]`. Commit the pilot
   motion and advance the enemy path for the next tick.

Warnings are a separate read of the schedule. The field exposes the next volley
for each rule one to 18 ticks ahead, including across the cycle boundary. A
warning follows its muzzle. A shot at tick zero has no opening warning. An
aimed warning cannot promise a final bearing until the volley fires. The
[game policy](danmaku-policy.md) handles these timing choices.

## Compile and bound the schedule

The [development example](../examples/danmaku-compile/main.rs) uses the
[`peg` parser generator](https://docs.rs/peg/0.8.6/peg/) as a development
dependency. Its parsing expression grammar requires complete input. Pure
actions build borrowed identifiers, typed scalars, and ordered rules. Changing
the catalogue does not require recompiling the viewer. The compiler shares the
[wire records](../crates/flight/src/pack.rs) with the Rust reader. Both
delegate unit, order, and budget checks to the
[domain validator](../crates/danmaku/src/pattern/mod.rs).

- The command reads at most 65,537 bytes and rejects more than 65,536. It
  requires UTF-8. A file contains one to 32 patterns with one to 64 rules per
  pattern.
- A final volley at `at + (times − 1) × every` must fall strictly before
  the cycle ends. The compiler widens the calculation to 32 bits before
  multiplication, so an out-of-range schedule cannot wrap into the cycle.
- Compute `S = sum(times × count)` over every rule of one pattern. Require
  `S ≤ 512` and `S × ceil(360 / cycle) ≤ 600`. Any 360 consecutive ticks
  comprise several full periods and at most one partial period. Each full
  period has exactly `S` shots. The partial period has at most `S`. This bounds
  active shots even immediately after emission, before culling. For a 180-tick
  cycle with 300 shots the bound is 600. At 179 ticks it rises to 900, so the
  compiler rejects the pattern even if a detailed count would fit. Bastion's
  seven rules total 190 shots in 360 ticks.
- This bound covers a single continuously cycling emitter. Concurrent
  aircraft, abrupt phase restarts, longer lifetimes, or extra submunitions need
  a separate combined budget. A 600-shot bound gives no guarantee of a safe
  lane or a particular frame time.

Input errors return a non-zero status before any JSON is written. Syntax errors
identify a line and column and the expected tokens. Range errors point to the
end of the offending number. Constraints on a complete fan, pattern, or file
report at the end of that construct. For instance, changing `at 30t` to
`at 84t` in the example places the last volley at tick 180, which belongs to
the next cycle. Read errors, failed writes, and flush errors also fail the
command. A failed output stream may contain a prefix. Capture output separately
and replace the previous pack only after success and comparison.

## Check the integration boundary

The compiler emits a single newline-terminated JSON object. The two arrays
retain declaration order. Consumers own seed selection, path lookup, warning
art, hit handling, and replay state. A new identifier can pass the language
checks before the field has a matching flight path. The field rejects an
unrecognized flight. The browser and Node.js studies expect trusted compiler
output. The [headless Rust command](headless-engine.md) checks an external
request before simulation, including `version`, `hz`, every sibling schedule,
and the complete tape. Use `danmaku run` to specify the path independently of
the pattern ID.

For a [campaign opponent](campaign-fleet.md), bind the script to its movement
path with [`flightPattern`](../tools/danmaku/campaign.mjs) before creating a
field. The original identifier still selects the sprite and recording. Only the
movement key changes. For example, `moongate` moves on the `bastion` path with
two mouths at (−22, 50) and (22, 50). See the
[rehearsal commands](developers-guide.md#author-and-evaluate-a-rehearsal).

The [compiler cases](../examples/danmaku-compile/tests.rs) compare the compiled
source pack with the published JSON byte for byte. They also exercise the
sample record, coincident muzzles, exactly full budgets, excess bounds, and
malformed inputs. The [field checks](../tools/danmaku/field.test.mjs) exercise
the consumer's timing, geometry, and collision behaviour. Run both before
evaluating [pilot policies](danmaku-evaluation.md).

```sh
cargo test --locked --example danmaku-compile
node --test tools/danmaku/field.test.mjs
```

The pack alone cannot replay an encounter. Retain the precise field
implementation, path, seed, input tape, and pack for a replay. The
[native comparison](headless-engine.md#check-replay-agreement) checks shot
order, first contact, and motion across cycle boundaries, including mirrored
trials and grazing tangencies. Integer authoring does not make trigonometric
functions identical across engines.

## Design basis and extension choices

The 1 January 2027 design starts from the working copy on `bbaeb54`. The
[flight preview](flight-preview.md) supplies the weapon vocabulary and
[combat strips](combat-sprites.md) supply the artwork. The original map viewer
has no firing language or shipped pattern format to migrate. The viewer and the
filmed choreography remain independent of the rehearsal.

- [Bagoum's declarative syntax][bagoum] separates recurring commands,
  simultaneous actions, and particle motion. Here `times`, `fan`, and `speed`
  give each a separate role. An author can change density without changing the
  cadence.
- [BulletML][bulletml] allows a direction relative to the preceding shot.
  Its vertical absolute convention measures clockwise from up. To translate one
  fixed vertical heading `b` into an ordinary flight, use `180° − b` modulo
  360°. This language derives each child from indices. Reordering simultaneous
  guns leaves their geometry intact, although it can change which shot receives
  credit for a tie.
- [Danmaku Gallery's element reference][gallery] describes mid-flight
  speed and direction changes. A version 1 turn affects **later volleys**. Each
  shot flies straight. [FsBulletML2's engine account][engine] shows the benefit
  of checking trajectories across front ends. Both rehearsal and trials here
  execute a shared field.

A useful next experiment would add one bounded motion descriptor, such as a
speed ramp with a positive duration and explicit start and end speeds. Define
velocity at each tick and its interaction with swept contact before adding
syntax. Preserve the finite lifetime, recheck the total budget, and compare old
and new trajectories on the same input tape. Keep a separate format version if
the meaning of an existing rule changes. A general expression interpreter,
BulletML importer, and automatic promotion of tuned packs remain outside this
experiment.

[bagoum]: https://medium.com/swlh/describing-bullet-hell-declarative-danmaku-syntax-d912d0a2ac02
[bulletml]: https://www.asahi-net.or.jp/~cs8k-cyu/bulletml/
[gallery]: https://danmaku.gallery/en/dsl/elements/
[engine]: https://danmaku.gallery/en/api/
