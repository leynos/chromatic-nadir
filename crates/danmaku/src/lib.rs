//! Deterministic single-emitter danmaku. A flight advances only on demand.
//!
//! An interactive host can call [`Flight::step`] with the next digital
//! [`Input`]. For a batch run, supply a [`Pilot`] and [`Observer`] to [`drive`].
//! Neither route consults a wall clock. Positions use native pixels.
//!
//! ```
//! use nadir_danmaku::{Flight, FlightPath, Input, Pattern, Rule, Shot};
//!
//! let gun = Rule::single(Shot::Dart, 0, 60);
//! let pattern = Pattern::new(180, vec![gun])?;
//! let mut field = Flight::new(pattern, FlightPath::Tern, 0);
//! field.step(Input::default())?;
//! assert_eq!(field.serial(), 1, "the opening dart fires before movement");
//! # Ok::<(), Box<dyn std::error::Error>>(())
//! ```
mod field;
mod geometry;
mod pattern;
mod ports;
mod types;

pub use field::Flight;
pub use geometry::Point;
pub use pattern::{Bearing, Fan, Muzzle, Pattern, PatternError, Rule, Timing, limits};
pub use ports::{DriveError, Observer, Pilot, Stop, drive};
pub use types::{
    Bullet,
    ClockExhausted,
    FlightPath,
    Hit,
    Input,
    InputError,
    Player,
    Shot,
    Warning,
};

/// Simulation steps per second, irrespective of presentation rate.
pub const HZ: u32 = 60;
/// Discard a shot after its final collision test at this age.
pub const LIFETIME: u16 = 360;
/// A warning tracks the moving gun for up to this many steps.
pub const CUE_TICKS: u32 = 18;
/// Radius of the pilot's vulnerable core in native pixels.
pub const CORE_RADIUS: u8 = 2;
