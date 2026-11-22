# DCS Map Dashboard · DCS 网页地图

**简体中文** | [English](README.en.md)

Windows DCS 专服实时网页地图。通过 DCS Hook 采集玩家、AI、机场、舰船、静态物体及已发射武器，支持多人通过 IPv4 / IPv6 链接同时查看，无需 SSH。后端仅使用 Python 标准库，前端使用原生 JavaScript、CSS 和 SVG。

> 网页目前为中文界面。它提供无需登录的管理员视角，可查看双方单位与玩家名单。公开仓库不会自动托管地图，网页服务仍需在专服电脑运行。

![暂停状态演示](docs/images/server-paused.jpg)

截图使用虚构名称和演示任务，不包含私人服务器或玩家资料。底图：© OpenStreetMap contributors、OpenTopoMap。

## 功能

- 在线玩家与点击定位、对象搜索、图层和阵营筛选。
- 飞机、直升机、车辆、列车、舰船、机场、机位、静态物体、地图标记、在途武器。
- 地形、道路、离线海岸底图；机场跑道和机位近景；MGRS 坐标。
- 移动对象显示节数，固定对象不显示速度；导弹图标随飞行方向旋转。
- 暂停、服务器未开启、任务加载和遥测离线状态，无实时数据时尝试显示任务开局预览。
- 后台启动后窗口自动关闭，独立脚本停止地图服务，不影响 DCS。

已配置投影和预览机场数据的地形：高加索、波斯湾、叙利亚、马里亚纳群岛。其他地形的坐标及预览未经验证。没有独立 DCS 武器对象的炮弹曳光无法逐发显示。

## 安装与启停

要求：64 位 Windows、DCS 专服、现代浏览器。在线底图需要浏览器联网。

1. 从本仓库 Releases 下载 `DCSMap.zip`，解压到独立目录。便携包自带官方 Python 3.10.11 Windows x64，无需 pip 依赖；GitHub Source code 压缩包不含 Python。
2. 找到专服实际使用的 Saved Games 实例。默认是 `%USERPROFILE%\Saved Games\DCS.dcs_serverrelease`；使用 `-w` 启动时选择对应实例。
3. 把 `DCSMapTelemetry.lua` 复制到该实例的 `Scripts\Hooks`，不存在则创建，已有同名文件先备份。不要放到 DCS 安装目录。
4. 启动或重启 DCS 并加载任务，使 Hook 生效。
5. 双击 `打开地图.cmd`，默认打开 `http://127.0.0.1:9088/`。成功后窗口关闭，网页服务继续运行。
6. 双击 `关闭地图.cmd` 停止地图服务。关闭网页标签页只关闭页面。

从源码运行：安装 Python 3.10 或更高版本，在源码目录执行：

```powershell
python -B dashboard.py --profile 'D:\DCSProfiles\ServerA' --open
```

所有路径均为通用示例，请替换为实际配置目录。详细操作见 [使用说明.txt](使用说明.txt)。

## 端口、刷新间隔与多实例

编辑所选实例的 `Scripts\Hooks\DCSMapTelemetry.lua` 顶部：

```lua
-- WEB_PORT = 9088
local SAMPLE_INTERVAL = 1 -- 玩家位置、在线名单、机场、地图标记和武器采集间隔（秒）
local AI_REFRESH_INTERVAL = 1 -- AI 单位及静态物体刷新间隔（秒）
local WEB_REFRESH_INTERVAL = 1 -- 网页获取地图数据间隔（秒）
```

保留变量名及端口行的 `--`。端口范围 1～65535，三项间隔均支持 1～300 整数秒，默认 1 秒。AI 在下一次采集时检查刷新，实际不会快于采集间隔；机场几何另缓存 180 秒。采集或 AI 设置修改后重启 DCS 和地图服务；仅修改端口或网页间隔时重启地图服务即可。浏览器 Ctrl+F5。改端口前先关闭旧服务。

`--profile` 决定读取哪套任务、日志、服务器设置和 Hook 配置。各实例均安装 Hook，地图服务使用不同端口：

```powershell
.\打开地图.cmd --profile 'D:\DCSProfiles\ServerA' --port 9088
.\打开地图.cmd --profile 'D:\DCSProfiles\ServerB' --port 9089
# 关闭时使用匹配参数
.\关闭地图.cmd --profile 'D:\DCSProfiles\ServerA' --port 9088
.\关闭地图.cmd --profile 'D:\DCSProfiles\ServerB' --port 9089
```

对应本机地址为 `http://127.0.0.1:9088/` 和 `http://127.0.0.1:9089/`。命令行端口覆盖 Hook 设置。

## 远程查看

服务默认双栈监听 `::`，兼容 IPv4；系统不支持时退回 IPv4。多人打开同一地址，缩放和筛选相互独立，查看者无需安装 DCS。

| 场景 | 地址 |
| --- | --- |
| 本机 | `http://127.0.0.1:9088/` 或 `http://[::1]:9088/` |
| 局域网 / 公网 IPv4 | `http://服务器IPv4地址:9088/` |
| 局域网 / 公网 IPv6 | `http://[服务器IPv6地址]:9088/` |

IPv6 保留方括号；示例 `http://[2001:db8::1234]:9088/` 需要替换为实际地址。公网 IPv6 需要双方网络支持并使用服务器全局地址，不能使用 `::1` 或 `fe80::`。

放行 Windows 防火墙对应 TCP 入站端口，云服务器还需配置安全组。IPv4 在路由器后需端口转发，CGNAT 需要额外公网接入方案。IPv6 通常不需要 IPv4 NAT 转发，但服务器及路由器的 IPv6 入站防火墙仍需放行。改端口后同步更新链接和网络规则。

可访问链接的人能看到双方单位和玩家名单，请按预期观众限制网络访问。关闭接口仅允许服务器本机请求，且校验 Host 和随机令牌。详见 [隐私 / Privacy](docs/PRIVACY.md)。

## 状态与排障

| 状态 / 问题 | 含义或处理 |
| --- | --- |
| 实时连接 | 已取得有效实时快照。 |
| 服务器已暂停 | 保留暂停地图，恢复后更新。新版 Hook 直接读暂停状态，旧版可从本实例 dcs.log 兼容识别。 |
| 服务器未开启 | Windows 确认所选 DCS 实例未运行，网页仍可显示任务预览。 |
| 遥测离线 / 任务预览 | 核对任务、实例和 Hook；检查 Logs/dcs.log 的 DCSMapTelemetry 记录及快照更新。 |
| 本机拒绝连接 | 启动地图，核对端口冲突。 |
| 本机可用但远程不通 | 核对 IP、端口、防火墙、安全组、路由器和双方协议。 |
| 底图空白 | 检查网络或选「离线海岸」。 |
| 更新仍显示旧界面 | 重启地图服务，Ctrl+F5；Hook 更新还需重启 DCS。 |
| 后台启动失败 | 查看 `%TEMP%\DCSMap\dashboard-端口.log`，或前台运行 dashboard.py 排查。 |

![服务器未开启演示](docs/images/server-offline.jpg)

## 开发与构建

代码入口及遥测格式见 [通用维护手册](DCS网页地图交接手册.md) / [English maintenance](docs/MAINTENANCE.en.md)。无需 npm 或 pip 安装。

构建前将 [官方 Python ZIP](https://www.python.org/ftp/python/3.10.11/python-3.10.11-embed-amd64.zip) 下载为 `runtime/python-3.10.11-embed-amd64.zip`。该文件不提交到源码仓库。构建器验证 SHA-256：`608619f8619075629c9c69f361352a0da6ed7e62f83a0e19c63e0ea32eb7629d`。

```powershell
python -B package_dashboard.py
# 或指定源码目录以外的输出目录
python -B package_dashboard.py --destination 'D:\DCSMap-release'
node --check web/map.js
```

默认输出到源码目录旁的 `DCSMap-release`，含可运行文件及 `DCSMap.zip`。发布清单排除 DCS 实例数据；发布前按隐私说明检查文件及截图。

## 来源与许可

在线底图来自 OpenStreetMap / OpenTopoMap，离线海岸既有来源记录为 Natural Earth，机场及投影参考 pydcs。单位图标来源为 DCS Russian 素材，导弹图标由本项目生成。保留第三方署名和许可，见 [中文来源说明](THIRD_PARTY_NOTICES.txt)、[English notices](docs/THIRD_PARTY.en.md)、[核查记录](THIRD_PARTY_AUDIT.json) 和 `licenses/`。

原创部分尚未选定项目许可证，公开可见不代表所有文件统一适用某个开源许可证。历史来源记录的缺口在核查清单中保留。本项目为非官方工具，并非由 Eagle Dynamics SA 制作或支持。
