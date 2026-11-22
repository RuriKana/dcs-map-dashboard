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

顶部「聊天」展开地图左侧垂直居中的聊天面板，显示最近 200 条，含时间、玩家名、频道及可用的接收方信息；支持自动滚动和未读提示。公开、阵营和私聊均可被所有网页查看者看到，按「公开」「阵营 · 红方/蓝方」「私聊 · 收件人」标注；无法识别的频道或阵营明确显示未知。记录从新版 Hook 加载后开始，重启 DCS 清空本轮记录，不追溯旧聊天。

任何能访问地图的访客均可选择发送公开、阵营或私聊消息，无需登录。游戏中按接收者的 DCS 客户端语言标注：中文为 `[网页消息]`，其他语言或无法识别时为 `[Web Message]`；正文保持原文，与网页语言无关。公开发送给所有人；阵营选择红方或蓝方，仅投递给该阵营当前在线玩家；私聊选择在线收件人。单条 1～200 字，不允许换行和控制字符；同一来源 IP 的发送间隔跟随所选实例 Hook 的 SAMPLE_INTERVAL（默认 1 秒，范围 1～300 秒；修改后重启网页地图），服务全局每秒最多接受一条，待发队列最多 20 条。提交后等待 Hook 确认；「已交给 DCS 发送」表示 DCS 发消息接口已接受，不是每个玩家的送达回执。15 秒未处理的消息过期，不自动重发。服务器、Hook 未就绪时禁止发送，旧 Hook 须更新并重启 DCS。

聊天快照和短期待发文本位于所选实例 Logs 的 DCSMapChat.* 与 DCSMapChatSend.*，不得随源码或运行包公开上传。发送正文只作为文本解析，不执行为 Lua；同源校验与独立聊天令牌阻止其他网页跨站发送，任何地图访客仍可正常发送。关闭服务接口权限不变。


## Server chat

The 聊天 (Chat) toolbar button opens the chat panel vertically centered on the left side of the map with the latest 200 messages, local times, names, channel badges and available recipient details. Public, coalition and private messages are visible to every map viewer, marked as public, coalition with sender side, or private with recipient. Unavailable channel/side information is explicitly unknown. Recording starts when the updated Hook loads; DCS restarts clear the current session, without importing old chat.

Every visitor may send public, coalition or private messages without signing in. In DCS, the prefix follows each recipient’s DCS client language: `[网页消息]` for Chinese, `[Web Message]` for other or unknown languages. The body is unchanged and the browser language has no effect. Public messages go to everyone; coalition messages are individually delivered only to currently connected red or blue players; private messages go to the selected online recipient. Each message is 1–200 characters, without line breaks/control characters. Limits: one message per source IP per SAMPLE_INTERVAL from the selected profile’s Hook (default 1 second, range 1–300; restart the map after changing it), one globally per second, and 20 pending requests. The UI waits for Hook confirmation. Accepted by DCS means the send API accepted the message, not a delivery receipt from every player. Unprocessed requests expire after 15 seconds and are not automatically resent. Sending is disabled while the server/Hook is unavailable. Update the installed Hook and restart DCS to enable chat.

Chat snapshots and temporary outbox files are stored as DCSMapChat.* and DCSMapChatSend.* in the selected profile's Logs. Never publish them. Messages are parsed strictly as text, never evaluated as Lua. Same-origin checks and a separate chat token prevent cross-site submissions while allowing every viewer to send. Shutdown permissions are unchanged.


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

The browser preconnects to the existing tile providers and requests the visible center first. Terrain tiles not loaded within five seconds fall back to the corresponding road tiles. Offscreen requests and fallback timers are cleaned up. There is no bulk prefetch or offline tile download. The chosen Terrain / Roads / Offline coast mode is stored per browser as dcsmap.basemap. If external tiles are slow, choose Roads or Offline coast. Actual speed still depends on server upload capacity, viewer connectivity and tile services.

Restart the map web service and refresh browsers after updating; this optimization does not require restarting DCS. Control/chat permissions are unchanged. Packages include map_transport.py and web/icons/missile.webp.
