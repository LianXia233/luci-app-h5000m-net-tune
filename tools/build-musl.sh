#!/bin/sh
# Cross-build the Rust/Tokio backend for OpenWrt filogic (aarch64, static musl).
# Usage: ./tools/build-musl.sh
# Optional env:
#   MUSL_LINKER=/path/to/aarch64-linux-musl-gcc   # external musl gcc linker
#   (when omitted on non-Windows hosts, rustc's bundled musl self-contained is used)
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
TARGET=aarch64-unknown-linux-musl

command -v cargo >/dev/null 2>&1 || { echo "cargo not found" >&2; exit 1; }

if [ -n "${MUSL_LINKER:-}" ]; then
	CARGO_TARGET_AARCH64_UNKNOWN_LINUX_MUSL_LINKER="$MUSL_LINKER" \
		cargo build --manifest-path "$ROOT_DIR/backend/Cargo.toml" --release --target "$TARGET"
else
	cargo build --manifest-path "$ROOT_DIR/backend/Cargo.toml" --release --target "$TARGET"
fi

install -Dm0755 \
	"$ROOT_DIR/backend/target/$TARGET/release/h5000m-net-tune" \
	"$ROOT_DIR/root/usr/sbin/h5000m-net-tune"

echo "built -> $ROOT_DIR/root/usr/sbin/h5000m-net-tune"
