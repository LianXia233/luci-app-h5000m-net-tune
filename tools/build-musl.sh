#!/bin/sh
# Cross-build the Rust/Tokio backend for OpenWrt filogic Cortex-A53 (ARMv8.0, static musl).
# Cortex-A53 does NOT implement ARMv8.1 LSE atomics (no 'atomics' in /proc/cpuinfo Features).
# Explicitly force target-cpu=cortex-a53 and -lse to prevent SIGILL (Illegal instruction).
# Usage: sh tools/build-musl.sh
# Optional env:
#   SDK_DIR=/path/to/openwrt-sdk      # use SDK's aarch64-openwrt-linux-musl-gcc as linker
#   MUSL_LINKER=/path/to/musl-gcc     # explicit external musl gcc linker
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
TARGET=aarch64-unknown-linux-musl
RUSTFLAGS_TUNE="-C target-cpu=cortex-a53 -C target-feature=-lse"

command -v cargo >/dev/null 2>&1 || { echo "cargo not found" >&2; exit 1; }

LINKER=${MUSL_LINKER:-}
if [ -z "$LINKER" ] && [ -n "${SDK_DIR:-}" ]; then
	TC_BIN=$(find "$SDK_DIR/staging_dir" -maxdepth 3 -path "*/bin/aarch64-openwrt-linux-musl-gcc" -type f 2>/dev/null | head -1)
	if [ -z "$TC_BIN" ]; then
		TC_BIN=$(find "$SDK_DIR/staging_dir" -maxdepth 3 -path "*/bin/aarch64-openwrt-linux-musl-gcc" -type l 2>/dev/null | head -1)
	fi
	[ -n "$TC_BIN" ] && LINKER="$TC_BIN"
fi

if [ -n "$LINKER" ]; then
	STAGING_DIR=${STAGING_DIR:-$(dirname "$LINKER")/../..}
	export STAGING_DIR
	CARGO_TARGET_AARCH64_UNKNOWN_LINUX_MUSL_LINKER="$LINKER" \
		CARGO_TARGET_AARCH64_UNKNOWN_LINUX_MUSL_RUSTFLAGS="$RUSTFLAGS_TUNE" \
		cargo build --manifest-path "$ROOT_DIR/backend/Cargo.toml" --release --target "$TARGET"
else
	CARGO_TARGET_AARCH64_UNKNOWN_LINUX_MUSL_RUSTFLAGS="$RUSTFLAGS_TUNE" \
		cargo build --manifest-path "$ROOT_DIR/backend/Cargo.toml" --release --target "$TARGET"
fi

install -Dm0755 \
	"$ROOT_DIR/backend/target/$TARGET/release/h5000m-net-tune" \
	"$ROOT_DIR/root/usr/sbin/h5000m-net-tune"

echo "built -> $ROOT_DIR/root/usr/sbin/h5000m-net-tune"
