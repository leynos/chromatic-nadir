//! Exercise registration, occlusion, palette ranges and source clipping.

use rstest::rstest;

use super::*;
use crate::stage::HEIGHT;

/// Only the surface pass should be able to change these terrain samples.
fn changed(stage: &Stage, tick: u32) -> usize {
    let mut frame = vec![0; WIDTH * HEIGHT * 4];
    stage.draw_plane(&mut frame, false);
    let original = frame.clone();
    stage.draw_surface(&mut frame, tick);
    frame
        .as_chunks::<4>()
        .0
        .iter()
        .zip(original.as_chunks::<4>().0)
        .filter(|(a, b)| a != b)
        .count()
}

#[rstest]
#[case::river(4, (160, 860))]
#[case::reflections(6, (192, 8022))]
#[case::shipyard(8, (0, 8980))]
#[case::basin(10, (144, 3900))]
#[case::floe(11, (288, 8520))]
#[case::magma(13, (80, 3680))]
fn active_palette(#[case] number: u8, #[case] origin: (usize, usize)) {
    let mut stage = Stage::load(number).expect("load animated terrain");
    stage.origin = origin;
    let mut first = vec![0; WIDTH * HEIGHT * 4];
    stage.draw_plane(&mut first, false);
    let mut later = first.clone();
    stage.draw_surface(&mut first, 7);
    stage.draw_surface(&mut later, 39);
    assert!(first != later, "stage {number} needs travelling colour");
    assert!(
        changed(&stage, 39) > 3000,
        "stage {number} needs a visible surface"
    );
}

#[test]
fn bondi_pool_shimmers_without_surf() {
    let stage = Stage::load(2).expect("open Bondi");
    let pool = stage.surface.as_ref().expect("Bondi needs a stencil");
    for (x, y) in [(200, 2535), (208, 2678), (126, 2592), (260, 2623)] {
        assert!(
            pool.texel(&stage, x, y).is_none(),
            "pool rim or ladder at ({x}, {y}) must stay still"
        );
    }
    for (x, y) in [(227, 2550), (203, 2605), (139, 2650)] {
        let water = pool.texel(&stage, x, y).expect("water inside pool");
        let mut colours = std::collections::HashSet::new();
        for time in (0..128).step_by(4) {
            let at = Sample { x, y, time };
            assert_eq!(
                pool.material.displacement(at, water.mask),
                0,
                "waves must not distort the pool lanes at ({x}, {y})"
            );
            colours.insert(pool.colour(&stage, at));
        }
        assert!(colours.len() > 1, "pool water at ({x}, {y}) must shimmer");
    }
}

#[test]
fn dry_furniture_beside_moving_surf() {
    let mut stage = Stage::load(2).expect("open Bondi");
    stage.origin = (156, 2520);
    let mut frame = vec![0; WIDTH * HEIGHT * 4];
    stage.draw_plane(&mut frame, false);
    let beach = frame.clone();
    let surface = stage.surface.as_ref().expect("Bondi has surf");
    let mut positions = std::collections::HashSet::new();
    for time in [0, 19, 37, 88, 123, 225] {
        stage.draw_surface(&mut frame, time);
        let sample = Sample {
            x: 250,
            y: 1330,
            time: usize::try_from(time).expect("short tick"),
        };
        let water = surface
            .texel(&stage, sample.x, sample.y)
            .expect("shoreline pixel");
        positions.insert(surface.material.displacement(sample, water.mask));
        for (row, still) in frame
            .as_chunks::<{ WIDTH * 4 }>()
            .0
            .iter()
            .zip(beach.as_chunks::<{ WIDTH * 4 }>().0)
        {
            assert_eq!(
                row.get(..124 * 4),
                still.get(..124 * 4),
                "furniture moved at tick {time}"
            );
        }
    }
    assert!(positions.len() > 1, "foam should move across the shoreline");
    assert!(
        frame != beach,
        "water must still visibly change beside the umbrellas"
    );
}

#[test]
fn victoria_harbour_moves_the_reflections_but_not_the_ferry() {
    let stage = Stage::load(6).expect("open Hong Kong");
    let water = stage.surface.as_ref().expect("harbour stencil");
    for (x, y) in [(321, 3169), (358, 3791), (237, 4496)] {
        let local = water.texel(&stage, x, y).expect("open harbour water");
        let refracted = (0..1024).step_by(4).any(|time| {
            let at = Sample { x, y, time };
            let still = water.material.cycle(local, at);
            let colour = water.colour(&stage, at).expect("wet reflection");
            colour.iter().zip(still).any(|(a, b)| a.abs_diff(b) > 40)
        });
        assert!(refracted, "reflection at ({x}, {y}) must shift sideways");
    }
    for (x, y) in [(178, 3411), (153, 3324), (209, 3951)] {
        assert!(
            water.texel(&stage, x, y).is_none(),
            "keep the moored ferry and piers out of the ripple pass at ({x}, {y})"
        );
    }
}

#[test]
fn bering_spillways_keep_the_concrete_still() {
    let stage = Stage::load(9).expect("open the dam");
    let water = stage
        .surface
        .as_ref()
        .expect("Bering Strait needs a stencil");
    for (x, y) in [(139, 2018), (226, 1963), (75, 2804), (218, 2846)] {
        assert!(
            water.texel(&stage, x, y).is_none(),
            "concrete at ({x}, {y}) must be outside the foam"
        );
    }
    for (x, y) in [
        (100, 2063),
        (165, 2013),
        (268, 1987),
        (350, 1957),
        (90, 2718),
        (189, 2776),
        (294, 2816),
        (355, 2837),
    ] {
        let colours = (0..64)
            .filter_map(|time| water.colour(&stage, Sample { x, y, time }))
            .collect::<std::collections::HashSet<_>>();
        assert!(colours.len() > 1, "foam at ({x}, {y}) must flow");
    }
}

#[test]
fn carrier_keeps_its_painted_warning_stripes() {
    let stage = Stage::load(13).expect("open the carrier");
    let surface = stage
        .surface
        .as_ref()
        .expect("the carrier flies above lava");
    for y in 150..780 {
        assert!(
            (130..230).all(|x| surface.texel(&stage, x, y).is_none()),
            "deck row {y} must be static"
        );
    }
}

#[test]
fn heat_cycle_changes_hue_without_displacing_the_source() {
    let source = Texel {
        colour: [151, 92, 29],
        mask: 192,
    };
    let colours = (0..=64)
        .step_by(4)
        .map(|time| Material::Magma.cycle(source, Sample { x: 55, y: 34, time }))
        .collect::<Vec<_>>();
    assert_eq!(colours.first(), colours.last(), "heat ramp must wrap");
    assert!(
        colours
            .iter()
            .any(|[r, g, b]| *r > 204 && *g > 171 && *b > 60),
        "molten highlights must reach yellow"
    );
    assert!(
        colours
            .iter()
            .any(|[r, g, b]| *r < 110 && *g < 68 && *b < 25),
        "the same pixel must cool to a deep red"
    );
}

#[test]
fn surf_preserves_the_dry_side_of_the_boundary() {
    let stage = Stage::load(2).expect("load coast for source clipping");
    let surface = stage.surface.as_ref().expect("Bondi has a surf stencil");
    let y = 1330;
    let x = (180..300)
        .find(|&u| surface.texel(&stage, u, y).is_some())
        .expect("a sea edge");
    let here = surface.texel(&stage, x, y).expect("first wet texel");
    let at = (0..512)
        .map(|time| Sample { x, y, time })
        .find(|&pos| surface.material.displacement(pos, here.mask) < 0)
        .expect("the wave must try to sample dry sand");
    assert_eq!(
        surface.colour(&stage, at),
        Some(surface.material.cycle(here, at)),
        "replace a dry source with the local wet colour"
    );
}

#[rstest]
#[case::west(1600, 119)]
#[case::east(3200, 258)]
fn rail_continuity(#[case] seam: usize, #[case] centre: usize) {
    let stage = Stage::load(5).expect("load the circuit");
    let surface = stage.surface.as_ref().expect("animated guide rails");
    for y in [seam - 54, seam - 1, seam, seam + 54] {
        for rail in [centre - 68, centre + 68] {
            assert!(
                (rail - 15..=rail + 15)
                    .any(|x| surface.texel(&stage, x, y).is_some_and(|t| t.mask == 255)),
                "missing track light near column {rail} in row {y}"
            );
        }
    }
}
