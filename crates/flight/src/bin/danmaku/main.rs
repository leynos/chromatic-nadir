//! Run bounded flight trials without a display, audio device, Node or a game loop.

mod report;
#[cfg(test)]
mod tests;

use std::{
    env,
    io::{self, BufWriter, Read, Write},
    num::ParseIntError,
    process::ExitCode,
};

use nadir_danmaku::DriveError;
use nadir_flight::{Replay, ReplayError, TapeEnded};
use thiserror::Error;

const HELP: &str = concat!(
    "Usage: danmaku watch ID [--first-hit] [--trace]\n",
    "       danmaku idle ID SEED TICKS [--first-hit] [--trace]\n",
    "       danmaku run [--first-hit] [--trace] < request.json\n\n",
    "watch plays a recorded flight. idle leaves the pilot stationary.\n",
    "run reads one object with pack, id, path, seed and inputs on stdin.\n",
    "Use 1 to 7200 ticks, a 32-bit unsigned seed and digital directions.\n",
    "By default the summary includes the first hit and final counts.\n",
    "--trace emits every boundary as JSON, starting at tick zero.\n",
    "--first-hit stops after the first contact.\n",
);

#[derive(Debug, Error)]
enum CommandError {
    #[error("{HELP}")]
    Arguments,
    #[error("expected an unsigned seed and a positive tick count: {0}")]
    Number(#[from] ParseIntError),
    #[error(transparent)]
    Flight(#[from] ReplayError),
    #[error(transparent)]
    Drive(#[from] DriveError<TapeEnded, io::Error>),
    #[error("write flight result: {0}")]
    Output(#[from] io::Error),
}

/// Remove one recognized option so duplicates are rejected as surplus arguments.
fn option(args: &mut Vec<String>, key: &str) -> bool {
    let Some(index) = args.iter().position(|arg| arg == key) else {
        return false;
    };
    args.remove(index);
    true
}

/// Resolve all command arguments before consuming standard input.
fn select(args: &[String], input: impl Read) -> Result<Replay, CommandError> {
    let flight = match args {
        [verb] if verb == "run" => Replay::read(input)?,
        [verb, id] if verb == "watch" => Replay::watch(id)?,
        [verb, id, seed, ticks] if verb == "idle" => {
            Replay::idle(id, seed.parse()?, ticks.parse()?)?
        }
        _ => return Err(CommandError::Arguments),
    };
    Ok(flight)
}

/// A malformed final input must fail before any earlier frame is sent.
fn execute(
    mut args: Vec<String>,
    input: impl Read,
    mut output: impl Write,
) -> Result<(), CommandError> {
    if args == ["--help"] || args == ["-h"] {
        output.write_all(HELP.as_bytes())?;
        return Ok(output.flush()?);
    }
    let trace = option(&mut args, "--trace");
    let first_hit = option(&mut args, "--first-hit");
    let run = select(&args, input)?;
    report::write(&run, trace, first_hit, &mut output)
}

/// Keep platform strings outside the parser and report invalid Unicode as usage errors.
fn command_line() -> Result<Vec<String>, CommandError> {
    env::args_os()
        .skip(1)
        .map(|arg| arg.into_string().map_err(|_| CommandError::Arguments))
        .collect()
}

/// Flush explicitly on success. Do not let dropping a buffer retry a failed write.
fn buffered(args: Vec<String>, input: impl Read, sink: impl Write) -> Result<(), CommandError> {
    let mut output = BufWriter::with_capacity(128 * 1024, sink);
    let result = execute(args, input, &mut output);
    drop(output.into_parts());
    result
}

fn main() -> io::Result<ExitCode> {
    let result =
        command_line().and_then(|args| buffered(args, io::stdin().lock(), io::stdout().lock()));
    if let Err(error) = result {
        writeln!(io::stderr().lock(), "danmaku: {error}")?;
        return Ok(ExitCode::FAILURE);
    }
    Ok(ExitCode::SUCCESS)
}
