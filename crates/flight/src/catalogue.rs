//! Resolve a sprite ID to its own immutable schedule and a named movement path.

use std::collections::BTreeMap;

use nadir_danmaku::{Flight, FlightPath};
use serde::Deserialize;
use thiserror::Error;

use crate::pack::{Pack, PackError};

const PACKS: [&str; 3] = [
    include_str!("../../../assets/combat/patterns.json"),
    include_str!("../../../assets/combat/campaign/enemies.json"),
    include_str!("../../../assets/combat/campaign/bosses.json"),
];
const TACTICS: &str = include_str!("../../../assets/combat/campaign/tactics.json");

/// Only the path key is needed from the gallery's presentation metadata.
#[derive(Deserialize)]
struct Tactic<'a> {
    path: &'a str,
}

/// Failure to resolve a catalogue entry or an explicit path.
#[derive(Debug, Error)]
pub enum CatalogueError {
    /// An embedded pack or movement table is malformed.
    #[error("invalid embedded catalogue: {0}")]
    Decode(#[from] serde_json::Error),
    /// A named movement is outside the nine supported paths.
    #[error("unknown flight path")]
    Path,
    /// The schedule cannot be deployed.
    #[error(transparent)]
    Pack(#[from] PackError),
}

/// Translate the stable gallery key, for example `"tern"` to [`FlightPath::Tern`].
pub(crate) fn path(key: &str) -> Result<FlightPath, CatalogueError> {
    match key {
        "tern" => Ok(FlightPath::Tern),
        "wasp" => Ok(FlightPath::Wasp),
        "scarab" => Ok(FlightPath::Scarab),
        "skate" => Ok(FlightPath::Skate),
        "ace" => Ok(FlightPath::Ace),
        "raptor" => Ok(FlightPath::Raptor),
        "hermit" => Ok(FlightPath::Hermit),
        "manta" => Ok(FlightPath::Manta),
        "bastion" => Ok(FlightPath::Bastion),
        _ => Err(CatalogueError::Path),
    }
}

/// Start one of the 42 built-in flights at tick zero. Retain or clone the
/// initial flight when comparing many pilots on the same deployment.
///
/// ```
/// let start = nadir_flight::built_in("moongate", 7)?;
/// assert_eq!(start.tick(), 0, "no input has been applied yet");
/// # Ok::<(), nadir_flight::CatalogueError>(())
/// ```
///
/// # Errors
///
/// Returns [`CatalogueError`] for unknown IDs, invalid schedules or paths.
pub fn built_in(id: &str, seed: u32) -> Result<Flight, CatalogueError> {
    let tactics: BTreeMap<&str, Tactic<'_>> = serde_json::from_str(TACTICS)?;
    for source in PACKS {
        let pack: Pack = serde_json::from_str(source)?;
        if pack.ids().any(|name| name == id) {
            let key = tactics.get(id).map_or(id, |entry| entry.path);
            return Ok(Flight::new(pack.select(id)?, path(key)?, seed));
        }
    }
    Err(PackError::Missing.into())
}
