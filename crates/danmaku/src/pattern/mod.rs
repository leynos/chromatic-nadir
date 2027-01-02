//! Validate finite firing rules before allowing the clock to start.

pub mod limits;

use std::sync::Arc;

use thiserror::Error;

use crate::{CUE_TICKS, LIFETIME, Shot};

/// A violated schedule invariant. The grammar can reuse its static description.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
#[error("{0}")]
pub struct PatternError(&'static str);

impl PatternError {
    /// Return an expectation for diagnostics, e.g. `"cycle 1..720"`.
    #[must_use]
    pub const fn expectation(self) -> &'static str { self.0 }
}

/// How the initial angular offset relates to the player at release.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Bearing {
    /// Angular offset in degrees from straight down.
    Fixed(i16),
    /// Angular offset in degrees from the direction of the pilot.
    Aimed(i16),
}

impl Bearing {
    /// Return the signed offset, e.g. `Aimed(-5)` gives −5.
    pub(crate) const fn angle(self) -> i16 {
        match self {
            Self::Aimed(angle) | Self::Fixed(angle) => angle,
        }
    }
}

/// One train of volleys. For example, `at: 4, every: 6, times: 2` fires at 4 and 10.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Timing {
    /// First trigger tick relative to the start of the cycle.
    pub at: u16,
    /// Positive tick separation between triggers.
    pub every: u16,
    /// Total number of triggers, including the first.
    pub times: u16,
}

impl Timing {
    /// Find the zero-based ordinal at this local tick, or no event.
    pub(crate) fn ordinal(self, local: u32) -> Option<u32> {
        let elapsed = local.checked_sub(u32::from(self.at))?;
        let every = u32::from(self.every);
        let index = elapsed.checked_div(every)?;
        (index < u32::from(self.times) && elapsed.is_multiple_of(every)).then_some(index)
    }

    /// Find the next trigger strictly after now, wrapping to the next cycle.
    pub(crate) fn cue(self, local: u32, cycle: u16) -> Option<u32> {
        let first = u32::from(self.at);
        let interval = u32::from(self.every);
        let next = if local < first {
            first - local
        } else if local < self.last_tick() {
            interval - (local - first).rem_euclid(interval)
        } else {
            u32::from(cycle) - local + first
        };
        (next <= CUE_TICKS).then_some(next)
    }

    /// Widen first so malformed schedules cannot wrap into the budget.
    fn last_tick(self) -> u32 {
        u32::from(self.at) + u32::from(self.every) * u32::from(self.times - 1)
    }
}

/// Local muzzle offset from the aircraft pivot, before horizontal reflection.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Muzzle {
    /// Native pixels right of the pivot.
    pub x: i16,
    /// Native pixels below the pivot.
    pub y: i16,
}

/// A centred fan of simultaneous children. Even counts straddle the bearing.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Fan {
    /// Number of shots released at once.
    pub count: u16,
    /// Separation in whole degrees.
    pub step: u16,
    /// Direction of the first volley.
    pub bearing: Bearing,
    /// Signed degrees added to the centre for each subsequent volley.
    pub turn: i16,
}

/// A rule in author order. Call [`Pattern::new`] before running the schedule.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rule {
    /// Local trigger schedule.
    pub timing: Timing,
    /// Point on the moving aircraft that emits the fan.
    pub muzzle: Muzzle,
    /// Projectile shape and contact radius.
    pub shot: Shot,
    /// Direction and width of the volley.
    pub fan: Fan,
    /// Travel speed in native pixels per second.
    pub speed: u16,
}

impl Rule {
    /// Describe one downward shot from the pivot. For example,
    /// `Rule::single(Shot::Dart, 2, 60)` travels one pixel per tick from tick 2.
    #[must_use]
    pub const fn single(shot: Shot, at: u16, speed: u16) -> Self {
        Self {
            timing: Timing {
                at,
                every: 1,
                times: 1,
            },
            muzzle: Muzzle { x: 0, y: 0 },
            shot,
            fan: Fan {
                count: 1,
                step: 0,
                bearing: Bearing::Fixed(0),
                turn: 0,
            },
            speed,
        }
    }

    /// Validate the scalar units before doing any derived arithmetic.
    fn check_units(&self) -> Result<(), PatternError> {
        let bounds = [
            (limits::START.contains(&self.timing.at), "start tick 0..719"),
            (
                limits::INTERVAL.contains(&self.timing.every),
                "interval 1..720",
            ),
            (
                limits::VOLLEYS.contains(&self.timing.times),
                "volleys 1..512",
            ),
            (limits::X.contains(&self.muzzle.x), "x offset -120..120"),
            (limits::Y.contains(&self.muzzle.y), "y offset -160..160"),
            (limits::COUNT.contains(&self.fan.count), "shot count 1..48"),
            (limits::STEP.contains(&self.fan.step), "fan step 0..360"),
            (
                limits::ANGLE.contains(&self.fan.bearing.angle()),
                "angle -360..360",
            ),
            (limits::ANGLE.contains(&self.fan.turn), "turn -360..360"),
            (limits::SPEED.contains(&self.speed), "speed 1..240"),
        ];
        bounds
            .into_iter()
            .find(|(valid, _)| !valid)
            .map_or(Ok(()), |(_, reason)| Err(PatternError(reason)))
    }

    /// Validate one rule separately, so an author sees the error at the fan.
    ///
    /// # Errors
    ///
    /// Rejects out-of-range units and coincident directions, e.g. a
    /// three-shot fan with 180 degrees between neighbours.
    pub fn validate(&self) -> Result<(), PatternError> {
        self.check_units()?;
        if self.fan.count > 1 && self.fan.step == 0 {
            return Err(PatternError("a positive step for multiple shots"));
        }
        if (self.fan.count - 1) * self.fan.step >= 360 {
            return Err(PatternError("fan span below 360deg"));
        }
        Ok(())
    }

    /// Count births per full cycle before any culling.
    fn births(&self) -> u32 { u32::from(self.fan.count) * u32::from(self.timing.times) }
}

/// An immutable, bounded schedule shared by alternative continuations of a flight.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Pattern {
    cycle: u16,
    rules: Arc<[Rule]>,
    capacity: usize,
}

impl Pattern {
    /// Check every rule, then reserve a bound for any six-second interval.
    ///
    /// ```
    /// use nadir_danmaku::{Pattern, Rule, Shot};
    /// let pattern = Pattern::new(360, vec![Rule::single(Shot::Round, 0, 120)])?;
    /// assert_eq!(
    ///     pattern.capacity(),
    ///     1,
    ///     "a shot expires before the next cycle"
    /// );
    /// # Ok::<(), nadir_danmaku::PatternError>(())
    /// ```
    ///
    /// # Errors
    ///
    /// Rejects invalid, empty, overlapping-cycle or over-budget schedules.
    pub fn new(cycle: u16, rules: Vec<Rule>) -> Result<Self, PatternError> {
        let capacity = Self::check(cycle, &rules)?;
        Ok(Self {
            cycle,
            rules: rules.into(),
            capacity,
        })
    }

    /// Check the period and each layer before summing the bounded births.
    fn check(cycle: u16, rules: &[Rule]) -> Result<usize, PatternError> {
        if !limits::CYCLE.contains(&cycle) {
            return Err(PatternError("cycle 1..720"));
        }
        if !(1..=limits::MAX_RULES).contains(&rules.len()) {
            return Err(PatternError("at least one and at most 64 rules"));
        }
        for rule in rules {
            rule.validate()?;
            if rule.timing.last_tick() >= u32::from(cycle) {
                return Err(PatternError("last volley strictly before cycle end"));
            }
        }
        Self::bound(cycle, rules)
    }

    /// A partial period cannot contribute more children than a full period.
    fn bound(cycle: u16, rules: &[Rule]) -> Result<usize, PatternError> {
        let births: u32 = rules.iter().map(Rule::births).sum();
        if births > limits::MAX_SHOTS {
            return Err(PatternError("cycle budget of at most 512 shots"));
        }
        let maximum = births * u32::from(LIFETIME.div_ceil(cycle));
        (maximum <= limits::MAX_LIVE)
            .then_some(maximum)
            .and_then(|n| usize::try_from(n).ok())
            .ok_or(PatternError("six-second budget of at most 600 shots"))
    }

    /// Number of ticks in each repetition, e.g. 180 for three seconds.
    #[must_use]
    pub const fn cycle(&self) -> u16 { self.cycle }

    /// Read rules in author order. Earlier births win ties, with source order resolving
    /// simultaneous births.
    #[must_use]
    pub fn rules(&self) -> &[Rule] { &self.rules }

    /// Upper bound on live projectiles, including newly emitted shots.
    #[must_use]
    pub const fn capacity(&self) -> usize { self.capacity }
}
