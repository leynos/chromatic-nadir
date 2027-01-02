# Stage maps

Run `cargo run --release --bin map-viewer` from the checkout. The viewer reads
the maps from `assets/stages/`. Each pair of numbered files contains one finite
orthogonal Tiled map (`.tmj`) and its indexed PNG tileset. Open the map in
Tiled to edit the layout. Switching away and back reloads the map, atlas,
stencil, and sprites in the same native window. Changes to the Rust renderer or
its embedded flow fields require rebuilding and restarting the viewer.

## Flight order

The [flight preview](flight-preview.md) adds the three pilots, scripted
encounters, radio calls, and an original score to the animated maps.

[Compare the 13 full routes](stage-atlas.jpg) at the same scale, with the
launch points aligned at the bottom. The [72-second preview](stage-preview.mp4)
shows two views at a time, each at the native 480 × 640 resolution. Some views
hold the camera still to make small movements easier to see.

Watch the [12-second Ho Chi Minh City clip](canal-crossings.mp4) to follow the
launch under both glass walkways and both stone arches. The final pair of views
shows how it clears the clock tower and passes beneath the crane.

Each map is 768 pixels wide. The camera starts at the bottom centre and travels
north. A 480 × 640 viewport shows 15 × 20 whole tiles when aligned. The extra
288 pixels allow lateral movement. The six example
[stage maps](https://shmups.wiki/library/DoDonPachi/Stage_1_Bee_Map) informed
the dimensions. Their widths double to 768 pixels and their heights double to
between 6,400 and 10,816 pixels.

Select a flight number to watch the complete run. The location opens its
lossless artwork. Heights below refer to the map in the viewer.

| Flight                   | Artwork                           | Height (px) | Scenery                                                     |
| ------------------------ | --------------------------------- | ----------: | ----------------------------------------------------------- |
| [01](flights/01.mp4)     | [Automated Farms, NZ][art01]      | 8,448       | Grazing sheep, lambs, drones, and irrigation pivots         |
| [02](flights/02.mp4)     | [Bondi Beach][art02]              | 7,104       | Breaking surf, shimmering pool lanes, and tugs              |
| [03](pilbara-flight.mp4) | [Pilbara Ore Train][art03]        | 9,408       | Windpump, ore train, gorge, loading shed, and open-cut mine |
| [04](flights/04.mp4)     | [Ho Chi Minh City][art04]         | 9,216       | Launches under glass walkways, arches, and a tower crane    |
| [05](flights/05.mp4)     | [Kuala Lumpur][art05]             | 9,600       | Continuous racing lines, a timing board, and spotlights     |
| [06](flights/06.mp4)     | [Hong Kong][art06]                | 9,216       | Rooftop fans, pier clock, tai chi, and helicopter           |
| [07](flights/07.mp4)     | [Imabari][art07]                  | 10,176      | Shipyard launch, gantry trolleys, and a tiered castle       |
| [08](flights/08.mp4)     | [Vladivostok][art08]              | 9,888       | Freight trains, wheeled cranes, and suspended containers    |
| [09](flights/09.mp4)     | [Bering Strait Dam][art09]        | 9,696       | Platform spray, flags, and a launch among the floes         |
| [10](flights/10.mp4)     | [`Charriot Harbor`][art10]        | 9,024       | Pilot turning at the ice and crew on a moored trawler       |
| [11](flights/11.mp4)     | [Iqaluit Autonomous Zone][art11]  | 9,216       | Two buses, a rescue van, street lamps, and murals           |
| [12](flights/12.mp4)     | [Daneborg Datacentre City][art12] | 10,080      | Beacons, cooling fans, and night shifts behind lit windows  |
| [13](flights/13.mp4)     | [Bárðarbunga][art13]              | 10,752      | Lava, steam, ash, and the carrier's landing lights          |

[art01]: ../assets/stages/models/aotearoa.webp
[art02]: ../assets/stages/models/bondi.webp
[art03]: ../assets/stages/models/pilbara.webp
[art04]: ../assets/stages/models/ho-chi-minh.webp
[art05]: ../assets/stages/models/kuala-lumpur.webp
[art06]: ../assets/stages/models/hong-kong.webp
[art07]: ../assets/stages/models/imabari.png
[art08]: ../assets/stages/models/vladivostok.webp
[art09]: ../assets/stages/models/bering.webp
[art10]: ../assets/stages/models/charriot.webp
[art11]: ../assets/stages/models/iqaluit.webp
[art12]: ../assets/stages/models/daneborg.png
[art13]: ../assets/stages/models/bardarbunga.png

## Artwork comparisons

Each pair shows the old and new artwork at the same camera position and
animation tick. View the sheets at 100% to see the 480 × 640 frames at their
original size.

- [New Zealand farms, Bondi Beach, and Ho Chi Minh City](stage-comparison-a.png)
- [Pilbara railway and open pit](pilbara-comparison.png)
- [Kuala Lumpur, Hong Kong, and Imabari](stage-comparison-b.png)
- [Vladivostok, Bering Strait Dam, and `Charriot Harbor`](stage-comparison-c.png)
- [Iqaluit, Daneborg, and Bárðarbunga](stage-comparison-d.png)

## Layer contract

- The first tile layer names the stage. Every cell must contain an opaque
  32 × 32 tile. Tile IDs start at one. Each atlas has 64 columns, no margins or
  spacing, and at most 128 rows. Retain the embedded tileset and save tile data
  as JSON arrays. The viewer supports whole unflipped tiles.
- The map class selects a surface effect. `Land` leaves the terrain alone.
  `Surf`, `River`, `Neon`, `Sea`, `Ice`, and `Magma` use a stencil and a colour
  cycle. Both are anchored to the world as the camera moves.
- The hidden `Motion` object layer contains sprite centres and polylines.
  Enable it in Tiled to inspect the paths. Individual object visibility
  controls playback. Coordinates and relative vertices use integer pixels. Each
  object's type selects a sprite. The integer `ticks` property sets the full
  cycle (1–36,000 updates). The integer `phase` offsets it by zero to
  `ticks - 1` updates. Each segment takes equal time. Repeat the first vertex
  at the end for a closed circuit. A stationary `pivot` turns once per cycle.
- Visible tile layers after the terrain form the foreground. Zero leaves
  the underlying scene visible. A positive ID draws the topmost opaque tile.
  The train passes below these tiles. A pedestrian with `deck` set to 1 walks
  over them.
- The hidden `Flight plan` object layer marks suggested encounters, paths,
  and hazard areas. These are design annotations. The viewer does not run
  combat, collision, scoring, rescue, or boss logic. The
  [pattern policy](danmaku-policy.md) proposes how to bind those annotations to
  specific attacks.

## Editing moving scenery

Each sprite type names a PNG in [motion](../assets/stages/motion/). The `pivot`
uses `arm.png`. A strip stacks its frames vertically at half display
resolution. Each frame is at most 288 × 288 source pixels. All instances of a
type share the strip and must specify the same frame count.

The following optional integer properties belong to each `Motion` object.

| Property | Default | Effect                                                   |
| -------- | ------: | -------------------------------------------------------- |
| `frames` | 1       | Number of equal-height poses in the strip, from 1 to 64. |
| `cycles` | 1       | Number of strip repetitions per journey, from 1 to 256.  |
| `deck`   | 0       | Draw below crossings at 0 and above them at 1.           |
| `steer`  | 0       | At 1 the path direction selects the pose.                |

For example, a walker with `ticks` of 640, `cycles` of 20, and `frames` of 8
takes 640 updates to cross a bridge. The pose changes every four updates. Set
`phase` separately on each walker to stagger the arrivals. A stationary beacon
can use a single point and a strip of brightening and dimming frames.

Consecutive identical vertices let the sheep stop to graze while their ears and
heads still move. In Hong Kong, the tai chi students follow the instructor with
small phase delays. The helicopter and its rotor share the helipad, with
separate strips for the airframe and turning blades. The tower's two faces
share one strip so the second hands tick together. Four banks of condenser fans
use separate strips for the different sizes of the housings. Each of the 14
fans has a fixed hub and a blade cycle clipped to the opening.

For a curved or sloping crossing, place a transparent cut-out of the painted
structure after the passing vehicle in `Motion`. The two `glass_` strips in Ho
Chi Minh City follow the roof and sill of each walkway. The launch and wake
show through every open part of the canal. Pedestrians use the deck pass. The
same layering keeps Imabari's crane booms above the launch and Iqaluit's
overhanging lamps above the road traffic.

The `spreader` strip includes the trolley, paired cables, lifting frame, and
container. Move the trolley along the beam at a constant height. The strip
raises the load as it crosses and lowers it at each end. Each wheeled yard
crane has a chassis, a sliding hoist, and a beacon. Keep their journey times,
phases, and vertical displacements in sync.

The outer launch in `Charriot Harbor` repeats its turning point while the strip
turns the bow south and lets the wake subside. The two Iqaluit buses share a
route and a strip of southbound poses, with different start times. Keep the
last poses under the pipes so the vehicles can loop out of sight.

The Pilbara locomotive repeats its 24-frame fan strip 96 times per journey. The
windpump and its projected shadow share a 64-frame strip. The `truss` and
`pipes` sprites draw the open parts of the crossings and their shadows above
the train. Keep the solid walkway and pipework on `Crossings` so the locomotive
shows through the gaps between the girders.

Keep the canopy shadow after the wagons in the `Motion` layer. The opaque
`Crossings` tiles hide the train north of the tunnel mouth at pixel row 1,088.
They cover the full path until the last coupling and its shadow disappear. The
`Pit arena` rectangle in `Flight plan` marks the final 480 × 640 view. The
bucket wheel, haul trucks, falling ore, and dust leave the pit floor clear.

The dam places the [Russian tricolour][russia] and [Alaskan flag][alaska] on
separate spillway piers. Their poles stay fixed as the cloth blows across the
water. The carrier uses paired approach lights along the flight deck and
separate strips for its bridge, warning lights, and four lift engines.

[russia]: https://rosnedra.gov.ru/press/informatsionnye-materialy/22_avgusta_den_gosudarstvennogo_flaga_rossiyskoy_federatsii/
[alaska]: https://museum.alaska.gov/EightStars/src/activities/primary3.pdf

For steering, leave `cycles` at `1` and use an odd frame count of at least
three. Each vertex must be farther north than its predecessor. The centre frame
points north. The first and last frames point north-west and north-east.
Intermediate frames represent equal steps in horizontal travel per pixel of
vertical travel. Keep the three racing lines between the guide rails under both
Kuala Lumpur crossings.

## Editing surface stencils

Animated tilesets have a `stencil` file property pointing into
[masks](../assets/stages/masks/). The greyscale PNG follows the atlas layout at
half scale. A 16 × 16 stencil cell covers one 32 × 32 terrain tile. Moving a
tile in the map moves its stencil too. When rearranging the atlas, move the
corresponding stencil cells with the art.

Black keeps a pixel still. Each non-zero value selects a surface within the
map's class.

| Value | Surface                                                          |
| ----: | ---------------------------------------------------------------- |
| 64    | City neon                                                        |
| 128   | Water, including Bondi's pool and Victoria Harbour               |
| 192   | Breaking surf, molten rock, or southbound spillway foam on `Sea` |
| 224   | Northbound spillway foam on `Sea`                                |
| 255   | Chasing lights on the circuit                                    |

At Bondi the pool shimmers in place. Only the breaking surf moves sideways. In
Hong Kong the `Neon` class gives the harbour's reflections a slow swell and
finer ripples while the piers and ferries stay still. Displacement can sample
beyond the viewport. A sample outside the map or on a different surface falls
back to the local colour. At the dam, flowing foam stays between the gates
while separate spray sprites rise above the water.

The water palette spends more time on dark troughs than on the bright crests.
The [Batsugun screenshots][batsugun] informed the contrast between shallow and
deep water. The molten channels cycle separately through dark red, orange, and
yellow. Steam rises from individual vents above this pass.

[batsugun]: https://www.toaplangames.co.jp/en/license/license-14.html

## Art sources and constraints

The stage order follows the supplied brief. Image 5 provided the river city and
image 4 the neon circuit. The
[original prompts](../assets/stages/models/prompts.txt) cover the terrain
studies, machinery, vehicles, and Pilbara railway. The
[route prompts](../assets/stages/models/route-prompts.txt) cover the other
twelve full-width paintings.

### Full-width artwork

Each route began as overlapping 1,254 × 1,254 sections. The earlier maps guided
the placement of roads, shorelines, and buildings. The new artwork keeps that
geometry so the same moving objects can follow their paths. Separate sections
span the crossings. For example, the track under a Kuala Lumpur overpass
continues behind its foreground tiles.

The [source paintings](#flight-order) are 1,254 pixels wide. They show the
crossings in place before animation. The original Vladivostok cranes and
Iqaluit buses appear in these paintings. The playable tiles show the empty yard
and road beneath the moving vehicles. Imabari, Daneborg, and Bárðarbunga use
PNG for their tall canvases. The other ten use lossless WebP. The viewer reads
the numbered maps, tilesets, stencils, and motion assets. Changing a source
painting alone leaves the playable tiles unchanged.

For the arcade grid, reduce the full painting to 384 pixels across and half the
map height, sharpen the edges, and split the layers into 16 × 16 cells. Pack
the cells into a 256-colour atlas and double each axis by repeating each pixel.
This keeps tile edges sharp at the viewer's 480 × 640 resolution.

### Pilbara source artwork

The [full Pilbara flight](pilbara-flight.mp4) follows the track north to the
pit. The [side-by-side comparison](pilbara-comparison.png) shows the previous
and current routes at the same camera positions and animation ticks.

The [lossless master](../assets/stages/models/pilbara.webp) measures 1,254 ×
15,362 pixels. Each of the 13 new railway sections, the haul road, and the
original pit started as a full-width 1,254 × 1,254 image. The earlier railway
used 331-pixel-wide strips. The new sections overlap to preserve rock ledges,
tree crowns, and the shadows of the bridge supports. A common length of track
keeps the gauge and sleeper spacing constant through every join.

The master shows the scenery with both crossings in place and the railway
clear. The viewer loads the separate
[map](../assets/stages/03.tmj), [tileset](../assets/stages/03.png), and motion
strips. The tile artwork was reduced to a 384 × 4,704 grid before packing the
256-colour atlas and doubling each axis. The 768 × 9,408 world and 480 × 640
camera remain the same.

### Tools and display

[Sculta](https://github.com/wrong-nebula/sculta) 0.6.0 supplied the overhead
prototypes for the bearing, machinery, yard loader, and rail shuttle. The
[minibus model](../assets/stages/models/minibus.sculta) supplies the vehicle
geometry for Iqaluit. The [traffic art prompts][traffic] cover the clear
ground, pilot launch, and fishing boat. The
[model directory](../assets/stages/models/) also contains
[machin-texgen](https://github.com/javimosch/machin-texgen) 0.5.0 material
programs for crops, ore, decking, and the two water fields. Both `flow.raw` and
`crests.raw` are 128 × 128 single-channel byte textures in row-major order.
[PixelLab](https://api.pixellab.ai/v2/openapi.json) reduced the bearing palette
and supplied steel, wood, concrete, neon, and basalt textures. The finished
maps require no generation tools, credentials, or network access.

[traffic]: ../assets/stages/models/traffic-prompts.txt

The design targets a doubled arcade pixel grid. The desktop viewer expands one
atlas to RGBA and draws only the visible area. It does not emulate the CV1000
or establish a timing or memory budget on the original hardware.
