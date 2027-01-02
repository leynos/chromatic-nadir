//! Check the published bank, word-aligned chunks and errors at both pipes.
use rstest::rstest;

use super::*;

const SCORE: &[u8] = include_bytes!("../../../assets/preview/three-up-three-home.rmi");

#[rstest]
fn original_bank_and_arrangement_agree() {
    let (notes, mut samples) = streams(SCORE).expect("the session score should unpack");
    assert_eq!(
        notes,
        include_bytes!("../../../assets/preview/three-up-three-home.mid"),
        "the editable MIDI sequence should be identical to the embedded one"
    );
    let bank = SoundFont::new(&mut samples).expect("the embedded bank should play");
    assert_eq!(
        bank.get_presets().len(),
        12,
        "only the twelve used presets ship"
    );
}

#[rstest]
#[case(b"data\x01\0\0\0a", false)]
#[case(b"data\x01\0\0\0a\0", true)]
#[case(b"data\xff\xff\xff\xffa", false)]
#[case(b"data\x02\0\0\0ab", true)]
#[case(b"DATA\x02\0\0\0ab", false)]
fn chunk_boundaries(#[case] mut input: &[u8], #[case] valid: bool) {
    let result = take_chunk(&mut input, "data");
    assert_eq!(
        result.is_ok(),
        valid,
        "chunk length and word padding must both fit"
    );
    if valid {
        assert!(
            input.is_empty(),
            "read must consume exactly one padded chunk"
        );
    }
}

#[rstest]
fn a_different_bank_offset_changes_instrument_selection() {
    let mut changed = SCORE.to_vec();
    let offset = SCORE
        .windows(4)
        .position(|x| x == b"DBNK")
        .expect("session bank metadata");
    *changed.get_mut(offset + 8).expect("low offset byte") = 1;
    assert!(
        matches!(streams(&changed), Err(ScoreError::Chunk("DBNK"))),
        "silently using bank zero would play the wrong instruments"
    );
}

#[rstest]
fn bounded_input_and_truncated_score() {
    assert!(
        matches!(read_score(io::repeat(0)), Err(ScoreError::TooLarge)),
        "an endless stream must stop at the size limit"
    );
    let (_, short) = SCORE
        .split_last()
        .expect("the fixture contains sample data");
    assert!(
        streams(short).is_err(),
        "a bank missing its last byte must fail"
    );
}

struct Closed;

impl Write for Closed {
    fn write(&mut self, _: &[u8]) -> io::Result<usize> { Err(io::ErrorKind::BrokenPipe.into()) }
    fn flush(&mut self) -> io::Result<()> { Ok(()) }
}

#[rstest]
fn cancelled_mix_stops_on_the_first_failed_write() {
    let mut player = instrument(SCORE).expect("the trusted score should load");
    let error = render(&mut player, Closed).expect_err("a closed mixer must terminate the take");
    assert_eq!(
        error.kind(),
        io::ErrorKind::BrokenPipe,
        "the caller needs the original pipe failure"
    );
}
