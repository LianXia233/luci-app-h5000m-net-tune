#!/bin/sh
# Build an OpenWrt APKv3 package (aarch64_cortex-a53) using the official OpenWrt/ImmortalWrt SDK apk tool.
# Cross-platform host: Linux (native or WSL). Uses POSIX sh and standard userland tools.
#
# Usage:
#   SDK_DIR=/path/to/immortalwrt-sdk-mediatek-filogic sh tools/build-apk.sh
# Optional env:
#   SDK_DIR=/path/to/sdk      # or pass as first positional argument
#   OUT_DIR=/path/to/out      # default: <project>/dist
#   FAKEROOT=/path/to/wrapper # optional privilege wrapper (recommend running script with sudo instead)
#   APK_SIGN_KEY=/path/key.pem  # optional RSA key for --sign (unsigned by default)
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
SDK_DIR=${SDK_DIR:-${1:-}}

if [ -z "$SDK_DIR" ] || [ ! -x "$SDK_DIR/staging_dir/host/bin/apk" ]; then
	echo "error: SDK_DIR must point to an OpenWrt/ImmortalWrt SDK with executable staging_dir/host/bin/apk" >&2
	exit 1
fi

APK_BIN="$SDK_DIR/staging_dir/host/bin/apk"
MKHASH_BIN="$SDK_DIR/staging_dir/host/bin/mkhash"

PKG_NAME=luci-app-h5000m-net-tune
PKG_VERSION=$(sed -n 's/^PKG_VERSION:=//p' "$ROOT_DIR/Makefile" | head -1 | tr -d ' \r')
PKG_RELEASE=$(sed -n 's/^PKG_RELEASE:=//p' "$ROOT_DIR/Makefile" | head -1 | tr -d ' \r')
PKG_VERSION=${PKG_VERSION:-1.0.0}
PKG_RELEASE=${PKG_RELEASE:-1}
VERSION="$PKG_VERSION-r$PKG_RELEASE"
PKGARCH=aarch64_cortex-a53
OUT_DIR=${OUT_DIR:-"$ROOT_DIR/dist"}
OUT_APK="$OUT_DIR/$PKG_NAME-$VERSION.apk"

if [ ! -f "$ROOT_DIR/root/usr/sbin/h5000m-net-tune" ]; then
	echo "error: missing prebuilt binary root/usr/sbin/h5000m-net-tune (run tools/build-musl.sh first)" >&2
	exit 1
fi

mkdir -p "$OUT_DIR"
WORK=$(mktemp -d "${TMPDIR:-/tmp}/h5000m-apk.XXXXXX")
cleanup() {
	rm -rf "$WORK"
}
trap cleanup EXIT INT TERM

IDIR="$WORK/idir"
ADIR="$WORK/adir"
mkdir -p "$IDIR/lib/apk/packages" "$ADIR"

# Install rootfs payload (mirrors Package/install in Makefile).
cp -a "$ROOT_DIR/root/." "$IDIR/"
if [ "$(id -u)" = "0" ]; then
	chown -R 0:0 "$IDIR"
fi
find "$IDIR" -type d -exec chmod 0755 {} +
chmod 0755 "$IDIR/usr/sbin/h5000m-net-tune" "$IDIR/etc/init.d/h5000m-net-tune"
chmod 0644 \
	"$IDIR/etc/config/h5000m_net_tune" \
	"$IDIR/usr/share/luci/menu.d/luci-app-h5000m-net-tune.json" \
	"$IDIR/usr/share/rpcd/acl.d/luci-app-h5000m-net-tune.json" \
	"$IDIR/www/luci-static/resources/view/h5000m/irq-tune.js" \
	"$IDIR/www/luci-static/resources/h5000m-net-tune/net-tune.css"

if find "$IDIR" -name '*.lua' | grep -q .; then
	echo "error: Lua files are not allowed in package" >&2
	exit 1
fi

# Package scripts (mirrors OpenWrt include/package-pack.mk APK wrappers).
cat > "$ADIR/post-install" <<EOF
#!/bin/sh
[ "\${IPKG_NO_SCRIPT}" = "1" ] && exit 0
[ -s "\${IPKG_INSTROOT}/lib/functions.sh" ] || exit 0
. "\${IPKG_INSTROOT}/lib/functions.sh"
export root="\${IPKG_INSTROOT}"
export pkgname="$PKG_NAME"
add_group_and_user
default_postinst
[ -n "\${IPKG_INSTROOT}" ] && exit 0
# apk protects pre-existing untracked files in /etc as .apk-new; adopt our init script.
if [ -f /etc/init.d/h5000m-net-tune.apk-new ]; then
	if [ -f /etc/init.d/h5000m-net-tune ] && [ ! -f /root/h5000m-net-tune.init.pre-apk.bak ]; then
		cp -a /etc/init.d/h5000m-net-tune /root/h5000m-net-tune.init.pre-apk.bak 2>/dev/null || true
	fi
	mv -f /etc/init.d/h5000m-net-tune.apk-new /etc/init.d/h5000m-net-tune
	chmod 0755 /etc/init.d/h5000m-net-tune
fi
/usr/sbin/h5000m-net-tune init-config >/dev/null 2>&1 || true
/etc/init.d/h5000m-net-tune enable >/dev/null 2>&1 || true
/usr/sbin/h5000m-net-tune apply >/dev/null 2>&1 || true
/etc/init.d/rpcd restart >/dev/null 2>&1 || true
rm -f /tmp/luci-indexcache* 2>/dev/null
rm -rf /tmp/luci-modulecache/* 2>/dev/null || true
rm -f /www/luci-static/resources/view/h5000m/net-tune.js
touch /www/luci-static/resources/view/h5000m/irq-tune.js /www/luci-static/resources/h5000m-net-tune/net-tune.css 2>/dev/null || true
exit 0
EOF

{
	echo "#!/bin/sh"
	echo "export PKG_UPGRADE=1"
	sed '/^[[:space:]]*#!/d' "$ADIR/post-install"
} > "$ADIR/post-upgrade"

cat > "$ADIR/pre-deinstall" <<EOF
#!/bin/sh
[ "\${IPKG_NO_SCRIPT}" = "1" ] && exit 0
[ -s "\${IPKG_INSTROOT}/lib/functions.sh" ] || exit 0
. "\${IPKG_INSTROOT}/lib/functions.sh"
export root="\${IPKG_INSTROOT}"
export pkgname="$PKG_NAME"
default_prerm
EOF
chmod 0755 "$ADIR/post-install" "$ADIR/post-upgrade" "$ADIR/pre-deinstall"

# File list and conffiles tracking used by OpenWrt sysupgrade.
(cd "$IDIR" && find . -type f,l -printf '/%P\n' | sort) > "$WORK/pkg.list"
mv "$WORK/pkg.list" "$IDIR/lib/apk/packages/$PKG_NAME.list"
echo "/etc/config/h5000m_net_tune" > "$IDIR/lib/apk/packages/$PKG_NAME.conffiles"
while IFS= read -r f; do
	[ -f "$IDIR$f" ] || continue
	csum=""
	if [ -x "$MKHASH_BIN" ]; then
		csum=$("$MKHASH_BIN" sha256 "$IDIR$f" 2>/dev/null || true)
	fi
	if [ -z "$csum" ]; then
		csum=$(sha256sum "$IDIR$f" | awk '{print $1}')
	fi
	printf '%s %s\n' "$f" "$csum" >> "$IDIR/lib/apk/packages/$PKG_NAME.conffiles_static"
done < "$IDIR/lib/apk/packages/$PKG_NAME.conffiles"

# Run with root (sudo) by default so package files are owned by uid/gid 0.
# Optional explicit wrapper: FAKEROOT=/path/to/wrapper (not auto-detected because
# SDK's apk launcher already preloads runas.so and conflicts with system libfakeroot).
FAKEROOT_BIN=${FAKEROOT:-}

set -- \
	--info "name:$PKG_NAME" \
	--info "version:$VERSION" \
	--info "description:H5000M IRQ affinity and network tune (Rust/Tokio backend, pure JS LuCI, zero Lua)" \
	--info "arch:$PKGARCH" \
	--info "license:MIT" \
	--info "origin:$PKG_NAME" \
	--info "url:https://github.com/LianXia233/luci-app-h5000m-net-tune" \
	--info "maintainer:LianXia233" \
	--script "post-install:$ADIR/post-install" \
	--script "post-upgrade:$ADIR/post-upgrade" \
	--script "pre-deinstall:$ADIR/pre-deinstall" \
	--info "depends:luci-base rpcd" \
	--files "$IDIR"

if [ -n "${APK_SIGN_KEY:-}" ]; then
	set -- "$@" --sign "$APK_SIGN_KEY"
fi

SOURCE_DATE_EPOCH=0 $FAKEROOT_BIN "$APK_BIN" mkpkg "$@" --output "$OUT_APK"
(cd "$OUT_DIR" && sha256sum "$PKG_NAME-$VERSION.apk" > "$PKG_NAME-$VERSION.apk.sha256")
echo "built apk: $OUT_APK"
