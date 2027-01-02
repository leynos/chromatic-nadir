# Can a pilot read the gap?

Slowing every shot to 85% of its authored speed reversed **23 of 576 matched
outcomes**. Eleven losses became clean runs and twelve clean runs became
losses. The slower version gave a blind sweep more room on Tern but cost a
focused horizontal pilot both of its clean Bastion runs. Keep the authored
speeds for rehearsal and test specific crossings by hand.

This is the first offline experiment for the [nine attacks][attacks]. The
[result file][evidence] records the design, measurements, and a replayable
loss. The [shared field][field] resolves the same volleys, movement, and
collisions in Flight Line and these trials. Each encounter lasts up to 12
seconds. All three aircraft use one movement model here. Firing back,
destroying an emitter, scoring, bombs, background contrast, and learning across
attempts remain outside this experiment.

The
[Rust command](headless-engine.md#compare-a-recording-with-a-stationary-pilot)
replays the same stationary Bastion loss without running Node.js. The following
commands reproduce the original trial, including its policy and search evidence.

## Reproduce the first loss

Run the commands from the checkout in a shell with Node.js. The recorded run
used Node.js 26.13.0 and its built-in modules. The examples use `jq` to select
parts of the JSON output. Omitting the pipe prints the entire record.

```sh
trial=tools/danmaku/trials/run.mjs
node "$trial" trace bastion 7 authored park | jq '.row | {hit, tape, trace}'
node "$trial" tree bastion 7 authored park | jq '.tree | del(.nodes)'
```

On seed 7, the stationary pilot waits at (116, 264). At tick 75 the inner gun
samples that position. Dart 14 reaches the core on tick 147. The committed
position of the dart is about (117.24, 260.23). The [collision rule][language]
tests the whole movement during the tick.

Replay the first 108 ticks, then choose four successive 12-tick orders. A pilot
can stay still (`S`), slide left in focus (`L`), or slide right in focus (`R`).
After three waits, changing the last order changes the outcome.

| Orders | Last tick | Core position | Result               |
| ------ | --------: | ------------- | -------------------- |
| `SSSS` | 147       | (116, 264)    | Dart 14 hits         |
| `SSSL` | 156       | (98, 264)     | Clear at the cut-off |
| `SSSR` | 156       | (134, 264)    | Clear at the cut-off |

_Table 1. One decision at tick 144, a fifth of a second of movement, and two
local escapes. The rest of the encounter lies beyond this search._

The [history search][history] starts on the 12-tick boundary four beats before
the end of the beat containing the hit, clamped at zero. Each edge replays the
entire prefix from deployment, including earlier changes to aim. Two routes to
the same point can face different bullets, so the full path identifies each
node. A hit ends that branch. A separate traversal checks that every open node
has exactly three children, without duplicate paths or children after
termination. Breadth-first order selects the shortest contact witness, breaking
ties in `S`, `L`, `R` order.

For Bastion this explores all `1 + 3 + 9 + 27 + 81 = 121` nodes. Of the 81
leaves, 28 record hits and 53 are still live. These paths share decisions. The
counts describe **which alternatives exist** within the chosen controls and
time limit. Estimating an independent survival rate requires a different
experiment.

## Run the paired comparison

The [runner][runner] reads the [compiled pack][pack] and derives a second pack
in memory. Each shot speed changes from `v` to `round(85 × v / 100)` native
pixels per second. The emitter path, start, decision policy, firing clock, and
lifetime stay fixed. Different flight times can put two waves in the same lane
or let a shot expire before reaching it. A new speed can also change the route,
which changes the direction of later aimed shots.

```sh
node "$trial" pilot | jq '.metrics.total, .weights'
node "$trial" holdout | jq '.metrics.byPilot.stream, .metrics.bypass'
node "$trial" evidence | cmp - tools/danmaku/trials/evidence.json
node --test tools/danmaku/trials/*.test.mjs
```

- Discovery used seeds 7, 44, and 203. The first three unrestricted readers
  survived every authored discovery encounter. Adding `stream` exposed the cost
  of limiting movement to one axis and one speed. The final discovery matrix
  contains 9 scripts × 8 policies × 3 starts × 2 settings = 432 trials.
- The frozen comparison used seeds 19, 58, 157, 298, 631, 844, 1151, and 1618.
  These starts add 1,152 trials. No two seeds share a value of
  `floor(seed / 2)`, since adjacent even and odd starts mirror one another.
  Seeds vary the initial horizontal position, enemy phase, and reflection. The
  scripts themselves contain no dice rolls.
- The [study][study] pairs rows by script, pilot, and seed. A clean run reaches
  720 ticks at 60 Hz without contact. A hit on tick 720 still counts as a loss.
  Missing, duplicate, unexpected, mixed-protocol, or unfinished rows invalidate
  the series. A command writes one complete JSON document after success.
  Invalid arguments or a failed check produce a diagnostic and a non-zero exit.
- Each [match][match] runs the controller twice from fresh state and replays
  the recorded orders a third time with the controller disconnected.
  Verification compares the orders, counters, first hit, and a SHA-256 digest
  covering every tick's player, enemy, bullet list, and contact. These extra
  checks add no independent observations.

Each `trace` or `tree` command takes a pattern identifier, an unsigned 32-bit
decimal seed, `authored` or `slower`, and a pilot name. A tree requires a hit.
A tape row `[ticks, dx, dy, focus]` holds digital axes in −1, 0, or 1 for a
positive duration. For example, `[12, -1, 0, true]` travels 18 native pixels
left on a clear field. `watch` exports nine such tapes for the showcase, all
from discovery seed 7 using `reader`.

## Measure the cost of the route

Four [controllers][controllers] ignore bullets and four estimate motion. The
readers see the current player core. They match shots by identity across
observations from 12 and 8 ticks ago. A shot centre must lie inside the field
on both occasions. The decision uses only sighted positions, radii, and the
current core. It ignores velocity fields, future emissions, and muzzle cues.
Exact positions, radii, and reliable tracking still make these readers more
informed than a person looking at a busy screen.

For two sightings `a` and `b`, estimate `v = (b − a) / 4` and bring the
position forward to `b + 8v`. Consider holding a direction to the next
decision, then stopping for the rest of the lookahead. Reject moves whose
predicted endpoint crosses a rail. For each straight segment, start with
relative position `d` and relative velocity `u`. The closest approach occurs at

```plaintext
t = clamp(−dot(d, u) / dot(u, u), 0, segment length)
gap = length(d + t × u) − core radius − shot radius
```

Use `t = 0` for zero relative velocity. Maximize the smallest predicted gap
over both segments and all observed shots. Cap the benefit at eight native
pixels. Try waiting first, then focused directions, then full speed.
[The field][field] remains responsible for the actual movement and collision.

| Pilot     | Rule                                                      | Authored | Slower  | Gains  | Losses |
| --------- | --------------------------------------------------------- | -------: | ------: | -----: | -----: |
| `park`    | Wait at the start                                         | 0        | 0       | 0      | 0      |
| `left`    | Hold left against the rail                                | 0        | 0       | 0      | 0      |
| `right`   | Hold right against the rail                               | 0        | 0       | 0      | 0      |
| `sweep`   | Traverse in focus, reversing near each rail               | 4        | 7       | 6      | 3      |
| `stream`  | Focused horizontal moves, 12-tick hold, 42-tick lookahead | 56       | 51      | 4      | 9      |
| `near`    | Full movement, 12-tick hold and lookahead                 | 72       | 72      | 0      | 0      |
| `reader`  | Full movement, 12-tick hold, 42-tick lookahead            | 72       | 72      | 0      | 0      |
| `quick`   | Full movement, 4-tick hold, 42-tick lookahead             | 71       | 72      | 1      | 0      |
| **Total** | **576 pairs**                                             | **275**  | **274** | **11** | **12** |

_Table 2. Held-out clean runs out of 72 per pilot. Gains and losses compare
each slower run to the corresponding authored one. Equal totals can conceal
changes in both directions._

| Pattern | Authored | Slower |
| ------- | -------: | -----: |
| Tern    | 8        | 8      |
| Wasp    | 8        | 8      |
| Scarab  | 8        | 8      |
| Skate   | 8        | 8      |
| Ace     | 8        | 8      |
| Raptor  | 3        | 3      |
| Hermit  | 6        | 5      |
| Manta   | 5        | 3      |
| Bastion | 2        | 0      |

_Table 3. Clean runs for the restricted horizontal reader on eight matched
starts per attack. Even Raptor's equal totals hide two gains and two losses._

The `bypass` list flags any clean run by `park`, `left`, or `right`. All three
tactics failed on both settings. A blind sweep cleared Tern twice in eight
authored starts and four times in eight slower starts. Check that this opening
still teaches aimed fire. An easy opening that rewards a broad sweep can be
intentional. For the harder encounters, Raptor and Manta are good places to
check how a player learns to leave a horizontal lane.

On authored shots, `reader` changed input 1,382 times across 72 encounters.
Shortening its hold to four ticks gave `quick` 2,359 changes and one loss.
Keeping a 12-tick hold but shortening lookahead gave `near` 1,254 changes and
no losses. A longer prediction can prompt needless moves when the model assumes
the pilot will stop. The [supplied analysis][analysis] suggests studying when
skilled pilots can wait. These measurements give a test of a particular
strategy, with no basis for ranking human skill by key count.

A change means any switch in the input tuple, including a first non-neutral
order or a release. A close tick ends within eight native pixels of collision,
or contains a swept hit. An incident starts on the first close tick and ends
after 30 consecutive clear ticks. A recovery counts only a completed interval
of relief. Record the longest clear stretch as `quietMax`. A quiet tick may
involve important anticipation. On the authored arm, `reader` spent 663 of
51,840 ticks close to a shot, with 88 recoveries in 93 incidents. The five
others ran into the time limit. For `quick`, 1,533 of 51,630 ticks were close.

## Look for a mistake a person can recognize

```sh
node "$trial" tree manta 1151 authored quick | jq '.row.hit, .tree.escape'
node "$trial" tree bastion 19 slower stream | jq '.row.hit, .tree.escape'
```

On Manta, an attempt to leave the lower left corner meets round 77 on tick
510. Replaying the first 468 ticks and waiting for the next 48 stays clear
through tick 516. On slower Bastion, a lateral retreat meets dart 204 on tick
526. Waiting three beats from tick 480, then sliding right, reaches tick 528.
Both show short alternatives that can be replayed on the same field. Neither
establishes a route to the end.

## Put the attacks and responses in competition

The [contest][contest] asks which attacks most often force intervention and
which policies evade them with little effort. Its versioned utility separates a
clean finish from any loss, then prefers economical movement.

```plaintext
loss utility  = (first hit tick − 1) / 720
clean utility = 1 + 1 / (1 + input changes / 12)
```

One change a second earns half the available clean-run bonus. This is a
preference for this diagnostic. Keep the component measures alongside it. A
single utility can overvalue a passive exploit.

Construct matrix `A` from mean authored discovery utilities by pattern and
pilot. Put one vote on each option. For 96 rounds, normalize the attack votes as
`p` and pilot votes as `q`. Add one attack vote at the minimum of `Aq` and one
pilot vote at the maximum of `pᵀA`. Both replies see the preceding round. Break
ties in the order recorded in `weights.ids` and `protocol.pilots`. Freeze both
distributions before the reserved runs. Report `pᵀAq` and the gap
`max(pᵀA) − min(Aq)` on each measured matrix. This gap measures the combined
advantage still available from changing one side at a time.

Bastion took 96 of 105 attack votes and `near` took 97 of 104 pilot votes,
including the initial votes. The held-out means were 1.2524 authored and 1.2546
slower, with gaps 0.0604 and 0.0649. The small difference hides the lost
horizontal routes. Use the contest to direct inspection of Bastion. Keep the
pairwise comparison as the evidence for a particular change.

## Keep the decision with the designer

- [Ghostnyan's trials][ghost] and [paired histories decision][paired] separate
  a search for one instructive loss from a matched study. Here the branch
  alphabet contains pilot inputs and the graph records the entire history.
- [Vibe Coder's proposed tuning decision][vibe] and [design][fun] motivate
  hostile low-effort strategies and a review of meaningful choices, relief, and
  input pressure. The runner reports both settings and has no operation for
  promoting settings.
- [Pure Exploration via Frank-Wolfe Self-Play][fw] motivates separate mixtures
  and single-option updates. This finite empirical response game uses measured
  payoffs. The paper's linear-bandit convergence result cannot certify this
  procedure.
- [SPARK][spark] motivates asymmetric information and separately checkable
  outcomes and paths. The scorer can inspect the full trajectory while a pilot
  must infer motion. Exact replay and explicit history checks replace learned
  answers here. No neural model trains on play.

Play the same encounters with the [real sprites][sprites] on a bright coast and
a busy night skyline. Ask where the pilot first saw the threat, which gap
looked open, what prompted a change of mind, and whether an error left time to
recover. Try the same route again after showing the muzzle cue. Keep a scoring
route and a survival route in view. A reader that clears everything provides
little evidence about the enjoyment of either.

The [evidence file][evidence] records both speed variants, source digests,
runtime, protocol, mixtures, score components, and the Bastion witness. File
digests use the original bytes. Pack digests use compact JSON in field order.
The full pilot and holdout commands also emit every replay and its digest.
Byte-for-byte comparison assumes the recorded runtime and source bytes.
Re-execution checks reproducibility. Any new hypothesis informed by these
results needs fresh reserved starts and a new protocol record. Before changing
defaults, document the human comparison and the reason to accept any lost
routes in the [game policy][policy].

The [graph experiments](danmaku-graphs.md) extend this comparison. They measure
which routes can share simulation, how many escapes a pilot can find on a fixed
budget, and what happens when the pilot responds to an edit.

[attacks]: ../assets/combat/patterns.dmk
[evidence]: ../tools/danmaku/trials/evidence.json
[field]: ../tools/danmaku/field.mjs
[language]: danmaku-language.md#resolve-a-tick
[history]: ../tools/danmaku/trials/history.mjs
[runner]: ../tools/danmaku/trials/run.mjs
[pack]: ../assets/combat/patterns.json
[study]: ../tools/danmaku/trials/study.mjs
[match]: ../tools/danmaku/trials/match.mjs
[controllers]: ../tools/danmaku/trials/pilots.mjs
[analysis]: https://www.youtube.com/watch?v=UYYws1JluMY&t=1248s
[contest]: ../tools/danmaku/trials/contest.mjs
[ghost]: https://github.com/leynos/ghostnyan/blob/d291ed24a56f39209ea8d39a92dc1547799ce035/docs/self-play.md
[paired]: https://github.com/leynos/ghostnyan/blob/d291ed24a56f39209ea8d39a92dc1547799ce035/docs/adrs/adr-0004-paired-trials-and-bounded-histories.md
[vibe]: https://github.com/leynos/vibe-coder/blob/main/docs/adrs/adr-0006-use-adversarial-self-play-for-parameter-tuning.md
[fun]: https://github.com/leynos/vibe-coder/blob/924e946cc8c55f156c3b11cec2bac4a933d60187/docs/vibe-coder-high-level-design.md?plain=1#L748
[fw]: https://arxiv.org/abs/2509.19901
[spark]: https://arxiv.org/html/2605.05546v1
[sprites]: combat-sprites.md
[policy]: danmaku-policy.md
