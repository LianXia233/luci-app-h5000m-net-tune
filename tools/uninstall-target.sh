#!/bin/sh
# Uninstall luci-app-h5000m-net-tune and restore the legacy init script if backed up.
# Pass --purge to also remove /etc/config/h5000m_net_tune.
set -eu

PURGE=0
if [ "${1:-}" = "--purge" ]; then
	PURGE=1
fi

BACKUP_INIT=/root/h5000m-net-tune.init.orig.bak

/etc/init.d/h5000m-net-tune stop >/dev/null 2>&1 || true

rm -f /usr/sbin/h5000m-net-tune
rm -f /usr/share/luci/menu.d/luci-app-h5000m-net-tune.json
rm -f /usr/share/rpcd/acl.d/luci-app-h5000m-net-tune.json
rm -f /www/luci-static/resources/view/h5000m/irq-tune.js
rm -f /www/luci-static/resources/h5000m-net-tune/net-tune.css
rmdir /www/luci-static/resources/h5000m-net-tune 2>/dev/null || true

if [ -f "$BACKUP_INIT" ]; then
	rm -f /etc/rc.d/S30h5000m-net-tune /etc/rc.d/K90h5000m-net-tune
	cp "$BACKUP_INIT" /etc/init.d/h5000m-net-tune
	chmod 0755 /etc/init.d/h5000m-net-tune
	/etc/init.d/h5000m-net-tune enable >/dev/null 2>&1 || true
	echo "restored legacy /etc/init.d/h5000m-net-tune"
else
	/etc/init.d/h5000m-net-tune disable >/dev/null 2>&1 || true
	rm -f /etc/init.d/h5000m-net-tune
fi

if [ "$PURGE" -eq 1 ]; then
	rm -f /etc/config/h5000m_net_tune /etc/config/h5000m_net_tune.bak
else
	echo "UCI config kept at /etc/config/h5000m_net_tune (use --purge to remove)"
fi

/etc/init.d/rpcd restart >/dev/null 2>&1 || true
rm -f /tmp/luci-indexcache* 2>/dev/null || true
echo "uninstalled luci-app-h5000m-net-tune."
