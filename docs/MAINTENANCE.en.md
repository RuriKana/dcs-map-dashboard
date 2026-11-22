# Maintenance guide

[中文](../DCS网页地图交接手册.md) | English

This is a generic guide. Keep actual deployment paths, credentials and operating records outside the public repository. Installation, interval configuration, multiple instances and remote access are covered in [README.en.md](../README.en.md).

## Architecture

`DCSMapTelemetry.lua` samples the DCS mission environment and network roster, writes rotating snapshots into the selected profile's Logs, and supplies pause/loading/stopped markers. `dashboard.py` parses those files, associates the mission, prepares projections and serves `/api/map` plus static resources. `web/map.js` polls the API and renders SVG objects; `map.css` and `index.html` define presentation.

Map snapshots use `DCSMapSnapshotV2.1` / `.2` with a `DCSMAP3` header, tab-separated fields, percent-escaped text and a final `DONE` line. The reader also accepts older formats. Object kinds include A airfield, P player, F aircraft, H helicopter, G ground, S ship, T train, O static, M mark and W weapon. R runway and K parking rows have separate layouts. Coalitions are 0 neutral, 1 red and 2 blue. Positions and altitude use metres; speed is m/s and converted to knots in the browser.

Roster files are `DCSMapRoster.1` / `.2`, with `DCSROSTER2`, timestamp, sequence, state, player name, type and optional unit ID. Keep older reader compatibility when changing writers. Temporary snapshots are read back and checked before alternating final slots are published.

## Status handling

Intervals default to one second. AI updates happen on a sampling tick; airfield geometry is cached for 180 seconds. Normal freshness is `max(20, SAMPLE_INTERVAL * 3)` seconds. Explicit paused data may be retained while the same DCS instance is confirmed running. New Hooks read `DCS.getPause()` each sample and log `Loaded telemetry pause-state-v2` at load time. For older Hooks without PAUSED/RUNNING markers, a cached incremental reader checks this profile's dcs.log pause/start records. Log rotation clears old state; explicit snapshot markers take priority.

Windows process detection is read-only, profile-aware and cached for five seconds. Failed detection means unknown, not definitely stopped. API status fields include `live`, `serverRunning`, `paused`, `pauseSource`, `loading` and `missionStopped`.

## Updating and validating

Back up the current package and installed Hook privately. Preserve instance-specific port and interval settings when updating the Hook. Restart the map service for backend/config changes, refresh browsers for frontend changes, and restart DCS for Hook changes. Do not restart an active DCS mission merely to update documentation.

Check Python and JavaScript syntax, build to a separate directory and verify every ZIP entry against the corresponding released file. Use an empty test profile and `--port 0` for isolated foreground checks. Verify page/API/assets, IPv4 and IPv6, local-only shutdown, startup/stop, pause/resume, stopped and stale states. Tests requiring actual players or weapons need suitable mission activity.

The builder uses an explicit allowlist and verifies the pinned official Python archive. It defaults to a sibling `DCSMap-release` directory; `--destination` selects another output outside the source tree. Publish only reviewed files and fresh public history. See [privacy](PRIVACY.md).

To roll back, restore a matching application package and Hook, preserve configuration, restart the affected services and repeat checks. Keep backup paths and real logs private. Sources and unresolved historical provenance records are in [third-party notices](THIRD_PARTY.en.md) and the audit JSON.
