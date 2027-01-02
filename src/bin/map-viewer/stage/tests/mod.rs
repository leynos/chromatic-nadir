//! Check the real stage set and camera boundaries.

use rstest::rstest;

use super::*;

mod traffic;

#[rstest]
#[case(1)]
#[case(2)]
#[case(3)]
#[case(4)]
#[case(5)]
#[case(6)]
#[case(7)]
#[case(8)]
#[case(9)]
#[case(10)]
#[case(11)]
#[case(12)]
#[case(13)]
fn shipped_stage(#[case] number: u8) {
    let mut stage = Stage::load(number).expect("the stage and its atlas must load");
    let mut frame = vec![0; WIDTH * HEIGHT * 4];
    stage.draw(&mut frame, 0);
    assert!(
        frame
            .as_chunks::<4>()
            .0
            .iter()
            .all(|p| p.last() == Some(&255)),
        "the opening viewport must be opaque"
    );
    let start = frame.clone();
    stage.draw(&mut frame, 91);
    assert!(
        frame != start,
        "stage {number} should move with a fixed camera"
    );
    stage.draw(&mut frame, 0);
    assert!(
        frame == start,
        "the same animation tick should reproduce the same image"
    );
    stage.pan(-999, -20000);
    assert_eq!(
        stage.origin,
        (0, 0),
        "camera must stop at the north-west corner"
    );
    stage.draw(&mut frame, 0);
    assert!(frame != start, "the finale must differ from the opening");
    stage.pan(999, 20000);
    assert_eq!(
        stage.origin,
        (288, stage.bottom()),
        "camera must stop at the south-east corner"
    );
}

#[rstest]
#[case(&[1])]
#[case(&[1,3])]
#[case(&[1,0x8000_0001])]
fn invalid_tiles(#[case] data: &[usize]) {
    let mut cells = [None; 2];
    assert!(
        resolve_layer(&mut cells, data, 2).is_err(),
        "reject malformed tile data {data:?}"
    );
}

#[test]
fn bridge_over_train() {
    let mut stage = Stage::load(3).expect("load Pilbara");
    let mut frame = vec![0; WIDTH * HEIGHT * 4];
    stage.origin = (144, 5952);
    stage.draw(&mut frame, 730);
    let mut terrain = vec![0; frame.len()];
    stage.draw_plane(&mut terrain, false);
    let centre = 320 * WIDTH * 4;
    assert_ne!(
        frame.get(centre..centre + WIDTH * 4),
        terrain.get(centre..centre + WIDTH * 4),
        "the crossing must cover the tracks"
    );
    stage.draw_plane(&mut terrain, true);
    assert_eq!(
        frame.get(centre..centre + WIDTH * 4),
        terrain.get(centre..centre + WIDTH * 4),
        "the train must pass below the bridge"
    );
    assert!(
        frame != terrain,
        "a moving wagon must be visible beside the bridge"
    );
}

/// Compare a horizontal span without counting motion elsewhere on screen.
fn row_changed(before: &[u8], after: &[u8], row: usize, columns: std::ops::Range<usize>) -> bool {
    let start = (row * WIDTH + columns.start) * 4;
    let end = (row * WIDTH + columns.end) * 4;
    before.get(start..end).expect("visible comparison span")
        != after.get(start..end).expect("same span in second frame")
}

// The 120-pixel train lies between the independently flashing portal signals.
const TRAIN: std::ops::Range<usize> = 180..300;

/// The engine shows through the open truss, while both steel beams hide it.
#[test]
fn ore_train_under_the_open_gantry() {
    let mut stage = Stage::load(3).expect("load the Pilbara gantry");
    stage.origin = (144, 2816);
    let mut empty = vec![0; WIDTH * HEIGHT * 4];
    let mut occupied = empty.clone();
    stage.draw(&mut empty, 1300);
    stage.draw(&mut occupied, 1467);
    let visible = |y: usize| row_changed(&empty, &occupied, y - stage.origin.1, TRAIN);
    assert!(
        visible(3128),
        "the open lattice must reveal the passing locomotive"
    );
    for beam in [3068, 3184] {
        assert!(
            !visible(beam),
            "the steelwork on row {beam} must obscure the locomotive"
        );
    }
}

/// Compare the empty track with the same view as each vehicle enters the mine.
#[rstest]
#[case::locomotive(1979)]
#[case::first_wagon(2043)]
#[case::last_wagon(1595)]
fn tunnel_covers_only_the_part_of_the_train_inside(#[case] tick: u32) {
    const PORTAL: usize = 1088;
    const LIP: usize = 256;
    let mut stage = Stage::load(3).expect("load the Pilbara mine");
    stage.origin = (144, PORTAL - LIP);
    let mut empty = vec![0; WIDTH * HEIGHT * 4];
    stage.draw(&mut empty, 1770);
    let mut occupied = vec![0; empty.len()];
    stage.draw(&mut occupied, tick);
    let changed = |row| row_changed(&empty, &occupied, row, TRAIN);
    assert!(
        changed(LIP),
        "the approaching train must reach the lip at tick {tick}"
    );
    assert!(
        !(0..LIP).any(changed),
        "the roof must cover the train up to the tunnel mouth at tick {tick}"
    );
}

/// Follow the tail coupling under the beam and check the route's reset point.
#[test]
fn ore_train_clears_the_portal_and_stays_out_of_the_pit() {
    let mut stage = Stage::load(3).expect("load the mine");
    stage.origin = (144, 832);
    let mut empty = vec![0; WIDTH * HEIGHT * 4];
    let mut tail = vec![0; empty.len()];
    stage.draw(&mut empty, 1770);
    stage.draw(&mut tail, 1623);
    assert!(
        (256..288).any(|y| row_changed(&empty, &tail, y, TRAIN)),
        "the last coupling should still be entering the tunnel"
    );
    stage.draw(&mut tail, 1637);
    assert!(
        !(0..HEIGHT).any(|y| row_changed(&empty, &tail, y, TRAIN)),
        "the last coupling and its shadow should be hidden"
    );
    stage.origin = (144, 0);
    stage.draw(&mut empty, 1770);
    for tick in [1754, 1755, 2138, 2139] {
        stage.draw(&mut tail, tick);
        assert!(
            !(288..HEIGHT).any(|y| row_changed(&empty, &tail, y, 180..310)),
            "a train or shadow appeared in the arena at tick {tick}"
        );
    }
}

/// Match the train's four-pixel advance per tick so only its blades can move.
#[rstest]
#[case::front_fan(314)]
#[case::rear_fan(372)]
fn locomotive_fans_turn_within_the_roof(#[case] hub: usize) {
    let mut stage = Stage::load(3).expect("load the ore train");
    stage.origin = (144, 6636);
    let mut before = vec![0; WIDTH * HEIGHT * 4];
    stage.draw(&mut before, 512);
    stage.pan(0, -8);
    let mut after = vec![0; before.len()];
    stage.draw(&mut after, 514);
    let changed = |row| row_changed(&before, &after, row, 216..264);
    assert!(
        !(228..254).any(changed),
        "camera must stay locked to the cab"
    );
    assert!(
        (hub - 18..hub + 18).filter(|&y| changed(y)).count() > 12,
        "the blades around row {hub} should turn independently of the train"
    );
}

#[rstest]
#[case::farms(1, 6904)]
#[case::paddocks(1, 2096)]
#[case::foam(2, 2490)]
#[case::pool(2, 4896)]
#[case::tunnel(3, 832)]
#[case::gantry(3, 2816)]
#[case::windpump(3, 8070)]
#[case::bridge(4, 6406)]
#[case::timing_board(5, 38)]
#[case::rooftop_fans(6, 3000)]
#[case::class(6, 4230)]
#[case::harbour(6, 6780)]
#[case::freight(8, 1376)]
#[case::spillway(9, 3850)]
#[case::pylons(9, 6900)]
#[case::crane(10, 688)]
#[case::ice(11, 8500)]
#[case::condensers(12, 3420)]
#[case::flight_deck(13, 761)]
#[case::lava(13, 3872)]
fn sub_tile_pan(#[case] number: u8, #[case] y: usize) {
    let mut stage = Stage::load(number).expect("load a working stage");
    stage.origin = (144, y);
    let mut before = vec![0; WIDTH * HEIGHT * 4];
    stage.draw(&mut before, 193);
    stage.pan(7, -5);
    let mut after = vec![0; before.len()];
    stage.draw(&mut after, 193);
    for (a, b) in before
        .as_chunks::<{ WIDTH * 4 }>()
        .0
        .iter()
        .zip(after.as_chunks::<{ WIDTH * 4 }>().0.iter().skip(5))
    {
        assert!(
            a.get(28..) == b.get(..WIDTH * 4 - 28),
            "stage {number} must preserve overlapping pixels at tick 193"
        );
    }
}

/// Frame a landmark without admitting changes from the water or lava beneath it.
fn landmark_view(number: u8, centre: (usize, usize)) -> Stage {
    let mut stage = Stage::load(number).expect("load animated landmark");
    stage.origin = (
        centre.0.saturating_sub(WIDTH >> 1).min(stage.width - WIDTH),
        centre.1.saturating_sub(HEIGHT >> 1).min(stage.bottom()),
    );
    stage.surface = None;
    stage
}

/// The lower half of every condenser is visible, even under the skywalk.
#[rstest]
#[case::skywalk(&[335], [3141, 3199])]
#[case::north_roof(&[71, 143], [3665, 3723])]
#[case::south_roof(&[95, 163], [5025, 5081])]
#[case::pier(&[624, 702], [5566, 5630])]
fn hong_kong_condensers(#[case] columns: &[usize], #[case] rows: [usize; 2]) {
    let left = *columns.first().expect("a bank needs at least one column");
    let [north, _] = rows;
    let stage = landmark_view(6, (left, north));
    let mut before = vec![0; WIDTH * HEIGHT * 4];
    let mut after = before.clone();
    stage.draw(&mut before, 0);
    stage.draw(&mut after, 6);
    for &column in columns {
        for row in rows {
            let x = column - stage.origin.0;
            let y = row - stage.origin.1;
            let changed = |dy, span| row_changed(&before, &after, y + dy, span);
            assert!(
                (6..18).filter(|&dy| changed(dy, x - 16..x + 16)).count() >= 8,
                "the blades at ({column}, {row}) must turn"
            );
            assert!(
                !changed(0, x - 3..x + 3) && !changed(28, x - 12..x + 12),
                "the hub and housing at ({column}, {row}) must stay fixed"
            );
        }
    }
}

/// A foreground tile contains both the beam and part of the fan below it.
#[test]
fn skywalk_occludes_the_upper_blades() {
    let stage = landmark_view(6, (335, 3142));
    let mut roof = vec![0; WIDTH * HEIGHT * 4];
    stage.draw_plane(&mut roof, false);
    stage.draw_plane(&mut roof, true);
    let mut frame = roof.clone();
    stage.draw(&mut frame, 4);
    let edge = HEIGHT >> 1;
    let centre = WIDTH >> 1;
    let changed = |row| row_changed(&roof, &frame, row, centre - 33..centre + 33);
    assert!(
        (edge..edge + 22).any(changed),
        "the exposed half of the fan must be visible below the skywalk"
    );
    assert!(
        !(edge - 26..edge).any(changed),
        "the blades must leave the painted skywalk intact"
    );
}

/// A passing ash or mist sprite alone must not count as a flashing lamp.
#[rstest]
#[case::buoy(9, (208, 6970))]
#[case::pylon(9, (400, 7052))]
#[case::carrier_bridge(13, (398, 314))]
#[case::carrier_deck(13, (206, 1198))]
#[case::carrier_stern(13, (398, 1608))]
fn warning_light(#[case] number: u8, #[case] centre: (usize, usize)) {
    let stage = landmark_view(number, centre);
    let mut frame = vec![0; WIDTH * HEIGHT * 4];
    let x = centre.0 - stage.origin.0;
    let y = centre.1 - stage.origin.1;
    let mut dim = u8::MAX;
    let mut bright = u8::MIN;
    for tick in (0..160).step_by(11) {
        stage.draw(&mut frame, tick);
        let red = *frame.get((y * WIDTH + x) * 4).expect("visible lamp");
        dim = dim.min(red);
        bright = bright.max(red);
    }
    assert!(
        bright > 200 && bright - dim > 80,
        "lamp at {centre:?} on stage {number} needs a bright and dim phase, got {dim}–{bright}"
    );
}

/// Compare two poses at an actual point on the shipped map.
#[rstest]
#[case::grazing_ewe(1, (222, 2192), (0, 154))]
#[case::lamb(1, (658, 2338), (0, 105))]
#[case::south_paddock(1, (194, 2684), (0, 145))]
#[case::ore_hauler(3, (250, 52), (0, 124))]
#[case::bucket_wheel(3, (206, 536), (0, 21))]
#[case::ore_chute(3, (504, 154), (0, 29))]
#[case::windpump(3, (206, 8283), (0, 10))]
#[case::windpump_shadow(3, (270, 8366), (0, 10))]
#[case::walkway(4, (393, 605), (0, 54))]
#[case::timing_gate(5, (416, 438), (0, 18))]
#[case::rotor(6, (180, 616), (0, 5))]
#[case::wan_chai(6, (296, 1626), (0, 47))]
#[case::flat(6, (60, 1008), (0, 68))]
#[case::tai_chi(6, (356, 4366), (0, 136))]
#[case::clock(6, (156, 6310), (0, 250))]
#[case::spray(9, (225, 4206), (0, 29))]
#[case::russian_flag(9, (315, 5504), (0, 29))]
#[case::alaskan_flag(9, (477, 5568), (0, 29))]
#[case::street_light(11, (444, 3644), (0, 85))]
#[case::beacon(12, (96, 110), (40, 120))]
#[case::fan(12, (168, 3612), (0, 10))]
#[case::window(12, (580, 3966), (93, 301))]
fn working_landmark(#[case] number: u8, #[case] centre: (usize, usize), #[case] times: (u32, u32)) {
    let stage = landmark_view(number, centre);
    let mut before = vec![0; WIDTH * HEIGHT * 4];
    let mut after = before.clone();
    stage.draw(&mut before, times.0);
    stage.draw(&mut after, times.1);
    let x = centre.0 - stage.origin.0;
    let y = centre.1 - stage.origin.1;
    let changed = (y - 14..y + 14).any(|row| row_changed(&before, &after, row, x - 24..x + 24));
    assert!(
        changed,
        "no visible animation at {centre:?} on stage {number}"
    );
}
