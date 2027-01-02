//! Render the trailer's bank-zero SF2 RMIDI arrangement as 48 kHz stereo PCM.
//!
//! Feed the trusted authoring output to stdin. The picture determines the
//! length of the take. For example, `cargo run -p nadir-preview-score --release
//! < assets/preview/three-up-three-home.rmi > target/score.f32` produces
//! 4,915,200 interleaved pairs of little-endian floats for the editorial mix.
use std::{
    io::{self, BufWriter, Read, Write},
    sync::Arc,
};

use byteorder::{LittleEndian, ReadBytesExt, WriteBytesExt};
use rustysynth::{
    MidiFile,
    MidiFileError,
    MidiFileSequencer,
    SoundFont,
    SoundFontError,
    Synthesizer,
    SynthesizerError,
    SynthesizerSettings,
};
use thiserror::Error;

#[cfg(test)]
mod tests;

const MAX_BYTES: u64 = 32 * 1024 * 1024;
const FILM_FRAMES: usize = 6144;
const SAMPLES_PER_FRAME: usize = 800;

#[derive(Debug, Error)]
enum ScoreError {
    #[error("read the score or write the stereo signal: {0}")]
    Io(#[from] io::Error),
    #[error("the score exceeds 32 MiB")]
    TooLarge,
    #[error("expected the trailer's bank-zero RMIDI structure, failed at {0}")]
    Chunk(&'static str),
    #[error("could not open the sound bank: {0}")]
    Bank(#[from] SoundFontError),
    #[error("could not open the arrangement: {0}")]
    Arrangement(#[from] MidiFileError),
    #[error("could not configure the synthesizer: {0}")]
    Synth(#[from] SynthesizerError),
}

/// Preserve the header for the `SoundFont` reader and skip word padding on advance.
fn take_chunk<'a>(input: &mut &'a [u8], tag: &'static str) -> Result<&'a [u8], ScoreError> {
    let original = *input;
    let mut size = original
        .strip_prefix(tag.as_bytes())
        .ok_or(ScoreError::Chunk(tag))?;
    let bytes = usize::try_from(size.read_u32::<LittleEndian>()?)
        .ok()
        .and_then(|length| length.checked_add(8))
        .ok_or(ScoreError::Chunk(tag))?;
    let (chunk, rest) = original
        .split_at_checked(bytes)
        .ok_or(ScoreError::Chunk(tag))?;
    *input = rest.get((bytes & 1)..).ok_or(ScoreError::Chunk(tag))?;
    Ok(chunk)
}

/// Check the exact form type before handing any nested data to the synthesizer.
fn form<'a>(input: &mut &'a [u8], kind: &'static str) -> Result<&'a [u8], ScoreError> {
    take_chunk(input, "RIFF")?
        .get(8..)
        .and_then(|bytes| bytes.strip_prefix(kind.as_bytes()))
        .ok_or(ScoreError::Chunk(kind))
}

/// Accept only the INFO and zero-offset bank layout emitted by the score writer.
fn check_bank(input: &[u8]) -> Result<(), ScoreError> {
    let mut fields = input
        .get(8..)
        .and_then(|body| body.strip_prefix(b"INFO"))
        .ok_or(ScoreError::Chunk("INFO"))?;
    for tag in ["INAM", "IART", "ICMT", "ISFT"] {
        take_chunk(&mut fields, tag)?;
    }
    if take_chunk(&mut fields, "DBNK")?.get(8..) != Some(&[0, 0]) || !fields.is_empty() {
        return Err(ScoreError::Chunk("DBNK"));
    }
    Ok(())
}

/// The film uses one MIDI sequence and a nested RIFF bank with no trailing chunks.
fn streams(mut input: &[u8]) -> Result<(&[u8], &[u8]), ScoreError> {
    let mut contents = form(&mut input, "RMID")?;
    let notes = take_chunk(&mut contents, "data")?
        .get(8..)
        .ok_or(ScoreError::Chunk("data"))?;
    check_bank(take_chunk(&mut contents, "LIST")?)?;
    let soundfont = contents;
    form(&mut contents, "sfbk")?;
    if !contents.is_empty() || !input.is_empty() {
        return Err(ScoreError::Chunk("end of RIFF"));
    }
    Ok((notes, soundfont))
}

/// Use the session's voice budget and original 32-sample synthesis blocks.
fn instrument(bytes: &[u8]) -> Result<MidiFileSequencer, ScoreError> {
    let (mut notes, mut samples) = streams(bytes)?;
    let song = Arc::new(MidiFile::new(&mut notes)?);
    let bank = Arc::new(SoundFont::new(&mut samples)?);
    let mut settings = SynthesizerSettings::new(48_000);
    settings.maximum_polyphony = 192;
    settings.block_size = 32;
    let mut player = MidiFileSequencer::new(Synthesizer::new(&bank, &settings)?);
    player.play(&song, false);
    Ok(player)
}

/// Interleave one picture frame at a time. A failed write stops further playback.
fn render(player: &mut MidiFileSequencer, mut output: impl Write) -> io::Result<()> {
    let mut left = [0.0; SAMPLES_PER_FRAME];
    let mut right = [0.0; SAMPLES_PER_FRAME];
    for _ in 0..FILM_FRAMES {
        player.render(&mut left, &mut right);
        for (a, b) in left.iter().zip(right.iter()) {
            output.write_f32::<LittleEndian>(*a)?;
            output.write_f32::<LittleEndian>(*b)?;
        }
    }
    output.flush()
}

/// Limit the input before loading sample tables from the local arrangement.
fn read_score(source: impl Read) -> Result<Vec<u8>, ScoreError> {
    let mut bytes = Vec::new();
    source.take(MAX_BYTES + 1).read_to_end(&mut bytes)?;
    if bytes.len() > usize::try_from(MAX_BYTES).map_err(|_| ScoreError::TooLarge)? {
        return Err(ScoreError::TooLarge);
    }
    Ok(bytes)
}

/// Keep the two pipes at the application boundary.
fn main() -> Result<(), ScoreError> {
    let source = read_score(io::stdin().lock())?;
    let mut player = instrument(&source)?;
    let out = BufWriter::with_capacity(262_144, io::stdout().lock());
    render(&mut player, out)?;
    Ok(())
}
