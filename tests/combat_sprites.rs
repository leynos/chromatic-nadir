//! Check the native combat strips independently of the gallery renderer.

use std::collections::HashSet;

use cap_std::{ambient_authority, fs::Dir};
use image::{ImageFormat, RgbaImage};
use rstest::{fixture, rstest};
use serde::Deserialize;

#[derive(Deserialize)]
struct Pack {
    viewport: [u32; 2],
    scale: u32,
    version: u8,
    layout: String,
    sprites: Vec<Strip>,
}

#[derive(Deserialize)]
struct Strip {
    id: String,
    kind: String,
    width: u32,
    height: u32,
    frames: u32,
    fps: u32,
    pivot: [u32; 2],
    repeat: Option<[u32; 4]>,
    playback: Option<String>,
}

/// Open the release artwork, including any strips added after the first set.
#[fixture]
fn release() -> (Dir, Pack) {
    let dir = Dir::open_ambient_dir(
        concat!(env!("CARGO_MANIFEST_DIR"), "/assets/combat"),
        ambient_authority(),
    )
    .expect("open the combat pack");
    let manifest = dir.open("manifest.json").expect("open the combat manifest");
    let pack = serde_json::from_reader(manifest).expect("parse the combat manifest");
    (dir, pack)
}

/// Every frame uses a stable in-bounds pivot and leaves room around the silhouette.
fn check_frame(strip: &Strip, image: &RgbaImage, index: u32) -> usize {
    let mut area = 0;
    let start = index * strip.height;
    for y in 0..strip.height {
        for x in 0..strip.width {
            let pixel = image.get_pixel(x, y + start);
            if pixel.0.last().copied() == Some(0) {
                continue;
            }
            assert!(
                x > 0 && x + 1 < strip.width && y > 0 && y + 1 < strip.height,
                "{} touches the frame boundary at ({x},{y}) on frame {index}",
                strip.id,
            );
            area += 1;
        }
    }
    area
}

fn check_strip(strip: &Strip, image: &RgbaImage) {
    let id = &strip.id;
    assert!((2..=64).contains(&strip.frames), "{id} needs a valid loop");
    assert!((1..=60).contains(&strip.fps), "{id} needs a playback rate");
    let [x, y] = strip.pivot;
    assert_eq!(
        (x * 2, y * 2),
        (strip.width, strip.height),
        "{id} needs a centred pivot for the field's artwork grid"
    );
    assert!(
        strip.width <= 288 && strip.height <= 288,
        "{id} exceeds the stage sprite limit"
    );
    assert_eq!(
        image.dimensions(),
        (strip.width, strip.height * strip.frames),
        "{id} must stack full frames vertically"
    );
    let mut poses = HashSet::new();
    for index in 0..strip.frames {
        assert!(
            check_frame(strip, image, index) >= 4,
            "{id} has an empty frame at {index}"
        );
        let top = strip.height * index;
        let cel = image::imageops::crop_imm(image, 0, top, strip.width, strip.height);
        poses.insert(cel.to_image().into_raw());
    }
    assert!(poses.len() > 1, "{id} repeats a still frame");
}

/// Cover both the published scale and the actual files that consume it.
#[rstest]
fn native_strips(release: (Dir, Pack)) {
    let (dir, pack) = release;
    assert_eq!(pack.viewport, [480, 640], "match the stage camera");
    assert_eq!(pack.scale, 2, "preserve the doubled arcade grid");
    assert_eq!(pack.version, 1, "the inspector reads the v1 manifest");
    assert_eq!(
        pack.layout, "vertical",
        "the first frame must be at the top"
    );
    let mut names = HashSet::new();
    for strip in &pack.sprites {
        assert!(names.insert(&strip.id), "duplicate strip {}", strip.id);
        check_strip(strip, &read_sheet(&dir, &strip.id));
    }
}

#[rstest]
#[case("player", &["miki", "jo", "ren"])]
#[case("boss", &["bastion"])]
#[case("boss", &["maypole", "undertow", "ironjaw", "silkworks", "redline", "moongate", "shipwright", "stevedore", "floodgate", "caldera", "tundra", "parallax", "perihelion"])]
#[case("enemy", &["pipit", "weevil", "loom", "petrel", "anemone", "auger", "adder", "mantis", "kite", "slipstream", "comet", "lantern", "osprey", "fiddler", "mule", "narwhal", "skua", "urchin", "relay", "salamander"])]
#[case("enemy", &["tern", "wasp", "scarab", "skate", "ace", "raptor", "hermit", "manta"])]
#[case("projectile", &["round", "dart", "compass", "needle", "lance", "bolt", "beam", "pulse"])]
#[case("effect", &["core", "focus", "corona"])]
fn roster(release: (Dir, Pack), #[case] kind: &str, #[case] required: &[&str]) {
    let (_, pack) = release;
    for id in required {
        assert!(
            pack.sprites.iter().any(|s| s.kind == kind && s.id == *id),
            "missing {kind} strip {id}"
        );
    }
}

/// Decode the file that the artwork manifest names.
fn read_sheet(dir: &Dir, id: &str) -> RgbaImage {
    let bytes = dir
        .read(format!("{id}.png"))
        .expect("read the declared combat strip");
    image::load_from_memory_with_format(&bytes, ImageFormat::Png)
        .expect("decode the combat PNG")
        .into_rgba8()
}

/// Use the manifest's crop and pivot, just as the playfield does.
fn find_sheet<'a>(pack: &'a Pack, id: &str) -> &'a Strip {
    pack.sprites
        .iter()
        .find(|s| s.id == id)
        .expect("released strip")
}

/// Padding at either end of a repeated beam would cut holes in the ray.
#[rstest]
#[case("beam")]
#[case("pulse")]
fn ray_has_a_continuous_white_centre(release: (Dir, Pack), #[case] id: &str) {
    let (dir, pack) = release;
    let strip = find_sheet(&pack, id);
    let sheet = read_sheet(&dir, id);
    let [centre, _] = strip.pivot;
    let [left, top, width, height] = strip.repeat.expect("repeatable ray");
    assert_eq!([left, width, height], [0, strip.width, 32], "{id} ray cell");
    assert!(top + height <= strip.height, "{id} repeats past its frame");
    for i in 0..strip.frames {
        for y in top..top + height {
            assert_eq!(
                sheet.get_pixel(centre, i * strip.height + y).0,
                [255; 4],
                "{id} beam interrupted on frame {i}, row {y}"
            );
        }
    }
}

#[rstest]
fn core_keeps_the_white_hit_point(release: (Dir, Pack)) {
    let (dir, pack) = release;
    let core = find_sheet(&pack, "core");
    let sheet = read_sheet(&dir, "core");
    let [x, y] = core.pivot;
    for i in 0..core.frames {
        assert_eq!(
            sheet.get_pixel(x, i * core.height + y).0,
            [255; 4],
            "the hit point must remain white even over a dark hull on frame {i}"
        );
    }
}

/// The gold tip is lighter than the amber tail on the velocity axis.
#[rstest]
#[case(0, [8,12], [8,4])]
#[case(8, [12,8], [4,8])]
#[case(16, [8,4], [8,12])]
#[case(24, [4,8], [12,8])]
fn compass_turns_from_south_towards_east(
    release: (Dir, Pack),
    #[case] index: u32,
    #[case] tip: [u32; 2],
    #[case] tail: [u32; 2],
) {
    let (dir, pack) = release;
    let strip = find_sheet(&pack, "compass");
    let sheet = read_sheet(&dir, "compass");
    assert_eq!(
        strip.playback.as_deref(),
        Some("heading"),
        "directions are indexed"
    );
    assert_eq!(
        strip.frames, 32,
        "each step must turn through 11.25 degrees"
    );
    let green = |[x, y]: [u32; 2]| {
        let [_, g, _, alpha] = sheet.get_pixel(x, index * strip.height + y).0;
        assert_eq!(alpha, 255, "frame {index} has no dart at ({x}, {y})");
        g
    };
    assert!(
        green(tip) > green(tail),
        "the gold tip should lead the amber tail on frame {index}"
    );
}

#[derive(Deserialize)]
struct Encounters {
    patterns: Vec<Attack>,
}

#[derive(Deserialize)]
struct Attack {
    id: String,
    rules: Vec<Muzzle>,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq, Hash)]
struct Muzzle {
    x: i16,
    y: i16,
}

/// The firing rule stores a signed offset from the pivot, before mirroring.
fn check_muzzle(sprite: &Strip, image: &RgbaImage, muzzle: Muzzle) {
    let [cx, cy] = sprite.pivot;
    let col = cx
        .checked_add_signed(i32::from(muzzle.x))
        .expect("left edge");
    let row = cy
        .checked_add_signed(i32::from(muzzle.y))
        .expect("top edge");
    let id = &sprite.id;
    assert!(
        col < sprite.width && row < sprite.height,
        "{id} fires outside its cel at {muzzle:?}"
    );
    for frame in 0..sprite.frames {
        let [_, _, _, alpha] = image.get_pixel(col, frame * sprite.height + row).0;
        assert_eq!(
            alpha, 255,
            "{id} fires through air at {muzzle:?} in cel {frame}"
        );
    }
}

/// Animation and firing are independent clocks. Any cel can coincide with a shot.
#[rstest]
#[case("campaign/enemies.json", 20)]
#[case("campaign/bosses.json", 13)]
fn campaign_muzzles_stay_on_solid_hardware(
    release: (Dir, Pack),
    #[case] filename: &str,
    #[case] count: usize,
) {
    let (dir, pack) = release;
    let file = dir.open(filename).expect("open the campaign firing rules");
    let compiled: Encounters = serde_json::from_reader(file).expect("read the compiled attacks");
    assert_eq!(compiled.patterns.len(), count, "incomplete {filename}");
    for attack in compiled.patterns {
        let sprite = find_sheet(&pack, &attack.id);
        let sheet = read_sheet(&dir, &attack.id);
        let ports = attack.rules.into_iter().collect::<HashSet<_>>();
        assert!(!ports.is_empty(), "{} needs a firing point", attack.id);
        for port in ports {
            check_muzzle(sprite, &sheet, port);
        }
    }
}
