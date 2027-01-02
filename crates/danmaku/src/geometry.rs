//! Native coordinates and swept contact, keeping the reference evaluation order.
//! Use the Node variant for the offline field. A last-bit difference in a
//! velocity can change whether a dart at the guard band survives a step.

use std::f64::consts::{PI, SQRT_2};

use ferrigura_jsmath::node as trig;

use crate::{Bearing, Bullet, CORE_RADIUS, Fan, FlightPath, HZ, Input, Muzzle};

const RADIANS: f64 = PI / 180.0;
const WIDTH: f64 = 240.0;
const HEIGHT: f64 = 320.0;
const MARGIN: f64 = 6.0;
const EXIT: f64 = 8.0;

/// A point or displacement in native pixels, with positive y pointing down.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Point {
    /// Horizontal component, increasing rightwards.
    pub x: f64,
    /// Vertical component, increasing downwards.
    pub y: f64,
}

/// Seed-derived motion shared by the enemy path, pilot start and gun positions.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Approach {
    path: FlightPath,
    sign: f64,
    phase: f64,
}

impl Approach {
    /// Split a mirrored pair without overflowing at the largest seed.
    pub(crate) fn new(path: FlightPath, seed: u32) -> Self {
        let pair = seed >> 1;
        let phase = (pair.rem_euclid(360) * 137).rem_euclid(360);
        let sign = if seed.is_multiple_of(2) { 1.0 } else { -1.0 };
        Self {
            path,
            sign,
            phase: f64::from(phase),
        }
    }

    /// Reflect the initial pilot offset, e.g. seed zero starts in the centre.
    #[expect(
        clippy::float_arithmetic,
        reason = "pilot offsets share the fractional world coordinate system"
    )]
    pub(crate) fn start(self, seed: u32) -> Point {
        let pair = seed >> 1;
        let offset = f64::from((pair.rem_euclid(89) * 31 + 44).rem_euclid(89)) - 44.0;
        Point {
            x: 120.0 + self.sign * offset,
            y: 264.0,
        }
    }

    /// The vertical wave runs twice as fast, e.g. at tick zero Tern is at y = 43 for seed zero.
    #[expect(
        clippy::float_arithmetic,
        reason = "preserve the reference phase and fractional sine displacement"
    )]
    pub(crate) fn pose(self, tick: u32) -> Point {
        let (travel, height) = self.path.envelope();
        let angle = (self.phase + f64::from(tick) * 1.5) * RADIANS;
        Point {
            x: 120.0 + self.sign * travel * trig::sin(angle),
            y: height + 4.0 * trig::sin(2.0 * angle),
        }
    }

    /// Carry a muzzle with the aircraft and reflect only its x offset.
    #[expect(
        clippy::float_arithmetic,
        reason = "the emitter centre can be between pixels"
    )]
    pub(crate) fn muzzle(self, enemy: Point, offset: Muzzle) -> Point {
        Point {
            x: enemy.x + self.sign * f64::from(offset.x),
            y: enemy.y + f64::from(offset.y),
        }
    }

    /// Lock aim once per burst, measured from down towards the right.
    #[expect(
        clippy::float_arithmetic,
        reason = "the aim uses unrounded pre-movement positions"
    )]
    pub(crate) fn aim(self, to_pilot: Point, fan: Fan, index: u32) -> Volley {
        let bearing = match fan.bearing {
            Bearing::Fixed(_) => 0.0,
            Bearing::Aimed(_) => trig::atan2(to_pilot.x, to_pilot.y),
        };
        let centre = f64::from(fan.bearing.angle()) + f64::from(index) * f64::from(fan.turn);
        Volley {
            fan,
            centre,
            bearing,
            sign: self.sign,
        }
    }
}

/// Heading locked at the trigger boundary, reused by every sibling.
pub(crate) struct Volley {
    fan: Fan,
    centre: f64,
    bearing: f64,
    sign: f64,
}

impl Volley {
    /// Even counts have half-step offsets, e.g. two children at ±7.5 degrees.
    #[expect(
        clippy::float_arithmetic,
        reason = "fans straddle the centre at half-degree precision and move subpixel distances"
    )]
    pub(crate) fn velocity(&self, child: u16, speed: u16) -> Point {
        let index = f64::from(child) - f64::from(self.fan.count - 1) / 2.0;
        let offset = self.centre + index * f64::from(self.fan.step);
        let angle = self.bearing + self.sign * offset * RADIANS;
        let scale = f64::from(speed) / f64::from(HZ);
        Point {
            x: scale * trig::sin(angle),
            y: scale * trig::cos(angle),
        }
    }
}

impl Point {
    /// Preserve subpixel differences, e.g. from a moving gun to its target.
    #[expect(
        clippy::float_arithmetic,
        reason = "the relative segment must retain fractional endpoints"
    )]
    pub(crate) fn relative_to(self, origin: Self) -> Self {
        Self {
            x: self.x - origin.x,
            y: self.y - origin.y,
        }
    }

    /// Clamp the new position first so collision uses the actual displacement.
    #[expect(
        clippy::float_arithmetic,
        reason = "normalize diagonals and keep half-speed focused movement between pixels"
    )]
    pub(crate) fn travel(self, input: Input) -> Self {
        let speed = if input.focus { 1.5 } else { 3.0 };
        let diagonal = input.dx != 0 && input.dy != 0;
        let scale = if diagonal { speed / SQRT_2 } else { speed };
        Self {
            x: (self.x + f64::from(input.dx) * scale).clamp(MARGIN, WIDTH - MARGIN),
            y: (self.y + f64::from(input.dy) * scale).clamp(MARGIN, HEIGHT - MARGIN),
        }
    }

    /// Keep the travelled distance fractional until the frame is drawn.
    #[expect(
        clippy::float_arithmetic,
        reason = "the reference integrates velocity by repeated binary64 addition"
    )]
    pub(crate) fn moved(self, velocity: Self) -> Self {
        Self {
            x: self.x + velocity.x,
            y: self.y + velocity.y,
        }
    }

    /// The eight-pixel guard band includes its edge, for example x = −8.
    pub(crate) fn visible(self) -> bool {
        const X_RANGE: std::ops::RangeInclusive<f64> = -EXIT..=WIDTH + EXIT;
        const Y_RANGE: std::ops::RangeInclusive<f64> = -EXIT..=HEIGHT + EXIT;
        X_RANGE.contains(&self.x) && Y_RANGE.contains(&self.y)
    }
}

/// A player segment over a single tick, with displacement already clamped.
pub(crate) struct Motion {
    start: Point,
    pub(crate) end: Point,
    delta: Point,
}

impl Motion {
    /// Resolve the attempted step once, even on a frame with hundreds of shots.
    pub(crate) fn new(start: Point, input: Input) -> Self {
        let end = start.travel(input);
        let delta = end.relative_to(start);
        Self { start, end, delta }
    }

    /// Minimize relative distance on the closed segment, including tangencies.
    #[expect(
        clippy::float_arithmetic,
        reason = "swept discs need subpixel projection and inclusive endpoint tests"
    )]
    pub(crate) fn touches(&self, bullet: &Bullet) -> bool {
        let x = bullet.position.x - self.start.x;
        let y = bullet.position.y - self.start.y;
        let vx = bullet.velocity.x - self.delta.x;
        let vy = bullet.velocity.y - self.delta.y;
        let square = vx * vx + vy * vy;
        let time = if square == 0.0 {
            0.0
        } else {
            (-(x * vx + y * vy) / square).clamp(0.0, 1.0)
        };
        let dx = x + time * vx;
        let dy = y + time * vy;
        let distance = f64::from(CORE_RADIUS + bullet.shot.radius());
        dx * dx + dy * dy <= distance * distance
    }
}
