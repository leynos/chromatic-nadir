//! Exercise boundary states that would take years of real-time play to reach.

use std::convert::Infallible;

use rstest::rstest;

use super::Flight;
use crate::{ClockExhausted, DriveError, FlightPath, Input, Pattern, Rule, Shot, Stop, drive};

#[rstest]
fn no_partial_step_or_callback_when_the_clock_would_wrap() {
    let pattern = Pattern::new(1, vec![Rule::single(Shot::Dart, 0, 1)]).expect("valid stream");
    let mut flight = Flight::new(pattern, FlightPath::Ace, 7);
    flight.tick = u32::MAX - 1;
    let mut pilot = |_: &Flight| Err("unexpected decision");
    let mut observer = |_: &Flight| Err("unexpected observation");
    let result = drive(&mut flight, Stop::Horizon(2), &mut pilot, &mut observer);
    assert_eq!(
        result,
        Err(DriveError::Clock(ClockExhausted)),
        "fail before delivering a boundary"
    );
    assert_eq!(flight.serial(), 0, "overflow cannot fire the gun");
    flight
        .step(Input::default())
        .expect("the final step still fits");
    let last = flight.clone();
    assert_eq!(last.tick(), u32::MAX, "absolute final boundary");
    assert_eq!(
        flight.step(Input::default()),
        Err(ClockExhausted),
        "no tick after the maximum"
    );
    assert_eq!(flight, last, "no change to enemy, pilot or live bullets");
    let mut seen = Vec::new();
    let mut record = |view: &Flight| {
        seen.push(view.tick());
        Ok::<_, Infallible>(())
    };
    drive(&mut flight, Stop::Horizon(0), &mut pilot, &mut record).expect("a read still fits");
    assert_eq!(seen, [u32::MAX], "last state is observable");
}

#[rstest]
#[case::fresh(0)]
#[case::live(50)]
fn branching_keeps_the_validated_reservation(#[case] tick: u32) {
    let pattern = Pattern::new(1, vec![Rule::single(Shot::Dart, 0, 1)]).expect("bounded stream");
    let capacity = pattern.capacity();
    let mut initial = Flight::new(pattern, FlightPath::Ace, 7);
    for _ in 0..tick {
        initial
            .step(Input::default())
            .expect("advance to checkpoint");
    }
    let mut branch = initial.clone();
    let reserved = branch.bullets.capacity();
    assert!(
        reserved >= capacity,
        "a branch needs {capacity} slots but got {reserved}"
    );
    for _ in 0..720 {
        branch.step(Input::default()).expect("two lifetimes");
    }
    assert_eq!(
        branch.bullets.capacity(),
        reserved,
        "no growth on the hot path"
    );
    assert_eq!(initial.tick(), tick, "checkpoint unchanged");
}
