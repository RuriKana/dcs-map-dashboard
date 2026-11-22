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
