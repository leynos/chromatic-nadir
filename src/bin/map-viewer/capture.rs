//! Render an explicit camera track with the ordinary scenery renderer.
//! A taller film frame joins two overlapping draws at the same animation tick.

use std::{
    ffi::OsString,
    io::{Read, Write},
};

use eyre::{Context, Result, ensure, eyre};

use crate::{
    LAST,
    stage::{HEIGHT, Stage, WIDTH},
};

const USAGE: &str = "usage: map-viewer capture STAGE [--height 640|720]";
const TRACK_BYTES: usize = 64 * 1024;
const MAX_FRAMES: usize = 720;
const ROW: usize = WIDTH * 4;
const VIEW: usize = ROW * HEIGHT;
const EXTRA: usize = 80;

/// The native view is one draw. Film adds eighty rows beneath it.
#[derive(Clone, Copy)]
enum Format {
    Native,
    Film,
}

impl Format {
    /// The southernmost film origin reserves space for the lower draw.
    const fn extension(self) -> usize {
        match self {
            Self::Native => 0,
            Self::Film => EXTRA,
        }
    }
}

/// Reject invalid arguments without touching the stage files.
fn options(mut args: impl Iterator<Item = OsString>) -> Result<(u8, Format)> {
    let stage = args
        .next()
        .and_then(|arg| arg.to_str()?.parse::<u8>().ok())
        .filter(|id| (1..=LAST).contains(id))
        .ok_or_else(|| eyre!(USAGE))?;
    let format = match (args.next(), args.next(), args.next()) {
        (None, None, None) => Format::Film,
        (Some(key), Some(value), None) if key == "--height" && value == "640" => Format::Native,
        (Some(key), Some(value), None) if key == "--height" && value == "720" => Format::Film,
        _ => eyre::bail!(USAGE),
    };
    Ok((stage, format))
}

/// One absolute, display-pixel camera origin and scenery clock.
struct Sample {
    x: isize,
    y: isize,
    tick: u32,
}

/// Accept unsigned decimal digits alone, including in the tick column.
fn number(word: Option<&str>) -> Result<u32> {
    let digits = word
        .filter(|s| s.bytes().all(|ch| ch.is_ascii_digit()))
        .ok_or_else(|| eyre!("expected unsigned decimal x y tick"))?;
    Ok(digits.parse()?)
}

impl Sample {
    /// The map loader enforces a width of 24 tiles of 32 pixels each.
    fn parse(line: &str, bottom: usize) -> Result<Self> {
        let mut words = line.split_ascii_whitespace();
        let x = usize::try_from(number(words.next())?)?;
        let y = usize::try_from(number(words.next())?)?;
        let tick = number(words.next())?;
        ensure!(words.next().is_none(), "expected exactly x y tick");
        ensure!(x <= 24 * 32 - WIDTH, "x={x} outside 0..288");
        ensure!(y <= bottom, "y={y} outside 0..{bottom}");
        Ok(Self {
            x: isize::try_from(x)?,
            y: isize::try_from(y)?,
            tick,
        })
    }
}

/// Read at most one byte beyond the limit and check every row before emitting.
fn track(input: impl Read, bottom: usize) -> Result<Vec<Sample>> {
    let mut text = String::new();
    input
        .take(u64::try_from(TRACK_BYTES)? + 1)
        .read_to_string(&mut text)
        .wrap_err("reading camera track")?;
    ensure!(text.len() <= TRACK_BYTES, "camera track exceeds 64 KiB");
    let mut samples = Vec::new();
    for (index, line) in text.lines().enumerate() {
        ensure!(
            index < MAX_FRAMES,
            "camera track exceeds {MAX_FRAMES} frames"
        );
        let sample = Sample::parse(line, bottom)
            .wrap_err_with(|| format!("invalid camera row {}", index + 1))?;
        samples.push(sample);
    }
    ensure!(!samples.is_empty(), "empty camera track");
    Ok(samples)
}

/// Reuse the output and the second viewport for the entire track.
struct Canvas {
    frame: Vec<u8>,
    lower: Vec<u8>,
}

impl Canvas {
    /// Native captures need only the frame buffer.
    fn new(format: Format) -> Self {
        let lower = match format {
            Format::Native => Vec::new(),
            Format::Film => vec![0; VIEW],
        };
        Self {
            frame: vec![0; VIEW + ROW * format.extension()],
            lower,
        }
    }

    /// Use absolute origins so repeated or discontinuous cuts have no history.
    fn draw(&mut self, stage: &mut Stage, sample: &Sample) -> Result<()> {
        stage.pan(isize::MIN, isize::MIN);
        stage.pan(sample.x, sample.y);
        let (upper, extra) = self.frame.split_at_mut(VIEW);
        stage.draw(upper, sample.tick);
        if !extra.is_empty() {
            stage.pan(0, isize::try_from(EXTRA)?);
            stage.draw(&mut self.lower, sample.tick);
            let (_, overlap) = upper.split_at(extra.len());
            let (matching, tail) = self.lower.split_at(overlap.len());
            ensure!(overlap == matching, "inconsistent overlapping map views");
            extra.copy_from_slice(tail);
        }
        Ok(())
    }
}

/// Capture the requested stage directly to packed RGBA8 on standard output.
/// For example, passing arguments `["6", "--height", "640"]` with input
/// `"144 0 0\n"` yields Hong Kong's final 480 × 640 view at tick zero.
pub(super) fn run(
    args: impl Iterator<Item = OsString>,
    input: impl Read,
    mut output: impl Write,
) -> Result<()> {
    let (number, format) = options(args)?;
    let mut stage = Stage::load(number).wrap_err_with(|| format!("loading stage {number}"))?;
    let bottom = stage
        .bottom()
        .checked_sub(format.extension())
        .ok_or_else(|| eyre!("stage too short for this capture height"))?;
    let samples = track(input, bottom)?;
    let mut canvas = Canvas::new(format);
    for (index, sample) in samples.iter().enumerate() {
        canvas
            .draw(&mut stage, sample)
            .wrap_err_with(|| format!("drawing frame {}", index + 1))?;
        output
            .write_all(&canvas.frame)
            .wrap_err_with(|| format!("writing frame {}", index + 1))?;
    }
    output.flush().wrap_err("flushing captured frames")
}

#[cfg(test)]
mod tests {
    //! Exercise the input bounds and delayed I/O errors without a display.

    use std::io;

    use rstest::rstest;

    use super::*;

    #[rstest]
    #[case::empty("")]
    #[case::blank("\n")]
    #[case::negative("-1 0 2")]
    #[case::signed("0 0 +2")]
    #[case::missing("0 1")]
    #[case::extra("0 1 2 3")]
    #[case::overflow("0 0 4294967296")]
    #[case::oversized(&"0 0 0\n".repeat(MAX_FRAMES + 1))]
    #[case::padding(&format!("0 0 0{}", " ".repeat(TRACK_BYTES)))]
    fn reject_invalid_track(#[case] text: &str) {
        assert!(
            track(text.as_bytes(), 100).is_err(),
            "malformed, empty, and oversized tracks must fail"
        );
    }

    #[rstest]
    fn accept_exact_camera_and_clock_limits() {
        let text = "288 7728 4294967295\n".repeat(MAX_FRAMES);
        let samples = track(text.as_bytes(), 7728).expect("the exact limits are legal");
        assert_eq!(
            samples.len(),
            MAX_FRAMES,
            "every requested frame is retained"
        );
        let last = samples.last().expect("non-empty track");
        assert_eq!(
            (last.x, last.y, last.tick),
            (288, 7728, u32::MAX),
            "camera and clock values must survive parsing"
        );
    }

    #[rstest]
    #[case::missing(&[])]
    #[case::zero(&["0"])]
    #[case::garbage(&["bad"])]
    #[case::unsupported(&["1","--height","800"])]
    #[case::extra(&["13","--height","640","1"])]
    fn reject_invalid_options(#[case] args: &[&str]) {
        assert!(
            options(args.iter().map(OsString::from)).is_err(),
            "invalid options {args:?} must give a usage error"
        );
    }

    #[rstest]
    fn reject_closed_output() {
        let args = ["1", "--height", "720"].into_iter().map(OsString::from);
        let result = run(args, b"0 0 0".as_slice(), [].as_mut_slice());
        let error = result.expect_err("a full sink cannot accept the frame");
        assert_eq!(
            error.downcast_ref::<io::Error>().map(io::Error::kind),
            Some(io::ErrorKind::WriteZero),
            "preserve the underlying write failure"
        );
    }
}
