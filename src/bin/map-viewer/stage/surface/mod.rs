//! Apply tile stencils, palette cycles and refraction on the source pixel grid.

mod palette;
#[cfg(test)]
mod tests;

use cap_std::fs::Dir;
use eyre::{Context, Result, ensure, eyre};
use serde::Deserialize;

use super::{Atlas, PITCH, Stage, WIDTH};

#[derive(Clone, Copy, Deserialize)]
pub(super) enum Material {
    Land,
    Surf,
    River,
    Neon,
    Sea,
    Ice,
    Magma,
}

/// Tiled file properties are relative to the map directory.
#[derive(Deserialize)]
pub(super) struct Property {
    name: String,
    value: serde_json::Value,
}

/// Each stencil texel covers one two-by-two block on the corresponding tile.
pub(super) struct Surface {
    material: Material,
    mask: Vec<u8>,
}

#[derive(Clone, Copy)]
struct Texel {
    colour: [u8; 3],
    mask: u8,
}

#[derive(Clone, Copy)]
struct Sample {
    x: usize,
    y: usize,
    time: usize,
}

impl Surface {
    /// Load the matching half-scale atlas, e.g. Bondi's shoreline stencil.
    pub(super) fn load(
        dir: &Dir,
        material: Material,
        sheet: &Atlas,
        size: (u32, u32),
    ) -> Result<Option<Self>> {
        if matches!(material, Material::Land) {
            return Ok(None);
        }
        let file = sheet
            .properties
            .iter()
            .find(|p| p.name == "stencil")
            .and_then(|p| p.value.as_str())
            .ok_or_else(|| eyre!("{} needs a stencil file", sheet.image))?;
        let png = dir.read(file).wrap_err_with(|| format!("opening {file}"))?;
        let stencil = image::load_from_memory_with_format(&png, image::ImageFormat::Png)?;
        ensure!(
            (stencil.width(), stencil.height()) == (size.0 >> 1, size.1 >> 1),
            "stencil {file} must be half the atlas width and height"
        );
        Ok(Some(Self {
            material,
            mask: stencil.into_luma8().into_raw(),
        }))
    }

    /// Sample the ground layer, including neighbouring tiles outside the camera.
    fn texel(&self, stage: &Stage, x: usize, y: usize) -> Option<Texel> {
        if x >= stage.width >> 1 || y >= stage.height >> 1 {
            return None;
        }
        let cell = (y >> 4) * (stage.width >> 5) + (x >> 4);
        let base = *stage.offsets.get(cell)?;
        let line = (y & 15) * 2;
        let column = (x & 15) * 2;
        let offset = base + line * PITCH + column * 4;
        let row = base.div_euclid(PITCH) + line;
        let col = base.rem_euclid(PITCH) + column * 4;
        let index = (row >> 1) * (PITCH >> 3) + (col >> 3);
        let mask = *self.mask.get(index)?;
        if mask == 0 {
            return None;
        }
        Some(Texel {
            colour: stage.atlas.get(offset..offset + 3)?.try_into().ok()?,
            mask,
        })
    }

    /// Refraction may cross a tile boundary but must stay on the same surface.
    fn colour(&self, stage: &Stage, at: Sample) -> Option<[u8; 3]> {
        let here = self.texel(stage, at.x, at.y)?;
        let shift = self.material.displacement(at, here.mask);
        let source = if shift == 0 {
            here
        } else {
            at.x.checked_add_signed(shift)
                .and_then(|x| self.texel(stage, x, at.y))
                .filter(|other| other.mask == here.mask)
                .unwrap_or(here)
        };
        Some(self.material.cycle(source, at))
    }

    /// Clip the two-pixel source grid at both edges on odd camera columns.
    fn paint_row(&self, stage: &Stage, row: &mut [u8], mut at: Sample) {
        let mut remaining = row;
        let mut bytes = if stage.origin.0 & 1 == 0 { 8 } else { 4 };
        while !remaining.is_empty() {
            let (block, rest) = remaining.split_at_mut(bytes.min(remaining.len()));
            if let Some([r, g, b]) = self.colour(stage, at) {
                block.as_chunks_mut::<4>().0.fill([r, g, b, 255]);
            }
            at.x += 1;
            remaining = rest;
            bytes = 8;
        }
    }
}

impl Stage {
    /// Apply the ground effect before sprites, e.g. a boat stays above the waves.
    pub(super) fn draw_surface(&self, frame: &mut [u8], tick: u32) {
        let Some(surface) = &self.surface else {
            return;
        };
        let (left, top) = self.origin;
        let time = usize::try_from(tick & 0x000f_ffff).unwrap_or_default();
        for (dy, row) in frame
            .as_chunks_mut::<{ WIDTH * 4 }>()
            .0
            .iter_mut()
            .enumerate()
        {
            let at = Sample {
                x: left >> 1,
                y: usize::midpoint(top, dy),
                time,
            };
            surface.paint_row(self, row, at);
        }
    }
}
