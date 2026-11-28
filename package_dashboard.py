from argparse import ArgumentParser
import base64
import json
import re
from filecmp import cmp
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

PROJECT = Path(__file__).resolve().parent
DESTINATION = PROJECT.parent / "DCSMap-release"
ARCHIVE = "DCSMap.zip"
PYTHON_PACKAGE = PROJECT / "runtime" / "python-3.10.11-embed-amd64.zip"
PYTHON_PACKAGE_SHA256 = "608619f8619075629c9c69f361352a0da6ed7e62f83a0e19c63e0ea32eb7629d"
PYTHON_DIRECTORY = Path("python310")

# The local root handoff may contain private deployment notes. Never package it.
RELEASE_SOURCE_OVERRIDES = {
    "DCS网页地图交接手册.md": "docs/HANDOFF.zh-CN.md",
}


def release_source(path):
    """Return the reviewed source for an output path, including public overrides."""
    return PROJECT / RELEASE_SOURCE_OVERRIDES.get(Path(path).as_posix(), path)


def build_offline_viewer():
    """Compile static client assets at package time, never inside the HTTP server."""
    web = PROJECT / "web"
    page = (web / "index.html").read_text(encoding="utf-8-sig")
    page = re.sub(r'<script[^>]+src=[^>]+></script>', '', page)
    page = re.sub(r'<link[^>]+>', '', page)
    page = page.replace('</head>', '<style>' + (web / 'map.css').read_text(encoding='utf-8-sig') + '</style></head>')
    icons = {p.stem: 'data:image/png;base64,' + base64.b64encode(p.read_bytes()).decode('ascii')
             for p in sorted((web / 'icons').glob('*.png'))}
    icons['missile'] = 'data:image/png;base64,' + base64.b64encode((web / 'icons/missile.png').read_bytes()).decode('ascii')
    offline = {'icons': icons, 'land': json.loads((web / 'land.geojson').read_text(encoding='utf-8-sig'))}
    bootstrap = 'window.DCSOffline=' + json.dumps(offline, ensure_ascii=False, separators=(',', ':')) + ';'
    bootstrap += 'window.DCSNativeFetch=window.fetch.bind(window);window.fetch=async url=>String(url).includes("land.geojson")?{ok:true,json:async()=>window.DCSOffline.land}:{ok:false,json:async()=>({})};'
    scripts = '<script>' + bootstrap + '</script>'
    for name in ('i18n.js', 'unit-icons.js', 'replay-media.js', 'map.js', 'chat.js', 'replay.js'):
        scripts += '<script>' + (web / name).read_text(encoding='utf-8-sig') + '</script>'
    marker = '<script id="dcsmap-replay-data" type="application/json">'
    # Source code never executes data; the payload is base64 inside inert JSON.
    page = page.replace('</body>', scripts + marker + '__DCSMAP_PAYLOAD__' + '</script><script>'
        + 'window.DCSReplay.openFile(window.DCSReplay.embeddedFile(document.documentElement.outerHTML));'
        + '</script></body>')
    prefix, suffix = page.split('__DCSMAP_PAYLOAD__')
    content = '"use strict";window.DCSReplayViewer=' + json.dumps({'prefix': prefix, 'suffix': suffix}, ensure_ascii=False, separators=(',', ':')) + ';\n'
    target = web / 'replay-viewer.js'
    if not target.exists() or target.read_text(encoding='utf-8') != content:
        target.write_text(content, encoding='utf-8', newline='\n')


RELEASE_FILES = (
    "dashboard.py",

    "chat.py",
    "combat.py",
    "map_transport.py",
    "DCSMapTelemetry.lua",
    "打开地图.cmd",
    "关闭地图.cmd",
    "README.md",
    "VERSION",
    "CHANGELOG.md",
    "README.en.md",
    "docs/MAINTENANCE.en.md",
    "docs/HANDOFF.zh-CN.md",
    "docs/PRIVACY.md",
    "docs/THIRD_PARTY.en.md",
    "docs/images/server-paused.jpg",
    "docs/images/server-offline.jpg",
    "THIRD_PARTY_NOTICES.txt",
    "THIRD_PARTY_AUDIT.json",
    "licenses/pydcs-LGPL-3.0.txt",
    "licenses/GPL-3.0.txt",
    "使用说明.txt",
    "地图图标对照.png",
    "DCS 图标素材预览.png",
    "DCS网页地图交接手册.md",
    "data/airfields.json",
    "data/dcs-unit-icons.json",
    "web/unit-icons.js",
    "web/index.html",
    "web/map.css",
    "web/map.js",
    "web/chat.js",
    "web/replay.js",
    "web/replay-media.js",
    "web/replay-viewer.js",
    "web/i18n.js",
    "web/icons/missile.png",
    "web/icons/missile.webp",
    "web/land.geojson",
)


def package(destination):
    destination = destination.resolve()
    if destination == PROJECT or destination.is_relative_to(PROJECT):
        raise ValueError("发布目录须位于地图源码目录之外")

    build_offline_viewer()
    icons = sorted(p for p in (PROJECT / "web" / "icons").glob("*.png") if (p.relative_to(PROJECT).as_posix() not in RELEASE_FILES))
    if not icons:
        raise FileNotFoundError("找不到地图图标")
    app_paths = [Path(name) for name in RELEASE_FILES]
    app_paths.extend(icon.relative_to(PROJECT) for icon in icons)
    python_zip = PYTHON_PACKAGE.read_bytes()
    if sha256(python_zip).hexdigest() != PYTHON_PACKAGE_SHA256:
        raise ValueError("Python 3.10.11 官方免安装包校验失败")

    destination.mkdir(parents=True, exist_ok=True)
    with ZipFile(BytesIO(python_zip)) as runtime, TemporaryDirectory(
        prefix=".dcsmap-release-", dir=destination
    ) as temporary:
        staging = Path(temporary)
        paths = app_paths + [PYTHON_DIRECTORY / name for name in runtime.namelist()]
        for path in (*paths, Path(ARCHIVE)):
            if not (destination / path).resolve().is_relative_to(destination):
                raise ValueError(f"发布目标位于目标目录之外：{path}")

        runtime.extractall(staging / PYTHON_DIRECTORY)
        for path in app_paths:
            target = staging / path
            target.parent.mkdir(parents=True, exist_ok=True)
            copyfile(release_source(path), target)
        archive = staging / ARCHIVE
        with ZipFile(archive, "w", ZIP_DEFLATED, compresslevel=6) as bundle:
            for path in paths:
                bundle.write(staging / path, path.as_posix())
        with ZipFile(archive) as bundle:
            if bundle.testzip() is not None:
                raise OSError("压缩包校验失败")

        for path in paths:
            target = destination / path
            target.parent.mkdir(parents=True, exist_ok=True)
            staged = staging / path
            if not target.is_file() or not cmp(staged, target, shallow=False):
                staged.replace(target)
        archive.replace(destination / ARCHIVE)
    return len(paths)


def main():
    parser = ArgumentParser(description="同步 DCS 网页地图发布目录及 ZIP 包")
    parser.add_argument("--destination", type=Path, default=DESTINATION, help="目标目录")
    args = parser.parse_args()
    try:
        count = package(args.destination)
    except (OSError, ValueError) as error:
        parser.exit(1, f"发布失败：{error}\n")
    print(f"已同步 {count} 个文件和 {ARCHIVE} 到 {args.destination.resolve()}")


if __name__ == "__main__":
    main()
