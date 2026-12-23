# luci-app-h5000m-net-tune

将原 H5000M `h5000m-net-tune` 功能完整实现为 **LuCI 插件**：

- **前端、静态资源与交互**：仅使用 JavaScript + CSS（`menu.d` JSON + `view` 声明）。
- **后端服务、接口与异步逻辑**：仅使用 **Rust / Tokio**（`tokio` 单线程异步运行时，负责异步文件读取、子进程调用与并发任务），优先以 Rust 原生文件操作替代外部命令（sysctl 直接读写 `/proc/sys`、UCI `network.globals.packet_steering` 直接原子写 `/etc/config/network`、syslog 优先用 `UnixDatagram` 直写 `/dev/log`）。
- **零 LUA 约束**：不包含任何 `.lua` 文件，不包含内联 Lua 代码，不创建 `controller/*.lua`，不调用 `template()` / `entry()` / `call()`，不请求任何 `.lua` URL。
- **LuCI 菜单**：挂载于 **`/admin/system/`**，完整 URL 路径为 `/cgi-bin/luci/admin/system/h5000m_net_tune`。
- **跨平台与行尾**：源码脚本（`.sh`、`Makefile`、配置文件）全部为 **LF** 行尾；Rust 路径统一使用标准库 `Path`/`PathBuf`，不依赖特定 Linux 发行版，不硬编码特定 Shell 发行版路径。

仓库地址：<https://github.com/LianXia233/luci-app-h5000m-net-tune>

## 界面预览

| 场景方案与核心负载总览（浅色） | 设备分组与核心选择（暗色） | 中断热力矩阵 |
| --- | --- | --- |
| ![场景方案与核心负载总览](docs/screenshots/overview-presets-light.jpg) | ![设备分组与核心选择](docs/screenshots/device-rules-dark.jpg) | ![中断热力矩阵](docs/screenshots/heatmap-light.jpg) |

新版界面采用纯可视化交互：全页无文本输入框，通过场景预设拓扑卡片、CPU 核心胶囊多选、分组单独下发与三种实时监控视图（设备卡片 / CPU 热力矩阵 / 亲和性对照表）完成全部调优操作，并适配浅色与暗色主题。界面与运行日志均为中文，历史英文日志会自动映射为中文显示。

## 1. 插件目录结构

```text
luci-app-h5000m-net-tune/
├── Makefile                                   # OpenWrt SDK 包定义（默认打包预编译静态二进制，无 LUA 处理）
├── README.md                                  # 项目说明文档
├── LICENSE                                    # MIT 许可证
├── .gitignore                                 # 忽略 Rust target 与本地构建缓存
├── docs/screenshots/                          # README 界面预览截图（浅色 / 暗色 / 热力矩阵）
├── .github/
│   └── workflows/
│       └── build-apk.yml                      # GitHub Actions：官方 SDK 打包 APKv3 并上传 GitHub Release
├── backend/                                   # Rust/Tokio 后端 crate（纯 Rust 依赖，可静态 musl 编译）
│   ├── Cargo.toml                             # 依赖：tokio / serde / serde_json / regex（无 C/OpenSSL 依赖）
│   └── src/
│       ├── main.rs                            # CLI/接口入口与子命令分发，统一输出单行 JSON 到 stdout
│       ├── model.rs                           # serde 数据模型（配置、IRQ 状态、应用报告等）
│       ├── config.rs                          # 插件 UCI 配置解析/校验/渲染与原子写入（.bak 备份）
│       ├── procfs.rs                          # /proc/interrupts 与 /proc/irq/* 异步采集、写入与 effective 回读校验
│       ├── engine.rs                          # 与原 apply_tune() 顺序与语义一致的执行引擎
│       ├── netuci.rs                          # 纯 Rust 读写 /etc/config/network 中 packet_steering
│       ├── sysctl.rs                          # 纯 Rust 解析 sysctl 文件并读写 /proc/sys/*
│       └── logger.rs                          # 纯 Rust UnixDatagram 写 /dev/log，失败回退 logger 命令
├── bin/                                       # （构建后生成）静态二进制缓存位置
├── root/                                      # 直接映射到目标路由器根文件系统
│   ├── etc/
│   │   ├── config/
│   │   │   └── h5000m_net_tune                # 默认 UCI 配置（与原脚本四项规则一致）
│   │   └── init.d/
│   │       └── h5000m-net-tune                 # 开机脚本（START=30/STOP=90，调用 Rust 二进制 apply）
│   ├── usr/
│   │   ├── sbin/
│   │   │   └── h5000m-net-tune                 # 预编译的 aarch64 静态 musl 二进制（已交叉编译并测试通过）
│   │   └── share/
│   │       ├── luci/menu.d/
│   │       │   └── luci-app-h5000m-net-tune.json  # LuCI 菜单接入点（admin/system/h5000m_net_tune）
│   │       └── rpcd/acl.d/
│   │           └── luci-app-h5000m-net-tune.json  # rpcd ACL（file.exec 与 UCI 权限）
│   └── www/luci-static/resources/
│       ├── view/h5000m/irq-tune.js             # 纯 JS 可视化视图（menu.d action.path 指向 h5000m/irq-tune）
│       └── h5000m-net-tune/net-tune.css         # 独立样式表（适配浅色/暗色主题）
└── tools/
    ├── build-musl.sh                          # 在 Linux 构建机交叉编译 musl 静态后端
    ├── build-apk.sh                           # 调用官方 SDK 的 apk 工具产出 APKv3 包（aarch64_cortex-a53，LF）
    ├── make-tarball.sh                        # 生成安装压缩包
    ├── install-target.sh                      # 在目标路由器执行的一键安装（备份旧 init）
    └── uninstall-target.sh                    # 卸载并恢复原 init 脚本（可选 --purge 清理配置）
```

## 2. 核心模块职责与接口契约

### 后端（Rust/Tokio，路径 `/usr/sbin/h5000m-net-tune`）

前端通过 LuCI 原生 `fs.exec('/usr/sbin/h5000m-net-tune', [ ... ])` 调用后端（底层为 ubus `file.exec`，由 rpcd ACL 校验 `exec` 权限，不经过 shell，argv 参数无注入风险）。除 `init-config` 外所有业务子命令均在 stdout 输出单行 JSON，业务结果统一以退出码 0 返回，避免 `fs.exec` 因非零退出码丢失 JSON 细节。

| 子命令 | 参数 | 输出与行为 | 是否写配置 |
|---|---|---|---|
| `status` | 无 | 输出 `StatusResponse`：当前 UCI 配置、默认配置、CPU 数与型号、全部 IRQ 的 `smp_affinity(_list)` 与 `effective_affinity(_list)`、CPU 中断计数、命中规则、packet_steering 值、sysctl 当前值、最近 10 条日志 | 只读 |
| `apply` | 无 | 按已保存 UCI 配置执行与原 `apply_tune()` 一致的流程，输出 `ApplyReport`（写入结果 + `effective` 回读校验） | 写 `/proc/irq/*/smp_affinity_list`、按需写 `packet_steering`、写 `/proc/sys` |
| `get-config` | 无 | 输出当前 `TuneConfig` JSON | 只读 |
| `set-config` | `<json>`（位置参数） | 校验并原子写入 `/etc/config/h5000m_net_tune`（保留 `.bak`） | 写插件 UCI |
| `bind-irq` | `<irq> <cpus>` | 单次写指定 IRQ 的 `smp_affinity_list` 并回读验证（不修改配置） | 写单个 IRQ |
| `init-config` | 无 | 若 `/etc/config/h5000m_net_tune` 不存在则创建默认配置 | 首次初始化 |
| `help` / `--help` | 无 | 打印用法 | 只读 |

### 前端（纯 JS + CSS）

| 文件 | 职责 |
|---|---|
| `view/h5000m/irq-tune.js` | 可视化零手填 LuCI 视图：场景预设卡（内嵌 SVG 拓扑图）、设备分组卡片（彩色 CPU 胶囊多选，自动生成合法 cpulist）、三种中断监控视图（设备卡片 / CPU 热力矩阵 / 亲和性对照表）、实时速率采样、分类与核心聚焦筛选、弹窗式单次绑定、中文结构化执行报告、中文运行日志与轻提示。全页 **0 个文本输入框**，无需填写正则、CPU 列表或文件路径；自动识别已有硬件中断供点选添加分组。界面全中文，旧版英文日志会自动映射为中文；所有文本经 `textContent` 写入，不拼 HTML，零注入面。 |
| `h5000m-net-tune/net-tune.css` | 独立样式表：复用 LuCI Vantage 主题变量（`--s1/--s2/--line/--accent/--ok/--warn/--info` 等），原生支持浅色与暗色模式，带响应式网格与吸顶操作栏，由 JS 动态挂载带版本参数（`?v=1.0.0-r4`）的 `<link>` 引入。 |

> **视图路径与缓存说明**：自 `1.0.0-r3` 起视图模块路径为 `h5000m/irq-tune`（文件 `irq-tune.js`），菜单 JSON 的 `action.path` 同步指向它；安装脚本会清理旧版 `net-tune.js` 并 `touch` 新静态文件，避免浏览器因旧 Last-Modified 启发式缓存继续使用旧页面；静态样式表通过版本参数避免缓存。此外，Hero 主标题使用带 `role="heading"` 的容器元素，避免 Vantage 的重复标题自动隐藏规则（`.vt-repeat`）将其折叠为 1px。

## 3. 与原实现的一致性

原 `/etc/init.d/h5000m-net-tune` 的行为逐项保留：

1. **IRQ 绑定顺序与规则**（原 `awk` 是对整行 `$0` 做正则匹配，后端同样用正则匹配 `raw` 原始行）：
   - `xhci-hcd:` → `1`
   - `mt7996e` → `2`
   - `15100000.ethernet` → `3`
   - `11230000.mmc` → `3`
2. **写入目标与容错**：与原脚本 `echo "$cpu" > /proc/irq/$irq/smp_affinity_list 2>/dev/null` 一致写入同一节点，写入失败不中断后续流程，而是记录到 `ApplyReport` 供前端显示。
3. **packet_steering**：若 `network.globals.packet_steering` 不为 `1` 则设为 `1`，随后只要 `/etc/init.d/packet_steering` 可执行就执行 `reload`。
4. **sysctl**：仅当 `/etc/sysctl.d/99-h5000m-stability.conf` 存在时，应用其中的 `key = value` 参数（等价 `sysctl -p`）。
5. **日志与开机语义**：每次应用写入中文日志「已完成中断分配与网络稳定性调优」（对应原英文文案，触发时机与语义一致，前端对历史英文日志自动映射为中文）；`init.d` 保持 `START=30`、`STOP=90`、`stop()` 为 no-op，`start()` 先 `init-config` 再 `apply`，`restart()` 直接 `apply`。
6. **增强而非改变**：后端额外回读 `effective_affinity_list` 并对比目标 CPU 集合，前端会明确提示类似 `mt7996e` 这类 MSI 中断“写入未生效”的真实状态（原脚本静默忽略，无法察觉）。

## 4. LuCI 接入点（零 LUA）

- **菜单文件** `root/usr/share/luci/menu.d/luci-app-h5000m-net-tune.json`：
  - 路径键：`"admin/system/h5000m_net_tune"`（父级 `admin/system` 由 LuCI 自带菜单提供）。
  - `"action": { "type": "view", "path": "h5000m/irq-tune" }`：LuCI 前端直接实例化 `view/h5000m/irq-tune.js`（与实机现有 `h5000m-netmode` 的 `type: "view"` 模式一致，不经过任何 Lua 控制器）。
  - `"depends": { "acl": ["luci-app-h5000m-net-tune"] }`：仅有该 ACL 的用户可见菜单。
- **ACL 文件** `root/usr/share/rpcd/acl.d/luci-app-h5000m-net-tune.json`：
  - 授权 `file`：`"/usr/sbin/h5000m-net-tune": ["exec"]` 与 `uci`：`h5000m_net_tune`。
  - 权限边界说明：rpcd `file.exec` 按二进制路径授权（不逐子命令校验 argv），拥有该插件 ACL 的用户可通过 `fs.exec` 调用后端的任意子命令；这与实机现有 H5000M 插件的权限模型一致。

## 5. 安装方式（任选其一）

### 方式 A：安装 OpenWrt APK 包（推荐，包管理器管理依赖/卸载/升级，架构 `aarch64_cortex-a53`）

`.apk` 包由 **GitHub Actions CI** 使用官方 ImmortalWrt `mediatek/filogic` SDK 内的 `apk-tools 3.0.5` 打包生成（APKv3 ADB 容器，非 ipk），并在 CI 内通过隔离 rootfs 沙箱 `apk add` 实测安装校验。

- Release 下载页：<https://github.com/LianXia233/luci-app-h5000m-net-tune/releases>
- 资产文件名：`luci-app-h5000m-net-tune-1.0.0-r4.apk`（附同名 `.sha256` 校验文件）

在路由器上执行：

```bash
# 上传 luci-app-h5000m-net-tune-1.0.0-r4.apk 到路由器 /tmp 后执行：
# 未做仓库签名需 --allow-untrusted；apk 3.x 安装本地非仓库文件需 --force-non-repository：
apk add --allow-untrusted --force-non-repository /tmp/luci-app-h5000m-net-tune-1.0.0-r4.apk

# 卸载（保留用户 UCI 配置）：
apk del luci-app-h5000m-net-tune
```

说明：包内 `post-install` 会自动启用开机自启（`START=30`）、重启 `rpcd` 并清理 LuCI 菜单缓存；`/etc/config/h5000m_net_tune` 声明为 `conffiles`，升级包不会覆盖已修改的配置。若设备已有未被包管理的旧 `/etc/init.d/h5000m-net-tune`，apk 会把新脚本先释放为 `.apk-new`，包内 `post-install` 会自动备份旧脚本（`/root/h5000m-net-tune.init.pre-apk.bak`）并接管替换，无需手工处理。包默认未做 RSA 签名（`apk mkpkg` 未传 `--sign`），如自行持有密钥可设置 `APK_SIGN_KEY=/path/key.pem` 重新打包。

**CI 产出说明**（工作流 `.github/workflows/build-apk.yml`）：

1. 推送 `v<版本>` 标签（例如 `v1.0.0`，必须与 `Makefile` 的 `PKG_VERSION` 一致）自动触发构建并上传 `.apk` 与 `.apk.sha256` 到对应 Release；若 Release 不存在则自动创建。
2. 也可在 GitHub 仓库 **Actions → build-apk → Run workflow** 手动触发，输入目标 `release_tag`（默认 `v1.0.0`），即可把新产出的 APK 上传到已有 Release。
3. 每次构建同时生成可下载的 Actions Artifacts（`luci-app-h5000m-net-tune-apk`）。

### 方式 B：使用 tar.gz 直接部署到目标路由器（免 apk，兼容 opkg/apk 环境）

交付包已包含交叉编译好的 **aarch64 纯静态 musl 二进制**（无动态库依赖），可从 GitHub Releases 直接下载：

- 下载地址：<https://github.com/LianXia233/luci-app-h5000m-net-tune/releases>（资产文件 `luci-app-h5000m-net-tune-1.0.0-aarch64.tar.gz`，内容对应 `1.0.0-r4`）
- 源码克隆：`git clone https://github.com/LianXia233/luci-app-h5000m-net-tune.git`（仓库 `root/usr/sbin/` 内同样附带 `1.0.0-r4` 预编译二进制）

```bash
# 在电脑上把 tar.gz 上传到路由器后，在路由器上执行：
tar -xzf luci-app-h5000m-net-tune-1.0.0-aarch64.tar.gz -C /tmp
sh /tmp/luci-app-h5000m-net-tune/tools/install-target.sh
```

安装脚本会自动：备份原 `/etc/init.d/h5000m-net-tune` 到 `/root/h5000m-net-tune.init.orig.bak`、安装二进制/JS/CSS/menu/ACL、保留已有用户 UCI 配置、保持 `S30h5000m-net-tune` 开机自启、重启 `rpcd` 并清理 `/tmp/luci-indexcache*`。完成后刷新 LuCI 页面（或重新登录）即可在 **系统 → 中断亲和性与网络调优** 中看到页面。

卸载并恢复原插件：

```bash
sh /tmp/luci-app-h5000m-net-tune/tools/uninstall-target.sh
# 如需连插件 UCI 配置一并删除：
sh /tmp/luci-app-h5000m-net-tune/tools/uninstall-target.sh --purge
```

### 方式 C：使用 OpenWrt / ImmortalWrt SDK 构建正式安装包（.apk 或 .ipk）

将本目录复制到 SDK 的 `package/luci-app-h5000m-net-tune/`：

```bash
# 默认直接打包附带预编译二进制（SDK 主机无需安装 Rust）：
make package/luci-app-h5000m-net-tune/compile V=s

# 或在装有 Rust 工具链的构建机上从源码重新编译后打包：
make package/luci-app-h5000m-net-tune/compile V=s CARGO_FROM_SOURCE=1
```

构建产物位于 SDK `bin/targets/mediatek/filogic/`（或 `bin/packages/...`）下，按设备包管理器格式为 `.apk`（ImmortalWrt SNAPSHOT 默认）或 `.ipk`，使用 `apk add --allow-untrusted --force-non-repository <pkg>` 或 `opkg install <pkg>` 安装即可。`Makefile` 声明了 `conffiles`（`/etc/config/h5000m_net_tune`），升级包时自动保留配置。

### 从源码自行交叉编译

在已安装 `rustup target add aarch64-unknown-linux-musl` 的 Linux 构建机上执行：

```bash
# 脚本内置 -C target-cpu=cortex-a53 -C target-feature=-lse，避免 ARMv8.1 LSE 原子指令在 Cortex-A53 触发 SIGILL
sh ./tools/build-musl.sh
# 使用 OpenWrt SDK 交叉编译器：
SDK_DIR=/path/to/sdk sh ./tools/build-musl.sh
```
