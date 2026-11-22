# DCS 网页地图交接手册

[English maintenance guide](docs/MAINTENANCE.en.md)

本文为公开版通用维护文档，所有部署路径均为示例，不记录实际服务器运行情况。日常操作可先看「运行与验收」，涉及代码、遥测或发布时再按后续章节定位。整套地图包含 DCS 采集 Hook、读取快照的 HTTP 服务和浏览器界面。

## 1. 部署清单与交接基线

| 项目 | 当前位置或设置 |
| --- | --- |
| 维护源码 | `D:\DCSMap-source` |
| 可运行的发布目录 | `D:\DCSMap-release` |
| 分发包 | `D:\DCSMap-release\DCSMap.zip` |
| 默认网页地址 | [本机地图](http://127.0.0.1:9088/) |
| 本机默认 DCS 实例 | `%USERPROFILE%\Saved Games\DCS.dcs_serverrelease` |
| 实际加载的采集脚本 | 默认实例下的 `Scripts\Hooks\DCSMapTelemetry.lua` |
| 快照和排障日志 | 默认实例下的 `Logs` |
| 发布运行环境 | `python310\python.exe`，Python 3.10.11 Windows x64 免安装版 |
| 地图端口配置 | 实例 Hook 内的 `-- WEB_PORT = 9088` |

接手时核对发布目录、ZIP 和实际专服 Hook。三者承担不同职责。源码用于修改和构建，发布目录用于直接运行或转移，Saved Games 中的 Hook 由 DCS 专服在启动时加载。正式网页可能由源码目录或发布目录副本启动，两份都要同步。

验收时按实际任务核对 API 和遥测状态；在线玩家及在途武器需要对应任务活动。

## 2. 运行与验收

### 首次部署

1. 将 `DCSMap.zip` 解压到运行 DCS 专服的 64 位 Windows 电脑。保持 `dashboard.py`、`打开地图.cmd`、`python310`、`web`、`data` 的相对目录结构。
2. 确认专服实际使用的 Saved Games 实例。若主机上有多个实例，先核实当前任务和最近更新的 `Logs\dcs.log` 属于哪一个实例。
3. 备份实例已有的地图 Hook，再把包中的 `DCSMapTelemetry.lua` 复制到该实例的 `Scripts\Hooks`。首次安装可创建 `Hooks` 目录。
4. 启动或重启 DCS 专服并载入任务。检查 `dcs.log` 是否记录加载 `DCSMapTelemetry.lua`，随后确认快照开始更新。
5. 默认实例可双击 `打开地图.cmd`。启动脚本优先调用随包 Python，并按 Hook 中的端口打开浏览器。若同端口已运行地图服务，会直接打开该服务。成功后启动窗口自动关闭，地图服务继续在后台运行。
6. 检查右上角为「实时连接」，顶部服务器名称后面的更新时间持续前进，`/api/map` 返回 `live=true`。地图预览也能工作，因此网页可打开只是第一步。

### 日常启停

从命令行前台启动地图，可在发布目录执行下列命令。前台启动需要停止时，在对应窗口按 Ctrl+C。日常双击「打开地图.cmd」会后台启动，成功后窗口自动关闭；运行「关闭地图.cmd」停止对应端口的服务，不影响 DCS 专服。关闭网页标签页只会关闭浏览器页面。后台日志位于 `%TEMP%\DCSMap\dashboard-端口.log`。

```powershell
Set-Location -LiteralPath 'D:\DCSMap-release'
.\python310\python.exe --version
.\python310\python.exe -B dashboard.py --open
```

DCS 专服和地图服务各自运行。更新 `web/map.js`、`web/map.css` 或 `web/index.html` 后，原标签页按 Ctrl+F5 重新加载。更新 `dashboard.py` 或端口后重启地图网页服务。更换 Saved Games 中的 Lua 采集代码后，安排 DCS 专服重启，使 Hook 重新加载。

两份 CMD 均支持 `--profile` 和 `--port`，关闭时使用与启动相同的参数。修改 Hook 端口前先关闭旧服务。重复关闭未运行的服务可直接退出。旧版服务没有关闭接口，须先在原窗口按 Ctrl+C，再使用新版启动器。

### 换端口或换实例

编辑所选实例的 `Scripts\Hooks\DCSMapTelemetry.lua`，保留行首的 `--`，将 `-- WEB_PORT = 9088` 中的数字改为空闲端口。有效范围为 1 至 65535。此行由 Python 当作配置读取，DCS 采集本身不监听网页端口。

优先级为 `--port`、所选实例 Hook 中的 `WEB_PORT`、默认 9088。设置重复、含非数字或越界时，Python 会报配置错误。`--port 0` 可用于本机验收，由系统分配临时端口，实际地址打印在终端。多实例应分别使用不同端口。

```powershell
.\python310\python.exe -B dashboard.py --profile 'D:\DCSProfiles\MyServer' --open
.\python310\python.exe -B dashboard.py --profile 'D:\DCSProfiles\MyServer' --port 9090 --open
```

### 自定义刷新时间

刷新时间设置（秒）

编辑专服实际使用的 Saved Games 实例下 Scripts\Hooks\DCSMapTelemetry.lua，在文件顶部修改：
   local SAMPLE_INTERVAL = 1 -- 玩家位置、在线名单、机场、地图标记和武器的采集间隔（秒）
   local AI_REFRESH_INTERVAL = 1 -- AI 单位及静态物体的刷新间隔（秒）
   local WEB_REFRESH_INTERVAL = 1 -- 网页获取地图数据的刷新间隔（秒）

SAMPLE_INTERVAL：玩家位置、在线名单、机场、地图标记和武器的采集间隔。
AI_REFRESH_INTERVAL：AI 飞机、直升机、车辆、列车、舰船及静态物体的刷新间隔。
WEB_REFRESH_INTERVAL：浏览器获取地图数据的间隔，每次请求完成后再等待此时间。
默认均为 1 秒，支持 1 到 300 的整数。保留 local 和变量名，只修改等号后的数字。三个设置可独立调整，例如实时采集 1 秒、AI 刷新 5 秒、网页刷新 2 秒。
AI 只在一次实时采集时检查是否需要刷新，因此实际 AI 刷新间隔不会短于 SAMPLE_INTERVAL，并会在下一次采集时执行。跑道和停机位几何仍缓存 180 秒，不随 AI 间隔每秒重新读取。

修改 SAMPLE_INTERVAL 或 AI_REFRESH_INTERVAL 后，须重启 DCS 专服以重新加载 Hook，并关闭、重新打开地图服务。仅修改 WEB_REFRESH_INTERVAL 时，只需重启地图服务；已打开的浏览器按 Ctrl+F5 加载新脚本。网页、端口设置均从 --profile 所选实例的 Hook 读取。
Lua 会校验上述三个时间，地图启动器也会校验；重复、非整数或超范围的设置会报错。旧版 Hook 没有这些设置时，网页采用 1 秒默认值，但 DCS 采集频率仍以其实际加载的脚本为准。

### 远程查看

地图服务默认采用 IPv4 / IPv6 双栈监听（IPv6 地址 ::，同时接受 IPv4），支持多人同时通过同一个网页链接查看，无需 SSH。每个人的缩放和图层选择相互独立。

• 服务器本机：http://127.0.0.1:9088/
• 同一局域网：其他电脑或手机打开 http://服务器局域网IP:9088/ 。服务器可用 ipconfig 查看当前联网网卡的 IPv4 地址。127.0.0.1 只能用于服务器本机，不是发给其他人的地址。
• 公网：打开 http://服务器公网IP:9088/ 。需放行 Windows 防火墙入站 TCP 9088；云服务器还需放行安全组。服务器在路由器后面时，将外部 TCP 9088 转发到服务器局域网 IP 的 TCP 9088。若没有可入站的公网地址（如运营商 CGNAT），仅修改程序不能建立公网访问，需要向网络服务商申请公网地址或另行配置转发服务。
• IPv6：直接打开 http://[服务器IPv6地址]:9088/ ，地址必须放在英文方括号内。例如文档示例 http://[2001:db8::1234]:9088/（请替换为实际地址）。本机测试可用 http://[::1]:9088/ ，但 ::1 不能发给远程查看者。
• 公网 IPv6 需要服务器和查看者都有可用的 IPv6 网络，链接使用服务器的全局 IPv6 地址，不使用 fe80:: 链路本地地址。服务器和路由器的 IPv6 入站防火墙均需放行实际 TCP 端口；IPv6 一般无需 IPv4 NAT 端口映射。IPv6 地址变化后须更新链接，或使用指向该地址的 AAAA 域名记录。
• 系统未提供 IPv6 双栈支持时，服务退回 IPv4 并在日志提示；此时需先在系统和网卡启用 IPv6 后再重启地图。
• 改过端口时，将链接、防火墙、安全组和路由器转发中的 9088 一并换成实际端口。外部端口也可以不同，访问链接使用外部端口。
• 旧版升级后，先运行关闭地图.cmd，再运行打开地图.cmd，重新加载监听设置，无需重启 DCS。

需要在 Windows 防火墙中放行默认端口时，以管理员身份运行 PowerShell：
   New-NetFirewallRule -Name "DCSMap-Web-9088" -DisplayName "DCS Map Web TCP 9088" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 9088 -Profile Any
若同名规则已经存在，请核对该规则，不要重复创建。

当前为无需登录的查看链接，可访问此地址的人能看到双方实时单位和玩家名单。关闭接口仅允许服务器本机的关闭地图.cmd 调用；远程查看者不能通过关闭接口停止服务。

## 3. 界面行为

| 功能 | 当前规则 |
| --- | --- |
| 顶栏 | 左侧为服务器名称，名称后面两排显示地图对象数量等状态信息和更新时间；工具栏相对页面居中，包含玩家、地图图层、地图对象、底图、缩放、全图及阵营，右侧为当前任务和连接状态。地图区域移除原左上角浮层，页面不再显示地图名。 |
| 玩家 | 在线名单来自网络玩家接口，人数和地图上的在座单位可以不同。玩家有机型时显示在名字后。点击可定位的玩家，保持缩放并把该单位居中。 |
| 玩家驾驶的单位 | 点击地图上的玩家单位时，标签和详情标题显示「玩家名（机型）」。 |
| 舰船 | 各阵营的舰船默认只画图标，近景也隐藏船名。选中才显示船名。舰载起降点与对应舰船合并为一个舰船图标。 |
| 地图图层与阵营 | 图层与阵营是两组筛选。蓝方、红方和中立默认启用，静态物体默认关闭。玩家定位会打开所需图层和阵营。 |
| 地图对象 | 可搜索名称、类型并按类别查看。点击搜索结果可以定位。 |
| 详情 | 展示类型和可用状态。飞机、直升机、车辆、列车、舰船和武器的位置行是「MGRS 坐标 · 速度」，速度用节，缺失时显示「速度 —」。机场、直升机坪、停机位、静态物体和地图标记等固定对象只显示坐标。飞机高度用米。 |
| 更新时间 | 以浏览器的本地时区显示，采用 24 小时制。 |
| 地形和道路 | 在线瓦片由浏览器加载。离线海岸使用包内 `land.geojson`。 |
| 跑道与停机位 | 有实时机场几何数据时，在近景显示。停机坪轮廓按机位分组生成，是示意范围。 |
| 武器 | 武器使用 `web/icons/missile.png` 导弹图标，显示大小为 36 像素并沿用阵营色；在途图标按水平速度方向旋转。近期发射点是短时事件标记。炮弹曳光等缺少独立武器对象的数据无法逐发绘制。 |

## 4. 数据流和代码入口

```text
DCS 任务环境
  ↓ net.dostring_in("server", mapSource)
Saved Games 中的 DCSMapTelemetry.lua
  ↓ 轮换写入该实例 Logs 下的地图与玩家名单快照
dashboard.py
  ↓ GET /api/map 和静态资源
web/map.js 与 web/map.css
```

| 文件 | 维护时从这里开始 |
| --- | --- |
| `DCSMapTelemetry.lua` | `mapSource` 负责任务侧采集，`sample` 调用任务环境，`sampleRoster` 读网络玩家信息，`writeCapture` 写入快照。文件末尾是 DCS 回调。 |
| `dashboard.py` | `configured_web_port` 读端口，`main` 启动 HTTP 服务，`read_snapshot` 和 `player_roster` 解析快照，`dashboard` 组装 API。 |
| `dashboard.py` 任务与坐标 | `resolve_mission`、`latest_mission` 和 `mission_data` 负责预览及任务关联。`georeference` 投影地图坐标，`located` 补地理坐标和回退 MGRS。 |
| `web/map.js` | `poll` 读 API，`mapRecords` 归类并合并舰船，`iconFor` 和 `symbol` 决定图标，`draw` 画标记和标签。 |
| `web/map.js` 详情与定位 | `selectedUnitName` 格式化选中对象标题，`showSelection` 显示详情，`renderPlayers` 联结名单和地图对象，`focusRecord` 移动地图视图。 |
| `web/index.html` 与 `web/map.css` | 页面结构、菜单、图层和详情的样式。 |
| `web/icons`、`web/land.geojson`、`data/airfields.json` | 舰船、单位及生成的导弹图标、离线海岸线，以及任务预览使用的机场静态资料。 |
| `打开地图.cmd`、`关闭地图.cmd` | Windows 后台启动与关闭入口，可传入 `--profile`、`--port`。启动器确认服务就绪后退出，失败时保留错误提示。 |
| `package_dashboard.py` | 负责发布包的构建及维护约定。构建脚本留在维护源码目录。 |
| `使用说明.txt` | 随包的日常操作说明。功能、安装或启动方式发生变化时要一起更新。 |

HTTP 服务通过 `Handler` 提供 `/`、`/api/map`、`/map.js`、`/map.css`、`/land.geojson` 和允许的图标路径。地图资源和 `/api/map` 接受通过服务器 IP 或域名直接访问。`GET /api/control` 仅对来自 127.0.0.1（含双栈的 IPv4 映射地址）且 Host 为 `127.0.0.1:实际端口` 的请求返回本进程的随机关闭令牌及 PID；`POST /api/shutdown` 校验归一化后的来源地址为 127.0.0.1、Host、Origin（如有）和令牌后关闭当前 HTTP 服务，不操作 DCS 进程。关闭脚本使用上述接口，未通过验证的请求不会停止服务。`--background` 以无窗口子进程启动服务并将输出写入临时日志，`--stop` 停止所选端口。`configured_refresh_intervals` 在服务启动时读取所选实例 Hook 中三项间隔，`/api/map` 的 `refreshInterval` 将网页刷新秒数传给前端；地图与名单时效阈值为 `max(20, SAMPLE_INTERVAL × 3)` 秒。后台启动与关闭要求固定端口，`--port 0` 仅供前台验收。页面和脚本从磁盘按请求读取。HTTP 接口以 UTF-8 回传 JSON，已打开的浏览器标签页继续运行已加载的脚本，刷新后才加载磁盘上的新版。

## 5. 遥测字段与时效

### 回调、缓存和写入

- 正常运行中，`onSimulationFrame` 默认按 1 秒间隔采样，由 `SAMPLE_INTERVAL` 配置。玩家加入、离开和换位会触发名单刷新。暂停、恢复和任务加载边界也有专门的回调。Hook 初始化、每次采集及任务加载结束均读取 DCS.getPause()；暂停/恢复回调也更新本地暂停标志并立即采样。正常地图快照正文写入独立 PAUSED 或 RUNNING 行，明确表示暂停或运行状态；停止和加载标记不附带这两种状态。成功加载增强 Hook 后，dcs.log 会写入 `Loaded telemetry pause-state-v2`，便于区分磁盘新版与进程实际已加载版本。
- AI 单位和静态物体的行数据默认每 1 秒刷新，由 `AI_REFRESH_INTERVAL` 配置，在下一次采集时检查并执行。机场位置和阵营随每轮快照采样。跑道和停车位几何缓存 180 秒，起降点 ID 集合变更可提前刷新。
- 舰船、飞机、车辆等组内单位在采样时检查 `isExist()` 与 `isActive()`。来自 DCS 的数字字符串 ID 先用 `tonumber` 归一化。舰载起降点还检查其对应的舰船单位，能排除起降点列表中的未激活舰船。
- 武器由 `S_EVENT_SHOT` 添加，存储最多 320 条，在途记录最多保留 240 秒。武器已离开游戏世界且仍在发射后 12 秒内时，可以展示近期发射点。
- 快照先写入 `.tmp` 并加上 `DONE`。部分 DCS 文件接口正常执行时返回 `nil`，当未给出明确错误时，回读临时文件并逐字节核对，校验通过后才改名发布。两个正式槽位交替使用。

### 地图快照

文件是 `Logs\DCSMapSnapshotV2.1` 和 `.2`。当前内容格式为 `DCSMAP3`，文件名中的 `V2` 保留。读取器还兼容旧前缀 `DCSMapSnapshot.` 与 `DCSMAP1`、`DCSMAP2` 内容。字段以制表符分隔。

```text
表头  DCSMAP3  Unix秒时间  任务路径  地形
对象  kind     id         side      x  z  name  type  alt  air  heading  speed  mgrs
跑道  R        机场ID      x  z  x2  z2  width  name
机位  K        机场ID      x  z  机位号  机位类型
结束  DONE
```

上述空格只是便于阅读。名称、路径等文本字段对百分号、制表符和换行进行编码，Python 用 `unquote` 解码。对象类别如下。

| kind | 含义 |
| --- | --- |
| A、P | 起降点、玩家驾驶的单位 |
| F、H | 固定翼和直升机 |
| G、S、T | 地面车辆、舰船、列车 |
| O、M、W | 静态物体、地图标记、武器 |
| R、K | 跑道、机位，使用独立字段格式 |

`side` 中 0 为中立、1 为红方、2 为蓝方。 `x`、`z` 和高度 `alt` 使用米，`heading` 使用度，`speed` 是由 DCS 速度向量计算的 m/s。前端将实测速值乘以 `3600 / 1852`，再四舍五入为节。MGRS 优先使用 DCS 返回的坐标，旧快照和任务预览在已有投影的地形上使用回退换算。已配置的投影覆盖高加索、叙利亚、波斯湾和马里亚纳群岛。

### 玩家名单快照

`Logs\DCSMapRoster.1` 和 `.2` 是网络玩家名单。当前表头为 `DCSROSTER2`、Unix 秒时间、序号及状态，后续每行包含玩家姓名、机型和可选单位 ID，最后一行是 `DONE`。读取器也接受只有姓名与机型两列的 `DCSROSTER1`。网络列表的有效空数组表示当前无人，`null` 表示暂无可用名单。前端优先按玩家名称匹配地图上的 P 类单位，再用名单中的单位 ID 尝试定位。

### 网页状态与 API

- `live` 为真时使用有效实时快照。通常采样时间须在 `max(20, SAMPLE_INTERVAL × 3)` 秒内；若快照带 PAUSED 且确认同一实例的 DCS 进程仍运行，则可继续保留暂停的地图和 ONLINE 玩家名单，`LOADING` 和 `STOPPED` 快照会退回预览。快照时间超前 10 秒以上时会被排除。
- `timestamp` 是网页收到的快照时间。状态优先级依次为：确认进程未运行时「服务器未开启」；有效 PAUSED 数据时「服务器已暂停」；LOADING 时「任务加载中」；正常 live 时「实时连接」；仅任务停止时「任务预览」；旧快照失效时「遥测离线」；其余为「任务预览」。
- `/api/map` 新增 `serverRunning`（布尔或 null）、`paused`、`loading`、`missionStopped`，以及 `pauseSource`（snapshot、log 或 null）。Windows 通过只读 PowerShell/CIM 查询 DCS.exe 和 DCS_server.exe，按 -w 参数或安装目录 dcs_variant.txt 解析 Saved Games 实例；检测结果使用线程锁缓存 5 秒，超时或权限不足返回未知，不公开进程命令行。只有明确检测为未运行才显示「服务器未开启」；若检测不可用，则按快照回退显示状态。旧 Hook 快照没有明确 PAUSED/RUNNING 标记时，`log_pause_state` 从本实例 dcs.log 的 ASYNCNET 记录兼容识别 simulation paused / state=ssPaused 与 simulation starting / simulation started / state=ssRunning；加载或停止任务时清除该日志状态。日志读取受线程锁保护并按文件签名缓存，首次最多读取末尾 2 MB，追加时只读取新增区段及少量重叠内容，日志轮换、截断或新会话会清除旧状态。明确的快照状态优先于日志，因此恢复运行后不会被历史暂停记录覆盖。
- `expanded` 表示实时快照为较新的 DCSMAP2 或 DCSMAP3。 `airbasesFromMission` 为真时，起降点使用任务预览补充数据。
- `playersUnavailable`、`unitsUnavailable`、`airbasesUnavailable` 分别指向独立的采集异常。状态为实时也可能同时存在部分数据不可用。
- 快照读取设有大小上限，地图文件为 2,000,000 字节，玩家名单为 256,000 字节。排查大任务时同时查看大小、表头、时间及末尾标记。

任务预览从 `.miz` 压缩任务文件读取任务与机场仓库数据，解析任务开局激活的单位。延迟激活、定时启动和供玩家选择的槽位不会成为开局 AI 单位图标。网页使用实例的 `Config\serverSettings.lua` 读取服务器名称。

## 6. 排障流程

先区分网页服务问题、采集问题和浏览器展示问题，再调整对应的进程。以下命令均针对默认地址和本机实例，定制部署时换成实际值。

### 网页拒绝连接或显示旧版本

```powershell
netstat -ano -p tcp | Select-String ':9088\s.*LISTENING'
$response = Invoke-WebRequest -Uri 'http://127.0.0.1:9088/' -TimeoutSec 4
$response.StatusCode
```

找不到监听时，从发布目录启动地图服务。地图页面允许服务器 IP 或域名访问；若远程页面仍返回 403，检查是否仍运行旧版只允许本机 Host 的服务，关闭旧服务并重新启动。关闭接口的远程请求返回 403 是正常限制。

机器上可能有源码副本和 发布目录副本。双击脚本发现同端口已有地图时，会复用原来的进程。确认监听进程的可执行路径，再核对实际返回的脚本是否等于 发布目录版本。下面的检查会将 HTTP 响应写入临时文件，仅用于比对。

```powershell
$servedScript = Join-Path ([System.IO.Path]::GetTempPath()) 'dcsmap-served-map.js'
Invoke-WebRequest -Uri 'http://127.0.0.1:9088/map.js' -OutFile $servedScript
Get-FileHash -LiteralPath $servedScript,'D:\DCSMap-release\web\map.js'
```

哈希一致而旧标签页仍显示旧界面时，刷新页面。哈希不一致时，同时检查运行中的网页目录和发布副本是否都已更新。

### 任务预览、遥测离线或缺少实时数据

```powershell
$profile = Join-Path $env:USERPROFILE 'Saved Games\DCS.dcs_serverrelease'
$logs = Join-Path $profile 'Logs'
Get-ChildItem -LiteralPath $logs -File |
    Where-Object Name -Match '^DCSMap(SnapshotV2|Roster)\.[12]$' |
    Select-Object Name,Length,LastWriteTime
Get-ChildItem -LiteralPath $logs -File -Filter 'DCSMapSnapshotV2.*' |
    Where-Object Name -Match '\.[12]$' |
    ForEach-Object {
        [pscustomobject]@{
            Name = $_.Name
            Header = Get-Content -LiteralPath $_.FullName -TotalCount 1
            Tail = Get-Content -LiteralPath $_.FullName -Tail 1
        }
    }
Select-String -LiteralPath (Join-Path $logs 'dcs.log') -Pattern 'DCSMapTelemetry|loadMission Done' |
    Select-Object -Last 15
$map = Invoke-RestMethod -Uri 'http://127.0.0.1:9088/api/map' -TimeoutSec 5
$map | Select-Object live,expanded,terrain,timestamp,airbasesFromMission,playersUnavailable,unitsUnavailable
```

1. 核对 DCS 正在运行且任务已载入。`dcs.log` 应有 Hook 加载记录。
2. 同时检查地图和名单文件。两个正式槽位持续更新才表示发布链路健康。只有临时文件短暂出现、正式文件始终缺失时，排查 `writeCapture` 返回值、回读与改名。
3. 核对 Python 读取的 `--profile` 与 DCS 正在写入的实例。检查时间差、文件末尾的 `DONE` 和快照格式。
4. 若仅某类对象缺失，先看 `/api/map` 是否有同类记录，再查浏览器图层和阵营筛选。舰船激活判断由 Hook 负责。舰船图标与舰载起降点合并在 `mapRecords`，标签是否出现由 `draw` 控制。
5. 名单有玩家而地图没有位置时，确认是否已进入可用单位。MGRS 可显示而速度为「—」时，检查当前快照有没有 `speed`，以及是否已重启 DCS 加载新版采集脚本。

### 已踩过的回归

| 现象 | 修复点 |
| --- | --- |
| 专服在运行，网页长期停在任务预览，日志只报 `nil` | 某些 DCS 文件操作返回 `nil` 但内容完整。保留文件回读校验再发布的处理。 |
| 机场可见，所有飞机、直升机、车辆和舰船为 0 | DCS 可以返回数字字符串 ID。采集后统一转换 ID，并处理组表中可能存在的非连续索引。 |
| 未激活的舰船还是出现在海上 | 检查舰载起降点单独进入的路径，采集时应核对对应实际舰船的存在和激活状态。 |
| 舰船显示为机场图标、重叠图标或默认船名 | `mapRecords` 合并舰载起降点，`draw` 按 `ship` 图层控制标签。当前默认隐藏全部船名。 |
| 发射中的武器箭头总朝上 | 任务环境采集速度向量，Python 校正投影方向，浏览器对在途武器应用旋转。 |
| 修改速度单位后旧网页仍显示 km/h | 检查实际服务的 `/map.js`，同步 发布目录，再刷新已打开页面。遥测继续使用 m/s，单位转换在显示端。 |
| 用 发布目录脚本启动仍打开旧页面 | 同端口已有地图进程时，启动器会直接打开当前服务。先确认服务来源，再决定是否重启地图服务。 |

## 7. 开发、发布与回滚

### 变更前确认责任层

- 对象缺失、字段缺失、激活状态或武器速度先查 Lua 与原始快照。
- 预览、端口、读取兼容性、数据单位或坐标投影先查 Python。
- 可见性、图标、船名、玩家点击与详情格式先查前端。
- 新增或修改遥测字段时，核对 Lua 写入、Python 解析、浏览器使用，并保留旧快照兼容。DCS 和网页服务可以在不同时间升级。

### 构建并同步到发布目录

1. 在维护源码目录修改功能和相关说明。正式发布前可另建一个临时目录，通过 `--destination` 先打包验证。
2. 在维护目录运行下列命令。`package_dashboard.py` 按清单收集应用文件和图标，校验源目录 `runtime` 中的官方 Python 免安装 ZIP，展开运行环境，并重新生成 `DCSMap.zip`。
3. 验证 发布目录文件和 ZIP 内同名文件一致。若工具的外部目录审批中断，先保留并校验已构建的发布包，随后用正常审批流程重试 发布目录同步。
4. Lua 采集代码有变更时，备份并更新 Saved Games 中实际使用的 Hook，同时保留该实例自定义的 `WEB_PORT`。完成后按第二节对应的生效方式处理。
5. 日常说明里的功能或使用方法有变化时同步维护 `使用说明.txt`，架构、启动方式或发布约定变化时同步维护本手册。

```powershell
Set-Location -LiteralPath 'D:\DCSMap-source'
python -B package_dashboard.py
```

发布包包含入口、程序、网页资源、离线数据、Hook、说明与 Python 运行环境。构建工具和历史诊断脚本在源码目录维护。备份、DCS 任务和日志、玩家快照、专服设置等实例数据在 Saved Games 中独立保管。

### 发布后的验收

| 验收项 | 完成标准 |
| --- | --- |
| 打包完整性 | ZIP 可解压并通过完整性校验，里面的文件逐字节对应发布目录。 |
| 直接远程查看 | 服务双栈监听 ::（兼容 IPv4），局域网 IP 和域名 Host 请求可取得页面及 API；并发查看可用；远程请求即便伪造本机 Host 也不能读取关闭令牌或执行关闭。 |
| 后台启停 | 启动 CMD 成功后窗口退出，地图继续可用；重复打开复用当前服务；关闭 CMD 可停止服务。不同端口实例互不影响。 |
| 刷新间隔 | 三项默认均为 1 秒；自定义采集、AI 和网页间隔分别生效；无效配置会报错，慢采集时快照和名单不会在两次正常采集之间被误判为离线。 |
| IPv6 | IPv6 ::1 与 IPv4 127.0.0.1 均可读取页面、资源及 API；IPv4 关闭脚本仍可工作，远程 IPv6 不能取得控制令牌。 |
| 便携启动 | 用发布包自带的 `python310\python.exe` 从解压目录启动。首页、`/map.js`、`/map.css`、`/api/map`、海岸线与一个舰船图标均可取得。 |
| 暂停识别兼容 | 当前进程加载旧 Hook 时可从 dcs.log 识别暂停/恢复；新 Hook 每轮读取实际暂停值，即使漏掉回调也会更新；RUNNING 明确清除暂停状态，日志轮换后不沿用旧状态。 |
| 暂停与未开启 | 工具栏居中；暂停快照显示「服务器已暂停」，恢复后实时连接；对应进程关闭后显示「服务器未开启」并保留任务预览；其他实例仍运行不应误判本实例在线，检测失败不应假报未开启。 |
| 实时状态 | 专服载入任务后，`live=true`，`timestamp` 随快照更新，机场、单位和阵营分布可信。 |
| 舰船 | 总览和近景都默认隐藏船名，点击可查看。舰载起降点只有对应舰船的一个图标。 |
| 玩家 | 点击已驾驶单位的玩家可居中定位。点选玩家标记，地图标签和详情标题都显示玩家名与机型。 |
| 详情与武器 | 固定对象只显示 MGRS，不显示速度。可移动对象在 MGRS 后显示节，当前静止时可显示 0 节，未采集速度时显示「—」。在途导弹图标随飞行方向变化，新增图片可通过 `/icons/missile.png` 取得。 |
| 可回退状态 | 专服停止后页面能进入预览或离线提示。网页资源更新后，当前服务所返回的文件哈希正确。 |

维护电脑具备 Node.js 时，可以用 `node --check web/map.js` 做 JavaScript 语法检查。Python 可以在隔离目录用 `--port 0` 启动，验证资源与 API，避免占用正式端口。真实玩家和在途武器的行为需要有对应对象时验证。

### 回滚步骤

1. 先记录新旧包、Hook 路径、端口以及当前网页进程的运行位置。保留故障日志和快照供复查。
2. 若只修改了网页资源，将该发布版本的对应文件恢复到实际运行目录，刷新浏览器。
3. 若 Python 与 Lua 字段一起变更，优先恢复已配套验证的网页与 Hook，并核对现有端口。`dashboard.py` 变更后重启网页服务，Hook 变更后重启 DCS 加载。
4. 同步维护源码和发布包。否则，下次发布会再次把新版本覆盖到发布目录。
5. 回滚后重新检查首页、`/api/map`、两类快照更新时间，以及与本次故障相关的交互行为。

## 8. 维护边界

地图用于查看 DCS 任务状态。地图对象来自发布时的任务及实时采集条件。联网瓦片、DCS 服务器和 Python 网页服务各有独立故障表现，排障时按上游数据流定位。

在线底图由 OpenStreetMap 与 OpenTopoMap 提供，离线海岸线来自 Natural Earth，预览机场和投影参数参考 pydcs。发布前保留网页的底图归属显示与 Python 包中的授权文件。第三方来源记录见 `THIRD_PARTY_NOTICES.txt`，图标指纹、机场和投影对照见 `THIRD_PARTY_AUDIT.json`；`licenses/` 中保留 pydcs 的 LGPL 和所引用的 GPL 文本。2026-11-21 核对发现 29 张图标与 DCS Russian 素材逐字节一致，来源和文件指纹保留在核查清单中。原创部分尚未选定项目许可证；个人路径及实际运行记录已从公开文件清理，Natural Earth 原始转换记录仍待补充。本次比对 pydcs 的提交是核查基线，不代表找回了最初导入提交。

公开发布前按 docs/PRIVACY.md 检查文件和 ZIP。构建默认输出到源码目录旁的 DCSMap-release，可用 --destination 指定源码外目录。实际部署信息、日志、备份和凭据独立保管，不提交到仓库。


## 服务器聊天

顶部「聊天」展开地图左侧垂直居中的聊天面板，显示最近 200 条，含时间、玩家名、频道及可用的接收方信息；支持自动滚动和未读提示。公开、阵营和私聊均可被所有网页查看者看到，按「公开」「阵营 · 红方/蓝方」「私聊 · 收件人」标注；无法识别的频道或阵营明确显示未知。记录从新版 Hook 加载后开始，重启 DCS 清空本轮记录，不追溯旧聊天。

任何能访问地图的访客均可选择发送公开、阵营或私聊消息，无需登录。游戏中按接收者的 DCS 客户端语言标注：中文为 `[网页消息]`，其他语言或无法识别时为 `[Web Message]`；正文保持原文，与网页语言无关。公开发送给所有人；阵营选择红方或蓝方，仅投递给该阵营当前在线玩家；私聊选择在线收件人。单条 1～200 字，不允许换行和控制字符；同一来源 IP 的发送间隔跟随所选实例 Hook 的 SAMPLE_INTERVAL（默认 1 秒，范围 1～300 秒；修改后重启网页地图），服务全局每秒最多接受一条，待发队列最多 20 条。提交后等待 Hook 确认；「已交给 DCS 发送」表示 DCS 发消息接口已接受，不是每个玩家的送达回执。15 秒未处理的消息过期，不自动重发。服务器、Hook 未就绪时禁止发送，旧 Hook 须更新并重启 DCS。

聊天快照和短期待发文本位于所选实例 Logs 的 DCSMapChat.* 与 DCSMapChatSend.*，不得随源码或运行包公开上传。发送正文只作为文本解析，不执行为 Lua；同源校验与独立聊天令牌阻止其他网页跨站发送，任何地图访客仍可正常发送。关闭服务接口权限不变。


图标对照：随包的「地图图标对照.png」使用当前网页实际图标及配色，分别展示飞机、直升机、舰船、车辆、列车、机场、导弹、标记和静态物体。示例机型、舰种及车辆类别可能采用不同图标。


聊天发送更新：Windows 待发文件固定使用 LF，新 Hook 同时兼容 LF/CRLF，格式错误不再误报过期。公开消息可兼容旧聊天 Hook；阵营和私聊需重启 DCS 加载 chat-v2。私聊使用当前连接标识，收件人离线、重连或 ID 被复用时拒绝旧请求；阵营无人在线时明确提示，不会转为公开广播。阵营消息逐个投递给当前在线成员，不包含稍后加入的玩家。


## 网页语言与聊天阵营识别

顶部「阵营」后提供「中文 / English」开关。切换即时更新工具栏、菜单、状态、详情、聊天控件及提示；浏览器在本地保存语言选择（dcsmap.language），不同查看者互不影响。切换保留地图视角、图层筛选、聊天草稿和所选收件人。玩家名、服务器名、任务名、对象名和聊天正文保留原文；游戏内网页消息前缀由接收者的 DCS 客户端语言决定；网页聊天记录保留统一的 [网页消息] 标注。浏览器禁止本地存储时仍可切换，只是不保留到下次打开。

聊天面板分别显示红方、蓝方及观战/未分配人数，阵营下拉显示可投递人数。没有成员的阵营不允许提交，不会自动改为公开。在线不等于已加入某个阵营；观战/未分配不计入红蓝阵营。Hook 优先通过 net.get_slot 核对即时阵营，再兼容直接 side 属性和数字/文字阵营值；已占用的数字机位可通过 DCS 单位阵营补充核对。不根据聊天文字或历史所属阵营推断当前阵营。新版加载标记为 chat-v4；阵营识别和按 DCS 客户端语言添加前缀均须重启 DCS；网页界面语言切换只需刷新网页。

维护入口：web/i18n.js 保存英文词典、静态文案绑定及语言变化通知；map.js 与 chat.js 在语言变化时重新显示当前数据，不重新加载任务或重发消息。新增界面文案需同时更新词典，避免对玩家或任务内容执行全局替换。


当前发布版本 / Release version：V.1.1.0。中英双语更新记录见 CHANGELOG.md，版本文件为 VERSION。升级后更新实际实例 Hook 并重启 DCS，地图服务重新启动后浏览器 Ctrl+F5。


## 远程加载优化

网页与地图/聊天 JSON 支持 gzip，浏览器支持时自动压缩传输；不支持时使用原始格式。HTTP 连接可复用，空闲连接 15 秒关闭。首页自动为 CSS/JS 带上内容指纹，更新文件后浏览器使用新地址；静态文件有 ETag 校验，未变时返回 304，带有效指纹的资源可长期缓存。地图和聊天数据始终使用 no-store，关闭令牌不压缩、不缓存。

多人同时请求地图时，后端共享最多 200 毫秒的已编码响应；检测到快照、名单或 dcs.log 更新时立即失效，不改变 Hook 或网页刷新间隔。图标提供像素完全相同的无损 WebP，支持的浏览器自动使用，其他浏览器仍使用 PNG；Python 运行时不需要图像处理依赖。

底图会提前建立到现有瓦片服务的连接，优先加载当前画面中心；地形瓦片超过 5 秒未载入时尝试对应道路瓦片。移出视野的请求与回退计时会清理，不批量预取或离线下载。浏览器记住「地形 / 道路 / 离线海岸」选择（dcsmap.basemap）；外部底图线路较慢时可选「道路」或不依赖瓦片服务的「离线海岸」。速度仍取决于服务器上行、访问者网络及瓦片服务。

更新后重启地图网页服务并刷新浏览器即可，本次优化无需重启 DCS。地图控制和聊天权限保持原有规则。新增后端辅助模块为 map_transport.py，新增无损图片为 web/icons/missile.webp；打包时均保留。
