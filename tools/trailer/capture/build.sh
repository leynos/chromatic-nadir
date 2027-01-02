#!/usr/bin/env bash
# Build the ordinary viewer before starting the timed offscreen captures.
set -euo pipefail
cd "$(dirname "$0")/../../.."
"${CARGO:-cargo}" build --locked --release --bin map-viewer
exec node tools/trailer/capture/render.cjs "$@"
