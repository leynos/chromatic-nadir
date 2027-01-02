//! Find every safe departure in the Hong Kong rehearsal, including separated windows.
//!
//! Run `cargo run --locked -p nadir-flight --example harbour`. The policy only
//! varies the first movement tick. Every branch must return to its starting
//! position and leave the next phrase clear.

use std::{
    convert::Infallible,
    io::{self, Write},
    ops::RangeInclusive,
};

use nadir_danmaku::{DriveError, Flight, FlightPath, Input, InputError, Pilot, Stop, drive};
use nadir_flight::pack::Pack;
use serde::Serialize;

const PACK: &str = include_str!("../../../examples/danmaku-compile/harbour.json");
const STARTS: RangeInclusive<u32> = 110..=200;
const FINISH: u32 = 360;
const LENGTH: u32 = 20;
const RETURN: u32 = 288;

type Failure = DriveError<InputError, Infallible>;

/// The mirrored pilot reverses the same manoeuvre at tick 288.
struct Slide {
    start: u32,
    direction: i8,
}

impl Pilot for Slide {
    type Error = InputError;

    fn decide(&mut self, flight: &Flight) -> Result<Input, Self::Error> {
        let tick = flight.tick();
        if (self.start..self.start + LENGTH).contains(&tick) {
            return Input::new(self.direction, 0, true);
        }
        if (RETURN..RETURN + LENGTH).contains(&tick) {
            return Input::new(-self.direction, 0, true);
        }
        Ok(Input::default())
    }
}

#[derive(Debug, Default, Serialize)]
struct Report {
    seed: u32,
    tested: usize,
    safe: usize,
    inclusive: Vec<(u32, u32)>,
}

impl Report {
    /// Coalesce only consecutive successes. Gaps are dangerous departures.
    fn record(&mut self, tick: u32, survived: bool) {
        self.tested += 1;
        if !survived {
            return;
        }
        self.safe += 1;
        match self.inclusive.last_mut() {
            Some((_, end)) if *end + 1 == tick => *end = tick,
            _ => self.inclusive.push((tick, tick)),
        }
    }
}

/// Clone all live shots before the slide so a miss cannot alter another trial.
fn try_slide(checkpoint: &Flight, direction: i8) -> Result<bool, Failure> {
    let start = checkpoint.tick();
    let mut pilot = Slide { start, direction };
    let mut branch = checkpoint.clone();
    let stop = Stop::FirstHit(FINISH - start);
    let mut discard = |_: &Flight| Ok::<_, Infallible>(());
    drive(&mut branch, stop, &mut pilot, &mut discard)?;
    Ok(branch.hit().is_none()
        && branch.bullets().is_empty()
        && branch.player().position == checkpoint.player().position)
}

/// Advance the common stationary prefix once. A hit on the prefix invalidates
/// all later starts, even when the suffix would be clear.
fn explore(mut waiting: Flight) -> Result<Report, Failure> {
    let seed = waiting.seed();
    let direction = if seed.is_multiple_of(2) { -1 } else { 1 };
    let mut report = Report {
        seed,
        ..Report::default()
    };
    for departure in STARTS {
        while waiting.tick() < departure {
            waiting.step(Input::default())?;
        }
        report.record(departure, try_slide(&waiting, direction)?);
    }
    Ok(report)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let pack: Pack = serde_json::from_str(PACK)?;
    let pattern = pack.select("manta")?;
    let mut output = io::stdout().lock();
    for seed in [0, 1] {
        let start = Flight::new(pattern.clone(), FlightPath::Manta, seed);
        let report = explore(start)?;
        serde_json::to_writer(&mut output, &report)?;
        writeln!(output)?;
    }
    Ok(output.flush()?)
}

#[cfg(test)]
mod tests {
    //! Compare independent departures to the documented Hong Kong experiment.

    use rstest::rstest;

    use super::*;

    #[rstest]
    #[case::left(0)]
    #[case::right(1)]
    fn gaps_between_three_safe_windows_remain_visible(#[case] seed: u32) {
        let pack: Pack = serde_json::from_str(PACK).expect("Hong Kong fixture");
        let pattern = pack.select("manta").expect("the workshop attack");
        let start = Flight::new(pattern, FlightPath::Manta, seed);
        let report = explore(start).expect("bounded exploration");
        assert_eq!(
            report.tested, 91,
            "include the last five departures after contact"
        );
        assert_eq!(report.safe, 61, "thirty dangerous starting ticks");
        assert_eq!(
            report.inclusive,
            [(110, 128), (138, 149), (164, 193)],
            "no merged gaps"
        );
    }
}
