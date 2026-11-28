# Third-party sources

[中文](../THIRD_PARTY_NOTICES.txt) | English

These notices preserve source records and do not relicense third-party material. No project-wide license has been selected for the original work.

- Portable packages contain official Python 3.10.11 Windows x64. Preserve `python310/LICENSE.txt`, including bundled third-party notices. The backend and builder use the standard library; no pydcs runtime dependency or third-party frontend framework is installed.
- Airport reference data and four terrain projection parameter sets were compared against [pydcs](https://github.com/pydcs/dcs) commit `260ae5942fb26c23d96e90b9c3a3a9d01a60ae41`. All 282 airport records match names/IDs and coordinates rounded to two decimals: Caucasus 21, Persian Gulf 29, Syria 224, Mariana 8. Projection offsets are rounded to integer map units. The original historical import commit remains unknown. Preserve the LGPL v3 and referenced GPL v3 texts in `licenses/` and the modification/source records in `THIRD_PARTY_AUDIT.json`.
- [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies road tiles. Preserve contributor attribution and ODbL links and follow the provider's [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). The application does not provide bulk tile downloads.
- [OpenTopoMap](https://github.com/der-stefan/OpenTopoMap) supplies terrain tiles; its published map license is CC-BY-SA. Preserve attribution and provider links.
- Existing records attribute `web/land.geojson` to [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/), whose map data is public domain. The original download version and complete transformation script have not been recovered; no byte-for-byte upstream match is claimed.
- The 29 P910 PNG symbols match files under `MissionEditor/data/NewMap/images/russian/` in DCS. The audit lists relative paths and SHA-256 values. `web/icons/missile.png` was generated for this project and is separate from those symbols.

The public source and portable packages exclude actual profiles, missions, logs, snapshots, rosters, credentials, backups and private history. See [privacy](PRIVACY.md). Historical source-record gaps remain disclosed independently of the privacy review. This is an unofficial tool, not produced or supported by Eagle Dynamics SA.

[DCS Olympus](https://maps.dcsolympus.com/maps/) supplies the default online basemap. Map imagery © Eagle Dynamics SA. In live mode, readers' browsers request the viewport and two rings of nearby tiles directly from the provider. Releases exclude tile libraries and user recordings. Local recordings may retain loaded tiles. Sharing or mirroring follows the provider and rightsholder requirements. See the [Olympus project](https://github.com/Pax1601/DCSOlympus).

Numeric theatre latitude/longitude extents reference DCS Olympus commit c3b23dc7d224269a140fb5b3095d6d0859bc2e3e, mapBounds in constants.ts. This project converts the numbers into its own SVG view without importing Leaflet or the Olympus runtime.
https://github.com/Pax1601/DCSOlympus/blob/c3b23dc7d224269a140fb5b3095d6d0859bc2e3e/frontend/react/src/constants/constants.ts


Vehicle role evidence (2026-11-25): numeric/type-name role data were checked against local DCS CoreMods/tech vehicle definitions, including Currenthill Assets Pack/Database/Vehicles/CHAP_TorM2.lua, CHAP_PantsirS1.lua, CHAP_IRISTSLM_*.lua and HeavyMetalCore/Database/Vehicles/AirDefence/HEMTT_C-RAM_Phalanx.lua. Only type-to-role pairs are embedded; no local install paths or DCS executable model scripts are distributed. Category-to-icon choices remain this project's configured mappings.
Official DCS forum classification references:
https://forum.dcs.world/topic/377700-where-can-i-find-updated-harm-tables-for-new-currenthill-assets/
https://forum.dcs.world/topic/337351-how-to-deploy-a-c-ram/
https://forum.dcs.world/topic/91965-cant-shoot-sam-from-osa-9a33/

Native icon reference: local DCS MissionEditor/data/NewMap/classifier.lua and data/scripts/unitsclasses.lua; explicit CoreMods unit mapclasskey definitions take precedence. Unavailable built-in definitions are cross-checked against https://github.com/Quaggles/dcs-lua-datamine (DCS runtime table export). Only key/file/type/title metadata are bundled, without local deployment paths or full DCS scripts.

Checked runtime reference commit: 72ea893c452c728267d78a3bd481ca59501ce709. Local DCS definitions retain priority.
