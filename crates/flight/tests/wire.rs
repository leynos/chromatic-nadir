//! Exercise malformed requests and the exact byte and control limits.

use std::io::{self, Cursor, Read};

use assert_cmd::Command;
use nadir_flight::{MAX_BYTES, MAX_STEPS, Replay, ReplayError};
use rstest::{fixture, rstest};

const RULE: &str = r#"{"at":0,"every":2,"times":1,"x":5,"y":0,"shot":"dart","count":1,"step":0,"aim":true,"angle":0,"turn":0,"speed":60}"#;
const ROW: &str = r#"[0,2,1,5,0,"dart",1,0,true,0,0,60]"#;

#[fixture]
fn request() -> String {
    format!(
        r#"{{"pack":{{"version":1,"hz":60,"patterns":[{{"id":"test","cycle":360,"rules":[{RULE}]}}]}},"id":"test","path":"tern","seed":7,"inputs":[[1,0,0,false]]}}"#
    )
}

#[rstest]
#[case::request_object(r#"{"pack":"#, "[")]
#[case::header(r#""version":1"#, r#""version":2"#)]
#[case::clock(r#""hz":60"#, r#""hz":64"#)]
#[case::path(r#""path":"tern""#, r#""path":"unknown""#)]
#[case::duplicate(r#""seed":7"#, r#""seed":1,"seed":7"#)]
#[case::seed(r#""seed":7"#, r#""seed":4294967296"#)]
#[case::extra(r#""seed":7"#, r#""seed":7,"unused":0"#)]
#[case::missing(r#""aim":true,"#, "")]
#[case::zero_interval(r#""every":2"#, r#""every":0"#)]
#[case::shape(r#""shot":"dart""#, r#""shot":{"dart":null}"#)]
#[case::positional(RULE, ROW)]
#[case::fractional_axis("[1,0,0,false]", "[1,-0.0,0,false]")]
#[case::exponent_axis("[1,0,0,false]", "[1,0,1e0,false]")]
#[case::quoted_axis("[1,0,0,false]", r#"[1,"0",0,false]"#)]
#[case::unknown_direction("[1,0,0,false]", "[1,0,0,false],[1,2,0,true]")]
#[case::no_holds("[1,0,0,false]", "")]
#[case::zero_duration("[1,0,0,false]", "[0,0,0,false]")]
#[case::overflow("[1,0,0,false]", "[7200,0,0,true],[1,0,0,false]")]
#[case::trailing_data("false]]}", "false]]} {}")]
fn invalid_records_fail(request: String, #[case] valid: &str, #[case] invalid: &str) {
    let altered = request.replace(valid, invalid);
    assert_ne!(altered, request, "negative control must change data");
    assert!(
        Replay::read(request.as_bytes()).is_ok(),
        "valid control must deploy"
    );
    assert!(
        Replay::read(altered.as_bytes()).is_err(),
        "unexpected acceptance of {invalid}"
    );
}

#[rstest]
fn mirroring_zero_does_not_change_a_neutral_axis(request: String) {
    let body = request.replace("[1,0,0,false]", "[1,-0,-0,false]");
    assert_ne!(body, request, "mirroring can produce literal negative zero");
    let run = Replay::read(body.as_bytes()).expect("signed integer zero should be neutral");
    assert_eq!(
        run.inputs(),
        [nadir_danmaku::Input::default()],
        "both zero axes remain neutral"
    );
}

#[rstest]
fn invalid_final_hold_prevents_even_the_initial_frame(request: String) {
    let body = request.replace("[1,0,0,false]", "[7199,0,0,false],[1,2,0,true]");
    assert_ne!(request, body, "introduce an invalid final control");
    Command::new(assert_cmd::cargo::cargo_bin!("danmaku"))
        .args(["run", "--trace"])
        .write_stdin(body)
        .assert()
        .failure()
        .stdout("")
        .stderr("danmaku: hold 2 needs digital axes in -1..=1\n");
}

#[rstest]
fn arrays_cannot_impersonate_objects(request: String) {
    let pattern = format!(r#"{{"id":"test","cycle":360,"rules":[{RULE}]}}"#);
    let pack = format!(r#"{{"version":1,"hz":60,"patterns":[{pattern}]}}"#);
    let positional = [
        request.replace(&pattern, &format!(r#"["test",360,[{RULE}]]"#)),
        request.replace(&pack, &format!("[1,60,[{pattern}]]")),
        format!(r#"[{pack},"test","tern",7,[[1,0,0,false]]]"#),
    ];
    for json in positional {
        assert_ne!(json, request, "the object control must be replaced");
        assert!(
            matches!(Replay::read(json.as_bytes()), Err(ReplayError::Decode(_))),
            "positional record {json}"
        );
    }
}

#[rstest]
fn validates_every_sibling_before_releasing_the_selected_pattern(request: String) {
    let pattern = format!(r#"{{"id":"test","cycle":360,"rules":[{RULE}]}}"#);
    let repeat = request.replace(&pattern, &format!("{pattern},{pattern}"));
    let other = repeat.replacen(r#""test""#, r#""other""#, 1);
    let broken = other.replacen(r#""speed":60"#, r#""speed":0"#, 1);
    assert!(
        Replay::read(other.as_bytes()).is_ok(),
        "a valid sibling should be allowed"
    );
    assert!(
        Replay::read(repeat.as_bytes()).is_err(),
        "IDs must be unique"
    );
    assert!(
        Replay::read(broken.as_bytes()).is_err(),
        "unused sibling has zero speed"
    );
}

#[rstest]
fn accepts_exact_limits_before_rejecting_the_extra_byte(request: String) {
    let mut body = request
        .replace("[1,0,0,false]", "[7200,0,0,false]")
        .into_bytes();
    body.resize(MAX_BYTES, b' ');
    let longest = Replay::read(body.as_slice()).expect("legal byte and tick maximum");
    assert_eq!(
        longest.inputs().len(),
        MAX_STEPS,
        "the last input is included"
    );
    let mut source = Cursor::new(body.into_iter().chain([b' '; 50]).collect::<Vec<_>>());
    assert!(
        matches!(Replay::read(&mut source), Err(ReplayError::Size)),
        "reject excess whitespace"
    );
    assert_eq!(
        source.position(),
        1_048_577,
        "consume at most one excess byte"
    );
}

struct Broken;

impl Read for Broken {
    fn read(&mut self, _: &mut [u8]) -> io::Result<usize> { Err(io::Error::other("lost tape")) }
}

#[rstest]
fn trailing_stream_failure_is_not_end_of_file(request: String) {
    let error =
        Replay::read(request.as_bytes().chain(Broken)).expect_err("reader fails after valid JSON");
    assert!(
        matches!(error, ReplayError::Read(_)),
        "preserve stream failure"
    );
    assert!(
        error.to_string().contains("lost tape"),
        "preserve the underlying cause"
    );
}
