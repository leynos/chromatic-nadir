//! `Chromatic Nadir` library support for the application crate.

/// Returns the generated application greeting.
///
/// # Examples
///
/// ```
/// use chromatic_nadir::greet;
///
/// assert_eq!(greet(), "Hello from Chromatic Nadir!");
/// ```
#[must_use]
pub const fn greet() -> &'static str { "Hello from Chromatic Nadir!" }
