//! Keep timed frame strips at native density and clip each cel before doubling.

use cap_std::fs::Dir;
use eyre::{Context, Result, ensure};
use image::{Rgba, RgbaImage, imageops};

use super::{Frame, Point, composite};

pub(super) struct Sprite {
    pub(super) body: RgbaImage,
    pub(super) frames: u32,
    shade: Option<(RgbaImage, i64)>,
    tail: Option<(RgbaImage, i64)>,
}

/// Source rectangle in a vertical frame strip.
struct Cel<'a> {
    image: &'a RgbaImage,
    top: u32,
    height: u32,
}

/// Each object type is a simple asset name relative to the motion directory.
fn sheet(dir: &Dir, name: &str, frames: u32) -> Result<RgbaImage> {
    ensure!(
        !name.is_empty() && name.bytes().all(|b| b.is_ascii_lowercase() || b == b'_'),
        "invalid scenery name {name}"
    );
    let png = dir
        .read(format!("{name}.png"))
        .wrap_err_with(|| format!("reading sprite {name}"))?;
    let src = image::load_from_memory_with_format(&png, image::ImageFormat::Png)?.into_rgba8();
    ensure!(
        src.width() <= 288 && src.height() <= 288 * frames && src.height().is_multiple_of(frames),
        "invalid {frames}-frame strip for {name}"
    );
    Ok(src)
}

/// Project a tinted copy of the object's alpha channel onto the terrain.
fn shadow(body: &RgbaImage, kind: &str) -> Option<(RgbaImage, i64)> {
    let drop = match kind {
        "load" | "drone" => 26,
        "engine" | "wagon" | "medic" | "racer" | "loader" | "porter" | "shuttle" | "freight" => 8,
        _ => return None,
    };
    let shade = RgbaImage::from_fn(body.width(), body.height(), |x, y| {
        let Rgba([_, _, _, a]) = *body.get_pixel(x, y);
        Rgba([9, 12, 28, a >> 1])
    });
    Some((shade, drop))
}

impl Sprite {
    /// Load one shared strip, e.g. eight walking poses for a pedestrian.
    pub(super) fn load(dir: &Dir, kind: &str, frames: u32) -> Result<Self> {
        let body = if kind == "pivot" {
            ensure!(frames == 1, "the pivot rotates a single arm");
            let arm = sheet(dir, "arm", frames)?;
            imageops::resize(&arm, arm.width() * 2, arm.height() * 2, imageops::Nearest)
        } else {
            sheet(dir, kind, frames)?
        };
        let tail = match kind {
            "racer" => Some((sheet(dir, "trail", frames)?, 0)),
            "tug" => Some((
                sheet(dir, "wake", frames)?,
                i64::from(body.height().div_euclid(frames)) - 10,
            )),
            _ => None,
        };
        let shade = shadow(&body, kind);
        Ok(Self {
            body,
            frames,
            shade,
            tail,
        })
    }

    /// Draw the selected frame, e.g. the lifted foot on a walk cycle.
    pub(super) fn paint(&self, frame: &mut Frame<'_>, at: Point, index: u32) {
        let x = at.x - i64::from(self.body.width());
        let height = self.body.height().div_euclid(self.frames);
        let y = at.y - i64::from(height);
        let top = index * height;
        if let Some((image, drop)) = &self.shade {
            Cel { image, top, height }.overlay(frame, x + drop, y + drop);
        }
        if let Some((tail, offset)) = &self.tail {
            let depth = tail.height().div_euclid(self.frames);
            Cel {
                image: tail,
                top: index * depth,
                height: depth,
            }
            .overlay(frame, at.x - i64::from(tail.width()), at.y + offset);
        }
        Cel {
            image: &self.body,
            top,
            height,
        }
        .overlay(frame, x, y);
    }
}

impl Cel<'_> {
    /// Clip in display pixels so odd camera offsets preserve the source grid.
    fn overlay(&self, frame: &mut Frame<'_>, left: i64, top: i64) {
        let pos = |v: i64| u32::try_from(v).unwrap_or_default();
        let (dx, dy) = (pos(left), pos(top));
        let (sx, sy) = (pos(-left), pos(-top));
        let clipped = (
            (self.image.width() * 2).saturating_sub(sx),
            (self.height * 2).saturating_sub(sy),
        );
        let (w, h) = imageops::overlay_bounds(frame.dimensions(), clipped, dx, dy);
        for y in 0..h {
            let line = self.top + u32::midpoint(sy, y);
            for x in 0..w {
                let source = self.image.get_pixel(u32::midpoint(sx, x), line);
                composite(frame.get_pixel_mut(dx + x, dy + y), *source);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    //! A straddling frame must never sample the next pose in the strip.

    use super::*;

    #[test]
    fn clip_and_blend() {
        let mut pixels = [0, 0, 0, 255, 0, 0, 0, 255];
        let mut target = Frame::from_raw(2, 1, &mut pixels).expect("two pixels");
        let sprite = RgbaImage::from_fn(2, 3, |x, y| match (x, y) {
            (1, 1) => Rgba([0, 255, 0, 128]),
            _ => Rgba([255, 0, 0, 255]),
        });
        Cel {
            image: &sprite,
            top: 1,
            height: 1,
        }
        .overlay(&mut target, -3, -1);
        assert_eq!(
            pixels,
            [0, 128, 0, 255, 0, 0, 0, 255],
            "the clipped source column must blend once without losing opacity"
        );
    }
}
