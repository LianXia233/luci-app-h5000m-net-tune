include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-h5000m-net-tune
PKG_VERSION:=1.0.0
PKG_RELEASE:=3
PKG_LICENSE:=MIT

# Shipped prebuilt binary is a static musl aarch64 ELF compatible with cortex-a53.
PKGARCH:=aarch64_cortex-a53

include $(INCLUDE_DIR)/package.mk

define Package/luci-app-h5000m-net-tune
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=3. Applications
  TITLE:=H5000M IRQ affinity and network tune (Rust/Tokio, pure JS LuCI)
  DEPENDS:=+luci-base +rpcd
endef

define Package/luci-app-h5000m-net-tune/description
 Pure JavaScript LuCI view mounted at /admin/system/h5000m_net_tune.
 Backend is a static Rust/Tokio binary invoked through rpcd file.exec (fs.exec).
 Zero Lua files, no inline Lua code and no Lua controllers or templates.
endef

# Default: package the prebuilt static aarch64 binary included in root/usr/sbin.
# Pass CARGO_FROM_SOURCE=1 in an OpenWrt SDK with Rust host tools to rebuild from backend/.
CARGO_FROM_SOURCE?=

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
	$(CP) ./backend $(PKG_BUILD_DIR)/
	$(CP) ./root $(PKG_BUILD_DIR)/
endef

define Build/Compile
ifneq ($(CARGO_FROM_SOURCE),)
	( cd $(PKG_BUILD_DIR)/backend && \
		CARGO_TARGET_DIR=$(PKG_BUILD_DIR)/cargo-target \
		CARGO_TARGET_AARCH64_UNKNOWN_LINUX_MUSL_LINKER="$(TARGET_CROSS)gcc" \
		CARGO_TARGET_AARCH64_UNKNOWN_LINUX_MUSL_RUSTFLAGS="-C target-cpu=cortex-a53 -C target-feature=-lse" \
		cargo build --release --target aarch64-unknown-linux-musl )
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/cargo-target/aarch64-unknown-linux-musl/release/h5000m-net-tune \
		$(PKG_BUILD_DIR)/root/usr/sbin/h5000m-net-tune
endif
endef

define Package/luci-app-h5000m-net-tune/conffiles
/etc/config/h5000m_net_tune
endef

define Package/luci-app-h5000m-net-tune/install
	$(INSTALL_DIR) $(1)/usr/sbin
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/root/usr/sbin/h5000m-net-tune $(1)/usr/sbin/h5000m-net-tune

	$(INSTALL_DIR) $(1)/etc/init.d
	$(INSTALL_BIN) ./root/etc/init.d/h5000m-net-tune $(1)/etc/init.d/h5000m-net-tune

	$(INSTALL_DIR) $(1)/etc/config
	$(INSTALL_CONF) ./root/etc/config/h5000m_net_tune $(1)/etc/config/h5000m_net_tune

	$(INSTALL_DIR) $(1)/usr/share/luci/menu.d
	$(INSTALL_DATA) ./root/usr/share/luci/menu.d/luci-app-h5000m-net-tune.json $(1)/usr/share/luci/menu.d/

	$(INSTALL_DIR) $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./root/usr/share/rpcd/acl.d/luci-app-h5000m-net-tune.json $(1)/usr/share/rpcd/acl.d/

	$(INSTALL_DIR) $(1)/www/luci-static/resources/view/h5000m
	$(INSTALL_DATA) ./root/www/luci-static/resources/view/h5000m/irq-tune.js $(1)/www/luci-static/resources/view/h5000m/

	$(INSTALL_DIR) $(1)/www/luci-static/resources/h5000m-net-tune
	$(INSTALL_DATA) ./root/www/luci-static/resources/h5000m-net-tune/net-tune.css $(1)/www/luci-static/resources/h5000m-net-tune/
endef

define Package/luci-app-h5000m-net-tune/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] && exit 0
if [ -f /etc/init.d/h5000m-net-tune.apk-new ]; then
	mv -f /etc/init.d/h5000m-net-tune.apk-new /etc/init.d/h5000m-net-tune
	chmod 0755 /etc/init.d/h5000m-net-tune
fi
/etc/init.d/h5000m-net-tune enable >/dev/null 2>&1
rm -f /tmp/luci-indexcache* 2>/dev/null
rm -f /www/luci-static/resources/view/h5000m/net-tune.js
touch /www/luci-static/resources/view/h5000m/irq-tune.js /www/luci-static/resources/h5000m-net-tune/net-tune.css 2>/dev/null || true
exit 0
endef

$(eval $(call BuildPackage,luci-app-h5000m-net-tune))
