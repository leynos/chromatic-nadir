//! Inclusive version 1 limits shared by the PEG reader and native validator.
//! For example, `CYCLE.contains(&720)` accepts the longest loop.

use std::ops::RangeInclusive;

/// Period of one firing loop in ticks.
pub const CYCLE: RangeInclusive<u16> = 1..=720;
/// Offset of the first volley in ticks.
pub const START: RangeInclusive<u16> = 0..=719;
/// Gap between consecutive volleys in ticks.
pub const INTERVAL: RangeInclusive<u16> = 1..=720;
/// Number of trigger pulls in a rule.
pub const VOLLEYS: RangeInclusive<u16> = 1..=512;
/// Lateral muzzle displacement.
pub const X: RangeInclusive<i16> = -120..=120;
/// Vertical muzzle displacement.
pub const Y: RangeInclusive<i16> = -160..=160;
/// Number of children on each trigger pull.
pub const COUNT: RangeInclusive<u16> = 1..=48;
/// Degrees between adjacent children.
pub const STEP: RangeInclusive<u16> = 0..=360;
/// Signed initial offset or turn per volley in degrees.
pub const ANGLE: RangeInclusive<i16> = -360..=360;
/// Native pixels travelled per second.
pub const SPEED: RangeInclusive<u16> = 1..=240;
/// Hard limit for a single running emitter, including the newborn volley.
pub const MAX_LIVE: u32 = 600;
/// Maximum number of rules per emitter.
pub const MAX_RULES: usize = 64;
/// Maximum number of births over a single loop.
pub const MAX_SHOTS: u32 = 512;
