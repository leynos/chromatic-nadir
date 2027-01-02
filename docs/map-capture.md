# Capture animated stage backgrounds

The map viewer can render [the numbered stages](stage-maps.md) without opening
a window. Its `capture` command uses the same terrain, water, lighting, moving
objects, and crossings as the interactive viewer. A camera track sets each
origin and animation tick directly. The result needs no display server,
graphics device, game recording, or copy of the finished trailer.

## Render the Summer Edition cameras

Run from the checkout root with the [Rust build tools](developers-guide.md),
Bash, and Node.js 22 or newer. This step uses only Node's built-in modules.

```sh
bash tools/trailer/capture/build.sh
```

The [driver](../tools/trailer/capture/build.sh) builds the release `map-viewer`
with the locked dependencies. It follows the
[edit](../tools/trailer/timeline.cjs) and the
[camera paths](../tools/trailer/capture/tracks.cjs) to write
`target/trailer/shots/view1.rgba` through `view15.rgba`. The 15 views contain
4,320 frames at 60 frames per second. Allow 5.97 GB for the raw captures, plus
space for the Rust build and up to 797 MB for a replacement shot.

To rebuild selected views, pass their camera numbers. For example, this
captures the Hong Kong rooftops and the final carrier approach.

```sh
bash tools/trailer/capture/build.sh 6 15
```

Views 1 to 12 follow their corresponding stage numbers for 288 frames each.
Views 13 and 14 use 144 frames each. View 15 lasts 576 frames. The final three
all use stage 13. The tracks reproduce the original cut timing and use the
current maps, including scenery changes made since the first recording.

The driver checks the frame byte count and the viewer's exit status before
replacing each shot. A failed capture leaves any previous copy intact. Earlier
complete shots remain available. Run the command again with the affected camera
number after correcting the error.

## Render a custom track

Build the viewer once. This example captures the final Hong Kong screen at tick
zero, then writes a second file containing two tall frames.

```sh
cargo build --locked --release --bin map-viewer
mkdir -p target/trailer
printf '144 0 0\n' | target/release/map-viewer capture 06 --height 640 \
  > target/trailer/harbour.rgba
printf '235 3570 79\n235 3567 80\n' | target/release/map-viewer capture 06 \
  > target/trailer/pair.rgba
```

The stage number runs from 1 to 13, optionally zero-padded. The height can be
640 or 720, with 720 as the default. Each line on standard input contains three
unsigned decimal integers separated by spaces or tabs.

- `x` is the left edge in display pixels from 0 to 288 inclusive.
- `y` is the top edge from 0 to the stage height minus the requested frame
  height, inclusive. Smaller values move north.
- `tick` selects the animation pose from 0 to 4,294,967,295 inclusive. Repeat
  it to freeze motion. Consecutive ticks advance one update at a time.

Send one to 720 lines and close the stream. The viewer accepts at most 64 KiB
of input. It checks the complete track before emitting any frames. A render or
output failure can leave a partial stream. Check the exit status before using a
redirected file.

Standard output contains tightly packed, top-down RGBA8 pixels, with no header,
padding, or frame separators. A 480 × 640 frame occupies 1,228,800 bytes. A 480
× 720 frame occupies 1,382,400 bytes. The tall mode draws the second viewport
80 rows farther south at the same tick. It checks that all 560 shared rows
match before appending the final 80 rows at native density.

To inspect the first tall frame as a PNG, use FFmpeg.

```sh
ffmpeg -v error -f rawvideo -pixel_format rgba -video_size 480x720 \
  -i target/trailer/pair.rgba -frames:v 1 -y target/trailer/first.png
```
