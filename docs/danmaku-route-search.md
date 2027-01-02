# How much does sharing a route buy?

At a budget of 2,160 simulated ticks per start, a search that kept the field at
each decision found **70 clean routes in 72 starts**. Replaying each proposal
from the beginning left time to try fewer routes and found 44. Every clear
covered six seconds. Keeping the final order unchanged for another six seconds
exposed a hit on every one.

This second [graph experiment](danmaku-graphs.md) tests the evader's side of
adversarial self-play. It asks whether a designer can find overlooked routes
and possible low-effort shortcuts cheaply enough to inspect them. The
[original trials](danmaku-evaluation.md) measured fixed policies against
volleys. Here a planner can try a different answer to a contact it has already
seen in a simulation. Its result is a witness for a known deployment.

## Replay two different answers

Use Node.js from the checkout root. The examples use `jq` to select a few
fields from the [runner's output][runner].

```sh
routes=tools/danmaku/graphs/search
node "$routes/run.mjs" case bastion 4355 | jq '.stream, .plans[0].graph'
node "$routes/run.mjs" case bastion 4787 | jq '.plans[0] | {flat, graph}'
```

On seed 4355, the delayed horizontal reader runs into shot 41 on tick 236. Both
searches that restart each candidate at the beginning lose by tick 244 on the
smaller primary budget. The adaptive search with saved prefixes finds a way
past the first crown.

| Completed ticks | Next order                       | Horizontal position after the order |
| --------------: | -------------------------------- | ----------------------------------: |
| 0               | Hold focused right for 216 ticks | 234                                 |
| 216             | Focus left for 12 ticks          | 216                                 |
| 228             | Focus right for 12 ticks         | 234                                 |
| 240             | Focus left for 12 ticks          | 216                                 |
| 252             | Wait for 108 ticks               | 216                                 |

_Table 1. A route from X = 95 at Y = 264. The return to the rail lasts one
beat. If the pilot keeps waiting, dart 204 reaches the core on tick 512._

Seed 4787 reverses the comparison. Waiting 120 ticks and then holding left
works through tick 360. Independent sampling finds this simple answer. The
adaptive search with saved prefixes loses to shot 125 on tick 339. The same
search with a larger budget finds a different route. A failed search leaves the
feasibility question open.

## Separate the proposal from the cost of trying it

Freeze the [nine authored attacks][pack]. For each start, compare two ways to
[propose inputs][tapes] and two ways to [simulate those proposals][planner].
All four planners can simulate the exact field. Their only feedback for
choosing a new route consists of played commands, their costs, and the first
hit or survival. Each route is 30 letters long. Each letter lasts 12 ticks. `S`
means stay still. `L` and `R` move horizontally at focused speed. The pilot
cannot move vertically or destroy an emitter.

| Planner  | Generate the next route     | Start the rollout              |
| -------- | --------------------------- | ------------------------------ |
| `flat`   | Independent sparse changes  | From deployment                |
| `trie`   | Independent sparse changes  | From the deepest shared prefix |
| `repair` | Edit the current best route | From deployment                |
| `graph`  | Edit the current best route | From the deepest shared prefix |

_Table 2. The comparison isolates proposal quality and the value of reusing
simulation. A trie is a tree keyed by successive input symbols._

1. Try waiting throughout, holding left throughout, then holding right
   throughout. Subsequent independent proposals draw one to six distinct change
   points uniformly without replacement. Each change selects one of the other
   two orders. The deployment seed and proposal index determine each random
   stream. Duplicate complete tapes are skipped by every method.
2. In the adaptive arms, keep every third draw independent. After a loss,
   replace the suffix from a randomly chosen one of the last seven decisions up
   to contact, or the available decisions for an earlier contact. After
   success, delete or delay a change. Prefer a clean route over any loss,
   otherwise prefer later contact. Break ties by fewer input changes from
   neutral, then fewer ticks holding a direction, then first discovery. A
   release costs a change. Holding into a rail still costs held ticks.
3. The cache belongs to one deployment and budget. A hit ends a branch.
   Reusing a live prefix restores the whole [field][field], including shot
   identities, positions, velocities, ages, and the emitter clock. The compiled
   script is immutable. Different input histories remain separate, even when
   they return to the same point. The [state experiment][state] explains the
   danger of combining histories by position.
4. Pay one tick for every call to the shared field transition, including
   every unsuccessful attempt and a partial final attempt. Discard that last
   attempt if the budget expires before a verdict. A known terminal prefix
   needs no further simulation. Abort the comparison if 4,096 draws cannot
   exhaust the budget. The [experiment][experiment] checks that every candidate
   and result in the root planner's completed sequence agrees with the
   corresponding prefix of the cached sequence.
5. After selecting a route, replay it from deployment with the cache and
   planner disconnected. Check the initial verdict, shot, timing, and input
   costs. On a clean run, hold the last order unchanged through tick 720 or the
   first hit. No result from this continuation can change the selected route.

Two additional pilots run once each per start. The stationary pilot loses all
72 held-out encounters. The delayed `stream` controller sees recent on-screen
positions and the player core. It acts on the same 12-tick grid and clears
63. It cannot inspect counterfactual futures. Nine starts that it loses have a
route in the smaller adaptive graph search. Conversely, that search misses two
starts it clears. Use the four planning arms for comparisons at equal access.

## Check the reserved starts

Discovery paired each pattern with seeds 4000, 4073, and 4138. The reserved set
used the frozen planners and budgets with seeds 4201, 4288, 4355, 4416, 4521,
4634, 4787, and 4900. These give eight starts per attack, with no repeated or
reflected partner from discovery or the original trials. Each primary run gets
2,160 or 6,480 simulated ticks. Those amounts buy six or eighteen full windows
when every independent attempt survives to the end.

| Planner  | Clean at 2,160 | One change | Clean at 6,480 | One change |
| -------- | -------------: | ---------: | -------------: | ---------: |
| `flat`   | 43             | 15         | 61             | 28         |
| `trie`   | 56             | 18         | 67             | 30         |
| `repair` | 44             | 8          | 71             | 27         |
| `graph`  | 70             | 17         | 72             | 41         |

_Table 3. Clean runs through tick 360 out of 72. The adjacent column counts
clean finalists that require at most one change. Waiting throughout failed on
every start._

Pairing each start at the smaller cap gives `graph` 26 gains and no losses
against `repair`, and 28 gains and one loss against `flat`. Independent
sampling with caching earns 13 more clears than sampling from deployment. The
adaptive search earns a larger benefit from caching because its edits often
preserve a long prefix. With the larger cap, `repair` comes within one clear of
`graph`. On the 71 joint clears, the graph improves the number of input changes
24 times and never makes it worse. The two methods try the same sequence until
the more expensive method runs out of budget.

**Check the continuation before reporting an exploit.** Of the 41 one-change
answers in the larger graph search, the first subsequent hit comes 2 to 342
ticks later, with a median delay of 62. Against Wasp on seed 4521, waiting for
144 ticks then holding right looks safe until dart 21 connects on tick 362.
Against Scarab on seed 4201, waiting 264 ticks then holding right survives
until dart 175 arrives on tick 702. Every selected clean route across all arms
fails the held-key test by tick 720. These results leave open whether different
edits or a pilot who keeps responding can clear the next wave.

## Account for saved work and overhead

Each primary method spends 155,520 field ticks across the smaller held-out
runs. The adaptive graph completes 1,361 proposals, against 612 for adaptive
root replay. Several tapes can die before reaching the part that distinguishes
them. Counting only distinct played histories gives 1,082 versus 567. The
largest cache at this cap holds 196 nodes. The larger cap raises the peak to
580 for `graph` and 581 for `trie`. Cache lookups and snapshots consume time
even on a saved step.

The following timing check covers only the search, including proposal
generation, copies, and cache operations. It excludes file loading, the fixed
pilots, independent audits, and report generation. It warms each method once
and rotates the order for five timed sweeps of both budgets across the 27
discovery cases. The measured medians on an AMD Ryzen Threadripper PRO 3955WX
with Node.js 26.13.0 were 335 ms for `flat`, 414 ms for `trie`, 308 ms for
`repair`, and 591 ms for `graph`. Elapsed time varies with host load.

A preliminary four-method timing sample on discovery put the ratio of graph to
flat time near 1.66. This motivated a **separate cost check** fixed before
opening the reserved set. It pays the same flat planner five thirds as many
field ticks. The resulting `flatPlus` arm took a median of 640 ms in the
five-method measurement. With 3,600 and 10,800 ticks per held-out start it
cleared 57 and 63 respectively. It found 23 one-change routes at the smaller
cap, six more than the adaptive graph. This checks sensitivity to copy costs.
It cannot guarantee equal running time across machines.

The five planners together spent 3,525,120 ticks on the reserved set.
Verification and the held-key continuations used another 313,584. The two fixed
pilots used 37,526. Repeating the experiment checks reproducibility without
adding new starts.

## Rebuild the evidence

```sh
node --test "$routes"/*.test.mjs
node "$routes/run.mjs" discovery | jq '.summary.controls'
node "$routes/run.mjs" time
node "$routes/run.mjs" evidence | cmp - "$routes/evidence.json"
```

The [evidence file][evidence] includes a version, source digests, both seed
lists, summaries, and every selected tape. Read the compact rows using
`protocol.columns` and `protocol.plan`. Plans are nested by increasing primary
budget and then by `protocol.methods`. Each hit is a pair of completed tick and
shot identity, or `null` for survival. In the arm totals, `simple` counts
one-change clears and `held` counts survivors of the continuation. In a tape
row, `held` counts ticks with a direction pressed. The tests independently play
all 990 finalists from their initial positions.

Use the graph to find an informative replay for a designer. Where an edge route
looks unusually cheap, extend it across the next aimed volley, shift the start,
then ask a player when the route became visible. The privileged planner can
identify a route before a person could reasonably recognize it. A survival
witness alone cannot settle which attack feels fair.

[runner]: ../tools/danmaku/graphs/search/run.mjs
[pack]: ../assets/combat/patterns.json
[tapes]: ../tools/danmaku/graphs/search/tapes.mjs
[planner]: ../tools/danmaku/graphs/search/planner.mjs
[experiment]: ../tools/danmaku/graphs/search/experiment.mjs
[field]: ../tools/danmaku/field.mjs
[state]: danmaku-state-graph.md
[evidence]: ../tools/danmaku/graphs/search/evidence.json
