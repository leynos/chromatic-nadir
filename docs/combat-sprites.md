# Flight Line

[Open the showcase][site] or [download the sprite pack][pack]. The pack opens
offline. Extract it, then open `index.html` to see the animations and select
any of the 56 transparent sheets. The catalogue needs no server. The
interactive flight controls live on the site.

[Build the site locally](build-flight-line.md) to test a changed map or sprite.
[Omake](https://chromatic-nadir-flight-line.leynos.chatgpt.site/omake/)
pairs each early illustration with the finished route.

Meet the [campaign fleet](campaign-fleet.md) in a
[58.5-second reel](campaign-fleet.mp4). Each stage gets a different boss and a
formation drawn from 20 shared enemies. For a first flight, try
[Moon Gate over Hong Kong][moon].

[![Moon Gate and its two gilded koi above the stage bosses](flight-line.png)][site]

## Fly the gap

Start with [Bastion over Bondi Beach][crossing]. Scroll to **One dart, three
routes**. Drag the time marker back to tick 144. The same dart is bearing down
on all three fighters. Advance three ticks. The stationary pilot takes a hit.
The two pilots who slid aside in focus clear the crossing. Try each choice in
the flight above, then watch for the next wave. The [input history][loss]
explains why the dart was already committed at tick 75.

In [Scarab's replay][study], compare two approaches that reach the same
position, or switch to **Tuning** to see what moving 24 ticks later changes.
The dotted line shows the recorded path of a selected shot. Build this page
offline with `make replay-danmaku` and open `target/scarab.html`.

- **Hangar** shows 28 regular enemies, 14 bosses, and three fighters. Choose
  a stage under **Sprite roster** to see its boss and escorts. Choose a craft,
  switch backgrounds, and use the frame controls to check its outline against
  surf or lava. **Fit** and game scale serve different purposes. Use game scale
  to judge the mass of the fighter next to a bullet.
- **Danmaku** isolates the shots, hit point and charge effects. **Sprite
  sheet** downloads the selected vertical strip. A heading sequence turns like
  a compass in this view so that every angle can be inspected.
- **Flight test** plays 42 recorded dodges on seed 7. Select an enemy,
  pilot and stage. Steer with the arrow keys, WASD or a drag. Hold Shift or tap
  **Focus** to slow down. Space pauses. **Watch route** goes back to the
  recording. With reduced motion enabled, press play to start.
- Toggle **Auto fire** and **Wingmen** to check the same opening through
  several layers of friendly fire. Enemy shots hit the white dot. Player fire
  and wingmen are visual here. All three pilots share the same movement and
  collision rules. A hit stops the manual flight and shows its tick.

The scenery scrolls over lossless samples from the [13 maps](stage-maps.md)
with background actors frozen at tick 190. Open the [map viewer][viewer] to see
the moving scenery. The [film](flight-preview.md) combines that scenery with
the same fighters, campaign enemies, and weapons at the same pixel scale. Its
480 × 720 playfield gives the scripted formations 80 more rows of scenery.
**Flight test** runs one enemy attack at a time in a 480 × 640 view.

## Read a sheet

Use the [manifest][manifest] for dimensions, pivot, playback and ownership.
Widths and heights below include transparent margins. Each source pixel
occupies two pixels on each axis of the 480 × 640 display. Compose the scene at
240 × 320 and present with nearest sampling. Keep positions fractional up to
the final draw. The game camera covers only part of the wider map.

The table below covers the original craft. For the other 33, see the
[stage bosses](campaign-fleet.md#fly-the-finales) and
[shared escorts](campaign-fleet.md#inspect-an-escort).

| Craft   | Native frame | Frames | What to look for                               |
| ------- | -----------: | -----: | ---------------------------------------------- |
| Tern    | 28 × 36      | 24     | A banking scout fires a tight triplet.         |
| Wasp    | 34 × 40      | 24     | The sting follows a split fan.                 |
| Scarab  | 40 × 44      | 12     | Red shell plates open around a pink mine.      |
| Skate   | 48 × 48      | 16     | The two blades sweep inwards.                  |
| Ace     | 76 × 70      | 24     | A command drone turns a wheel of fire.         |
| Raptor  | 72 × 78      | 24     | Twin rotors flank alternating guns.            |
| Hermit  | 84 × 88      | 16     | The walking chassis carries a crossfire.       |
| Manta   | 160 × 120    | 32     | The bomber spreads its fire across both wings. |
| Bastion | 220 × 144    | 24     | Six guns recoil around the charging iris.      |
| Miki    | 38 × 72      | 32     | Focus gathers the Wyvern's five needles.       |
| Jo      | 46 × 60      | 32     | Focus locks the F-47's swinging guns.          |
| Ren     | 38 × 74      | 32     | Focus widens the MiG-41's piercing beam.       |

_Table 1. Craft on the stage artwork grid. Weapon behaviour belongs to the
flight, separate from each craft's animation clock._

For a time loop, use `n = floor(seconds × fps) mod frames`. Read
`(0, n × height, width, height)` from `assets/combat/<id>.png`, then draw with
the top left at the rounded position minus `pivot`. Bastion at half a second
uses zero-based frame 8, starting at source row 1,152. Its pivot is (110, 72),
so at (120, 77) the top left is (10, 5). The pilots can also use steering to
select a bank pose.

- `round` pulses pink. `dart` points south. For angled gold fire, `compass`
  stores 32 headings. With positive Y down, use
  `(round(atan2(vx, vy) × 32 / (2π)) + 32) mod 32` for non-zero velocity. South
  selects 0, east 8, north 16 and west 24. Hold the heading until the velocity
  changes. Here `fps` controls only the gallery.
- Use `needle` for Miki, `lance` for Jo and `bolt` for wingmen. For Ren, tile
  the frame-local `repeat` rectangle of `beam` or `pulse` up the column. It
  starts at (0, 2) and repeats every 32 rows across the full width. Anchor
  `corona` at the muzzle.
- Draw the enemy and friendly craft, cyan fire, muzzle warnings and `focus`,
  then hostile shots and finally `core` at the pilot pivot. The white mark
  stays visible through an overlap. The [simulation][field] uses independent
  radii of 2 for the pilot, 2 for darts and 3 for rounds, in native pixels.

## Reuse the artwork

The [source directory][sources] retains the [prompts and seeds][prompts].
PixelLab supplied the Scarab, Skate, Hermit, Manta and Raptor studies,
animation passes for the first three, and the pixel conversions of the
fighters, Ace, and Bastion. ImageGen supplied the [Bastion master][boss] using
the earlier film design. The [Sculta impeller][impeller] turns in the ducts.
Tern, Wasp and the iris build on the [preview models][models]. The finished
strips include banking, articulated movement, local light and exhaust passes.
Keep the finished pixels when reproducing a rehearsal. Fresh generations can
vary even with a recorded seed.

The [campaign sources](../assets/combat/source/campaign/) include the boss
masters, initial native art, movement studies, mechanical models, and
generation prompts.

The [archive][pack] holds the same 1,204 cels as game strips in `game/` and
animated PNG files in `loops/`, plus first frames in `stills/`. Its `patterns/`
directory includes the [authoring source][source], compiled rules, shared field
and `watch.json` for the baseline. Find the additional scripts and recordings in
`patterns/campaign/`, the path adapter in `patterns/campaign.mjs`, and the
roster in `game/campaign/stages.json`. Each input row is
`[duration, dx, dy, focus]`. Repeat that input for the given number of ticks.
Each recorded flight runs for 720 ticks at 60 Hz. See
[the language](danmaku-language.md) to write a wave and
[the game proposal](danmaku-policy.md) to judge it.

[site]: https://chromatic-nadir-flight-line.leynos.chatgpt.site
[moon]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/#flight/moongate/ren/06
[study]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/scarab/
[crossing]: https://chromatic-nadir-flight-line.leynos.chatgpt.site/#flight/bastion/miki/02
[pack]: chromatic-nadir-sprites.zip
[manifest]: ../assets/combat/manifest.json
[loss]: danmaku-evaluation.md#reproduce-the-first-loss
[viewer]: users-guide.md#explore-the-stages
[field]: ../tools/danmaku/field.mjs
[sources]: ../assets/combat/source/
[prompts]: ../assets/combat/source/prompts.txt
[boss]: ../assets/combat/source/bastion.webp
[impeller]: ../assets/combat/source/impeller.sculta
[models]: ../assets/preview/
[source]: ../assets/combat/patterns.dmk
