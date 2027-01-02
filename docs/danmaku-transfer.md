# Do tuned attacks still admit simple escapes?

**The response search broke 39 of the 96 original routes. A pilot allowed to
plan again escaped on all 39 starts.** On this test, changing the attack often
changed when to move. It did little to rule out a single well-timed move.

This follow-up pairs the [route search](danmaku-route-search.md) with the
[attack settings](danmaku-graphs.md) on fresh starts. Only Tern, Scarab, Skate,
and Raptor changed between the three sets. The five unchanged attacks are
outside this comparison.

## See the same turn succeed and fail

[Replay both timings in Flight Line][replay] or inspect Scarab on seed 8185
from the checkout root with Node.js and `jq`.

```sh
node tools/danmaku/graphs/transfer/run.mjs case scarab 8185 | jq '.graph'
```

The response edit slows Scarab's rounds from 68 to 58 native pixels per second
and its darts from 104 to 88. It leaves the firing clock alone. Wait at the
starting position, then hold focused right.

| Begin moving | Authored attack          | Response edit            |
| -----------: | ------------------------ | ------------------------ |
| Tick 264     | Clear to 360, hit at 485 | Hit by shot 44 at 313    |
| Tick 288     | Hit by shot 57 at 268    | Clear to 360, hit at 526 |

_Table 1. Delaying the turn by 24 ticks reverses both outcomes. The second line
on the original attack ends before the pilot even presses right._

## Give each pilot a fresh attempt

The [runner][run] verifies the [route study][routes], [selected edits][edits],
and their source fingerprints. The attack settings are the authored original,
the nearest-first choice, and the adversarial response choice. All three
shuffle orders selected the same setting for each method on each attack. Tern's
two edits coincide. This leaves eleven distinct attack settings. Each receives
the same 24 seeds, `8000 + 37k` for `0 ≤ k < 24`, excluding previous starts and
their reflected twins. A comparison has 96 matched attack and seed pairs.
Reusing a seed across attacks creates related trials.

- The graph planner receives 2,160 simulated ticks per deployment. Its prefix
  cache starts empty. It can try different routes using the real field and
  learn from earlier hits. The [stream pilot](danmaku-evaluation.md) reacts to
  delayed observations of shots during a single attempt.
- Both can wait or move horizontally in focus. Each order lasts 12 ticks.
  Record changes from neutral, including the first press. The primary test asks
  whether the response edit gives the graph fewer clean routes with at most one
  change than both controls.
- A clear requires no contact through tick 360, including the final step.
  Replay every chosen input sequence from deployment with the controller
  disconnected. Replay a successful sequence on each other setting using the
  same seed. Recompute the aimed shots on the receiving field. A failed source
  attempt contributes a loss and has no transfer.
- On each field still clear at 360, hold the final order through tick 720 or
  the first hit. This stresses the particular route. The pilot gets no more
  decisions.

| Setting  | Graph clears | Graph with at most one change | Stream clears | Graph still clear at 720 |
| -------- | -----------: | ----------------------------: | ------------: | -----------------------: |
| Authored | 96           | 33                            | 89            | 0                        |
| Nearest  | 96           | 36                            | 94            | 2                        |
| Response | 96           | 36                            | 93            | 5                        |

_Table 2. Fresh attempts out of 96. Every stream clear took multiple changes.
No stream route survived the frozen continuation._

The response edit misses the primary target. Compared with the authored
setting, it gains 12 simple escapes and loses 9. Against nearest it gains 9 and
loses 9. The stream pilot gains 5 clears and loses 1 against the original. All
the stream failures occur on Raptor.

## Separate a broken route from a broken strategy

| Source   | Destination | Graph at 360 | Graph at 720 | Stream at 360 | Stream at 720 |
| -------- | ----------- | -----------: | -----------: | ------------: | ------------: |
| Authored | Nearest     | 67/96        | 2/96         | 68/89         | 0/89          |
| Authored | Response    | 57/96        | 3/96         | 67/89         | 0/89          |
| Nearest  | Authored    | 57/96        | 0/96         | 91/94         | 0/94          |
| Nearest  | Response    | 59/96        | 2/96         | 70/94         | 0/94          |
| Response | Authored    | 52/96        | 0/96         | 72/93         | 0/93          |
| Response | Nearest     | 58/96        | 1/96         | 74/93         | 0/93          |

_Table 3. Each denominator counts the source's original clears. The numerator
counts those exact inputs still clear on the destination field._

Of the graph's 33 simple authored escapes, 25 still work on the response edit.
A fresh search misses seven of those known solutions. This prompted a separate
check of how much the bounded search overlooked.

## Count every single change after the comparison

The following census was added **after** observing the transfer results. There
are 61 eligible sequences per start. Wait throughout, or choose one of 30 beats
and hold left or right from there. Simulate every sequence on each distinct
setting. This additional work has no influence on planning or selection.
Waiting throughout never succeeds.

| Setting  | Tern | Scarab | Skate | Raptor | Total | Also share a route with the original | Clean sequences |
| -------- | ---: | -----: | ----: | -----: | ----: | -----------------------------------: | --------------: |
| Authored | 24   | 24     | 23    | 21     | 92    | 92                                   | 916             |
| Nearest  | 24   | 24     | 21    | 24     | 93    | 86                                   | 1,055           |
| Response | 24   | 24     | 22    | 24     | 94    | 88                                   | 1,096           |

_Table 4. The first six counts are starts with at least one eligible escape.
The final column counts successful sequences among 96 × 61 attempts._

The graph found simple escapes on 36 of 94 possible response starts. Even the
same simple input works on both the original and the response edit on 88
starts. Three response sequences last through tick 720, all on Scarab. Hold
right from tick 264 on seeds 8111 and 8370, or left from tick 276 on 8740. The
authored and nearest settings have no such survivors.

Use the exact count to check for this specific shortcut before tuning. The
conclusion is bounded by the 12-tick controls, four changed attacks, and
sampled starts. These trials cannot judge whether a person can recognize the
opening, enjoy the timing change, or exploit it during a whole stage.

## Reproduce the comparison

```sh
folder=tools/danmaku/graphs/transfer
node --test "$folder/transfer.test.mjs"
node "$folder/run.mjs" evidence | cmp - "$folder/evidence.json"
node "$folder/run.mjs" case scarab 8111 | jq '.census["-3,0"].held'
```

The [evidence][data] preserves one character per seed in order. In `changes`,
`X` means loss, `0` and `1` give exact changes, and `2` means at least two. In
`to`, `E` means a hit by tick 360, `L` a later hit by 720, `+` a clear through
720, and `-` no transfer. The census uses `reachable` for the best result
available on each start. Its `clean` and `held` counts include every qualifying
sequence.

The graph spent 570,240 simulated ticks. Stream decisions used 93,255 ticks
with an equal number for simultaneous verification. Replaying source inputs
cost 188,295 ticks, transfer cost 296,200, and frozen continuations cost
137,539. The separate census ran 16,104 sequences for 3,932,517 ticks plus
275,673 continuation ticks. Replays and continuations contribute no extra
starts.

[run]: ../tools/danmaku/graphs/transfer/run.mjs
[data]: ../tools/danmaku/graphs/transfer/evidence.json
[routes]: ../tools/danmaku/graphs/search/evidence.json
[edits]: ../tools/danmaku/graphs/tuning/choices.json
[replay]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/scarab/#timing
