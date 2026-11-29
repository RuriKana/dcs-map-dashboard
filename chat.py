"""Public chat bridge. Text files only: never execute input as Lua or commands."""
from pathlib import Path
from urllib.parse import unquote, quote
from map_transport import HistoryLog
import json
import re
import secrets
import threading
import time


class ChatError(Exception):
    def __init__(self, status, message, retry_after=0):
        self.status, self.message, self.retry_after = status, message, retry_after


def parse_message(fields):
    if len(fields) != 9 or fields[0] != 'M':
        return None
    return dict(id=fields[1], timestamp=int(fields[2]), source=fields[3],
                name=unquote(fields[4])[:200], message=unquote(fields[5])[:2000], requestId=fields[6],
                channel=fields[7], target=unquote(fields[8])[:200])


class ChatBridge:
    def __init__(self, profile, running, sample_interval=1):
        if type(sample_interval) is not int or not 1 <= sample_interval <= 300:
            raise ValueError("sample_interval must be an integer from 1 to 300")
        self.send_interval = sample_interval
        self.logs = Path(profile) / 'Logs'
        self.running = running
        self.lock = threading.Lock()
        self.history = HistoryLog()
        self.clients = {}
        self.last_send = float("-inf")

    def snapshot(self, include_history=True):
        candidates = []
        for slot in (1, 2):
            try:
                path = self.logs / f'DCSMapChat.{slot}'
                if path.stat().st_size > 1200000:
                    continue
                lines = path.read_text(encoding='utf-8', errors='replace').splitlines()
                header = lines[0].split('\t')
                if len(header) != 5 or header[0] not in ('DCSCHAT1', 'DCSCHAT2', 'DCSCHAT3') or lines[-1] != 'DONE':
                    continue
                at, sequence = int(header[1]), int(header[3])
                if not re.fullmatch(r'[A-Za-z0-9_-]{1,80}', header[2]):
                    continue
                rows, results, players = [], [], []
                for line in lines[1:-1]:
                    fields = line.split('\t')
                    if include_history and (message := parse_message(fields)):
                        rows.append(message)
                    elif len(fields) == 3 and fields[0] == 'A':
                        results.append({'id': fields[1], 'status': fields[2]})
                    elif len(fields) == 5 and fields[0] == 'P' and fields[1].isdigit() and fields[3] in ('0', '1', '2'):
                        players.append({'id': int(fields[1]), 'name': unquote(fields[2])[:200],
                                        'side': int(fields[3]), 'key': fields[4]})
                candidates.append((sequence, path.stat().st_mtime_ns, at, header[2], header[4], rows, results[-50:], players, header[0]))
            except (OSError, ValueError, IndexError):
                continue
        if not candidates:
            return {'sendInterval': self.send_interval, 'ready': False, 'messages': [], 'results': [], 'players': [], 'channels': False, 'session': '', 'reason': '等待新版聊天 Hook，请更新并重启 DCS'}
        # A new Hook session starts sequence numbering again; choose the most recent write.
        _, _, at, session, state, rows, results, players, schema = max(candidates, key=lambda v: (v[2], v[1]))
        if include_history and schema == 'DCSCHAT3':
            rows = list(self.history.read(self.logs / 'DCSMapChatHistory', 'DCSCHATHISTORY1\t' + session, parse_message))
        ready = -2 <= time.time() - at <= 10 and state == 'ONLINE' and self.running() is not False
        return {'sendInterval': self.send_interval, 'ready': ready, 'messages': rows, 'results': results, 'session': session, 'players': players if ready else [],
                'channels': schema in ('DCSCHAT2', 'DCSCHAT3'),
                'reason': '' if ready else '服务器或聊天 Hook 未就绪，暂不能发送'}

    def send(self, message, peer, channel='public', target=None, recipient_key=''):
        if not isinstance(message, str):
            raise ChatError(400, '请输入消息文字')
        message = message.strip()
        if not message or len(message) > 200 or any(ord(c) < 32 or ord(c) == 127 for c in message):
            raise ChatError(400, '消息须为 1～200 字，不能包含换行或控制字符')
        if channel not in ('public', 'coalition', 'private'):
            raise ChatError(400, '请选择公开、阵营或私聊')
        with self.lock:
            state = self.snapshot(include_history=False)
            if not state['ready']:
                raise ChatError(503, state['reason'])
            if channel != 'public' and not state['channels']:
                raise ChatError(503, '阵营和私聊发送需要加载新版 Hook，请重启 DCS')
            if channel == 'coalition' and (type(target) is not int or target not in (1, 2)):
                raise ChatError(400, '请选择红方或蓝方')
            if channel == 'private':
                if (type(target) is not int or not isinstance(recipient_key, str)
                        or not any(p['id'] == target and p['key'] == recipient_key for p in state['players'])):
                    raise ChatError(409, '收件人已离线或发生变化，请重新选择')
            else:
                recipient_key = ''
            if channel == 'public':
                target = 0
            now = time.time()
            clock = time.monotonic()
            retry_after = max(self.send_interval - (clock - self.clients.get(peer, float('-inf'))),
                              1 - (clock - self.last_send))
            if retry_after > 0:
                raise ChatError(429, '发送过快，请稍后再试', retry_after)
            self.clients = {k: v for k, v in self.clients.items() if clock - v < max(60, self.send_interval)}
            if len(self.clients) >= 4096:
                raise ChatError(429, '聊天繁忙，请稍后再试')
            pending = []
            for path in self.logs.glob('DCSMapChatSend.*.txt'):
                if not re.fullmatch(r'DCSMapChatSend\.[0-9a-f]{32}\.txt', path.name):
                    continue
                try:
                    if now - path.stat().st_mtime > 15:
                        path.unlink()
                    else:
                        pending.append(path)
                except FileNotFoundError:
                    pass
            if len(pending) >= 20:
                raise ChatError(429, '待发送消息较多，请稍后再试')
            request_id = secrets.token_hex(16)
            if state['channels']:
                data = f'DCSCHATSEND2\t{int(now)}\t{state["session"]}\t{channel}\t{target}\t{recipient_key}\t{quote(message, safe="")}\n'
            else:
                data = f'DCSCHATSEND1\t{int(now)}\t{state["session"]}\t{quote(message, safe="")}\n'
            target = self.logs / f'DCSMapChatSend.{request_id}.txt'
            temporary = target.with_suffix('.tmp')
            try:
                # Binary write avoids Windows translating LF into CRLF.
                temporary.write_bytes(data.encode('utf-8'))
                temporary.replace(target)
            finally:
                temporary.unlink(missing_ok=True)
            self.clients[peer] = self.last_send = clock
            return {'id': request_id, 'queued': True, 'expiresIn': 15, 'sendInterval': self.send_interval}
