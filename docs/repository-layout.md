# Repository layout

This document describes the generated repository layout. It is the canonical
reference for where source code, tests, configuration, automation, and
long-lived documentation belong.

## Top-level tree

The tree below shows the generated repository structure. It is intentionally
compact and omits build output such as `target/`.

```plaintext
.
├── .agents/skills/danmaku-design/
├── .cargo/
│   └── config.toml
├── .config/
│   └── nextest.toml
├── .github/
│   ├── cv005.toml
│   ├── dependabot.yml
│   └── workflows/
│       ├── ci.yml
│       ├── coverage-backstop.yml
│       ├── coverage-main.yml
│       ├── delayed-pr-comment.yml
│       ├── dependabot-automerge.yml
│       ├── mutation-testing.yml

│       └── release.yml

├── assets/
│   ├── brand/
│   ├── combat/
│   ├── preview/
│   └── stages/
├── crates/
│   ├── danmaku/
│   ├── flight/
│   ├── flight-bevy/
│   └── preview-score/
├── docs/
│   ├── adrs/
│   ├── build-flight-line.md
│   ├── build-trailer.md
│   ├── campaign-fleet.md
│   ├── campaign-fleet.mp4
│   ├── campaign-fleet.png
│   ├── chromatic-nadir-sprites.zip
│   ├── chromatic-nadir.srt
│   ├── combat-sprites.md
│   ├── contents.md
│   ├── danmaku-graphs.md
│   ├── danmaku-language.md
│   ├── danmaku-policy.md
│   ├── developers-guide.md
│   ├── examples/
│   ├── flight-deck.jpg
│   ├── flight-preview.md
│   ├── flights/
│   ├── headless-engine.md
│   ├── live-combat-design.md
│   ├── map-capture.md
│   ├── pilbara-comparison.png
│   ├── pilbara-flight.mp4
│   ├── polonius.md

│   ├── repository-layout.md
│   ├── stage-atlas.jpg
│   ├── stage-comparison-a.png
│   ├── stage-comparison-b.png
│   ├── stage-comparison-c.png
│   ├── stage-comparison-d.png
│   ├── stage-maps.md
│   ├── stage-preview.mp4
│   ├── trailer-sound.md
│   ├── users-guide.md
│   └── ...
├── examples/danmaku-compile/
├── reference/  (selected inputs only)
├── scripts/
│   ├── build-tools-common.sh
│   ├── check-build-tools.sh
│   └── install-build-tools.sh
├── src/
│   ├── bin/map-viewer/
│   ├── lib.rs
│   └── main.rs

├── tests/
│   ├── combat_sprites.rs
│   ├── stage_maps.rs
│   ├── viewer_capture.rs
│   └── viewer_wayland.rs
├── tools/
│   ├── danmaku/
│   ├── flight-line/
│   ├── mold/
│   │   ├── SHA256SUMS
│   │   └── VERSION
│   └── trailer/
├── .yamllint-estate.yml
├── .yamllint.yml
├── AGENTS.md
├── Cargo.lock
├── Cargo.toml
├── LICENSE
├── Makefile
├── README.md
├── clippy.toml
├── codecov.yml
└── rust-toolchain.toml
```

## Path responsibilities

- `.agents/skills/danmaku-design/` holds the design instructions, maths,
  play guidance, and worked examples for authoring attacks.
- `assets/brand/` holds the shared portrait plate. `reference/` is ignored by
  default. Only named build inputs and the stage brief are tracked.
- `tools/flight-line/` contains the [site build](build-flight-line.md), fonts,
  gallery, Omake pages and tests. `tools/trailer/capture/` drives the
  [headless camera](map-capture.md) using the film timeline.
- `tools/trailer/` contains the [film compositor](build-trailer.md), paper
  layouts, pilot paths, timing, and edit tests. The finished film stays in the
  local build directory.
- `tools/trailer/sound/` uses the [arrangement and cues](trailer-sound.md)
  to mix the original score, radio takes, and effects from `assets/preview/`.
  The score carries a separately licensed SoundFont.
- `assets/combat/` holds the rehearsal strips, manifest, firing source,
  baseline pack, and selected artwork in `source/`. The `campaign/` directory
  holds the map assignments, two additional attack packs, tactics, and
  recordings. The [campaign guide](campaign-fleet.md) links the formation reel,
  contact sheet, and full-size boss designs.
- `docs/adrs/` records architectural decisions and their status.
- `docs/examples/` holds the proposed Hong Kong schedule and timing diagram.
  The [live combat design](live-combat-design.md) explains the specimen. The
  rooftop and weapon checks under `tools/danmaku/` test its assumptions
  independently of the Rust flight engine.
- `examples/danmaku-compile/` owns the development parser, diagnostics,
  compiler tests, and separate harbour exercise.
- `tests/combat_sprites.rs` checks real pixels, strips, metadata, and the
  campaign firing points throughout each animation.
- `tools/danmaku/` owns the shared field and its tests. The `trials/`
  directory holds pilots and matched experiments. The `graphs/` directory
  groups state comparison, route search, tuning, transfer, best replies, and
  replay by experiment. Keep evidence next to the runner that produced it.
- `.cargo/config.toml`: Configures Cargo defaults for local development,
  including the Linux linker and the thread development flag.

- `.config/nextest.toml`: Bounds test runs with per-test and whole-run timeouts
  and serializes compiler-spawning tests in a `nested-cargo` group.
- `.github/cv005.toml`: Selects the workflows and output policy for the shared
  CV-005 contract checker.
- `.github/dependabot.yml`: Configures grouped dependency updates, cooldowns,
  and `rust-toolchain` tracking.
- `.github/workflows/ci.yml`: Runs the generated project's continuous
  integration checks.
- `.github/workflows/coverage-backstop.yml`: Dispatches the coverage publisher
  daily, so a merge that fires no push event still reaches the ratchet baseline.
- `.github/workflows/coverage-main.yml`: Publishes main-branch coverage through
  the shared coverage workflow. It runs on push to `main` and on dispatch; the
  shared publisher contract permits no other trigger.
- `.github/workflows/delayed-pr-comment.yml`: Posts a requested comment after a
  validated delay, through the shared reusable workflow.
- `.github/workflows/dependabot-automerge.yml`: Delegates Dependabot pull
  requests to the shared automerge workflow with least-privilege permissions.
- `.github/workflows/mutation-testing.yml`: Runs scheduled mutation testing
  through the shared `mutation-cargo` reusable workflow.

- `.github/workflows/release.yml`: Builds and publishes binary release
  artefacts for the application flavour, with a dry-run dispatch.

- `crates/danmaku/` owns the simulation, schedule bounds, and the pilot and
  observer ports. See the [engine guide](headless-engine.md).
- `crates/flight/` owns the pack format, recordings, `danmaku` executable,
  and a [harbour search](../crates/flight/examples/harbour.rs).
- `crates/flight-bevy/` hosts the domain in a fixed Bevy schedule. It can
  run without graphics or the command-line adapter.
- `crates/preview-score/` plays the embedded SoundFont and sequence through
  RustySynth. Only the film build consumes its audio stream.
- `docs/`: Holds long-lived reference documentation, guides, style rules, and
  design material.
- `docs/contents.md`: Indexes the documentation set and should be updated when
  documentation files are added, renamed, or removed.
- `docs/users-guide.md`: Explains how to use the generated project and its
  public build and test commands.
- `docs/developers-guide.md`: Explains the contributor workflow and local
  tooling used to work on the generated project.

- `docs/polonius.md`: Records the Polonius toolchain contract, borrow-centric
  design guidance, and audited borrow-checker classifications.

- `docs/repository-layout.md`: Documents the repository tree and path
  responsibilities.

- `src/lib.rs`: Contains library support for application logic and doctested
  examples.
- `src/main.rs`: Contains the application entrypoint and top-level executable
  wiring.

- `scripts/`: Holds the build-tool installer and the read-only checker shared
  by the Make targets.
- `tests/`: Holds integration and behavioural tests that exercise public
  behaviour.
- `tests/stage_maps.rs` checks the published Tiled assets and their flight
  plans.
- `tools/mold/`: Pins the `mold` release version and the checksums the
  installer verifies.
- `.yamllint.yml`: Extends the shared estate configuration with local ignores
  only.
- `.yamllint-estate.yml`: Shared strict yamllint base, copied from the estate
  and not edited locally.
- `AGENTS.md`: Provides repository-specific working instructions for agents and
  contributors.
- `Cargo.toml`: Defines package metadata, dependencies, lint policy, and Cargo
  configuration.
- `LICENSE`: Records the project licence text.
- `Makefile`: Provides the public build, lint, test, coverage, and
  documentation validation commands.
- `README.md`: Introduces the project and gives the shortest useful
  getting-started path.
- `clippy.toml`: Configures Clippy lint behaviour that is not expressed
  directly in `Cargo.toml`.
- `codecov.yml`: Configures coverage reporting behaviour.
- `rust-toolchain.toml`: Pins the Rust toolchain channel and required
  components.

## Ownership boundaries

- Keep the shared game and film combat strips, compiled packs, and input
  recordings in `assets/combat/`. The [Flight Line guide](combat-sprites.md)
  links the standalone sprite archive. The [graph guide](danmaku-graphs.md)
  links the self-play experiments. Build the site under `target/flight-line/`.
  Keep hosting metadata and publishing credentials outside the game checkout.
- Keep the film's rescue aircraft, earlier aircraft studies, Sculta
  prototypes, original score, and SoundFont licence in `assets/preview/`. The
  [flight guide](flight-preview.md) and captions sit in `docs/`. Render private
  copies in `target/trailer/`. The viewer has no dependency on these files.
- Keep Tiled maps and tilesets in `assets/stages/`. The `masks/` directory
  holds terrain stencils, `motion/` holds sprite strips and flow fields, and
  `models/` holds art prompts, materials, prototypes, and the lossless artwork
  for all 13 routes. See [stage maps](stage-maps.md) for the layer contract.
- Keep full flights in `docs/flights/` by stage number. The original Pilbara
  recording remains at `docs/pilbara-flight.mp4`. The atlas, preview, and
  comparison sheets sit beside the stage guide in `docs/`.
- Keep source and black-box integration tests in each package's `src/`
  and `tests/` directories. Add a host alongside the domain in `crates/` when a
  new adapter requires independent dependencies. Keep the map viewer and the
  development compiler in the root package.
- Keep reusable documentation under `docs/`. Update `docs/contents.md` whenever
  a documentation file is added, renamed, or removed.
- Keep build and validation entrypoints in `Makefile`; prefer adding or
  extending a Make target over documenting an ad hoc command.
- Keep continuous integration workflow changes under `.github/workflows/` and
  dependency-update policy under `.github/dependabot.yml`.
- Do not commit generated build output such as `target/`, coverage artefacts,
  or local editor state.

## Updating this document

Update this document when the repository gains a new top-level directory, a new
long-lived documentation category, a new workflow file, or a changed ownership
boundary that would otherwise make the tree misleading.
