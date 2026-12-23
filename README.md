<div align="center">

<img src="docs/logo.svg" alt="H5000M Net Tune 项目徽标" width="104" />

# luci-app-h5000m-net-tune

**H5000M 网络中断亲和性与网络稳定性调优插件**

[![构建状态](https://github.com/LianXia233/luci-app-h5000m-net-tune/actions/workflows/build-apk.yml/badge.svg)](https://github.com/LianXia233/luci-app-h5000m-net-tune/actions/workflows/build-apk.yml)
[![版本](https://img.shields.io/badge/%E7%89%88%E6%9C%AC-1.0.0--r4-2563eb?style=flat-square)](https://github.com/LianXia233/luci-app-h5000m-net-tune/releases/tag/v1.0.0)
[![发布](https://img.shields.io/badge/Release-v1.0.0-0f766e?style=flat-square)](https://github.com/LianXia233/luci-app-h5000m-net-tune/releases)

[![平台](https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-OpenWrt%20%7C%20ImmortalWrt-e57000?style=flat-square)](https://immortalwrt.org/)
[![架构](https://img.shields.io/badge/%E6%9E%B6%E6%9E%84-aarch64__cortex--a53-6d28d9?style=flat-square)](https://github.com/LianXia233/luci-app-h5000m-net-tune/releases)
[![零 LUA](https://img.shields.io/badge/%E9%9B%B6_LUA-brightgreen?style=flat-square)](#41-技术选型与约束)
[![全中文零手填](https://img.shields.io/badge/%E7%95%8C%E9%9D%A2-%E5%85%A8%E4%B8%AD%E6%96%87_%E9%9B%B6%E6%89%8B%E5%A1%AB-0891b2?style=flat-square)](#2-界面预览与操作)
[![许可证](https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-MIT-green?style=flat-square)](LICENSE)

全中文、零手填的 LuCI 图形界面 · 一键切换中断分配方案 · 开机自动生效

菜单入口：**系统 → 中断亲和性与网络调优**（`/cgi-bin/luci/admin/system/h5000m_net_tune`）

</div>

---

## 目录

- [1. 插件介绍](#1-插件介绍)
  - [核心能力](#核心能力)
  - [默认设备分配策略](#默认设备分配策略)
- [2. 界面预览与操作](#2-界面预览与操作)
  - [主要操作区域](#主要操作区域)
  - [按使用场景选择方案](#按使用场景选择方案)
  - [使用注意事项](#使用注意事项)
- [3. 安装、卸载与状态确认](#3-安装卸载与状态确认)
  - [方式 A：OpenWrt APK 包（推荐）](#方式-aopenwrt-apk-包推荐)
  - [方式 B：tar.gz 直接部署（免 apk）](#方式-btargz-直接部署免-apk)
  - [方式 C：使用 SDK 构建安装包](#方式-c使用-sdk-构建安装包)
- [4. 实现与开发说明（附录）](#4-实现与开发说明附录)

---

## 1. 插件介绍

H5000M 是 4 核 Cortex-A53 平台，同时承载 5G 拨号、Wi-Fi 与有线转发。在默认调度下，网络与存储的硬件中断容易集中到个别核心，导致单核负载偏高、高并发转发吞吐受限或延迟波动。本插件通过 LuCI 图形界面集中管理中断分配、多核收包分流与 TCP 稳定性参数，所有策略可视化、一键切换、开机自动执行，无需手工填写匹配表达式或核心列表。

### 核心能力

| 能力 | 作用 | 说明 |
| --- | --- | --- |
| **中断核心分配** | 按设备类型把硬件中断绑定到指定 CPU 核心 | 覆盖 5G/USB、Wi-Fi、有线网口、eMMC 存储、硬件加密等分组，避免所有流量中断挤在同一核心 |
| **场景方案一键切换** | 按使用目标快速切换整套分配策略 | 内置原厂均衡、5G 吞吐增强、无线响应优先、全核开放对照，附拓扑图预览 |
| **多核收包分流** | 将网络收包软中断分发到多个核心 | 对应 `packet_steering`，提升高并发转发时的多核利用率 |
| **TCP 稳定性参数** | 调整收包队列、半连接队列与连接回收超时 | 内置 6 项常用网络参数及中文说明，可一键启用或停用 |
| **实时监控与临时绑定** | 查看每个中断的实时负载并即时改绑核心 | 设备卡片、CPU 热力矩阵、亲和性对照表三种视图，支持累计量与实时速率切换 |
| **配置持久化与自启** | 保存方案后每次开机自动应用 | 升级安装包时保留用户已保存的配置 |

> [!NOTE]
> 插件**不修改**拨号、防火墙、QoS、Wi-Fi 射频等设置，也不做超频或内核替换；对于由系统驱动接管核心分配的中断，插件会如实显示状态而不强行改写。

### 默认设备分配策略

| 设备 / 分组 | 实机对应中断示例 | 默认目标核心 | 作用 |
| --- | --- | --- | --- |
| **5G 模组与 USB 通道** | IRQ 75（`xhci-hcd:usb1`，承载 5G NCM 网卡） | `CPU1` | 将 5G 上网与转发流量从系统默认核心分离 |
| **Wi-Fi 无线射频** | IRQ 80（`mt7996e`） | `CPU2`（目标） | 期望与 5G/有线分开；该 MSI 中断由无线驱动托管，实际核心由驱动调度 |
| **有线网络接口** | IRQ 67 / 68（`15100000.ethernet`，eth0 / eth1） | `CPU3` | 有线收发中断与 5G USB 分开 |
| **eMMC 存储** | IRQ 72（`11230000.mmc`） | `CPU3` | 板载存储读写中断独立分配 |
| **硬件加密引擎** | `15600000.crypto` 等相关中断 | 按需配置 | 可在界面勾选加入管理 |

> [!TIP]
> 实机 `mt7996e` 的亲和性写入会被内核/驱动拒绝（`EPERM`），Wi-Fi 中断因此仍由系统统一调度，属于该硬件驱动的正常行为。插件会在监控和执行报告中标明，不影响其他分组生效。

---

## 2. 界面预览与操作

界面全中文、全页 **0 个文本输入框**，所有选项通过卡片、开关和按钮点选完成，适配浅色与暗色主题，运行日志也为中文（历史英文日志会自动映射显示）。

<table align="center">
  <tr>
    <th align="center">场景方案与核心负载总览（浅色）</th>
    <th align="center">设备分组与核心选择（暗色）</th>
    <th align="center">中断热力矩阵</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/overview-presets-light.jpg" alt="场景方案与核心负载总览" width="320" /></td>
    <td align="center"><img src="docs/screenshots/device-rules-dark.jpg" alt="设备分组与核心选择" width="320" /></td>
    <td align="center"><img src="docs/screenshots/heatmap-light.jpg" alt="中断热力矩阵" width="320" /></td>
  </tr>
</table>

### 主要操作区域

- **场景方案（一键预设）**：四张方案卡片以拓扑图展示「5G / Wi-Fi / 网口 / 存储」到各 CPU 核心的映射；点击即预览，确认后点「保存并应用」写入设备。与预设不同时会显示「自定义组合」，代表已做了个性化微调。
- **设备亲和性分组**：每张分组卡片用彩色 CPU 按钮多选目标核心（自动合并为合法核心列表），可单独点「立即下发此分组」只调整该设备；「添加设备分组」从已识别的硬件中断中勾选，无需填写匹配表达式。
- **实时中断监控与分布**：可在「设备卡片 / CPU 热力矩阵 / 亲和性对照表」间切换，指标可选「累计中断量 / 实时速率（次/秒）」，支持分类筛选、核心聚焦与自动刷新；点击核心数字可临时绑定该中断，仅单次生效、不改配置。
- **网络与稳定性参数**：数据包分流开关、网络稳定性参数开关及 6 项参数的中文说明与当前值。
- **执行报告与运行日志**：应用后弹出中文报告，逐条列出各中断绑定结果与驱动托管原因；底部保留最近运行记录。

### 按使用场景选择方案

| 场景 | 建议方案 | 作用 |
| --- | --- | --- |
| 日常使用、保持原厂平衡 | **原厂均衡方案**（推荐默认） | 与默认分配策略一致，5G 走 CPU1、Wi-Fi 目标 CPU2、网口与存储走 CPU3 |
| 5G 转发吞吐优先 | **5G 吞吐增强** | 5G USB 通道开放双核处理、存储分担，缓解 USB 单核瓶颈 |
| 游戏 / 低延迟、无线响应优先 | **无线响应优先** | Wi-Fi 相关核心独立，5G USB 前移分担，减少模组与无线争抢 |
| 性能对比 / 故障排查 | **全核开放对照** | 开放全部核心交由系统自由调度，作为对照基线 |

### 使用注意事项

- 「仅保存配置」只写入配置草稿，重启后生效；「保存并应用」立即下发到系统并开机持续生效。
- 监控页的「临时绑定」立即生效但不写配置，重启或驱动重载后会恢复为已保存策略；需要长期生效请修改对应设备分组并保存。
- 升级安装包不会覆盖 `/etc/config/h5000m_net_tune` 中已保存的策略。

---

## 3. 安装、卸载与状态确认

当前发布版本：**`1.0.0-r4`**，包架构 `aarch64_cortex-a53`（H5000M / Cortex-A53）。

### 方式 A：OpenWrt APK 包（推荐）

由 GitHub Actions 使用官方 ImmortalWrt `mediatek/filogic` SDK 打包，并在 CI 中通过隔离 rootfs 沙箱安装校验。

- Release 下载页：<https://github.com/LianXia233/luci-app-h5000m-net-tune/releases>
- 资产文件：`luci-app-h5000m-net-tune-1.0.0-r4.apk`（附同名 `.sha256` 校验文件）

```bash
# 上传 luci-app-h5000m-net-tune-1.0.0-r4.apk 到路由器 /tmp 后执行：
# 未做仓库签名需 --allow-untrusted；apk 3.x 安装本地非仓库文件需 --force-non-repository：
apk add --allow-untrusted --force-non-repository /tmp/luci-app-h5000m-net-tune-1.0.0-r4.apk

# 卸载（保留用户 UCI 配置）：
apk del luci-app-h5000m-net-tune
```

安装脚本会自动启用开机自启（`START=30`）、清理旧版视图缓存并重启 `rpcd`；若设备上已存在同名初始化脚本且未被包管理，会自动备份（`/root/h5000m-net-tune.init.pre-apk.bak`）并接管。包默认未做 RSA 签名，如持有密钥可设置 `APK_SIGN_KEY=/path/key.pem` 重新打包。

确认是否生效：刷新 LuCI 后在 **系统 → 中断亲和性与网络调优** 看到中文界面；点击「立即执行当前策略」后，执行报告与页面底部运行日志显示「已完成中断分配与网络稳定性调优」；`/etc/init.d/h5000m-net-tune enabled` 返回 `INIT_ENABLED`。

### 方式 B：tar.gz 直接部署（免 apk）

Release 中的 `luci-app-h5000m-net-tune-1.0.0-aarch64.tar.gz` 已包含交叉编译好的 aarch64 纯静态 musl 二进制（内容对应 `1.0.0-r4`），仓库 `root/usr/sbin/` 内也附带同一二进制。

```bash
tar -xzf luci-app-h5000m-net-tune-1.0.0-aarch64.tar.gz -C /tmp
sh /tmp/luci-app-h5000m-net-tune/tools/install-target.sh
```

安装脚本会自动备份设备现有初始化脚本、安装二进制/JS/CSS/menu/ACL、保留已有用户配置、保持开机自启并清理 LuCI 菜单缓存。卸载时恢复备份：

```bash
sh /tmp/luci-app-h5000m-net-tune/tools/uninstall-target.sh
# 如需连插件 UCI 配置一并删除：
sh /tmp/luci-app-h5000m-net-tune/tools/uninstall-target.sh --purge
```

### 方式 C：使用 SDK 构建安装包

将本目录复制到 SDK 的 `package/luci-app-h5000m-net-tune/`：

```bash
# 默认直接打包附带预编译二进制（SDK 主机无需安装 Rust）：
make package/luci-app-h5000m-net-tune/compile V=s

# 或在装有 Rust 工具链的构建机上从源码重新编译后打包：
make package/luci-app-h5000m-net-tune/compile V=s CARGO_FROM_SOURCE=1
```

产物按 SDK 包管理器格式为 `.apk`（ImmortalWrt SNAPSHOT 默认）或 `.ipk`，用 `apk add --allow-untrusted --force-non-repository <pkg>` 或 `opkg install <pkg>` 安装。`Makefile` 声明了 `conffiles`，升级时自动保留配置。

---

## 4. 实现与开发说明（附录）

### 4.1 技术选型与约束

- **前端、静态资源与交互**：仅 JavaScript + CSS（`menu.d` JSON + `view` 声明），文本全部经 `textContent` 写入，不拼 HTML。
- **后端服务、接口与异步逻辑**：仅 Rust / Tokio（单线程异步运行时），优先以 Rust 原生文件操作替代外部命令（sysctl 直读写 `/proc/sys`、UCI `network.globals.packet_steering` 原子写 `/etc/config/network`、syslog 优先用 `UnixDatagram` 直写 `/dev/log`）。
- **零 LUA**：不包含 `.lua` 文件、内联 Lua、Lua 控制器或模板，不请求任何 `.lua` URL。
- **跨平台与行尾**：`.sh`、`Makefile` 与配置文件全部 LF 行尾；Rust 路径使用标准库 `Path`/`PathBuf`，不硬编码特定 Shell 或发行版。
- **Cortex-A53 兼容**：交叉编译固定 `-C target-cpu=cortex-a53 -C target-feature=-lse`，避免 ARMv8.1 LSE 原子指令在 Cortex-A53 上触发 `SIGILL`。

仓库地址：<https://github.com/LianXia233/luci-app-h5000m-net-tune> · 许可证：[MIT](LICENSE)

### 4.2 目录结构

```text
luci-app-h5000m-net-tune/
├── Makefile                                   # OpenWrt SDK 包定义（默认打包预编译静态二进制，无 LUA 处理）
├── README.md                                  # 项目说明文档
├── LICENSE                                    # MIT 许可证
├── .gitignore                                 # 忽略 Rust target 与本地构建缓存
├── docs/
│   ├── logo.svg                               # 项目徽标
│   └── screenshots/                           # README 界面预览截图（浅色 / 暗色 / 热力矩阵）
├── .github/workflows/build-apk.yml            # GitHub Actions：官方 SDK 打包 APKv3 并上传 GitHub Release
├── backend/                                   # Rust/Tokio 后端 crate（纯 Rust 依赖，可静态 musl 编译）
│   ├── Cargo.toml                             # 依赖：tokio / serde / serde_json / regex（无 C/OpenSSL 依赖）
│   └── src/
│       ├── main.rs                            # CLI/接口入口与子命令分发，统一输出单行 JSON 到 stdout
│       ├── model.rs                           # serde 数据模型（配置、IRQ 状态、应用报告等）
│       ├── config.rs                          # 插件 UCI 配置解析/校验/渲染与原子写入（.bak 备份）
│       ├── procfs.rs                          # /proc/interrupts 与 /proc/irq/* 异步采集、写入与 effective 回读校验
│       ├── engine.rs                          # 中断分配与网络参数调优执行引擎
│       ├── netuci.rs                          # 纯 Rust 读写 /etc/config/network 中 packet_steering
│       ├── sysctl.rs                          # 纯 Rust 解析 sysctl 文件并读写 /proc/sys/*
│       └── logger.rs                          # 纯 Rust UnixDatagram 写 /dev/log，失败回退 logger 命令
├── root/                                      # 直接映射到目标路由器根文件系统
│   ├── etc/config/h5000m_net_tune             # 默认 UCI 配置（含四类设备分配规则）
│   ├── etc/init.d/h5000m-net-tune             # 开机脚本（START=30/STOP=90，调用 Rust 二进制 apply）
│   ├── usr/sbin/h5000m-net-tune               # aarch64 静态 musl 二进制（1.0.0-r4）
│   ├── usr/share/luci/menu.d/
│   │   └── luci-app-h5000m-net-tune.json      # LuCI 菜单接入点（admin/system/h5000m_net_tune）
│   ├── usr/share/rpcd/acl.d/
│   │   └── luci-app-h5000m-net-tune.json      # rpcd ACL（file.exec 与 UCI 权限）
│   └── www/luci-static/resources/
│       ├── view/h5000m/irq-tune.js            # 纯 JS 可视化视图（menu.d action.path 指向 h5000m/irq-tune）
│       └── h5000m-net-tune/net-tune.css       # 独立样式表（适配浅色/暗色主题）
└── tools/
    ├── build-musl.sh                          # 在 Linux 构建机交叉编译 musl 静态后端
    ├── build-apk.sh                           # 调用官方 SDK 的 apk 工具产出 APKv3 包（aarch64_cortex-a53，LF）
    ├── make-tarball.sh                        # 生成安装压缩包
    ├── install-target.sh                      # 在目标路由器执行的一键安装（备份旧 init）
    └── uninstall-target.sh                    # 卸载插件并恢复初始化脚本备份（可选 --purge 清理配置）
```

### 4.3 后端接口（`/usr/sbin/h5000m-net-tune`）

前端通过 LuCI 原生 `fs.exec` 调用后端（底层为 ubus `file.exec`，由 rpcd ACL 校验 `exec` 权限，不经过 shell，argv 参数无注入风险）。除 `init-config` 外所有业务子命令均在 stdout 输出单行 JSON，业务结果统一以退出码 0 返回，避免 `fs.exec` 因非零退出码丢失 JSON 细节。

| 子命令 | 参数 | 输出与行为 | 是否写配置 |
|---|---|---|---|
| `status` | 无 | 输出 `StatusResponse`：当前 UCI 配置、默认配置、CPU 数与型号、全部 IRQ 亲和性与 effective 回读、CPU 中断计数、命中规则、packet_steering 值、TCP 参数当前值、最近 10 条日志 | 只读 |
| `apply` | 无 | 按已保存 UCI 配置执行完整调优流程，输出 `ApplyReport`（写入结果 + `effective` 回读校验）并写入中文运行日志 | 写 `/proc/irq/*/smp_affinity_list`、按需写 packet_steering、写 `/proc/sys` |
| `get-config` | 无 | 输出当前 `TuneConfig` JSON | 只读 |
| `set-config` | `<json>`（位置参数） | 校验并原子写入 `/etc/config/h5000m_net_tune`（保留 `.bak`） | 写插件 UCI |
| `bind-irq` | `<irq> <cpus>` | 单次写指定 IRQ 的 `smp_affinity_list` 并回读验证（不修改配置） | 写单个 IRQ |
| `init-config` | 无 | 若 `/etc/config/h5000m_net_tune` 不存在则创建默认配置 | 首次初始化 |
| `help` / `--help` | 无 | 打印用法 | 只读 |

### 4.4 LuCI 接入点（零 LUA）

- **菜单文件** `root/usr/share/luci/menu.d/luci-app-h5000m-net-tune.json`：路径键 `"admin/system/h5000m_net_tune"`，`"action": { "type": "view", "path": "h5000m/irq-tune" }`，`"depends": { "acl": ["luci-app-h5000m-net-tune"] }`。
- **ACL 文件** `root/usr/share/rpcd/acl.d/luci-app-h5000m-net-tune.json`：授权 `file` 中 `"/usr/sbin/h5000m-net-tune": ["exec"]` 与 `uci` 中 `h5000m_net_tune`。rpcd `file.exec` 按二进制路径授权（不逐子命令校验 argv），与设备现有 H5000M 插件权限模型一致。
- **视图路径与缓存**：自 `1.0.0-r3` 起模块路径为 `h5000m/irq-tune`，安装脚本清理旧 `net-tune.js` 并 `touch` 静态文件；样式表通过 `?v=1.0.0-r4` 参数避免缓存；Hero 主标题使用带 `role="heading"` 的容器元素，避免 Vantage 重复标题自动隐藏规则（`.vt-repeat`）将其折叠为 1px。

### 4.5 默认策略与执行语义

1. **IRQ 匹配与顺序**：按中断原始描述行匹配规则；默认规则 `xhci-hcd:` → `1`、`mt7996e` → `2`、`15100000.ethernet` → `3`、`11230000.mmc` → `3`。
2. **写入与容错**：写入同一 `smp_affinity_list` 节点，失败不中断后续流程，记录到 `ApplyReport` 供前端展示。
3. **packet_steering**：若 `network.globals.packet_steering` 不为 `1` 则设为 `1`，随后只要 `/etc/init.d/packet_steering` 可执行就执行 `reload`。
4. **sysctl**：仅当 `/etc/sysctl.d/99-h5000m-stability.conf` 存在时应用其中 `key = value` 参数（等价 `sysctl -p`）。
5. **日志与开机语义**：每次应用写入中文日志「已完成中断分配与网络稳定性调优」（前端对历史英文日志自动映射为中文）；`init.d` 保持 `START=30`、`STOP=90`，`stop()` 为 no-op，`start()` 先 `init-config` 再 `apply`，`restart()` 直接 `apply`。
6. **生效状态核验**：后端回读 `effective_affinity_list` 并对比目标核心，前端会明确提示类似 `mt7996e` 这类由驱动托管的中断“未生效”的真实状态。

### 4.6 CI 与从源码交叉编译

工作流 `.github/workflows/build-apk.yml`：推送 `v<版本>` 标签（须与 `Makefile` 的 `PKG_VERSION` 一致）自动构建并上传 `.apk` 与 `.apk.sha256` 到对应 Release（不存在则自动创建）；也可在 **Actions → build-apk → Run workflow** 手动指定 `release_tag`（默认 `v1.0.0`）；每次构建同时产出 Actions Artifacts（`luci-app-h5000m-net-tune-apk`）。

从源码自行交叉编译（Linux 构建机安装 `rustup target add aarch64-unknown-linux-musl`）：

```bash
sh ./tools/build-musl.sh
# 使用 OpenWrt SDK 交叉编译器：
SDK_DIR=/path/to/sdk sh ./tools/build-musl.sh
```
