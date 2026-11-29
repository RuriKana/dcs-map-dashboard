# 隐私 / Privacy

## 公开文件 / Public files

公开版本按明确清单收集程序、静态参考数据、说明、第三方许可和演示截图。交接手册使用通用示例。未收集真实任务、专服设置、日志、地图快照、玩家名单、凭据、备份及私人历史。演示截图使用虚构名称。

The public version uses an explicit allowlist of application files, static reference data, documentation, third-party licenses and demo screenshots. The handoff guide uses generic examples. Real missions, server settings, logs, snapshots, rosters, credentials, backups and private history are excluded. Screenshots use fictional names.

## 运行数据 / Runtime data

Hook 在所选 Saved Games 实例的 Logs 中写入轮换地图和玩家名单快照，包含任务路径、单位位置、阵营和玩家名称等。Python 在本机读取这些文件及任务、服务器名称和暂停日志；Windows 进程信息用于按实例识别运行状态，不将进程命令行作为 API 字段公开。

The Hook writes rotating map and roster snapshots into the selected profile's Logs directory, including mission paths, unit positions, coalitions and player names. Python reads local snapshots, missions, server names and pause logs. Windows process information identifies the running instance; process command lines are not exposed as API fields.

地图 HTTP 服务无需登录；可连接者可读取双方单位及玩家名单。部署者负责决定访问范围。关闭接口仅限本机并校验 Host、Origin（如有）和随机令牌。在线瓦片由浏览器向第三方地图服务请求；离线海岸无需瓦片请求。

The HTTP viewer has no authentication. Reachable clients can read both coalitions and player names. Operators control the audience. Shutdown is local-only and checks Host, Origin when present and a random token. Browsers request online tiles from third-party map providers; the offline coast does not require tile requests.

## 再次发布检查 / Before publishing again

- 使用新目录和明确文件清单，避免把整个部署目录或旧 Git 历史上传。
- 扫描源码和 ZIP 内的用户名、绝对路径、实际 IP、任务名、玩家名、令牌和密钥；检查截图与图像元数据。
- 保留第三方许可，记录公开包 SHA-256，校验 ZIP 与发布文件逐字节一致。
- Use a clean directory and an explicit allowlist; do not upload whole deployments or old private Git history.
- Scan source and ZIP contents for usernames, absolute paths, real IPs, mission/player names, tokens and keys; inspect screenshots and image metadata.
- Preserve third-party licenses, record the package SHA-256 and compare ZIP entries with release files byte for byte.


## 服务器聊天

顶部「聊天」展开地图左侧垂直居中的聊天面板，显示本次 DCS 运行以来的全部聊天，含时间、玩家名、频道及可用的接收方信息；支持自动滚动和未读提示。公开、阵营和私聊均可被所有网页查看者看到，按「公开」「阵营 · 红方/蓝方」「私聊 · 收件人」标注；无法识别的频道或阵营明确显示未知。记录从新版 Hook 加载后开始，重启 DCS 清空本轮记录，不追溯旧聊天。

任何能访问地图的访客均可选择发送公开、阵营或私聊消息，无需登录。游戏中按接收者的 DCS 客户端语言标注：中文为 `[网页消息]`，其他语言或无法识别时为 `[Web Message]`；正文保持原文，与网页语言无关。公开发送给所有人；阵营选择红方或蓝方，仅投递给该阵营当前在线玩家；私聊选择在线收件人。单条 1～200 字，不允许换行和控制字符；同一来源 IP 的发送间隔跟随所选实例 Hook 的 SAMPLE_INTERVAL（默认 1 秒，范围 1～300 秒；修改后重启网页地图），服务全局每秒最多接受一条，待发队列最多 20 条。提交后等待 Hook 确认；「已交给 DCS 发送」表示 DCS 发消息接口已接受，不是每个玩家的送达回执。15 秒未处理的消息过期，不自动重发。服务器、Hook 未就绪时禁止发送，旧 Hook 须更新并重启 DCS。

聊天历史存于所选实例 Logs 的 DCSMapChatHistory，聊天状态与待发文本分别存于 DCSMapChat.* 和 DCSMapChatSend.*。当前任务事件存于 DCSMapCombatHistory。升级须同时更新网页地图和实际实例 Hook，并重启 DCS。请将这些运行数据留在本机。发送正文只作为文本解析，不执行为 Lua；同源校验与独立聊天令牌阻止其他网页跨站发送，任何地图访客仍可正常发送。关闭服务接口权限不变。


## Server chat

The 聊天 (Chat) toolbar button opens the chat panel vertically centered on the left side of the map with all chat from the current DCS session, local times, names, channel badges and available recipient details. Public, coalition and private messages are visible to every map viewer, marked as public, coalition with sender side, or private with recipient. Unavailable channel/side information is explicitly unknown. Recording starts when the updated Hook loads; DCS restarts clear the current session, without importing old chat.

Every visitor may send public, coalition or private messages without signing in. In DCS, the prefix follows each recipient’s DCS client language: `[网页消息]` for Chinese, `[Web Message]` for other or unknown languages. The body is unchanged and the browser language has no effect. Public messages go to everyone; coalition messages are individually delivered only to currently connected red or blue players; private messages go to the selected online recipient. Each message is 1–200 characters, without line breaks/control characters. Limits: one message per source IP per SAMPLE_INTERVAL from the selected profile’s Hook (default 1 second, range 1–300; restart the map after changing it), one globally per second, and 20 pending requests. The UI waits for Hook confirmation. Accepted by DCS means the send API accepted the message, not a delivery receipt from every player. Unprocessed requests expire after 15 seconds and are not automatically resent. Sending is disabled while the server/Hook is unavailable. Update the installed Hook and restart DCS to enable chat.

The selected profile stores chat history in Logs/DCSMapChatHistory, chat state in DCSMapChat.* and pending messages in DCSMapChatSend.*. Current-mission events are in DCSMapCombatHistory. Update the web app and the active profile Hook, then restart DCS. Keep these runtime files local. Messages are parsed strictly as text, never evaluated as Lua. Same-origin checks and a separate chat token prevent cross-site submissions while allowing every viewer to send. Shutdown permissions are unchanged.


聊天发送更新：Windows 待发文件固定使用 LF，新 Hook 同时兼容 LF/CRLF，格式错误不再误报过期。公开消息可兼容旧聊天 Hook；阵营和私聊需重启 DCS 加载 chat-v2。私聊使用当前连接标识，收件人离线、重连或 ID 被复用时拒绝旧请求；阵营无人在线时明确提示，不会转为公开广播。阵营消息逐个投递给当前在线成员，不包含稍后加入的玩家。


Chat sending update: outbox files are written with explicit LF bytes on Windows. The new Hook accepts LF and CRLF and reports malformed data separately from expired requests. Public sending remains compatible with chat-v1; restart DCS to load chat-v2 for coalition/private sending. Private requests validate the current connection key so disconnected/reused player IDs cannot receive old requests. Empty coalition recipient lists fail explicitly, without falling back to a public broadcast; later joins do not receive earlier messages.


## 网页语言与聊天阵营识别

顶部「阵营」后提供「中文 / English」开关。切换即时更新工具栏、菜单、状态、详情、聊天控件及提示；浏览器在本地保存语言选择（dcsmap.language），不同查看者互不影响。切换保留地图视角、图层筛选、聊天草稿和所选收件人。玩家名、服务器名、任务名、对象名和聊天正文保留原文；游戏内网页消息前缀由接收者的 DCS 客户端语言决定；网页聊天记录保留统一的 [网页消息] 标注。浏览器禁止本地存储时仍可切换，只是不保留到下次打开。

聊天面板分别显示红方、蓝方及观战/未分配人数，阵营下拉显示可投递人数。没有成员的阵营不允许提交，不会自动改为公开。在线不等于已加入某个阵营；观战/未分配不计入红蓝阵营。Hook 优先通过 net.get_slot 核对即时阵营，再兼容直接 side 属性和数字/文字阵营值；已占用的数字机位可通过 DCS 单位阵营补充核对。不根据聊天文字或历史所属阵营推断当前阵营。新版加载标记为 chat-v4；阵营识别和按 DCS 客户端语言添加前缀均须重启 DCS；网页界面语言切换只需刷新网页。

维护入口：web/i18n.js 保存英文词典、静态文案绑定及语言变化通知；map.js 与 chat.js 在语言变化时重新显示当前数据，不重新加载任务或重发消息。新增界面文案需同时更新词典，避免对玩家或任务内容执行全局替换。


## Interface language and chat coalition detection

The 中文 / English selector follows Coalition in the toolbar. It immediately updates controls, menus, status, details and chat feedback. Each browser stores its own choice under dcsmap.language. Switching preserves the map view, filters, chat draft and selected recipient. Player/server/mission/object names and chat text remain unchanged, while the DCS prefix follows the recipient’s client language. Web chat records keep a canonical [网页消息] prefix. Switching still works when local storage is blocked, without persistence to the next visit.

Chat displays Red, Blue and spectator/unassigned counts; coalition options show current recipient counts. Empty coalitions cannot be submitted and never fall back to a public broadcast. Being online does not imply membership of Red or Blue. The Hook prefers net.get_slot, falls back to direct side attributes and numeric/named values, and can resolve an occupied numeric unit slot through DCS coalition properties. It never infers membership from chat text or historical allegiance. Restart DCS to load chat-v4 for coalition detection and client-language prefixes; interface language changes only need a browser refresh after installation.

Maintenance: web/i18n.js owns the English dictionary, static bindings and language-change notifications. map.js and chat.js redisplay cached state without reloading the mission or resending messages. Add translations for new UI text; never perform global replacements on user or mission data.


## 远程加载优化

网页与地图/聊天 JSON 支持 gzip，浏览器支持时自动压缩传输；不支持时使用原始格式。HTTP 连接可复用，空闲连接 15 秒关闭。首页自动为 CSS/JS 带上内容指纹，更新文件后浏览器使用新地址；静态文件有 ETag 校验，未变时返回 304，带有效指纹的资源可长期缓存。地图和聊天数据始终使用 no-store，关闭令牌不压缩、不缓存。

多人同时请求地图时，后端共享最多 200 毫秒的已编码响应；检测到快照、名单或 dcs.log 更新时立即失效，不改变 Hook 或网页刷新间隔。图标提供像素完全相同的无损 WebP，支持的浏览器自动使用，其他浏览器仍使用 PNG；Python 运行时不需要图像处理依赖。

底图会提前建立到现有瓦片服务的连接，优先加载当前画面中心；地形瓦片超过 5 秒未载入时尝试对应道路瓦片。移出视野的请求与回退计时会清理，不批量预取或离线下载。浏览器记住「地形 / 道路 / 离线海岸」选择（dcsmap.basemap）；外部底图线路较慢时可选「道路」或不依赖瓦片服务的「离线海岸」。速度仍取决于服务器上行、访问者网络及瓦片服务。

更新后重启地图网页服务并刷新浏览器即可，本次优化无需重启 DCS。地图控制和聊天权限保持原有规则。新增后端辅助模块为 map_transport.py，新增无损图片为 web/icons/missile.webp；打包时均保留。


## Remote loading performance

Text resources and map/chat JSON support automatic gzip with an uncompressed fallback. HTTP connections are reused and idle connections expire after 15 seconds. The index automatically fingerprints CSS/JS URLs; changed assets get new URLs. ETag validation returns 304 for unchanged files, and validated fingerprint URLs can be cached long term. Map/chat data remain no-store. The local shutdown token is neither compressed nor cached.

Concurrent map viewers share an encoded response for at most 200 ms, invalidated immediately by snapshot, roster or dcs.log writes. Hook and browser update intervals are unchanged. Supporting browsers receive a pixel-identical lossless WebP icon; other browsers retain PNG. No image library is needed at runtime.

The browser preconnects to the existing tile providers and requests the visible center first. Terrain tiles not loaded within five seconds fall back to the corresponding road tiles. Offscreen requests and fallback timers are cleaned up. There is no bulk prefetch or whole-map download; local recording may retain viewed tiles. The chosen DCS original / Terrain / Roads / Offline coast mode is stored per browser as dcsmap.basemap. If external tiles are slow, choose Roads or Offline coast. Actual speed still depends on server upload capacity, viewer connectivity and tile services.

Restart the map web service and refresh browsers after updating; this optimization does not require restarting DCS. Control/chat permissions are unchanged. Packages include map_transport.py and web/icons/missile.webp.


本地地图录制与回放：右上角服务器状态后提供「录制」，菜单内有「开始」「停止」「保存」「打开回放」，不显示两行操作说明。所有录制、压缩、保存、读取和回放都在访问者自己的浏览器中进行。复用网页原有 /api/map 和 /api/chat 刷新数据，不添加录制 API、后台服务器任务或服务器录制文件，也不增加地图请求频率。

开始后记录所有收到的地图单位，不受当前视角、信息标签、图层和阵营筛选影响。数据临时保存在本页内存中，点击保存结束录制并在本机生成单个 HTML 回放文件。HTML 内嵌播放器、图标、离线海岸及压缩记录；浏览器不支持压缩时嵌入未压缩数据。已生成文件可在任意支持的地图网页中通过「打开回放」本地读取，文件不会上传。记录使用带版本的 JSON Lines、顶层/按对象 ID 差量和每 60 个变更帧的完整检查点；未改变的快照不重复保存，时间轴保留等待时间。单次最多 24 小时、100000 个变更帧或 120 MiB 原始记录，达到上限自动停止后仍可保存。

关闭或刷新本页会停止采集，未保存记录会丢失；页面会尝试提示先保存，开始新录制覆盖未保存数据前也会确认。录制期间由浏览器本地专用 Worker 接管 /api/map 的原刷新间隔，页面不重复轮询；采集和差量编码不依赖地图绘制，隐藏页面时跳过绘制，返回时显示最新收到的样本。Worker 不可用或报错时保留已有记录并退回页面采集。浏览器仍可能冻结页面或休眠：超过 max(5 秒, 3 倍刷新间隔) 未收到地图数据会提示采集中断，缺口随 HTML 保存并在回放中提示，缺失数据无法补录。可在浏览器设置中将本站加入不休眠/始终保持活动的名单，提高后台录制可靠性；仍不保证后台按秒采集。录制中须先保存再打开其他回放，避免把历史画面录成实时数据。

回放提供播放/暂停、拖动进度、0.5/1/2/4/8 倍速和返回实时，保留缩放、点选、信息筛选及单位切换。实时请求不会覆盖回放；本页回放时聊天只读、发送禁用；收到的聊天和已加载的瓦片随录制保存，缺图可联网补载或使用离线海岸。回放文件包含真实地图与玩家信息，独立保管，不随源码、发布包或截图公开。

维护：静态前端 web/replay.js、web/replay-media.js 和 web/replay-viewer.js 由 Python 提供并添加内容指纹，不执行任何录制或回放运算、不接收回放上传。首次更新后重启地图服务以加载静态资源路由，再刷新浏览器，无需重启 DCS。打开文件时只解析 JSON，验证压缩后/解压大小、记录格式、时间顺序、地图结构和结束标记，拒绝损坏或不完整文件。


Local recording/replay: Record follows the server status, with Start, Stop, Save and Open replay in the compact menu. Recording, compression, saving, file loading and playback all run in the viewer’s own browser. Capture reuses existing /api/map and /api/chat responses: no recording endpoints, server jobs, server-side files or increased polling frequency.

Recordings include all received map objects regardless of camera, labels, layers or coalition filters. Unsaved data stay in this page’s memory. Save stops capture and generates a self-contained HTML download with an embedded viewer, icons, coast and compressed data (plain embedded data when compression is unavailable). Open replay reads files locally without uploading. Versioned JSON Lines contain top-level/per-object-ID deltas and full checkpoints every 60 changed frames; identical snapshots are skipped while elapsed time is retained. Capture stops at 24 hours, 100000 changed frames or 120 MiB raw data, keeping captured data available to save.

Closing/reloading stops capture and loses unsaved data; the page attempts a save reminder and confirms before replacing an unsaved recording. During recording a dedicated local browser Worker takes over /api/map polling at the existing refresh interval, without duplicate page requests. Capture and delta encoding are independent of drawing: hidden pages skip map rendering and display the latest received sample on return. If Workers are unavailable or fail, captured data are retained and page polling resumes. Browsers may still freeze pages or sleep. A gap exceeding max(5 seconds, 3 refresh intervals) is reported, saved in the HTML and flagged during replay; missing samples cannot be recovered. Add the site to the browser’s always-active/no-sleep list for better reliability; background one-second capture is not guaranteed. Save before opening another replay so historical playback is not captured as live data.

Playback supports play/pause, seeking, 0.5/1/2/4/8x and Return to live, retaining map navigation, selection, information and units. Live responses cannot overwrite replay frames. Replay chat is read-only. Received chat and viewed tiles are recorded. Missing tiles can load online or use Offline coast. Real object/player data in saved files must remain outside public source, packages and screenshots.

Maintenance: web/replay.js, web/replay-media.js and web/replay-viewer.js are static client resources; Python only serves/fingerprints them and performs no recording/replay computations or file uploads. Restart the map service once for the new static route, then refresh browsers; no DCS restart is needed. Imports parse JSON only and validate compressed/decompressed bounds, schema, time order, checkpoints and completion.


独立回放文件：保存得到的 .html 可以直接双击用浏览器打开，无需网页地图服务器运行；保留录制时的底图选择，优先使用内嵌瓦片、离线海岸和图标，不请求原地图服务器。也可从「录制 → 打开回放」载入 HTML 或旧的 .dcsmap.gz/.jsonl 数据文件。HTML 文件中的播放器在构建发布包时预先生成，不在录制时向服务器索取资源或上传文件。回放中正常的在线地形底图仍需互联网，选择离线海岸可完全离线查看。


Standalone replay: double-click the saved .html in a browser even when the original map server is stopped. It embeds the viewer, icons and offline coast, with no requests to the original server. Open replay also accepts HTML and older .dcsmap.gz/.jsonl data files. The static viewer is compiled while building the package, not assembled by server-side recording operations. Choosing an online basemap still requires internet; Offline coast works without it.


录制包含底图与聊天：底图下拉新增「DCS 原版」，通过 DCS Olympus 加载当前视野，保留原有底图选择。支持高加索、马里亚纳（含二战）、内华达、波斯湾、叙利亚、诺曼底、冷战德国；缺少对应图源时显示离线海岸，保留 Eagle Dynamics / DCS Olympus 归属。

开始录制后保存已加载的当前视野及之后浏览的 PNG 瓦片，同一瓦片去重，不下载整张地图。HTML 内嵌这些图片，回放优先本地读取；缺少区域/缩放级别时联网加载原图源，断网或失败时显示离线海岸。联网补载不会修改原 HTML。底图最多 32 MiB、4096 张、每张不超过 2 MiB；并发上限 60。保存时最多等待 12 秒完成已发起请求，其余标记未保存，仍可导出单位和聊天。跨域、网络或容量造成的缺图会在录制菜单提示。

聊天开始时保存已收到的历史，之后追加并去重，包含公开、阵营、私聊和进入服务器记录的网页消息，不受显示筛选影响。保存时间、发送人、正文、频道和接收方，排除发送令牌、待发队列及 API 凭据。Worker 接管原 /api/chat 轮询（聊天面板打开 1 秒、关闭 3 秒），避免与页面重复，故障时回退。聊天最多 8 MiB 或 20000 条，达到上限提示。已清除的历史、断线或冻结期间未收到的消息无法补回。

回放聊天为只读，按相对采集时间随进度显示截至该时刻的全部已保存聊天，支持筛选、中英切换和前后拖动；输入、发送禁用，不请求聊天 API。新格式 v2 保持 v1 导入兼容，旧文件没有聊天或瓦片时仍可回放。全部采集、编码、压缩、图片封装、保存、回放在浏览器本地执行；服务器不接收录制上传、不保存回放。文件可能含私聊、玩家信息，不随 GitHub、公开 ZIP 或发布截图分享。

Recording with tiles and chat: DCS original is available in the basemap selector, loading only visible DCS Olympus tiles and retaining previous preferences. Sources cover Caucasus, Marianas (including WWII), Nevada, Persian Gulf, Syria, Normandy and Cold War Germany. Unsupported theatres use Offline coast. Eagle Dynamics / DCS Olympus attribution is retained.

Start captures the current view and subsequently visited PNG tiles once, without whole-map downloads. Saved HTML embeds these images. Replay uses local tiles first, fetches missing regions/zoom levels from the fixed original provider, and falls back to Offline coast without connectivity or after failure. Online additions do not rewrite the original HTML. Limits: 32 MiB, 4096 tiles, 2 MiB per tile, 60 concurrent downloads. Save waits at most 12 seconds for initiated downloads, marks unfinished tiles as missing and still exports units/chat. Network, CORS and capacity failures are shown in the menu.

Chat includes received history at Start and appends Public/Coalition/Private/server-confirmed web messages once, independently of display filters. It stores timestamps, sender, text, channel and recipient, excluding send tokens, pending outboxes and API credentials. The local Worker takes over existing /api/chat polling (1 second with chat open, 3 seconds closed), without duplicate page polling and with failure fallback. Limits are 8 MiB or 20000 messages with feedback. Cleared history and messages not received during connection loss/freezing cannot be recovered.

Replay chat is read-only, showing all saved messages up to the current timeline position, with filters, language switching and backward/forward seeking. Inputs/sending are disabled and replay makes no chat API requests. Format v2 retains v1 import compatibility; older files without tiles/chat still work. Capture, encoding, compression, image embedding, saving and playback remain browser-local. No server recording uploads/storage. Recordings may include private chat and player details; keep them outside public GitHub, ZIPs and screenshots.


底图资源策略：网页服务的 CSP 仅允许本站接口和已登记的 OpenStreetMap、OpenTopoMap、DCS Olympus 图源；图片允许 data:/blob:，Worker 允许本站和 blob:，以支持本地录制与回放。保持 object-src 和 frame-ancestors 为 none，不放开任意外域或内联脚本。若反向代理额外设置 CSP，也须允许这些实际使用的资源。修改后重启网页地图服务并按 Ctrl+F5 刷新，旧页面的策略不会自动更新。


Resource policy: the HTTP CSP allows same-origin APIs and the registered OpenStreetMap, OpenTopoMap and DCS Olympus providers. Images may use data:/blob: and Workers may use same-origin/blob: for local capture and replay. object-src and frame-ancestors remain none; arbitrary external domains and inline scripts remain restricted. Any additional reverse-proxy CSP must allow the required resources too. Restart the map web service and press Ctrl+F5 after updating; already-open documents retain their previous policy.


地图显示与本地录制更新：
- 新访客默认使用 DCS 原版底图，浏览器已有底图偏好仍保留。瓦片下载并发上限改为 60，仅按当前视野请求，不预下载整库；实际速度取决于网络和图源。
- 录制菜单为「开始 / 停止 / 保存」，回放入口仍在菜单内。「停止」结束本机地图和聊天采集，保留已有数据；「保存」随后导出 HTML。重新开始是新的录制，替换未保存数据前会确认。已在途的底图请求可完成并纳入本次文件。录制、保存和回放继续全部在访客浏览器本地进行。
- 按指定 PNG 替换 26 类对象图标，结合 DCS 单位属性和型号识别；未知飞机、地面车辆、舰船分别使用战斗机、装甲车、驱逐舰图标。红方彩色部分统一为 #FF4F64，保留深色细节。标记使用阵营颜色圆点。
- 「全图」根据当前战区的固定地理范围取景，不随远处移动单位或标记扩大。边界参考 DCS Olympus 固定提交 c3b23dc 的地图范围；未登记战区回退到机场范围，没有机场时采用非标记单位范围。仅改变全图取景，仍可手动缩放、平移及再次点击返回原视角。
- 信息菜单顺序为「单位类型 → 显示内容 → 其他」，最后的「其他 → 标记」控制标记者和文字，全图也显示，文字保持无背景。关闭该项仅保留圆点；点选某个标记仍可查看它的姓名与正文。地图图层中的「标记」控制整个标记显示或隐藏。
- 新 Hook 在标记创建时记录玩家名称，后续编辑不改写创建者；无法取得创建者（例如旧标记或没有可识别发起者）时显示「未知标记者」。只传公开显示名称，不新增 UCID、IP 或凭据字段。新字段随地图录制保留。更新实例 Scripts/Hooks/DCSMapTelemetry.lua 后需重启 DCS 才能加载；旧 Hook 仍可显示文字并通过型号匹配图标，姓名显示未知。


机场对齐与显示调整：
- 瓦片并发上限由 48 调整为 60；高加索全图收紧至主要战区，向外缩放到全图范围后停止，边界外平移受限。其他已登记战区沿用各自边界。
- 修正 ELNYA、HandyWind 等民船和 Blitz_36-6700A 等卡车的型号匹配。SA-11 Buk LN 9A310M1 继续使用原防空导弹车图标。
- 信息菜单最后的「其他」现在包含「标记」「机场」。机场开关仅控制机场/直升机坪图标，保留名称、跑道、停机坪轮廓和机位；地图图层中的机场项仍控制整层。偏好在本机浏览器保存，中英文可切换。
- 新采集 Hook 直接通过 DCS coord.LOtoLL 输出经纬度，用于机场、机位、标记及其他对象；跑道输出两个端点的经纬度。优先使用这些坐标，旧快照仍使用已有投影换算。跑道宽度按 Web Mercator 比例补偿，停机坪轮廓使用机位周边 12 米范围的凸包，不再画屏幕横平竖直的外框。停机坪是机位周边示意范围，DCS 接口不提供真实铺装边界；底图版本差异仍可能造成局部偏差。
- 标记创建事件没有 initiator 时，后续从同一标记面板读取创建者；支持面板提供的 author 名称。编辑者不覆盖创建者，无法可靠识别时仍显示未知，不按距离猜测或替换成在线玩家。旧任务中没有创建者的数据无法补全。
- 已同步实例 Hook 后，须重启 DCS 加载新版 marks-roles-v2 geo-v1；仅重启网页地图不能让运行中的旧 Hook 输出新字段。网页按 Ctrl+F5 刷新。升级不自动重启 DCS，不中断当前任务。图标对照补回跑道、停机坪、机位、任务区域与任务机位预览，删除底部运行参数说明。
