# 更新记录 / Changelog

## V.1.1.0 — 2026-11-22

### 中文

新增：
- 服务器聊天按钮和左侧居中的聊天面板，保留最近 200 条，显示时间、玩家名、公开/阵营/私聊分类及可用的接收方信息，支持自动滚动与未读提示。
- 所有网页访客均可发送消息，游戏内统一加上 `[网页消息]` 前缀；可选公开、红方/蓝方阵营或在线玩家私聊。单条最多 200 字，同一来源 IP 每 3 秒一条，并限制全局频率与待发队列。
- 顶部「中文 / English」切换，浏览器记住语言选择；即时更新工具栏、菜单、状态、详情和聊天提示，保留地图视角、筛选、草稿及所选收件人。服务器名、任务名、玩家名、对象名和聊天正文保持原文。
- 阵营发送选项显示在线人数，单独统计观战/未分配玩家；增加随包图标对照图，采用当前网页实际素材和导弹图标。

修复与改进：
- 修复 Windows 待发文本 CRLF 换行被误判为「消息已过期」的问题；写入固定 LF，新 Hook 同时兼容 LF/CRLF。
- 区分格式错误、真正过期、DCS 会话变化、收件人离线以及阵营无可投递成员等状态。
- 私聊校验收件人当前连接，避免玩家 ID 被复用后将旧消息投递给其他人。阵营无成员时明确提示，绝不退回公开广播。
- 阵营识别优先核对即时机位信息，兼容直接 side 属性、数字/文字阵营值及已占用数字机位的单位阵营回退。观战/未分配不计入红蓝阵营。
- 修复官方免安装 Python 的模块搜索路径，确保随包聊天模块正常加载。
- 更新中英双语使用说明、维护手册、隐私说明及图标对照，并校验源码、发布目录与 ZIP 一致。

升级：停止旧地图服务，备份配置后解压覆盖新版。把 `DCSMapTelemetry.lua` 更新到实际 Saved Games 实例的 `Scripts\Hooks`，保留自定义端口和刷新间隔，重启 DCS 加载新版 Hook；再启动地图服务，浏览器按 Ctrl+F5。只更新网页文件无法加载新的阵营识别逻辑。

聊天记录（包括阵营和私聊）对所有地图访客可见，发送无需登录；请按预期观众配置网络访问。阵营消息投递给发送时该阵营的在线玩家，稍后加入者不会补收。发送确认表示 DCS 接口接受，并非每位玩家的送达回执。

验证：前端语言切换、草稿/视角保留与语言记忆测试；Windows HTTP → 文件 → Lua 5.1 → 模拟 DCS 发送 → 回执链路；阵营识别回退、收件人变更、LF/CRLF、错误分类及 IPv4/IPv6 资源检查。实际任务中的投递效果取决于已加载的 Hook 和玩家状态。

### English

Added:
- A server chat button and a vertically centered left panel, showing the latest 200 messages with time, player names, public/coalition/private badges and available recipient details, plus auto-scroll and unread indicators.
- Sending for every map visitor with the `[网页消息]` prefix. Choose public, Red/Blue coalition or a private online recipient. Messages are limited to 200 characters, one per source IP every three seconds, with global/outbox limits.
- A persistent 中文 / English selector. Controls, menus, status, details and chat feedback change immediately while the view, filters, draft and selected recipient are retained. Server, mission, player and object names and chat text remain unchanged.
- Online counts for coalition targets and separate spectator/unassigned counts. The package now includes an icon reference using the actual map assets and missile image.

Fixed and improved:
- Fixed Windows CRLF outbox lines being misreported as expired. Writers use explicit LF; the updated Hook accepts LF and CRLF.
- Distinguish malformed, expired, changed-session, disconnected-recipient and empty-coalition outcomes.
- Validate private recipients against their current connection, preventing old requests from reaching a reused player ID. Empty coalitions never fall back to a public broadcast.
- Prefer current slot information for coalition detection, with direct side attributes, numeric/named values and occupied-unit coalition fallbacks. Spectators/unassigned players are not counted as Red or Blue.
- Fixed module discovery with the official embeddable Python runtime so the packaged chat module loads correctly.
- Updated Chinese/English user, maintenance and privacy documentation and the icon reference; verified source/release/ZIP consistency.

Upgrade: stop the old map service, back up configuration and extract the new package. Update `DCSMapTelemetry.lua` in the actual Saved Games profile's `Scripts\Hooks`, preserve custom port/interval settings, and restart DCS to load the new Hook. Start the map service and press Ctrl+F5 in browsers. Updating web files alone does not load the new coalition detection logic.

All map visitors can read chat records, including coalition and private messages, and send without signing in. Limit network access to the intended audience. Coalition delivery targets players online in that coalition at dispatch time; later joins do not receive earlier messages. Confirmation means acceptance by the DCS API, not a delivery receipt from every player.

Validation covered live locale changes, draft/view retention and language persistence; Windows HTTP → file → Lua 5.1 → mocked DCS dispatch → acknowledgments; coalition fallbacks, changed recipients, LF/CRLF, error classification and IPv4/IPv6 resources. In-mission delivery depends on the loaded Hook and current player state.

## v1.0.0 — 2026-11-22

中文：基础实时地图、玩家与对象筛选、机场和武器显示、IPv4/IPv6 查看、自定义刷新间隔、暂停状态与任务预览，以及 Windows 便携运行包。

English: base live map, player/object filtering, airfields and weapons, IPv4/IPv6 viewing, configurable intervals, paused/preview states and a portable Windows package.
