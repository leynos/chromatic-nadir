//! Ensure a Linux launch cannot silently fall back to an `XWayland` window.

#![cfg(target_os = "linux")]

use std::time::Duration;

use assert_cmd::cargo::cargo_bin_cmd;

/// Launch without a compositor and capture the display error in the child.
fn missing_wayland(display: Option<&str>) -> String {
    let mut viewer = cargo_bin_cmd!("map-viewer");
    viewer
        .env_remove("WAYLAND_DISPLAY")
        .env_remove("WAYLAND_SOCKET")
        .env_remove("DISPLAY")
        .timeout(Duration::from_secs(5));
    if let Some(value) = display {
        viewer.env("DISPLAY", value);
    }
    let failure = viewer.assert().failure();
    String::from_utf8_lossy(&failure.get_output().stderr)
        .lines()
        .next()
        .unwrap_or_default()
        .to_owned()
}

#[test]
fn an_x_display_alone_cannot_start_the_viewer() {
    let error = missing_wayland(None);
    assert!(
        error.contains("WAYLAND_DISPLAY"),
        "a missing Wayland session must be diagnosed, got {error}"
    );
    assert_eq!(
        missing_wayland(Some(":49715")),
        error,
        "the display library must see the same environment even when X11 is advertised"
    );
}
