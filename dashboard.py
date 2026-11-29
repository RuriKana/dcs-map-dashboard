from functools import lru_cache
from hashlib import sha256
from http.client import HTTPConnection, HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zipfile import ZipFile
from urllib.parse import unquote, urlsplit
import argparse
import json
import math
import re
import time
import webbrowser
import threading
import os
import secrets
import subprocess
import sys
import tempfile
import socket
import ipaddress

PROJECT = Path(__file__).resolve().parent
# The official embeddable Python isolates sys.path from the script directory.
sys.path.insert(0, str(PROJECT))
from chat import ChatBridge, ChatError
from combat import combat_events, parse_combat_record
from map_transport import Resource, MapResponseCache, accepts, file_resource, html_resource, immutable_query, etag_matches
PROFILE = Path.home() / "Saved Games" / "DCS.dcs_serverrelease"
WEB = PROJECT / "web"
DEFAULT_WEB_PORT = 9088
WEB_PORT_SETTING = re.compile(r"^[ \t]*--[ \t]*WEB_PORT[ \t]*=[ \t]*(.*)$", re.MULTILINE)
DEFAULT_INTERVALS = {"SAMPLE_INTERVAL": 1, "WEB_REFRESH_INTERVAL": 1}
REFRESH_INTERVALS = DEFAULT_INTERVALS.copy()
INTERVAL_SETTING = re.compile(r"^[ \t]*local[ \t]+(SAMPLE_INTERVAL|WEB_REFRESH_INTERVAL)[ \t]*=[ \t]*([^\r\n]*)$", re.MULTILINE)
FIELD = re.compile(r'^\s*\["([A-Za-z_]+)"\]\s*=\s*(.+?)\s*,?\s*$')
OPEN = re.compile(r'^\s*\[(?:"([^"]+)"|(\d+))\]\s*=\s*(\{)?\s*$')
CLOSE = re.compile(r'^\s*\},?(?:\s*--.*)?$')
LOADED = re.compile(r'ASYNCNET .*?Loading mission:\s*"([^"]+\.miz)"', re.I)
SERVER_NAME = re.compile(r'^\s*\["name"\]\s*=\s*("(?:[^"\\]|\\.)*")', re.M)
MAP_ICON = re.compile(r"/icons/([A-Za-z0-9_-]+\.png)")
_LOG_PAUSE_LOCK = threading.Lock()
_LOG_PAUSE_CACHE = {}
_LOG_STATE_LINE = re.compile(rb"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d+\s+\w+\s+ASYNCNET\s+\([^)]*\):\s*(.*)$")



# pydcs exported transverse Mercator parameters, rounded to their exact map units.
PROJECTIONS = {"Caucasus": (33, -99517, -4998115), "Syria": (39, 282801, -3879866),
               "PersianGulf": (57, 75756, -2894933), "MarianaIslands": (147, 238418, -1491840)}
EARTH = 6378137.0
WGS84_ECCENTRICITY_SQUARED = 0.00669437999014


def georeference(x, z, terrain):
    """Invert the DCS WGS84 transverse Mercator grid, then use web map metres."""
    if terrain not in PROJECTIONS:
        return x, z
    meridian, east, north = PROJECTIONS[terrain]
    es = WGS84_ECCENTRICITY_SQUARED
    prime = es / (1 - es)
    mu = (x - north) / (0.9996 * EARTH * (1 - es/4 - 3*es**2/64 - 5*es**3/256))
    e1 = (1 - math.sqrt(1-es)) / (1 + math.sqrt(1-es))
    foot = (mu + (3*e1/2 - 27*e1**3/32)*math.sin(2*mu)
            + (21*e1**2/16 - 55*e1**4/32)*math.sin(4*mu)
            + 151*e1**3/96*math.sin(6*mu) + 1097*e1**4/512*math.sin(8*mu))
    sin, cos, tan = math.sin(foot), math.cos(foot), math.tan(foot)
    n = EARTH / math.sqrt(1-es*sin*sin)
    r = EARTH * (1-es) / (1-es*sin*sin)**1.5
    t, c, d = tan*tan, prime*cos*cos, (z-east)/(n*0.9996)
    lat = foot - n*tan/r*(d*d/2 - (5+3*t+10*c-4*c*c-9*prime)*d**4/24
                           + (61+90*t+298*c+45*t*t-252*prime-3*c*c)*d**6/720)
    lon = math.radians(meridian) + (d - (1+2*t+c)*d**3/6
           + (5-2*c+28*t-3*c*c+8*prime+24*t*t)*d**5/120) / cos
    lat = min(math.radians(85), max(math.radians(-85), lat))
    return EARTH*math.asinh(math.tan(lat)), EARTH*lon


@lru_cache(maxsize=8192)
def mgrs_from_map(north, east):
    """Convert Web Mercator metres to an MGRS reference for data without a DCS reference."""
    latitude = math.degrees(math.atan(math.sinh(north / EARTH)))
    longitude = (math.degrees(east / EARTH) + 180) % 360 - 180
    if not -80 <= latitude < 84:
        return None

    zone = int((longitude + 180) / 6) + 1
    if 56 <= latitude < 64 and 3 <= longitude < 12:
        zone = 32
    elif 72 <= latitude < 84 and 0 <= longitude < 42:
        zone = 31 if longitude < 9 else 33 if longitude < 21 else 35 if longitude < 33 else 37
    band = "CDEFGHJKLMNPQRSTUVWXX"[int((latitude + 80) / 8)]

    # Snyder's forward Transverse Mercator equations using the WGS84 ellipsoid and UTM scale.
    lat = math.radians(latitude)
    es = WGS84_ECCENTRICITY_SQUARED
    prime = es / (1 - es)
    sin_lat = math.sin(lat)
    radius = EARTH / math.sqrt(1 - es * sin_lat**2)
    tangent = math.tan(lat)**2
    correction = prime * math.cos(lat)**2
    arc = math.cos(lat) * math.radians(longitude - (6 * zone - 183))
    meridian_distance = EARTH * (
        (1 - es/4 - 3*es**2/64 - 5*es**3/256) * lat
        - (3*es/8 + 3*es**2/32 + 45*es**3/1024) * math.sin(2*lat)
        + (15*es**2/256 + 45*es**3/1024) * math.sin(4*lat)
        - (35*es**3/3072) * math.sin(6*lat)
    )
    easting = 500000 + 0.9996 * radius * (
        arc + (1 - tangent + correction) * arc**3/6
        + (5 - 18*tangent + tangent**2 + 72*correction - 58*prime) * arc**5/120
    )
    northing = 0.9996 * (meridian_distance + radius * math.tan(lat) * (
        arc**2/2 + (5 - tangent + 9*correction + 4*correction**2) * arc**4/24
        + (61 - 58*tangent + tangent**2 + 600*correction - 330*prime) * arc**6/720
    ))
    if latitude < 0:
        northing += 10000000

    columns = ("ABCDEFGH", "JKLMNPQR", "STUVWXYZ")[(zone - 1) % 3]
    rows = "ABCDEFGHJKLMNPQRSTUV"
    column = columns[int(easting) // 100000 - 1]
    row = rows[(int(northing) // 100000 + (5 if zone % 2 == 0 else 0)) % len(rows)]
    return f"{zone:02d}{band} {column}{row} {int(easting) % 100000:05d} {int(northing) % 100000:05d}"


def map_position(item, terrain, suffix=""):
    lat, lon = item.get("latitude"+suffix), item.get("longitude"+suffix)
    if isinstance(lat, (int,float)) and isinstance(lon, (int,float)) and -85 <= lat <= 85 and -180 <= lon <= 180:
        return EARTH*math.asinh(math.tan(math.radians(lat))), EARTH*math.radians(lon)
    return georeference(item["x"+suffix], item["z"+suffix], terrain)


def located(item, terrain):
    north, east = map_position(item, terrain)
    result = {**item, "north": north, "east": east}
    if not item.get("mgrs") and terrain in PROJECTIONS and "radius" not in item and "x2" not in item:
        result["mgrs"] = mgrs_from_map(north, east)
    if item.get("kind") == "W" and item["air"] and terrain in PROJECTIONS:
        heading = math.radians(item["heading"])
        # Project a point ahead so the arrow follows the flight direction on the north-up map.
        ahead_north, ahead_east = georeference(
            item["x"] + 100 * math.cos(heading),
            item["z"] + 100 * math.sin(heading),
            terrain,
        )
        result["heading"] = math.degrees(math.atan2(ahead_east - east, ahead_north - north))
    return result


def convex_hull(points):
    points = sorted(set(map(tuple,points)))
    if len(points) <= 1: return points
    def cross(o,a,b): return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    lower, upper = [], []
    for chain, sequence in ((lower,points),(upper,reversed(points))):
        for p in sequence:
            while len(chain)>=2 and cross(chain[-2],chain[-1],p)<=0: chain.pop()
            chain.append(p)
    return lower[:-1]+upper[:-1]


def apron_shapes(parking, terrain):
    groups = {}
    for spot in parking:
        groups.setdefault(spot["baseId"], []).append(spot)
    result = []
    for base, spots in groups.items():
        pending = set(range(len(spots)))
        while pending:
            cluster = [pending.pop()]
            i = 0
            while i < len(cluster):
                current = spots[cluster[i]]
                nearby = [j for j in pending if math.hypot(current["x"]-spots[j]["x"], current["z"]-spots[j]["z"]) <= 80]
                for j in nearby:
                    cluster.append(j)
                    pending.remove(j)
                i += 1
            points = [spots[j] for j in cluster]
            outline = []
            for p in points:
                north, east = map_position(p, terrain)
                pad = 12 / math.cos(math.atan(math.sinh(north/EARTH))) if terrain in PROJECTIONS or "latitude" in p else 12
                outline.extend((north+dx*pad,east+dz*pad) for dx,dz in ((-1,-1),(-1,1),(1,1),(1,-1)))
            result.append({"baseId": base, "points": convex_hull(outline), "approximate": True})
    return result


def resolve_mission(name):
    root = (PROFILE / "Missions").resolve()
    p = Path(name)
    p = (root / p if not p.is_absolute() else p).resolve()
    if p.is_relative_to(root) and p.suffix.lower() == ".miz" and p.is_file():
        return p
    return None


def latest_mission():
    log = PROFILE / "Logs" / "dcs.log"
    try:
        with log.open("rb") as f:
            f.seek(max(0, log.stat().st_size - 2_000_000))
            text = f.read(2_000_000).decode("utf-8", "replace")
        for name in reversed(LOADED.findall(text)):
            mission = resolve_mission(name)
            if mission:
                return mission
    except OSError:
        pass
    try:
        return max((PROFILE / "Missions").glob("*.miz"), key=lambda p: p.stat().st_mtime)
    except (OSError, ValueError):
        return None


def scalar(value):
    value = value.strip().removesuffix(",")
    if value.startswith('"') and value.endswith('"'):
        return value[1:-1].replace(r'\"', '"').replace(r'\\', '\\')
    if value in ("true", "false"):
        return value == "true"
    try:
        n = float(value)
        return n if abs(n) < 1e9 else None
    except ValueError:
        return None


def server_name():
    """Read the display name without evaluating the Lua configuration."""
    try:
        settings = PROFILE / "Config" / "serverSettings.lua"
        with settings.open(encoding="utf-8-sig", errors="replace") as handle:
            match = SERVER_NAME.search(handle.read(131072))
        if match:
            return scalar(match[1]) or "DCS 服务器"
    except OSError:
        pass
    return "DCS 服务器"


def bullseye_record(side, x, z, **coordinates):
    return {
        "id": f"B{side}", "kind": "B", "side": side,
        "name": "红方靶眼" if side == 1 else "蓝方靶眼", "type": "靶眼",
        "x": x, "z": z, "nativeKey": "P0091000347", **coordinates,
    }


@lru_cache(maxsize=6)
def mission_data(path, modified):
    zones, slots, units, ownership, bullseyes = [], {}, [], {}, {}
    mission_unit_names = {}
    theatre = ""
    group_units = {}
    with ZipFile(path) as archive:
        meta = archive.getinfo("mission")
        if meta.file_size > 40_000_000:
            raise ValueError("任务文件过大")
        with archive.open(meta) as file:
            keep = {"theatre", "x", "y", "name", "radius", "zoneId", "skill", "hidden",
                    "type", "heading", "lateActivation", "start_time", "category", "canCargo", "couldCargo", "unitId"}
            for route, fields in lua_tables(file, "mission", keep):
                if len(route) == 1:
                    theatre = fields.get("theatre")
                    continue
                if route[-2] == "group":
                    entries = group_units.pop(route, ())
                    # DCS may write group flags after its units table.
                    start = fields.get("start_time")
                    if fields.get("lateActivation") is True or (isinstance(start, float) and start > 0):
                        continue
                    kind = {"plane": "F", "helicopter": "H", "vehicle": "G", "ship": "S",
                            "train": "T", "static": "O"}.get(route[-3])
                    if kind is None:
                        continue
                    side = 2 if "blue" in route else 1 if "red" in route else 0
                    for unit in entries:
                        x, y = unit["x"], unit["y"]
                        unit_kind = "C" if kind == "O" and (unit.get("category") in ("Cargo","Cargos") or unit.get("canCargo") is True or unit.get("couldCargo") is True or unit.get("type") in CARGO_TYPES) else kind
                        if unit.get("skill") in ("Client", "Player"):
                            point = (round(x / 600), round(y / 600), side)
                            if point not in slots:
                                slots[point] = {"id": f"slot-{len(slots) + 1}", "name": unit.get("name") or "任务机位",
                                                "x": x, "z": y, "side": side, "count": 0}
                            slots[point]["count"] += 1
                        elif unit.get("lateActivation") is not True:
                            units.append({"id": f"planned-{len(units)}", "kind": unit_kind, "side": side, "x": x, "z": y,
                                          "name": unit.get("name") or "开局单位", "type": unit.get("type") or "",
                                          "heading": math.degrees(unit.get("heading") or 0),
                                          "alt": 0, "air": False, "planned": True})
                    continue
                if (len(route) == 10 and route[1] == "coalition" and route[3] == "country"
                        and route[-4] == "group" and route[-2] == "units"):
                    ident, unit_type, name = fields.get("unitId"), fields.get("type"), fields.get("name")
                    side = {"red": 1, "blue": 2, "neutrals": 0}.get(route[2])
                    if (side is not None and isinstance(ident, float) and 0 < ident < 1e12 and ident.is_integer()
                            and isinstance(unit_type, str) and isinstance(name, str) and name):
                        key = (int(ident), side, unit_type)
                        # Duplicate IDs for the same type/coalition cannot
                        # identify a unique mission unit.
                        if key in mission_unit_names and mission_unit_names[key] != name:
                            mission_unit_names[key] = ""
                        else:
                            mission_unit_names[key] = name
                x, y = fields.get("x"), fields.get("y")
                if not isinstance(x, float) or not isinstance(y, float):
                    continue
                if len(route) == 4 and route[1] == "coalition" and route[3] == "bullseye":
                    side = {"red": 1, "blue": 2}.get(route[2])
                    if side is not None and abs(x) < 1e9 and abs(y) < 1e9:
                        bullseyes[side] = bullseye_record(side, x, y)
                elif route[-2] == "units" and len(route) >= 5 and route[-4] == "group":
                    group_units.setdefault(route[:-2], []).append(fields)
                elif route[-2] == "zones" and fields.get("zoneId") is not None:
                    radius = fields.get("radius")
                    key = route[-1]
                    zones.append({"id": f"zone-{key}", "name": fields.get("name") or f"区域 {key}",
                                  "x": x, "z": y, "radius": radius if isinstance(radius, float) and 0 < radius <= 100000 else 0,
                                  "hidden": bool(fields.get("hidden"))})
        try:
            with archive.open("warehouses") as file:
                for route, fields in lua_tables(file, "warehouses", {"coalition"}):
                    if len(route) != 3 or route[1] != "airports" or not route[2].isdigit():
                        continue
                    side = {"BLUE": 2, "RED": 1, "NEUTRAL": 0}.get(str(fields.get("coalition")).upper())
                    if side is not None:
                        ownership[int(route[2])] = side
        except KeyError:
            pass
    return theatre or "未知", zones, list(slots.values()), units, ownership, bullseyes, mission_unit_names


def lua_tables(file, root, fields_to_keep):
    """Walk the plain-text tables written by the DCS mission editor."""
    stack = [(root, {})]
    pending = None
    for raw in file:
        line = raw.decode("utf-8", "replace")
        if pending is not None:
            if line.strip() == "{":
                stack.append((pending, {}))
                pending = None
                continue
            pending = None
        opening = OPEN.match(line)
        if opening:
            pending = opening[1] or opening[2]
            if opening[3]:
                stack.append((pending, {}))
                pending = None
        elif CLOSE.match(line) and len(stack) > 1:
            entry = tuple(key for key, _ in stack)
            _, fields = stack.pop()
            yield entry, fields
        elif field := FIELD.match(line):
            if field[1] in fields_to_keep:
                stack[-1][1][field[1]] = scalar(field[2])
    yield (root,), stack[0][1]


@lru_cache(maxsize=1)
def airfield_catalog():
    path = PROJECT / "data" / "airfields.json"
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def preview_airfields(terrain, ownership, units):
    airports = []
    for item in airfield_catalog().get(terrain, ()):
        airport_id = item["id"]
        airports.append({**item, "id": f"A{airport_id}", "side": ownership.get(airport_id, 0),
                         "type": "机场", "planned": True, "ownershipKnown": airport_id in ownership})
    for unit in units:
        subtype = unit["type"].casefold()
        if unit["kind"] == "O" and subtype in {"farp", "invisible farp", "single_helipad"}:
            airports.append({**unit, "id": f'A-{unit["id"]}', "type": "直升机坪", "ownershipKnown": True})
    return airports


def read_snapshot(path):
    if path.stat().st_size > 2_000_000:
        return None
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    if len(lines) < 2 or lines[-1] != "DONE":
        return None
    header = lines[0].split("\t")
    if len(header) != 4 or header[0] not in ("DCSMAP1", "DCSMAP2", "DCSMAP3"):
        return None
    epoch = int(header[1])
    if epoch > time.time() + 10:
        return None
    output = {"at": epoch, "missionPath": unquote(header[2]), "terrain": unquote(header[3]),
              "airbases": [], "players": [], "units": [], "runways": [], "parking": [], "bullseyes": {},
              "schema": header[0], "stopped": False}
    combat_rows = []
    combat_ready = False
    for line in lines[1:-1]:
        cols = line.split("\t")
        if cols[0] == "COMBAT_READY":
            if len(cols) == 1:
                combat_ready = True
            elif len(cols) == 3 and re.fullmatch(r"[A-Za-z0-9_-]{1,120}", cols[1]) and cols[2].isascii() and cols[2].isdigit():
                output["combatHistory"] = cols[1], int(cols[2])
                combat_ready = True
            continue
        if cols[0] == "COMBAT":
            if event := parse_combat_record(cols, epoch):
                combat_rows.append(event)
            continue
        if cols == ["STOPPED"]:
            output["stopped"] = True
            continue
        if cols == ["LOADING"]:
            output["loading"] = True
            continue
        if cols == ["PAUSED"]:
            output["paused"] = True
            output["pauseKnown"] = True
            continue
        if cols == ["RUNNING"]:
            output["paused"] = False
            output["pauseKnown"] = True
            continue
        if cols == ["AIRBASES_UNAVAILABLE"]:
            output["airbasesUnavailable"] = True
            continue
        if cols == ["PLAYERS_UNAVAILABLE"]:
            output["playersUnavailable"] = True
            continue
        if cols == ["UNITS_UNAVAILABLE"]:
            output["unitsUnavailable"] = True
            continue
        kind = cols[0]
        if kind == "ICON_CHECK" and len(cols) == 3:
            output["iconMissionAudit"] = {"types":int(cols[1]), "unresolved":[unquote(v) for v in cols[2].split("|") if v]}
            continue
        if kind == "R" and len(cols) in (8,12):
            _, ident, x, z, x2, z2, width, name = cols[:8]
            output["runways"].append({"baseId": "A"+ident, "x": float(x), "z": float(z),
                "x2": float(x2), "z2": float(z2), "width": float(width), "name": unquote(name)})
            if len(cols) == 12 and all(cols[i] for i in range(8,12)):
                output["runways"][-1].update(zip(("latitude","longitude","latitude2","longitude2"), map(float, cols[8:])))
            continue
        if kind == "K" and len(cols) in (6,8):
            _, ident, x, z, name, subtype = cols[:6]
            output["parking"].append({"id": "K"+ident+"-"+name, "baseId": "A"+ident,
                "x": float(x), "z": float(z), "name": unquote(name), "type": unquote(subtype)})
            if len(cols) == 8 and cols[6] and cols[7]:
                output["parking"][-1].update(latitude=float(cols[6]), longitude=float(cols[7]))
            continue
        if len(cols) not in (9, 10, 12, 14, 16, 18, 19) or kind not in "APFHGSTOCEMWB" or len(kind) != 1:
            return None
        _, ident, side, x, z, name, subtype, alt, air = cols[:9]
        entity = {"id": kind+ident, "kind": kind, "side": int(side), "x": float(x), "z": float(z),
                  "name": unquote(name), "type": unquote(subtype), "alt": float(alt), "air": air == "1",
                  "heading": float(cols[9]) if len(cols) >= 10 else 0}
        if len(cols) >= 12:
            speed = float(cols[10]) if cols[10] else None
            entity["speed"] = speed if speed is not None and 0 <= speed < 1e6 else None
            entity["mgrs"] = cols[11] or None
        if len(cols) >= 14:
            entity["iconRole"] = unquote(cols[12])[:64]
            if kind == "M":
                entity["author"] = unquote(cols[13])[:2000]
        if len(cols) >= 16 and cols[14] and cols[15]:
            entity.update(latitude=float(cols[14]), longitude=float(cols[15]))
        if len(cols) >= 18:
            entity["nativeKey"] = unquote(cols[16])[:128]
            entity["nativeKeySource"] = unquote(cols[17])[:32]
        if not all(abs(entity[k]) < 1e9 for k in ("x", "z", "alt", "heading")):
            return None
        if kind == "B":
            side = entity["side"]
            if side in (1, 2):
                coordinates = {k: entity[k] for k in ("mgrs", "latitude", "longitude") if k in entity}
                output["bullseyes"][side] = bullseye_record(side, entity["x"], entity["z"], **coordinates)
            continue
        output["airbases" if kind == "A" else "players" if kind == "P" else "units"].append(entity)
    if combat_ready:
        output["combatEvents"] = combat_rows
    return output


def player_roster(allow_stale=False):
    snapshots = []
    for slot in ("1", "2"):
        path = PROFILE / "Logs" / ("DCSMapRoster." + slot)
        try:
            stat = path.stat()
            if stat.st_size > 256_000:
                continue
            lines = path.read_text(encoding="utf-8", errors="replace").rstrip("\n").split("\n")
            if len(lines) < 2 or lines[-1] != "DONE":
                continue
            header = lines[0].split("\t")
            if len(header) != 4 or header[0] not in ("DCSROSTER1", "DCSROSTER2", "DCSROSTER3"):
                continue
            epoch, sequence = int(header[1]), int(header[2])
            if epoch > time.time() + 10:
                continue
            roster = []
            for row in lines[1:-1]:
                fields = row.split("\t")
                if len(fields) != ({"DCSROSTER1":2,"DCSROSTER2":3,"DCSROSTER3":5}[header[0]]):
                    raise ValueError("invalid player roster row")
                name, unit = fields[:2]
                entry = {"name": unquote(name), "unit": unquote(unit)}
                if len(fields) >= 3 and fields[2]:
                    entry["unitId"] = unquote(fields[2])
                if len(fields) == 5:
                    entry["side"] = int(fields[3])
                    if entry["side"] not in (0,1,2): raise ValueError("invalid roster coalition")
                    if fields[4] not in ("0","1"): raise ValueError("invalid spectator flag")
                    entry["spectator"] = fields[4] == "1"
                roster.append(entry)
            snapshots.append((epoch, stat.st_mtime_ns, sequence, header[3], roster))
        except (OSError, ValueError):
            continue
    if not snapshots:
        return None
    epoch, _, _, status, roster = max(snapshots, key=lambda sample: sample[:3])
    return roster if status == "ONLINE" and (allow_stale or time.time() - epoch <= telemetry_max_age()) else None


def telemetry_max_age():
    return max(20, REFRESH_INTERVALS["SAMPLE_INTERVAL"] * 3)


def process_profile(process):
    """Resolve the Saved Games instance without exposing process arguments in the API."""
    command = process.get("CommandLine")
    executable = process.get("ExecutablePath")
    if not command or not executable:
        return None
    match = re.search(r'(?:^|\s)-w\s*(?:"([^"]+)"|(\S+))', command, re.I)
    if match:
        value = Path(match[1] or match[2])
        return value.resolve() if value.is_absolute() else (Path.home() / "Saved Games" / value).resolve()
    try:
        variant = (Path(executable).parent.parent / "dcs_variant.txt").read_text(encoding="utf-8-sig").strip()
    except OSError:
        return None
    name = "DCS" + ("." + variant.replace(".", "") if variant else "")
    return (Path.home() / "Saved Games" / name).resolve()


def probe_dcs_process(profile):
    """Read the Windows process list and match the selected Saved Games profile."""
    key = os.path.normcase(str(profile.resolve()))
    command = (
        "[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); "
        "@(Get-CimInstance Win32_Process -Filter \"Name = 'DCS_server.exe' OR Name = 'DCS.exe'\" "
        "-ErrorAction Stop | Select-Object ExecutablePath,CommandLine) | ConvertTo-Json -Compress"
    )
    try:
        response = subprocess.run(
            ["powershell.exe", "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", command],
            capture_output=True, text=True, encoding="utf-8-sig", timeout=4,
            creationflags=subprocess.CREATE_NO_WINDOW, check=True,
        )
        processes = json.loads(response.stdout) if response.stdout.strip() else []
        if isinstance(processes, dict):
            processes = [processes]
        if isinstance(processes, list) and all(isinstance(process, dict) for process in processes):
            profiles = [process_profile(process) for process in processes]
            if any(
                item is not None and os.path.normcase(str(item)) == key for item in profiles
            ):
                return True
            if all(item is not None for item in profiles):
                return False
    except (OSError, ValueError, TypeError, subprocess.SubprocessError):
        pass
    return None


class DCSProcessStatus:
    """Refresh the process status independently of map and chat requests."""

    refresh_interval = 5
    max_age = 15

    def __init__(self, profile):
        self.profile = profile
        self._cached = (0.0, None)
        self._stop = threading.Event()
        self._thread = None
        if os.name == "nt":
            self._thread = threading.Thread(
                target=self._refresh, name="DCS process status", daemon=True,
            )
            self._thread.start()

    def running(self):
        confirmed_at, running = self._cached
        return running if time.monotonic() - confirmed_at < self.max_age else None

    def _refresh(self):
        while not self._stop.is_set():
            running = probe_dcs_process(self.profile)
            if running is not None:
                self._cached = (time.monotonic(), running)
            self._stop.wait(self.refresh_interval)

    def close(self):
        self._stop.set()
        if self._thread is not None:
            self._thread.join()


def log_pause_state(profile):
    """Compatibility for already-loaded Hooks without explicit pause state."""
    path = profile / "Logs" / "dcs.log"
    key = str(path.resolve())
    limit = 2_000_000
    with _LOG_PAUSE_LOCK:
        try:
            stat = path.stat()
            signature = (stat.st_ino, stat.st_size, stat.st_mtime_ns)
            previous = _LOG_PAUSE_CACHE.get(key)
            if previous and previous[0] == signature:
                return previous[2]
            with path.open("rb") as handle:
                session = handle.readline(128)
                append = (previous and previous[0][0] == stat.st_ino and previous[1] == session
                          and previous[0][1] <= stat.st_size and stat.st_size - previous[0][1] < limit)
                state = previous[2] if append else None
                start = max(0, previous[0][1] - 256) if append else max(0, stat.st_size - limit)
                handle.seek(start)
                for line in handle.read(limit + 256).splitlines():
                    if line.startswith(b"=== Log opened"):
                        state = None
                    event = _LOG_STATE_LINE.match(line)
                    if not event:
                        continue
                    message = event[1].lower()
                    if b"loading mission:" in message or b"simulation stopp" in message:
                        state = None
                    elif b"simulation paused" in message or b"state=sspaused" in message:
                        state = True
                    elif (b"simulation start" in message or b"simulation resumed" in message
                          or b"state=ssrunning" in message):
                        state = False
            _LOG_PAUSE_CACHE[key] = (signature, session, state)
            return state
        except OSError:
            _LOG_PAUSE_CACHE.pop(key, None)
            return None


# Native classification is audited for every current response, including the
# web service's first response, old telemetry and same-mission restarts.
NATIVE_ICONS = json.loads((PROJECT / "data/dcs-unit-icons.json").read_text(encoding="utf-8"))
CARGO_TYPES = frozenset(NATIVE_ICONS.get("cargoTypes", ()))

def audit_native_icons(layers, planned=()):
    units = [u for name in ("players","units","airbases") for u in layers[name] if u.get("kind") not in ("W","M")]
    unresolved, sources = set(), {}
    for unit in units:
        native = unit.get("nativeKey")
        if native not in NATIVE_ICONS["classes"]:
            native = NATIVE_ICONS["types"].get(unit.get("type"))
            if native: unit["nativeKeySource"] = "reference"
        cargo = unit.get("kind") == "C" or (unit.get("kind") == "O" and (unit.get("type") in CARGO_TYPES or native in ("P0091000351","P0091000352")))
        if cargo:
            unit["kind"] = "C"
            if not native:
                native = "P0091000352"
                unit["nativeKeySource"] = "cargo-class"
        if not native and unit in layers["airbases"]:
            native = "P0091000022" if unit.get("type")=="直升机坪" else "AirdromeClassNone"
            unit["nativeKeySource"] = "airbase-class"
        if native in NATIVE_ICONS["classes"]:
            unit["nativeKey"] = native
            source = unit.get("nativeKeySource") or "runtime"
            sources[source] = sources.get(source,0)+1
        else: unresolved.add(unit.get("type", ""))
    all_types={u.get("type") for u in units} | {u.get("type") for u in planned}
    unresolved.update(t for t in all_types if t and not NATIVE_ICONS["types"].get(t) and not any(u.get("type")==t and u.get("nativeKey") in NATIVE_ICONS["classes"] for u in units))
    return {"checked":len(units),"types":len(all_types),"unresolved":sorted(unresolved),"sources":sources}


def dashboard(process_running=None):
    samples = []
    for prefix in ("DCSMapSnapshotV2.", "DCSMapSnapshot."):
        for slot in ("1", "2"):
            path = PROFILE / "Logs" / (prefix + slot)
            try:
                if snap := read_snapshot(path):
                    samples.append((snap["at"], path.stat().st_mtime_ns, snap))
            except (OSError, ValueError):
                pass
    snap = max(samples, key=lambda item: (item[0], item[1]))[2] if samples else None
    fresh = bool(snap and time.time() - snap["at"] <= telemetry_max_age())
    pause_state = snap.get("paused", False) if snap and snap.get("pauseKnown") else log_pause_state(PROFILE)
    # A known running, paused instance can retain its frozen snapshot indefinitely.
    live = bool(process_running is not False and snap and not snap.get("stopped") and not snap.get("loading")
                and (fresh or (process_running is True and pause_state is True)))
    paused = bool(live and pause_state is True)
    server_running = process_running if process_running is not None else (True if fresh and not snap.get("stopped") else None)
    active_mission = resolve_mission(snap["missionPath"]) if live else None
    mission = active_mission or latest_mission()
    terrain, zones, slots, planned, ownership, bullseyes = "未知", [], [], [], {}, {}
    mission_unit_names = {}
    warning = None
    if mission:
        try:
            terrain, zones, slots, planned, ownership, bullseyes, mission_unit_names = mission_data(str(mission), mission.stat().st_mtime_ns)
        except (OSError, ValueError, KeyError, RuntimeError) as err:
            warning = "任务配置无法读取：" + type(err).__name__
    terrain = (snap["terrain"] if live else "") or terrain
    geographic = terrain in PROJECTIONS or bool(live and any(
        "latitude" in p for p in snap["airbases"] + snap["players"] + snap["units"]))
    if live:
        # An unrelated fallback mission or an unsupported projection must not
        # contribute points to a live geographic map.
        if active_mission is None or (geographic and terrain not in PROJECTIONS):
            bullseyes = {}
        runtime_bullseyes = {side: point for side, point in snap["bullseyes"].items()
                             if terrain in PROJECTIONS or not geographic or "latitude" in point}
        bullseyes = {**bullseyes, **runtime_bullseyes}
    live_airbases = snap["airbases"] if live else []
    airbases = live_airbases or preview_airfields(terrain, ownership, planned)
    parking = snap["parking"] if live else []
    runways = snap["runways"] if live else []
    for runway in runways:
        runway["north2"], runway["east2"] = map_position(runway, terrain, "2")
    aprons = apron_shapes(parking, terrain)
    layers = {"zones": zones, "slots": slots, "players": snap["players"] if live else [],
              "units": snap["units"] if live else planned, "airbases": airbases,
              "runways": runways, "parking": parking, "bullseyes": list(bullseyes.values())}
    icon_audit = audit_native_icons(layers, planned)
    if live and snap.get("iconMissionAudit"): icon_audit["mission"]=snap["iconMissionAudit"]
    # A preview mission may differ from the active mission; only the
    # active mission can resolve names by mission unit ID.
    event_names = mission_unit_names if active_mission is not None else None
    return {"combatEvents": combat_events(PROFILE, snap, event_names) if live else None,
            "iconAudit":icon_audit,"serverName": server_name(), "playerRoster": player_roster(allow_stale=paused) if server_running is not False else None,
            "serverRunning": server_running, "paused": paused,
            "pauseSource": "snapshot" if snap and snap.get("pauseKnown") else "log" if pause_state is not None else None,
            "loading": bool(process_running is not False and fresh and snap.get("loading")),
            "missionStopped": bool(snap and snap.get("stopped")),
            "refreshInterval": REFRESH_INTERVALS["WEB_REFRESH_INTERVAL"],
            "live": live, "expanded": bool(live and snap["schema"] in ("DCSMAP2", "DCSMAP3")),
            "geographic": geographic, "timestamp": snap["at"] if snap else None,
            "mission": mission.stem if mission else "未找到任务", "terrain": terrain, "warning": warning,
            "aprons": aprons, "airbasesFromMission": not live_airbases and bool(airbases),
            **{k: [located(v, terrain) for v in items] for k,items in layers.items()},
            "playersUnavailable": bool(live and snap.get("playersUnavailable")),
            "airbasesUnavailable": bool(live and snap.get("airbasesUnavailable")),
            "unitsUnavailable": bool(live and snap.get("unitsUnavailable"))}


class MapHTTPServer(ThreadingHTTPServer):
    request_queue_size = 128
    process_status = None

    def server_close(self):
        try:
            super().server_close()
        finally:
            if self.process_status is not None:
                self.process_status.close()


class DualStackHTTPServer(MapHTTPServer):
    address_family = socket.AF_INET6

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


def create_server(port):
    if socket.has_dualstack_ipv6():
        server = DualStackHTTPServer(("::", port), Handler)
    else:
        print("当前系统不支持 IPv6 双栈，地图仅监听 IPv4。", flush=True)
        server = MapHTTPServer(("0.0.0.0", port), Handler)
    server.process_status = DCSProcessStatus(PROFILE)
    server.chat_bridge = ChatBridge(PROFILE, server.process_status.running, REFRESH_INTERVALS["SAMPLE_INTERVAL"])
    server.chat_token = secrets.token_urlsafe(32)
    server.map_response = MapResponseCache()
    return server


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 15
    disable_nagle_algorithm = True
    def local_control_allowed(self):
        peer = ipaddress.ip_address(self.client_address[0])
        peer = getattr(peer, "ipv4_mapped", None) or peer
        return (str(peer) == "127.0.0.1"
                and self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}")

    def send_resource(self, status, resource, kind, cache="no-store", conditional=False, vary_accept=False):
        zipped = resource.gzip is not None and accepts(self.headers.get("Accept-Encoding", ""), "gzip")
        body = resource.gzip if zipped else resource.raw
        etag = resource.gzip_etag if zipped else resource.etag
        not_modified = conditional and etag_matches(self.headers.get("If-None-Match", ""), etag)
        self.send_response(304 if not_modified else status)
        self.send_header("Content-Type", kind)
        if not not_modified:
            self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("Vary", "Accept-Encoding, Accept" if vary_accept else "Accept-Encoding")
        if conditional:
            self.send_header("ETag", etag)
        if zipped:
            self.send_header("Content-Encoding", "gzip")
        if self.close_connection:
            self.send_header("Connection", "close")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self' https://tile.openstreetmap.org https://a.tile.opentopomap.org https://maps.dcsolympus.com; img-src 'self' data: blob: https://tile.openstreetmap.org https://a.tile.opentopomap.org https://maps.dcsolympus.com; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'")
        self.end_headers()
        if not not_modified:
            self.wfile.write(body)

    def respond_json(self, status, data):
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.send_resource(status, Resource(raw), "application/json; charset=utf-8")

    def chat_post(self):
        try:
            origin = self.headers.get("Origin")
            if (origin and (urlsplit(origin).scheme not in ("http", "https")
                            or urlsplit(origin).netloc != self.headers.get("Host"))):
                raise ChatError(403, "请从地图网页发送消息")
            if not secrets.compare_digest(self.headers.get("X-DCSMap-Chat", ""), self.server.chat_token):
                raise ChatError(403, "页面已更新，请刷新后发送")
            if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
                raise ChatError(415, "仅支持 JSON 消息")
            length = self.headers.get("Content-Length", "")
            if self.headers.get("Transfer-Encoding") or not length.isdigit() or not 1 <= int(length) <= 2048:
                raise ChatError(400, "消息长度无效")
            self.connection.settimeout(3)
            body = self.rfile.read(int(length))
            if len(body) != int(length):
                raise ChatError(400, "消息未完整接收")
            data = json.loads(body)
            if not isinstance(data, dict):
                raise ChatError(400, "消息格式无效")
            peer = ipaddress.ip_address(self.client_address[0])
            peer = getattr(peer, "ipv4_mapped", None) or peer
            self.respond_json(202, self.server.chat_bridge.send(data.get("message"), str(peer),
                              data.get("channel", "public"), data.get("target"), data.get("recipientKey", "")))
        except ChatError as error:
            self.respond_json(error.status, {"error": error.message, "retryAfter": error.retry_after})
        except (ValueError, UnicodeError, TimeoutError):
            self.respond_json(400, {"error": "消息格式无效或接收超时"})
        except OSError:
            self.respond_json(503, {"error": "聊天文件暂不可写，请检查服务器日志目录"})

    def do_POST(self):
        # Rejected or partially read POST bodies cannot become another keep-alive request.
        self.close_connection = True
        if self.path == "/api/chat":
            self.chat_post()
            return
        expected = f"127.0.0.1:{self.server.server_port}"
        if (not self.local_control_allowed()
                or self.headers.get("Origin") not in (None, f"http://{expected}")
                or not secrets.compare_digest(self.headers.get("X-DCSMap-Token", ""), self.server.control_token)):
            self.send_error(403)
            return
        if self.path != "/api/shutdown":
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", "16")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b'{"stopped":true}')
        self.wfile.flush()
        threading.Thread(target=self.server.shutdown, daemon=True).start()

    def do_GET(self):
        if self.path == "/api/chat":
            state = {**self.server.chat_bridge.snapshot(), "token": self.server.chat_token}
            raw = json.dumps(state, ensure_ascii=False, separators=(',', ':')).encode("utf-8")
            self.send_resource(200, Resource(raw), "application/json; charset=utf-8")
            return
        if self.path == "/api/control":
            if not self.local_control_allowed():
                self.send_error(403)
                return
            raw = json.dumps({"app": "DCSMap", "token": self.server.control_token, "pid": os.getpid()}).encode("utf-8")
            self.send_resource(200, Resource(raw, compress=False), "application/json; charset=utf-8")
            return
        if self.path == "/api/map":
            resource = self.server.map_response.get(PROFILE, lambda: dashboard(self.server.process_status.running()))
            self.send_resource(200, resource, "application/json; charset=utf-8")
            return
        url = urlsplit(self.path)
        entry = {"/": ("index.html", "text/html"), "/map.css": ("map.css", "text/css"),
                 "/unit-icons.js": ("unit-icons.js", "text/javascript"), "/map.js": ("map.js", "text/javascript"), "/chat.js": ("chat.js", "text/javascript"),
                 "/i18n.js": ("i18n.js", "text/javascript"), "/replay.js": ("replay.js", "text/javascript"), "/replay-media.js": ("replay-media.js", "text/javascript"), "/replay-viewer.js": ("replay-viewer.js", "text/javascript"), "/land.geojson": ("land.geojson", "application/geo+json")}.get(url.path)
        vary_accept = False
        if icon := MAP_ICON.fullmatch(url.path):
            entry = ("icons/" + icon[1], "image/png")
            if icon[1] == "missile.png":
                vary_accept = True
                if accepts(self.headers.get("Accept", ""), "image/webp") and (WEB / "icons/missile.webp").is_file():
                    entry = ("icons/missile.webp", "image/webp")
        if not entry or not (WEB / entry[0]).is_file():
            self.send_error(404)
            return
        name, kind = entry
        image = kind.startswith("image/")
        resource = html_resource(WEB) if name == "index.html" else file_resource(WEB / name, compress=not image)
        cache = "private, no-cache"
        if immutable_query(url.query, resource):
            cache = "private, max-age=31536000, immutable"
        elif image:
            cache = "private, max-age=86400"
        if not image:
            kind += "; charset=utf-8"
        self.send_resource(200, resource, kind, cache, conditional=True, vary_accept=vary_accept)

    def log_message(self, *args):
        pass


def configured_refresh_intervals(profile):
    hook = profile / "Scripts" / "Hooks" / "DCSMapTelemetry.lua"
    try:
        script = hook.read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        return DEFAULT_INTERVALS.copy()
    settings, seen = DEFAULT_INTERVALS.copy(), set()
    for name, raw in INTERVAL_SETTING.findall(script):
        value = raw.partition("--")[0].strip()
        if name in seen or not re.fullmatch(r"[0-9]{1,3}", value) or not 1 <= int(value) <= 300:
            raise ValueError(f"{hook} 中 {name} 只能设置一次，须为 1 到 300 的整数秒")
        seen.add(name)
        settings[name] = int(value)
    return settings


def configured_web_port(profile):
    hook = profile / "Scripts" / "Hooks" / "DCSMapTelemetry.lua"
    try:
        script = hook.read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        return DEFAULT_WEB_PORT
    settings = WEB_PORT_SETTING.findall(script)
    if not settings:
        return DEFAULT_WEB_PORT
    value = settings[0].partition("--")[0].strip()
    if len(settings) != 1 or not re.fullmatch(r"[0-9]{1,5}", value) or not 1 <= int(value) <= 65535:
        raise ValueError(f"{hook} 中只能有一个 WEB_PORT 设置，端口须为 1 到 65535 的整数")
    return int(value)


def dashboard_is_running(port):
    connection = HTTPConnection("127.0.0.1", port, timeout=2)
    try:
        connection.request("GET", "/api/map")
        response = connection.getresponse()
        if response.status != 200:
            return False
        data = json.load(response)
        return isinstance(data, dict) and {"terrain", "zones", "serverName"} <= data.keys()
    except (OSError, HTTPException, ValueError):
        return False
    finally:
        connection.close()


def control_request(port, stop=False):
    connection = HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        connection.request("GET", "/api/control")
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError("当前地图服务不支持关闭，请先在原窗口按 Ctrl+C，再用新版启动器打开")
        data = json.load(response)
        if data.get("app") != "DCSMap" or not isinstance(data.get("token"), str):
            raise ValueError("该端口不是支持关闭的地图服务")
        if stop:
            connection.request("POST", "/api/shutdown", body=b"", headers={"X-DCSMap-Token": data["token"]})
            response = connection.getresponse()
            response.read()
            if response.status != 200:
                raise ValueError(f"关闭地图失败：HTTP {response.status}")
        return data
    finally:
        connection.close()


def start_background(port, profile, open_browser):
    if port and dashboard_is_running(port):
        if open_browser:
            webbrowser.open(f"http://127.0.0.1:{port}/")
        return
    log_dir = Path(tempfile.gettempdir()) / "DCSMap"
    log_dir.mkdir(parents=True, exist_ok=True)
    log_path = log_dir / f"dashboard-{port}.log"
    command = [sys.executable, "-B", str(PROJECT / "dashboard.py"), "--profile", str(profile), "--port", str(port)]
    with log_path.open("ab") as log:
        process = subprocess.Popen(command, cwd=PROJECT, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
                                   creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
    for _ in range(100):
        if process.poll() is not None:
            raise ValueError(f"后台启动失败，详情见 {log_path}")
        try:
            control_request(port)
        except (OSError, HTTPException, ValueError):
            time.sleep(.1)
        else:
            if open_browser:
                webbrowser.open(f"http://127.0.0.1:{port}/")
            return
    process.terminate()
    process.wait(timeout=5)
    raise ValueError(f"后台启动超时，详情见 {log_path}")


def main():
    global PROFILE, REFRESH_INTERVALS
    cli = argparse.ArgumentParser(description="DCS 服务器地图")
    cli.add_argument("--profile", type=Path, default=PROFILE)
    cli.add_argument("--port", type=int, help="覆盖所选专服 Hook 中的 WEB_PORT")
    cli.add_argument("--open", action="store_true")
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument("--background", action="store_true", help="在后台启动，启动器随后退出")
    mode.add_argument("--stop", action="store_true", help="关闭所选端口的地图服务")
    opts = cli.parse_args()
    PROFILE = opts.profile.resolve()
    try:
        port = opts.port if opts.port is not None else configured_web_port(PROFILE)
        REFRESH_INTERVALS = configured_refresh_intervals(PROFILE)
    except (OSError, ValueError) as error:
        cli.error(str(error))
    if not 0 <= port <= 65535:
        cli.error("--port 必须是 0 到 65535 的整数")
    if (opts.background or opts.stop) and port == 0:
        cli.error("后台启动和关闭须指定固定端口，不能使用 --port 0")
    if opts.stop:
        try:
            control_request(port, stop=True)
        except ConnectionRefusedError:
            print("地图服务未运行。")
            return
        except (OSError, HTTPException, ValueError) as error:
            cli.error(str(error))
        print("已关闭地图服务。")
        return
    if opts.background:
        try:
            start_background(port, PROFILE, opts.open)
        except (OSError, ValueError) as error:
            cli.error(str(error))
        return
    if opts.open and port and dashboard_is_running(port):
        webbrowser.open(f"http://127.0.0.1:{port}/")
        return
    try:
        server = create_server(port)
    except OSError as error:
        if opts.open and port and dashboard_is_running(port):
            webbrowser.open(f"http://127.0.0.1:{port}/")
            return
        cli.error(f"无法监听地图端口 {port}（{error}）")
    with server:
        server.control_token = secrets.token_urlsafe(32)
        url = f"http://127.0.0.1:{server.server_port}/"
        print(url, flush=True)
        if opts.open:
            threading.Timer(0.5, webbrowser.open, args=(url,)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
