//! Values exchanged with pilots, renderers and replay observers.

use thiserror::Error;

use crate::Point;

/// The nine paths supported by the original rehearsal. A campaign opponent
/// can share a path while keeping its own firing rules and sprite identity.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FlightPath {
    /// High, wide pass above the field.
    Tern,
    /// Slightly lower than Tern.
    Wasp,
    /// Short sweep used in the route study.
    Scarab,
    /// Widest sweep.
    Skate,
    /// Medium sweep at fighter height.
    Ace,
    /// Slightly narrower than Ace.
    Raptor,
    /// Heavy aircraft with a short sweep.
    Hermit,
    /// Narrow cruiser pass.
    Manta,
    /// Near-centred path that fits a stage boss.
    Bastion,
}

impl FlightPath {
    /// Half-width and cruising altitude in native pixels, e.g. Tern gives (76, 43).
    pub(crate) const fn envelope(self) -> (f64, f64) {
        match self {
            Self::Tern => (76.0, 43.0),
            Self::Wasp => (73.0, 45.0),
            Self::Scarab => (58.0, 48.0),
            Self::Skate => (80.0, 53.0),
            Self::Ace => (58.0, 57.0),
            Self::Raptor => (57.0, 59.0),
            Self::Hermit => (41.0, 62.0),
            Self::Manta => (32.0, 68.0),
            Self::Bastion => (9.0, 77.0),
        }
    }
}

/// Projectile geometry, independent of which sprite is drawn.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Shot {
    /// The smaller gold projectile.
    Dart,
    /// The larger pink pellet.
    Round,
}

impl Shot {
    /// Collision radius, e.g. `Shot::Round.radius()` is 3 native pixels.
    #[must_use]
    pub const fn radius(self) -> u8 {
        match self {
            Self::Dart => 2,
            Self::Round => 3,
        }
    }
}

/// A digital axis must be −1, 0, or 1.
#[derive(Clone, Copy, Debug, Error, PartialEq, Eq)]
#[error("expected digital axes in -1..=1")]
pub struct InputError;

/// One tick's directions and focus switch. Default is stationary and unfocused.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Input {
    pub(crate) dx: i8,
    pub(crate) dy: i8,
    pub(crate) focus: bool,
}

impl Input {
    /// Return the digital (x, y, focus) triple for a replay recorder.
    /// For example, `Input::default().components()` is `(0, 0, false)`.
    #[must_use]
    pub const fn components(self) -> (i8, i8, bool) { (self.dx, self.dy, self.focus) }

    /// For example, `Input::new(1, -1, true)` holds up and right in focus.
    ///
    /// # Errors
    ///
    /// Returns [`InputError`] if either direction falls outside −1 to 1.
    pub const fn new(dx: i8, dy: i8, focus: bool) -> Result<Self, InputError> {
        if matches!(dx, -1..=1) && matches!(dy, -1..=1) {
            Ok(Self { dx, dy, focus })
        } else {
            Err(InputError)
        }
    }
}

/// The vulnerable core, irrespective of aircraft or wingmen.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Player {
    /// Centre position at a tick boundary.
    pub position: Point,
    /// Focus flag of the most recently completed input.
    pub focus: bool,
}

/// One live shot, ordered by birth. Speed and heading stay fixed after release.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bullet {
    /// Monotonic one-based birth number within the flight.
    pub id: u64,
    /// Contact shape.
    pub shot: Shot,
    /// Number of completed moves, including the launch tick.
    pub age: u16,
    /// Current centre in native pixels.
    pub position: Point,
    /// Displacement per tick in native pixels.
    pub velocity: Point,
}

/// A gun readying a volley. An aimed warning tracks the gun until release.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Warning {
    /// Current reflected muzzle position.
    pub position: Point,
    /// Ticks remaining before firing, from 1 to 18.
    pub in_ticks: u32,
    /// Shape of the impending volley.
    pub shot: Shot,
}

/// First contact, retained even if that bullet leaves the field on this tick.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Hit {
    /// Completed tick, starting at one.
    pub tick: u32,
    /// Earliest striking birth number on that tick.
    pub id: u64,
}

/// A 32-bit completed tick count cannot wrap into a fresh encounter.
#[derive(Clone, Copy, Debug, Error, PartialEq, Eq)]
#[error("simulation exceeds the 32-bit tick clock")]
pub struct ClockExhausted;
