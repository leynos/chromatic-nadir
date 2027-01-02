# Architectural decision record (ADR) 0002: Headless flight engine

## Status

Accepted on 2027-01-02. A Rust domain owns each flight. Replay, command-line
output, and Bevy scheduling are separate adapters.

## Date

2027-01-02.

## Context and problem statement

[ADR 0001](adr-0001-shared-pattern-experiments.md) describes a shared
JavaScript field for Flight Line and the self-play studies. A Rust pilot needs
to try many continuations from the same live state. A game host needs to
advance that state on a fixed schedule and draw it later. Both need to agree
about when a gun locks on, whether a grazing shot connects, and which bullet
gets credit. Existing tapes are useful evidence only if the field, input
ordering, and path agree.

## Decision drivers

- Preserve the version 1 packs, seed pairs, and 60 Hz decisions.
- Allow a search to fork the complete state without a display or clock.
- Keep one Rust implementation of scheduling, motion, and collision.
- Keep the map viewer and the published experiments independently usable.

## Options considered

| Option                                | Simulation owner   | Cost of a new search branch          |
| ------------------------------------- | ------------------ | ------------------------------------ |
| Drive JavaScript as a child process   | External runtime   | Exchange or reconstruct live state   |
| Store each projectile in a Bevy world | Framework schedule | Reproduce world and ordering context |
| Own a flight in plain Rust            | Domain value       | Share rules and copy live state      |

_Table 1. Alternatives for native search and replay._

A child process still serves as an independent comparison. A Bevy world is
useful for coordinating input, animation, and sound, but the order in which it
visits entities should never decide which of two simultaneous shots hit.

## Decision outcome

Use the plain Rust option. [The domain](../../crates/danmaku/src/lib.rs) owns
validation, an ordered live vector, and the single-step operation. `Pilot` and
`Observer` are the two fallible ports for a bounded drive. The observer sees
immutable boundaries. The pilot supplies one input per step. An input failure
prevents the step. An observation failure preserves it. Clones share only
immutable rules and reserve their full validated shot bound. The pilot and its
own history remain the caller's responsibility.

[The pack adapter](../../crates/flight/src/pack.rs) maps named JSON records and
compiler output to the same checked rules. It owns version and name checks. The
[replay adapter](../../crates/flight/src/replay.rs)
owns tape limits. Neither wire format nor sprite lookup belongs in the domain.

[The Bevy adapter](../../crates/flight-bevy/src/lib.rs) installs one flight as
a resource. Its fixed schedule orders input, a domain step, and observation. A
future `bevy_pixels` display can read this resource. No graphics dependency
enters the domain, the command, or the fixed-step plugin.

## Goals and non-goals

Preserve the single-emitter rehearsal and make its branches usable in Rust. The
[stage policy](../danmaku-policy.md)
still owns the proposals for groups, phase transitions, scoring, and fair
deployment. No stage budgets or human difficulty judgements follow from this
decision.

## Migration plan

1. Keep the browser and the original studies on their existing field. Use
   the [shared comparison](../../tools/danmaku/native-parity.mjs) to replay the
   same deployments in both implementations on each rule change.
2. Use [the native command](../headless-engine.md) for recorded and custom
   flights. Keep projected trace data separate from resumable flight state.
3. Treat any change in aim timing, contact, or retirement as a compatibility
   decision. Preserve a failing pack, seed, input tape, and boundary before
   changing a reader, numeric operation, or format version.

## Known risks and limitations

Binary64 trigonometry can change a discrete verdict. A fixed 194° dart on Tern
with seed 232 and a muzzle 51 pixels above the pivot exposed a one-tick
retirement discrepancy at the top edge. Use the Node implementation from
[`ferrigura-jsmath`](https://docs.rs/ferrigura-jsmath/) and retain that case in
the comparison. A numerical tolerance must never excuse a difference in bullet
membership, first contact, or event order. Different targets and maths
libraries still need independent verification.

One flight has a conservative bound of 600 active shots. Many search branches
or overlapping emitters multiply memory and work. The host controls the number
of branches. Bevy hosts must also account for the plugin setting the app-wide
fixed rate.

## Architectural rationale

The same operation serves an offline pilot and a fixed game tick. Bounded state
makes copying cheap enough to try both sides of a decision without sharing a
mutable world. The [harbour search](../../crates/flight/examples/harbour.rs)
shows how to reuse a prefix and preserve gaps between safe moves.
