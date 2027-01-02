//! Drive the actual headless executable with no display or external assets.

use assert_cmd::Command;
use rstest::{fixture, rstest};
use serde_json::Value;

/// Even a machine without a graphical session should run a rehearsal.
#[fixture]
fn command() -> Command {
    let mut driver = Command::new(assert_cmd::cargo::cargo_bin!("danmaku"));
    driver.env_clear();
    driver
}

#[rstest]
fn idle_flight_keeps_the_first_hit(mut command: Command) {
    let output = command
        .args(["idle", "bastion", "7", "720"])
        .assert()
        .success();
    let summary: Value =
        serde_json::from_slice(&output.get_output().stdout).expect("single JSON result");
    assert_eq!(
        summary.get("tick"),
        Some(&Value::from(720)),
        "continue after a hit"
    );
    assert_eq!(
        summary.pointer("/hit/tick"),
        Some(&Value::from(147)),
        "stationary crossing"
    );
}

#[rstest]
fn first_hit_summary_is_final_on_contact(mut command: Command) {
    let output = command
        .args(["idle", "bastion", "7", "720", "--first-hit"])
        .assert()
        .success();
    let line = std::str::from_utf8(&output.get_output().stdout).expect("JSON should be UTF-8");
    let summary: Value = serde_json::from_str(line).expect("one summary");
    assert_eq!(
        summary.get("tick"),
        summary.pointer("/hit/tick"),
        "stop precisely at contact"
    );
    insta::assert_snapshot!(line, @r###"{"id":"bastion","seed":7,"tick":147,"serial":42,"live":41,"peak":41,"hit":{"tick":147,"id":14}}"###);
}

#[rstest]
fn recorded_flight_clears_the_same_attack(mut command: Command) {
    let output = command.args(["watch", "bastion"]).assert().success();
    let summary: Value =
        serde_json::from_slice(&output.get_output().stdout).expect("single JSON result");
    assert_eq!(
        summary.get("hit"),
        Some(&Value::Null),
        "the pilot should escape"
    );
}

#[rstest]
fn trace_includes_the_initial_and_first_contact_frames(mut command: Command) {
    let output = command
        .args(["idle", "bastion", "7", "720", "--first-hit", "--trace"])
        .assert()
        .success();
    let frames = std::str::from_utf8(&output.get_output().stdout).expect("UTF-8 trace");
    assert!(frames.ends_with('\n'), "each complete frame has a newline");
    let stream = frames.lines().enumerate();
    let mut count = 0;
    for (tick, line) in stream {
        let frame: Value = serde_json::from_str(line).expect("one JSON object per line");
        assert_eq!(
            frame.get("tick"),
            Some(&Value::from(tick)),
            "continuous boundaries"
        );
        let hit = (tick == 147).then_some(Value::from(14));
        assert_eq!(
            frame.pointer("/hit/id"),
            hit.as_ref(),
            "first hit only on the last line"
        );
        count += 1;
    }
    assert_eq!(count, 148, "initial frame and 147 moves");
}

#[rstest]
#[case::missing(&[], "Usage: danmaku watch")]
#[case::unknown(&["watch", "no-entry"], "unknown recording")]
#[case::parse(&["idle", "ace", "-1", "7"], "unsigned seed")]
#[case::duration(&["idle", "tern", "5", "7201"], "positive holds")]
#[case::duplicate(&["watch", "ace", "--trace", "--trace"], "Usage: danmaku watch")]
#[case::flag(&["run", "--bad"], "Usage: danmaku watch")]
fn invalid_commands_fail_before_output(
    mut command: Command,
    #[case] args: &[&str],
    #[case] message: &str,
) {
    let output = command.args(args).assert().failure().stdout("");
    let error = std::str::from_utf8(&output.get_output().stderr).expect("readable error");
    assert!(error.contains(message), "expected {message} in {error}");
    assert!(
        !error.contains("\\n"),
        "usage must contain real line breaks"
    );
}

#[rstest]
fn help_describes_every_mode_and_exits_successfully(mut command: Command) {
    let output = command.arg("--help").assert().success().stderr("");
    let help = std::str::from_utf8(&output.get_output().stdout).expect("readable help");
    for mode in [
        "watch ID",
        "idle ID SEED TICKS",
        "run",
        "--first-hit",
        "--trace",
    ] {
        assert!(help.contains(mode), "help should mention {mode}");
    }
}
