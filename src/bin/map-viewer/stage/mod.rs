//! Load finite Tiled maps and copy only visible tile spans to the frame.

use cap_std::{ambient_authority, fs::Dir};
use eyre::{Context, Result, ensure, eyre};
use serde::Deserialize;

mod surface;

use surface::{Material, Surface};

use crate::motion::{Actor, Plane, Scene, View};

pub(super) const WIDTH: usize = 480;
pub(super) const HEIGHT: usize = 640;
const TILE: usize = 32;
const STRIDE: usize = TILE * 4;
const COLUMNS: usize = 64;
const PITCH: usize = COLUMNS * STRIDE;

#[derive(Deserialize)]
struct Map {
    class: Material,
    width: usize,
    height: usize,
    tilewidth: usize,
    tileheight: usize,
    layers: Vec<Layer>,
    tilesets: [Atlas; 1],
}

#[derive(Deserialize)]
struct Atlas {
    image: String,
    firstgid: usize,
    columns: usize,
    tilecount: usize,
    #[serde(default)]
    properties: Vec<surface::Property>,
}

#[derive(Deserialize)]
#[serde(tag = "type")]
enum Layer {
    #[serde(rename = "tilelayer")]
    Tiles {
        data: Vec<usize>,
        visible: bool,
        name: String,
    },
    #[serde(rename = "objectgroup")]
    Objects {
        name: String,
        objects: Vec<serde_json::Value>,
    },
}

/// A map holds byte offsets into one opaque atlas for fast scanline copies.
pub(super) struct Stage {
    pub(super) name: String,
    atlas: Vec<u8>,
    offsets: Vec<usize>,
    bridges: Vec<Option<usize>>,
    scene: Scene,
    surface: Option<Surface>,
    width: usize,
    height: usize,
    origin: (usize, usize),
}

impl Map {
    /// Read actor paths separately from the designer's gameplay annotations.
    fn scenery(&self, dir: &Dir) -> Result<Scene> {
        for layer in &self.layers {
            if let Layer::Objects { name, objects } = layer
                && name == "Motion"
            {
                let actors = objects
                    .iter()
                    .map(Actor::deserialize)
                    .collect::<Result<Vec<_>, _>>()?;
                return Scene::load(dir, actors);
            }
        }
        eyre::bail!("missing Motion layer")
    }

    /// Crossings obscure vehicles and surface motion underneath them.
    fn crossings(&self) -> Result<Vec<Option<usize>>> {
        let [sheet] = &self.tilesets;
        let mut cells = vec![None; self.width * self.height];
        for layer in self.layers.iter().skip(1) {
            if let Layer::Tiles {
                data,
                visible: true,
                ..
            } = layer
            {
                resolve_layer(&mut cells, data, sheet.tilecount)?;
            }
        }
        Ok(cells)
    }

    /// Validate the fixed sheet layout and resolve overlapping opaque cells.
    fn resolve(&self) -> Result<Vec<usize>> {
        let [sheet] = &self.tilesets;
        ensure!(
            (self.tilewidth, self.tileheight) == (TILE, TILE),
            "expected 32-pixel tiles"
        );
        ensure!(
            (sheet.firstgid, sheet.columns) == (1, COLUMNS),
            "unexpected atlas layout"
        );
        ensure!(
            self.width == 24 && (20..=338).contains(&self.height),
            "invalid stage extent"
        );
        let mut cells = vec![None; self.width * self.height];
        if let Some(Layer::Tiles {
            data,
            visible: true,
            ..
        }) = self.layers.first()
        {
            resolve_layer(&mut cells, data, sheet.tilecount)?;
        }
        cells
            .into_iter()
            .collect::<Option<_>>()
            .ok_or_else(|| eyre!("uncovered terrain"))
    }
}

/// Zero is transparent in Tiled. Positive IDs start at one.
fn resolve_layer(cells: &mut [Option<usize>], data: &[usize], count: usize) -> Result<()> {
    ensure!(cells.len() == data.len(), "incorrect layer length");
    for (cell, &id) in cells.iter_mut().zip(data) {
        ensure!(id <= count, "tile {id} exceeds atlas size {count}");
        if let Some(index) = id.checked_sub(1) {
            *cell = Some((index >> 6) * TILE * PITCH + (index & (COLUMNS - 1)) * STRIDE);
        }
    }
    Ok(())
}

impl Stage {
    /// Open a numbered stage at the centre of its southern edge.
    ///
    /// For example, `Stage::load(1)?` opens the New Zealand farms.
    pub(super) fn load(number: u8) -> Result<Self> {
        let dir = Dir::open_ambient_dir(
            concat!(env!("CARGO_MANIFEST_DIR"), "/assets/stages"),
            ambient_authority(),
        )?;
        let path = format!("{number:02}.tmj");
        let file = dir
            .open(&path)
            .wrap_err_with(|| format!("opening {path}"))?;
        let map: Map = serde_json::from_reader(std::io::BufReader::new(file))?;
        let [sheet] = &map.tilesets;
        let atlas =
            image::load_from_memory_with_format(&dir.read(&sheet.image)?, image::ImageFormat::Png)?
                .into_rgba8();
        ensure!(
            atlas.width() == 2048 && atlas.height() <= 4096,
            "invalid atlas dimensions"
        );
        ensure!(
            sheet.tilecount <= usize::try_from(atlas.height())?.div_euclid(TILE) * COLUMNS,
            "truncated tile sheet"
        );
        let Some(Layer::Tiles { name, .. }) = map.layers.first() else {
            eyre::bail!("missing terrain")
        };
        let offsets = map.resolve()?;
        let width = map.width * TILE;
        let height = map.height * TILE;
        Ok(Self {
            name: name.clone(),
            offsets,
            bridges: map.crossings()?,
            scene: map.scenery(&dir)?,
            surface: Surface::load(&dir, map.class, sheet, atlas.dimensions())?,
            atlas: atlas.into_raw(),
            width,
            height,
            origin: ((width - WIDTH) >> 1, height - HEIGHT),
        })
    }

    /// Northern coordinate of the last viewport, e.g. 0 at the finale.
    pub(super) const fn y(&self) -> usize { self.origin.1 }

    /// Maximum scroll position, e.g. 5760 on a 6400-pixel map.
    pub(super) const fn bottom(&self) -> usize { self.height - HEIGHT }

    /// Move within the stage. For example, `pan(0, -32)` advances one tile.
    pub(super) fn pan(&mut self, dx: isize, dy: isize) {
        self.origin.0 = self
            .origin
            .0
            .saturating_add_signed(dx)
            .min(self.width - WIDTH);
        self.origin.1 = self.origin.1.saturating_add_signed(dy).min(self.bottom());
    }

    /// Fill the 480 by 640 RGBA buffer, e.g. `stage.draw(pixels.frame_mut(), 0)`.
    pub(super) fn draw(&self, frame: &mut [u8], tick: u32) {
        self.draw_plane(frame, false);
        self.draw_surface(frame, tick);
        let view = View {
            origin: self.origin,
            tick,
        };
        self.scene.paint(frame, view, Plane::Ground);
        self.draw_plane(frame, true);
        self.scene.paint(frame, view, Plane::Deck);
    }

    /// Resolve the visible tile rows at arbitrary pixel offsets.
    fn draw_plane(&self, frame: &mut [u8], bridges: bool) {
        let (x, y) = self.origin;
        for (dy, row) in frame
            .as_chunks_mut::<{ WIDTH * 4 }>()
            .0
            .iter_mut()
            .take(HEIGHT)
            .enumerate()
        {
            let first = ((y + dy) >> 5) * (self.width >> 5) + (x >> 5);
            let line = ((y + dy) & 31) * PITCH;
            let spans = self
                .offsets
                .iter()
                .zip(&self.bridges)
                .skip(first)
                .map(|(&ground, &top)| if bridges { top } else { Some(ground) });
            self.draw_row(row, spans, line);
        }
    }

    /// The first and last span may cover only part of a tile.
    fn draw_row(
        &self,
        mut row: &mut [u8],
        spans: impl Iterator<Item = Option<usize>>,
        line: usize,
    ) {
        let mut skip = (self.origin.0 & 31) * 4;
        for offset in spans {
            let len = row.len().min(STRIDE - skip);

            let (dest, rest) = row.split_at_mut(len);
            if let Some(start) = offset.map(|base| base + line + skip)
                && let Some(src) = self.atlas.get(start..start + len)
            {
                dest.copy_from_slice(src);
            }
            if rest.is_empty() {
                break;
            }
            row = rest;
            skip = 0;
        }
    }
}

#[cfg(test)]
mod tests;
