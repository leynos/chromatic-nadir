//! Ensure a partial trace or a failed final flush cannot look like a successful run.

use std::io::{self, ErrorKind, Write};

use nadir_danmaku::DriveError;
use rstest::rstest;

use super::{CommandError, buffered, execute};

/// Accept up to the requested byte budget, then refuse every subsequent write.
struct Pipe {
    remaining: usize,
    failures: u32,
}

impl Write for Pipe {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        if self.remaining == 0 {
            self.failures += 1;
            return Err(ErrorKind::BrokenPipe.into());
        }
        let accepted = bytes.len().min(self.remaining);
        self.remaining -= accepted;
        Ok(accepted)
    }

    fn flush(&mut self) -> io::Result<()> { Err(ErrorKind::WriteZero.into()) }
}

#[rstest]
fn trace_error_identifies_the_incomplete_boundary() {
    let args = vec![
        "watch".to_owned(),
        "bastion".to_owned(),
        "--trace".to_owned(),
    ];
    let mut pipe = Pipe {
        remaining: 1,
        failures: 0,
    };
    let result = execute(args, io::empty(), &mut pipe);
    assert!(
        matches!(result, Err(CommandError::Drive(DriveError::Observer { tick: 0, ref source })) if source.kind() == ErrorKind::BrokenPipe),
        "the first frame fails during serialization, got {result:?}"
    );
    assert_eq!(pipe.failures, 1, "do not continue writing the frame");
}

#[rstest]
#[case::short_write(2, ErrorKind::BrokenPipe, 1)]
#[case::flush_only(1024, ErrorKind::WriteZero, 0)]
fn buffered_output_propagates_errors_without_retry(
    #[case] remaining: usize,
    #[case] kind: ErrorKind,
    #[case] failures: u32,
) {
    let args = vec!["watch".to_owned(), "bastion".to_owned()];
    let mut pipe = Pipe {
        remaining,
        failures: 0,
    };
    let result = buffered(args, io::empty(), &mut pipe);
    assert!(
        matches!(result, Err(CommandError::Output(ref source)) if source.kind() == kind),
        "final flush failed with {kind:?}, got {result:?}"
    );
    assert_eq!(
        pipe.failures, failures,
        "drop must never resubmit the buffer"
    );
}
