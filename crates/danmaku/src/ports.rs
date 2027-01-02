//! A bounded run with caller-provided decisions and observations.

use thiserror::Error;

use crate::{ClockExhausted, Flight, Input};

/// A source of controls, e.g. a recorded input tape or a self-play policy.
pub trait Pilot {
    /// Failure to supply an input at the current boundary.
    type Error;

    /// Decide before any shots at the current tick. For example, a policy
    /// may use `flight.warnings()` to choose whether to hold focus.
    ///
    /// # Errors
    ///
    /// Return an error for a missing input. No step will be taken.
    fn decide(&mut self, flight: &Flight) -> Result<Input, Self::Error>;
}

/// A consumer of immutable flight boundaries, e.g. a trace writer.
pub trait Observer {
    /// Failure while observing a boundary.
    type Error;

    /// Inspect the boundary, including tick zero and the last completed step.
    /// For example, a scorer can count `flight.bullets().len()`.
    ///
    /// # Errors
    ///
    /// Return an error to stop at this boundary, preserving the committed step.
    fn observe(&mut self, flight: &Flight) -> Result<(), Self::Error>;
}

/// When a bounded simulation should end.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stop {
    /// Consume every requested input, retaining the first hit throughout.
    Horizon(u32),
    /// Stop as soon as the observed state contains a hit.
    FirstHit(u32),
}

impl Stop {
    /// Is this policy satisfied by an already observed hit?
    const fn reached(self, flight: &Flight) -> bool {
        matches!(self, Self::FirstHit(_)) && flight.hit().is_some()
    }
}

/// A run failed at a specified port or before the next step.
#[derive(Debug, Error, PartialEq, Eq)]
pub enum DriveError<P, O> {
    /// The pilot could not provide the next decision.
    #[error("pilot failed at tick {tick}: {source}")]
    Pilot {
        /// Current decision boundary.
        tick: u32,
        /// Adapter failure before the step.
        source: P,
    },
    /// The observer rejected a boundary.
    #[error("observer failed at tick {tick}: {source}")]
    Observer {
        /// Most recently completed tick.
        tick: u32,
        /// Adapter failure at this boundary.
        source: O,
    },
    /// The requested horizon does not fit in the flight clock.
    #[error(transparent)]
    Clock(#[from] ClockExhausted),
}

/// Run up to the supplied number of additional ticks. The initial state is observed
/// even for zero steps. A pilot can inspect the most recent boundary,
/// while only the flight itself can advance its state.
///
/// ```
/// use std::convert::Infallible;
///
/// use nadir_danmaku::{Flight, FlightPath, Input, Pattern, Rule, Shot, Stop, drive};
/// let mut flight = Flight::new(
///     Pattern::new(360, vec![Rule::single(Shot::Dart, 0, 60)])?,
///     FlightPath::Tern,
///     0,
/// );
/// let mut pilot = |_: &Flight| Ok::<_, Infallible>(Input::default());
/// let mut ticks = Vec::new();
/// let mut log = |f: &Flight| {
///     ticks.push(f.tick());
///     Ok::<_, Infallible>(())
/// };
/// drive(&mut flight, Stop::Horizon(2), &mut pilot, &mut log)?;
/// assert_eq!(
///     ticks,
///     [0, 1, 2],
///     "both moves and the initial state are visible"
/// );
/// # Ok::<(), Box<dyn std::error::Error>>(())
/// ```
///
/// # Errors
///
/// An overflowing horizon fails before either port is invoked. Pilot errors
/// leave the tick untouched. Observer errors leave that boundary committed.
/// The driver never retries a port or delivers later boundaries on failure.
pub fn drive<P: Pilot, O: Observer>(
    flight: &mut Flight,
    stop: Stop,
    pilot: &mut P,
    observer: &mut O,
) -> Result<(), DriveError<P::Error, O::Error>> {
    let steps = match stop {
        Stop::Horizon(steps) | Stop::FirstHit(steps) => steps,
    };
    let end = flight.tick().checked_add(steps).ok_or(ClockExhausted)?;
    loop {
        let tick = flight.tick();
        observer
            .observe(flight)
            .map_err(|source| DriveError::Observer { tick, source })?;
        if tick == end || stop.reached(flight) {
            return Ok(());
        }
        let input = pilot
            .decide(flight)
            .map_err(|source| DriveError::Pilot { tick, source })?;
        flight.step(input)?;
    }
}

impl<F, E> Pilot for F
where
    F: FnMut(&Flight) -> Result<Input, E>,
{
    type Error = E;

    fn decide(&mut self, flight: &Flight) -> Result<Input, E> { self(flight) }
}

impl<F, E> Observer for F
where
    F: FnMut(&Flight) -> Result<(), E>,
{
    type Error = E;

    fn observe(&mut self, flight: &Flight) -> Result<(), E> { self(flight) }
}
