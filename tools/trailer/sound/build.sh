#!/usr/bin/env bash
# Rebuild the private film's mix in isolation and replace it only on success.
set -euo pipefail
here=$(cd -- "$(dirname -- "$0")" && pwd)
root=$(cd -- "$here/../../.." && pwd)
assets="$root/assets/preview"
output="$root/target/trailer/sound"
encoder=${FFMPEG:-ffmpeg}
probe=${FFPROBE:-ffprobe}
mkdir -p "$output"
work=$(mktemp -d "$output/take.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT

cd "$root"
node "$here/score.cjs" "$work"
for file in three-up-three-home.{mid,rmi}; do
  cmp "$work/$file" "$assets/$file"
done
"${CARGO:-cargo}" run --locked --quiet --release -p nadir-preview-score \
  < "$work/three-up-three-home.rmi" > "$work/home.f32"

cd "$work"
mkdir raw
for name in ui bursts fire fly; do
  "$encoder" -nostdin -v error -i "$assets/sfx/$name.wav" -ac 1 -ar 48000 -f f32le "raw/$name.f32"
done
voice='highpass=f=95,equalizer=f=3700:t=q:w=1:g=1.5,acompressor=threshold=0.10:ratio=2.4:attack=6:release=80:makeup=1.4'
for name in title miki_select jo_select ren_select launch sides guns beam rescue carrier wing now home; do
  "$encoder" -nostdin -v error -i "$assets/voices/$name.mp3" -af "$voice" \
    -ac 1 -ar 48000 -f f32le "raw/$name.f32"
done
node "$here/mix.cjs"
cmp chromatic-nadir.srt "$root/docs/chromatic-nadir.srt"
input=(-nostdin -hide_banner -nostats -f f32le -ar 48000 -ac 2 -i mix.f32)
"$encoder" "${input[@]}" -af loudnorm=I=-14.8:LRA=8:TP=-1.5:print_format=json \
  -f null - 2> meter.log || { cat meter.log >&2; exit 1; }
filter=$(node "$here/meter.cjs" < meter.log)
"$encoder" -v error "${input[@]}" -af "$filter" -ar 48000 -c:a pcm_s24le mix.wav
"$probe" -v error -show_streams -of json mix.wav | node "$here/meter.cjs" --check
mv -f mix.wav "$output/mix.wav"
echo "Wrote target/trailer/sound/mix.wav"
