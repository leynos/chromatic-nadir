//! Translate compiled packs and input tapes to headless danmaku flights.
//!
//! For example, `Replay::watch("moongate")` prepares the gallery's original
//! Hong Kong flight. The [`nadir_danmaku`] crate owns the simulation.

mod catalogue;
mod objects;
pub mod pack;
mod replay;

pub use catalogue::{CatalogueError, built_in};
pub use replay::{MAX_BYTES, MAX_STEPS, Replay, ReplayError, TapeEnded};
