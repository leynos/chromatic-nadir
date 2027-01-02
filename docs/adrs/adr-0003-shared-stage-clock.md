# Architectural decision record (ADR) 0003: One clock for stage combat

## Status

Proposed.

## Date

2027-01-02.

## Context and problem statement

[ADR 0002](adr-0002-headless-flight-engine.md) places a single flight in a Rust
domain and gives the host control of scheduling. A campaign stage has one pilot
even when two enemies aim at it. It also has stretches of scrolling scenery
without an active gun. Fired shots can outlive the aircraft that released them.

In the [Hong Kong example](../live-combat-design.md), Kite has eight live shots
when Lantern starts its firing clock. At the end of Lantern's cycle there are
still 32 shots from the two craft. A player can also destroy a gun on the tick
it fires. The renderer, a human pilot, and a search process all need the same
answers about which shots exist.

## Decision drivers

- Preserve the meaning of existing recordings and the single-flight API.
- Let the pilot move and fire through quiet stretches and overlapping waves.
- Make checkpoint forks reproduce player damage and hostile shot order.
- Keep the same simulation runnable without a window or a Bevy app.

## Options considered

| Owner                                   | Benefit                                                   | Cost in a live stage                                                                                                     |
| --------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Each enemy owns a `Flight`              | Reuses the rehearsal unchanged                            | The host must reconcile copies of the pilot, arbitrate damage, retain dead guns for live shots, and supply time in gaps. |
| Bevy systems own all actors and shots   | Hosts can query individual entities                       | Search must reproduce world state, system ordering, and deferred removals to fork a tick.                                |
| A domain `StageRun` owns one transition | Holds one pilot and a stable birth order across all waves | Requires separating reusable emitter operations from `Flight` and checking both paths for drift.                         |

*Table 1. Where a tick and its consequences could live.*

## Proposed direction

Add `StageRun` to `nadir-danmaku`. Give it a resolved immutable plan and one
mutable field. At a boundary, accept one movement and fire order. Commit
births, movement, contacts, damage, and the next view as one transition.
Internal functions may share path, aim, timing, and swept contact arithmetic
with `Flight`. Keep the distinct input types and recording formats at their
respective ports.

Let `nadir-flight` resolve Tiled IDs, packs, and recordings. A host can call
the stage port directly or drive it through the fixed Bevy schedule. A
presenter draws a committed view. No window callback can commit a second tick.
Keep the proposed [stage document](../examples/hong-kong-rooftops.json) outside
the firing grammar.

## Known risks and limitations

A second transition can change a tie or an emission by one tick. Compare
single-actor stages with the existing engine where their rules agree. Test
suppression and finite cutoffs separately. A fork must include weapon timers,
surviving shots, and consumed markers. Position alone has already produced
[incorrect merges](../danmaku-state-graph.md).

## Outstanding decisions

- Does copying a complete stage at a search branch meet the trial budget?
  Measure the crossing before choosing a more complex storage scheme.
- Can the fixed adapter preserve every boundary and input through stalls and
  focus changes? Test the same tape under several redraw schedules.
- Do the proposed limits admit a full authored stage within the frame budget?
  Measure before promoting the example format to a stable interface.

## Architectural rationale

The same transition decides survival in a recording, a live window, and a
counterfactual search. This keeps presentation failures outside the outcome and
lets the existing single-emitter trials remain a reference through the
[proposed rollout](../live-combat-design.md#7-prove-each-addition-on-the-same-crossing).
