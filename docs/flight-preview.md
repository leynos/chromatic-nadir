# Chromatic Nadir flight preview

[Build the Summer Edition flight](build-trailer.md) with Miki, Jo, and Ren. The
film visits all 13 stages in 1 minute 42.4 seconds. Select the English captions
in the player or [download the subtitle file](chromatic-nadir.srt). Both carry
the same 22 cues for dialogue, music, and sound effects.

[![Miki faces Moon Gate, Jo faces Redline, and Ren faces Perihelion][strip]][film]

[strip]: flight-deck.jpg
[film]: build-trailer.md

To inspect a bank, a muzzle flash, or the gap between volleys, open
[Flight Line](combat-sprites.md). The [campaign fleet](campaign-fleet.md) lists
the 13 bosses and 20 escorts that appear in the film.

## Flight log

| Start   | Chapter            | What to watch for                                 |
| ------- | ------------------ | ------------------------------------------------- |
| 00:00.0 | Summer Edition     | The cover opens into the pilot selection.         |
| 00:06.4 | [Miki][miki]       | The Saab Wyvern carries a five-way shot.          |
| 00:11.2 | Automated Farms    | Miki narrows the fan as the irrigation arms turn. |
| 00:19.2 | [Jo][jo]           | The Boeing F-47 has two swinging guns.            |
| 00:24.0 | Bondi Beach        | Miki and Ren fly past Jo on opposite sides.       |
| 00:28.8 | Pilbara Ore Train  | The train enters the tunnel as Ironjaw descends.  |
| 00:33.6 | Ho Chi Minh City   | Loom and Kite flank Mantis above the canal.       |
| 00:38.4 | Kuala Lumpur       | Jo holds the firing angle at the finish line.     |
| 00:43.2 | Hong Kong          | Moon Gate fires rings from the mouths of its koi. |
| 00:48.0 | Imabari            | Shipwright spans the docks on two hulls.          |
| 00:52.8 | [Ren][ren]         | The MiG-41 charges a piercing beam.               |
| 00:57.6 | Vladivostok        | Ren lines up several targets with one beam.       |
| 01:02.4 | Bering Strait Dam  | Four guns fire in sequence along Floodgate.       |
| 01:07.2 | `Charriot Harbor`  | Fire spreads from the rim of Caldera.             |
| 01:12.0 | Iqaluit            | Miki escorts the orange rescue aircraft.          |
| 01:16.8 | Daneborg           | A radar dish turns at the centre of Parallax.     |
| 01:21.6 | Bárðarbunga        | The formation crosses the lava towards the deck.  |
| 01:26.4 | Carrier engagement | Miki and Jo cover Ren's attack on Perihelion.     |
| 01:36.0 | Three home         | The bonuses bring the total to 4,701,700.         |

_Table 1. Chapter starts in minutes and seconds. The pilot names link to the
original profile sheets._

[miki]: ../reference/pilots/Chromatic-Nadir-Miki.svg
[jo]: ../reference/pilots/Chromatic-Nadir-Jo.svg
[ren]: ../reference/pilots/Chromatic-Nadir-Ren.svg

## Scenery and action

The [stage viewer](users-guide.md#explore-the-stages) draws the moving scenery.
Each shot combines two 480 × 640 views sampled at the same tick, 80 pixels
apart vertically. The shared 560 rows must match. This fills the Summer
Edition's 480 × 720 playfield at its original scale. The
[map guide](stage-maps.md) links to uninterrupted flights without the combat
layers.

The film doubles each pixel of a 240 × 360 combat layer in both directions. The
fighters and bullets keep their size from the 480 × 640 game view. The extra
height shows 40 more rows of native artwork. The pilot portraits, score, and
stage names sit outside the action in the 1280 × 720 picture.

The [stage roster](../assets/combat/campaign/stages.json) pairs each boss with
its escorts. The film combines excerpts from their
[attack patterns](../assets/combat/campaign/) with extra volleys timed to the
music. Before each volley, the renderer omits shots that would hit the pilot on
the rehearsed route. The score, enemy destruction, and final charge follow the
original edit. To practise dodging a complete attack from one enemy, use
[Flight test](combat-sprites.md#fly-the-gap).

The renderer tests cyan shots against each enemy's opacity mask. A needle can
pass between Shipwright's hulls or strike the hoist that joins them. The
pilot's hit point is the white dot at the centre of the fighter. Pink rounds
and gold darts pass over the wings. The renderer draws the dot last so that it
stays visible.

## Find the artwork

The [combat directory](../assets/combat/) contains the vertical strips for the
three fighters, the campaign fleet, and their weapons. The
[manifest](../assets/combat/manifest.json) gives each frame's size, pivot, and
playback rate. Steering selects the bank pose. The
[orange rescue craft](../assets/preview/rescue-flight.png) has its own strip
based on the [original aircraft](../assets/preview/rescue.png). Read its nine
40 × 40 frames from top to bottom at 60 frames per second. The two fans turn in
opposite directions. The shadow and the indicator arcs are separate effects in
the film.

The [preview directory](../assets/preview/) retains the earlier ImageGen
aircraft studies, [Sculta prototypes](../assets/preview/wasp.sculta), and
original score. The horizontal strips below document the earlier designs. Read
their square frames from left to right.

| Strip                              | Frames | Frame size | Motion                |
| ---------------------------------- | -----: | ---------: | --------------------- |
| [Wasp](../assets/preview/wasp.png) | 13     | 96 × 96    | Bank through level    |
| [Tern](../assets/preview/tern.png) | 13     | 80 × 80    | Bank through level    |
| [Iris](../assets/preview/iris.png) | 24     | 144 × 144  | Rotate one sixth turn |

_Table 2. Sculta animation studies in the preview directory._

## Sound

The [sound build](trailer-sound.md) recreates the 48 kHz stereo mix, with
voices from Fish Audio and effects from Audiogen. The updated animation follows
the original 6,144-frame timeline, preserving the sound and caption timings.

_Three Up, Three Home_ runs for 64 bars at 150 beats per minute. Each bar lasts
96 frames at 60 frames per second. The [SF2 RMIDI file][rmid] embeds the 12
presets used in the arrangement. The [standard MIDI file][mid] contains the
same notes and tempo map for editing.

For the original recording, [RustySynth][synth] 1.3.8 rendered the MIDI data
using the SoundFont embedded in the [SF2 RMIDI container][spec]. The bank uses
the [MuseScore General SoundFont][bank] by Frank Wen, Michael Cowgill, and S.
Christian Collins. Keep the [licence and credits][licence] with copies of the
embedded bank.

[rmid]: ../assets/preview/three-up-three-home.rmi
[mid]: ../assets/preview/three-up-three-home.mid
[spec]: https://github.com/spessasus/sf2-rmidi-specification
[synth]: https://github.com/sinshu/rustysynth
[bank]: https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/
[licence]: ../assets/preview/MuseScore-General-Licence.txt
