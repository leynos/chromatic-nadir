//! Compile a bounded set of danmaku patterns from standard input to JSON.
//!
//! The gallery and offline policy trials consume the same compact rules.
//! See the grammar and worked example in `docs/danmaku-language.md`.

use std::{
    io::{self, Read, Write},
    ops::RangeInclusive,
    str::FromStr,
};

use eyre::{Result, WrapErr, ensure};
use nadir_danmaku::limits;
use nadir_flight::pack::{Pack, Pattern, Rule, Shot};

#[cfg(test)]
mod tests;

const MAX_BYTES: usize = 65_536;
/// Keep a failed conversion or an out-of-range value at its own source position.
fn bounded<T: FromStr + Ord>(
    token: &str,
    range: RangeInclusive<T>,
    expected: &'static str,
) -> Result<T, &'static str> {
    token
        .parse()
        .ok()
        .filter(|value| range.contains(value))
        .ok_or(expected)
}

peg::parser! {
    grammar declaration() for str {
        rule space() = quiet!{([' ' | '\n' | '\t' | '\r'] / "#" [^'\n' | '\r']*)+}
        rule gap() = space() / expected!("space or comment")
        rule _() = space()?

        rule id() -> &'input str
            = name:$(quiet!{['a'..='z'] ['a'..='z' | '0'..='9' | '_' | '-']*})
              {? (name.len() <= 32).then_some(name).ok_or("identifier up to 32 bytes") }
            / expected!("lower-case pattern identifier")

        rule nat() -> &'input str = $(quiet!{['0'..='9']*})
        rule int() -> &'input str = $(quiet!{['-' | '+']? ['0'..='9']*})
        rule cycle() -> u16 = n:nat() {? bounded(n, limits::CYCLE, "cycle 1..720") }
        rule at() -> u16 = n:nat() {? bounded(n, limits::START, "start tick 0..719") }
        rule every() -> u16 = n:nat() {? bounded(n, limits::INTERVAL, "interval 1..720") }
        rule times() -> u16 = n:nat() {? bounded(n, limits::VOLLEYS, "volleys 1..512") }
        rule x() -> i16 = n:int() {? bounded(n, limits::X, "x offset -120..120") }
        rule y() -> i16 = n:int() {? bounded(n, limits::Y, "y offset -160..160") }
        rule count() -> u16 = n:nat() {? bounded(n, limits::COUNT, "shot count 1..48") }
        rule step() -> u16 = n:nat() {? bounded(n, limits::STEP, "fan step 0..360") }
        rule angle() -> i16 = n:int() {? bounded(n, limits::ANGLE, "angle -360..360") }
        rule turn() -> i16 = n:int() {? bounded(n, limits::ANGLE, "turn -360..360") }
        rule speed() -> u16 = n:nat() {? bounded(n, limits::SPEED, "speed 1..240") }

        rule shot() -> Shot = "dart" { Shot::Dart } / "round" { Shot::Round }
        rule aim() -> bool = "aim" { true } / "fixed" { false }

        rule volley() -> Rule
            = "at" gap() at:at() "t" gap()
              "every" gap() every:every() "t" gap()
              "times" gap() times:times() gap()
              "from" gap() "(" _ x:x() _ "," _ y:y() _ ")" gap()
              "fire" gap() shot:shot() gap()
              "fan" gap() count:count() gap()
              "step" gap() step:step() "deg" gap()
              is_aimed:aim() gap() angle:angle() "deg" gap()
              "turn" gap() turn:turn() "deg" gap()
              "speed" gap() speed:speed() "pps"
              {? Rule { at, every, times, x, y, shot, count, step, is_aimed, angle, turn, speed }.validate() }

        rule pattern() -> Pattern
            = "pattern" gap() id:id() gap() "cycle" gap()
              cycle:cycle() "t" _
              "{" _ rules:(volley() ++ gap()) _ "}"
              {? Pattern { id: id.to_owned(), cycle, rules }.validate() }

        pub rule pack() -> Pack
            = _ patterns:(pattern() ++ gap()) _ {? Pack::assemble(patterns) }
    }
}

/// Read one byte past the limit to distinguish an exact fit from a truncated pack.
fn read_source(input: impl Read) -> Result<String> {
    let mut bytes = Vec::new();
    let limit = u64::try_from(MAX_BYTES)?;
    input
        .take(limit + 1)
        .read_to_end(&mut bytes)
        .wrap_err("read pattern file")?;
    ensure!(bytes.len() <= MAX_BYTES, "source exceeds {MAX_BYTES} bytes");
    String::from_utf8(bytes).wrap_err("source must be UTF-8")
}

/// Finish validation before writing the first output byte.
fn compile(input: impl Read, mut output: impl Write) -> Result<()> {
    let source = read_source(input)?;
    let pack = declaration::pack(&source)?;
    serde_json::to_writer(&mut output, &pack).wrap_err("write pattern data")?;
    writeln!(output)?;
    output.flush().wrap_err("flush pattern data")
}

fn main() -> Result<()> { compile(io::stdin().lock(), io::stdout().lock()) }
