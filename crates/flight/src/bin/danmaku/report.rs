//! Emit either one summary or a sequence of complete newline-delimited boundaries.

use std::io::{self, Write};

use nadir_danmaku::{Bullet, CORE_RADIUS, Flight, Hit, Observer, Point, Shot, Warning};
use nadir_flight::Replay;
use serde::Serialize;

use super::CommandError;

#[derive(Serialize)]
struct Contact {
    tick: u32,
    id: u64,
}

impl From<Hit> for Contact {
    fn from(hit: Hit) -> Self {
        Self {
            tick: hit.tick,
            id: hit.id,
        }
    }
}

#[derive(Serialize)]
struct Position {
    x: f64,
    y: f64,
}

impl From<Point> for Position {
    fn from(point: Point) -> Self {
        Self {
            x: point.x,
            y: point.y,
        }
    }
}

#[derive(Serialize)]
struct Core {
    x: f64,
    y: f64,
    radius: u8,
    focus: bool,
}

/// Use the gallery vocabulary for both warnings and live bullets.
const fn label(shot: Shot) -> &'static str {
    match shot {
        Shot::Dart => "dart",
        Shot::Round => "round",
    }
}

#[derive(Serialize)]
struct Projectile {
    id: u64,
    shot: &'static str,
    age: u16,
    x: f64,
    y: f64,
    vx: f64,
    vy: f64,
    radius: u8,
}

impl From<&Bullet> for Projectile {
    fn from(bullet: &Bullet) -> Self {
        Self {
            id: bullet.id,
            shot: label(bullet.shot),
            age: bullet.age,
            x: bullet.position.x,
            y: bullet.position.y,
            vx: bullet.velocity.x,
            vy: bullet.velocity.y,
            radius: bullet.shot.radius(),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Cue {
    x: f64,
    y: f64,
    in_ticks: u32,
    shot: &'static str,
}

impl From<Warning> for Cue {
    fn from(warning: Warning) -> Self {
        Self {
            x: warning.position.x,
            y: warning.position.y,
            in_ticks: warning.in_ticks,
            shot: label(warning.shot),
        }
    }
}

#[derive(Serialize)]
struct Frame<'a> {
    tick: u32,
    player: Core,
    enemy: Position,
    bullets: &'a [Projectile],
    hit: Option<Contact>,
    serial: u64,
    warnings: &'a [Cue],
}

/// Reuse the largest frame's two buffers across the entire trace.
struct Trace<'a, W> {
    output: &'a mut W,
    bullets: Vec<Projectile>,
    warnings: Vec<Cue>,
}

impl<W: Write> Observer for Trace<'_, W> {
    type Error = io::Error;

    fn observe(&mut self, flight: &Flight) -> io::Result<()> {
        let player = flight.player();
        self.bullets.clear();
        self.bullets
            .extend(flight.bullets().iter().map(Projectile::from));
        self.warnings.clear();
        self.warnings.extend(flight.warnings().map(Cue::from));
        let frame = Frame {
            tick: flight.tick(),
            player: Core {
                x: player.position.x,
                y: player.position.y,
                radius: CORE_RADIUS,
                focus: player.focus,
            },
            enemy: flight.enemy().into(),
            bullets: &self.bullets,
            hit: flight.hit().map(Contact::from),
            serial: flight.serial(),
            warnings: &self.warnings,
        };
        line(self.output, &frame)
    }
}

#[derive(Serialize)]
struct Summary<'a> {
    id: &'a str,
    seed: u32,
    tick: u32,
    serial: u64,
    live: usize,
    peak: usize,
    hit: Option<Contact>,
}

/// Emit one complete JSON value at a time, including its line delimiter.
fn line(output: &mut impl Write, record: &impl Serialize) -> io::Result<()> {
    serde_json::to_writer(&mut *output, record)?;
    output.write_all(b"\n")
}

/// Choose the format before stepping, e.g. two moves produce three trace records.
pub(super) fn write(
    run: &Replay,
    trace: bool,
    first_hit: bool,
    output: &mut impl Write,
) -> Result<(), CommandError> {
    if trace {
        let mut writer = Trace {
            output,
            bullets: Vec::new(),
            warnings: Vec::new(),
        };
        run.play(first_hit, &mut writer)?;
    } else {
        let mut peak = 0;
        let mut count = |f: &Flight| {
            peak = peak.max(f.bullets().len());
            Ok::<_, io::Error>(())
        };
        let end = run.play(first_hit, &mut count)?;
        let result = Summary {
            id: run.id(),
            seed: end.seed(),
            tick: end.tick(),
            serial: end.serial(),
            live: end.bullets().len(),
            peak,
            hit: end.hit().map(Contact::from),
        };
        line(output, &result)?;
    }
    Ok(output.flush()?)
}
