//! Exercise compilation at the input and output stream boundary.

use std::io::{self, Read, Write};

use rstest::rstest;
use serde_json::{Value, json};

use super::compile;

const TERN: &str = concat!(
    "pattern tern cycle 180t {\n",
    "  at 30t every 48t times 3 from (0,12)\n",
    "    fire dart fan 3 step 14deg aim 0deg turn 5deg speed 72pps\n",
    "}\n",
);

#[rstest]
#[case::flight_line(
    include_bytes!("../../assets/combat/patterns.dmk"),
    include_bytes!("../../assets/combat/patterns.json")
)]
#[case::workshop(include_bytes!("harbour.dmk"), include_bytes!("harbour.json"))]
fn published_patterns_are_the_exact_compiler_output(
    #[case] source: &[u8],
    #[case] released: &[u8],
) {
    let mut bytes = Vec::new();
    compile(source, &mut bytes).expect("compile the complete rehearsal pack");
    assert!(
        bytes == released,
        "rebuild the JSON from its matching pattern file before comparing rehearsal results"
    );
}

/// Read the wire output without depending on JSON whitespace.
fn record(source: &str) -> Value {
    let mut bytes = Vec::new();
    compile(source.as_bytes(), &mut bytes).expect("compile accepted pattern");
    serde_json::from_slice(&bytes).expect("emit one complete JSON document")
}

/// Reject a malformed source before emitting even a prefix of the JSON.
fn reject(source: &[u8], expected: &str) {
    let mut bytes = Vec::new();
    let error = compile(source, &mut bytes).expect_err("invalid pattern must fail");
    assert!(
        bytes.is_empty(),
        "a failed parse wrote {} bytes",
        bytes.len()
    );
    let report = format!("{error:#}");
    assert!(
        report.contains(expected),
        "expected {expected:?} in diagnostic {report:?}"
    );
}

#[test]
fn exports_a_finite_rule_with_native_units() {
    let expected = json!({
        "version": 1, "hz": 60, "patterns": [{
            "id": "tern", "cycle": 180, "rules": [{
                "at": 30, "every": 48, "times": 3, "x": 0, "y": 12,
                "shot": "dart", "count": 3, "step": 14, "aim": true,
                "angle": 0, "turn": 5, "speed": 72
            }]
        }]
    });
    assert_eq!(
        record(TERN),
        expected,
        "compile a rule without unrolling it"
    );
}

#[test]
fn preserves_source_order_for_coincident_volleys_and_multiple_patterns() {
    let source = concat!(
        "# symmetric arms\r\npattern twin-1 cycle 720t {\n",
        "at 719t every 720t times 1 from ( -120, +160 ) # outer\n",
        "  fire round fan 8 step 45deg fixed -180deg turn -8deg speed 240pps\n",
        "at 719t every 1t times 1 from (120,-160) ",
        "fire dart fan 1 step 0deg aim +10deg turn 0deg speed 1pps }",
    );
    let pack = record(&format!("{source}\n{TERN}# final comment"));
    let patterns = pack
        .get("patterns")
        .and_then(Value::as_array)
        .expect("patterns");
    assert_eq!(patterns.len(), 2, "keep both blocks");
    let first = patterns.first().expect("first pattern");
    assert_eq!(first.get("id"), Some(&json!("twin-1")), "keep block order");
    let rules = first.get("rules").and_then(Value::as_array).expect("rules");
    assert_eq!(rules.len(), 2, "keep both simultaneous rules");
    assert_eq!(
        rules.first(),
        Some(&json!({
            "at": 719, "every": 720, "times": 1, "x": -120, "y": 160,
            "shot": "round", "count": 8, "step": 45, "aim": false,
            "angle": -180, "turn": -8, "speed": 240
        })),
        "preserve signs and the first declared muzzle"
    );
    let second = rules.last().expect("second muzzle");
    assert_eq!(second.get("angle"), Some(&json!(10)), "parse explicit plus");
}

#[rstest]
#[case::unknown_shot("dart", "laser", "round")]
#[case::missing_unit("72pps", "72", "pps")]
#[case::joined_tokens("at 30t", "at30t", "space")]
#[case::fraction("72pps", "72.1pps", "pps")]
#[case::no_code("0deg", "random()deg", "angle")]
#[case::bad_identifier(" tern ", " Tern ", "identifier")]
#[case::long_identifier(" tern ", " x12345678901234567890123456789012 ", "identifier")]
#[case::timing_limit("180t", "721t", "cycle")]
#[case::unbounded_loop("48t", "0t", "interval")]
#[case::empty_repeat("times 3", "times 0", "volleys")]
#[case::overflow("times 3", "times 999999999999999", "volleys")]
#[case::widen_schedule("every 48t times 3", "every 512t times 129", "before cycle")]
#[case::schedule_end("30t", "84t", "before cycle")]
#[case::off_stage("(0,12)", "(-121,12)", "offset")]
#[case::speed_limit("72pps", "241pps", "speed")]
#[case::angular_limit("5deg", "-361deg", "turn")]
#[case::fan_limit("fan 3", "fan 49", "count")]
#[case::coincident("14deg", "0deg", "step")]
#[case::full_turn("14deg", "180deg", "span")]
#[case::trailing_garbage("}\n", "}\nexecute()", "5:1")]
fn reports_invalid_tokens_and_choices(
    #[case] original: &str,
    #[case] bad: &str,
    #[case] expected: &str,
) {
    let source = TERN.replace(original, bad);
    assert_ne!(
        source, TERN,
        "case must exercise a mutation of the valid file"
    );
    reject(source.as_bytes(), expected);
}

#[test]
fn prevents_shadowing_a_named_emitter() { reject(TERN.repeat(2).as_bytes(), "unique"); }

#[test]
fn limits_patterns_separately_from_layers() {
    let names = (0..32)
        .map(|number| TERN.replace(" tern ", &format!(" tern_{number} ")))
        .collect::<String>();
    let accepted = record(&names);
    let patterns = accepted
        .get("patterns")
        .and_then(Value::as_array)
        .expect("patterns");
    assert_eq!(patterns.len(), 32, "include the last legal pattern");
    reject(format!("{names}{TERN}").as_bytes(), "32 patterns");
}

#[test]
fn rejects_too_many_rules_even_when_the_shot_budget_would_allow_them() {
    let rule = concat!(
        "at 0t every 1t times 1 from (0,0) fire dart ",
        "fan 1 step 0deg fixed 0deg turn 0deg speed 1pps\n"
    );
    let source = |count| format!("pattern layers cycle 360t {{ {} }}", rule.repeat(count));
    let pack = record(&source(64));
    let rules = pack
        .pointer("/patterns/0/rules")
        .and_then(Value::as_array)
        .expect("rules");
    assert_eq!(rules.len(), 64, "include the last legal rule");
    reject(source(65).as_bytes(), "64 rules");
}

#[rstest]
#[case::exact_cycle(720, 51, 2, true)]
#[case::over_cycle(720, 51, 3, false)]
#[case::exact_window(180, 29, 10, true)]
#[case::over_window(179, 29, 10, false)]
fn accounts_for_all_layers_and_fractional_cycles(
    #[case] cycle: u16,
    #[case] groups: u16,
    #[case] extra: u16,
    #[case] accepted: bool,
) {
    let source = format!(
        concat!(
            "pattern trial cycle {}t {{\n",
            "at 0t every 1t times {} from (0,0) fire dart fan 10 step 10deg ",
            "fixed 0deg turn 0deg speed 60pps\n",
            "at 0t every 1t times 1 from (0,0) fire dart fan {} step 3deg ",
            "fixed 0deg turn 0deg speed 60pps\n}}"
        ),
        cycle, groups, extra,
    );
    if accepted {
        assert!(record(&source).is_object(), "boundary should be included");
    } else {
        reject(source.as_bytes(), "budget");
    }
}

#[test]
fn rejects_incomplete_or_unbounded_input() {
    reject(b"", "pattern");
    reject(b"pattern x cycle 3t {}", "at");
    reject(&[255], "UTF-8");
    let exact = format!("{TERN}{}", " ".repeat(65_536 - TERN.len()));
    assert_eq!(record(&exact), record(TERN), "allow the last legal byte");
    reject(format!("{exact} ").as_bytes(), "65536");
}

struct BrokenInput;

impl Read for BrokenInput {
    fn read(&mut self, _: &mut [u8]) -> io::Result<usize> {
        Err(io::Error::other("source disconnected"))
    }
}

#[test]
fn rejects_a_read_failure_after_a_complete_pattern() {
    let mut bytes = Vec::new();
    let input = TERN.as_bytes().chain(BrokenInput);
    let error = compile(input, &mut bytes).expect_err("reader failed before end of input");
    assert!(
        bytes.is_empty(),
        "the readable prefix must stay unpublished"
    );
    assert!(
        format!("{error:#}").contains("source disconnected"),
        "input error must keep the cause"
    );
}

enum BrokenOutput {
    Write,
    Flush,
}

impl Write for BrokenOutput {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        match self {
            Self::Write => Err(io::Error::other("destination closed")),
            Self::Flush => Ok(bytes.len()),
        }
    }

    fn flush(&mut self) -> io::Result<()> { Err(io::Error::other("destination full")) }
}

#[rstest]
#[case::write(BrokenOutput::Write, "destination closed")]
#[case::flush(BrokenOutput::Flush, "destination full")]
fn propagates_an_output_failure(#[case] output: BrokenOutput, #[case] cause: &str) {
    let error = compile(TERN.as_bytes(), output).expect_err("output should fail");
    assert!(
        format!("{error:#}").contains(cause),
        "output error must keep the cause {cause}"
    );
}
