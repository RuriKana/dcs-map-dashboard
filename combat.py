"""Mission event decoding and conservative DCS ground-kill recovery."""

from collections import OrderedDict
from datetime import datetime, timezone
from math import isfinite
from threading import Lock
from urllib.parse import unquote
from map_transport import HistoryLog
import re


EVENT_TYPES = {"hit", "kill", "death", "ejection", "crash"}
TWO_ACTORS = {"hit", "kill"}
LEGACY_EVENT_WINDOW = 200
LOG_RECORD = re.compile(rb"\bScripting \(Main\): event:type=(mission start|mission end|dead|score)(?:,|$)")
LOG_FIELDS = re.compile(rb"(?:^|,)([A-Za-z_0-9]+)=([^,\r\n]*)")


def positive_int(value, limit=16):
    return int(value) if 0 < len(value) <= limit and value.isascii() and value.isdecimal() and int(value) else None


def parse_combat_record(cols, epoch=None):
    # The old format contains no DCS object identifiers or model time.
    if len(cols) not in (10, 13) or cols[0] != "COMBAT":
        return None
    _, ident, stamp, kind, a_side, a_name, a_type, b_side, b_name, b_type, *meta = cols
    sequence, timestamp = positive_int(ident), positive_int(stamp, 11)
    if sequence is None or timestamp is None or (epoch is not None and timestamp > epoch + 10) or kind not in EVENT_TYPES:
        return None
    if a_side not in ("0", "1", "2") or not a_type:
        return None
    if kind in TWO_ACTORS and (b_side not in ("0", "1", "2") or not b_type):
        return None
    event = {"id": f"{timestamp}-{sequence}", "timestamp": timestamp, "kind": kind,
             "attacker": {"side": int(a_side), "name": unquote(a_name)[:512], "type": unquote(a_type)[:512]}}
    if kind in TWO_ACTORS:
        event["target"] = {"side": int(b_side), "name": unquote(b_name)[:512], "type": unquote(b_type)[:512]}
    if meta:
        attacker, target, sim_time = meta
        event["_actorId"] = positive_int(attacker)
        event["_targetId"] = positive_int(target)
        try:
            sim_time = float(sim_time)
            if isfinite(sim_time) and 0 <= sim_time < 1e9:
                event["_modelTime"] = sim_time
        except ValueError:
            pass
    return event


class GroundKillLog:
    """Follow complete lines in the selected profile's current dcs.log."""

    def __init__(self):
        self.lock = Lock()
        self.path = self.session = None
        self.offset = 0
        self.reset_mission()

    def reset_mission(self, started=False):
        self.started = started
        self.dead = OrderedDict()
        self.kills = OrderedDict()

    @staticmethod
    def log_actor(fields):
        oid = positive_int(fields.get("initiator_object_id", ""))
        model = fields.get("initiator_unit_type", "")[:512]
        side = fields.get("initiator_coalition")
        if oid is None or not model or side not in ("0", "1", "2"):
            return None
        mission_id = positive_int(fields.get("initiatorMissionID", ""))
        return {"id": oid, "type": model, "side": int(side), "missionId": mission_id}

    def record(self, line):
        match = LOG_RECORD.search(line)
        if not match:
            return
        kind = match[1]
        if kind in (b"mission start", b"mission end"):
            self.reset_mission(kind == b"mission start")
            return
        if not self.started:
            return
        fields = {key.decode("ascii"): value.decode("utf-8", "replace")
                  for key, value in LOG_FIELDS.findall(line[match.end():])}
        ident, model_time = positive_int(fields.get("event_id", "")), fields.get("t")
        if not ident or not model_time:
            return
        actor = self.log_actor(fields)
        if not actor:
            return
        if kind == b"dead":
            self.dead[(ident, model_time)] = actor
            if len(self.dead) > 1024:
                self.dead.popitem(last=False)
            return

        # Restrict log fallback to ground kills with the verified sequence:
        # victim death, linked kill ID, score. Unlinked points are not kills.
        link = positive_int(fields.get("linked_event_id", ""))
        if fields.get("comment") != "ground" or link is None or ident != link + 1 or link in self.kills:
            return
        victim = self.dead.get((link - 1, model_time))
        if victim is None or actor["id"] == victim["id"]:
            return
        try:
            model_seconds = float(model_time)
            stamp = datetime.strptime(line[:23].decode("ascii"), "%Y-%m-%d %H:%M:%S.%f").replace(tzinfo=timezone.utc)
        except (UnicodeError, ValueError):
            return
        if not isfinite(model_seconds):
            return
        self.kills[link] = (int(stamp.timestamp() + .5), model_seconds, actor, victim)

    def read(self, path):
        with self.lock:
            try:
                with path.open("rb") as file:
                    stat = path.stat()
                    session = (stat.st_ino, file.readline(256))
                    if path != self.path or session != self.session or stat.st_size < self.offset:
                        self.reset_mission()
                        self.path, self.session = path, session
                        self.offset = 0
                    file.seek(self.offset)
                    for line in file:
                        if not line.endswith(b"\n"):
                            break
                        self.offset += len(line)
                        self.record(line)
            except OSError:
                self.reset_mission()
                self.offset, self.session = 0, None
            return tuple(self.kills.items())


_ground_kill_log = GroundKillLog()
_combat_history = HistoryLog()


def merge_mission_events(native, log_kills, snapshot_epoch, units=(), mission_unit_names=None, started=None):
    if native is None:
        return None
    by_id = {}
    for unit in units:
        ident = positive_int(unit["id"][1:])
        if ident:
            by_id[ident] = unit
    for event in native:
        for field, ident in (("attacker", event.get("_actorId")), ("target", event.get("_targetId"))):
            if ident and field in event:
                by_id[ident] = event[field]

    def actor_for(record):
        stored = by_id.get(record["id"], {})
        name = stored.get("name", "") if stored.get("type") == record["type"] and stored.get("side") == record["side"] else ""
        if (not name or name == record["type"]) and mission_unit_names is not None:
            key = (record.get("missionId"), record["side"], record["type"])
            name = mission_unit_names.get(key) or name
        return {"name": name[:512], "type": record["type"], "side": record["side"]}

    kills = [event for event in native if event["kind"] == "kill"]
    def signature(attacker, victim):
        return attacker["side"], attacker["type"], victim["side"], victim["type"]

    kill_index = {}
    for event in kills:
        key = signature(event["attacker"], event["target"])
        clock = "model" if "_modelTime" in event else "wall"
        moment = event.get("_modelTime", event["timestamp"])
        kill_index.setdefault((key, clock, int(moment)), []).append(event)
    # For old snapshots, protect the oldest retained row from being replayed
    # as a log fallback once the native ring has already wrapped.
    lower_bound = started if started is not None else native[0]["timestamp"] if len(native) >= LEGACY_EVENT_WINDOW else 0
    recovered = []
    for link, (stamp, model_seconds, attacker, victim) in log_kills:
        if not lower_bound <= stamp <= snapshot_epoch:
            continue
        matched = False
        key = signature(attacker, victim)
        candidates = (
            event for clock, moment in (("model", int(model_seconds)), ("wall", stamp))
            for offset in (-1, 0, 1) for event in kill_index.get((key, clock, moment + offset), ())
        )
        for event in candidates:
            actor_id, victim_id = event.get("_actorId"), event.get("_targetId")
            # DCS mission callbacks can pass mission unit IDs even when
            # dcs.log reports the separate runtime IDs for the same units.
            if (actor_id and actor_id not in (attacker["id"], attacker.get("missionId"))
                    or victim_id and victim_id not in (victim["id"], victim.get("missionId"))):
                continue
            if "_modelTime" in event:
                same_time = abs(event["_modelTime"] - model_seconds) <= .2
            else:
                same_time = abs(event["timestamp"] - stamp) <= 1
            if same_time:
                matched = True
                break
        if matched:
            continue
        recovered.append({"id": f"log-{stamp}-{link}", "timestamp": stamp, "kind": "kill",
                          "attacker": actor_for(attacker), "target": actor_for(victim),
                          "_targetId": victim["id"], "_targetMissionId": victim.get("missionId"), "_modelTime": model_seconds})

    kills += recovered
    deaths_by_target = {}
    for kill in kills:
        for target_id in {kill.get("_targetId"), kill.get("_targetMissionId")} - {None}:
            deaths_by_target.setdefault(target_id, []).append(kill)

    def already_counted(event):
        if event["kind"] != "death":
            return False
        for kill in deaths_by_target.get(event.get("_actorId"), ()):
            if (event["attacker"]["side"], event["attacker"]["type"]) != (kill["target"]["side"], kill["target"]["type"]):
                continue
            if "_modelTime" in event and "_modelTime" in kill:
                if abs(kill["_modelTime"] - event["_modelTime"]) <= 5:
                    return True
            elif abs(kill["timestamp"] - event["timestamp"]) <= 5:
                return True
        return False

    rows = [event for event in native if not already_counted(event)] + recovered
    if recovered:
        rows.sort(key=lambda event: (event["timestamp"], event.get("_modelTime", -1)))
    return [{k: v for k, v in event.items() if not k.startswith("_")} for event in rows]


def combat_events(profile, snapshot, mission_unit_names=None):
    native = snapshot.get("combatEvents")
    if native is None:
        return None
    started = None
    if history := snapshot.get("combatHistory"):
        session, started = history
        native = _combat_history.read(profile / "Logs" / "DCSMapCombatHistory", "DCSCOMBAT1\t" + session,
                                      parse_combat_record)
    recovered = _ground_kill_log.read(profile / "Logs" / "dcs.log")
    return merge_mission_events(native, recovered, snapshot["at"], snapshot["players"] + snapshot["units"],
                                mission_unit_names, started)
