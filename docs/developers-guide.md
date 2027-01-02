# Developer Guide

This guide explains the contributor workflow for the generated project.

## Stage viewer

The `map-viewer` binary owns the [stage format](stage-maps.md). Its private
`stage` module resolves tile IDs into atlas offsets. The window adapter owns
the clock and passes a fixed RGBA buffer to `pixels`. Run
`cargo test --bin map-viewer --test stage_maps` to check the renderer and the
shipped maps without a display.

`Stage::draw` draws terrain, applies `stage::surface`, paints ground objects,
copies opaque crossings, then paints deck objects. Both object passes use the
same `motion::View` for camera position and time. Keep effects deterministic at
a fixed tick so that pausing and panning preserve overlapping pixels. Surface
lookups use the terrain tile ID for both colour and stencil. A displaced sample
can reach a neighbouring tile outside the camera. Keep the source and target on
the same stencil value. For instance, the Hong Kong water pass reads a
neighbouring reflection but must never pick up the ferry hull. The viewer embeds
`flow.raw` and `crests.raw` at compile time. It reads each stage's artwork and
stencil from disk on selection.

The `motion` module owns the per-stage sprite cache. A track resolves the pose
from elapsed time or the direction of the current path segment.
`motion::sprite` clips the selected frame in display coordinates before
sampling its source pixels. Keep new moving props in the Tiled layer and reuse
frame strips across tracks. Use the surface pass for changes to the terrain
itself. When a moving object passes under a structure, keep its entire path
covered until the trailing edge and shadow are out of sight. The Pilbara tests
follow the fans with the camera and compare the empty tunnel with frames from
the locomotive, first wagon, and last wagon.

For a sight line through a busy scene, compare the same tick with one Tiled
object hidden. The
[traffic tests](../src/bin/map-viewer/stage/tests/traffic.rs) use the object's
ID to remove it from the motion pass while keeping every other actor in order.
Check the exposed hull and a nearby protected edge in the same frame. For
example, a whole foreground tile can hide both the bow and a patch of water
under an arch. Check the loop boundary separately, when the crossing needs to
cover the entire boat and its wake.

On Linux, `winit` builds with Wayland support and the X11 backend disabled.
Mesa's Vulkan device selector can still probe X11 during adapter discovery. At
startup the viewer checks `DISPLAY` with `mockable::Env`. If present, it
executes `/proc/self/exe` once with that variable removed. This preserves the
process ID, arguments and Wayland connection settings. The parent shell and
other applications keep their environment.

The viewer uses logical keys from the compositor's keyboard layout. It requests
a frame callback before presenting and changes the title only when selecting a
stage. When `/mnt/wslg/versions.txt` exists, the window opens without
client-side decorations. Keeping the playfield on one surface avoids the
shared-memory pool changes associated with
[Weston crashes under WSLg](https://github.com/microsoft/wslg/issues/1386).

Run `cargo test --test viewer_wayland` on Linux to check that a session with
only `DISPLAY` cannot select XWayland. For a live check, build with
`cargo build --release --bin map-viewer` and run the following command in a
Wayland session.

```sh
WAYLAND_DEBUG=client target/release/map-viewer
```

The protocol trace should show an `xdg_toplevel`, keyboard events and
continuing surface commits after pressing Right. On WSLg only the playfield
should receive window buffers. Press Escape to exit. When both display servers
are available, `strace -f -e connect target/release/map-viewer` should show a
Wayland connection and no X11 socket connections.

## Render a stage without a window

Use [map capture](map-capture.md) to export scenery. The CLI parses each
bounded track and delegates drawing to the same viewer code that handles a
desktop redraw. The [Flight Line build](build-flight-line.md) joins overlapping
captures and checks their shared columns. The film driver checks shared rows on
the taller view. Keep both operations outside the interactive event loop. Use
`node --test tools/trailer/capture/*.test.cjs` for the camera paths and write
failures. The site guide covers the separate browser tests.

The [Omake page](../tools/flight-line/omake/index.html) pairs each painting
with the matching campaign field. Keep the explicit illustration order in
[the builder](../tools/flight-line/omake/build.mjs). The early paintings of
Kuala Lumpur and Ho Chi Minh City have the opposite numbers to the maps. Each
[caption](../tools/flight-line/omake/plates.mjs) sets a starting position as a
percentage from launch to finale.

## Build the site and film

Run `make flight-line` for the [gallery](build-flight-line.md) and, after its
separate npm installation, `make trailer` for the [film](build-trailer.md).
Both use the pinned toolchain and locked release builds. They take
`RELEASE_CARGO` as an executable path and `RELEASE_RUST_FLAGS` as their complete
`RUSTFLAGS`. As for `make release`, this leaves the compiler's default backend
and linker in place unless overridden. The development thread and linker flags
stay out of both builds. Running the Bash scripts directly uses `CARGO` or
`cargo` and inherits the caller's flags.

The compositor uses the [timeline](../tools/trailer/timeline.cjs) for cut
boundaries and camera selection. Keep the planned flights and the edit's
effects separate from the playable simulation. Use
`npm test --prefix tools/trailer` for the camera, edit, and audio contracts.
Both build targets write local files under `target/`. Neither deploys or
uploads them.

## Rebuild the film sound

Use the [soundtrack guide](trailer-sound.md) to rebuild the mix. The workspace
binary `nadir-preview-score` reads the trusted, embedded-bank score from
standard input and sends raw stereo samples to standard output. Keep synthesis
out of the viewer and simulation. The Node.js mixer owns cue timing. Bash runs
the release player, checks the arrangement and captions, and replaces the mix
only after FFprobe confirms the sample count and format. Keep the
[SoundFont licence](../assets/preview/MuseScore-General-Licence.txt) beside the
score when redistributing the bank.

## Work on the headless flight engine

The [engine guide](headless-engine.md) describes the workspace and its
[architecture decision](adrs/adr-0002-headless-flight-engine.md). The three
flight packages, the preview score player, and the original application are
default workspace members. Use `-p` for a focused build. The original
`cargo run` default and the `map-viewer` command still work.

```sh
cargo test --locked -p nadir-danmaku -p nadir-flight -p nadir-flight-bevy
cargo run --locked -p nadir-flight --example harbour
cargo tree --locked -p nadir-flight --edges normal
cargo tree --locked -p nadir-flight-bevy --edges normal
```

Keep the rule validator and simulation in `nadir-danmaku`. Reuse `Input`,
`Flight::step`, `drive`, and the `Pilot` and `Observer` ports in every Rust
host. Keep files, clocks, serialization, names, and asset selection outside
this crate. The command and the compiler share `nadir-flight::pack`. Use
`Replay::read` for bounded standard input and `Pack::select` for an existing
wire document. Check a selected deployment before running many branches, then
clone the flight at the decision boundary.

Only `nadir-flight-bevy` needs Bevy. Its normal dependencies use the 0.19 app,
entity component system, and time crates with standard library support. It has
no rendering plugin. Install a window or pixel renderer separately in a host
that needs one. Keep host input and observation systems in the ordered fixed
sets. A display frame can span several ticks.

## Check the proposed stage design

Use the [Hong Kong crossing](live-combat-design.md) to compare stage timing and
weapon assumptions. Run `make test-danmaku` to include the checks with the
existing trials. The [specimen](examples/hong-kong-rooftops.json) is design
data. The Rust command continues to accept single-flight recordings. Keep the
[stage decision](adrs/adr-0003-shared-stage-clock.md) proposed until a shared
transition has been tested across the planned hosts.

## Author and evaluate a rehearsal

Start with the [pattern policy](danmaku-policy.md) and the repository
[danmaku-design skill](../.agents/skills/danmaku-design/SKILL.md). Use
`$danmaku-design` in a supporting agent or follow its workshop directly. The
[firing language](danmaku-language.md) and
[proposed decision](adrs/adr-0001-shared-pattern-experiments.md) describe the
boundary between authors, the development compiler, the field, and consumers.

Run the following checks from the checkout root. The first one verifies that
the ordered source regenerates the exact compiled rehearsal pack. Use Bash with
pipeline failure propagation to catch a failed producer.

```sh
set -eo pipefail
pack=assets/combat/patterns
cargo run --locked --quiet --example danmaku-compile < "$pack.dmk" | cmp - "$pack.json"
make test-danmaku
make replay-danmaku
```

The two Make targets use the Node.js standard library. The recorded evidence
includes source digests and the runtime version. Use 26.13.0 for byte
comparisons. The test target uses `unzip` to check the downloadable archive
against the sheets, scripts, field, and fresh demonstration tapes. It uses
`cmp` for the recorded evidence. It runs the Rust compiler example, combat
tests, engine crates, and harbour example under the pinned toolchain, with the
same inherited flags, development threads, default code generation backend, and
Linux linker as `make test`. It builds the locked `danmaku` binary before
[comparing traces](headless-engine.md#check-replay-agreement). No test process
needs to start Cargo. The replay target needs no compiler. It replaces
`target/scarab.html` only after a successful export. Neither target changes the
viewer build, the default test lane, or the deployed site.

Keep inputs to `tools/danmaku/field.mjs` at the
[trusted compiler boundary](danmaku-language.md#check-the-integration-boundary).
The browser and test pilots supply one digital input per tick. The field owns
emission, motion, and swept contact. Trial code owns the observation window,
decision costs, and evidence. The replay page uses rounded snapshots only for
drawing. Reproduce the nine baseline recordings with the first command below.
The second reproduces the 33 campaign recordings with the same delayed pilot.

```sh
set -eo pipefail
node tools/danmaku/trials/run.mjs watch | cmp - assets/combat/watch.json
node tools/danmaku/record-campaign.mjs | cmp - assets/combat/campaign/watch.json
```

The [campaign roster](campaign-fleet.md) associates the original script ID with
the artwork and recording. Keep this lookup outside the simulation. Gallery,
recorder, and test code call `flightPattern(script, tactics)` from
`tools/danmaku/campaign.mjs` to reuse a supported movement path. For example,
Pipit gets `id: 'tern'` and `sprite: 'pipit'` with its own rules. The nine
baseline scripts pass through unchanged. The field still rejects unknown
movement IDs. Use the adapter only with compiled scripts and the checked
tactics table.

`make test-danmaku` compiles both campaign sources with the same locked
compiler example and checks their JSON byte for byte. It verifies the stage
assignments, weapon offsets, cue windows, and replays. An attack may coincide
with any animation frame, so keep the pixel at each muzzle fully opaque in
every cel. Test clips on both mirrored starts before replacing any file in the
offline archive.

For a changed hypothesis keep the frozen sources and evidence available.
Version the [paired experiment](danmaku-evaluation.md) or
[graph experiment](danmaku-graphs.md), record fresh disjoint starts, and lock
discovery choices before opening the new comparison. A changed digest calls for
investigation. Replacing it alone loses the link to the recorded pilot inputs.
The separate Hong Kong fixture can exercise new ideas without altering the
released set.

## Local Workflow

Use `make all` as the public entrypoint for formatting, linting, tests, and
workflow contracts. `make lint` runs the strict YAML gate, actionlint with
shellcheck over rendered workflows, shellcheck over tracked scripts, rustdoc,
Clippy, and Whitaker. `make lint-yaml` checks every tracked YAML file with
strict yamllint, `make lint-actions` lints rendered GitHub Actions workflows,
and `make lint-shell` checks the scripts under `scripts/`. `make test` prefers
`cargo nextest run` and falls back to `cargo test` when cargo-nextest is not
available. `.config/nextest.toml` bounds every run with a slow-test and global
timeout and serializes compiler-spawning tests in a `nested-cargo` group.
`make test-ui` runs compile-time contract targets named `tests/compile_*.rs`
and reports an intentional no-op when the project has none; `make all` includes
the lane. It depends on `make test-ui-warmup`, which runs the same targets once
without a time limit. Their nested builds fill a target directory of their own
only when a test runs, so this keeps a cold build out of the timed run. The
default run excludes those targets when they exist, because each one builds a
nested Cargo project that only the UI lane should run; nextest rejects a filter
that names no binary, so the exclusion is added only when a target is
discovered. Without nextest, `cargo test` cannot express the filter, so
`make test` and `make coverage` run the compile-time targets as ordinary tests.
With nextest, `make coverage` passes the same filter to
`cargo llvm-cov nextest`. The shared CI coverage action accepts no test filter,
so its caller runs the UI lane first and then has
`scripts/exclude-ui-targets.sh` add the same filter to the project's nextest
profile before the instrumented run; those nested Cargo builds contribute no
coverage and would bypass the serialized group. The targets stay in the crate,
so an explicit `[[test]]` declaration keeps pointing at an existing file.
`make check-fmt` verifies Rust formatting with `cargo fmt --all -- --check` and
Markdown formatting with the following command.

```sh
mdtablefix --check --git --include-untracked --wrap --renumber --breaks --ellipsis --fences
```

`make fmt` applies the same selection in place and formats Rust sources with
nightly `rustfmt`. The Markdown selection is Git-aware, so ignored files stay
untouched and untracked non-ignored files are formatted. `make typecheck`
type-checks without building via `cargo check`. `make audit` derives the Rust
workspace root with `cargo metadata`, logs workspace member manifests, and runs
`cargo audit` once from the workspace root. PR CI skips `make audit` and the
audit-only setup when `github.actor` is `dependabot[bot]`; that keeps
whole-lockfile advisories from blocking unrelated Dependabot PRs while human
PRs retain the audit gate. The compensating control is
`.github/workflows/audit.yml`, which runs weekly and can also be triggered
manually. `make coverage` uses `cargo llvm-cov` with `lld`.

A scheduled `.github/workflows/mutation-testing.yml` workflow also runs
`cargo-mutants` via the shared reusable workflow, daily and on manual dispatch.
It is informational and does not gate pull requests. Dependabot keeps its
pinned reusable-workflow SHA current. See the user guide's "Scheduled Mutation
Testing" section for behaviour, and promote surviving mutants into new tests.

## Comments, issue tracking, and lint exceptions

Use actionable markers such as `TODO(#<local-issue>)` and
`FIXME(#<local-issue>)` only for outstanding work. Reuse an open issue in the
generated project's own tracker. If the blocker is external, the local issue
must link upstream, explain its impact and affected versions, and record the
conditions for retiring the workaround.

Review outstanding markers when changing the affected code or upgrading
dependencies. An upstream fix being merged, released, and usable within the
supported dependency and toolchain ranges are distinct events. Retain the local
issue while the workaround is still necessary, even if upstream has closed its
issue. Remove obsolete markers once the corresponding work has landed; if the
local issue is closed or superseded but the work remains, reconcile the tracker.

For Rust lints, first address the cause. Prefer an item-scoped
`#[expect(lint, reason = "...")]` with a specific justification. An
intentional, enduring exception needs a reason, not a `TODO` or `FIXME`. A
temporary exception must also reference an open local issue in its reason. Use
`#[allow(lint, reason = "...")]` only when a verified macro or toolchain
limitation prevents an expectation; keep it narrowly scoped. Do not relax
correctness or safety checks merely to pass a gate.

Retain required module and public API documentation, safety justifications, and
irreducible design rationale. Deleting a compensatory comment does not resolve
the implementation deficiency it describes.

## Tooling

### Polonius borrow checker

This project relies on the Polonius alpha analysis, which is the default on the
dated nightly pinned in `rust-toolchain.toml` (2026-08-06 or later), so no
compiler flag is involved. An overridden `RUSTFLAGS` keeps the default unless
it explicitly selects another checker, such as `-Zpolonius=off`. See
[the Polonius policy](polonius.md) for the borrow-centric API and audit-tag
conventions.

Generated CI and coverage workflows pass `-D warnings` through the shared
`setup-rust` action's `rustflags` input in every configuration, and coverage
overrides repeat it alongside their `lld` linker flag. The application release
workflow selects the same dated nightly as development, so tagged source that
needs the borrow-checker analysis releases unchanged; the nightly development
flags are still cleared. Library renders do not include `release.yml`. The
pinned revision must expose the `rustflags` input; contract tests assert these
inputs and combined flags.

Development builds use the platform LLVM backend. On Linux targets,
`.cargo/config.toml` configures clang to link with `mold` so debug builds link
quickly. Coverage generation uses `lld` because LLVM coverage tooling expects
LLVM-compatible linker behaviour.

### Build tools and effective flags

`make check-rust-toolchain` verifies the pinned toolchain and its required
components without installing anything. `make install-build-tools` installs the
pinned `mold` release, verified against `tools/mold/SHA256SUMS`, and the pinned
nightly toolchain. `make check-build-tools` and `make check-coverage-tools` are
read-only: they report missing tools and never install. Both install targets
require `rustup`; `make install-build-tools` also needs `curl`, `tar`, and
`sha256sum` on Linux, where it downloads and verifies the pinned `mold` archive.

The development flags live in two places. `.cargo/config.toml` supplies
`-Zthreads=8` to bare Cargo commands, and the Makefile composes the same values
into `DEV_RUST_FLAGS` for its recipes. Cargo selects one `rustflags` source
rather than merging them, so the Linux `cfg` table repeats every flag as well
as the `mold` link argument, and an assigned `RUSTFLAGS` environment variable
replaces all of them. Coverage, Whitaker, and release therefore use their own
composed routes and omit the threading default. The release route clears
`RUSTFLAGS`: a project that enables the borrow-checker analysis releases on its
dated nightly, and every other project uses stable Cargo, which cannot parse
nightly-only flags.

Rendered CI installs `rust-analyzer` with `rustup component add rust-analyzer`
after the toolchain is available, so editors and agents use the same pinned
compiler as the build.

### Workflow contracts

`make test-workflow-contracts` runs the pinned shared CV-005 checker over the
repository. The selection and output policy live in `.github/cv005.toml`, which
Copier renders from the repository answer. The checker runs through
`uv tool run` from the shared-actions revision pinned in the Makefile, so do
not copy the rules into this repository. `make all` includes the target; run it
directly after changing a workflow.

Rendered `ci.yml` declares a workflow-level concurrency group keyed on the
workflow and the pull-request number, falling back to the run ID, with
`cancel-in-progress` bound to the pull-request event. Keep the group and the
cancellation condition intact when editing the workflow: superseded
pull-request runs are cancelled, while a dispatch is never cancelled while it
runs. Each dispatch has a group of its own, so a newer dispatch never replaces
an older pending one. `actionlint` and the workflow contracts cover the shape;
no test pins the block's text.

Install `clang`, `lld`, `mold`, `python3`, and `cargo-audit` before running the
full generated workflow locally on Linux.

## Release workflow

Application projects render `.github/workflows/release.yml`. A tag push matching
`v*.*.*` publishes that tag. A manual dispatch builds every matrix leg and
uploads its artefacts but creates no release by default: set the boolean
`dry-run` input to `false` on a tag ref to publish, so a branch dispatch can
never publish even when it asks to. The release job carries that guard
explicitly rather than relying on the trigger alone.

The matrix keeps `fail-fast` disabled so one broken leg does not hide whether
the others build. Linux, Windows, and FreeBSD targets build inside `cross`;
both macOS targets build natively with `cargo` on `macos-15-intel` and
`macos-latest`, because `cross` has no Apple image. Every leg clears the
nightly development flags, and every cross-built Linux leg overrides the
development `clang` configuration: the container has gcc and no clang. The
x86_64 leg links with `cc`, while `aarch64-*` legs use the image's
target-prefixed `aarch64-linux-gnu-gcc` driver, so the override is written per
matrix target because its variable name carries the target. The toolchain
follows the project's borrow-checker mode: a project that enables the analysis
releases on the dated nightly that `rust-toolchain.toml` pins, while every
other project releases on stable with an empty `RUSTFLAGS`. Each artefact gets a
`shasum -a 256` checksum file beside the binary.

## Spelling policy

Markdown uses en-GB-oxendict spelling enforced by the shared
`typos-config-builder` gate. Run `make spelling`.

`typos.toml` is generated output. The gate regenerates it on every run from the
live shared estate dictionary and the `typos.local.toml` overlay, so a word
added to the shared dictionary needs no change here. Because the dictionary is
live, `typos.toml` must never be drift checked in continuous integration. Add
narrow repository-specific identifier, API, proper-name, or fixture exceptions
to `typos.local.toml`; hand-editing `typos.toml` is not supported and any edits
are overwritten on the next run.

### Security audit ignores

Security audit jobs may set `CARGO_AUDIT_IGNORES` for narrowly scoped RustSec
advisories that affect unused or tooling-only dependency paths. Keep each
ignore tied to a documented runtime impact analysis, and remove it when the
affected dependency leaves the graph or the project starts using the advised
runtime path.

## Workflow pins and Dependabot

Dependabot owns the upgrade of GitHub Actions and reusable workflows, including
calls into `leynos/shared-actions`. The generated policy groups shared-action
callers into one pull request and routine GitHub Action minor and patch updates
into another; Cargo minor and patch updates share a pull request, and the pinned
`rust-toolchain` file is tracked as its own ecosystem, checked weekly on
Thursday at 09:00 UTC with no cooldown. Fresh action and Cargo releases cool
down for seven days, and Cargo major updates for fourteen, so a withdrawn or
broken release is not adopted immediately.

Generated projects also render two pull-request automation callers.
`.github/workflows/dependabot-automerge.yml` delegates to the shared
`dependabot-automerge` reusable workflow, passes only the permissions that
workflow needs, and runs for `dependabot[bot]` or an explicit dispatch.
`.github/workflows/delayed-pr-comment.yml` calls the shared reusable delayed
comment workflow, which validates the numeric dispatch inputs and passes every
input to the shell only through the environment. Both call pinned full commit
SHAs.

Contract tests that assert a caller's exact commit SHA create a lockstep
dependency: every time Dependabot opens a bump PR, the test fails until a human
edits the pinned constant to match. That defeats the purpose of automated
dependency updates and turns a routine bump into a manual chore.

Generated projects keep their `setup-rust` pins in CI, coverage-main, and audit
together at one shared full commit SHA. Application projects also include the
release workflow in that set; library projects do not render the release
workflow. Tests check that the references are consistently full-SHA-pinned
without asserting a literal SHA, leaving routine pin bumps to Dependabot.

The narrow `RUSTFLAGS_PASSTHROUGH_REVISION` exception applies only while no
independent capability probe can establish that the shared `setup-rust` action
accepts the required `rustflags` input. In that case, assert the first revision
that provides the capability and document this boundary beside the test. Remove
the literal revision assertion once an independent capability probe is
available.

Contract tests may still verify the *shape* of a reusable-workflow caller. They
must not verify the specific SHA value.

- Do assert the workflow references the correct reusable workflow path.
- Do assert the ref is pinned to a full 40-character commit SHA, not a
  mutable branch such as `main` or `rolling`.
- Do assert the expected `on:` triggers, least-privilege `permissions:`, and
  the inputs the caller relies on.
- Do not hard-code the current SHA value as an expected string. Match it with
  a pattern instead.
- Do not fail a test purely because Dependabot bumped the pinned SHA.

```python
import re

SHA_RE = re.compile(r"^[0-9a-f]{40}$")

def test_uses_pinned_full_sha(caller_step):
    ref = caller_step["uses"].split("@")[-1]
    assert SHA_RE.match(ref), f"expected a 40-hex commit SHA, got {ref!r}"
```

If a workflow's behaviour genuinely depends on a feature only present from a
particular commit onwards, express that as a comment or a changelog note, not
as a test assertion on the SHA string. The sole exception is the
`RUSTFLAGS_PASSTHROUGH_REVISION` boundary above: until an independent probe can
confirm that `setup-rust` supports `rustflags`, document and assert the first
capable revision. Remove that literal revision assertion once the probe exists.
