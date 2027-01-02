//! Drive the real offscreen map exporter without a display server.

#![cfg(target_os = "linux")]

use std::time::Duration;

use assert_cmd::{Command, cargo::cargo_bin_cmd};
use rstest::{fixture, rstest};

const ROW: usize = 480 * 4;

/// Start a capture with no display or inherited desktop settings.
#[fixture]
fn capture() -> Command {
    let mut command = cargo_bin_cmd!("map-viewer");
    command
        .env_clear()
        .arg("capture")
        .timeout(Duration::from_secs(15));
    command
}

#[rstest]
fn tall_frame_joins_two_native_views_at_the_same_tick(mut capture: Command) {
    let native = capture
        .args(["06", "--height", "640"])
        .write_stdin("235 3571 79\n235 3651 79\n235 3571 191")
        .assert()
        .success();
    let output = &native.get_output().stdout;
    assert_eq!(output.len(), 3 * ROW * 640, "three tightly packed views");
    let (top, rest) = output.split_at(ROW * 640);
    let (bottom, later) = rest.split_at(ROW * 640);
    assert!(
        top != later,
        "Hong Kong must move under a stationary camera"
    );
    let tall = self::capture()
        .arg("6")
        .write_stdin("235 3571 79\r\n")
        .assert()
        .success();
    let frame = &tall.get_output().stdout;
    assert_eq!(
        frame.len(),
        ROW * 720,
        "one tall shot without framing bytes"
    );
    assert!(frame.starts_with(top), "the opening 640 rows must match");
    assert!(frame.ends_with(bottom), "the closing 640 rows must match");
    assert!(
        frame.iter().skip(3).step_by(4).all(|&alpha| alpha == 255),
        "the fourth channel of each pixel must be opaque"
    );
}

#[rstest]
#[case::wide("01", "288 0 0\n289 0 1", "row 2")]
#[case::south("01", "0 7728 0\n0 7729 1", "row 2")]
#[case::stage("14", "0 0 0", "STAGE")]
fn reject_bad_tracks_before_export(
    mut capture: Command,
    #[case] stage: &str,
    #[case] input: &str,
    #[case] expected: &str,
) {
    let failure = capture
        .arg(stage)
        .write_stdin(input.to_owned())
        .assert()
        .failure();
    let output = failure.get_output();
    let error = String::from_utf8_lossy(&output.stderr);
    assert!(error.contains(expected), "expected {expected}, got {error}");
    assert!(
        output.stdout.is_empty(),
        "an invalid track must emit no pixels"
    );
}
