# Build the Summer Edition trailer

The [renderer](../tools/trailer/render.cjs) combines all 13 stages with the
three pilot profiles, score, radio calls, and English captions. It writes
`target/trailer/chromatic-nadir.mp4` locally. The film runs for 102.4 seconds
at 60 frames per second. The build starts from artwork, camera paths, and sound
sources. It needs no earlier movie, recording session, display server, or
publishing account.

## Check the tools and render the cover

Run these commands at the checkout root with Node.js 22 or newer, npm, FFmpeg
with `libx264`, and FFprobe. If the intended executables are outside `PATH`, set
`FFMPEG` and `FFPROBE` to their executable paths. Some FFmpeg distributions
omit the H.264 encoder. The `check` command reports this before rendering.

```sh
npm ci --prefix tools/trailer --ignore-scripts --no-audit --no-fund
npm test --prefix tools/trailer
node tools/trailer/render.cjs check
node tools/trailer/render.cjs list
node tools/trailer/render.cjs still 3 75
node tools/trailer/render.cjs cut 0
```

Look for Miki's profile in `target/trailer/still-3-75.png` and a silent
3.2-second cover animation in `target/trailer/cuts/cut00.mp4`. Neither command
needs the map viewer or soundtrack. The tests draw the cover and check the
camera paths, formations, score, and pilot clearance across the edit.

The [lockfile](../tools/trailer/package-lock.json) pins the compositor and font
dependencies. npm may need network access to populate its cache. Rendering
reads local files. Keep the optional platform packages enabled for the native
graphics libraries.

## Make a flight shot

The [camera exporter](map-capture.md) needs Bash and the repository's Rust
build tools. This example captures Automated Farms and renders Miki's first
flight. Inspect the five-way shot over the pivot before it narrows.

```sh
bash tools/trailer/capture/build.sh 1
node tools/trailer/render.cjs still 5 60
node tools/trailer/render.cjs cut 5
```

[Cut numbers](../tools/trailer/timeline.cjs) run from 0 to 23. Frame numbers
start at zero within each cut. Camera views run from 1 to 15. For example, cut
5 uses view 1, and cut 21 uses view 15. The last three views fly across
Iceland. The wipes into cuts 6, 13, and 22 hold the last picture of views 1, 7,
and 15 respectively. A missing or incomplete view produces a diagnostic with
the capture command for that view.

## Build and check the full film

Allow about 6 GB for the raw camera frames, plus space for the Rust build,
sound, encoded cuts, final film, and replacements. Follow the
[sound guide](trailer-sound.md) for the audio prerequisites. After the npm
installation above, run `make trailer`. It checks the encoder before capturing
any frames. It renders a local file and never publishes it.

To run each step separately and repeat the independent verification, use the
following commands.

```sh
bash tools/trailer/capture/build.sh
bash tools/trailer/sound/build.sh
node tools/trailer/render.cjs film
node tools/trailer/render.cjs verify
```

The compositor checks the cameras and the stereo mix before encoding. It
rebuilds all 24 cuts and joins the resulting 6,144 pictures into a 2560 × 1440
H.264 film. The mix at `target/trailer/sound/mix.wav` must have 4,915,200
stereo sample frames at 48 kHz. The finished container carries Advanced Audio
Coding (AAC) sound, 19 chapter markers, and selectable
[English captions](chromatic-nadir.srt).

The `film` command decodes the result and checks its duration, picture count,
audio format, chapter boundaries, and subtitle text and timing before replacing
any previous master. Run `verify` to repeat those checks separately. A failed
cut leaves earlier completed cuts in place. To revise an individual cut,
rebuild it with `cut` and run the following command.

```sh
node tools/trailer/render.cjs assemble
```

This reuses the 24 silent files in `target/trailer/cuts/`. It checks their
format and timing. After changes to shared art or choreography, run `film` to
refresh every affected cut, including the next wipe. Codec versions can change
the encoded bytes. Updated maps also appear in new captures.

## How the edit works

The [paper layouts](../tools/trailer/paper/) keep their static lettering as
vector outlines. The renderer fills the photograph slots with the
[shared pilot illustration](../assets/brand/pilots.webp) and the kit's
[sky][sky] and [beach][beach] illustrations. The three profile pages come
directly from [Miki][miki], [Jo][jo], and [Ren][ren]. The renderer draws the
page entrances, selection, rating bars, closing tally, and transitions anew.

The [flight routes](../tools/trailer/routes.json) give each pilot's positions
in the 480 × 720 camera view. The [formations](../tools/trailer/formation.cjs)
place aircraft on a 240 × 360 grid. The painter doubles those pixels to match
the scenery and doubles the whole 1280 × 720 composition for the master. This
keeps the [combat strips](combat-sprites.md) at game scale. The plate shows 80
more rows of scenery than the map viewer's usual 480 × 640 view.

The [rehearsal](../tools/trailer/rehearsal.cjs) samples the
[campaign attacks](campaign-fleet.md). It omits lanes that would strike the
scripted pilot and adds volleys for the beats of the edit. Friendly shots use
sprite opacity to place sparks. [Point awards](../tools/trailer/points.json)
and the [sound cues](../tools/trailer/cues.json) drive the scoreboard and
chain. The attack density and tally describe this performance. For live
collision checks, run the [headless engine](headless-engine.md).

### Lettering and licences

The page artwork uses outlined Poppins, Nunito, Inter, and Noto Sans CJK JP.
For the live counters and rescue caption, the compositor loads Poppins Bold and
Inter Bold from the locked `@fontsource/poppins` and `@fontsource/inter`
packages. Both packages include the SIL Open Font License 1.1 in `LICENSE`.
They supply the font files without requiring a system installation.

[sky]: ../reference/kit/Chromatic-Nadir/art/stratosphere.png
[beach]: ../reference/kit/Chromatic-Nadir/art/bondi.png
[miki]: ../reference/pilots/Chromatic-Nadir-Miki.svg
[jo]: ../reference/pilots/Chromatic-Nadir-Jo.svg
[ren]: ../reference/pilots/Chromatic-Nadir-Ren.svg
