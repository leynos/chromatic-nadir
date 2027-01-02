//! Move individual scenery sprites along editable Tiled paths in world space.

use std::collections::HashMap;

use cap_std::fs::Dir;
use eyre::{Result, ensure, eyre};
use image::{ImageBuffer, Rgba};
use serde::Deserialize;

use crate::stage::{HEIGHT, WIDTH};

mod pivot;
mod sprite;

use sprite::Sprite;

#[derive(Debug, Clone, Copy, Deserialize, Default)]
struct Point {
    x: i64,
    y: i64,
}

#[derive(Deserialize)]
struct Property {
    name: String,
    value: u32,
}

#[derive(Deserialize)]
pub(super) struct Actor {
    name: String,
    #[serde(rename = "type")]
    kind: String,
    #[serde(flatten)]
    origin: Point,
    #[serde(default)]
    polyline: Vec<Point>,
    properties: Vec<Property>,
    visible: bool,
}

struct Track {
    kind: String,
    points: Vec<Point>,
    ticks: u32,
    phase: u32,
    playback: Playback,
    frames: u32,
    plane: Plane,
}

/// A strip either loops to a clock or follows the heading of its rail or road.
enum Playback {
    Loop(u32),
    Heading,
}

/// The same camera and clock drive both passes around the crossing tiles.
#[derive(Clone, Copy)]
pub(super) struct View {
    pub(super) origin: (usize, usize),
    pub(super) tick: u32,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Plane {
    Ground,
    Deck,
}

impl Actor {
    /// Require explicit timing so missing metadata does not freeze a sprite.
    fn property(&self, name: &str) -> Result<u32> {
        self.properties
            .iter()
            .find(|p| p.name == name)
            .map(|p| p.value)
            .ok_or_else(|| eyre!("{} needs a {name} property", self.name))
    }

    /// Still sprites and single cycles predate frame strips.
    fn optional(&self, name: &str, fallback: u32) -> u32 {
        self.properties
            .iter()
            .find(|p| p.name == name)
            .map_or(fallback, |p| p.value)
    }

    /// A directional strip has a straight-ahead image between left and right.
    fn playback(&self, frames: u32) -> Result<Playback> {
        let cycles = self.optional("cycles", 1);
        match (self.optional("steer", 0), cycles) {
            (0, 1..=256) => Ok(Playback::Loop(cycles)),
            (1, 1) if frames >= 3 && frames & 1 == 1 => Ok(Playback::Heading),
            _ => eyre::bail!("invalid playback for {}", self.name),
        }
    }

    /// Resolve relative Tiled vertices before interpolating between them.
    fn into_track(self) -> Result<Track> {
        let ticks = self.property("ticks")?;
        let phase = self.property("phase")?;
        ensure!(
            (1..=36000).contains(&ticks) && phase < ticks,
            "invalid timing for {}",
            self.name
        );
        let frames = self.optional("frames", 1);
        ensure!(
            (1..=64).contains(&frames),
            "invalid frame count for {}",
            self.name
        );
        let playback = self.playback(frames)?;
        let plane = match self.optional("deck", 0) {
            0 => Plane::Ground,
            1 => Plane::Deck,
            _ => eyre::bail!("invalid deck property for {}", self.name),
        };
        ensure!(self.polyline.len() <= 256, "too many vertices");
        let mut points = Vec::new();
        for vertex in self.polyline {
            points.push(Point {
                x: self.origin.x.saturating_add(vertex.x),
                y: self.origin.y.saturating_add(vertex.y),
            });
        }
        if points.is_empty() {
            points.push(self.origin);
        }
        ensure!(
            points
                .iter()
                .all(|p| p.x.abs_diff(0) < 32768 && p.y.abs_diff(0) < 32768),
            "invalid path"
        );
        if matches!(playback, Playback::Heading) {
            ensure!(
                points.len() > 1
                    && points
                        .iter()
                        .zip(points.iter().skip(1))
                        .all(|(a, b)| a.y > b.y),
                "a steering path must run north"
            );
        }
        Ok(Track {
            kind: self.kind,
            points,
            ticks,
            phase,
            playback,
            frames,
            plane,
        })
    }
}

impl Track {
    /// The path may take many footfalls or pass through several bends.
    fn cel(&self, time: u32, a: Point, b: Point) -> u32 {
        match self.playback {
            Playback::Loop(cycles) => {
                let phase = (time * cycles).rem_euclid(self.ticks);
                (phase * self.frames).div_euclid(self.ticks)
            }
            Playback::Heading => {
                let run = (a.y - b.y).max(1);
                let turn = (b.x - a.x).clamp(-run, run);
                let scaled = (run + turn) * i64::from(self.frames >> 1) + (run >> 1);
                u32::try_from(scaled.div_euclid(run)).unwrap_or_default()
            }
        }
    }

    /// One segment takes the same time as every other segment.
    fn pose(&self, time: u32) -> Option<(Point, u32)> {
        let segments = u32::try_from(self.points.len().checked_sub(1)?).ok()?;
        let cursor = time * segments;
        let index = usize::try_from(cursor.div_euclid(self.ticks)).ok()?;
        let a = self.points.get(index)?;
        let b = self.points.get(index + 1).unwrap_or(a);
        let offset = i64::from(cursor.rem_euclid(self.ticks));
        let lerp = |start: i64, end: i64| {
            start + ((end - start) * offset).div_euclid(i64::from(self.ticks))
        };
        let centre = Point {
            x: lerp(a.x, b.x),
            y: lerp(a.y, b.y),
        };
        Some((centre, self.cel(time, *a, *b)))
    }
}

/// One copy of each sprite is shared by all paths in the active map.
#[derive(Default)]
pub(super) struct Scene {
    tracks: Vec<Track>,
    sprites: HashMap<String, Sprite>,
}

type Frame<'a> = ImageBuffer<Rgba<u8>, &'a mut [u8]>;

impl Scene {
    /// Resolve a motion layer, e.g. repeated wagons share one image.
    pub(super) fn load(dir: &Dir, actors: Vec<Actor>) -> Result<Self> {
        let mut scene = Self::default();
        let sprites = dir.open_dir("motion")?;
        for actor in actors.into_iter().filter(|actor| actor.visible) {
            let track = actor.into_track()?;
            if let Some(existing) = scene.sprites.get(&track.kind) {
                ensure!(
                    existing.frames == track.frames,
                    "inconsistent frames for {}",
                    track.kind
                );
            } else {
                let sprite = Sprite::load(&sprites, &track.kind, track.frames)?;
                scene.sprites.insert(track.kind.clone(), sprite);
            }
            scene.tracks.push(track);
        }
        Ok(scene)
    }

    /// Project a tick into the camera, e.g. zero gives the authored start.
    pub(super) fn paint(&self, frame: &mut [u8], view: View, plane: Plane) {
        let Some(mut target) = Frame::from_raw(480, 640, frame) else {
            return;
        };
        for track in self.tracks.iter().filter(|track| track.plane == plane) {
            let time = (view.tick.rem_euclid(track.ticks) + track.phase).rem_euclid(track.ticks);
            let Some((point, cel)) = track.pose(time) else {
                continue;
            };
            let Some(at) = project(point, view.origin) else {
                continue;
            };
            let Some(sprite) = self.sprites.get(&track.kind) else {
                continue;
            };
            if track.kind == "pivot" {
                pivot::paint(
                    &mut target,
                    &sprite.body,
                    at,
                    (time * 360).div_euclid(track.ticks),
                );
            } else {
                sprite.paint(&mut target, at, cel);
            }
        }
    }
}

/// Cull only when even the longest wake or truss is off screen.
fn project(point: Point, origin: (usize, usize)) -> Option<Point> {
    let x = point.x - i64::try_from(origin.0).ok()?;
    let y = point.y - i64::try_from(origin.1).ok()?;
    let right = i64::try_from(WIDTH).ok()? + 320;
    let bottom = i64::try_from(HEIGHT).ok()? + 320;
    ((-320..right).contains(&x) && (-320..bottom).contains(&y)).then_some(Point { x, y })
}

/// Round the weighted average once, after combining both colour terms.
fn composite(dest: &mut Rgba<u8>, source: Rgba<u8>) {
    let Rgba([red, green, blue, alpha]) = source;
    match alpha {
        0 => {}
        255 => *dest = source,
        _ => {
            let weight = u16::from(alpha);
            let blend = |a, b| {
                u8::try_from(
                    (u16::from(a) * weight + u16::from(b) * (255 - weight) + 127).div_euclid(255),
                )
                .unwrap_or_default()
            };
            let Rgba([r, g, b, _]) = *dest;
            *dest = Rgba([blend(red, r), blend(green, g), blend(blue, b), 255]);
        }
    }
}

#[cfg(test)]
mod tests;
