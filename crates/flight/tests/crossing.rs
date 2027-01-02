//! Verify three different futures from the same live snapshot.

use std::cell::OnceCell;

use nadir_danmaku::{Flight, Hit, Input};
use nadir_flight::Replay;
use rstest::fixture;
use rstest_bdd_macros::{given, scenario, then, when};

struct Crossing {
    tape: OnceCell<Replay>,
    branches: OnceCell<Futures>,
}

struct Futures {
    parked: Flight,
    sidestep: Flight,
    flown: Flight,
}

#[fixture]
fn crossing() -> Crossing {
    Crossing {
        tape: OnceCell::new(),
        branches: OnceCell::new(),
    }
}

#[given("the recorded run against Bastion at seed seven")]
fn ready(crossing: &Crossing) -> Result<(), String> {
    let run = Replay::watch("bastion").map_err(|e| e.to_string())?;
    assert_eq!(run.start().seed(), 7, "match the gallery deployment");
    crossing
        .tape
        .set(run)
        .map_err(|_| "repeated setup".to_owned())
}

/// Hold still after the selected prefix of the remaining recording.
fn continuation(mut flight: Flight, suffix: &[Input], follow: usize) -> Result<Flight, String> {
    for (index, &order) in suffix.iter().enumerate() {
        let input = if index < follow {
            order
        } else {
            Input::default()
        };
        flight.step(input).map_err(|e| e.to_string())?;
    }
    Ok(flight)
}

#[when("the pilot branches before the first sidestep at tick 108")]
fn branch(crossing: &Crossing) -> Result<(), String> {
    let tape = crossing.tape.get().ok_or("missing recording")?;
    let (prefix, suffix) = tape
        .inputs()
        .split_at_checked(108)
        .ok_or("short recording")?;
    let start = continuation(tape.start().clone(), prefix, prefix.len())?;
    assert!(
        start.hit().is_none(),
        "the decision must precede first contact"
    );
    assert!(
        !start.bullets().is_empty(),
        "the checkpoint must contain live shots"
    );
    let futures = Futures {
        parked: continuation(start.clone(), suffix, 0)?,
        sidestep: continuation(start.clone(), suffix, 12)?,
        flown: continuation(start, suffix, suffix.len())?,
    };
    crossing
        .branches
        .set(futures)
        .map_err(|_| "repeated flight".to_owned())
}

#[then("holding still is struck by dart 14 at tick 147")]
fn impact(crossing: &Crossing) -> Result<(), String> {
    let future = crossing.branches.get().ok_or("missing hold")?;
    assert_eq!(
        future.parked.hit(),
        Some(Hit { tick: 147, id: 14 }),
        "original dart"
    );
    Ok(())
}

#[then("stopping after the first sidestep is struck by dart 29 at tick 190")]
fn follow_up(crossing: &Crossing) -> Result<(), String> {
    let future = crossing.branches.get().ok_or("missing sidestep")?;
    assert_eq!(
        future.sidestep.hit(),
        Some(Hit { tick: 190, id: 29 }),
        "later aimed shot"
    );
    Ok(())
}

#[then("following the controls survives all 720 ticks")]
fn escape(crossing: &Crossing) -> Result<(), String> {
    let future = crossing.branches.get().ok_or("missing flight")?;
    assert_eq!(future.flown.tick(), 720, "every input should be consumed");
    assert_eq!(future.flown.hit(), None, "the entire route should escape");
    Ok(())
}

#[scenario(path = "tests/features/crossing.feature")]
fn bastion_decision(crossing: Crossing) {
    assert!(
        crossing.branches.get().is_some(),
        "all three branches must be explored"
    );
}
