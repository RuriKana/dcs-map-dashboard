# Maintenance guide

[中文](../DCS网页地图交接手册.md) | English

This is a generic guide. Keep actual deployment paths, credentials and operating records outside the public repository. Installation, interval configuration, multiple instances and remote access are covered in [README.en.md](../README.en.md).

## Architecture

`DCSMapTelemetry.lua` samples the DCS mission environment and network roster, writes rotating snapshots into the selected profile's Logs, and supplies pause/loading/stopped markers. `dashboard.py` parses those files, associates the mission, prepares projections and serves `/api/map` plus static resources. `web/map.js` polls the API and renders SVG objects; `map.css` and `index.html` define presentation.

Map snapshots use `DCSMapSnapshotV2.1` / `.2` with a `DCSMAP3` header, tab-separated fields, percent-escaped text and a final `DONE` line. The reader also accepts older formats. Object kinds include A airfield, P player, F aircraft, H helicopter, G ground, S ship, T train, O static, M mark and W weapon. R runway and K parking rows have separate layouts. Coalitions are 0 neutral, 1 red and 2 blue. Positions and altitude use metres; speed is m/s, displayed in km/h by default in details or knots after switching to imperial.

Roster files are `DCSMapRoster.1` / `.2`, with `DCSROSTER2`, timestamp, sequence, state, player name, type and optional unit ID. Keep older reader compatibility when changing writers. Temporary snapshots are read back and checked before alternating final slots are published.

## Status handling

SAMPLE_INTERVAL controls server sampling, including AI units and static objects. WEB_REFRESH_INTERVAL controls browser polling. Both default to one second. Airfield geometry is cached for 180 seconds. Normal freshness is `max(20, SAMPLE_INTERVAL * 3)` seconds. Explicit paused data may be retained while the same DCS instance is confirmed running. New Hooks read `DCS.getPause()` each sample and log `Loaded telemetry pause-state-v2` at load time. For older Hooks without PAUSED/RUNNING markers, a cached incremental reader checks this profile's dcs.log pause/start records. Log rotation clears old state; explicit snapshot markers take priority.

Windows process detection is read-only and profile-aware. A background thread waits five seconds between checks. The last confirmed result remains available for up to 15 seconds, after which the status is unknown and the APIs use the existing telemetry rules. Map and chat handlers read the cached result immediately. API status fields include `live`, `serverRunning`, `paused`, `pauseSource`, `loading` and `missionStopped`.

## Updating and validating

Back up the current package and installed Hook privately. Preserve instance-specific port and interval settings when updating the Hook. Restart the map service for backend/config changes, refresh browsers for frontend changes, and restart DCS for Hook changes. Do not restart an active DCS mission merely to update documentation.

Check Python and JavaScript syntax, build to a separate directory and verify every ZIP entry against the corresponding released file. Use an empty test profile and `--port 0` for isolated foreground checks. Verify page/API/assets, IPv4 and IPv6, local-only shutdown, startup/stop, pause/resume, stopped and stale states. Tests requiring actual players or weapons need suitable mission activity.

The builder uses an explicit allowlist and verifies the pinned official Python archive. It defaults to a sibling `DCSMap-release` directory; `--destination` selects another output outside the source tree. Publish only reviewed files and fresh public history. See [privacy](PRIVACY.md).

To roll back, restore a matching application package and Hook, preserve configuration, restart the affected services and repeat checks. Keep backup paths and real logs private. Sources and unresolved historical provenance records are in [third-party notices](THIRD_PARTY.en.md) and the audit JSON.


## Server chat

The 聊天 (Chat) toolbar button opens the chat panel vertically centered on the left side of the map with all chat from the current DCS session, local times, names, channel badges and available recipient details. Public, coalition and private messages are visible to every map viewer, marked as public, coalition with sender side, or private with recipient. Unavailable channel/side information is explicitly unknown. Recording starts when the updated Hook loads; DCS restarts clear the current session, without importing old chat.

Every visitor may send public, coalition or private messages without signing in. In DCS, the prefix follows each recipient’s DCS client language: `[网页消息]` for Chinese, `[Web Message]` for other or unknown languages. The body is unchanged and the browser language has no effect. Public messages go to everyone; coalition messages are individually delivered only to currently connected red or blue players; private messages go to the selected online recipient. Each message is 1–200 characters, without line breaks/control characters. Limits: one message per source IP per SAMPLE_INTERVAL from the selected profile’s Hook (default 1 second, range 1–300; restart the map after changing it), one globally per second, and 20 pending requests. The UI waits for Hook confirmation. Accepted by DCS means the send API accepted the message, not a delivery receipt from every player. Unprocessed requests expire after 15 seconds and are not automatically resent. Sending is disabled while the server/Hook is unavailable. Update the installed Hook and restart DCS to enable chat.

The selected profile stores chat history in Logs/DCSMapChatHistory, chat state in DCSMapChat.* and pending messages in DCSMapChatSend.*. Current-mission events are in DCSMapCombatHistory. Update the web app and the active profile Hook, then restart DCS. Keep these runtime files local. Messages are parsed strictly as text, never evaluated as Lua. Same-origin checks and a separate chat token prevent cross-site submissions while allowing every viewer to send. Shutdown permissions are unchanged.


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


## Generic handoff in distribution packages

Maintain the distributable Chinese handoff in `docs/HANDOFF.zh-CN.md`. The builder's `release_source(path)` maps the root `DCS网页地图交接手册.md` output to that template. The source-root handoff is local maintenance material: leave it unchanged and exclude it from distributions and public source exports. A missing template fails the build without falling back to the local handoff.

Verify both the released root handoff and its ZIP entry against the generic template. Other managed files are compared with the inputs returned by `release_source(path)`. Use that mapping for public source exports too, and retain the template for future builds. Documentation-only changes require no service or DCS restart.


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

The DCSMAP3 object row accepts legacy 9/10/12 fields and new 14 fields. Fields 13 and 14 contain an escaped role key and an escaped mark creator (empty for other objects). New readers keep legacy compatibility; install the new reader before the Hook. Creator caches reset with the mission and remove deleted marks; MARK_CHANGE never assigns the editor as creator.


Airfield alignment and display update:
- Tile concurrency increased from 48 to 60. Caucasus Overview is tightened to the main theatre. Zoom-out stops at the overview extent and panning is bounded. Other registered theatres retain their respective extents.
- Fixed civilian ship matches including ELNYA / HandyWind and trucks including Blitz_36-6700A. SA-11 Buk LN 9A310M1 retains its SAM vehicle icon.
- Info / Other now contains Marks and Airfield. Airfield toggles airport/helipad images only, retaining names, runways, apron footprints and parking spots. The airfield layer still controls the complete layer. Browser preferences and Chinese/English switching are retained.
- The updated Hook exports DCS coord.LOtoLL latitude/longitude for airfields, parking, marks and other objects, and both runway endpoints. The reader prefers those coordinates while retaining the projection fallback for older snapshots. Runway width accounts for Web Mercator scale. Apron footprints are convex hulls around 12-metre parking spot margins instead of screen-aligned rectangles. These are indicative parking footprints: the DCS API does not expose exact pavement boundaries, and provider/game map version differences can still cause local discrepancies.
- If a creation event omits initiator, resolve the creator from that mark's panel on subsequent samples, including an explicit author name. Later editors never replace the creator; unavailable creators remain unknown without guessing nearby/online players. Missing historical creator data cannot be reconstructed.
- Restart DCS to load the installed marks-roles-v2 geo-v1 Hook, then refresh the webpage with Ctrl+F5. Restarting the web service alone cannot upgrade a running Hook. Updating never automatically restarts an active DCS mission. The icon reference restores runway, apron, parking, mission area and planned slot illustrations and removes its operational-settings footer.

DCSMAP3 geometry extension: object rows accept 16 fields (legacy 9/10/12/14 preserved), ending in latitude/longitude after role and creator. Runway R rows accept 12 fields (legacy 8): append lat/lon for each endpoint. Parking K rows accept 8 (legacy 6): append lat/lon. Empty coordinates keep the old projection fallback. New reader must be installed before the new Hook. Saved replay geometry contains the projected coordinates and needs no live DCS coordinate calls.


Unit icon classification correction:
Reviewed 140 readable local DCS vehicle definitions; unambiguous roles plus built-in SAM aliases give 137 known type names. Tor M2, Pantsir-S1 and Osa are SAM vehicles (P91000018). HEMTT C-RAM Phalanx is AAA (P91000217). An integral radar must not turn a launcher/gun into a standalone radar icon. Attribute precedence is command, anti-air missile, AAA, surface-to-surface missile, standalone radar, armour/artillery, transport. Recognise DCS AA_missile, AA_flak, Mobile AAA and SS_missile. IRIS-T command, search radar and launcher roles remain distinct.
The checked type map is embedded in both browser and Hook, correcting stale iconRole values in live/legacy telemetry and saved replays. Refreshing the webpage fixes these known models immediately. The general attribute rules load with marks-roles-v3 geo-v1 at the next DCS restart; do not interrupt a mission just to reload these known-model fixes. Unverified types retain the existing role/type fallback. Icons keep this project's established category mappings.


Added Gepard as AAA (P91000217) and HQ-7_STR_SP as a search/tracking radar (P91000083), taking the checked role map to 139 entries. Type fallback normalises underscores and recognises STR. For remote upgrades, replace the complete release directory and stop/restart the web service. Updating only web files leaves old Python parsing, routes and CSP active, potentially rejecting new snapshots, returning 404 for /replay-media.js and blocking DCS imagery. Each visitor browser requests tiles directly from Olympus / OSM / OpenTopoMap. The web/DCS server does not fetch, cache or proxy map tiles.


Ground icon split: armoured vehicles use P91000037.png, rocket/tube artillery (MLRS/GMLRS/TOS/howitzers) P91000002.png, and tanks P91000001.png. Checked types, Hook attributes and legacy armor telemetry/replay fallbacks distinguish these categories; all other icon mappings are retained. The previously audited M6 Linebacker and ATACMS classification issues are not separately changed in this update.


Native DCS unit icons and lifecycle checks:
Aircraft, helicopters, ground units and ships resolve DCS mapclasskey through the native classifier instead of prior custom merged roles. Prefer object descriptors and already-loaded DCS unit databases, then the bundled checked reference (865 types / 198 available classes). Missing russian images are supplied from DCS common. Existing coalition tinting is retained. Weapons keep the current missile icon; marks keep their circle and author/text labels.
DCS start and mission load/restart reset type caches and recheck the mission type list, including delayed activation. New active types are checked too. Read only already-loaded GUI databases without loading an editor or full database for this feature. Unknown types use an explicitly unresolved generic fallback and retry database refresh at most once per minute.
The web service's first response audits current telemetry and all parsed mission types; subsequent responses continue checking. Browsers audit map records at load and updates. API iconAudit exposes counts, sources and unresolved types; new Hook ICON_CHECK describes the full mission type audit. Never guess a specific native class from an unsupported key or missing asset.
Update the complete release and restart the web service. The native-icons-v2 Hook loads on the next DCS restart. Do not interrupt an active mission merely to enable checked-reference icons. Legacy telemetry/replays use the reference map; standalone HTML embeds native assets and the resolver. Existing layers, airfield switch, marks and local recording behavior are retained.

Snapshot extension: ordinary unit rows accept 18 columns (legacy 9/10/12/14/16 retained), appending nativeKey and nativeKeySource. Weapons/marks retain 16 columns. ICON_CHECK has checked type count and escaped unresolved types. New data/dcs-unit-icons.json and web/unit-icons.js must match the shipped icons. The builder embeds all explicitly shipped PNG assets; native classifier keys are allowlisted and never used as arbitrary paths.

Fixed red airfield tinting to retain white runway/ring detail and the FARP T glyph consistently in map markers, list icons, the reference sheet and newly exported standalone replays. Other unit, weapon and mark icons are unchanged.

Full icon audit: checked 865 type references and 198 native classes, with no mismatch in current active units. Fixed red native glyph/line detail, dark radio-beacon contrast and classifier sprite-sheet rectangles. Retained weapon tint and 24 px size plus mark circles; fixed false unresolved carrier-airbase types. Updated the reference sheet and standalone viewer.

Added an independent Cargo map layer and object category, enabled by default. Added 24 checked DCS Cargos/Cargo types using native P0091000352 and retaining authoritative per-object native keys. At SAMPLE_INTERVAL the Hook merges static listings with CARGO-only queries, deduplicates sling/dynamic cargo, and keeps ships, aircraft and decorative containers in their own classes. Legacy O snapshots and offline replays remain compatible; cargo details omit speed. Rebuilt the raw Russian/Common asset sheet as DCS 图标素材预览.png. Fixed P91000068 red deck stripes while retaining 24 px weapons and marks.

Fixed premature weapon disappearance: removed the 240-second flight TTL and 320-shot circular overwrite; follow DCS object validity instead. Launch/error grace uses simulation time so pauses do not consume it. Recover from transient reads; known-live but unreadable weapons show a labelled, frozen last-known position without extrapolation. Clean up confirmed-gone objects or persistently unreadable objects with unknown validity. Retained 12-second recent-launch markers, 24 px icons and local recording. Removed the parenthetical note from the icon-reference heading. Restart DCS to load weapons-v2.

The DCS basemap loads the current viewport plus two rings of adjacent tiles at the same zoom, prioritising the viewport. Pan/zoom recomputes bounds, disposes images outside the retained range and reuses browser caching. Tiles still come directly from the provider; the map server does not fetch/store them. Recording retains loaded neighbour tiles within existing local capacity and 60-download limits. Replay does not prefetch unseen regions; missing visible tiles retain online fallback. Other terrain/street providers remain viewport-only.

DCS tile failures and 5-second timeouts retry with 1/2/5/10/20/30/60/120/200-second backoff, then every 200 seconds while retained. Success resets backoff. Leaving the retained range or switching maps cancels retry; nearby retries yield to the visible viewport.

Added Animals and Smoke layers; renamed fired weapons to Weapons. Animals/smoke use native DCS classes and verified types. Smoke means collectible mission smoke/marker objects, excluding purely visual engine trails. Info > Other adds animal, smoke, cargo and weapon labels; airport images move to Info > Icons. Players are grouped as Spectators, Neutral, Blue and Red; Hook roster-v3 supplies coalition/spectator status. Legacy rosters/replays infer from matching units and place unmatched entries under Spectators. Player/Object/Info groups start collapsed and retain manual state within the page; search and focus remain available. Local HTML recording/replay includes the new data and menus while retaining older replay compatibility. Restart DCS when convenient to load the updated Hook; restart the map service and refresh the page after updating.

Map labels no longer append the in-flight weapon state; details, object listings and hover descriptions retain it. All Player/Object/Info subgroups start collapsed on every page load/reload, ignoring older saved fold preferences. Manual state remains intact during data refresh and locale switches within that page.

Bullseye

The Hook emits red and blue coalition reference points as B rows using coalition.getMainRefPoint. The web service falls back to the current mission file per coalition. The Bullseye layer uses the native P0091000347.png icon and follows coalition filters. Replays can contain the optional bullseyes field. Upgrade the web service before the Hook so it can read new B rows.

Events

The Events tab filters hits, kills, player deaths, ejections and crashes. The Hook retains the full event history for the current mission. Runtime object IDs and model time are used internally to correlate a pilot death with a kill and to combine native kill events with confirmed ground-kill scores and destruction evidence from the current dcs.log. Older snapshot rows are supported. If a recovered event lacks a live name, the web service checks the active mission for a matching mission unit ID, coalition and type. Browser-local replay keeps the event feed. Update the web service before loading the new Hook.

Smoke and unit details

The smoke-v2 Hook installs observers inside the actual mission-script sandbox for successful trigger.action.smoke, effectSmokeBig and effectSmokeStop calls. It transfers scalar data through DCS user_event, without editing MissionScripting.lua or desanitizing the mission. Explicit mission-editor big_smoke / wp_marker effects are seeded from env.mission. Destroyed-unit fires and engine trails are not inferred as smoke markers. Colored smoke lasts approximately 300 simulation seconds; named large smoke remains until effectSmokeStop. Pauses do not consume marker lifetime. Runtime effects created before the observer was installed cannot be recovered; trigger them again. Mission-editor effects can be seeded. The Smoke layer, object group and Info > Other > Smoke control visibility/labels; sampled smoke is included in browser-local replay.

Removed waypoints, connecting lines, menus, classification assets, client export/relay utilities and route endpoints. No planned/cockpit route collection remains. Older local replays still open, ignoring the removed waypoint overlay. Map marks, airport parking, radio beacons and smoke remain available.

Live aircraft, ship, vehicle and weapon details show DCS altitude and speed. Click either measurement to switch metric/imperial, using m / ft and km/h / kt. Aircraft altitude in the map objects list follows the same setting. Altitude is the DCS world elevation, not height above terrain; a ship may have a nonzero deck/reference-point altitude. Mission previews are not presented as live measurements.

Update the complete release, restart the web service and refresh browsers. Restart DCS to load smoke-v2 and clear old route observers. Existing exported standalone replays are not rewritten.
