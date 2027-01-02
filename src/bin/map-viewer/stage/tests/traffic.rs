//! Check sight lines and clearances on the shipped maps, including the wake.

use std::ops::Range;

use super::*;

/// Render the same crowded scene with just one Tiled object removed.
fn without_actor(number: u8, id: u64) -> Scene {
    let dir = Dir::open_ambient_dir(
        concat!(env!("CARGO_MANIFEST_DIR"), "/assets/stages"),
        ambient_authority(),
    )
    .expect("open the shipped maps");
    let file = dir.open(format!("{number:02}.tmj")).expect("open stage");
    let mut map: Map = serde_json::from_reader(std::io::BufReader::new(file)).expect("parse map");
    for layer in &mut map.layers {
        if let Layer::Objects { name, objects } = layer
            && name == "Motion"
        {
            let count = objects.len();
            objects.retain(|o| o.get("id").and_then(serde_json::Value::as_u64) != Some(id));
            assert_eq!(
                objects.len() + 1,
                count,
                "expected one motion object with ID {id} on stage {number}"
            );
        }
    }
    map.scenery(&dir).expect("load the other scenery")
}

/// Changes attributable to one actor, independent of the mist, lights and crew.
struct Passage {
    origin: (usize, usize),
    empty: Vec<u8>,
    occupied: Vec<u8>,
}

impl Passage {
    /// Keep the camera, clock, crossings and other sprites identical in both frames.
    fn at(number: u8, id: u64, centre: (usize, usize), tick: u32) -> Self {
        let mut stage = landmark_view(number, centre);
        let mut occupied = vec![0; WIDTH * HEIGHT * 4];
        let mut empty = occupied.clone();
        stage.draw(&mut occupied, tick);
        stage.scene = without_actor(number, id);
        stage.draw(&mut empty, tick);
        Self {
            origin: stage.origin,
            empty,
            occupied,
        }
    }

    /// Count affected scanlines inside a rectangle in display pixels.
    fn rows(&self, columns: Range<usize>, rows: Range<usize>) -> usize {
        let (x, y) = self.origin;
        assert!(
            columns.start >= x && columns.end <= x + WIDTH,
            "columns {columns:?} must fit the camera at {x}"
        );
        assert!(
            rows.start >= y && rows.end <= y + HEIGHT,
            "rows {rows:?} must fit the camera at {y}"
        );
        let span = columns.start - x..columns.end - x;
        rows.filter(|row| row_changed(&self.empty, &self.occupied, row - y, span.clone()))
            .count()
    }
}

/// Whole-tile masks lose the bow or stern in the water next to a crossing.
#[rstest]
#[case::north_glass_exit((4, 7), 3223, 380, [530, 522])]
#[case::north_glass_approach((4, 7), 3182, 378, [634, 638])]
#[case::south_glass_exit((4, 7), 2651, 360, [2038, 2030])]
#[case::south_glass_approach((4, 7), 2602, 362, [2164, 2168])]
#[case::road_bridge((4, 7), 2283, 372, [3010, 3002])]
#[case::tower_crane((4, 7), 2174, 394, [3304, 3322])]
#[case::clock_tower_palms((4, 7), 988, 464, [6424, 6416])]
#[case::civic_arch((4, 7), 847, 438, [6794, 6800])]
#[case::market_arch((4, 7), 229, 420, [8426, 8430])]
#[case::north_jib((7, 9), 757, 564, [7512, 7534])]
#[case::south_jib((7, 9), 252, 562, [8744, 8764])]
#[case::north_lock((10, 8), 601, 386, [3700, 3704])]
#[case::south_lock((10, 8), 93, 384, [5052, 5056])]
fn hull_meets_the_edge(
    #[case] vehicle: (u8, u64),
    #[case] tick: u32,
    #[case] x: usize,
    #[case] edges: [usize; 2],
) {
    let (number, id) = vehicle;
    let [covered, exposed] = edges;
    let view = Passage::at(number, id, (x, covered), tick);
    let rows = |y| view.rows(x - 4..x + 4, y..y + 2);
    assert_eq!(
        rows(exposed),
        2,
        "the launch must be visible in the water at ({x}, {exposed})"
    );
    assert_eq!(
        rows(covered),
        0,
        "the structure must stay in front of the launch at ({x}, {covered})"
    );
}

/// Prove the vehicle is passing the landmark while checking the exclusion area.
#[rstest]
#[case::clock_tower((4, 7), 988, (470, 6425), (272..420, 6260..6470))]
#[case::platform_ice((9, 25), 14, (258, 9559), (306..442, 9610..9684))]
#[case::second_buoy((9, 25), 943, (436, 7457), (530..618, 7374..7550))]
#[case::lighthouse((10, 7), 685, (538, 6412), (574..684, 6400..6542))]
#[case::ice_stop((10, 7), 805, (548, 6360), (392..720, 6110..6310))]
#[case::north_cab((8, 19), 247, (610, 980), (480..558, 850..1110))]
#[case::south_cab((8, 19), 842, (610, 2200), (480..564, 2050..2328))]
fn passing_traffic_keeps_clear(
    #[case] vehicle: (u8, u64),
    #[case] tick: u32,
    #[case] centre: (usize, usize),
    #[case] exclusion: (Range<usize>, Range<usize>),
) {
    let (number, id) = vehicle;
    let (columns, rows) = exclusion;
    let view = Passage::at(number, id, centre, tick);
    let (x, y) = centre;
    assert!(
        view.rows(x - 12..x + 12, y - 15..y + 15) >= 24,
        "traffic must reach {centre:?} at tick {tick}"
    );
    assert_eq!(
        view.rows(columns, rows),
        0,
        "traffic encroached on a landmark near {centre:?} at tick {tick}"
    );
}

/// A wrap must never expose the last bit of a hull, wake or headlamp.
#[rstest]
#[case::imabari(7, 9, (644, 6784), [950, 1048])]
#[case::harbour(10, 8, (376, 6000), [1000, 923])]
#[case::bus_to_tunnel(11, 72, (256, 6144), [1800, 1906])]
#[case::bus_from_overpass(11, 73, (432, 3072), [708, 610])]
fn loops_reset_under_cover(
    #[case] number: u8,
    #[case] id: u64,
    #[case] centre: (usize, usize),
    #[case] times: [u32; 2],
) {
    let [visible_tick, reset_tick] = times;
    let approaching = Passage::at(number, id, centre, visible_tick);
    assert!(
        approaching.empty != approaching.occupied,
        "the vehicle must reach the crossing at {centre:?}"
    );
    let hidden = Passage::at(number, id, centre, reset_tick);
    assert!(
        hidden.empty == hidden.occupied,
        "the crossing at {centre:?} must hide every pixel of the reset"
    );
}

/// When the chassis rolls north, both wheels must vacate the old contact patch.
#[rstest]
#[case::north(53, [192, 472], 1182, [627, 259])]
#[case::south(56, [194, 478], 2418, [617, 209])]
fn rubber_tyred_gantry(
    #[case] id: u64,
    #[case] wheels: [usize; 2],
    #[case] y: usize,
    #[case] times: [u32; 2],
) {
    let [south, north] = times;
    let centre = (416, y - 150);
    let parked = Passage::at(8, id, centre, south);
    let rolled = Passage::at(8, id, centre, north);
    for x in wheels {
        let contact = |view: &Passage| view.rows(x - 12..x + 12, y - 8..y + 8);
        assert_eq!(contact(&parked), 16, "expected a wheel at ({x}, {y})");
        assert_eq!(contact(&rolled), 0, "wheel at ({x}, {y}) failed to move");
    }
    for view in [parked, rolled] {
        assert_eq!(
            view.rows(568..654, y - 380..y + 30),
            0,
            "gantry {id} must clear the freight line throughout its travel"
        );
    }
}

/// Each side of a fully lowered load has a continuous link up to the carriage.
#[rstest]
#[case::dry_dock_north(7, 10, 620, (598, 644))]
#[case::dry_dock_south(7, 11, 616, (440, 1658))]
#[case::stack_one(8, 11, 528, (554, 6270))]
#[case::stack_two(8, 12, 869, (214, 5432))]
#[case::stack_three(8, 13, 312, (554, 4594))]
#[case::stack_four(8, 14, 766, (214, 3800))]
#[case::north_quay(8, 49, 805, (150, 7122))]
#[case::south_quay(8, 50, 49, (494, 8934))]
fn suspended_cargo(
    #[case] number: u8,
    #[case] id: u64,
    #[case] tick: u32,
    #[case] centre: (usize, usize),
) {
    let view = Passage::at(number, id, centre, tick);
    let (x, y) = centre;
    for side in [x - 90..x - 20, x + 20..x + 90] {
        let drop = y - 122..y + 100;
        assert_eq!(
            view.rows(side.clone(), drop.clone()),
            drop.len(),
            "disconnected tackle at {side:?} on stage {number}, object {id}"
        );
    }
}

/// Both buses pass the bends formerly occupied by parked vehicles.
#[rstest]
#[case::downtown(72, (450, 3422))]
#[case::harbour(73, (381, 5440))]
fn shuttle_leaves_the_bend(#[case] id: u64, #[case] centre: (usize, usize)) {
    let (x, y) = centre;
    let body = |tick| Passage::at(11, id, centre, tick).rows(x - 20..x + 20, y - 48..y + 48);
    assert_eq!(body(99), 96, "bus {id} should fill the bend at {centre:?}");
    assert_eq!(body(250), 0, "bus {id} should leave the bend at {centre:?}");
}

/// Compare only the actor's footprint so a passing bank of mist cannot move it.
#[rstest]
#[case::west_leg(9, 65, (172, 9502))]
#[case::east_leg(9, 66, (394, 9502))]
#[case::outer_west_leg(9, 78, (110, 9412))]
#[case::outer_east_leg(9, 79, (456, 9412))]
#[case::catch(10, 33, (184, 4306))]
#[case::net_drum(10, 33, (234, 4336))]
#[case::quayside(10, 34, (62, 4380))]
fn working_waterfront(#[case] number: u8, #[case] id: u64, #[case] centre: (usize, usize)) {
    let (x, y) = centre;
    let footprint = |tick| {
        let view = Passage::at(number, id, centre, tick);
        let mut pixels = Vec::new();
        for row in y - 18..y + 18 {
            for column in x - 24..x + 24 {
                pixels.push(view.rows(column..column + 1, row..row + 1) != 0);
            }
        }
        pixels
    };
    let before = footprint(0);
    let after = footprint(45);
    let changes = before.iter().zip(&after).filter(|(a, b)| a != b).count();
    assert!(
        changes > 20,
        "expected movement at {centre:?} from object {id}, got {changes} changed pixels"
    );
}

/// The pilot pauses in open water for a turn, then heads back south.
#[test]
fn pilot_turns_before_the_ice() {
    let at_stop = |tick| Passage::at(10, 7, (548, 6360), tick);
    for tick in [745, 917, 1090] {
        let boat = at_stop(tick);
        assert_eq!(
            boat.rows(536..560, 6348..6372),
            24,
            "the pilot must stay in the turning pool at tick {tick}"
        );
        assert_eq!(
            boat.rows(410..688, 6110..6310),
            0,
            "the boat and its wake must stay south of the ice at tick {tick}"
        );
    }
    let leaving = at_stop(1170);
    assert_eq!(
        leaving.rows(528..568, 6340..6380),
        0,
        "the boat should leave the turning pool"
    );
    assert!(
        leaving.rows(506..542, 6444..6464) > 16,
        "the boat should turn back towards the harbour"
    );
}
