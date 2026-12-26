from __future__ import annotations

"""Hệ thống xã hội của Hân: tìm bạn, kết bạn, quyền chia sẻ và hòm thư.

Thiết kế: module/router độc lập, không thay thế hệ auth hiện tại. Tài khoản vẫn
được xác thực bằng auth_core._require_account(). Database xã hội nằm trong
Supabase qua service key ở backend; trình duyệt không truy cập trực tiếp bảng.
"""

import hashlib
import json
import os
from pathlib import Path
from typing import Any
from urllib.parse import quote
import urllib.error
import urllib.request

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

import cloud_sync
from auth_core import _account_memory_id, _auth_status, _read_auth, _require_account, _normalize_username

router = APIRouter(prefix="/api/social", tags=["social"])

SOCIAL_TABLES = {
    "friend_requests",
    "friendships",
    "friend_permissions",
    "letters",
    "user_blocks",
}

DATA_DIR = Path(os.getenv("PERSISTENT_DATA_DIR", "")).expanduser() if os.getenv("PERSISTENT_DATA_DIR", "").strip() else Path(__file__).resolve().parent / "data"
MEMORY_FILE = DATA_DIR / "memory.json"


class FriendRequestCreate(BaseModel):
    recipient_username: str = Field(min_length=2, max_length=40)
    message: str = Field(default="", max_length=500)


class FriendPermissionsUpdate(BaseModel):
    can_view_profile: bool | None = None
    can_view_garden: bool | None = None
    can_view_personality: bool | None = None
    can_view_memories: bool | None = None
    can_use_shared_context_with_han: bool | None = None
    can_receive_letters: bool | None = None


class LetterCreate(BaseModel):
    recipient_username: str = Field(min_length=2, max_length=40)
    body: str = Field(default="", max_length=5000)
    attachment_url: str | None = Field(default=None, max_length=2000)
    attachment_type: str | None = Field(default=None, max_length=80)
    reply_to_id: str | None = Field(default=None, max_length=80)


class GardenSharePayload(BaseModel):
    snapshot: dict[str, Any] = Field(default_factory=dict)


def _sb_config() -> tuple[str, str, str]:
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = (os.getenv("SUPABASE_KEY", "") or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")).strip()  # ưu tiên SUPABASE_KEY, không có thì dùng khoá service role
    table = os.getenv("SUPABASE_TABLE", "han_kv_store").strip() or "han_kv_store"
    return url, key, table


def _sb_request(method: str, table: str, query: str = "", payload: Any | None = None) -> tuple[int, Any]:
    if table not in SOCIAL_TABLES:
        raise RuntimeError(f"Bảng xã hội không hợp lệ: {table}")
    base, key, _ = _sb_config()
    if not base or not key:
        raise HTTPException(status_code=503, detail="Supabase chưa được cấu hình cho hệ thống bạn bè.")
    url = f"{base}/rest/v1/{table}{query}"
    headers = {
        "apikey": key,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    if not key.startswith("sb_secret_"):  # khoá mới sb_secret_ không phải JWT nên chỉ gửi trong apikey
        headers["Authorization"] = f"Bearer {key}"
    if method in {"POST", "PATCH"}:
        headers["Prefer"] = "return=representation"
    body = None if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            raw = resp.read().decode("utf-8")
            try:
                return int(resp.status), json.loads(raw) if raw else None
            except json.JSONDecodeError:
                return int(resp.status), raw
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            body_obj = json.loads(raw)
        except Exception:
            body_obj = {"message": raw[:500]}
        raise HTTPException(status_code=502, detail=f"Supabase lỗi HTTP {exc.code}: {body_obj.get('message') or body_obj.get('hint') or raw[:240]}") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise HTTPException(status_code=503, detail=f"Không kết nối được Supabase: {exc}") from exc


def _rows(method: str, table: str, query: str, payload: Any | None = None) -> list[dict[str, Any]]:
    _status, data = _sb_request(method, table, query, payload)
    if data is None:
        return []
    if isinstance(data, list):
        return [x for x in data if isinstance(x, dict)]
    if isinstance(data, dict):
        return [data]
    return []


def _one(table: str, query: str) -> dict[str, Any] | None:
    rows = _rows("GET", table, query)
    return rows[0] if rows else None


def _q(value: str) -> str:
    return quote(str(value), safe="")


def _friendship_pair(a: str, b: str) -> tuple[str, str]:
    a, b = _normalize_username(a), _normalize_username(b)
    return (a, b) if a < b else (b, a)


def _get_account(username: str) -> dict[str, Any] | None:
    key = _normalize_username(username)
    with_path = _read_auth()
    item = with_path.get("users", {}).get(key)
    return item if isinstance(item, dict) else None


def _safe_public_profile(username: str) -> dict[str, Any] | None:
    account = _get_account(username)
    if not account:
        return None
    status = _auth_status(account)
    if not status["approved"] or not status["active"]:
        return None
    return {
        "username": _normalize_username(username),
        "display_name": str(account.get("display_name") or username)[:60],
        "avatar_data_url": account.get("avatar_data_url"),
        "online": bool(_safe_online(account.get("last_seen"))),
    }


def _safe_online(last_seen: Any) -> bool:
    if not last_seen:
        return False
    try:
        from datetime import datetime, timezone
        dt = datetime.fromisoformat(str(last_seen).replace("Z", "+00:00"))
        return (datetime.now(timezone.utc) - dt).total_seconds() <= 5 * 60
    except Exception:
        return False


def _is_blocked(a: str, b: str) -> bool:
    return bool(
        _one(
            "user_blocks",
            f"?select=blocker_username,blocked_username&or=(and(blocker_username.eq.{_q(a)},blocked_username.eq.{_q(b)}),and(blocker_username.eq.{_q(b)},blocked_username.eq.{_q(a)}))&limit=1",
        )
    )


def _get_friendship(a: str, b: str) -> dict[str, Any] | None:
    ua, ub = _friendship_pair(a, b)
    return _one("friendships", f"?select=*&user_a=eq.{_q(ua)}&user_b=eq.{_q(ub)}&limit=1")


def _get_permission(owner: str, friend: str) -> dict[str, Any] | None:
    friendship = _get_friendship(owner, friend)
    if not friendship or friendship.get("status") != "active":
        return None
    return _one(
        "friend_permissions",
        f"?select=*&friendship_id=eq.{_q(friendship['id'])}&owner_username=eq.{_q(owner)}&friend_username=eq.{_q(friend)}&limit=1",
    )


def _ensure_permissions(friendship_id: str, a: str, b: str) -> None:
    for owner, friend in ((a, b), (b, a)):
        if _one("friend_permissions", f"?select=id&friendship_id=eq.{_q(friendship_id)}&owner_username=eq.{_q(owner)}&friend_username=eq.{_q(friend)}&limit=1"):
            continue
        _rows(
            "POST",
            "friend_permissions",
            "",
            {
                "friendship_id": friendship_id,
                "owner_username": owner,
                "friend_username": friend,
                "can_receive_letters": True,
            },
        )


def _load_memory_profile(username: str) -> dict[str, Any]:
    key = hashlib.sha256(_account_memory_id(username).encode("utf-8")).hexdigest()[:24]
    try:
        if MEMORY_FILE.exists():
            data = json.loads(MEMORY_FILE.read_text(encoding="utf-8"))
            profile = (data.get("users") or {}).get(key)
            return profile if isinstance(profile, dict) else {}
    except Exception:
        pass
    return {}


def _sanitize_personality_state(profile: dict[str, Any]) -> dict[str, Any]:
    state = profile.get("personality_state") or {}
    if not isinstance(state, dict):
        return {}
    # Chỉ chia sẻ các trường định hướng phong cách; tuyệt đối không chia sẻ history/chat ở đây.
    allowed = {
        "preferred_address", "tone", "warmth", "humor", "directness", "formality",
        "emoji_level", "likes", "dislikes", "communication_style", "recent_messages",
    }
    out = {k: state[k] for k in allowed if k in state}
    if isinstance(out.get("recent_messages"), list):
        out["recent_messages"] = [str(x)[:180] for x in out["recent_messages"][-3:]]
    return out


def get_shared_context_for_ai(viewer_username: str, owner_username: str | None) -> dict[str, Any]:
    """Context nhỏ dành cho Hân; chỉ trả dữ liệu mà owner đã cấp quyền cho viewer."""
    if not owner_username:
        return {}
    viewer = _normalize_username(viewer_username)
    owner = _normalize_username(owner_username)
    if viewer == owner or _is_blocked(viewer, owner):
        return {}
    permission = _get_permission(owner, viewer)
    if not permission or not permission.get("can_use_shared_context_with_han"):
        return {}
    result: dict[str, Any] = {"username": owner}
    if permission.get("can_view_profile"):
        result["profile"] = _safe_public_profile(owner)
    if permission.get("can_view_personality"):
        result["personality"] = _sanitize_personality_state(_load_memory_profile(owner))
    if permission.get("can_view_garden"):
        try:
            result["garden"] = cloud_sync.pull_json(f"garden_share:{owner}") or {}
        except Exception:
            result["garden"] = {}
    return result


@router.get("/search")
def search_users(http_request: Request, q: str = Query(default="", max_length=60)) -> dict[str, Any]:
    current, _ = _require_account(http_request, consume_question=False)
    term = " ".join(str(q or "").strip().lower().split())
    if not term:
        return {"ok": True, "users": []}
    data = _read_auth()
    users = []
    for username, account in data.get("users", {}).items():
        if username == current or not isinstance(account, dict):
            continue
        status = _auth_status(account)
        if not status["approved"] or not status["active"]:
            continue
        hay = f"{username} {account.get('display_name','')}".lower()
        if term not in hay:
            continue
        if _is_blocked(current, username):
            continue
        profile = _safe_public_profile(username)
        if profile:
            users.append(profile)
        if len(users) >= 20:
            break
    return {"ok": True, "users": users}


@router.get("/friends")
def list_friends(http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    rows = _rows(
        "GET",
        "friendships",
        f"?select=*&status=eq.active&or=(user_a.eq.{_q(username)},user_b.eq.{_q(username)})&order=created_at.desc",
    )
    out = []
    for row in rows:
        friend = row["user_b"] if row["user_a"] == username else row["user_a"]
        if _is_blocked(username, friend):
            continue
        out.append({
            "friendship": row,
            "profile": _safe_public_profile(friend),
            "my_permissions": _get_permission(username, friend) or {},
            "their_permissions": _get_permission(friend, username) or {},
        })
    return {"ok": True, "friends": out}


@router.get("/requests")
def list_requests(http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    incoming = _rows("GET", "friend_requests", f"?select=*&recipient_username=eq.{_q(username)}&status=eq.pending&order=created_at.desc")
    outgoing = _rows("GET", "friend_requests", f"?select=*&requester_username=eq.{_q(username)}&status=eq.pending&order=created_at.desc")
    return {
        "ok": True,
        "incoming": [{"request": x, "profile": _safe_public_profile(x["requester_username"])} for x in incoming],
        "outgoing": [{"request": x, "profile": _safe_public_profile(x["recipient_username"])} for x in outgoing],
    }


@router.post("/requests")
def send_friend_request(payload: FriendRequestCreate, http_request: Request) -> dict[str, Any]:
    sender, _ = _require_account(http_request, consume_question=False)
    recipient = _normalize_username(payload.recipient_username)
    if sender == recipient:
        raise HTTPException(status_code=400, detail="Không thể kết bạn với chính mình.")
    if not _get_account(recipient):
        raise HTTPException(status_code=404, detail="Không tìm thấy người dùng này.")
    if _is_blocked(sender, recipient):
        raise HTTPException(status_code=403, detail="Lời mời này không thể gửi do cài đặt chặn.")
    if _get_friendship(sender, recipient):
        raise HTTPException(status_code=409, detail="Hai bạn đã là bạn bè rồi.")
    pending = _one(
        "friend_requests",
        f"?select=*&status=eq.pending&or=(and(requester_username.eq.{_q(sender)},recipient_username.eq.{_q(recipient)}),and(requester_username.eq.{_q(recipient)},recipient_username.eq.{_q(sender)}))&limit=1",
    )
    if pending:
        raise HTTPException(status_code=409, detail="Đã có một lời mời kết bạn đang chờ xử lý.")
    rows = _rows("POST", "friend_requests", "", {
        "requester_username": sender,
        "recipient_username": recipient,
        "message": payload.message.strip() or None,
    })
    return {"ok": True, "request": rows[0] if rows else {}}


@router.post("/requests/{request_id}/accept")
def accept_friend_request(request_id: str, http_request: Request) -> dict[str, Any]:
    recipient, _ = _require_account(http_request, consume_question=False)
    req = _one("friend_requests", f"?select=*&id=eq.{_q(request_id)}&recipient_username=eq.{_q(recipient)}&status=eq.pending&limit=1")
    if not req:
        raise HTTPException(status_code=404, detail="Không tìm thấy lời mời đang chờ.")
    requester = _normalize_username(req["requester_username"])
    if _is_blocked(recipient, requester):
        raise HTTPException(status_code=403, detail="Không thể chấp nhận vì đang chặn nhau.")
    existing = _get_friendship(recipient, requester)
    if existing:
        _rows("PATCH", "friend_requests", f"?id=eq.{_q(request_id)}", {"status": "accepted"})
        _ensure_permissions(existing["id"], recipient, requester)
        return {"ok": True, "friendship": existing}
    a, b = _friendship_pair(recipient, requester)
    rows = _rows("POST", "friendships", "", {"user_a": a, "user_b": b, "status": "active"})
    friendship = rows[0] if rows else _get_friendship(a, b)
    if not friendship:
        raise HTTPException(status_code=502, detail="Không tạo được quan hệ bạn bè.")
    _rows("PATCH", "friend_requests", f"?id=eq.{_q(request_id)}", {"status": "accepted"})
    _ensure_permissions(friendship["id"], a, b)
    return {"ok": True, "friendship": friendship}


@router.post("/requests/{request_id}/reject")
def reject_friend_request(request_id: str, http_request: Request) -> dict[str, Any]:
    recipient, _ = _require_account(http_request, consume_question=False)
    req = _one("friend_requests", f"?select=id&recipient_username=eq.{_q(recipient)}&status=eq.pending&id=eq.{_q(request_id)}&limit=1")
    if not req:
        raise HTTPException(status_code=404, detail="Không tìm thấy lời mời.")
    _rows("PATCH", "friend_requests", f"?id=eq.{_q(request_id)}", {"status": "rejected"})
    return {"ok": True}


@router.delete("/friends/{friend_username}")
def remove_friend(friend_username: str, http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    friend = _normalize_username(friend_username)
    friendship = _get_friendship(username, friend)
    if not friendship:
        raise HTTPException(status_code=404, detail="Không tìm thấy quan hệ bạn bè.")
    _rows("PATCH", "friendships", f"?id=eq.{_q(friendship['id'])}", {"status": "ended"})
    return {"ok": True}


@router.get("/permissions/{friend_username}")
def get_permissions(friend_username: str, http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    friend = _normalize_username(friend_username)
    if not _get_friendship(username, friend):
        raise HTTPException(status_code=404, detail="Hai tài khoản chưa là bạn bè.")
    return {
        "ok": True,
        "my_permissions": _get_permission(username, friend) or {},
        "their_permissions": _get_permission(friend, username) or {},
    }


@router.put("/permissions/{friend_username}")
def update_permissions(friend_username: str, payload: FriendPermissionsUpdate, http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    friend = _normalize_username(friend_username)
    friendship = _get_friendship(username, friend)
    if not friendship:
        raise HTTPException(status_code=404, detail="Hai tài khoản chưa là bạn bè.")
    permission = _get_permission(username, friend)
    if not permission:
        _ensure_permissions(friendship["id"], username, friend)
        permission = _get_permission(username, friend)
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        return {"ok": True, "permissions": permission or {}}
    _rows("PATCH", "friend_permissions", f"?id=eq.{_q(permission['id'])}", updates)
    return {"ok": True, "permissions": _get_permission(username, friend) or {}}


@router.get("/shared/{friend_username}")
def shared_data(friend_username: str, http_request: Request) -> dict[str, Any]:
    viewer, _ = _require_account(http_request, consume_question=False)
    owner = _normalize_username(friend_username)
    if not _get_friendship(viewer, owner):
        raise HTTPException(status_code=404, detail="Hai tài khoản chưa là bạn bè.")
    permission = _get_permission(owner, viewer)
    if not permission:
        raise HTTPException(status_code=403, detail="Người này chưa cấp quyền chia sẻ.")
    result: dict[str, Any] = {"ok": True, "username": owner, "permissions": permission}
    if permission.get("can_view_profile"):
        result["profile"] = _safe_public_profile(owner)
    if permission.get("can_view_personality"):
        result["personality"] = _sanitize_personality_state(_load_memory_profile(owner))
    if permission.get("can_view_garden"):
        result["garden"] = cloud_sync.pull_json(f"garden_share:{owner}") or {}
    if permission.get("can_view_memories"):
        result["memories"] = []  # Garden memories sẽ được nối vào khi Garden đồng bộ snapshot riêng.
    return result


@router.post("/garden-share")
def publish_garden_share(payload: GardenSharePayload, http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    snapshot = dict(payload.snapshot or {})
    # Không cho snapshot phình quá lớn; đây chỉ là dữ liệu trưng bày, không phải toàn bộ Garden save.
    raw = json.dumps(snapshot, ensure_ascii=False)
    if len(raw) > 80_000:
        raise HTTPException(status_code=413, detail="Bản chia sẻ khu vườn quá lớn.")
    cloud_sync.push_json(f"garden_share:{username}", {
        "owner": username,
        "updated_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
        "snapshot": snapshot,
    })
    return {"ok": True}


@router.get("/letters/inbox")
def letters_inbox(http_request: Request, limit: int = Query(default=50, ge=1, le=100)) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    rows = _rows(
        "GET",
        "letters",
        f"?select=*&recipient_username=eq.{_q(username)}&recipient_deleted_at=is.null&order=created_at.desc&limit={int(limit)}",
    )
    return {"ok": True, "letters": rows}


@router.get("/letters/sent")
def letters_sent(http_request: Request, limit: int = Query(default=50, ge=1, le=100)) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    rows = _rows(
        "GET",
        "letters",
        f"?select=*&sender_username=eq.{_q(username)}&sender_deleted_at=is.null&order=created_at.desc&limit={int(limit)}",
    )
    return {"ok": True, "letters": rows}


@router.post("/letters")
def send_letter(payload: LetterCreate, http_request: Request) -> dict[str, Any]:
    sender, _ = _require_account(http_request, consume_question=False)
    recipient = _normalize_username(payload.recipient_username)
    if sender == recipient:
        raise HTTPException(status_code=400, detail="Không thể gửi thư cho chính mình.")
    if _is_blocked(sender, recipient):
        raise HTTPException(status_code=403, detail="Hai bên đang chặn nhau.")
    friendship = _get_friendship(sender, recipient)
    if not friendship or friendship.get("status") != "active":
        raise HTTPException(status_code=403, detail="Chỉ bạn bè mới có thể gửi thư.")
    target_permission = _get_permission(recipient, sender)
    if target_permission and not target_permission.get("can_receive_letters", True):
        raise HTTPException(status_code=403, detail="Người này đang tắt quyền nhận thư.")
    if not payload.body.strip() and not payload.attachment_url:
        raise HTTPException(status_code=422, detail="Thư không được để trống.")
    rows = _rows("POST", "letters", "", {
        "sender_username": sender,
        "recipient_username": recipient,
        "body": payload.body.strip(),
        "attachment_url": payload.attachment_url,
        "attachment_type": payload.attachment_type,
        "reply_to_id": payload.reply_to_id,
    })
    return {"ok": True, "letter": rows[0] if rows else {}}


@router.post("/letters/{letter_id}/read")
def mark_letter_read(letter_id: str, http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    letter = _one("letters", f"?select=id&recipient_username=eq.{_q(username)}&id=eq.{_q(letter_id)}&limit=1")
    if not letter:
        raise HTTPException(status_code=404, detail="Không tìm thấy thư.")
    from datetime import datetime, timezone
    _rows("PATCH", "letters", f"?id=eq.{_q(letter_id)}&recipient_username=eq.{_q(username)}", {"read_at": datetime.now(timezone.utc).isoformat()})
    return {"ok": True}


@router.post("/block/{blocked_username}")
def block_user(blocked_username: str, http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    blocked = _normalize_username(blocked_username)
    if username == blocked:
        raise HTTPException(status_code=400, detail="Không thể tự chặn chính mình.")
    _rows("POST", "user_blocks", "", {"blocker_username": username, "blocked_username": blocked})
    return {"ok": True}


@router.delete("/block/{blocked_username}")
def unblock_user(blocked_username: str, http_request: Request) -> dict[str, Any]:
    username, _ = _require_account(http_request, consume_question=False)
    blocked = _normalize_username(blocked_username)
    _rows("DELETE", "user_blocks", f"?blocker_username=eq.{_q(username)}&blocked_username=eq.{_q(blocked)}")
    return {"ok": True}