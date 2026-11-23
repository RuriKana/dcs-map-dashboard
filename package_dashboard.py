from argparse import ArgumentParser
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


RELEASE_FILES = (
    "dashboard.py",
    "chat.py",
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
    "DCS网页地图交接手册.md",
    "data/airfields.json",
    "web/index.html",
    "web/map.css",
    "web/map.js",
    "web/chat.js",
    "web/i18n.js",
    "web/icons/missile.png",
    "web/icons/missile.webp",
    "web/land.geojson",
)


def package(destination):
    destination = destination.resolve()
    if destination == PROJECT or destination.is_relative_to(PROJECT):
        raise ValueError("发布目录须位于地图源码目录之外")

    icons = sorted((PROJECT / "web" / "icons").glob("P910[0-9][0-9][0-9][0-9][0-9].png"))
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
