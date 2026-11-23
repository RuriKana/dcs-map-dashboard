# DCS Map Dashboard

Current version: **v1.1.1** · [Bilingual changelog](CHANGELOG.md)

This update adds Public/Coalition/Private chat display filters, clickable metric/imperial detail units and a separate generic handoff template. All v1.1.0 features remain available; see the changelog for complete notes.

[简体中文](README.md) | **English**

A live browser map for Windows DCS dedicated servers. A DCS Hook collects players, AI units, airfields, ships, static objects and launched weapons. Multiple viewers can share an IPv4 or IPv6 URL without SSH. The backend uses the Python standard library; the frontend uses native JavaScript, CSS and SVG.

> The interface supports Chinese and English. This is an unauthenticated administrator view of both coalitions and player names. Publishing the repository does not host a live map; run the service on the DCS server computer.

![Paused server demo](docs/images/server-paused.jpg)

Screenshots use a demo mission and fictional names without private server or player data. Basemap: © OpenStreetMap contributors, OpenTopoMap.

## Features

- Player roster, click-to-locate, object search, layer and coalition filters.
- Aircraft, helicopters, vehicles, trains, ships, airfields, parking, static objects, map marks and weapons.
- Terrain, road and offline coast basemaps, runway details and MGRS coordinates.
- Speed in knots for moving objects; no speed for fixed objects. Missile symbols rotate with flight direction.
- Paused, DCS-not-running, loading and stale telemetry states; initial mission previews when live data is unavailable.
- Background startup closes the launcher window. A separate script stops only the map service.

Configured projections and preview airfields cover Caucasus, Persian Gulf, Syria and Mariana Islands. Other terrains have not been verified. Tracers without independent DCS weapon objects cannot be drawn individually.

## Install and run

Requirements: 64-bit Windows, a DCS dedicated server and a modern browser. Online basemaps require browser internet access.

1. Download `DCSMap.zip` from this repository's Releases and extract it into a separate folder. The portable package includes official Python 3.10.11 Windows x64; no pip dependencies are needed. GitHub Source code archives do not include Python.
2. Find the Saved Games profile actually used by DCS. The default is `%USERPROFILE%\Saved Games\DCS.dcs_serverrelease`. For DCS launched with `-w`, use the corresponding profile.
3. Copy `DCSMapTelemetry.lua` into that profile's `Scripts\Hooks`. Create the directory if needed and back up existing files. Do not install it in the DCS installation directory.
4. Start or restart DCS and load a mission to activate the Hook.
5. Double-click `打开地图.cmd` (Open map). The default URL is `http://127.0.0.1:9088/`. The window closes after startup; the service keeps running.
6. Double-click `关闭地图.cmd` (Stop map) to stop the map service. Closing a browser tab only closes the page. DCS is unaffected.

To run from source, install Python 3.10 or newer and run in the source directory:

```powershell
python -B dashboard.py --profile 'D:\DCSProfiles\ServerA' --open
```

All paths are generic examples. Replace them with the actual profile directory.

## Port, intervals and multiple instances

Edit the top of the selected profile's `Scripts\Hooks\DCSMapTelemetry.lua`:

```lua
-- WEB_PORT = 9088
local SAMPLE_INTERVAL = 1 -- Player positions, roster, airfields, marks and weapons; seconds
local AI_REFRESH_INTERVAL = 1 -- AI units and static objects; seconds
local WEB_REFRESH_INTERVAL = 1 -- Browser polling delay; seconds
```

Keep variable names and the `--` before the port. Ports range from 1 to 65535; intervals are integer seconds from 1 to 300, defaulting to 1. AI updates are checked during sampling and cannot run faster than the sampling interval. Airfield geometry has a separate 180-second cache. Restart DCS and the map after changing sampling or AI intervals. Port or web interval changes only require restarting the map service; press Ctrl+F5 in browsers. Stop the old service before changing ports.

`--profile` selects missions, logs, server settings and Hook configuration. Install the Hook in each profile and use different web ports:

```powershell
.\打开地图.cmd --profile 'D:\DCSProfiles\ServerA' --port 9088
.\打开地图.cmd --profile 'D:\DCSProfiles\ServerB' --port 9089
# Stop with matching parameters
.\关闭地图.cmd --profile 'D:\DCSProfiles\ServerA' --port 9088
.\关闭地图.cmd --profile 'D:\DCSProfiles\ServerB' --port 9089
```

Open `http://127.0.0.1:9088/` and `http://127.0.0.1:9089/`. The command-line port overrides the Hook setting.

## Remote viewing

The service binds to dual-stack `::`, accepting IPv4 and IPv6, with IPv4 fallback if unavailable. Multiple viewers share a URL with independent zoom and filtering. Viewers do not need DCS installed.

| Location | URL |
| --- | --- |
| Server computer | `http://127.0.0.1:9088/` or `http://[::1]:9088/` |
| LAN / public IPv4 | `http://SERVER_IPV4:9088/` |
| LAN / public IPv6 | `http://[SERVER_IPV6]:9088/` |

IPv6 requires square brackets. `http://[2001:db8::1234]:9088/` is a documentation example; replace it. Public IPv6 requires connectivity at both ends and a global server address, not `::1` or `fe80::`.

Allow the inbound TCP port through Windows Firewall and any cloud security group. IPv4 behind a router needs port forwarding; CGNAT needs another public connectivity arrangement. IPv6 generally needs no IPv4 NAT forwarding, but inbound IPv6 firewall rules still apply on the server and router. Update URLs and network rules when changing ports.

Anyone who can reach the URL can see both coalitions and player names. Limit access to the intended audience. Shutdown requires a server-local request, the expected Host and a random token. See [Privacy](docs/PRIVACY.md).

## Status and troubleshooting

| Chinese UI / issue | Meaning or action |
| --- | --- |
| 实时连接 — Live | A valid live snapshot is available. |
| 服务器已暂停 — Paused | Retains paused positions and resumes automatically. New Hooks read pause state directly; older Hooks can use this profile's dcs.log. |
| 服务器未开启 — DCS not running | Windows confirms the selected DCS instance is not running; the web service can still show a preview. |
| 遥测离线 / 任务预览 — Offline / Preview | Check the mission, profile, Hook, DCSMapTelemetry log messages and snapshot updates. |
| Local connection refused | Start the service and check port conflicts. |
| Remote access fails | Check address, port, firewalls, security groups, router and connectivity at both ends. |
| Blank basemap | Check internet access or select 离线海岸 (offline coast). |
| Old UI after update | Restart the map and press Ctrl+F5. Hook updates require restarting DCS. |
| Background startup fails | Read `%TEMP%\DCSMap\dashboard-PORT.log`, or run dashboard.py in the foreground. |

![DCS not running demo](docs/images/server-offline.jpg)

## Development and packaging

See the [English maintenance guide](docs/MAINTENANCE.en.md) / [Chinese guide](DCS网页地图交接手册.md). No npm or pip installation is required.

Save the [official Python ZIP](https://www.python.org/ftp/python/3.10.11/python-3.10.11-embed-amd64.zip) as `runtime/python-3.10.11-embed-amd64.zip`. It is excluded from Git. The builder verifies SHA-256: `608619f8619075629c9c69f361352a0da6ed7e62f83a0e19c63e0ea32eb7629d`.

```powershell
python -B package_dashboard.py
# Or choose an output outside the source directory
python -B package_dashboard.py --destination 'D:\DCSMap-release'
node --check web/map.js
```

The default output is `DCSMap-release` beside the source directory, including runnable files and `DCSMap.zip`. The release allowlist excludes DCS profile data; review files and screenshots using the privacy checklist before publishing.

## Sources and licensing

Online basemaps use OpenStreetMap / OpenTopoMap. Existing records attribute offline coast data to Natural Earth. Preview airfields and projections reference pydcs. Unit symbols originate from DCS Russian assets; the missile icon was generated for this project. Preserve third-party attribution and licenses: [English notices](docs/THIRD_PARTY.en.md), [Chinese notices](THIRD_PARTY_NOTICES.txt), [audit](THIRD_PARTY_AUDIT.json), and `licenses/`.

No project-wide license has been selected for the original work. Public visibility does not imply a single open-source license for all files. Historical source-record gaps remain documented. This is an unofficial tool, not produced or supported by Eagle Dynamics SA.


## Server chat

The 聊天 (Chat) toolbar button opens the chat panel vertically centered on the left side of the map with the latest 200 messages, local times, names, channel badges and available recipient details. Public, coalition and private messages are visible to every map viewer, marked as public, coalition with sender side, or private with recipient. Unavailable channel/side information is explicitly unknown. Recording starts when the updated Hook loads; DCS restarts clear the current session, without importing old chat.

Every visitor may send public, coalition or private messages without signing in. In DCS, the prefix follows each recipient’s DCS client language: `[网页消息]` for Chinese, `[Web Message]` for other or unknown languages. The body is unchanged and the browser language has no effect. Public messages go to everyone; coalition messages are individually delivered only to currently connected red or blue players; private messages go to the selected online recipient. Each message is 1–200 characters, without line breaks/control characters. Limits: one message per source IP per SAMPLE_INTERVAL from the selected profile’s Hook (default 1 second, range 1–300; restart the map after changing it), one globally per second, and 20 pending requests. The UI waits for Hook confirmation. Accepted by DCS means the send API accepted the message, not a delivery receipt from every player. Unprocessed requests expire after 15 seconds and are not automatically resent. Sending is disabled while the server/Hook is unavailable. Update the installed Hook and restart DCS to enable chat.

Chat snapshots and temporary outbox files are stored as DCSMapChat.* and DCSMapChatSend.* in the selected profile's Logs. Never publish them. Messages are parsed strictly as text, never evaluated as Lua. Same-origin checks and a separate chat token prevent cross-site submissions while allowing every viewer to send. Shutdown permissions are unchanged.


Icon reference: `地图图标对照.png` uses the current map assets and colors, with separate rows for aircraft, helicopters, ships, vehicles, trains, airfields, missiles, marks and static objects. Specific aircraft, ship and vehicle classes can use different symbols.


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


Chat display filters: Show messages beside Close independently selects Public, Coalition and Private. All are selected by default and the browser remembers the selection. Filters affect displayed records only, retaining send channel, recipients and history. Unread counts include only new matching messages. Empty selections and unmatched records have explicit feedback. Unknown channels are shown by default and hidden when a subset is selected. Click outside or press Escape to close the filter menu.


Detail units: click the dotted-underlined altitude or speed unit to switch the whole detail card. Metric (metres, km/h) is the default; imperial uses feet and aviation knots. The browser remembers this preference independently of UI language. Only detail formatting changes: telemetry, MGRS coordinates, map view and filters are retained. Fixed objects still omit speed; missing values display — rather than zero.
