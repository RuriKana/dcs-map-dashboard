# Maintenance guide

[中文](../DCS网页地图交接手册.md) | English

This is a generic guide. Keep actual deployment paths, credentials and operating records outside the public repository. Installation, interval configuration, multiple instances and remote access are covered in [README.en.md](../README.en.md).

## Architecture

`DCSMapTelemetry.lua` samples the DCS mission environment and network roster, writes rotating snapshots into the selected profile's Logs, and supplies pause/loading/stopped markers. `dashboard.py` parses those files, associates the mission, prepares projections and serves `/api/map` plus static resources. `web/map.js` polls the API and renders SVG objects; `map.css` and `index.html` define presentation.

Map snapshots use `DCSMapSnapshotV2.1` / `.2` with a `DCSMAP3` header, tab-separated fields, percent-escaped text and a final `DONE` line. The reader also accepts older formats. Object kinds include A airfield, P player, F aircraft, H helicopter, G ground, S ship, T train, O static, M mark and W weapon. R runway and K parking rows have separate layouts. Coalitions are 0 neutral, 1 red and 2 blue. Positions and altitude use metres; speed is m/s, displayed in km/h by default in details or knots after switching to imperial.

Roster files are `DCSMapRoster.1` / `.2`, with `DCSROSTER2`, timestamp, sequence, state, player name, type and optional unit ID. Keep older reader compatibility when changing writers. Temporary snapshots are read back and checked before alternating final slots are published.

## Status handling

Intervals default to one second. AI updates happen on a sampling tick; airfield geometry is cached for 180 seconds. Normal freshness is `max(20, SAMPLE_INTERVAL * 3)` seconds. Explicit paused data may be retained while the same DCS instance is confirmed running. New Hooks read `DCS.getPause()` each sample and log `Loaded telemetry pause-state-v2` at load time. For older Hooks without PAUSED/RUNNING markers, a cached incremental reader checks this profile's dcs.log pause/start records. Log rotation clears old state; explicit snapshot markers take priority.

Windows process detection is read-only, profile-aware and cached for five seconds. Failed detection means unknown, not definitely stopped. API status fields include `live`, `serverRunning`, `paused`, `pauseSource`, `loading` and `missionStopped`.

## Updating and validating

Back up the current package and installed Hook privately. Preserve instance-specific port and interval settings when updating the Hook. Restart the map service for backend/config changes, refresh browsers for frontend changes, and restart DCS for Hook changes. Do not restart an active DCS mission merely to update documentation.

Check Python and JavaScript syntax, build to a separate directory and verify every ZIP entry against the corresponding released file. Use an empty test profile and `--port 0` for isolated foreground checks. Verify page/API/assets, IPv4 and IPv6, local-only shutdown, startup/stop, pause/resume, stopped and stale states. Tests requiring actual players or weapons need suitable mission activity.

The builder uses an explicit allowlist and verifies the pinned official Python archive. It defaults to a sibling `DCSMap-release` directory; `--destination` selects another output outside the source tree. Publish only reviewed files and fresh public history. See [privacy](PRIVACY.md).

To roll back, restore a matching application package and Hook, preserve configuration, restart the affected services and repeat checks. Keep backup paths and real logs private. Sources and unresolved historical provenance records are in [third-party notices](THIRD_PARTY.en.md) and the audit JSON.


## Server chat

The 聊天 (Chat) toolbar button opens the chat panel vertically centered on the left side of the map with the latest 200 messages, local times, names, channel badges and available recipient details. Public, coalition and private messages are visible to every map viewer, marked as public, coalition with sender side, or private with recipient. Unavailable channel/side information is explicitly unknown. Recording starts when the updated Hook loads; DCS restarts clear the current session, without importing old chat.

Every visitor may send public, coalition or private messages without signing in. In DCS, the prefix follows each recipient’s DCS client language: `[网页消息]` for Chinese, `[Web Message]` for other or unknown languages. The body is unchanged and the browser language has no effect. Public messages go to everyone; coalition messages are individually delivered only to currently connected red or blue players; private messages go to the selected online recipient. Each message is 1–200 characters, without line breaks/control characters. Limits: one message per source IP per SAMPLE_INTERVAL from the selected profile’s Hook (default 1 second, range 1–300; restart the map after changing it), one globally per second, and 20 pending requests. The UI waits for Hook confirmation. Accepted by DCS means the send API accepted the message, not a delivery receipt from every player. Unprocessed requests expire after 15 seconds and are not automatically resent. Sending is disabled while the server/Hook is unavailable. Update the installed Hook and restart DCS to enable chat.

Chat snapshots and temporary outbox files are stored as DCSMapChat.* and DCSMapChatSend.* in the selected profile's Logs. Never publish them. Messages are parsed strictly as text, never evaluated as Lua. Same-origin checks and a separate chat token prevent cross-site submissions while allowing every viewer to send. Shutdown permissions are unchanged.


Chat sending update: outbox files are written with explicit LF bytes on Windows. The new Hook accepts LF and CRLF and reports malformed data separately from expired requests. Public sending remains compatible with chat-v1; restart DCS to load chat-v2 for coalition/private sending. Private requests validate the current connection key so disconnected/reused player IDs cannot receive old requests. Empty coalition recipient lists fail explicitly, without falling back to a public broadcast; later joins do not receive earlier messages.


## Interface language and chat coalition detection

The 中文 / English selector follows Coalition in the toolbar. It immediately updates controls, menus, status, details and chat feedback. Each browser stores its own choice under dcsmap.language. Switching preserves the map view, filters, chat draft and selected recipient. Player/server/mission/object names and chat text remain unchanged, while the DCS prefix follows the recipient’s client language. Web chat records keep a canonical [网页消息] prefix. Switching still works when local storage is blocked, without persistence to the next visit.

Chat displays Red, Blue and spectator/unassigned counts; coalition options show current recipient counts. Empty coalitions cannot be submitted and never fall back to a public broadcast. Being online does not imply membership of Red or Blue. The Hook prefers net.get_slot, falls back to direct side attributes and numeric/named values, and can resolve an occupied numeric unit slot through DCS coalition properties. It never infers membership from chat text or historical allegiance. Restart DCS to load chat-v4 for coalition detection and client-language prefixes; interface language changes only need a browser refresh after installation.

Maintenance: web/i18n.js owns the English dictionary, static bindings and language-change notifications. map.js and chat.js redisplay cached state without reloading the mission or resending messages. Add translations for new UI text; never perform global replacements on user or mission data.


## Remote loading performance

Text resources and map/chat JSON support automatic gzip with an uncompressed fallback. HTTP connections are reused and idle connections expire after 15 seconds. The index automatically fingerprints CSS/JS URLs; changed assets get new URLs. ETag validation returns 304 for unchanged files, and validated fingerprint URLs can be cached long term. Map/chat data remain no-store. The local shutdown token is neither compressed nor cached.

Concurrent map viewers share an encoded response for at most 200 ms, invalidated immediately by snapshot, roster or dcs.log writes. Hook and browser update intervals are unchanged. Supporting browsers receive a pixel-identical lossless WebP icon; other browsers retain PNG. No image library is needed at runtime.

The browser preconnects to the existing tile providers and requests the visible center first. Terrain tiles not loaded within five seconds fall back to the corresponding road tiles. Offscreen requests and fallback timers are cleaned up. There is no bulk prefetch or offline tile download. The chosen Terrain / Roads / Offline coast mode is stored per browser as dcsmap.basemap. If external tiles are slow, choose Roads or Offline coast. Actual speed still depends on server upload capacity, viewer connectivity and tile services.

Restart the map web service and refresh browsers after updating; this optimization does not require restarting DCS. Control/chat permissions are unchanged. Packages include map_transport.py and web/icons/missile.webp.


## Generic handoff in distribution packages

Maintain the distributable Chinese handoff in `docs/HANDOFF.zh-CN.md`. The builder's `release_source(path)` maps the root `DCS网页地图交接手册.md` output to that template. The source-root handoff is local maintenance material: leave it unchanged and exclude it from distributions and public source exports. A missing template fails the build without falling back to the local handoff.

Verify both the released root handoff and its ZIP entry against the generic template. Other managed files are compared with the inputs returned by `release_source(path)`. Use that mapping for public source exports too, and retain the template for future builds. Documentation-only changes require no service or DCS restart.


Chat display filters: Show messages beside Close independently selects Public, Coalition and Private. All are selected by default and the browser remembers the selection. Filters affect displayed records only, retaining send channel, recipients and history. Unread counts include only new matching messages. Empty selections and unmatched records have explicit feedback. Unknown channels are shown by default and hidden when a subset is selected. Click outside or press Escape to close the filter menu.


Detail units: click the dotted-underlined altitude or speed unit to switch the whole detail card. Metric (metres, km/h) is the default; imperial uses feet and aviation knots. The browser remembers this preference independently of UI language. Only detail formatting changes: telemetry, MGRS coordinates, map view and filters are retained. Fixed objects still omit speed; missing values display — rather than zero.
