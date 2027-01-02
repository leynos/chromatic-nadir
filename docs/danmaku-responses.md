# Does scoring every simple reply lead to better edits?

**Both selectors allowed an escape on exactly the same 88 of 96 starts.**
Letting the pilot choose a different reply on every start led to 29 fewer
successful combinations of input and start on Skate. Every affected start still
had a way through. Keep the [one-change census](danmaku-transfer.md) as a
diagnostic. This test gives no reason to prefer its edits over those chosen
against a fixed script.

## Change only what the pilot knows

Both selectors use the same [attack graph](danmaku-graphs.md) and the same
trials. For each of four attacks, test the 13 settings within two steps of the
original. One step shifts all aim offsets by 3° or changes speed by 5% of the
original, rounded to whole native pixels per second.

On each start, try 61 scripts. Stay still, or wait for one of 30 beats spaced
12 ticks apart and then hold focused left or right. A hit on tick 360 loses.
For each setting make a table with starts as rows, scripts as columns and a one
for each clear. Minimize one of two scores per attack.

- **Fixed** takes the largest column sum. The pilot must use a single blind
  script across starts.
- **Exact** counts rows with any clear. The pilot can choose a fresh script
  with full knowledge of the attack and start.

Reject a setting if it reduces total clears for `reader`, `near`, or `stream`
on that attack during discovery. Break ties by fewer successful script and
start pairs, shorter edit distance, then [vertex order][arena]. Both selectors
left 39 of 48 discovery starts open, down from 44.

## Check the frozen choices

The [runner] uses 12 discovery seeds `10000 + 73k` and 24 reserved seeds
`12000 + 41k`, each starting at `k = 0`, with no reflected twins. The
[discovery digest][lock] fixes the scores and choices before reserved play. The
primary test required **fewer** reserved starts with a reply under Exact than
under both Fixed and the original.

| Selector | Tern | Scarab | Skate | Raptor | Open | Winning pairs | Stream |
| -------- | ---: | -----: | ----: | -----: | ---: | ------------: | -----: |
| Authored | 24   | 24     | 23    | 20     | 91   | 1,004         | 88     |
| Fixed    | 24   | 24     | 23    | 17     | 88   | 853           | 86     |
| Exact    | 24   | 24     | 23    | 17     | 88   | 824           | 87     |

_Table 1. Starts admitting any reply out of 24 per attack and 96 in total.
Winning pairs count every successful script on every start out of 5,856. Stream
counts clears by the delayed horizontal controller._

Both selectors chose +10% speed on Tern and Raptor and +5% on Scarab. Only
Skate differed. Fixed kept the original. Exact chose +10% because both settings
left 11 discovery starts open and the faster one admitted 105 winning pairs
against 112. On held-out starts these became 212 and 241. Seed 12287 defeated
every script on both settings.

Compared with the original, both selectors closed three Raptor starts (12533,
12738, 12943) and opened none. Raptor's stream clears also fell from 18 to 16.
Both two-dimensional readers cleared all 96 under every selector. No script
survived to tick 720 when the pilot held the final order. The average latest
first hit per start, capped at 720, was 443.2 ticks for the original, 429.0 for
Fixed and 426.1 for Exact. This continuation did not influence selection. Only
one attack distinguished the selectors, and starts recur across attacks. These
counts cannot measure human difficulty or enjoyment.

## Reproduce the comparison

Run from the repository root with Node.js 26.13.0.

```sh
folder=tools/danmaku/graphs/responses
node --test "$folder/responses.test.mjs"
node "$folder/run.mjs" discovery | sha256sum |
  cut -d' ' -f1 | cmp - "$folder/choices.sha256"
node "$folder/run.mjs" evidence | cmp - "$folder/evidence.json"
```

The [evidence] records actual costs. Discovery shared 39,936 trials (11,953,832
field steps). The held-out test covered eight distinct attack settings in
12,288 trials (3,294,062 steps). Both counts of steps include parallel
verification of the three controllers. The second count includes 160,583
continuation steps. Each character in `reachable` gives the best result on one
seed. `E` means contact by 360, `L` contact by 720 after clearing 360, and `+`
a clear through 720. `bestTicks` sums the latest capped hit times.

[arena]: ../tools/danmaku/graphs/tuning/arena.mjs
[runner]: ../tools/danmaku/graphs/responses/run.mjs
[lock]: ../tools/danmaku/graphs/responses/choices.sha256
[evidence]: ../tools/danmaku/graphs/responses/evidence.json
