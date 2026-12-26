"""Persistent per-account conversation history for Trương Gia Hân.

The server is the source of truth. Browser localStorage may cache only the
currently selected conversation id; chat transcripts never depend on it.
"""
from __future__ import annotations

import json
import os
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    import cloud_sync  # optional
except Exception:  # pragma: no cover
    cloud_sync = None

_LOCK = threading.RLock()
_MAX_CONVERSATIONS = 100
_MAX_MESSAGES_PER_CONVERSATION = 2000
_MAX_TEXT = 12000
_CLOUD_KEY = "conversation_history"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _normalize_store(data: Any) -> dict[str, Any]:
    if not isinstance(data, dict):
        data = {}
    users = data.get("users")
    if not isinstance(users, dict):
        users = {}
    data["version"] = 1
    data["users"] = users
    return data


class ConversationHistoryStore:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)

    def _read(self) -> dict[str, Any]:
        with _LOCK:
            try:
                if self.path.exists():
                    return _normalize_store(json.loads(self.path.read_text(encoding="utf-8")))
            except Exception:
                pass
            if cloud_sync is not None:
                try:
                    restored = cloud_sync.pull_json(_CLOUD_KEY)
                    if isinstance(restored, dict):
                        data = _normalize_store(restored)
                        self._write(data)
                        return data
                except Exception:
                    pass
            return _normalize_store({})

    def _push_cloud(self, data: dict[str, Any]) -> None:
        if cloud_sync is None:
            return
        try:
            cloud_sync.push_json(_CLOUD_KEY, data)
        except Exception:
            pass

    def _write(self, data: dict[str, Any]) -> None:
        with _LOCK:
            payload = json.dumps(data, ensure_ascii=False, indent=2)
            self.path.write_text(payload, encoding="utf-8")
            if cloud_sync is not None:
                snapshot = json.loads(json.dumps(data, ensure_ascii=False))
                threading.Thread(target=self._push_cloud, args=(snapshot,), daemon=True).start()

    def _user_bucket(self, data: dict[str, Any], username: str) -> list[dict[str, Any]]:
        users = data.setdefault("users", {})
        bucket = users.setdefault(username, [])
        if not isinstance(bucket, list):
            bucket = []
            users[username] = bucket
        return bucket

    def create(self, username: str, title: str = "Cuộc trò chuyện mới") -> dict[str, Any]:
        username = str(username).strip()
        now = _now()
        item = {
            "id": str(uuid.uuid4()),
            "title": str(title or "Cuộc trò chuyện mới").strip()[:120],
            "created_at": now,
            "updated_at": now,
            "messages": [],
        }
        with _LOCK:
            data = self._read()
            bucket = self._user_bucket(data, username)
            bucket.insert(0, item)
            del bucket[_MAX_CONVERSATIONS:]
            self._write(data)
            return dict(item)

    def list(self, username: str) -> list[dict[str, Any]]:
        with _LOCK:
            data = self._read()
            bucket = self._user_bucket(data, username)
            rows = []
            for item in bucket:
                rows.append({
                    "id": item.get("id"),
                    "title": item.get("title") or "Cuộc trò chuyện",
                    "created_at": item.get("created_at"),
                    "updated_at": item.get("updated_at"),
                    "message_count": len(item.get("messages") or []),
                })
            rows.sort(key=lambda x: str(x.get("updated_at") or x.get("created_at") or ""), reverse=True)
            return rows

    def get(self, username: str, conversation_id: str) -> dict[str, Any] | None:
        with _LOCK:
            data = self._read()
            bucket = self._user_bucket(data, username)
            for item in bucket:
                if str(item.get("id")) == str(conversation_id):
                    return json.loads(json.dumps(item, ensure_ascii=False))
            return None

    def delete(self, username: str, conversation_id: str) -> bool:
        with _LOCK:
            data = self._read()
            bucket = self._user_bucket(data, username)
            before = len(bucket)
            bucket[:] = [x for x in bucket if str(x.get("id")) != str(conversation_id)]
            changed = len(bucket) != before
            if changed:
                self._write(data)
            return changed

    def append_message(self, username: str, conversation_id: str, role: str, text: str) -> dict[str, Any]:
        role = "user" if role == "user" else "assistant"
        text = str(text or "").strip()
        if not text:
            raise ValueError("Message cannot be empty")
        text = text[:_MAX_TEXT]
        now = _now()
        with _LOCK:
            data = self._read()
            bucket = self._user_bucket(data, username)
            target = next((x for x in bucket if str(x.get("id")) == str(conversation_id)), None)
            if target is None:
                raise KeyError("conversation_not_found")
            messages = target.setdefault("messages", [])
            messages.append({"id": str(uuid.uuid4()), "role": role, "text": text, "time": now})
            if len(messages) > _MAX_MESSAGES_PER_CONVERSATION:
                del messages[:-_MAX_MESSAGES_PER_CONVERSATION]
            if role == "user" and (not target.get("title") or target.get("title") == "Cuộc trò chuyện mới"):
                target["title"] = text[:80]
            target["updated_at"] = now
            bucket.sort(key=lambda x: str(x.get("updated_at") or ""), reverse=True)
            self._write(data)
            return {"ok": True, "conversation_id": conversation_id, "updated_at": now}

    def context_text(self, username: str, conversation_id: str, limit: int = 12) -> str:
        item = self.get(username, conversation_id)
        if not item:
            return ""
        messages = (item.get("messages") or [])[-max(1, int(limit)):]
        lines = []
        for message in messages:
            who = "USER" if message.get("role") == "user" else "HÂN"
            lines.append(f"{who}: {str(message.get('text') or '')[:3000]}")
        return "\n".join(lines)


HISTORY_DATA_DIR = Path(os.getenv("PERSISTENT_DATA_DIR", "").strip()).expanduser() if os.getenv("PERSISTENT_DATA_DIR", "").strip() else Path(__file__).resolve().parent / "data"
CONVERSATION_HISTORY = ConversationHistoryStore(HISTORY_DATA_DIR / "conversation_history.json")
