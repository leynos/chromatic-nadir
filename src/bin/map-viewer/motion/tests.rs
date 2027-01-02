//! Check segment timing, invalid input and clipping against opaque terrain.

use rstest::rstest;

use super::*;

#[rstest]
#[case(0, 12)]
#[case(2, 8)]
#[case(4, 4)]
#[case(6, 7)]
fn path_segments(#[case] time: u32, #[case] expected: i64) {
    let track = Track {
        kind: "load".into(),
        points: vec![
            Point { x: 12, y: 2 },
            Point { x: 4, y: 2 },
            Point { x: 10, y: 2 },
        ],
        phase: 0,
        ticks: 8,
        frames: 1,
        playback: Playback::Loop(1),
        plane: Plane::Ground,
    };
    let (position, _) = track.pose(time).expect("valid point");
    assert_eq!(
        position.x, expected,
        "time {time} must address the correct segment"
    );
}

/// Build one valid moving strip before varying a single property.
#[rstest::fixture]
fn walker() -> Actor {
    Actor {
        name: "pedestrian".into(),
        kind: "walker".into(),
        origin: Point::default(),
        polyline: vec![Point::default(), Point { x: 32, y: -64 }],
        properties: vec![],
        visible: true,
    }
}

/// Assign Tiled integer properties as they appear in the asset.
fn timed(mut actor: Actor, properties: &[(&str, u32)]) -> Result<Track> {
    actor.properties = properties
        .iter()
        .map(|&(name, value)| Property {
            name: name.into(),
            value,
        })
        .collect();
    actor.into_track()
}

#[rstest]
#[case(0, 0)]
#[case(1, 1)]
#[case(36001, 0)]
fn timing_errors(walker: Actor, #[case] ticks: u32, #[case] phase: u32) {
    assert!(
        timed(walker, &[("ticks", ticks), ("phase", phase)]).is_err(),
        "reject period {ticks} with phase {phase}"
    );
}

#[rstest]
#[case("frames", 0)]
#[case("frames", 65)]
#[case("cycles", 0)]
#[case("cycles", 257)]
#[case("deck", 2)]
#[case("steer", 1)]
#[case("steer", 7)]
fn bad_strip_property(walker: Actor, #[case] key: &str, #[case] value: u32) {
    let props = [("ticks", 64), ("phase", 0), (key, value)];
    assert!(
        timed(walker, &props).is_err(),
        "reject {key} = {value} on a still sprite"
    );
}

#[rstest]
#[case(0, 0)]
#[case(3, 0)]
#[case(4, 1)]
#[case(31, 7)]
#[case(32, 0)]
#[case(63, 7)]
fn multiple_steps(walker: Actor, #[case] time: u32, #[case] expected: u32) {
    let props = [("ticks", 64), ("phase", 0), ("cycles", 2), ("frames", 8)];
    let actor = timed(walker, &props).expect("two steps along one path");
    let (at, cel) = actor.pose(time).expect("walking pose");
    assert_eq!(cel, expected, "select the correct footfall at tick {time}");
    assert_eq!(
        at.y,
        -i64::from(time),
        "a new footfall must not reset the path"
    );
}

#[rstest]
#[case(0, 0)]
#[case(4, 4)]
#[case(8, 6)]
fn turning(mut walker: Actor, #[case] time: u32, #[case] expected: u32) {
    walker.polyline = vec![
        Point::default(),
        Point { x: -8, y: -8 },
        Point { x: -8, y: -16 },
        Point { x: -4, y: -24 },
    ];
    let props = [("ticks", 12), ("phase", 0), ("frames", 9), ("steer", 1)];
    let actor = timed(walker, &props).expect("the track goes north");
    let (_, cel) = actor.pose(time).expect("valid train pose");
    assert_eq!(
        cel, expected,
        "the vehicle must follow segment direction at {time}"
    );
}

#[rstest]
#[case(16, 1, -64)]
#[case(17, 2, -64)]
#[case(17, 1, 0)]
#[case(17, 1, 64)]
fn invalid_turns(mut walker: Actor, #[case] frames: u32, #[case] cycles: u32, #[case] y: i64) {
    walker.polyline.last_mut().expect("route end").y = y;
    let props = [
        ("ticks", 64),
        ("phase", 0),
        ("frames", frames),
        ("steer", 1),
        ("cycles", cycles),
    ];
    assert!(
        timed(walker, &props).is_err(),
        "reject {frames} poses with {cycles} cycles and y {y}"
    );
}
