//! Drive one native danmaku flight from Bevy's fixed schedule.
//!
//! Add [`FlightPlugin`] to a headless [`App`], then install an [`ActiveFlight`].
//! The host owns the outer loop. Each active [`FixedUpdate`] samples
//! [`HeldInput`] once. One call to [`App::update`] can contain zero, one
//! or several fixed updates.
//!
//! The examples use the separate `nadir-flight` crate for catalogue entries.
//! Any [`Flight`] can be installed, including a checkpoint from another run.
//!
//! ```
//! use bevy_app::{App, FixedUpdate};
//! use bevy_time::TimeUpdateStrategy;
//! use nadir_danmaku::Input;
//! use nadir_flight_bevy::{ActiveFlight, FlightPlugin, HeldInput};
//!
//! # fn main() -> Result<(), Box<dyn std::error::Error>> {
//! let mut app = App::new();
//! app.add_plugins(FlightPlugin)
//!     .insert_resource(TimeUpdateStrategy::FixedTimesteps(2))
//!     .insert_resource(ActiveFlight::new(nadir_flight::built_in("tern", 7)?))
//!     .insert_resource(HeldInput(Input::new(-1, 0, true)?));
//! app.update(); // Establish the time origin.
//! app.update(); // Two fixed steps with the same input.
//! let active = app.world().resource::<ActiveFlight>();
//! assert_eq!(active.flight().tick(), 2, "two completed ticks");
//! assert_eq!(
//!     active.last_step(),
//!     Some(Ok(())),
//!     "the second step succeeded"
//! );
//!
//! // Explicit schedule runs bypass the virtual clock, including its pause.
//! app.world_mut().run_schedule(FixedUpdate);
//! assert_eq!(
//!     app.world().resource::<ActiveFlight>().flight().tick(),
//!     3,
//!     "one explicit tick"
//! );
//! # Ok(())
//! # }
//! ```

use bevy_app::{App, FixedUpdate, Plugin};
use bevy_ecs::prelude::{IntoScheduleConfigs, Res, ResMut, Resource, SystemSet};
use bevy_time::{Fixed, Time, TimePlugin};
use nadir_danmaku::{ClockExhausted, Flight, HZ, Hit, Input};

/// Configure the app-wide fixed timestep to the flight rate of 60 Hz.
///
/// Install after the host's time plugins, if any. In a bare `App::new()`
/// this adds [`TimePlugin`] automatically. Bevy's virtual pause, speed and
/// maximum delta still apply. An existing [`HeldInput`] is preserved.
#[derive(Debug, Default)]
pub struct FlightPlugin;

impl Plugin for FlightPlugin {
    fn build(&self, app: &mut App) {
        if !app.is_plugin_added::<TimePlugin>() {
            app.add_plugins(TimePlugin);
        }
        app.world_mut()
            .get_resource_or_init::<Time<Fixed>>()
            .set_timestep_hz(f64::from(HZ));
        app.init_resource::<HeldInput>()
            .configure_sets(
                FixedUpdate,
                (
                    FlightSystems::Input,
                    FlightSystems::Step,
                    FlightSystems::Observe,
                )
                    .chain()
                    .run_if(can_step),
            )
            .add_systems(FixedUpdate, advance.in_set(FlightSystems::Step));
    }
}

/// Ordered phases of one fixed update. The whole chain skips vacant flights
/// and flights that have already reported an exhausted clock.
///
/// Put a tape reader or pilot in `Input` and a recorder in `Observe` so that
/// even a catch-up frame samples and records every simulated tick. Install or
/// remove the flight outside this chain. The gate runs once before `Input`.
///
/// ```
/// use bevy_app::{App, FixedUpdate};
/// use bevy_ecs::prelude::*;
/// use nadir_flight_bevy::{ActiveFlight, FlightPlugin, FlightSystems, HeldInput};
///
/// fn coast(mut held: ResMut<HeldInput>) { *held = HeldInput::default(); }
///
/// fn inspect(active: Res<ActiveFlight>) {
///     assert!(
///         active.last_step().is_some(),
///         "an attempt precedes observation"
///     );
/// }
///
/// # fn main() -> Result<(), Box<dyn std::error::Error>> {
/// let mut app = App::new();
/// app.add_plugins(FlightPlugin)
///     .insert_resource(ActiveFlight::new(nadir_flight::built_in("tern", 7)?))
///     .add_systems(FixedUpdate, coast.in_set(FlightSystems::Input))
///     .add_systems(FixedUpdate, inspect.in_set(FlightSystems::Observe));
/// app.world_mut().run_schedule(FixedUpdate);
/// # Ok(())
/// # }
/// ```
#[derive(SystemSet, Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum FlightSystems {
    /// Set the input for the tick about to run.
    Input,
    /// The plugin advances the native simulation once.
    Step,
    /// Read the committed flight or its terminal error before the next order.
    Observe,
}

/// Current digital order. It starts neutral and persists across steps and
/// flight replacements. Insert `HeldInput::default()` to release all keys.
#[derive(Resource, Default, Clone, Copy, Debug, PartialEq, Eq)]
pub struct HeldInput(pub Input);

/// A native flight and its latest attempted step. Remove this resource to
/// suspend the chain. Replace it to start a separate history.
#[derive(Resource, Debug)]
pub struct ActiveFlight {
    flight: Flight,
    last_step: Option<Result<(), ClockExhausted>>,
}

impl ActiveFlight {
    /// Take ownership of a new flight or an existing checkpoint.
    ///
    /// ```
    /// # use nadir_flight_bevy::ActiveFlight;
    /// # fn main() -> Result<(), Box<dyn std::error::Error>> {
    /// let run = ActiveFlight::new(nadir_flight::built_in("bastion", 7)?);
    /// assert_eq!(run.flight().tick(), 0, "the first input is still due");
    /// assert_eq!(run.hit(), None, "no contact on entry");
    /// assert_eq!(run.last_step(), None, "no adapter step yet");
    /// # Ok(())
    /// # }
    /// ```
    #[must_use]
    pub const fn new(flight: Flight) -> Self {
        Self {
            flight,
            last_step: None,
        }
    }

    /// Borrow the native state. For example, `run.flight().tick()` counts
    /// completed simulation ticks, including any before installation.
    #[must_use]
    pub const fn flight(&self) -> &Flight { &self.flight }

    /// Read the first contact. For example, `run.hit().map(|hit| hit.tick)`
    /// stays `Some(147)` after parked Bastion on seed 7 reaches that tick.
    /// Rehearsal continues after a hit.
    #[must_use]
    pub const fn hit(&self) -> Option<Hit> { self.flight.hit() }

    /// Read the latest attempt. For example, `Some(Ok(()))` means a completed
    /// tick. A new resource starts at `None`. On `Some(Err(_))` observers run
    /// once for the failed attempt and the chain stops until replacement.
    #[must_use]
    pub const fn last_step(&self) -> Option<Result<(), ClockExhausted>> { self.last_step }
}

/// One collective condition lets observers see the failed tick before stopping.
fn can_step(active: Option<Res<ActiveFlight>>) -> bool {
    active.is_some_and(|run| !matches!(run.last_step, Some(Err(_))))
}

/// The domain owns every transition, including first-contact retention.
fn advance(mut active: ResMut<ActiveFlight>, held: Res<HeldInput>) {
    active.last_step = Some(active.flight.step(held.into_inner().0));
}

#[cfg(test)]
mod tests {
    //! Exercise the schedule after a terminal result without running the clock to its limit.

    use bevy_app::{App, FixedUpdate};
    use nadir_danmaku::{ClockExhausted, Flight, FlightPath, Pattern, Rule, Shot};
    use rstest::rstest;

    use super::{ActiveFlight, FlightPlugin};

    #[rstest]
    fn a_clock_failure_stays_visible_until_replacement() {
        let pattern = Pattern::new(180, vec![Rule::single(Shot::Dart, 0, 60)])
            .expect("a single opening dart is a valid flight");
        let entry = Flight::new(pattern, FlightPath::Tern, 0);
        let mut app = App::new();
        app.add_plugins(FlightPlugin).insert_resource(ActiveFlight {
            flight: entry.clone(),
            last_step: Some(Err(ClockExhausted)),
        });
        app.world_mut().run_schedule(FixedUpdate);
        let stopped = app.world().resource::<ActiveFlight>();
        assert_eq!(stopped.flight(), &entry, "the adapter must not retry");
        assert_eq!(
            stopped.last_step(),
            Some(Err(ClockExhausted)),
            "the host can still inspect the error"
        );
        app.insert_resource(ActiveFlight::new(entry));
        app.world_mut().run_schedule(FixedUpdate);
        let replacement = app.world().resource::<ActiveFlight>();
        assert_eq!(
            replacement.flight().tick(),
            1,
            "replacement releases the gate"
        );
    }
}
