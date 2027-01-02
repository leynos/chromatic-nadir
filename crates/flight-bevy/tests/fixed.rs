//! Run the public adapter in a headless app against the unwrapped simulation.

use std::{collections::VecDeque, time::Duration};

use bevy_app::{App, FixedUpdate};
use bevy_ecs::prelude::{IntoScheduleConfigs, Res, ResMut, Resource};
use bevy_time::{Fixed, Time, TimePlugin, TimeUpdateStrategy, Virtual};
use nadir_danmaku::Input;
use nadir_flight::built_in;
use nadir_flight_bevy::{ActiveFlight, FlightPlugin, FlightSystems, HeldInput};
use rstest::{fixture, rstest};

/// A short pilot tape, with observations on the far side of each transition.
#[derive(Resource, Default)]
struct Recording {
    tape: VecDeque<Input>,
    seen: Vec<(u32, Input)>,
}

/// Leave the last control held when the tape ends.
fn next_control(mut recording: ResMut<Recording>, mut held: ResMut<HeldInput>) {
    if let Some(next) = recording.tape.pop_front() {
        held.0 = next;
    }
}

/// Read each committed step before the next input can overwrite it.
fn observe(active: Res<ActiveFlight>, held: Res<HeldInput>, mut recording: ResMut<Recording>) {
    let run = active.into_inner();
    assert_eq!(run.last_step(), Some(Ok(())), "expected a committed step");
    recording
        .seen
        .push((run.flight().tick(), held.into_inner().0));
}

/// Register the observer first so insertion order cannot satisfy the test by chance.
#[fixture]
fn app() -> App {
    let mut headless = App::new();
    headless
        .add_plugins(FlightPlugin)
        .init_resource::<Recording>()
        .add_systems(FixedUpdate, observe.in_set(FlightSystems::Observe))
        .add_systems(FixedUpdate, next_control.in_set(FlightSystems::Input))
        .insert_resource(TimeUpdateStrategy::FixedTimesteps(1));
    headless.update();
    headless
}

/// Inspect the latest transition through the public resource.
fn active(app: &App) -> &ActiveFlight { app.world().resource() }

#[rstest]
#[case::fresh_clock(false)]
#[case::host_clock(true)]
fn the_first_frame_primes_the_clock_and_the_second_steps(#[case] host_clock: bool) {
    let mut app = App::new();
    if host_clock {
        app.add_plugins(TimePlugin);
    }
    let mut reference = built_in("tern", 7).expect("load Tern");
    let held = Input::new(1, 0, true).expect("focus right");
    app.insert_resource(ActiveFlight::new(reference.clone()))
        .insert_resource(HeldInput(held))
        .insert_resource(TimeUpdateStrategy::FixedTimesteps(1))
        .add_plugins(FlightPlugin);
    assert_eq!(
        app.world().resource::<Time<Fixed>>().timestep(),
        Duration::from_nanos(16_666_667),
        "the fixed clock must use the native 60 Hz rate"
    );
    app.update();
    assert_eq!(
        active(&app).last_step(),
        None,
        "startup has no elapsed time"
    );
    app.update();
    reference.step(held).expect("run the first reference tick");
    assert_eq!(
        active(&app).flight(),
        &reference,
        "respect preinstalled input"
    );
}

#[rstest]
fn catch_up_consumes_each_order_before_the_correct_tick(mut app: App) {
    let left = Input::new(-1, 0, true).expect("focus left");
    let right = Input::new(1, -1, false).expect("move diagonally");
    let stop = Input::default();
    let mut expected = built_in("scarab", 7).expect("load Scarab");
    // Cross Scarab's aimed volley at tick 138 with a live checkpoint.
    for _ in 0..136 {
        expected.step(stop).expect("run to the checkpoint");
    }
    let before = expected.serial();
    app.world_mut().resource_mut::<Recording>().tape = [left, stop, right].into();
    app.insert_resource(TimeUpdateStrategy::FixedTimesteps(4));
    app.update();
    let idle = app.world().resource::<Recording>();
    assert_eq!(
        idle.tape.len(),
        3,
        "a vacant schedule must leave the tape alone"
    );
    assert!(idle.seen.is_empty(), "no flight means no observation");

    app.insert_resource(ActiveFlight::new(expected.clone()));
    app.update();
    let sequence = [(137, left), (138, stop), (139, right), (140, right)];
    for (_, input) in sequence {
        expected.step(input).expect("run a reference order");
    }
    assert!(
        expected.serial() > before,
        "the reference must fire during catch-up"
    );
    assert_eq!(
        app.world().resource::<Recording>().seen,
        sequence,
        "report each order used, including the held final input"
    );
    assert_eq!(
        active(&app).flight(),
        &expected,
        "match four native transitions"
    );
    assert!(
        app.world_mut().remove_resource::<ActiveFlight>().is_some(),
        "the flight was installed before removal"
    );
    app.update();
    assert_eq!(
        app.world().resource::<Recording>().seen,
        sequence,
        "removing the flight must suspend observations"
    );
}

#[rstest]
fn fractional_time_survives_a_virtual_pause_without_consuming_input(mut app: App) {
    let left = Input::new(-1, 0, false).expect("move left");
    let mut expected = built_in("raptor", 7).expect("load Raptor");
    app.insert_resource(ActiveFlight::new(expected.clone()))
        .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_nanos(
            16_666_666,
        )));
    app.world_mut()
        .resource_mut::<Recording>()
        .tape
        .push_back(left);
    app.update();
    app.world_mut().resource_mut::<Time<Virtual>>().pause();
    app.insert_resource(TimeUpdateStrategy::FixedTimesteps(5));
    app.update();
    assert_eq!(
        active(&app).flight(),
        &expected,
        "no complete unpaused tick"
    );
    assert_eq!(
        app.world().resource::<Recording>().tape.len(),
        1,
        "input remains queued"
    );
    app.world_mut().resource_mut::<Time<Virtual>>().unpause();
    app.insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_nanos(1)));
    app.update();
    expected
        .step(left)
        .expect("run the unpaused reference tick");
    assert_eq!(
        active(&app).flight(),
        &expected,
        "one more nanosecond completes the step"
    );
}

#[rstest]
fn a_first_hit_persists_until_the_flight_is_replaced(mut app: App) {
    let start = built_in("bastion", 7).expect("load Bastion");
    app.insert_resource(ActiveFlight::new(start));
    for _ in 0..146 {
        app.world_mut().run_schedule(FixedUpdate);
    }
    assert!(
        active(&app).hit().is_none(),
        "parked Bastion is safe for 146 ticks"
    );
    app.world_mut().run_schedule(FixedUpdate);
    let first = active(&app).hit();
    assert_eq!(first.map(|hit| hit.tick), Some(147), "first parked contact");
    let held = Input::new(1, 0, true).expect("focus right");
    app.insert_resource(HeldInput(held));
    app.update();
    assert_eq!(
        active(&app).hit(),
        first,
        "later movement must preserve the first hit"
    );
    assert_eq!(
        active(&app).flight().tick(),
        148,
        "contacts do not stop rehearsal"
    );

    let mut replacement = built_in("tern", 7).expect("load the replacement Tern");
    app.insert_resource(ActiveFlight::new(replacement.clone()));
    assert_eq!(
        active(&app).last_step(),
        None,
        "no stale outcome after replacement"
    );
    assert!(
        active(&app).hit().is_none(),
        "the new flight owns its hit history"
    );
    app.update();
    replacement.step(held).expect("run the replacement tick");
    assert_eq!(
        active(&app).flight(),
        &replacement,
        "controls outlive the flight"
    );
}
