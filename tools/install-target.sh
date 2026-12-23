#!/bin/sh
# Install luci-app-h5000m-net-tune on an OpenWrt/ImmortalWRT router.
# Run on the router after extracting the release tarball:
#   sh tools/install-target.sh
# Compatible with apk-based and opkg-based OpenWrt (direct rootfs deployment).
set -eu

ROOT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
SRC="$ROOT_DIR/root"
BACKUP_INIT=/root/h5000m-net-tune.init.orig.bak

if [ ! -d /www/luci-static/resources/view ]; then
	echo "error: LuCI static resources not found (/www/luci-static/resources/view)" >&2
	exit 1
fi
if [ ! -f "$SRC/usr/sbin/h5000m-net-tune" ]; then
	echo "error: missing prebuilt binary at $SRC/usr/sbin/h5000m-net-tune" >&2
	exit 1
fi

# Backup the legacy init script once before replacing it.
if [ -f /etc/init.d/h5000m-net-tune ] && [ ! -f "$BACKUP_INIT" ]; then
	cp -p /etc/init.d/h5000m-net-tune "$BACKUP_INIT"
	echo "legacy init script backed up to $BACKUP_INIT"
fi

# Install binaries and scripts.
mkdir -p /usr/sbin /etc/init.d
cp "$SRC/usr/sbin/h5000m-net-tune" /usr/sbin/h5000m-net-tune
chmod 0755 /usr/sbin/h5000m-net-tune
cp "$SRC/etc/init.d/h5000m-net-tune" /etc/init.d/h5000m-net-tune
chmod 0755 /etc/init.d/h5000m-net-tune

# Install default UCI config only if none exists (preserve user settings on upgrade).
mkdir -p /etc/config
if [ ! -f /etc/config/h5000m_net_tune ]; then
	cp "$SRC/etc/config/h5000m_net_tune" /etc/config/h5000m_net_tune
fi
chmod 0644 /etc/config/h5000m_net_tune

# Install LuCI menu, ACL and pure-JS/CSS assets.
mkdir -p /usr/share/luci/menu.d /usr/share/rpcd/acl.d
mkdir -p /www/luci-static/resources/view/h5000m
mkdir -p /www/luci-static/resources/h5000m-net-tune

cp "$SRC/usr/share/luci/menu.d/luci-app-h5000m-net-tune.json" /usr/share/luci/menu.d/
cp "$SRC/usr/share/rpcd/acl.d/luci-app-h5000m-net-tune.json" /usr/share/rpcd/acl.d/
cp "$SRC/www/luci-static/resources/view/h5000m/irq-tune.js" /www/luci-static/resources/view/h5000m/
cp "$SRC/www/luci-static/resources/h5000m-net-tune/net-tune.css" /www/luci-static/resources/h5000m-net-tune/

chmod 0644 /usr/share/luci/menu.d/luci-app-h5000m-net-tune.json \
	/usr/share/rpcd/acl.d/luci-app-h5000m-net-tune.json \
	/www/luci-static/resources/view/h5000m/irq-tune.js \
	/www/luci-static/resources/h5000m-net-tune/net-tune.css

# Initialize UCI config from backend defaults if needed, keep boot autostart (START=30).
/usr/sbin/h5000m-net-tune init-config >/dev/null 2>&1 || true
/etc/init.d/h5000m-net-tune enable >/dev/null 2>&1 || true

# Reload rpcd ACL whitelist and clear LuCI menu cache (does not drop active HTTP sockets).
/etc/init.d/rpcd restart >/dev/null 2>&1 || true
rm -f /tmp/luci-indexcache* 2>/dev/null || true

echo "installed luci-app-h5000m-net-tune."
echo "LuCI menu: System -> 中断亲和性与网络调优 (/cgi-bin/luci/admin/system/h5000m_net_tune)"
