//! Verify the shipped Tiled data independently of the desktop renderer.

use std::collections::HashSet;

use cap_std::{ambient_authority, fs::Dir};
use serde::Deserialize;

#[derive(Deserialize)]
struct Map {
    orientation: String,
    width: usize,
    height: usize,
    layers: [Layer; 4],
}

#[derive(Deserialize)]
struct Layer {
    name: String,
    #[serde(default)]
    data: Vec<u32>,
    #[serde(default)]
    objects: Vec<Object>,
}

#[derive(Deserialize)]
struct Object {
    id: u32,
    name: String,
    #[serde(rename = "type")]
    kind: String,
    x: i32,
    y: i32,
    #[serde(default)]
    polyline: Vec<Vertex>,
}

#[derive(Deserialize)]
struct Vertex {
    x: i32,
    y: i32,
}

#[test]
fn flight_plans_and_reusable_tiles() {
    let stages = Dir::open_ambient_dir(
        concat!(env!("CARGO_MANIFEST_DIR"), "/assets/stages"),
        ambient_authority(),
    )
    .expect("open stage directory");
    let mut names = HashSet::new();
    for number in 1..=13 {
        let map: Map = serde_json::from_reader(
            stages
                .open(format!("{number:02}.tmj"))
                .expect("open numbered map"),
        )
        .expect("parse Tiled data");
        assert_eq!(
            map.orientation, "orthogonal",
            "stage {number} must use a rectangular grid"
        );
        assert_eq!(map.width, 24, "stage {number} must allow lateral travel");
        assert!(
            (200..=338).contains(&map.height),
            "stage {number} must fit the scroll budget"
        );
        let [ground, foreground, plan, motion] = map.layers;
        assert!(
            names.insert(ground.name),
            "stage {number} reuses another stage's name"
        );
        assert_eq!(
            foreground.name, "Crossings",
            "stage {number} needs its foreground"
        );
        let mut ids = HashSet::new();
        assert!(
            foreground
                .data
                .into_iter()
                .filter(|&id| id != 0)
                .any(|id| !ids.insert(id)),
            "stage {number} must reuse crossing tiles"
        );
        check_objects(
            number,
            &plan,
            &motion,
            i32::try_from(map.height).expect("validated height fits i32") * 32,
        );
    }
}

/// The camera starts at the bottom centre and finishes at the top centre.
fn check_objects(number: u8, plan: &Layer, motion: &Layer, height: i32) {
    assert_eq!(
        plan.name, "Flight plan",
        "stage {number} needs editable encounter cues"
    );
    assert!(
        plan.objects.len() > 2,
        "stage {number} needs a mechanic beyond the camera markers"
    );
    assert!(
        !motion.objects.is_empty(),
        "stage {number} has no moving scenery"
    );
    if number == 5 {
        check_circuit(motion, height);
    }
    let mut ids = HashSet::new();
    for object in plan.objects.iter().chain(&motion.objects) {
        assert!(
            ids.insert(object.id),
            "duplicate object ID {} on stage {number}",
            object.id
        );
    }
    for (name, y) in [("Launch", height - 320), ("Finale", 320)] {
        assert!(
            plan.objects
                .iter()
                .any(|o| o.name == name && (o.x, o.y) == (384, y)),
            "{name} must be at (384, {y}) on stage {number}"
        );
    }
}

/// Each lane must cross both bridges on the same continuous run.
fn check_circuit(motion: &Layer, height: i32) {
    let racers = motion
        .objects
        .iter()
        .filter(|o| o.kind == "racer")
        .collect::<Vec<_>>();
    assert!(!racers.is_empty(), "the circuit needs traffic");
    for car in racers {
        let path = &car.polyline;
        assert!(
            path.first().is_some_and(|p| car.y + p.y >= height)
                && path.last().is_some_and(|p| car.y + p.y <= 0),
            "racer {} must traverse the entire stage",
            car.id
        );
        for (a, b) in path.iter().zip(path.iter().skip(1)) {
            assert!(
                b.y < a.y && a.x.abs_diff(b.x) <= a.y.abs_diff(b.y),
                "racer {} turns too sharply at {}",
                car.id,
                car.y + b.y
            );
        }
        for (y, centre) in [(3200, 238), (6400, 516)] {
            let crossing = path.iter().find(|v| (car.y + v.y).abs_diff(y) < 20);
            assert!(
                crossing.is_some_and(|p| (car.x + p.x).abs_diff(centre) < 100),
                "racer {} leaves the track at the bridge at {y}",
                car.id
            );
        }
    }
}
