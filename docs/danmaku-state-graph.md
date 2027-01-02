# When can two dodges share a future?

**Reusing identical live fields saved 79.8% of the simulation steps in this
experiment.** Merging on time and pilot position alone changed survival for 951
requested inputs. An aimed shot can remember where the pilot used to be.

This first [graph experiment](danmaku-graphs.md) asks whether a local search
can reuse a continuation without changing a verdict. It extends the bounded
[rehearsal history](danmaku-evaluation.md) and keeps the distinction between
explaining one loss and estimating its frequency from
[Ghostnyan's paired trials][paired]. The [checked results][evidence] cover all
nine attacks in the [compiled pack][pack].

## Replay the wrong merge

[Scrub both histories in Flight Line][aim] or use Node.js from the checkout
root. The following command runs both histories from deployment, without
consulting a graph.

```sh
node tools/danmaku/graphs/state/run.mjs replay scarab 3000 SSL LLR SSL
```

Scarab starts on seed 3000. Wait until tick 114. Each letter lasts 12 ticks.
`S` means stay still, `L` means focus left, and `R` means focus right. The two
pilots meet at tick 150. Both are focused at (144, 264). Give both the same
continuation, `SSL`, and then leave the controls alone for 180 ticks.

| First moves | Pilot X at lock, tick 138 | Dart 57 at tick 150 | Horizontal velocity | Outcome                    |
| ----------- | ------------------------: | ------------------- | ------------------: | -------------------------- |
| `SSL`       | 162                       | (152.60, 70.12)     | +0.084              | Clear through tick 366     |
| `LLR`       | 126                       | (149.13, 70.00)     | −0.205              | Hit by dart 57 at tick 261 |

_Table 1. Positions in native pixels and velocities in pixels per tick, rounded
for display. The [replay][witness] uses the original values._

The second pilot turned back after drawing the dart to the left. By tick 186
both pilots have stopped at X = 126. The first dart is moving away from that
point. The second is still coming towards it. A position-only search keeps the
first arrival and predicts that both survive. Reproducing the second hit takes
a different bullet velocity even though the controls and the pilot's position
agree from the merge onwards.

## Compare three searches

The protocol fixed the following choices before running the comparison.

- Pair each attack with seeds 3000, 3002, 3004, and 3006. The adjacent odd
  seeds would reflect those deployments. For each pairing run the authored
  rules and a control that sets every `aim` flag to false in memory. Only
  compare search methods **within** a deployment. Removing aim changes the
  trajectories and can change difficulty.
- Start the six choices 24 ticks before the first authored aim. A hit before
  this boundary invalidates the run. This puts the lock at the start of the
  third beat in every authored encounter. The control keeps the same clock.
  Keep the emitter running during the final wait. A first hit ends the history,
  including on the last tick.
- The [reference tree][search] visits each live input prefix once in depth
  first order. It copies the field for each outgoing choice. Even the reference
  avoids replaying a shared prefix from the beginning.
- The exact directed acyclic graph (DAG) processes one depth at a time. Time
  advances on every edge. It groups candidate states by value, then checks the
  **entire field** for equality before sharing any subsequent simulation. An
  unequal candidate at an exact merge fails the run.
- The position graph deliberately keeps the first arrival at each
  `(tick, x, y)` in the same layer. It expands nodes in insertion order and
  tries `S`, `L`, and `R` in that order. The coordinates are unrounded. This
  isolates missing state from loss of numerical precision.

Full state is sufficient here because [`stepField`][field] reads only the
current state and the next input. The pattern, seed, phase, orientation, clock,
enemy, player, serial counter, and ordered shots all agree at an exact merge.
The next step therefore samples the same aim, creates the same shots, and
resolves the same swept contacts in the same order. Applying that argument to
each remaining tick preserves the first contact or survival. The suffix is
fixed. A controller with memory, independent random streams, or a reward
accumulated over the route would need to include their future effects in the
state or keep the differing histories separate.

## Count work and outcomes separately

Each graph carries every incoming prefix through a merge. At each decision
depth the live and newly hit counts must sum to three times the preceding live
count. One terminal prefix ends one history. Separately, each of the `3⁶ = 729`
six-letter requests per deployment receives the outcome of its first terminal
prefix, without running extra moves after contact. The comparison checks every
request's first hit tick and shot identifier, or its survival, and the live and
terminal counts at each depth.

| Schedule | Method   | Live nodes | Prefix steps | Choice steps | Waiting steps | Total steps | Clears |
| -------- | -------- | ---------: | -----------: | -----------: | ------------: | ----------: | -----: |
| Authored | Tree     | 38,406     | 1,812        | 462,208      | 2,581,387     | 3,045,407   | 2,195  |
| Authored | Exact    | 8,714      | 1,812        | 166,340      | 447,039       | 615,191     | 2,195  |
| Authored | Position | 1,730      | 1,812        | 45,975       | 49,111        | 96,898      | 2,152  |
| Fixed    | Tree     | 38,406     | 1,812        | 462,208      | 3,152,949     | 3,616,969   | 9,317  |
| Fixed    | Exact    | 2,968      | 1,812        | 76,577       | 106,160       | 184,549     | 9,317  |
| Fixed    | Position | 1,730      | 1,812        | 45,975       | 57,487        | 105,274     | 9,317  |

_Table 2. Totals over 36 deployments per schedule. Live nodes include the
branch roots and the states entering the wait. Each step calls the shared
transition once._

In each schedule, 348 histories ended during the choices. The remaining 25,500
reached the wait. Across 26,244 requested words per schedule, the exact graph
agreed with the tree throughout. It used fewer steps in every deployment. Fixed
headings saved 94.9% overall. On authored fire, 87.8% of the saved steps came
from sharing long waits. Considering only the choice edges still gave a 64.0%
reduction.

The position graph agreed on the fixed controls. With aim enabled, it reported
454 false clears and 497 false hits. The net difference of 43 clears hides the
951 reversals. Another 8,542 words still ended in contact but changed the tick
or shot identity. Only Scarab and Skate had any clears under this forced wait.
Together they account for all survival reversals. The other seven attacks
illustrate why a survival count alone can miss a bad merge.

## Reproduce and interpret the result

The run used Node.js 26.13.0 and the repository's existing field. The
[runner][runner] records source fingerprints. Its `rows` command emits all 72
cells, including depth counts and the cost of each search. The compact report
keeps the totals, per-pattern comparisons, and first qualifying counterexample.
The [tests][tests] also replay every complete request from scratch on a small
fixture that has both early hits and survivors.

```sh
graph=tools/danmaku/graphs/state
node "$graph/run.mjs" evidence | cmp - "$graph/evidence.json"
node "$graph/run.mjs" rows | jq '.rows[] | select(.id == "scarab" and .seed == 3000)'
node --test "$graph/state.test.mjs"
```

This measures transition calls. Copies, indexing, equality checks, evidence
collection, and audit replays cost time too. The audit retains all input words
and therefore still grows exponentially. A longer search could carry
multiplicities and selected predecessor links, with this short comparison as a
regression check. The experiment covers a small action vocabulary and a
compulsory wait. It cannot classify an attack as impossible or enjoyable. Use
it to test a proposed optimization before trusting a reported escape.

[evidence]: ../tools/danmaku/graphs/state/evidence.json
[field]: ../tools/danmaku/field.mjs
[pack]: ../assets/combat/patterns.json
[paired]: https://github.com/leynos/ghostnyan/blob/d291ed24a56f39209ea8d39a92dc1547799ce035/docs/adrs/adr-0004-paired-trials-and-bounded-histories.md
[aim]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/scarab/
[runner]: ../tools/danmaku/graphs/state/run.mjs
[search]: ../tools/danmaku/graphs/state/search.mjs
[tests]: ../tools/danmaku/graphs/state/state.test.mjs
[witness]: ../tools/danmaku/graphs/state/witness.mjs
