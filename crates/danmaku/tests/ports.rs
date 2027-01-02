//! Check state ownership, input timing and partial failures through the driving port.

use std::convert::Infallible;

use nadir_danmaku::{
    DriveError,
    Flight,
    FlightPath,
    Hit,
    Input,
    Muzzle,
    Pattern,
    PatternError,
    Rule,
    Shot,
    Stop,
    drive,
};
use rstest::{fixture, rstest};

/// This single dart grazes the stationary pilot only between ticks 6 and 7.
#[fixture]
fn grazing() -> Result<Flight, PatternError> {
    let rule = Rule {
        muzzle: Muzzle { x: 4, y: 160 },
        ..Rule::single(Shot::Dart, 0, 240)
    };
    let pattern = Pattern::new(720, vec![rule])?;
    Ok(Flight::new(pattern, FlightPath::Bastion, 0))
}

#[rstest]
#[case::initial(Stop::Horizon(0), 0)]
#[case::before(Stop::FirstHit(6), 6)]
#[case::grazing(Stop::FirstHit(15), 7)]
#[case::after(Stop::Horizon(15), 15)]
fn every_boundary_is_observed(
    grazing: Result<Flight, PatternError>,
    #[case] stop: Stop,
    #[case] end: u32,
) {
    let mut target = grazing.expect("one legal dart");
    let mut seen = Vec::new();
    let mut decided = Vec::new();
    let mut pilot = |view: &Flight| {
        decided.push(view.tick());
        Ok::<_, Infallible>(Input::default())
    };
    let mut record = |view: &Flight| {
        seen.push(view.tick());
        Ok::<_, Infallible>(())
    };
    drive(&mut target, stop, &mut pilot, &mut record).expect("bounded run");
    assert_eq!(
        seen,
        (0..=end).collect::<Vec<_>>(),
        "observe before and after input"
    );
    assert_eq!(
        decided,
        (0..end).collect::<Vec<_>>(),
        "one decision per move"
    );
    let impact = (end >= 7).then_some(Hit { tick: 7, id: 1 });
    assert_eq!(
        target.hit(),
        impact,
        "the grazing dart must resolve on step seven"
    );
}

#[rstest]
fn first_hit_mode_stops_at_an_existing_hit(grazing: Result<Flight, PatternError>) {
    let mut target = grazing.expect("one legal dart");
    for _ in 0..7 {
        target.step(Input::default()).expect("seven steps");
    }
    assert!(
        target.hit().is_some(),
        "the checkpoint has already been hit"
    );
    let mut seen = Vec::new();
    let mut observer = |view: &Flight| {
        seen.push(view.tick());
        Ok::<_, Infallible>(())
    };
    let mut pilot = |_: &Flight| Err("unexpected decision");
    drive(&mut target, Stop::FirstHit(20), &mut pilot, &mut observer)
        .expect("no further decisions after contact");
    assert_eq!(seen, [7], "report the resumed boundary exactly once");
}

#[rstest]
#[case::initial_observation(0)]
#[case::just_before_impact(6)]
#[case::final_observation(7)]
fn observation_failure_keeps_committed_steps(
    grazing: Result<Flight, PatternError>,
    #[case] failure: u32,
) {
    let mut target = grazing.expect("one legal dart");
    let mut calls = 0;
    let mut pilot = |_: &Flight| {
        calls += 1;
        Ok::<_, Infallible>(Input::default())
    };
    let mut observer = |view: &Flight| (view.tick() != failure).then_some(()).ok_or("full");
    let result = drive(&mut target, Stop::FirstHit(8), &mut pilot, &mut observer);
    assert_eq!(
        result,
        Err(DriveError::Observer {
            tick: failure,
            source: "full"
        }),
        "observer failure should preserve its tick and cause"
    );
    assert_eq!(
        target.tick(),
        failure,
        "a committed tick survives output loss"
    );
    assert_eq!(
        calls, failure,
        "the pilot must not be asked for a later input"
    );
}

#[rstest]
fn decision_failure_can_resume_from_the_same_boundary(grazing: Result<Flight, PatternError>) {
    let mut target = grazing.expect("one legal dart");
    let mut pilot = |view: &Flight| (view.tick() != 6).then(Input::default).ok_or("end");
    let mut observer = |_: &Flight| Ok::<_, Infallible>(());
    let result = drive(&mut target, Stop::Horizon(10), &mut pilot, &mut observer);
    assert_eq!(
        result,
        Err(DriveError::Pilot {
            tick: 6,
            source: "end"
        }),
        "missing input must not become another tick of neutral input"
    );
    assert_eq!(target.tick(), 6, "no phantom move");
    assert!(target.hit().is_none(), "contact has yet to happen");
    target.step(Input::default()).expect("resume explicitly");
    assert_eq!(
        target.hit(),
        Some(Hit { tick: 7, id: 1 }),
        "contact after resuming"
    );
}

#[rstest]
fn a_policy_observes_current_bullets_before_committing_to_a_dodge(
    grazing: Result<Flight, PatternError>,
) {
    let mut target = grazing.expect("one legal dart");
    let mut pilot = |view: &Flight| {
        let direction = if view.bullets().is_empty() { 0 } else { -1 };
        Input::new(direction, 0, true)
    };
    let mut history = Vec::new();
    let mut observer = |flight: &Flight| {
        history.push(flight.player().position.x);
        Ok::<_, Infallible>(())
    };
    let mut parked = target.clone();
    drive(&mut target, Stop::FirstHit(9), &mut pilot, &mut observer).expect("reactive pilot");
    for _ in 0..9 {
        parked.step(Input::default()).expect("control run");
    }
    assert_eq!(
        history.first(),
        history.get(1),
        "the dart is invisible before step one"
    );
    assert_eq!(
        history.get(2),
        Some(&118.5),
        "first focused sidestep follows the sighting"
    );
    assert!(
        target.hit().is_none(),
        "the pilot should leave the aimed lane"
    );
    assert!(parked.hit().is_some(), "the control must expose the danger");
}
