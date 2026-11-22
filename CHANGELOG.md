# 更新记录 / Changelog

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
