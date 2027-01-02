//! Validate a complete bounded input tape before delivering the first frame.

use std::{
    collections::BTreeMap,
    io::{self, Read},
};

use nadir_danmaku::{DriveError, Flight, Input, Observer, Stop, drive};
use serde::{Deserialize, Deserializer};
use serde_json::value::RawValue;
use thiserror::Error;

use crate::{CatalogueError, built_in, catalogue::path, pack::Pack};

/// Maximum input size in bytes, including whitespace.
pub const MAX_BYTES: usize = 1_048_576;
/// Up to two minutes per external request at 60 Hz.
pub const MAX_STEPS: usize = 7_200;

const TAKES: [&str; 2] = [
    include_str!("../../../assets/combat/watch.json"),
    include_str!("../../../assets/combat/campaign/watch.json"),
];

/// Each gallery tape supplies a positive duration and a digital control state.
#[derive(Deserialize)]
struct Hold(
    u16,
    #[serde(deserialize_with = "axis")] i8,
    #[serde(deserialize_with = "axis")] i8,
    bool,
);

/// Mirroring a neutral axis can produce `-0`, which Serde normally promotes
/// to a float. Read the integer token so `-0` works without rounding decimals.
fn axis<'de, D: Deserializer<'de>>(decoder: D) -> Result<i8, D::Error> {
    let token = <&RawValue>::deserialize(decoder)?;
    token
        .get()
        .parse()
        .map_err(|_| serde::de::Error::custom("expected an integer axis in -1..=1"))
}

#[derive(Deserialize)]
struct Take {
    seed: u32,
    inputs: Vec<Hold>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    pack: Pack,
    id: String,
    path: String,
    seed: u32,
    inputs: Vec<Hold>,
}

/// Why an untrusted request or a bundled recording could not start.
#[derive(Debug, Error)]
pub enum ReplayError {
    /// The stream failed or ended with an I/O error.
    #[error("read flight request: {0}")]
    Read(#[from] io::Error),
    /// The byte budget was exceeded.
    #[error("input exceeds {MAX_BYTES} bytes")]
    Size,
    /// The wire data could not be decoded.
    #[error("invalid flight JSON: {0}")]
    Decode(#[from] serde_json::Error),
    /// A schedule or movement key is unsupported.
    #[error(transparent)]
    Catalogue(#[from] CatalogueError),
    /// The tape is empty, too long, or contains a zero-length hold.
    #[error("use positive holds totalling 1..={MAX_STEPS} ticks")]
    Duration,
    /// A control was outside the digital range.
    #[error("hold {0} needs digital axes in -1..=1")]
    Direction(usize),
    /// The requested recording is unavailable.
    #[error("unknown recording")]
    Recording,
}

/// A validated deployment with one input for each step. The initial state
/// remains available to multiple independent observers or search branches.
#[derive(Clone, Debug)]
pub struct Replay {
    id: String,
    start: Flight,
    controls: Vec<Input>,
}

/// The observer requested a decision beyond the end of the recording.
#[derive(Debug, Error, PartialEq, Eq)]
#[error("recording ended before the requested step")]
pub struct TapeEnded;

impl Replay {
    /// Resolve a gallery recording using its original path, seed and controls.
    ///
    /// ```
    /// let run = nadir_flight::Replay::watch("moongate")?;
    /// assert_eq!(run.start().seed(), 7, "the same seed as the gallery");
    /// assert_eq!(run.inputs().len(), 720, "a full twelve-second flight");
    /// # Ok::<(), nadir_flight::ReplayError>(())
    /// ```
    ///
    /// # Errors
    ///
    /// Returns [`ReplayError`] for absent recordings or malformed embedded data.
    pub fn watch(id: &str) -> Result<Self, ReplayError> {
        for source in TAKES {
            let mut takes: BTreeMap<&str, Take> = serde_json::from_str(source)?;
            if let Some(take) = takes.remove(id) {
                let start = built_in(id, take.seed)?;
                return Self::assemble(id.to_owned(), start, take.inputs);
            }
        }
        Err(ReplayError::Recording)
    }

    /// For example, `Replay::idle("bastion", 7, 720)` tests a stationary pilot.
    ///
    /// # Errors
    ///
    /// Rejects unknown IDs or durations outside 1 to [`MAX_STEPS`].
    pub fn idle(id: &str, seed: u32, ticks: u16) -> Result<Self, ReplayError> {
        let flight = built_in(id, seed)?;
        Self::assemble(id.to_owned(), flight, vec![Hold(ticks, 0, 0, false)])
    }

    /// Decode a single JSON request, for example
    /// `Replay::read(std::io::stdin().lock())`. The document supplies
    /// `pack`, `id`, `path`, `seed` and run-length encoded `inputs`.
    ///
    /// # Errors
    ///
    /// Preserves I/O and syntax errors. Rejects oversized documents, invalid
    /// schedules (including unselected siblings), paths and controls.
    pub fn read(input: impl Read) -> Result<Self, ReplayError> {
        let mut bytes = Vec::new();
        let limit = u64::try_from(MAX_BYTES + 1).map_err(|_| ReplayError::Size)?;
        input.take(limit).read_to_end(&mut bytes)?;
        if bytes.len() > MAX_BYTES {
            return Err(ReplayError::Size);
        }
        let mut decoder = serde_json::Deserializer::from_slice(&bytes);
        let request: Request = crate::objects::object(&mut decoder)?;
        decoder.end()?;
        let pattern = request
            .pack
            .select(&request.id)
            .map_err(CatalogueError::from)?;
        let start = Flight::new(pattern, path(&request.path)?, request.seed);
        Self::assemble(request.id, start, request.inputs)
    }

    /// Check even the final hold before producing a playable recording.
    fn assemble(id: String, start: Flight, holds: Vec<Hold>) -> Result<Self, ReplayError> {
        let mut controls = Vec::new();
        for (index, Hold(duration, dx, dy, focus)) in holds.into_iter().enumerate() {
            let count = usize::from(duration);
            if count == 0 || count > MAX_STEPS - controls.len() {
                return Err(ReplayError::Duration);
            }
            let input = Input::new(dx, dy, focus).map_err(|_| ReplayError::Direction(index + 1))?;
            controls.extend(std::iter::repeat_n(input, count));
        }
        if controls.is_empty() {
            return Err(ReplayError::Duration);
        }
        Ok(Self {
            id,
            start,
            controls,
        })
    }

    /// Opponent identifier, e.g. `"moongate"` even on the Bastion flight path.
    #[must_use]
    pub fn id(&self) -> &str { &self.id }

    /// Fresh flight before any inputs. Clone this to compare two pilots.
    #[must_use]
    pub const fn start(&self) -> &Flight { &self.start }

    /// One validated decision per tick, e.g. 720 entries in a full recording.
    #[must_use]
    pub fn inputs(&self) -> &[Input] { &self.controls }

    /// Play the tape to completion, or stop at the first hit for a survival trial.
    ///
    /// ```
    /// use nadir_danmaku::Flight;
    /// let run = nadir_flight::Replay::idle("bastion", 7, 720)?;
    /// let mut discard = |_: &Flight| Ok::<_, std::convert::Infallible>(());
    /// let end = run.play(true, &mut discard)?;
    /// assert_eq!(end.tick(), 147, "first contact stops the trial");
    /// # Ok::<(), Box<dyn std::error::Error>>(())
    /// ```
    ///
    /// # Errors
    ///
    /// Reports any failed observation or input boundary with its tick.
    pub fn play<O: Observer>(
        &self,
        stop_on_hit: bool,
        observer: &mut O,
    ) -> Result<Flight, DriveError<TapeEnded, O::Error>> {
        let mut flight = self.start.clone();
        let mut inputs = self.controls.iter().copied();
        let steps = u32::try_from(inputs.len()).map_err(|_| nadir_danmaku::ClockExhausted)?;
        let stop = if stop_on_hit {
            Stop::FirstHit(steps)
        } else {
            Stop::Horizon(steps)
        };
        let mut pilot = |_: &Flight| inputs.next().ok_or(TapeEnded);
        drive(&mut flight, stop, &mut pilot, observer)?;
        Ok(flight)
    }
}
