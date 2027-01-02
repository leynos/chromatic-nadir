//! Cycle colour ramps through the ridges of two seamless height fields.

use super::{Material, Sample, Texel};

type Field = [u8; 128 * 128];
const FLOW: &Field = include_bytes!("../../../../../assets/stages/motion/flow.raw");
const CRESTS: &Field = include_bytes!("../../../../../assets/stages/motion/crests.raw");
const HARBOUR_WATER: u8 = 128;
const SOUTH_SPILLWAY: u8 = 192;
const NORTH_SPILLWAY: u8 = 224;

// A narrow crest and a broad trough keep the water dark between glints.
const SWELL: [i16; 32] = [
    -9, -10, -11, -11, -10, -9, -8, -6, -4, -2, 0, 3, 6, 9, 15, 25, 43, 54, 36, 18, 8, 3, 0, -2,
    -3, -3, -1, 3, 1, -2, -5, -7,
];
// Rust, orange, yellow, white and back through cooling red crust.
const HEAT: [[i16; 3]; 16] = [
    [-55, -35, -10],
    [-40, -32, -13],
    [-22, -23, -11],
    [0, -12, -9],
    [12, 1, -4],
    [24, 19, 1],
    [36, 42, 7],
    [50, 75, 23],
    [66, 98, 58],
    [55, 78, 28],
    [40, 52, 11],
    [30, 22, 3],
    [14, 3, -2],
    [-4, -10, -4],
    [-24, -24, -7],
    [-43, -30, -9],
];

/// Tile the field in world space without clamping at a camera edge.
fn sample(field: &Field, x: usize, y: usize) -> usize {
    let index = ((y & 127) << 7) | (x & 127);
    usize::from(field.get(index).copied().unwrap_or_default())
}

/// Clamp channels separately to preserve highlights at the ends of the ramp.
fn tint([r, g, b]: [u8; 3], [dr, dg, db]: [i16; 3]) -> [u8; 3] {
    let add = |value: u8, delta: i16| {
        u8::try_from((i16::from(value) + delta).clamp(0, 255)).unwrap_or_default()
    };
    [add(r, dr), add(g, dg), add(b, db)]
}

/// The lava palette follows contour lines while a slower field moves the crust.
fn lava([_, g, _]: [u8; 3], at: Sample) -> [i16; 3] {
    let slope = sample(FLOW, at.x, at.y);
    let band = (slope + usize::from(g) + at.y * 4) >> 4;
    let index = (band + (at.time >> 2)) & 15;
    HEAT.get(index).copied().unwrap_or_default()
}

/// Skew the two fields in different directions to break up repeating crests.
fn wave(at: Sample) -> i16 {
    let ridge = sample(CRESTS, (at.x >> 1) + (at.y >> 2), at.y * 3);
    let current = sample(
        FLOW,
        at.x + (at.time >> 3),
        (at.y >> 1) + (at.x >> 3) + (at.time >> 4),
    );
    let band = (ridge >> 2) + (current >> 3) + at.y * 3;
    let index = (band + (at.time >> 2)) & 31;
    let crest = SWELL.get(index).copied().unwrap_or_default();
    let strength = i16::try_from(current).unwrap_or_default().clamp(32, 160);
    (crest * strength) >> 7
}

/// Warm reflections follow the river. Deep water scatters more blue than red.
fn water(at: Sample, material: Material) -> [i16; 3] {
    let level = wave(at);
    match material {
        Material::River => [level, level, level >> 1],
        Material::Ice => [level, level + (level >> 1), level],
        Material::Sea => [level >> 1, (level * 3) >> 2, level],
        Material::Neon => [level >> 3, level >> 2, level >> 1],
        _ => [(level * 3) >> 2, level, level + (level >> 2)],
    }
}

/// Carry fine streaks through larger billows, away from the two facing gates.
fn white_water(at: Sample, mask: u8) -> [i16; 3] {
    let down = mask == SOUTH_SPILLWAY;
    let travel = at.time & 511;
    let along = at.y + if down { 512 - travel } else { travel };
    let across = at.x + 128 - (travel >> 2);
    let billow = sample(FLOW, across, along);
    let streak = sample(CRESTS, across * 3 + (along >> 1), along + (at.time >> 2));
    let level = i16::try_from(billow + streak).unwrap_or_default() - 235;
    let light = (level * 3) >> 2;
    [light, (light * 3) >> 2, light >> 1]
}

/// A moving pool of light races up each rail towards the timing gate.
fn neon(at: Sample, mask: u8) -> [i16; 3] {
    let index = if mask == 255 {
        ((at.y >> 2) + at.time) & 31
    } else {
        (sample(FLOW, at.x, at.y) + (at.time >> 1)) & 31
    };
    let pulse = SWELL.get(index).copied().unwrap_or_default();
    let intensity = if mask == 255 {
        2 * pulse - 9
    } else {
        pulse >> 1
    };
    [intensity, intensity, intensity]
}

impl Material {
    /// Sample in logical pixels, e.g. a positive offset draws foam farther inland.
    pub(super) fn displacement(self, at: Sample, mask: u8) -> isize {
        let (height, centre, bits) = match self {
            Self::Surf if mask == 192 => (sample(FLOW, at.time >> 2, at.y >> 2), 110, 4),
            Self::Neon if mask == HARBOUR_WATER => {
                // A slow swell carries the finer ripples across each reflection.
                let swell = sample(FLOW, at.time >> 3, at.y >> 1);
                let ripple = sample(CRESTS, at.time >> 2, at.y * 2);
                (ripple + (swell >> 1), 165, 5)
            }
            Self::Magma => (
                sample(FLOW, at.x >> 2, (at.y >> 1) + (at.time >> 2)),
                110,
                5,
            ),
            _ => return 0,
        };
        (isize::try_from(height).unwrap_or_default() - centre) >> bits
    }

    /// Rotate palette entries independently of displacement, e.g. on still water.
    pub(super) fn cycle(self, source: Texel, at: Sample) -> [u8; 3] {
        let delta = match self {
            Self::Magma => lava(source.colour, at),
            Self::Neon if source.mask == HARBOUR_WATER => water(at, self),
            Self::Neon => neon(at, source.mask),
            Self::Land => [0; 3],
            Self::Sea if matches!(source.mask, SOUTH_SPILLWAY | NORTH_SPILLWAY) => {
                white_water(at, source.mask)
            }
            Self::River | Self::Sea | Self::Ice | Self::Surf => water(at, self),
        };
        tint(source.colour, delta)
    }
}
