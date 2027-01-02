//! Check externally observable scheduling, reflection and movement.

use nadir_danmaku::{Bearing, Fan, Flight, FlightPath, Input, Muzzle, Pattern, Rule, Shot, Timing};
use rstest::{fixture, rstest};

/// Test a two-shot wave whose return starts on the last tick of a cycle.
#[fixture]
fn firing() -> Rule {
    Rule {
        timing: Timing {
            at: 0,
            every: 179,
            times: 2,
        },
        muzzle: Muzzle { x: 4, y: 16 },
        shot: Shot::Dart,
        fan: Fan {
            count: 2,
            step: 15,
            bearing: Bearing::Fixed(0),
            turn: 10,
        },
        speed: 120,
    }
}

#[rstest]
fn zero_tick_fires_before_motion_and_cues_wrap(firing: Rule) {
    let pattern = Pattern::new(180, vec![firing]).expect("finite two-shot fan");
    let mut flight = Flight::new(pattern, FlightPath::Tern, 0);
    assert_eq!(
        flight.warnings().count(),
        0,
        "opening shots have no pre-roll"
    );
    flight.step(Input::default()).expect("tick one");
    let [left, right] = flight.bullets() else {
        panic!("both newborns should be active after their first move")
    };
    assert_eq!(
        (left.id, right.id, left.age),
        (1, 2, 1),
        "leftmost child leads"
    );
    assert!(
        left.position.x < 124.0 && right.position.x > 124.0,
        "fan straddles the tick-zero muzzle"
    );
    assert_eq!(
        left.position.y, right.position.y,
        "even fan shares its forward displacement"
    );
    for _ in 1..179 {
        flight
            .step(Input::default())
            .expect("complete approach to seam");
    }
    let cue = flight
        .warnings()
        .next()
        .expect("next cycle begins on the following tick");
    assert_eq!(
        cue.in_ticks, 1,
        "a firing gun may already be cueing its next shot"
    );
    flight.step(Input::default()).expect("last volley");
    flight.step(Input::default()).expect("repeat opener");
    assert_eq!(
        flight.serial(),
        6,
        "both bursts straddle the cycle boundary"
    );
}

#[rstest]
fn movement_clamps_diagonals_without_speeding_up(firing: Rule) {
    let pattern = Pattern::new(180, vec![firing]).expect("valid schedule");
    let mut flight = Flight::new(pattern, FlightPath::Tern, 0);
    let movement = Input::new(1, 1, true).expect("diagonal hold");
    flight.step(movement).expect("single step");
    let point = flight.player().position;
    assert!(
        (121.06..121.07).contains(&point.x),
        "diagonal focus uses normalized speed"
    );
    for _ in 0..135 {
        flight.step(movement).expect("move to corner");
    }
    assert_eq!(flight.player().position.x, 234.0, "six-pixel right margin");
    assert_eq!(flight.player().position.y, 314.0, "six-pixel bottom margin");
}
