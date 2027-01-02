//! Rotate a centre-pivot irrigator around its bearing on the native pixel grid.

use image::RgbaImage;

use super::{Frame, Point};

/// Bhaskara's sine approximation scaled by 1024 avoids a large rotation atlas.
const fn sine(degrees: i64) -> i64 {
    let angle = degrees.rem_euclid(180);
    let product = angle * (180 - angle);
    let value = (4096 * product).div_euclid(40500 - product);
    if degrees.rem_euclid(360) < 180 {
        value
    } else {
        -value
    }
}

/// Sample the arm about its hub, e.g. 90 degrees puts the pipe north to south.
pub(super) fn paint(frame: &mut Frame<'_>, arm: &RgbaImage, at: Point, degrees: u32) {
    let sin_theta = sine(i64::from(degrees));
    let cos_theta = sine(i64::from(degrees) + 90);
    for (x, y, pixel) in frame.enumerate_pixels_mut() {
        let dx = i64::from(x) - at.x;
        let dy = i64::from(y) - at.y;
        let u = ((dx * cos_theta + dy * sin_theta) >> 10) + 276;
        let v = ((dy * cos_theta - dx * sin_theta) >> 10) + 62;
        let (Ok(source_x), Ok(source_y)) = (u32::try_from(u), u32::try_from(v)) else {
            continue;
        };
        if let Some(colour) = arm.get_pixel_checked(source_x, source_y)
            && colour.0.last() == Some(&255)
        {
            *pixel = *colour;
        }
    }
}
