# Rebuild the Summer Edition soundtrack

The sound build plays an original 64-bar score through its own SoundFont, then
mixes the flight effects and the radio calls from Miki, Jo and Ren. It runs
locally from the committed sources. It needs no voice service, account,
previous film or system MIDI synthesizer.

## Render the mix

Use Bash, Node.js 22 or later, the [project toolchain](developers-guide.md),
`cmp`, FFmpeg with `loudnorm`, and FFprobe. Run these commands on a
little-endian machine from the checkout root. After `cargo fetch --locked` the
build can run with `CARGO_NET_OFFLINE=true`. To select another encoder or
probe, set `FFMPEG` or `FFPROBE` to an absolute executable path.

```sh
node --test tools/trailer/sound/sound.test.cjs
cargo test --locked -p nadir-preview-score
bash tools/trailer/sound/build.sh
```

[The driver](../tools/trailer/sound/build.sh) writes
`target/trailer/sound/mix.wav`. Each of the 6,144 picture frames gets 800
stereo sample pairs. FFprobe must find exactly 4,915,200 pairs at 48 kHz in
24-bit pulse-code modulation (PCM). The driver replaces the take only after
checking its duration, format and [English cues](chromatic-nadir.srt). A
failure leaves the last good mix in place. A new run starts in a fresh
directory. No part of the process uploads media.

## Follow a cue

- [The arrangement](../tools/trailer/sound/score.cjs) uses semiquavers. At
  150 beats per minute, each four-beat bar takes 96 frames. The
  [MIDI writer](../tools/trailer/sound/midi.cjs) orders simultaneous events and
  emits the [editable sequence](../assets/preview/three-up-three-home.mid).
- [The bank writer](../tools/trailer/sound/bank.cjs) reuses the twelve presets
  in the [SF2 RMIDI file](../assets/preview/three-up-three-home.rmi). The
  [Rust player](../crates/preview-score/src/main.rs) accepts the session's
  bank-zero layout on standard input, limited to 32 MiB. It plays the trusted
  arrangement with RustySynth 1.3.8, 192 voices and 32-sample blocks. The
  release build uses Cargo's release profile. Its standard output is stereo
  interleaved 32-bit floating-point PCM in little-endian order.
- [The mixer](../tools/trailer/sound/mix.cjs) trims four
  [Audiogen effects recordings](../assets/preview/sfx/) into individual sounds.
  It follows the position and frame in each
  [action cue](../tools/trailer/cues.json). Thirteen separate
  [Fish Audio dialogue takes](../assets/preview/voices/) lower the background
  level during speech. The same dialogue times drive the subtitles.
- [The meter](../tools/trailer/sound/meter.cjs) turns the first pass readings
  into a second pass targeting −14.8 loudness units relative to full scale and
  a −1.5 dB true peak ceiling. Keep the same FFmpeg and synthesis builds when
  comparing samples byte for byte.

## Change the arrangement

Write edits to a separate directory before changing any shared inputs.

```sh
node tools/trailer/sound/score.cjs target/arrangement
cargo run --locked --release -p nadir-preview-score \
  < target/arrangement/three-up-three-home.rmi > target/arrangement/score.f32
```

The player fixes the take to the length of the picture. Longer arrangements are
cut off at the last frame. To change instruments, pass a local copy of
MuseScore General 0.2.0 as the second argument to `score.cjs`. It selects the
used presets, renumbers their sample references and retains linked channels.
With the original instruments the bundled bank suffices. Keep the
[credits and licence](../assets/preview/MuseScore-General-Licence.txt) with the
bank. After review, replace the two sequence files together. The build compares
both with a fresh export and stops if they differ.
