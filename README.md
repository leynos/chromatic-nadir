# Chromatic Nadir

Run `cargo run --release --bin map-viewer` to explore thirteen animated
[stage maps](docs/stage-maps.md). Press Space to scroll, use the arrow keys to
pan, and press Page Down to switch stages. See the
[controls](docs/users-guide.md#explore-the-stages) or watch the
[motion preview](docs/stage-preview.mp4).

[Build the pixel art trailer](docs/build-trailer.md) or browse the
[flight log and captions](docs/flight-preview.md).

[Watch the campaign reel](docs/campaign-fleet.mp4) to see the
[13 stage bosses and 20 shared enemies](docs/campaign-fleet.md). Open
[Flight Line](docs/combat-sprites.md) to try an attack or download the animated
fighters, enemies, and bullet sheets.
[Build the site](docs/build-flight-line.md) or explore the
[early concept art](https://chromatic-nadir-flight-line.leynos.chatgpt.site/omake/).

Run `cargo run --locked -p nadir-flight --bin danmaku -- watch moongate` to
replay Hong Kong's boss in the [headless Rust engine](docs/headless-engine.md).
The command prints a flight summary. Add `--trace` to inspect each tick. The
[live combat proposal](docs/live-combat-design.md) works through two
overlapping attacks, the three pilot weapons, and a 480 × 640 flight view.

[Design a wave](docs/danmaku-policy.md), try the
[pattern compiler](docs/danmaku-language.md), or run `make replay-danmaku` and
open `target/scarab.html` to see why two dodges that reach the same place can
have [different outcomes](docs/danmaku-graphs.md).

This is a generated project using [Copier](https://copier.readthedocs.io/).

This project relies on the Polonius alpha borrow checker, the default on the
dated nightly pinned in `rust-toolchain.toml`. See
[the Polonius policy](docs/polonius.md) for the compiler and API contract.

## Documentation

- [Documentation contents](docs/contents.md)
- [User guide](docs/users-guide.md)
- [Developer guide](docs/developers-guide.md)
