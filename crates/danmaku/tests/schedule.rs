//! Compare compact firing rules to an independent timetable and test live bounds.

use nadir_danmaku::{CUE_TICKS, Flight, FlightPath, Input, Pattern, Rule, Shot, Timing};
use proptest::prelude::*;
use rstest::rstest;

proptest! {
    /// Materialize trigger ticks, including the next cycle's first, independently
    /// of the ordinal and cue arithmetic. A cue always refers to a future release.
    #[test]
    fn cues_and_releases_follow_a_finite_timetable(
        first in 0_u16..720,
        interval in 1_u16..=720,
        limit in 1_usize..=512,
        seed in any::<u32>()
    ) {
        let triggers: Vec<_> = (first..720).step_by(usize::from(interval)).take(limit).collect();
        let times = u16::try_from(triggers.len()).expect("up to 512 triggers");
        let gun = Rule {
            timing: Timing { at: first, every: interval, times },
            ..Rule::single(Shot::Dart, first, 240)
        };
        let pattern = Pattern::new(720, vec![gun]).expect("each trigger fits in the cycle");
        let mut field = Flight::new(pattern, FlightPath::Tern, seed);
        let later = std::iter::once(720 + first);
        let mut events = triggers.into_iter().chain(later).peekable();
        let mut fired = 0_u64;
        for now in 0..720 {
            if events.next_if_eq(&now).is_some() {
                fired += 1;
            }
            let next = *events.peek().expect("next cycle provides a sentinel");
            let distance = u32::from(next - now);
            let expected = (distance <= CUE_TICKS).then_some(distance);
            let cue = field.warnings().next().map(|item| item.in_ticks);
            prop_assert_eq!(cue, expected, "cue at tick {}", now);
            field.step(Input::default()).expect("one cycle fits");
            prop_assert_eq!(field.serial(), fired, "release on tick {}", now);
        }
    }

    /// Replay movement drawn from all eighteen supported controls. Long holds
    /// must saturate each edge, never push through it, even when facing a corner.
    #[test]
    fn every_hold_remains_in_bounds(
        seed in any::<u32>(),
        moves in prop::collection::vec((-1_i8..=1, -1_i8..=1, any::<bool>(), 1_u16..=190), 1..12)
    ) {
        let rule = Rule::single(Shot::Round, 0, 120);
        let pattern = Pattern::new(90, vec![rule]).expect("slow attack");
        let mut flight = Flight::new(pattern, FlightPath::Manta, seed);
        for (dx, dy, focus, ticks) in moves {
            let input = Input::new(dx, dy, focus).expect("valid controls");
            prop_assert_eq!(input.components(), (dx, dy, focus), "control round trip");
            for _ in 0..ticks {
                flight.step(input).expect("bounded hold");
                let pilot = flight.player();
                prop_assert_eq!(pilot.focus, focus, "current focus");
                prop_assert!((6.0..=234.0).contains(&pilot.position.x), "outside horizontal rails");
                prop_assert!((6.0..=314.0).contains(&pilot.position.y), "outside vertical rails");
            }
        }
    }
}

#[rstest]
fn only_digital_input_pairs_are_accepted() {
    for x in i8::MIN..=i8::MAX {
        for y in i8::MIN..=i8::MAX {
            let valid = x.unsigned_abs() <= 1 && y.unsigned_abs() <= 1;
            assert_eq!(
                Input::new(x, y, false).is_ok(),
                valid,
                "axis pair ({x}, {y})"
            );
        }
    }
}

#[rstest]
#[case::too_many_births(720, 513, "cycle budget of at most 512 shots")]
#[case::overlap(180, 301, "six-second budget of at most 600 shots")]
fn reject_excess_before_any_shots_leave_the_field(
    #[case] cycle: u16,
    #[case] births: u16,
    #[case] reason: &str,
) {
    let mut double = Rule::single(Shot::Round, 0, 240);
    double.timing.times = births.div_euclid(2);
    double.fan.count = 2;
    double.fan.step = 10;
    let last = Rule::single(Shot::Round, 1, 240);
    assert!(
        Pattern::new(cycle, vec![double]).is_ok(),
        "one fewer birth fits"
    );
    let error =
        Pattern::new(cycle, vec![double, last]).expect_err("one additional shot is excessive");
    assert_eq!(error.expectation(), reason, "enforce the binding budget");
}

#[rstest]
fn the_full_six_second_reservation_fits_across_seams() {
    let mut rule = Rule::single(Shot::Round, 0, 1);
    rule.fan.count = 30;
    rule.fan.step = 8;
    rule.timing.times = 10;
    let pattern = Pattern::new(180, vec![rule]).expect("ten volleys per cycle");
    assert_eq!(pattern.capacity(), 600, "two sets of ten volleys");
    let mut flight = Flight::new(pattern, FlightPath::Bastion, 0);
    for _ in 0..359 {
        flight.step(Input::default()).expect("fill both cycles");
    }
    assert_eq!(
        flight.bullets().len(),
        600,
        "all volleys survive the first 359 ticks"
    );
    flight
        .step(Input::default())
        .expect("retire the first volley");
    assert_eq!(
        flight.bullets().len(),
        570,
        "retire age 360 before another release"
    );
    flight.step(Input::default()).expect("first replacement");
    assert_eq!(flight.serial(), 630, "third cycle fires normally");
    assert_eq!(
        flight.bullets().len(),
        570,
        "one volley enters and one retires"
    );
}
