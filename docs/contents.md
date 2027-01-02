# Documentation contents

[Documentation contents](contents.md) is the index for the generated project's
documentation set.

## Project guides

- [Campaign fleet](campaign-fleet.md) pairs each stage with its boss and
  escorts, with a short reel and a flight link for each encounter.
- [Flight Line](combat-sprites.md) opens the interactive showcase, the offline
  sprite pack, and the guide to drawing the 56 sheets.
- [Build Flight Line](build-flight-line.md) reproduces the showcase and
  concept art gallery from local sources.
- [Capture maps](map-capture.md) exports specified camera poses and ticks
  from the viewer without a display.
- [Rebuild the soundtrack](trailer-sound.md) renders the original score,
  dialogue, and effects and checks the English subtitles.
- [Build the trailer](build-trailer.md) renders individual shots or the full
  film from the artwork, pilot profiles, and camera tracks.
- [Flight preview](flight-preview.md) links to the build, pilot profiles,
  campaign animation, and original score.
- [Stage maps](stage-maps.md) links to the flights, comparisons, and source
  artwork and explains how to edit the layers.
- [User guide](users-guide.md) explains how to use the generated project and
  its public build and test commands.
- [Developer guide](developers-guide.md) explains the local workflow and
  implementation tooling for contributors.
- [Repository layout](repository-layout.md) explains the generated project's
  top-level files, directories, and ownership boundaries.
- [Documentation style guide](documentation-style-guide.md) defines the
  spelling, structure, Markdown, Architecture Decision Record (ADR), Request
  for Comments (RFC), and roadmap conventions used by this documentation set.
- [Polonius borrow-checker policy](polonius.md) records the nightly compiler
  contract, borrow-centric design rules, and audit tags used by this project.

## Designing and checking enemy fire

- [Pattern design skill](../.agents/skills/danmaku-design/SKILL.md) gives an
  agent worked examples of movement, emitter maths, and difficulty review.
- [Game policy](danmaku-policy.md) proposes encounters for each stage and
  works through a Hong Kong crossing with two successful routes.
- [Firing language](danmaku-language.md) defines the grammar, compiler,
  firing clock, and limits of the executable prototype.
- [Headless flight engine](headless-engine.md) runs a recording, compares
  decisions, and explains how to connect a Rust pilot or a Bevy host.
- [Live combat design](live-combat-design.md) proposes a stage clock, pilot
  weapons, and a live renderer. The [Hong Kong example][rooftops] joins two
  escorts to a boss and includes two reproducible dodges.
- [Shared stage clock proposal](adrs/adr-0003-shared-stage-clock.md) compares
  the choices for owning a multi-enemy encounter.
- [Headless engine decision](adrs/adr-0002-headless-flight-engine.md)
  records why the domain owns each tick and its adapters own scheduling and
  input.
- [Shared pattern experiments](adrs/adr-0001-shared-pattern-experiments.md)
  records the proposed decision to share one rehearsal field.
- [Paired pilot evaluation](danmaku-evaluation.md) compares nine attacks,
  eight pilots, and two speed settings. Start here to reproduce a single hit.
- [Graph exploration](danmaku-graphs.md) compares the tuning methods and
  brings together the
  [state](danmaku-state-graph.md), [route search](danmaku-route-search.md), [transfer](danmaku-transfer.md),
  and [best reply](danmaku-responses.md) studies.

[rooftops]: live-combat-design.md#1-play-the-last-rooftops-in-hong-kong

## Rust reference material

- [Reliable testing in Rust via dependency injection](reliable-testing-in-rust-via-dependency-injection.md)
  explains how to keep tests deterministic by injecting environment, clock,
  filesystem, and other external dependencies.
- [Rust doctest Don't Repeat Yourself guide](rust-doctest-dry-guide.md)
  explains how to write maintainable, executable Rust documentation examples.
- [Rust testing with `rstest` fixtures](rust-testing-with-rstest-fixtures.md)
  explains fixture-based, parameterized, and asynchronous testing with `rstest`.

## Engineering practice

- [Complexity antipatterns and refactoring strategies](complexity-antipatterns-and-refactoring-strategies.md)
  explains cognitive complexity, the bumpy-road antipattern, and refactoring
  approaches for maintainable code.
- [Scripting standards](scripting-standards.md) explains the preferred Python
  scripting stack, command execution patterns, and test expectations for helper
  scripts.
