# Can graph exploration improve danmaku self-play?

**Use it to find routes, explain deaths and challenge a proposed edit. Keep the
authored pack.** On 96 fresh starts, the adversarial edits defeated 39
previously successful routes. A pilot allowed to plan again escaped all 39.
Optimizing against familiar inputs had mostly changed _when_ to dodge.

[Compare two routes][aim]. On **Aiming**, jump from **Aim** to **Meet** and
isolate dart 57. Both pilots occupy the same pixel, yet the dart is heading in
opposite horizontal directions. On **[Tuning][timing]**, play through tick 360
and switch between **Move at 264** and **Move at 288**. Waiting four tenths of
a second exchanges the winner and loser. The replay uses recorded field
positions. The dotted line shows the selected shot's path with hindsight. A
live pilot never gets this information.

## 1. Choose what a node means

The five experiments below ran after the first private release of
[Flight Line](combat-sprites.md), using its [field][field] and [attacks][pack].
The first two isolate search mechanisms. The third pitches attack choices
against pilot choices. The fourth lets a fresh opponent look for a way out. The
fifth gives the opponent that opportunity during selection. Each experiment has
its own starts and question.

| Question                                                   | Graph and comparison                                                                               | What happened                                                                            |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Can two histories share a future?][state]                 | Merge equal fields in a time-indexed graph. Compare with a tree and a position key.                | Exact reuse saved 79.8% of field steps. Position alone reversed 951 verdicts.            |
| [Can a pilot find an exit cheaply?][search]                | Cache a tree of input prefixes. Cross caching with independent proposals and adaptive repairs.     | At 2,160 steps, repair with reuse cleared 70/72. Repair from the root cleared 44/72.     |
| [Can an attacker tune a wave?](#3-search-the-attack-graph) | Move to a neighbouring speed or angle. Alternate which pilot and which attack to favour.           | Fewer familiar escapes, more escapes by the strongest unfamiliar replies at six seconds. |
| [Will the edit survive replanning?][transfer]              | Transfer old pilot paths to new attacks, then let each side of the comparison face a fresh search. | The tuned set still allowed a single change of input on 94/96 starts.                    |
| [Does an exact reply improve selection?][responses]        | Test the same settings against one fixed script or a fresh reply per start.                        | Both selectors left the very same 88/96 starts open.                                     |

_Table 1. Different graph operations answer different questions. Every survival
count has a horizon. A field step calls the same transition used by the
browser._

The distinction matters in implementation. An input prefix uniquely determines
a field given the same build, deployment and history. Two different prefixes
can reach the same pilot position with different live shots. A parameter edit
changes the transition itself. Discard the old state cache when switching
settings. Transfer the **orders** and simulate the receiving field again.

## 2. What the pilot search establishes

- The [state experiment][state] checked every one of 26,244 requested inputs
  on authored attacks and another 26,244 on fixed-heading controls. Sharing
  equal states kept first hit, time and shot identity intact. On authored fire
  the short key produced 454 false clears and 497 false losses. Net change in
  clear count would have hidden most of the damage.
- The [route experiment][search] paid the same number of simulation steps per
  start. At the smaller budget, independent sampling cleared 43 starts from
  deployment and 56 with a cache. Adaptive repairs benefited more from sharing
  a long prefix. Copying states costs time. Giving independent sampling five
  thirds of the steps as a sensitivity check brought it to 57. At the higher
  budget, adaptive repair from deployment reached 71 and cached repair 72.
- Holding the final order to tick 720 exposed a hit on **every** selected
  six-second clear in that experiment. That stress test forbids replanning. It
  establishes the limits of those routes. A later decision could still save the
  pilot.

Prefer shared prefixes first. Use exact state equality when many paths
reconverge and a long common future repays the cost of comparing fields.
Include the observation queue and controller memory if a pilot will make
further decisions. Include the objective's accumulated cost or preserve
separate labels if the paths scored differently. Equality of physics alone
cannot preserve those distinctions.

## 3. Search the attack graph

The third experiment asks whether a small budget of adversarial edits removes
easy blind escapes more reliably than trying nearby values or scattered
settings. The stated goal concerns the **availability of a shortcut**. A lower
clear count can also mean that a good teaching route has disappeared.

### Define the match

On each of nine attacks, construct a 7 × 7 grid with indices `i,j` from −3 to
3. At `(i,j)`, replace each rule's speed `v` by
`round(v × (100 + 5i) / 100)` and add `3j` degrees to each base angle before
reflection. Keep volley times, fan sizes and turn increments intact. The root
`(0,0)` is the shipped rehearsal. An edge changes one index by one. All 49
vertices per attack remain inside the [version 1 limits][language].

Use the [arena][arena] to test each setting on the same 12 discovery starts,
`5000 + 23k` for `0 ≤ k < 12`. Run to first contact or tick 360. A contact
exactly on the deadline loses. Start each controller afresh.

- Ten cheap pilots wait, hold left, hold right, sweep between rails, or
  alternate focused left and right every 48, 72 or 112 ticks, starting either
  way. Their decisions need no observations of enemy fire.
- Two [delayed readers][evaluation] with different lookahead can move in two
  dimensions. Both are feasibility checks. Their clear counts remain separate.
- For each pilot, count clean starts. For every tick feed the recorded order
  into a second field without a controller and compare the two trajectories.
  Reject a partial matrix or a disagreement.

### Buy the next setting

Each method buys 13 distinct settings per attack, including the root. Use the
same three deterministic permutations of the other 48 vertices, seeded by 17,
43 and 97. The [selector][selector] receives one measurement per purchase.

1. **Response.** Start with one vote per cheap pilot and zero accumulated
   clears. Among measured settings with an untried neighbour, select the parent
   with the smallest sum of pilot clears weighted by their votes. Break ties by
   distance to the root, then permutation order. Add that parent's clear vector
   to the running totals. Give one extra vote to the pilot with the largest
   accumulated total, using list order on ties. Buy the parent's first unseen
   neighbour in permutation order. The new pilot vote affects the _next_ parent
   choice.
2. **Nearest.** Buy by increasing Manhattan distance, breaking ties with
   the same permutation. Thirteen settings cover the whole radius-two
   neighbourhood.
3. **Scatter.** Buy in permutation order without replacement. A sample
   can jump across the grid.

For all three, select the visited setting with the lexicographically smallest
tuple below. The first coordinate sums positive losses of clears relative to
the root, computed separately for each reader. Since the root is eligible, an
edit that reduces either reader's total on discovery cannot win. Within a
total, a new clear can still offset a lost one.

```plaintext
(reader deficit, maximum clears by one blind pilot, total blind clears,
 distance from the root, permutation rank)
```

The [discovery pass][discovery] caches identical purchases across runs. Each
arm still pays for its full 13 settings × 12 starts × 12 controllers. Only
after the limited searches does it finish the grid for comparison. Response and
nearest each selected seven of the nine full-grid optima in each order. Both
scored 34 on the summed maximum, one above the exhaustive score of 33. The
exhaustive reference used discovery starts only.

### Open the reserved set once

The [frozen choices][choices] include ordered visits, parent and pilot replies,
rank tuples, logical costs and source fingerprints. The [audit][audit] checks
their digest and all discovery inputs before scoring. It cannot request a
replacement edit. The 24 new starts are `6001 + 31k` for `0 ≤ k < 24`. Add four
blind holds absent from selection, alternating every 60 or 90 ticks in either
initial direction. Continue to tick 720 or contact, reading out the first
deadline at 360 as well.

The **primary endpoint** at 360 counts clears for the best of the ten familiar
blind policies _on each attack_, summed over attacks. The chosen blind pilot
can vary by attack but must use the same policy across its 24 starts. The
maximum possible sum is 216. Compute a separate sum for the four unseen
policies. These are descriptive comparisons on matched starts. Shared seeds and
overlapping search paths preclude treating shuffles as independent runs.

| Choice     | Familiar 360 | Unseen 360 | Familiar 720 | Unseen 720 |
| ---------- | -----------: | ---------: | -----------: | ---------: |
| Authored   | 93           | 65         | 35           | 36         |
| Response   | 85           | 71         | 23           | 31         |
| Nearest    | 87           | 59         | 24           | 29         |
| Scatter 17 | 89           | 68         | 45           | 38         |
| Scatter 43 | 93           | 65         | 37           | 32         |
| Scatter 97 | 94           | 69         | 37           | 29         |

_Table 2. Sum of per-attack maxima, lower for fewer simple escapes. Response
and nearest each returned the same pack across all three permutations. Both
delayed readers cleared all 216 in every cell._

**The primary comparison favours response. The transfer check at 360 goes the
other way.** Response reduces the total number of familiar clears from 357 to
318 out of 2,160, including 118 newly successful inputs and 157 newly defeated
ones. Across the four unfamiliar policies it reduces total clears from 202 to
194 out of 864. A lower total still leaves one stronger shortcut on some
attacks. Nearest lowers that total to 169.

| Choice     | L60     | R60     | L90     | R90     | All 14  |
| ---------- | ------: | ------: | ------: | ------: | ------: |
| Authored   | 46 / 33 | 53 / 32 | 58 / 23 | 45 / 15 | 96 / 44 |
| Response   | 46 / 25 | 46 / 23 | 57 / 10 | 45 / 13 | 92 / 36 |
| Nearest    | 41 / 25 | 40 / 22 | 40 / 8  | 48 / 9  | 87 / 35 |
| Scatter 17 | 42 / 34 | 51 / 32 | 63 / 25 | 43 / 15 | 92 / 54 |
| Scatter 43 | 47 / 29 | 45 / 24 | 41 / 8  | 49 / 11 | 93 / 48 |
| Scatter 97 | 42 / 25 | 44 / 22 | 52 / 8  | 46 / 9  | 94 / 48 |

_Table 3. Each pair gives clears through 360 / 720 out of 216. L and R identify
the first direction. The last column is a post hoc sensitivity check taking the
maximum over all fourteen policies on each attack._

### Find the reversal in a single attack

Response changed speed only. It chose −5% on Tern, −15% on Scarab, +15% on
Skate and −15% on Raptor. Nearest chose −5%, −10%, −10% and −5% respectively.
All other attacks stayed at their original values. On familiar pilots at 360,
Scarab accounts for a seven-clear improvement over nearest, partly offset by
three extra escapes on Skate and two on Raptor. Letting the new holds compete
on Scarab raises its response maximum from 8 to 15, wiping out that advantage.

On Scarab seed 6001, hold focused left and reverse every 60 ticks. The authored
attack hits at 254, nearest at 256 and response at **533**. The extra clear at
360 is a delayed hit. On Tern the right-first 48-tick oscillation on the same
seed turns a tick-161 hit into a clear through 720. Both examples are
[regression tests][tests]. A shift in the mean would tell the designer little
about either move.

## 4. Let the opponent learn again

On the four changed attacks, a [fresh search and transfer test][transfer] kept
the settings frozen and moved to 24 new starts each. Of the original 96
successful tapes, 57 still worked on response. Allowing a new search restored
all 96. A delayed horizontal reader cleared 89 authored and 93 response
encounters. A separate census after the experiment tried all 61 ways to wait or
press once on the 12-tick grid. The response pack admitted a one-change
solution on 94 starts, nearest on 93 and authored on 92.

## 5. Include the best reply in selection

The [last comparison][responses] gave both selectors the same set of 13 nearby
settings per attack, including the root. Both saw the same 61 possible inputs
per start. One minimized the best single script's total. The other counted
every start on which a pilot could choose any winning script. In mathematical
terms, let `C(s,u)` be one for a clear on start `s` with tape `u`, and zero
otherwise. The first minimizes `max_u sum_s C(s,u)`. The second minimizes
`sum_s max_u C(s,u)`. The second value is always at least the first for any one
attack setting.

The second selector reduced successful input and start combinations from 853 to
824 on the fresh split. Both left **the same 88 of 96 starts** open, against 91
authored. The difference of 29 combinations came entirely from Skate. The three
newly closed starts all came from Raptor, where the delayed horizontal reader
also lost two clears. Both edits had preserved that reader's total in
discovery. The proposed advantage failed this test.

## 6. Put the results to work

Run a small exact census where the input set permits it. Use prefix search to
find more complex witnesses. Hand a designer the losing tape, a surviving
alternative, the last decision between them, and any transfer failures. Retain
at least one readable ordinary route and a distinct optional scoring route.
Freeze pack and selectors before a new evaluation. A failure to find a path
within budget warrants inspection, never an impossibility claim. A human must
still judge whether the move is enjoyable.

[Talakat][talakat] separates planning and dexterity in bullet-hell generation.
Here foresight, available commands and hold duration can be varied separately.
[Policy-space response oracles][psro] motivate maintaining a population and
testing a fresh reply. The attack search alternates over a finite neighbourhood
and fixed scripted pilots. It has no convergence guarantee. Both readers
saturated, and the field has no kills, resource use, scoring or perception of
the artwork. The [original evaluation][evaluation] explains how the Ghostnyan,
Vibe Coder and self-play research informed these boundaries.

## Reproduce the studies

Run from the checkout root. `make test-danmaku` tests the prototype and
recomputes the recorded results. `make replay-danmaku` builds a self-contained
`target/scarab.html` with both route comparisons. Open that file directly. The
[replay exporter][export] steps the field, rounds only the display positions
and embeds the strips. The two controls replay the same observations as the
[hosted replay][aim].

For just the attack experiment, use Node.js 26.13.0 and `cmp`. The comparison
below leaves all evidence untouched. The last command shows the individual
holds and the combined sensitivity check.

```sh
set -eo pipefail
g=tools/danmaku/graphs/tuning
node "$g/discovery.mjs" | cmp - "$g/choices.json"
node "$g/audit.mjs" | cmp - "$g/heldout.json"
node "$g/sensitivity.mjs"
```

The full discovery grid used 63,504 matches and 17,465,018 field steps before
replay. The 19 distinct reserved attack settings used 7,296 matches and
2,519,533 steps before replay. Verification doubled the steps. The
[reserved table][heldout] preserves one string per policy in listed order, one
character per seed. `E` means hit by 360, `L` hit after 360 through 720 and `+`
clear. The [recount][recount] reads those rows without simulating a new
encounter. Changing a frozen dependency invalidates this comparison. Use a new
protocol, a new lock and unexposed starts for a new hypothesis.

[aim]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/scarab/
[timing]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/scarab/#timing
[field]: ../tools/danmaku/field.mjs
[pack]: ../assets/combat/patterns.dmk
[state]: danmaku-state-graph.md
[search]: danmaku-route-search.md
[transfer]: danmaku-transfer.md
[responses]: danmaku-responses.md
[language]: danmaku-language.md
[evaluation]: danmaku-evaluation.md
[arena]: ../tools/danmaku/graphs/tuning/arena.mjs
[selector]: ../tools/danmaku/graphs/tuning/select.mjs
[discovery]: ../tools/danmaku/graphs/tuning/discovery.mjs
[choices]: ../tools/danmaku/graphs/tuning/choices.json
[audit]: ../tools/danmaku/graphs/tuning/audit.mjs
[heldout]: ../tools/danmaku/graphs/tuning/heldout.json
[recount]: ../tools/danmaku/graphs/tuning/sensitivity.mjs
[tests]: ../tools/danmaku/graphs/tuning/audit.test.mjs
[export]: ../tools/danmaku/graphs/replay/export.mjs
[talakat]: https://arxiv.org/abs/1806.04718
[psro]: https://mlanctot.info/files/papers/nips17-psro.pdf
