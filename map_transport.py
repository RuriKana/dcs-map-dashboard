"""Bounded HTTP response caches and lossless transfer compression."""
from functools import lru_cache
from hashlib import sha256
from os import fstat
from pathlib import Path
from urllib.parse import parse_qs
import gzip
import json
import re
import threading
import time


class Resource:
    def __init__(self, raw, compress=True):
        self.raw = raw
        self.digest = sha256(raw).hexdigest()
        packed = gzip.compress(raw, compresslevel=5, mtime=0) if compress and len(raw) >= 512 else raw
        self.gzip = packed if len(packed) < len(raw) else None
        self.etag = '"' + self.digest + '"'
        self.gzip_etag = '"' + sha256(self.gzip).hexdigest() + '"' if self.gzip else self.etag


def accepts(header, token):
    values = {}
    for entry in header.lower().split(','):
        parts = entry.strip().split(';')
        try:
            quality = next((float(v.strip()[2:]) for v in parts[1:] if v.strip().startswith('q=')), 1.0)
        except ValueError:
            quality = 0
        values[parts[0].strip()] = quality
    return values.get(token, values.get('*', 0)) > 0


@lru_cache(maxsize=96)
def _file(path, modified, size, compress):
    return Resource(Path(path).read_bytes(), compress)


def file_resource(path, compress=True):
    stat = path.stat()
    return _file(str(path.resolve()), stat.st_mtime_ns, stat.st_size, compress)


@lru_cache(maxsize=8)
def _html(raw, versions):
    text = raw.decode('utf-8')
    for name, digest in versions:
        text = text.replace('"/' + name + '"', '"/' + name + '?v=' + digest + '"')
    return Resource(text.encode('utf-8'))


def html_resource(web):
    page = file_resource(web / 'index.html')
    versions = tuple((name, file_resource(web / name).digest[:16]) for name in ('map.css', 'i18n.js', 'unit-icons.js', 'map.js', 'chat.js', 'replay-media.js', 'replay.js', 'replay-viewer.js'))
    return _html(page.raw, versions)


def immutable_query(query, resource):
    values = parse_qs(query)
    return values.get('v') == [resource.digest[:16]]


def etag_matches(header, etag):
    return any(value.strip().removeprefix('W/') in ('*', etag) for value in header.split(','))


class HistoryLog:
    """Read only appended, complete rows for the selected telemetry session."""

    def __init__(self):
        self.lock = threading.Lock()
        self.key = None
        self.offset = 0
        self.rows = {}
        self.snapshot = ()

    def read(self, path, header, decode):
        expected = header.encode("ascii") + b"\n"
        with self.lock:
            try:
                with path.open("rb") as stream:
                    if stream.readline(len(expected) + 1) != expected:
                        return ()
                    stat = fstat(stream.fileno())
                    key = (path, stat.st_dev, stat.st_ino, expected)
                    if key != self.key or stat.st_size < self.offset:
                        self.key, self.offset = key, len(expected)
                        self.rows, self.snapshot = {}, ()
                    if stat.st_size == self.offset:
                        return self.snapshot
                    stream.seek(self.offset)
                    offset = self.offset
                    updates = {}
                    for line in stream:
                        if not line.endswith(b"\n"):
                            break
                        offset += len(line)
                        try:
                            row = decode(line[:-1].decode("utf-8", "replace").split("\t"))
                        except ValueError:
                            continue
                        if row and self.rows.get(row["id"]) != row:
                            updates[row["id"]] = row
                    stream.seek(0)
                    if stream.readline(len(expected) + 1) != expected:
                        return ()
                    self.offset = offset
                    if updates:
                        self.rows.update(updates)
                        self.snapshot = tuple(self.rows.values())
                    return self.snapshot
            except OSError:
                return self.snapshot if self.key and self.key[0] == path and self.key[3] == expected else ()


class MapResponseCache:
    """Coalesce simultaneous viewers; refresh on telemetry writes or after 200 ms."""
    def __init__(self):
        self.lock = threading.Lock()
        self.at = 0
        self.key = None
        self.value = None

    def get(self, profile, loader):
        names = ['DCSMapSnapshotV2.1', 'DCSMapSnapshotV2.2', 'DCSMapSnapshot.1', 'DCSMapSnapshot.2',
                 'DCSMapRoster.1', 'DCSMapRoster.2', 'DCSMapCombatHistory', 'dcs.log']
        signatures = []
        for name in names:
            try:
                stat = (profile / 'Logs' / name).stat()
                signatures.append((name, stat.st_mtime_ns, stat.st_size))
            except OSError:
                signatures.append((name, None, None))
        key = (str(profile), tuple(signatures))
        with self.lock:
            if self.value is None or key != self.key or time.monotonic() - self.at >= .2:
                data = json.dumps(loader(), ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')
                self.value = Resource(data)
                self.key = key
                self.at = time.monotonic()
            return self.value
