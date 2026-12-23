#!/bin/sh
# Create an install-ready tarball on a POSIX host (LF tar entries, excludes cargo target).
set -eu
ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
OUT=${1:-"$ROOT_DIR/../luci-app-h5000m-net-tune-1.0.0-aarch64.tar.gz"}

tar --exclude='./luci-app-h5000m-net-tune/backend/target' \
	-czf "$OUT" -C "$(dirname "$ROOT_DIR")" luci-app-h5000m-net-tune
echo "tarball written: $OUT"
