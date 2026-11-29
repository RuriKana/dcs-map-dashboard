# DCS Map Dashboard

Current version **v1.2.1** · [Bilingual changelog](CHANGELOG.md)

v1.2.1 fixes periodic remote stalls caused by DCS status checks, removes the 200-entry cap on chat and events, revises the header, and adds separate airfield and helipad name toggles. Olympus remains the default basemap source.

[简体中文](README.md) | **English**

A live browser map for Windows DCS dedicated servers. A DCS Hook collects players, AI units, airfields, ships, static objects and launched weapons. Multiple viewers can share an IPv4 or IPv6 URL without SSH. The backend uses the Python standard library; the frontend uses native JavaScript, CSS and SVG.

> The interface supports Chinese and English. This is an unauthenticated administrator view of both coalitions and player names. Publishing the repository does not host a live map; run the service on the DCS server computer.

![Paused server demo](docs/images/server-paused.jpg)

Screenshots use a demo mission and fictional names without private server or player data. Basemap: © OpenStreetMap contributors, OpenTopoMap.

## Features

- Player roster, click-to-locate, object search, layer and coalition filters.
- Aircraft, helicopters, vehicles, trains, ships, airfields, parking, static objects, map marks and weapons.
- Olympus source and offline coast basemaps. Older replays retain their recorded basemaps.
- Independent name and icon toggles for land airfields and helipads, plus runway and parking details and MGRS coordinates.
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
local SAMPLE_INTERVAL = 1 -- Player positions, roster, airfields, marks, weapons, AI units and static objects (seconds)
local WEB_REFRESH_INTERVAL = 1 -- Browser polling delay; seconds
```

Keep variable names and the `--` before the port. Ports range from 1 to 65535; intervals are integer seconds from 1 to 300, defaulting to 1. AI units and static objects are updated each sample. Airfield geometry has a separate 180-second cache. Restart DCS and the map after changing SAMPLE_INTERVAL. Port or web interval changes only require restarting the map service; press Ctrl+F5 in browsers. Stop the old service before changing ports.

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

The online basemap uses DCS Olympus. Older replays can also use OpenStreetMap and OpenTopoMap. Existing records attribute offline coast data to Natural Earth. Preview airfields and projections reference pydcs. Unit symbols originate from DCS Russian assets. The missile icon was generated for this project. See the [English notices](docs/THIRD_PARTY.en.md), [Chinese notices](THIRD_PARTY_NOTICES.txt), [audit](THIRD_PARTY_AUDIT.json), and `licenses/` for third-party attribution and licenses.

No project-wide license has been selected for the original work. Public visibility does not imply a single open-source license for all files. Historical source-record gaps remain documented. This is an unofficial tool, not produced or supported by Eagle Dynamics SA.


## Server chat

The 聊天 (Chat) toolbar button opens the chat panel vertically centered on the left side of the map with all chat from the current DCS session, local times, names, channel badges and available recipient details. Public, coalition and private messages are visible to every map viewer, marked as public, coalition with sender side, or private with recipient. Unavailable channel/side information is explicitly unknown. Recording starts when the updated Hook loads; DCS restarts clear the current session, without importing old chat.

Every visitor may send public, coalition or private messages without signing in. In DCS, the prefix follows each recipient’s DCS client language: `[网页消息]` for Chinese, `[Web Message]` for other or unknown languages. The body is unchanged and the browser language has no effect. Public messages go to everyone; coalition messages are individually delivered only to currently connected red or blue players; private messages go to the selected online recipient. Each message is 1–200 characters, without line breaks/control characters. Limits: one message per source IP per SAMPLE_INTERVAL from the selected profile’s Hook (default 1 second, range 1–300; restart the map after changing it), one globally per second, and 20 pending requests. The UI waits for Hook confirmation. Accepted by DCS means the send API accepted the message, not a delivery receipt from every player. Unprocessed requests expire after 15 seconds and are not automatically resent. Sending is disabled while the server/Hook is unavailable. Update the installed Hook and restart DCS to enable chat.

The selected profile stores chat history in Logs/DCSMapChatHistory, chat state in DCSMapChat.* and pending messages in DCSMapChatSend.*. Current-mission events are in DCSMapCombatHistory. Update the web app and the active profile Hook, then restart DCS. Keep these runtime files local. Messages are parsed strictly as text, never evaluated as Lua. Same-origin checks and a separate chat token prevent cross-site submissions while allowing every viewer to send. Shutdown permissions are unchanged.


Icon reference: `地图图标对照.png` uses the current map assets and colors, with separate rows for aircraft, helicopters, ships, vehicles, trains, airfields, missiles, marks and static objects. Specific aircraft, ship and vehicle classes can use different symbols.


Chat sending update: outbox files are written with explicit LF bytes on Windows. The new Hook accepts LF and CRLF and reports malformed data separately from expired requests. Public sending remains compatible with chat-v1; restart DCS to load chat-v2 for coalition/private sending. Private requests validate the current connection key so disconnected/reused player IDs cannot receive old requests. Empty coalition recipient lists fail explicitly, without falling back to a public broadcast; later joins do not receive earlier messages.


## Interface language and chat coalition detection

The 中文 / English selector follows Coalition in the toolbar. It immediately updates controls, menus, status, details and chat feedback. Each browser stores its own choice under dcsmap.language. Switching preserves the map view, filters, chat draft and selected recipient. Player/server/mission/object names and chat text remain unchanged, while the DCS prefix follows the recipient’s client language. Web chat records keep a canonical [网页消息] prefix. Switching still works when local storage is blocked, without persistence to the next visit.

Chat displays Red, Blue and spectator/unassigned counts; coalition options show current recipient counts. Empty coalitions cannot be submitted and never fall back to a public broadcast. Being online does not imply membership of Red or Blue. The Hook prefers net.get_slot, falls back to direct side attributes and numeric/named values, and can resolve an occupied numeric unit slot through DCS coalition properties. It never infers membership from chat text or historical allegiance. Restart DCS to load chat-v4 for coalition detection and client-language prefixes; interface language changes only need a browser refresh after installation.

Maintenance: web/i18n.js owns the English dictionary, static bindings and language-change notifications. map.js and chat.js redisplay cached state without reloading the mission or resending messages. Add translations for new UI text; never perform global replacements on user or mission data.


## Remote loading performance

Text resources and map/chat JSON support automatic gzip with an uncompressed fallback. HTTP connections are reused and idle connections expire after 15 seconds. The index automatically fingerprints CSS/JS URLs; changed assets get new URLs. ETag validation returns 304 for unchanged files, and validated fingerprint URLs can be cached long term. Map/chat data remain no-store. The local shutdown token is neither compressed nor cached.

Concurrent map viewers share an encoded response for at most 200 ms, invalidated immediately by snapshot, roster or dcs.log writes. Hook and browser update intervals are unchanged. Supporting browsers receive a pixel-identical lossless WebP icon; other browsers retain PNG. No image library is needed at runtime.

The browser preconnects to the existing tile providers and requests the visible center first. Terrain tiles not loaded within five seconds fall back to the corresponding road tiles. Offscreen requests and fallback timers are cleaned up. There is no bulk prefetch or whole-map download; local recording may retain viewed tiles. The chosen DCS original / Terrain / Roads / Offline coast mode is stored per browser as dcsmap.basemap. If external tiles are slow, choose Roads or Offline coast. Actual speed still depends on server upload capacity, viewer connectivity and tile services.

Restart the map web service and refresh browsers after updating; this optimization does not require restarting DCS. Control/chat permissions are unchanged. Packages include map_transport.py and web/icons/missile.webp.


Chat display filters: Show messages beside Close independently selects Public, Coalition and Private. All are selected by default and the browser remembers the selection. Filters affect displayed records only, retaining send channel, recipients and history. Unread counts include only new matching messages. Empty selections and unmatched records have explicit feedback. Unknown channels are shown by default and hidden when a subset is selected. Click outside or press Escape to close the filter menu.


Detail units: click the dotted-underlined altitude or speed unit to switch the whole detail card. Metric (metres, km/h) is the default; imperial uses feet and aviation knots. The browser remembers this preference independently of UI language. Only detail formatting changes: telemetry, MGRS coordinates, map view and filters are retained. Fixed objects still omit speed; missing values display — rather than zero.


Map unit information: Info selects Air/Ground/Ships and Name/Altitude/Speed independently. Types start disabled, fields start selected, and browsers remember choices. Air includes aircraft/helicopters; Ground includes vehicles/trains. Enabled types show outlined text at every zoom level for visible units, without a background. Names include models; values have no Altitude/Speed prefixes. Icons, layer and coalition filters remain unchanged. Airports, static objects and weapons are outside these groups. Disabling a type restores normal automatic/selected names; disabling all fields suppresses that type’s text. Both map information and details use m/km/h or ft/kt independently of UI language; clicking a detail unit updates map information too. Missing data show —, valid zeros stay 0. Labels may overlap in dense areas; select types/fields as needed.


Local recording/replay: Record follows the server status, with Start, Stop, Save and Open replay in the compact menu. Recording, compression, saving, file loading and playback all run in the viewer’s own browser. Capture reuses existing /api/map and /api/chat responses: no recording endpoints, server jobs, server-side files or increased polling frequency.

Recordings include all received map objects regardless of camera, labels, layers or coalition filters. Unsaved data stay in this page’s memory. Save stops capture and generates a self-contained HTML download with an embedded viewer, icons, coast and compressed data (plain embedded data when compression is unavailable). Open replay reads files locally without uploading. Versioned JSON Lines contain top-level/per-object-ID deltas and full checkpoints every 60 changed frames; identical snapshots are skipped while elapsed time is retained. Capture stops at 24 hours, 100000 changed frames or 120 MiB raw data, keeping captured data available to save.

Closing/reloading stops capture and loses unsaved data; the page attempts a save reminder and confirms before replacing an unsaved recording. During recording a dedicated local browser Worker takes over /api/map polling at the existing refresh interval, without duplicate page requests. Capture and delta encoding are independent of drawing: hidden pages skip map rendering and display the latest received sample on return. If Workers are unavailable or fail, captured data are retained and page polling resumes. Browsers may still freeze pages or sleep. A gap exceeding max(5 seconds, 3 refresh intervals) is reported, saved in the HTML and flagged during replay; missing samples cannot be recovered. Add the site to the browser’s always-active/no-sleep list for better reliability; background one-second capture is not guaranteed. Save before opening another replay so historical playback is not captured as live data.

Playback supports play/pause, seeking, 0.5/1/2/4/8x and Return to live, retaining map navigation, selection, information and units. Live responses cannot overwrite replay frames. Replay chat is read-only. Received chat and viewed tiles are recorded. Missing tiles can load online or use Offline coast. Real object/player data in saved files must remain outside public source, packages and screenshots.

Maintenance: web/replay.js, web/replay-media.js and web/replay-viewer.js are static client resources; Python only serves/fingerprints them and performs no recording/replay computations or file uploads. Restart the map service once for the new static route, then refresh browsers; no DCS restart is needed. Imports parse JSON only and validate compressed/decompressed bounds, schema, time order, checkpoints and completion.


Standalone replay: double-click the saved .html in a browser even when the original map server is stopped. It embeds the viewer, icons and offline coast, with no requests to the original server. Open replay also accepts HTML and older .dcsmap.gz/.jsonl data files. The static viewer is compiled while building the package, not assembled by server-side recording operations. Choosing an online basemap still requires internet; Offline coast works without it.


Recording with tiles and chat: DCS original is available in the basemap selector, loading only visible DCS Olympus tiles and retaining previous preferences. Sources cover Caucasus, Marianas (including WWII), Nevada, Persian Gulf, Syria, Normandy and Cold War Germany. Unsupported theatres use Offline coast. Eagle Dynamics / DCS Olympus attribution is retained.

Start captures the current view and subsequently visited PNG tiles once, without whole-map downloads. Saved HTML embeds these images. Replay uses local tiles first, fetches missing regions/zoom levels from the fixed original provider, and falls back to Offline coast without connectivity or after failure. Online additions do not rewrite the original HTML. Limits: 32 MiB, 4096 tiles, 2 MiB per tile, 60 concurrent downloads. Save waits at most 12 seconds for initiated downloads, marks unfinished tiles as missing and still exports units/chat. Network, CORS and capacity failures are shown in the menu.

Chat includes received history at Start and appends Public/Coalition/Private/server-confirmed web messages once, independently of display filters. It stores timestamps, sender, text, channel and recipient, excluding send tokens, pending outboxes and API credentials. The local Worker takes over existing /api/chat polling (1 second with chat open, 3 seconds closed), without duplicate page polling and with failure fallback. Limits are 8 MiB or 20000 messages with feedback. Cleared history and messages not received during connection loss/freezing cannot be recovered.

Replay chat is read-only, showing all saved messages up to the current timeline position, with filters, language switching and backward/forward seeking. Inputs/sending are disabled and replay makes no chat API requests. Format v2 retains v1 import compatibility; older files without tiles/chat still work. Capture, encoding, compression, image embedding, saving and playback remain browser-local. No server recording uploads/storage. Recordings may include private chat and player details; keep them outside public GitHub, ZIPs and screenshots.


Resource policy: the HTTP CSP allows same-origin APIs and the registered OpenStreetMap, OpenTopoMap and DCS Olympus providers. Images may use data:/blob: and Workers may use same-origin/blob: for local capture and replay. object-src and frame-ancestors remain none; arbitrary external domains and inline scripts remain restricted. Any additional reverse-proxy CSP must allow the required resources too. Restart the map web service and press Ctrl+F5 after updating; already-open documents retain their previous policy.


Map display and local recording update:
- New visitors default to DCS original tiles. Existing browser basemap preferences are preserved. Tile download concurrency is now 60; only viewed tiles are requested, without whole-library prefetch. Actual speed depends on the connection and provider.
- The Record menu contains Start / Stop / Save and Open replay. Stop ends local map/chat collection and retains the data for a later HTML export. Start creates a new recording and confirms before replacing unsaved data. Already pending tile requests can finish into the stopped recording. Recording, export and playback remain entirely in the visitor browser.
- Replaced 26 object categories with the requested PNGs, using DCS attributes and type names. Unknown aircraft, ground vehicles and ships use fighter, armour and destroyer icons respectively. Red coloured areas use #FF4F64 while dark details remain. Marks use coalition-coloured circles.
- Overview fits the current theatre's fixed geographic extent, rather than expanding for distant units or marks. Numeric extents reference DCS Olympus commit c3b23dc. Unregistered theatres fall back to airfields, or non-mark units if no airfields exist. Manual pan/zoom and toggling back to the previous view remain available.
- Info is ordered Unit types / Display content / Other. Other / Marks appears last and controls author/text labels at every zoom, with no background. Turning it off keeps the circles; selecting a mark still reveals its label and details. The Marks layer controls the complete marks.
- The updated Hook captures a mark creator's player name at creation; later edits do not replace the creator. Missing/unidentifiable creators, including older marks, display Unknown author. Only display names are added, without UCIDs, IPs or credentials. New metadata survives local recording. Update the instance Scripts/Hooks/DCSMapTelemetry.lua and restart DCS to load it. Older Hooks remain compatible, show mark text and type-based icons, and report unknown authors.


Airfield alignment and display update:
- Tile concurrency increased from 48 to 60. Caucasus Overview is tightened to the main theatre. Zoom-out stops at the overview extent and panning is bounded. Other registered theatres retain their respective extents.
- Fixed civilian ship matches including ELNYA / HandyWind and trucks including Blitz_36-6700A. SA-11 Buk LN 9A310M1 retains its SAM vehicle icon.
- Info / Other now contains Marks and Airfield. Airfield toggles airport/helipad images only, retaining names, runways, apron footprints and parking spots. The airfield layer still controls the complete layer. Browser preferences and Chinese/English switching are retained.
- The updated Hook exports DCS coord.LOtoLL latitude/longitude for airfields, parking, marks and other objects, and both runway endpoints. The reader prefers those coordinates while retaining the projection fallback for older snapshots. Runway width accounts for Web Mercator scale. Apron footprints are convex hulls around 12-metre parking spot margins instead of screen-aligned rectangles. These are indicative parking footprints: the DCS API does not expose exact pavement boundaries, and provider/game map version differences can still cause local discrepancies.
- If a creation event omits initiator, resolve the creator from that mark's panel on subsequent samples, including an explicit author name. Later editors never replace the creator; unavailable creators remain unknown without guessing nearby/online players. Missing historical creator data cannot be reconstructed.
- Restart DCS to load the installed marks-roles-v2 geo-v1 Hook, then refresh the webpage with Ctrl+F5. Restarting the web service alone cannot upgrade a running Hook. Updating never automatically restarts an active DCS mission. The icon reference restores runway, apron, parking, mission area and planned slot illustrations and removes its operational-settings footer.


Unit icon classification correction:
Reviewed 140 readable local DCS vehicle definitions; unambiguous roles plus built-in SAM aliases give 137 known type names. Tor M2, Pantsir-S1 and Osa are SAM vehicles (P91000018). HEMTT C-RAM Phalanx is AAA (P91000217). An integral radar must not turn a launcher/gun into a standalone radar icon. Attribute precedence is command, anti-air missile, AAA, surface-to-surface missile, standalone radar, armour/artillery, transport. Recognise DCS AA_missile, AA_flak, Mobile AAA and SS_missile. IRIS-T command, search radar and launcher roles remain distinct.
The checked type map is embedded in both browser and Hook, correcting stale iconRole values in live/legacy telemetry and saved replays. Refreshing the webpage fixes these known models immediately. The general attribute rules load with marks-roles-v3 geo-v1 at the next DCS restart; do not interrupt a mission just to reload these known-model fixes. Unverified types retain the existing role/type fallback. Icons keep this project's established category mappings.


Added Gepard as AAA (P91000217) and HQ-7_STR_SP as a search/tracking radar (P91000083), taking the checked role map to 139 entries. Type fallback normalises underscores and recognises STR. For remote upgrades, replace the complete release directory and stop/restart the web service. Updating only web files leaves old Python parsing, routes and CSP active, potentially rejecting new snapshots, returning 404 for /replay-media.js and blocking DCS imagery. Each visitor browser requests tiles directly from Olympus / OSM / OpenTopoMap. The web/DCS server does not fetch, cache or proxy map tiles.


Ground icon split: armoured vehicles use P91000037.png, rocket/tube artillery (MLRS/GMLRS/TOS/howitzers) P91000002.png, and tanks P91000001.png. Checked types, Hook attributes and legacy armor telemetry/replay fallbacks distinguish these categories; all other icon mappings are retained. The previously audited M6 Linebacker and ATACMS classification issues are not separately changed in this update.


Native DCS unit icons and lifecycle checks:
Aircraft, helicopters, ground units and ships resolve DCS mapclasskey through the native classifier instead of prior custom merged roles. Prefer object descriptors and already-loaded DCS unit databases, then the bundled checked reference (889 types / 198 available classes). Missing russian images are supplied from DCS common. Existing coalition tinting is retained. Weapons keep the current missile icon; marks keep their circle and author/text labels.
DCS start and mission load/restart reset type caches and recheck the mission type list, including delayed activation. New active types are checked too. Read only already-loaded GUI databases without loading an editor or full database for this feature. Unknown types use an explicitly unresolved generic fallback and retry database refresh at most once per minute.
The web service's first response audits current telemetry and all parsed mission types; subsequent responses continue checking. Browsers audit map records at load and updates. API iconAudit exposes counts, sources and unresolved types; new Hook ICON_CHECK describes the full mission type audit. Never guess a specific native class from an unsupported key or missing asset.
Update the complete release and restart the web service. The native-icons-v2 Hook loads on the next DCS restart. Do not interrupt an active mission merely to enable checked-reference icons. Legacy telemetry/replays use the reference map; standalone HTML embeds native assets and the resolver. Existing layers, airfield switch, marks and local recording behavior are retained.

Added an independent Cargo map layer and object category, enabled by default. Added 24 checked DCS Cargos/Cargo types using native P0091000352 and retaining authoritative per-object native keys. At SAMPLE_INTERVAL the Hook merges static listings with CARGO-only queries, deduplicates sling/dynamic cargo, and keeps ships, aircraft and decorative containers in their own classes. Legacy O snapshots and offline replays remain compatible; cargo details omit speed. Rebuilt the raw Russian/Common asset sheet as DCS 图标素材预览.png. Fixed P91000068 red deck stripes while retaining 24 px weapons and marks.

Smoke and unit details

The smoke-v2 Hook installs observers inside the actual mission-script sandbox for successful trigger.action.smoke, effectSmokeBig and effectSmokeStop calls. It transfers scalar data through DCS user_event, without editing MissionScripting.lua or desanitizing the mission. Explicit mission-editor big_smoke / wp_marker effects are seeded from env.mission. Destroyed-unit fires and engine trails are not inferred as smoke markers. Colored smoke lasts approximately 300 simulation seconds; named large smoke remains until effectSmokeStop. Pauses do not consume marker lifetime. Runtime effects created before the observer was installed cannot be recovered; trigger them again. Mission-editor effects can be seeded. The Smoke layer, object group and Info > Other > Smoke control visibility/labels; sampled smoke is included in browser-local replay.

Removed waypoints, connecting lines, menus, classification assets, client export/relay utilities and route endpoints. No planned/cockpit route collection remains. Older local replays still open, ignoring the removed waypoint overlay. Map marks, airport parking, radio beacons and smoke remain available.

Live aircraft, ship, vehicle and weapon details show DCS altitude and speed. Click either measurement to switch metric/imperial, using m / ft and km/h / kt. Altitude is the DCS world elevation, not height above terrain; a ship may have a nonzero deck/reference-point altitude. Mission previews are not presented as live measurements.

Update the complete release, restart the web service and refresh browsers. Restart DCS to load smoke-v2 and clear old route observers. Existing exported standalone replays are not rewritten.
