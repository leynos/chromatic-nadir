# Build Flight Line locally

Build the [interactive showcase](combat-sprites.md) from this checkout to try a
changed sprite, inspect a map in flight, or compare early concept art with the
finished stages. The resulting directory includes the campaign film, sprite
download, flight controls, and both Scarab experiments.

After preparing the tools below, `make flight-line` rebuilds the viewer and
site together. The generated files stay under `target/flight-line/`.

## Prepare the tools

Use the [project toolchain](developers-guide.md), Node.js 22 or later, and
ImageMagick 7 with WebP support. The site uses the Node standard library and
local fonts. It needs no package installation or account. Python 3 can serve
the finished site.

With the pinned Rust toolchain installed, run `cargo fetch --locked` once while
connected. For an offline build, keep the Cargo cache and run these commands
from the repository root.

```sh
cargo build --locked --offline --release --bin map-viewer
node tools/flight-line/build.mjs
node --test tools/flight-line/build.test.mjs
python3 -m http.server --bind 127.0.0.1 --directory target/flight-line 8080
```

The Cargo command uses the project's usual nightly flags and LLVM code
generation. On Linux it links through Clang and mold. The capture command runs
without a display. Rebuild the viewer after changing the renderer or its
embedded motion data. For artwork and page changes, rerun the two Node
commands. The builder replaces `target/flight-line/` after assembling the site,
so keep edits in the source tree.

Open [the hangar](http://127.0.0.1:8080/) while the server runs. Try
[Moon Gate](http://127.0.0.1:8080/#flight/moongate/miki/06), compare the
[two Scarab timings](http://127.0.0.1:8080/scarab/#timing), or choose
[Omake](http://127.0.0.1:8080/omake/) for the concept gallery. The browser
loads scripts and flight data over local HTTP. For a catalogue that opens
directly from disk, extract the [sprite pack](chromatic-nadir-sprites.zip) and
open its `index.html`.

## Follow a change through the build

- [The builder](../tools/flight-line/build.mjs) copies the
  [browser sources](../tools/flight-line/web/), the
  [pilot portraits](../assets/brand/README.md), four design kit marks, and the
  [local fonts and licences](../tools/flight-line/fonts/).
- The [combat manifest](../assets/combat/manifest.json) selects the sprite
  sheets and boss artwork. The site uses the compiled attacks, tactics, and
  recordings alongside the same [flight engine](../tools/danmaku/field.mjs) as
  the JavaScript trials. The [replay exporter][replay] generates the Scarab
  comparison. The [film](campaign-fleet.mp4) and sprite pack are release files.
  Run `node --test tools/danmaku/pack.test.mjs` with `unzip` installed to check
  that the download still matches the game.
- [The scenery generator](../tools/flight-line/fields.mjs) captures pairs of
  480 × 640 views at tick 190, with their left edges at 0 and 288. It checks
  all 192 overlapping columns, stitches the 768-pixel-wide level, and samples
  it at half size. Each gallery swatch is a 384 × 440 crop of that stage. A
  seam error identifies the first row where the two cameras disagree.
- [Omake](../tools/flight-line/omake/build.mjs) converts the 13 early stage
  illustrations to WebP and makes thumbnails. Its comparisons use the same
  stage strips as the flight controls.

The smoke tests check local links, the published assets against their sources,
the crops against their maps, and all 42 input recordings against the built
flight code. In the browser, choose a stage in the hangar, open its boss
design, then start a flight and take control. With reduced motion enabled, use
the play button to start playback.

## Source history

The browser modules, styles, artwork, and local fonts come from version 3 of
[Flight Line][site], published on 2 January 2027 from site revision
`7dfb9e388ddf888be279f6c44bbc7e48197b4f5a`. The [Omake gallery][omake] first
appeared in version 4. Nunito and Poppins retain the SIL Open Font License and
author notices alongside their font files.

[replay]: ../tools/danmaku/graphs/replay/export.mjs
[site]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/
[omake]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/omake/
