//! Require JSON objects even though Serde structs also accept positional
//! sequences. Passing map access through preserves duplicate-key checks.

use std::{fmt, marker::PhantomData};

use serde::{
    Deserialize,
    Deserializer,
    de::{MapAccess, Visitor, value::MapAccessDeserializer},
};

struct Fields<T>(PhantomData<T>);

impl<'de, T: Deserialize<'de>> Visitor<'de> for Fields<T> {
    type Value = T;

    fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("a JSON object with named fields")
    }

    fn visit_map<A: MapAccess<'de>>(self, map: A) -> Result<Self::Value, A::Error> {
        T::deserialize(MapAccessDeserializer::new(map))
    }
}

/// Decode a named record, e.g. a pack header or a whole run request.
pub(crate) fn object<'de, T: Deserialize<'de>, D: Deserializer<'de>>(d: D) -> Result<T, D::Error> {
    d.deserialize_map(Fields(PhantomData))
}

/// Apply the named-field rule to every pattern and firing rule, in order.
pub(crate) fn records<'de, T: Deserialize<'de>, D: Deserializer<'de>>(
    d: D,
) -> Result<Vec<T>, D::Error> {
    #[derive(Deserialize)]
    #[serde(transparent, bound(deserialize = "T: Deserialize<'de>"))]
    struct Record<T>(#[serde(deserialize_with = "object")] T);

    let records = Vec::<Record<T>>::deserialize(d)?;
    Ok(records.into_iter().map(|Record(value)| value).collect())
}
