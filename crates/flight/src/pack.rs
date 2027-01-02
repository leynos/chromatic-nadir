//! Version 1 wire data shared by the PEG authoring tool and the JSON reader.
//! [`Pack::select`] validates the complete document before releasing a schedule.

use std::collections::BTreeSet;

use nadir_danmaku::{self as model, Bearing, Fan, HZ, Muzzle, PatternError, Timing, limits};
use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Version 1 uses one 60 Hz clock and limits the number of distinct schedules.
const VERSION: u8 = 1;
const PACK_LIMIT: usize = 32;

/// A document shape, name or firing schedule failed validation.
#[derive(Debug, Error)]
pub enum PackError {
    /// The version or clock changes the meaning of the wire values.
    #[error("expected a version 1 pack at 60 Hz")]
    Header,
    /// The complete pack must fit in the documented catalogue.
    #[error("expected one to 32 patterns")]
    Count,
    /// Identifiers follow the same ASCII grammar at both entry points.
    #[error("invalid pattern identifier at entry {0}")]
    Name(usize),
    /// Two records would compete for the same flight.
    #[error("expected unique pattern identifiers")]
    Duplicate,
    /// This record cannot be executed within the version 1 bounds.
    #[error("pattern {id}: {source}")]
    Schedule {
        /// Validated ASCII pattern name.
        id: String,
        /// Exact violated rule or combined budget.
        source: PatternError,
    },
    /// The caller chose an absent opponent.
    #[error("no matching pattern in the pack")]
    Missing,
}

/// Version 1 pack, in author order. Use [`Pack::assemble`] when compiling text.
#[derive(Debug, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Pack(#[serde(deserialize_with = "crate::objects::object")] Document);

#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Document {
    version: u8,
    hz: u32,
    #[serde(deserialize_with = "crate::objects::records")]
    patterns: Vec<Pattern>,
}

/// A record straight from the parser or wire, before domain validation.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Pattern {
    /// Stable sprite or encounter key.
    pub id: String,
    /// Number of ticks in a loop.
    pub cycle: u16,
    /// Simultaneous triggers resolve in this order.
    #[serde(deserialize_with = "crate::objects::records")]
    pub rules: Vec<Rule>,
}

/// Source spelling for a projectile.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase", try_from = "String")]
pub enum Shot {
    /// Pink pellet.
    Round,
    /// Directional gold projectile.
    Dart,
}

impl TryFrom<String> for Shot {
    type Error = &'static str;

    fn try_from(value: String) -> Result<Self, Self::Error> {
        match value.as_str() {
            "dart" => Ok(Self::Dart),
            "round" => Ok(Self::Round),
            _ => Err("expected a dart or round shot"),
        }
    }
}

/// Flat version 1 representation of a rule. Units match the authoring language.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Rule {
    /// Start tick.
    pub at: u16,
    /// Interval in ticks.
    pub every: u16,
    /// Number of volleys.
    pub times: u16,
    /// Muzzle offset to the right.
    pub x: i16,
    /// Muzzle offset downwards.
    pub y: i16,
    /// Projectile kind.
    pub shot: Shot,
    /// Number of children.
    pub count: u16,
    /// Angular separation in degrees.
    pub step: u16,
    /// Whether the pilot sets the reference direction.
    #[serde(rename = "aim")]
    pub is_aimed: bool,
    /// Initial angular offset in degrees.
    pub angle: i16,
    /// Angular step between volleys.
    pub turn: i16,
    /// Travel speed in pixels per second.
    pub speed: u16,
}

impl From<&Rule> for model::Rule {
    fn from(wire: &Rule) -> Self {
        let bearing = if wire.is_aimed {
            Bearing::Aimed(wire.angle)
        } else {
            Bearing::Fixed(wire.angle)
        };
        Self {
            timing: Timing {
                at: wire.at,
                every: wire.every,
                times: wire.times,
            },
            muzzle: Muzzle {
                x: wire.x,
                y: wire.y,
            },
            shot: match wire.shot {
                Shot::Round => model::Shot::Round,
                Shot::Dart => model::Shot::Dart,
            },
            fan: Fan {
                count: wire.count,
                step: wire.step,
                bearing,
                turn: wire.turn,
            },
            speed: wire.speed,
        }
    }
}

impl Rule {
    /// Keep the grammar's diagnostic next to the faulty fan.
    ///
    /// # Errors
    ///
    /// A duplicate endpoint, for example, returns the domain expectation.
    pub fn validate(self) -> Result<Self, &'static str> {
        model::Rule::from(&self)
            .validate()
            .map_err(PatternError::expectation)?;
        Ok(self)
    }
}

impl Pattern {
    /// Bound the conversion even when an untrusted document contains many layers.
    fn schedule(&self) -> Result<model::Pattern, PatternError> {
        let rules = self
            .rules
            .iter()
            .take(limits::MAX_RULES + 1)
            .map(model::Rule::from)
            .collect();
        model::Pattern::new(self.cycle, rules)
    }

    /// Check the schedule at its closing brace before the parser continues.
    ///
    /// # Errors
    ///
    /// A late last volley, for example, fails here even when each scalar fits.
    pub fn validate(self) -> Result<Self, &'static str> {
        self.schedule().map_err(PatternError::expectation)?;
        Ok(self)
    }
}

/// Require an ASCII lower-case first letter and at most 32 bytes altogether.
fn valid_name(name: &str) -> bool {
    let mut bytes = name.bytes();
    name.len() <= 32
        && bytes.next().is_some_and(|b| b.is_ascii_lowercase())
        && bytes.all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || matches!(b, b'_' | b'-'))
}

impl Pack {
    /// Build a document of already checked source declarations.
    ///
    /// # Errors
    ///
    /// Returns a parser expectation, e.g. for duplicate identifiers.
    pub fn assemble(patterns: Vec<Pattern>) -> Result<Self, &'static str> {
        let pack = Self(Document {
            version: VERSION,
            hz: HZ,
            patterns,
        });
        pack.check_names().map_err(|error| match error {
            PackError::Duplicate => "unique pattern identifiers",
            PackError::Name(_) => "lower-case pattern identifier up to 32 bytes",
            _ => "one to 32 patterns",
        })?;
        Ok(pack)
    }

    /// Check identity and version even when the chosen record comes first.
    fn check_names(&self) -> Result<(), PackError> {
        if self.0.version != VERSION || self.0.hz != HZ {
            return Err(PackError::Header);
        }
        if !(1..=PACK_LIMIT).contains(&self.0.patterns.len()) {
            return Err(PackError::Count);
        }
        let mut names = BTreeSet::new();
        for (index, pattern) in self.0.patterns.iter().enumerate() {
            if !valid_name(&pattern.id) {
                return Err(PackError::Name(index + 1));
            }
            if !names.insert(&pattern.id) {
                return Err(PackError::Duplicate);
            }
        }
        Ok(())
    }

    /// The catalogue lists attack IDs in author order, e.g. `"tern"` first
    /// in the baseline file. Execution still requires [`Self::select`].
    pub fn ids(&self) -> impl Iterator<Item = &str> {
        self.0.patterns.iter().map(|record| record.id.as_str())
    }

    /// Validate the entire pack and return the requested immutable schedule.
    ///
    /// ```
    /// use nadir_flight::pack::Pack;
    /// let json = include_str!(concat!(
    ///     env!("CARGO_MANIFEST_DIR"),
    ///     "/../../assets/combat/patterns.json"
    /// ));
    /// let pack: Pack = serde_json::from_str(json)?;
    /// let pattern = pack.select("tern")?;
    /// assert_eq!(pattern.cycle(), 180, "Tern repeats every three seconds");
    /// # Ok::<(), Box<dyn std::error::Error>>(())
    /// ```
    ///
    /// # Errors
    ///
    /// Reports malformed packs, invalid siblings and absent selections.
    pub fn select(&self, id: &str) -> Result<model::Pattern, PackError> {
        self.check_names()?;
        let mut found = None;
        for record in &self.0.patterns {
            let pattern = record.schedule().map_err(|source| PackError::Schedule {
                id: record.id.clone(),
                source,
            })?;
            if record.id == id {
                found = Some(pattern);
            }
        }
        found.ok_or(PackError::Missing)
    }
}
