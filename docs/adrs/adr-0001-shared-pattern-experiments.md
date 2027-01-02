# Architectural decision record (ADR) 0001: Shared pattern experiments

## Status

Proposed.

## Date

2027-01-02.

## Context and problem statement

A designer needs to explain why a pilot can pass between two rows of fire. The
[film](../flight-preview.md) can show a route, but its shots follow
choreography. Independently recreating an attack for the browser and a search
tool risks changing its lock time, the position of a moving muzzle, or the
first hit on a cycle boundary. Which description and transition should the
experiments trust?

## Decision drivers

- Keep timing, angle, speed, and density independently editable.
- Make one input tape useful in a visual rehearsal, an exhaustive check, and
  a paired comparison.
- Keep a clear boundary between evidence about a toy encounter and a decision
  about combat on an actual stage.

## Requirements

### Functional requirements

- Reject incomplete schedules and excessive emission before releasing a pack.
- Replay the displayed aimed and fixed shots with identical inputs and
  identify the first hit by completed tick and shot number.
- Let a pilot or designer reject an optimizer's suggestion. Existing attacks
  must remain available for comparison.

### Technical requirements

- Keep data ordered, bounded, and independent of the rendering clock.
- Use the map artwork grid, one 60 Hz step, and an explicit reflection rule.
- Leave the Rust viewer free of browser and research dependencies. Keep the
  parser available to development builds.

## Options considered

### Option A. Script each presentation separately

The current film can time effects to a cut. Its paths make poor evidence for a
route a player could take. Keeping a second handwritten simulator would
multiply the number of places to audit after a timing change.

### Option B. Adopt a full pattern interpreter immediately

[BulletML](https://www.asahi-net.or.jp/~cs8k-cyu/bulletml/) offers actions,
relative directions, and changes over a shot's lifetime. Interoperability is
valuable. This would require semantics for more operations than the nine
rehearsals use and careful bounds on nested emission.

### Option C. Compile a small language and share one experimental field

The [Rust example][compiler] parses bounded rules with `peg` and serializes
ordered JSON. [Flight Line][site] and the [headless trials][trials] use the
same [field][field] for deterministic updates in a given runtime. A native port
would have to establish parity independently.

| Criterion    | Separate scripts    | Full interpreter   | Bounded shared field |
| ------------ | ------------------- | ------------------ | -------------------- |
| Choreography | Flexible            | Script-dependent   | Outside the field    |
| Authoring    | Per presentation    | Existing language  | Small common subset  |
| Replay       | Separate validation | Engine-dependent   | Shared step and tape |
| Work limit   | Per script          | Depends on actions | Checked per emitter  |

_Table 1. Alternatives for rehearsal and evaluation._

## Decision outcome / proposed direction

Adopt option C for the experiment. The [language design][language] specifies
version 1. Keep the compiled data immutable across the gallery, pilots, and
scorer. Give the caller explicit control over the seed and orders. Store trial
provenance and compare replayed outcomes before considering an edit. Restrict
graph sharing to states equivalent for the objective under study.

## Goals and non-goals

- Preserve the relationship between a visible shot, an authored rule, and a
  replayable contact. Allow the search to challenge an encounter.
- Exclude live difficulty adaptation, automatic promotion, a production game
  loop, and import of arbitrary external patterns from this decision.

## Migration plan

1. Keep the existing map viewer and preview intact. Use `make test-danmaku` to
   verify the checked-in prototype, its artwork, and its experimental results.
2. Before a game integration, review the [stage policy][policy] and compare
   moving scenes with ordinary and experienced players. Reject a setting if its
   advantage relies on hidden cues or lost recovery routes.
3. For a future native implementation, replay a shared corpus across both
   engines, including tangency, mirrored aim, clamping, and simultaneous shots.
   Require identical first-hit verdicts. Version any deliberate semantic change
   and retain the original pack and reader for old tapes.

## Known risks and limitations

The single-emitter bound cannot protect a whole stage. Compiled JSON remains
trusted input. Different arithmetic libraries can disagree at a tangent. Even a
search that reproduces every death can overfit the chosen pilots. The
[graph experiments][graphs] demonstrate both a false merge and a response that
fails when the pilot can plan again.

## Outstanding decisions

- Which representation and tolerance, if any, can support a native replay
  without changing the collision decisions?
- Which entry states, live-shot budgets, and player resources define an
  admissible encounter for each difficulty?

## Architectural rationale

A single transition gives each observation a precise meaning. Keeping
rendering, transport, and strategy outside it allows the experiment to change
one policy without quietly changing the task. The current evidence justifies a
design tool. A separate decision can address game integration after reviewing
the live-scene and human evidence.

[compiler]: ../../examples/danmaku-compile/main.rs
[site]: ../combat-sprites.md
[trials]: ../danmaku-evaluation.md
[field]: ../../tools/danmaku/field.mjs
[language]: ../danmaku-language.md
[policy]: ../danmaku-policy.md
[graphs]: ../danmaku-graphs.md
