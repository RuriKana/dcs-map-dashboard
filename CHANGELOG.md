# 更新记录 / Changelog

## v1.2.1 — 2026-11-29

- 中文：网页服务在后台检查 DCS 进程状态。地图和聊天接口读取缓存，避免 Windows 状态查询超时造成周期性停顿及录制采集间断。
- English: DCS process checks now run in the background. Map and chat requests use cached status so Windows query timeouts do not stall live updates or recording.

- 中文：「信息 → 其他」新增陆地机场和停机坪名称开关。默认显示名称，可分别关闭，图标及详情独立保留。新导出的独立回放也支持这两个开关。
- English: Info → Other adds separate land airfield and helipad name toggles. Names are enabled by default, with independent icons and details. Newly exported standalone replays support both toggles.

- 中文：服务器名称旁分两行显示在线玩家与在座玩家机、地图对象与起降点。更新时间移至右上角「当前任务」左侧。
- English: The server header shows online players and occupied aircraft on the first row, then map objects and airfields on the second. The update time appears beside Current mission.

- 中文：取消聊天和事件面板的 200 条显示与采集上限。聊天保留本次 DCS 运行期间的记录，事件保留当前任务的记录。回放可查看截至当前位置的全部已保存记录。
- English: Removed the 200-row cap in chat and events. Chat history covers the current DCS session. Event history covers the current mission. Replays show all saved records up to the current position.

## v1.2.0 — 2026-11-29

- 中文：实时地图默认使用「Olympus源」，也可选「离线海岸」。原地形、道路底图作为旧回放兼容图源。
- English: The live map defaults to the Olympus source and offers Offline coast. Terrain and road sources remain available for older replays.

- 中文：「信息 → 图标」分别控制陆地机场和陆地直升机坪／FARP。有飞行甲板的舰船由「舰船」图层控制。
- English: Info → Icons has separate controls for land airfields and land-based helipads or FARPs. Ships with flight decks follow the Ships layer.

- 中文：按任务单位 ID 与运行时对象 ID 匹配日志和原始击杀，修复部分击杀重复显示。地图对象列表的飞机高度随详情切换单位。
- English: Matched mission and runtime object IDs to prevent duplicate ground kills. Aircraft altitude in the map objects list follows the detail unit setting.

- 中文：补记地面击杀时用当前任务的单位 ID 查找双方名称。
- English: Resolved unit names for recovered ground kills using active mission unit IDs.

- 中文：聊天面板的「事件」页加入死亡、跳伞、坠毁和五类筛选，并以专服日志补记能明确配对的地面击杀。
- English: Added death, ejection and crash rows plus five event filters. Recover missing ground kills when server log evidence can be matched.

- 中文：聊天面板新增「命中和击杀」标签，可按事件类型和阵营颜色查看当前任务战斗记录，并可随地图录制回放。
- English: Added a Hits and Kills tab to the chat panel with event and coalition colors, current-mission events and local replay support.

- 中文：地图图层新增「靶眼」，以 DCS 原版图标显示红蓝双方参考点，支持阵营筛选、详情定位和本地回放。
- English: Added the Bullseye layer with native DCS coalition icons, coalition filtering, object details and local replay support.

- 中文：AI 单位和静态物体改为跟随 SAMPLE_INTERVAL 采集，网页刷新仍由 WEB_REFRESH_INTERVAL 单独控制。
- English: AI units and static objects now use SAMPLE_INTERVAL. WEB_REFRESH_INTERVAL still controls browser polling independently.

- 中文：修复实际任务脚本标烟采集，补读任务预置烟雾，排除损毁单位燃烧烟；删除全部航路点与客户端回传功能，更新两张图标表；舰船、车辆、武器详情增加可切换单位的海拔高度。
- English: Fixed real mission-script smoke collection and seeded mission-editor effects, excluding destroyed-unit fires. Removed waypoints and client route transport, rebuilt both icon sheets, and added switchable altitude measurements to ship, vehicle and weapon details.

- 中文：地图武器文字不再追加「（在途武器）」，详情保留状态；玩家/地图对象/信息子分类每次打开默认收起，页面内保留手动状态。
- English: Removed the in-flight suffix from weapon map labels while retaining detail status; subgroups start closed and retain manual state within the page.

- 中文：新增动物、烟雾地图图层，武器分类统一命名；玩家/地图对象/信息提供默认收起的子分类。
- English: Added Animals and Smoke layers, unified Weapons naming and collapsible Player/Object/Info subgroups that start closed.

- 中文：DCS 原版底图采用当前缩放级别的「可见区域＋四周两圈相邻瓦片」加载，先加载视野内，再预加载邻近；失败和 5 秒超时会自动退避重试，最长间隔 200 秒，离开范围取消；拖动或缩放后按新范围重算，取消离开保留范围的图片，复用浏览器缓存。保持浏览器直连图源，地图服务器不下载或存储底图；录制保留已加载邻近瓦片，仍受本地容量限制和 60 并发控制。离线回放不自动联网预取屏幕外区域，缺失的可见区域仍按原规则联网补图。地形/道路等其他图源维持仅当前视野请求。
- English: The DCS basemap loads the current viewport plus two rings of adjacent tiles at the same zoom, prioritising the viewport. Failures and 5-second timeouts retry with a maximum backoff of 200 seconds; obsolete retries are cancelled. Pan/zoom recomputes bounds, disposes images outside the retained range and reuses browser caching. Tiles still come directly from the provider; the map server does not fetch/store them. Recording retains loaded neighbour tiles within existing local capacity and 60-download limits. Replay does not prefetch unseen regions; missing visible tiles retain online fallback. Other terrain/street providers remain viewport-only.

- 中文：修复在途武器提前消失：取消 240 秒飞行时限和 320 条循环覆盖，按 DCS 对象状态持续跟踪；发射/读取异常宽限改用仿真时间，暂停不会耗尽宽限。临时读取异常恢复后继续更新，明确存活但位置不可读时只显示最近位置并标明暂未更新，不外推飞行；对象消失或无法确认存在且持续读取失败时清理。保留原有 12 秒近期发射点、24 px 武器图标与本地录制。图标对照标题去掉「（保留现有图标）」。新 Hook weapons-v2 需重启 DCS 加载。
- English: Fixed premature weapon disappearance: removed the 240-second flight TTL and 320-shot circular overwrite; follow DCS object validity instead. Launch/error grace uses simulation time so pauses do not consume it. Recover from transient reads; known-live but unreadable weapons show a labelled, frozen last-known position without extrapolation. Clean up confirmed-gone objects or persistently unreadable objects with unknown validity. Retained 12-second recent-launch markers, 24 px icons and local recording. Removed the parenthetical note from the icon-reference heading. Restart DCS to load weapons-v2.

- 中文：新增独立「货箱」地图图层和对象分类，默认显示并可单独筛选；依据 DCS Cargos/Cargo 定义补充 24 个货箱型号，直接使用原生 mapclasskey P0091000352，保留货物自身原生分类键。新 Hook 在 SAMPLE_INTERVAL 周期合并静态列表与 CARGO 类别查询，去重采集吊运/动态货箱，不把货船、运输机或普通装饰集装箱误归类。兼容旧 O 类快照和离线回放；货箱详情不显示速度。素材预览保留原 Russian 图库并补齐发布使用的 Common 原图并更名为 DCS 图标素材预览.png；修正 P91000068 红方底部细线的着色，保留武器 24 px 和标记。
- English: Added an independent Cargo map layer and object category, enabled by default. Added 24 checked DCS Cargos/Cargo types using native P0091000352 and retaining authoritative per-object native keys. At SAMPLE_INTERVAL the Hook merges static listings with CARGO-only queries, deduplicates sling/dynamic cargo, and keeps ships, aircraft and decorative containers in their own classes. Legacy O snapshots and offline replays remain compatible; cargo details omit speed. Rebuilt the raw Russian/Common asset sheet as DCS 图标素材预览.png. Fixed P91000068 red deck stripes while retaining 24 px weapons and marks.

- 中文：全量图标核查：865 个型号、198 个分类与 DCS 参考对应，当前活动单位无错配；修复红方原生图标灰色文字/内线被染平，导航台暗色线条在深色地图上不可辨，以及原生分类合图未按 rect 裁切的问题。保留武器现有着色、24 px 尺寸和标记圆点；修正舰载起降点被误报为未知型号。更新图标对照与离线播放器。
- English: Full icon audit: checked 865 type references and 198 native classes, with no mismatch in current active units. Fixed red native glyph/line detail, dark radio-beacon contrast and classifier sprite-sheet rectangles. Retained weapon tint and 24 px size plus mark circles; fixed false unresolved carrier-airbase types. Updated the reference sheet and standalone viewer.

- 中文：地图上的武器图标由 36 × 36 px 缩小为 24 × 24 px（原尺寸的三分之二）；新导出的离线回放同步使用该尺寸。
- English: Reduced map weapon icons from 36 × 36 px to 24 × 24 px (two thirds of the previous size), also used by newly exported standalone replays.

- 中文：修复红方机场图标：保留各类机场的白色跑道、圆环，以及 FARP 的 T 符号；地图、列表、图标对照和新导出的离线回放使用一致的专用着色。其他单位、武器和标记的图标不变。
- English: Fixed red airfield tinting to retain white runway/ring detail and the FARP T glyph consistently in map markers, list icons, the reference sheet and newly exported standalone replays. Other unit, weapon and mark icons are unchanged.

- 中文：海陆空单位切换为 DCS 原生 mapclasskey 图标，更新完整对照图；新增 DCS 启动、任务重启、网页服务/页面启动与新增单位的分类核查和未识别记录；旧快照及离线回放兼容原生图标。武器和标记图标不变。
- English: native DCS mapclasskey icons and updated reference sheet for all unit domains; classification audits on DCS start, mission restart, web/page start and new types, with unresolved reporting and legacy/offline replay support. Weapon and mark icons retained.

- 中文：地面图标拆分为装甲车 P91000037、火箭弹车/火炮 P91000002、坦克 P91000001；同步已知型号、旧 armor 回退、Hook 和图标对照，其余类别不变。
- English: split armoured vehicles (P91000037), rocket/tube artillery (P91000002) and tanks (P91000001), including known types, legacy armor fallbacks, Hook and icon reference; other categories unchanged.

- 中文：补充 Gepard 高炮与 HQ-7_STR_SP 独立雷达分类，型号表共 139 项；型号回退兼容下划线和 STR。补充完整目录升级、重启网页进程及浏览器直连图源的说明。
- English: added Gepard AAA and HQ-7_STR_SP radar mappings (139 checked types); normalised underscore/STR fallbacks and documented full-directory upgrades, web-process restarts and direct browser tile access.

- 中文：修正 Tor M2、Pantsir、Osa、C-RAM 等带雷达的防空单位被误判为雷达的问题，依据 DCS 武器属性调整优先级；核对并嵌入 137 个车型分类，刷新即可纠正旧遥测/回放的已知错误角色。独立雷达、指挥、导弹发射车继续区分。
- English: fixed radar-equipped SAM/AAA vehicles including Tor M2, Pantsir, Osa and C-RAM being classified as radars. Corrected DCS weapon-attribute precedence and embedded 137 checked vehicle roles to repair stale live/replay metadata on refresh, retaining separate radar/command/launcher roles.

- 中文：瓦片并发 60，收紧高加索全图并限制缩放/平移边界；修正 ELNYA、HandyWind、Blitz 等型号分类，保留 Buk 发射车图标；信息其他新增机场图标开关；新版 Hook 输出 DCS 经纬度用于机场、机位、跑道及地图对象，跑道宽度补偿投影比例，停机坪用贴合机位的凸包；补充标记面板创建者回退；图标对照恢复机场细节与任务图层并移除底部参数说明。旧遥测和回放保持兼容。
- English: 60 tile downloads; tighter Caucasus overview with bounded zoom/pan; corrected ELNYA, HandyWind and Blitz classes while retaining the Buk launcher icon; Airfield image option in Info / Other; authoritative DCS latitude/longitude for airfields, parking, runways and objects, scale-correct runway widths and anchored apron hulls; panel-based creator fallback; restored airport/mission legend details and removed its operational footer. Legacy telemetry and replays remain compatible.

- 中文：默认 DCS 底图；瓦片并发 48；录制增加本地停止、保留记录稍后保存；替换 26 类图标并统一红方颜色，标记改为圆点；创建时采集标记者姓名并保留标记文字，全图与点选可见；全图按当前战区范围取景；信息菜单最后新增「其他 → 标记」，图层项改为「标记」。旧快照与旧回放保持兼容。标记姓名和属性分类需更新 Hook 并重启 DCS。
- English: default DCS basemap; 48 concurrent tile downloads; local Stop retains the recording for later export; 26 role icons and unified red colour; circular marks, creator-name capture and text labels visible in Overview/selection; theatre-based overview; Other / Marks last in Info and a renamed Marks layer. Legacy snapshots/replays remain compatible. Creator names and attribute classification require the updated Hook and a DCS restart.

- 中文：修复正式 HTTP 服务的 CSP 遗漏 Olympus 图源，导致 DCS 原版底图被浏览器拦截、只剩离线海岸的问题；同步允许本地图片和 Blob Worker，恢复录制和网页内回放。保持外域、内联脚本、对象与嵌入限制，并用真实 Python 服务的响应头验证全图显示、Worker、瓦片保存和回放。
- English: fixed the production HTTP CSP missing the Olympus provider, which blocked DCS original tiles and left only Offline coast. Allowed local image data and Blob Workers for recording/in-page replay while retaining domain, inline-script, object and framing restrictions. Verified full overview, Worker capture, saved images and replay under the real Python handler and headers.

- 中文：本地录制保存底图时的并发下载数从 4 提高至 16，减少当前视野瓦片的排队等待；仍按视野加载并保留容量、超时及缺图回退。
- English: increased browser-local recording tile downloads from 4 to 16 concurrent requests, reducing visible-tile queueing while retaining viewport-only loading, capacity/time limits and missing-tile fallback.

- 中文：新增 DCS Olympus 原版底图按视野加载；本地录制同时保存已浏览 PNG 瓦片和公开/阵营/私聊/网页聊天，嵌入同一 HTML。回放优先读取内嵌图片，缺图联网补载，失败回退离线海岸；聊天随时间轴只读显示并支持筛选。新增容量/失败提示、Worker 聊天接管、格式 v2 和 v1 导入兼容；排除聊天令牌，不新增服务器录制、存储或上传。已验证真实图源 CORS 保存、断网独立回放、聊天时间轴/筛选/只读、凭据排除、旧文件及非法资产校验。
- English: added on-demand DCS Olympus basemaps and browser-local recording of viewed PNG tiles plus Public/Coalition/Private/web chat into one HTML. Replay prefers embedded images, loads missing tiles online and falls back to Offline coast; chat follows the timeline read-only with filters. Added capacity/failure feedback, Worker chat polling, v2 format and v1 import compatibility. Send tokens are excluded; no server recording/storage/upload. Validated real-provider CORS capture, offline standalone playback, chat timeline/filter/read-only behavior, credential exclusion, legacy files and malformed-asset rejection.

- 中文：录制改用本地专用 Worker 采集和差量编码，接管原地图轮询并避免重复请求；隐藏时减少绘制，返回时更新最新样本。Worker 不可用/故障自动回退页面采集并保留记录；检测采集中断，随独立 HTML 保存缺口并在回放提示。浏览器冻结、关闭页面或电脑休眠仍可能中断，缺失数据无法补录；不新增服务器录制任务、上传或文件。
- English: local dedicated Worker capture/delta encoding takes over existing map polling without duplicate requests. Hidden pages skip drawing and show the latest sample on return. Worker unavailability/failure retains records and falls back to page capture. Capture gaps are detected, embedded in standalone HTML and flagged during replay. Browser freezing, closing or sleep can still interrupt capture; missing samples cannot be recovered. No server recording jobs, uploads or files.

- 中文：新增顶部右侧本地录制菜单（开始、保存、打开回放）；复用已有地图响应在浏览器内录制和压缩下载，提供本地时间轴回放、倍速与返回实时，不新增服务器录制接口、任务或文件。
- English: added local-only Record controls (Start, Save, Open replay), browser capture/compression using existing map responses and local timeline/speed/live playback; no server recording APIs, jobs or files.

- 中文：保存为单个自包含 HTML，内嵌回放数据、播放器、图标和离线海岸；双击即可在浏览器回放，无需开启地图服务器或连接网络。在线地形、道路底图仍需联网。
- English: save a self-contained HTML with embedded replay data, player, icons and offline coast. Open it directly in a browser with the map server stopped and no network connection; online terrain/road tiles still require internet access.

- 中文：顶部「信息」可按空中、地面、舰船和名字、高度、速度组合显示地图标注；采用无背景描边文字，数值不带高度/速度前缀。地图与详情的单位统一为英文 m、km/h、ft、kt，支持选择记忆并保留图层和阵营过滤。
- English: added Info type/field controls for background-free outlined map labels. Values omit Altitude/Speed prefixes. Map/details share English m, km/h, ft and kt symbols, persistent preferences and existing layer/coalition filtering.

## v1.1.1 — 2026-11-23

### 中文

新增与改进：
- 聊天面板关闭按钮旁新增「显示消息」，可组合勾选公开、阵营和私聊。默认全选，浏览器记住选择；切换语言、刷新数据或重新打开面板时保留筛选。
- 未读数只统计当前筛选匹配的新消息；提供全不选和无匹配记录的提示，支持点击外部或 Esc 关闭菜单。默认显示频道未知的消息，选择部分频道后隐藏未知频道。
- 显示筛选不改变发送频道、收件人和草稿，也不删除记录；隐藏消息仍能正常确认发送结果，断线时继续禁止发送。
- 点击详情中带虚线下划线的高度或速度单位，即可同步切换整张详情的公制/英制，无需新增设置开关。默认使用米、千米/时；英制使用英尺、节。浏览器记住选择，与网页语言独立。
- 单位切换支持键盘操作和中英文提示，刷新详情后保留单位按钮焦点。只转换详情显示，MGRS、原始遥测、地图视角及筛选不变；固定对象仍不显示速度，缺失数值显示 —，有效零值显示 0。
- 分发手册采用独立通用模板 `docs/HANDOFF.zh-CN.md`，通过 `release_source(path)` 生成发布目录、ZIP 和公开源码中的同名交接手册。本地手册独立保存，模板缺失时构建失败，不回退复制本地记录。

升级：停止旧地图服务，备份配置后解压覆盖新版，再运行 `打开地图.cmd`；已有网页按 Ctrl+F5。本次功能无需更新实际实例 Hook 或重启 DCS。此前 v1.1.0 的聊天、客户端语言前缀、远程加载优化等功能全部保留；详细历史见下方更新记录。

验证：浏览器实际执行单位换算、整卡切换、记忆、中英文、焦点、固定对象及缺失/零值测试；聊天组合筛选、未知/空状态、存储禁用、未读数、回执、断线禁发和草稿/收件人保留检查；JavaScript 语法、打包模板隔离和源码/发布目录/ZIP 一致性校验。

### English

Added and improved:
- Added Show messages beside the chat Close button to select any combination of Public, Coalition and Private. All are selected by default; browser preferences survive language switches, polling and reopening the panel.
- Unread counts include only new matching messages. Empty selections and unmatched records have explicit feedback; click outside or press Escape to close the menu. Unknown channels are visible by default and hidden when selecting only some channels.
- Display filters retain send channel, recipient, draft and records. Hidden messages still confirm queued requests, and sending remains disabled after connection loss.
- Click a dotted-underlined altitude or speed unit to switch the whole detail card between metric and imperial without a settings toggle. Metric metres and km/h are now the default; imperial uses feet and aviation knots. The browser remembers the choice independently of interface language.
- Unit controls support the keyboard, bilingual hints and focus retention after detail updates. Only detail formatting changes: raw telemetry, MGRS, map view and filters are retained. Fixed objects still omit speed, missing values display — and valid zero values remain 0.
- Distributions use the separate generic `docs/HANDOFF.zh-CN.md` template. `release_source(path)` supplies the root handoff for release folders, ZIPs and public source exports. Local maintenance notes remain separate; a missing template fails the build without falling back to local records.

Upgrade: stop the old map service, back up configuration, extract the new package and run `打开地图.cmd` (Open map); press Ctrl+F5 in existing browsers. These changes require no installed Hook update or DCS restart. All v1.1.0 chat, client-language prefix and remote-loading features remain available; complete earlier notes are retained below.

Validation: real-browser conversions, whole-card switching, persistence, locale, focus, fixed objects and missing/zero values; chat filter combinations, unknown/empty states, blocked storage, unread counts, acknowledgments, offline sending and draft/recipient retention; JavaScript syntax, template isolation and source/release/ZIP consistency checks.

## V.1.1.0 — 2026-11-22

### 中文

本次替换新增与改进：
- 优化远程首次打开和多人同时访问：gzip 压缩、HTTP 连接复用、CSS/JS 内容指纹、ETag 缓存、最多 200 毫秒的地图响应合并，以及像素一致的无损 WebP 图标。地图和聊天数据不缓存，快照更新会立即使合并响应失效。
- 底图优先加载画面中心；地形瓦片超过 5 秒未加载时尝试道路瓦片，移出视野的请求与回退计时会清理。浏览器记住地形、道路或离线海岸选择，不批量预取瓦片；实际速度取决于网络及瓦片服务。
- 公开、阵营和私聊消息按接收者的 DCS World 客户端语言逐个投递前缀：中文为 `[网页消息]`，其他或未知语言为 `[Web Message]`。不受网页语言影响，正文不翻译；网页记录保留统一中文标注。
- 同一来源 IP 的发送间隔跟随所选实例 Hook 的 `SAMPLE_INTERVAL`，默认 1 秒、可设 1～300 秒；前端按钮与后端限速一致，保留全局每秒一条及待发队列限制。删除聊天输入框下方的访客、可见范围和固定「每 3 秒一条」提示。

保留原 V.1.1.0 功能：
- 服务器聊天按钮和左侧居中的聊天面板，保留最近 200 条，显示时间、玩家名、公开/阵营/私聊分类及可用的接收方信息，支持自动滚动与未读提示。
- 所有网页访客均可发送消息，可选公开、红方/蓝方阵营或在线玩家私聊。单条最多 200 字；当前语言标注和发送间隔见上方本次更新。
- 顶部「中文 / English」切换，浏览器记住语言选择；即时更新工具栏、菜单、状态、详情和聊天提示，保留地图视角、筛选、草稿及所选收件人。服务器名、任务名、玩家名、对象名和聊天正文保持原文。
- 阵营发送选项显示在线人数，单独统计观战/未分配玩家；增加随包图标对照图，采用当前网页实际素材和导弹图标。

修复与改进：
- 修复 Windows 待发文本 CRLF 换行被误判为「消息已过期」的问题；写入固定 LF，新 Hook 同时兼容 LF/CRLF。
- 区分格式错误、真正过期、DCS 会话变化、收件人离线以及阵营无可投递成员等状态。
- 私聊校验收件人当前连接，避免玩家 ID 被复用后将旧消息投递给其他人。阵营无成员时明确提示，绝不退回公开广播。
- 阵营识别优先核对即时机位信息，兼容直接 side 属性、数字/文字阵营值及已占用数字机位的单位阵营回退。观战/未分配不计入红蓝阵营。
- 修复官方免安装 Python 的模块搜索路径，确保随包聊天模块正常加载。
- 更新中英双语使用说明、维护手册、隐私说明及图标对照，并校验源码、发布目录与 ZIP 一致。

升级：停止旧地图服务，备份配置后解压覆盖新版。把 `DCSMapTelemetry.lua` 更新到实际 Saved Games 实例的 `Scripts\Hooks`，保留自定义端口和刷新间隔，重启 DCS 加载新版 Hook；再启动地图服务，浏览器按 Ctrl+F5。只更新网页文件无法加载新的阵营识别和客户端语言前缀逻辑。修改 SAMPLE_INTERVAL 后须重启地图服务以载入新的发送间隔。

聊天记录（包括阵营和私聊）对所有地图访客可见，发送无需登录；请按预期观众配置网络访问。阵营消息投递给发送时该阵营的在线玩家，稍后加入者不会补收。发送确认表示 DCS 接口接受，并非每位玩家的送达回执。

验证：前端语言切换、草稿/视角保留与语言记忆测试；Windows HTTP → 文件 → Lua 5.1 → 模拟 DCS 发送 → 回执链路；阵营识别回退、收件人变更、LF/CRLF、错误分类及 IPv4/IPv6 资源检查。另验证混合语言收件人、未知语言回退、1/5/300 秒限速边界、HTTP 429 重试时间、压缩与资源缓存、并发响应合并、瓦片优先级与回退。实际任务中的投递效果取决于已加载的 Hook 和玩家状态。

### English

Updates in this replacement:
- Faster remote first loads and concurrent viewing through gzip, HTTP connection reuse, content-fingerprinted CSS/JS, ETag caching, map responses shared for at most 200 ms and a pixel-identical lossless WebP icon. Map/chat data remain no-store; telemetry writes immediately invalidate shared responses.
- Load visible center tiles first. Terrain tiles taking more than five seconds fall back to roads; offscreen requests and fallback timers are cleaned up. Browsers remember Terrain, Roads or Offline coast without bulk tile prefetch. Actual speed depends on connectivity and tile services.
- Public, coalition and private messages are delivered individually with a prefix based on each recipient’s DCS World client language: `[网页消息]` for Chinese and `[Web Message]` for other or unknown languages. Browser language has no effect and bodies are not translated. Web records keep a canonical Chinese prefix.
- Per-source-IP send cooldown follows the selected Hook’s `SAMPLE_INTERVAL`, defaulting to 1 second and configurable from 1–300 seconds. UI and backend agree; the global one-per-second and outbox limits remain. Removed the visitor/visibility/fixed three-second hint below the input.

Original V.1.1.0 features retained:
- A server chat button and a vertically centered left panel, showing the latest 200 messages with time, player names, public/coalition/private badges and available recipient details, plus auto-scroll and unread indicators.
- Sending for every map visitor. Choose public, Red/Blue coalition or a private online recipient, with messages limited to 200 characters. The current prefix language and send interval are described above.
- A persistent 中文 / English selector. Controls, menus, status, details and chat feedback change immediately while the view, filters, draft and selected recipient are retained. Server, mission, player and object names and chat text remain unchanged.
- Online counts for coalition targets and separate spectator/unassigned counts. The package now includes an icon reference using the actual map assets and missile image.

Fixed and improved:
- Fixed Windows CRLF outbox lines being misreported as expired. Writers use explicit LF; the updated Hook accepts LF and CRLF.
- Distinguish malformed, expired, changed-session, disconnected-recipient and empty-coalition outcomes.
- Validate private recipients against their current connection, preventing old requests from reaching a reused player ID. Empty coalitions never fall back to a public broadcast.
- Prefer current slot information for coalition detection, with direct side attributes, numeric/named values and occupied-unit coalition fallbacks. Spectators/unassigned players are not counted as Red or Blue.
- Fixed module discovery with the official embeddable Python runtime so the packaged chat module loads correctly.
- Updated Chinese/English user, maintenance and privacy documentation and the icon reference; verified source/release/ZIP consistency.

Upgrade: stop the old map service, back up configuration and extract the new package. Update `DCSMapTelemetry.lua` in the actual Saved Games profile's `Scripts\Hooks`, preserve custom port/interval settings, and restart DCS to load the new Hook. Start the map service and press Ctrl+F5 in browsers. Updating web files alone does not load the new coalition detection or client-language prefix logic. Restart the map service after changing SAMPLE_INTERVAL to load the new send interval.

All map visitors can read chat records, including coalition and private messages, and send without signing in. Limit network access to the intended audience. Coalition delivery targets players online in that coalition at dispatch time; later joins do not receive earlier messages. Confirmation means acceptance by the DCS API, not a delivery receipt from every player.

Validation covered live locale changes, draft/view retention and language persistence; Windows HTTP → file → Lua 5.1 → mocked DCS dispatch → acknowledgments; coalition fallbacks, changed recipients, LF/CRLF, error classification and IPv4/IPv6 resources. Also checked mixed-language recipients, unknown-language fallback, 1/5/300-second cooldown boundaries, HTTP 429 retry delays, compression/caching, concurrent responses and tile priority/fallback. In-mission delivery depends on the loaded Hook and current player state.

## v1.0.0 — 2026-11-22

中文：基础实时地图、玩家与对象筛选、机场和武器显示、IPv4/IPv6 查看、自定义刷新间隔、暂停状态与任务预览，以及 Windows 便携运行包。

English: base live map, player/object filtering, airfields and weapons, IPv4/IPv6 viewing, configurable intervals, paused/preview states and a portable Windows package.
