"""
cloudflare_admin_pool.py — AI giám sát DÀNH RIÊNG cho Web Admin (cụm 7 tài khoản Cloudflare Workers AI).

Việc AI được làm: (1) tổng hợp DASS-21, (2) đọc log lỗi, (3) tóm tắt tình hình người dùng + API key hệ thống cho admin.
AI chỉ ĐỌC số liệu do server tính sẵn. AI không có quyền sửa/xóa/khóa gì, và không bao giờ nhìn thấy giá trị API key.
Admin có công tắc bật/tắt: tắt thì mọi lệnh gọi AI bị chặn ngay ở tầng thấp nhất.
Tách biệt với API key người dùng: chỉ đọc ADMIN_CLOUDFLARE_TOKEN_1..7 và CLOUDFLARE_ACCOUNT_ID_1..7.
"""
from __future__ import annotations  # Cho phép kiểu gợi ý hiện đại trên Python cũ hơn.

import asyncio  # Chạy lệnh gọi mạng chặn trong luồng phụ để không đứng server.
import hashlib  # Tạo dấu vân tay ngắn cho lỗi và cache.
import json  # Đọc/ghi JSON.
import logging  # Ghi log và bắt log lỗi.
import math  # Làm tròn lên khi tính p95.
import os  # Đọc biến môi trường.
import re  # Biểu thức chính quy để che dữ liệu nhạy cảm.
import socket  # Bắt lỗi timeout mạng.
import threading  # Khóa an toàn khi nhiều request chạy cùng lúc.
import time  # Đồng hồ monotonic để tính thời gian nghỉ.
import urllib.error  # Lỗi HTTP/mạng của urllib.
import urllib.request  # Gửi HTTP không cần cài thêm thư viện.
from collections import deque  # Hàng đợi có giới hạn cho log gần đây.
from datetime import datetime, timedelta, timezone  # Thời gian UTC và múi giờ Việt Nam.
from pathlib import Path  # Làm việc với đường dẫn file.
from typing import Any, Callable  # Kiểu gợi ý.

from fastapi import APIRouter, Header, HTTPException, Request  # Thành phần dựng endpoint.

log = logging.getLogger("gia_han.cf_admin_pool")  # Logger riêng; bộ bắt lỗi bỏ qua logger này để không tự bắt chính nó.

CF_ADMIN_MODEL = "@cf/qwen/qwen3.8-27b"  # Khóa cứng model, không đọc từ .env.
CF_SLOT_COUNT = 7  # Đúng 7 cặp biến đánh số 1..7.
CF_API_URL = "https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions"  # Endpoint tương thích OpenAI của Workers AI.
ALLOWED_PURPOSES = frozenset({"analytics_agent", "error_monitoring", "admin_monitor"})  # Chỉ 3 tác vụ admin này được gọi AI.

PER_ATTEMPT_TIMEOUT = 75.0  # Mỗi lần thử tối đa 75 giây vì model suy luận chạy chậm.
TOTAL_TIMEOUT = 150.0  # Tổng thời gian cho cả vòng chuyển dự phòng.
MAX_PARALLEL_CALLS = 4  # Tối đa 4 lệnh gọi AI admin cùng lúc.
COOLDOWN_AUTH = 30 * 60  # Token sai/hết quyền: nghỉ 30 phút.
COOLDOWN_RATE = 60  # Bị giới hạn tốc độ không có Retry-After: nghỉ 60 giây.
COOLDOWN_SERVER = 20  # Lỗi mạng hoặc 5xx: nghỉ 20 giây.
COOLDOWN_QUOTA_MIN = 300  # Hết hạn mức ngày: nghỉ tối thiểu 5 phút (thực tế tới nửa đêm UTC).

_REDACT_PATTERNS = (  # Các mẫu chuỗi cần che trước khi gửi cho AI hoặc trả về trình duyệt.
    re.compile(r"(?i)bearer\s+[A-Za-z0-9._\-]{8,}"),  # Header Authorization.
    re.compile(r"\b(?:gsk|sk|AIza|ghp|xox[bp])[_\-]?[A-Za-z0-9_\-]{16,}"),  # Dạng khóa API phổ biến.
    re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"),  # Địa chỉ email.
    re.compile(r"[A-Za-z0-9_\-]{32,}"),  # Chuỗi dài giống khóa/hash/mã người dùng.
)  # Hết danh sách mẫu.


def redact(text: Any, secrets: tuple[str, ...] = (), limit: int = 600) -> str:  # Che thông tin nhạy cảm và cắt ngắn.
    value = str(text or "")  # Đổi về chuỗi, rỗng nếu None.
    for secret in secrets:  # Che đúng các giá trị bí mật đã biết.
        if secret and len(secret) >= 6:  # Bỏ qua chuỗi quá ngắn để khỏi che nhầm.
            value = value.replace(secret, "***")  # Thay bằng dấu sao.
    for pattern in _REDACT_PATTERNS:  # Áp từng mẫu che.
        value = pattern.sub("***", value)  # Thay phần khớp bằng dấu sao.
    value = re.sub(r"\s+", " ", value).strip()  # Gộp khoảng trắng cho gọn.
    return value[:limit]  # Cắt theo giới hạn.


class CloudflarePoolUnavailable(RuntimeError):  # Không tài khoản nào dùng được lúc này.
    """Hết hạn mức, đang nghỉ, sai token hoặc mất mạng."""


class CloudflarePoolRequestError(RuntimeError):  # Nội dung yêu cầu bị từ chối, xoay tài khoản cũng vô ích.
    """HTTP 400/413/422 hoặc model hết token suy luận."""


class CloudflarePoolDisabled(RuntimeError):  # Admin đã tắt AI giám sát.
    """Công tắc đang ở trạng thái tắt."""


class _Rotate(Exception):  # Lỗi riêng của một tài khoản: cho nghỉ rồi thử tài khoản kế.
    def __init__(self, reason: str, cooldown: float):  # Lý do và số giây nghỉ.
        super().__init__(reason)  # Lưu lý do làm thông điệp lỗi.
        self.reason = reason  # Giữ lý do để ghi trạng thái.
        self.cooldown = cooldown  # Giữ thời gian nghỉ.


class AdminAiSwitch:  # Công tắc bật/tắt, lưu xuống file để khởi động lại vẫn nhớ.
    def __init__(self) -> None:  # Mặc định TẮT để không tốn hạn mức khi admin chưa cho phép.
        self._lock = threading.Lock()  # Khóa bảo vệ trạng thái.
        self._path: Path | None = None  # File lưu trạng thái, gắn sau bằng bind().
        self._enabled = False  # Mặc định tắt.
        self._updated_at = ""  # Lần đổi gần nhất (UTC).

    def bind(self, path: Path) -> None:  # Gắn file lưu và nạp trạng thái cũ nếu có.
        with self._lock:  # Giữ khóa khi đổi trạng thái.
            self._path = path  # Nhớ đường dẫn file.
            try:  # File hỏng hoặc chưa có thì giữ mặc định tắt.
                data = json.loads(path.read_text(encoding="utf-8"))  # Đọc JSON đã lưu.
                self._enabled = data.get("enabled") is True  # Chỉ True thật mới bật.
                self._updated_at = str(data.get("updated_at", ""))[:40]  # Nhớ thời điểm đổi.
            except Exception:  # Không đọc được.
                pass  # Giữ mặc định.

    def set(self, enabled: bool) -> dict[str, Any]:  # Đổi trạng thái và lưu file.
        with self._lock:  # Giữ khóa khi ghi.
            self._enabled = bool(enabled)  # Cập nhật cờ.
            self._updated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")  # Ghi thời điểm đổi.
            if self._path is not None:  # Chỉ lưu khi đã gắn file.
                try:  # Lưu lỗi không được làm hỏng thao tác bật/tắt.
                    self._path.parent.mkdir(parents=True, exist_ok=True)  # Tạo thư mục nếu thiếu.
                    temporary = self._path.with_suffix(".tmp")  # File tạm để ghi nguyên tử.
                    temporary.write_text(json.dumps({"enabled": self._enabled, "updated_at": self._updated_at}), encoding="utf-8")  # Ghi trạng thái.
                    temporary.replace(self._path)  # Đổi tên thay file cũ.
                except Exception:  # Ghi thất bại.
                    log.warning("[CF_ADMIN_SWITCH] không lưu được trạng thái bật/tắt xuống đĩa")  # Chỉ cảnh báo.
            return {"enabled": self._enabled, "updated_at": self._updated_at}  # Trả trạng thái mới.

    @property  # Cho đọc như thuộc tính.
    def enabled(self) -> bool:  # AI đang bật hay tắt.
        return self._enabled  # Trả cờ hiện tại.

    def info(self) -> dict[str, Any]:  # Thông tin hiển thị cho admin.
        with self._lock:  # Đọc nhất quán.
            return {"enabled": self._enabled, "updated_at": self._updated_at, "persisted": self._path is not None}  # Trả thông tin.


ADMIN_AI_SWITCH = AdminAiSwitch()  # Một công tắc duy nhất cho cả tiến trình.


class _Slot:  # Một tài khoản Cloudflare trong cụm.
    __slots__ = ("index", "token", "account_id", "cooldown_until", "ok", "fail", "last_error", "last_ok_at")  # Tiết kiệm bộ nhớ.

    def __init__(self, index: int, token: str, account_id: str):  # Tạo tài khoản mới.
        self.index = index  # Số thứ tự 1..7.
        self.token = token  # Token API (không bao giờ trả ra ngoài).
        self.account_id = account_id  # Account id.
        self.cooldown_until = 0.0  # Mốc monotonic hết nghỉ; 0 là sẵn sàng.
        self.ok = 0  # Số lần thành công.
        self.fail = 0  # Số lần lỗi.
        self.last_error = ""  # Lý do lỗi gần nhất.
        self.last_ok_at = ""  # Lần thành công gần nhất.


def _clean_env(value: str | None) -> str:  # Làm sạch giá trị đọc từ .env.
    return (value or "").strip().strip('"').strip("'").strip()  # Bỏ khoảng trắng và dấu ngoặc thừa.


def _seconds_to_utc_midnight() -> float:  # Số giây tới nửa đêm UTC kế tiếp.
    now = datetime.now(timezone.utc)  # Giờ UTC hiện tại.
    tomorrow = now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp() + 86400  # Nửa đêm kế tiếp.
    return max(COOLDOWN_QUOTA_MIN, min(86400.0, tomorrow - now.timestamp()))  # Kẹp trong khoảng hợp lý.


def _find_dotenv_duplicates() -> list[str]:  # Tìm biến Cloudflare khai báo 2 lần trong .env.
    seen: dict[str, int] = {}  # Đếm số lần mỗi tên biến xuất hiện.
    for path in (Path(__file__).resolve().parent / ".env", Path.cwd() / ".env"):  # Hai chỗ có thể chứa .env.
        try:  # Đọc lỗi thì thử chỗ khác.
            if not path.is_file():  # Không có file.
                continue  # Thử chỗ kế.
            for line in path.read_text(encoding="utf-8", errors="ignore").splitlines():  # Duyệt từng dòng.
                match = re.match(r"\s*(?:export\s+)?((?:ADMIN_CLOUDFLARE_TOKEN|CLOUDFLARE_ACCOUNT_ID)_\d+)\s*=", line)  # Chỉ để ý 2 loại biến này.
                if match:  # Dòng khớp.
                    seen[match.group(1)] = seen.get(match.group(1), 0) + 1  # Tăng bộ đếm.
            break  # Đã đọc xong một file .env thì dừng.
        except Exception:  # Lỗi đọc.
            continue  # Thử chỗ kế.
    return sorted(name for name, count in seen.items() if count > 1)  # Trả các tên bị trùng.


class CloudflareAdminPool:  # Cụm 7 tài khoản: xoay vòng + chuyển dự phòng.
    def __init__(self) -> None:  # Khởi tạo cụm.
        self._lock = threading.Lock()  # Khóa bảo vệ danh sách tài khoản.
        self._gate = threading.BoundedSemaphore(MAX_PARALLEL_CALLS)  # Giới hạn số lệnh gọi cùng lúc.
        self._slots: list[_Slot] = []  # Danh sách tài khoản đã nạp.
        self._cursor = 0  # Con trỏ xoay vòng.
        self._warnings: list[str] = []  # Cảnh báo cấu hình để hiện cho admin.
        self.reload()  # Nạp biến môi trường.

    def reload(self) -> None:  # Nạp lại 7 cặp biến.
        slots: list[_Slot] = []  # Danh sách mới.
        warnings: list[str] = []  # Cảnh báo mới.
        seen_accounts: dict[str, int] = {}  # Account id đã gặp, để phát hiện trùng.
        for name in _find_dotenv_duplicates():  # Mỗi biến bị khai báo trùng trong .env.
            warnings.append(f"{name} bị khai báo nhiều hơn 1 lần trong .env (có thể gõ nhầm số).")  # Báo cho admin.
        for n in range(1, CF_SLOT_COUNT + 1):  # Chỉ đọc đúng 14 tên biến, không quét biến khác.
            token = _clean_env(os.getenv(f"ADMIN_CLOUDFLARE_TOKEN_{n}"))  # Token cặp n.
            account_id = _clean_env(os.getenv(f"CLOUDFLARE_ACCOUNT_ID_{n}"))  # Account id cặp n.
            if not token and not account_id:  # Thiếu cả hai.
                warnings.append(f"Cặp {n}: thiếu cả token và account id.")  # Báo thiếu.
                continue  # Sang cặp kế.
            if not token or not account_id:  # Thiếu một trong hai.
                missing = "ADMIN_CLOUDFLARE_TOKEN" if not token else "CLOUDFLARE_ACCOUNT_ID"  # Biết biến nào thiếu.
                warnings.append(f"Cặp {n}: thiếu {missing}_{n}, bỏ qua cặp này.")  # Báo thiếu.
                continue  # Sang cặp kế.
            if account_id in seen_accounts:  # Account id trùng cặp trước.
                warnings.append(f"Cặp {n}: account id trùng với cặp {seen_accounts[account_id]}, bỏ qua cặp này.")  # Báo trùng.
                continue  # Sang cặp kế.
            seen_accounts[account_id] = n  # Ghi nhận account id.
            slots.append(_Slot(n, token, account_id))  # Thêm tài khoản vào cụm.
        with self._lock:  # Thay danh sách an toàn.
            self._slots = slots  # Cập nhật danh sách.
            self._cursor = 0  # Đặt lại con trỏ.
            self._warnings = warnings  # Cập nhật cảnh báo.
        for text in warnings:  # Ghi cảnh báo ra log.
            log.warning("[CF_ADMIN_POOL] %s", text)  # Một dòng cho mỗi cảnh báo.
        log.info("[CF_ADMIN_POOL] Đã nạp %d/%d tài khoản Cloudflare cho Web Admin. Model: %s", len(slots), CF_SLOT_COUNT, CF_ADMIN_MODEL)  # Báo kết quả nạp.

    @property  # Đọc như thuộc tính.
    def configured(self) -> int:  # Số tài khoản đã nạp.
        return len(self._slots)  # Trả số lượng.

    def _secrets(self) -> tuple[str, ...]:  # Mọi giá trị bí mật cần che khỏi log/lỗi.
        return tuple(s.token for s in self._slots) + tuple(s.account_id for s in self._slots)  # Token và account id.

    def status(self) -> dict[str, Any]:  # Trạng thái cụm cho admin xem.
        now = time.monotonic()  # Mốc thời gian hiện tại.
        with self._lock:  # Đọc nhất quán.
            rows = []  # Danh sách từng tài khoản.
            for slot in self._slots:  # Duyệt các tài khoản.
                remaining = max(0.0, slot.cooldown_until - now)  # Giây còn phải nghỉ.
                rows.append(  # Thêm một dòng trạng thái.
                    {  # Chỉ gồm thông tin không nhạy cảm.
                        "slot": slot.index,  # Số thứ tự.
                        "account_tail": slot.account_id[-4:],  # 4 ký tự cuối để nhận diện.
                        "state": "cooldown" if remaining > 0 else "ready",  # Đang nghỉ hay sẵn sàng.
                        "cooldown_seconds": int(remaining),  # Số giây còn nghỉ.
                        "ok": slot.ok,  # Số lần thành công.
                        "fail": slot.fail,  # Số lần lỗi.
                        "last_error": slot.last_error,  # Lý do lỗi gần nhất.
                        "last_ok_at": slot.last_ok_at,  # Lần thành công gần nhất.
                    }  # Hết một dòng.
                )  # Hết append.
            return {  # Gói trạng thái toàn cụm.
                "model": CF_ADMIN_MODEL,  # Tên model khóa cứng.
                "expected_slots": CF_SLOT_COUNT,  # Số tài khoản mong đợi.
                "configured_slots": len(self._slots),  # Số tài khoản thực nạp được.
                "ready_slots": sum(1 for r in rows if r["state"] == "ready"),  # Số tài khoản đang sẵn sàng.
                "locked_purposes": sorted(ALLOWED_PURPOSES),  # Các tác vụ được phép.
                "warnings": list(self._warnings),  # Cảnh báo cấu hình.
                "slots": rows,  # Chi tiết từng tài khoản.
            }  # Hết gói.

    def _ready_order(self) -> list[_Slot]:  # Thứ tự thử: bắt đầu từ tài khoản kế tiếp, bỏ qua tài khoản đang nghỉ.
        with self._lock:  # Đổi con trỏ an toàn.
            count = len(self._slots)  # Số tài khoản.
            if count == 0:  # Chưa có tài khoản nào.
                return []  # Không có gì để thử.
            start = self._cursor % count  # Vị trí bắt đầu lần này.
            self._cursor = (start + 1) % count  # Lần sau bắt đầu từ tài khoản kế.
            order = [self._slots[(start + i) % count] for i in range(count)]  # Xếp vòng tròn từ vị trí bắt đầu.
            now = time.monotonic()  # Mốc hiện tại.
            return [slot for slot in order if slot.cooldown_until <= now]  # Chỉ giữ tài khoản hết nghỉ.

    def _soonest_retry(self) -> int:  # Số giây tới khi có tài khoản dùng lại được.
        now = time.monotonic()  # Mốc hiện tại.
        with self._lock:  # Đọc nhất quán.
            waits = [max(0.0, s.cooldown_until - now) for s in self._slots]  # Thời gian chờ của từng tài khoản.
        return int(min(waits)) if waits else 0  # Lấy thời gian chờ ngắn nhất.

    def _mark_ok(self, slot: _Slot) -> None:  # Ghi nhận thành công.
        with self._lock:  # Cập nhật an toàn.
            slot.ok += 1  # Tăng số lần thành công.
            slot.cooldown_until = 0.0  # Xóa thời gian nghỉ.
            slot.last_error = ""  # Xóa lỗi cũ.
            slot.last_ok_at = datetime.now(timezone.utc).isoformat(timespec="seconds")  # Ghi thời điểm thành công.

    def _mark_fail(self, slot: _Slot, error: _Rotate) -> None:  # Ghi nhận lỗi và cho tài khoản nghỉ.
        with self._lock:  # Cập nhật an toàn.
            slot.fail += 1  # Tăng số lần lỗi.
            slot.last_error = error.reason  # Lưu lý do.
            slot.cooldown_until = time.monotonic() + error.cooldown  # Đặt mốc hết nghỉ.
        log.warning("[CF_ADMIN_POOL] slot=%d lỗi=%s nghỉ=%ds", slot.index, error.reason, int(error.cooldown))  # Ghi log không có bí mật.

    def _post(self, slot: _Slot, payload: dict[str, Any], timeout: float) -> tuple[dict[str, Any], str]:  # Một lần gọi HTTP tới Cloudflare.
        url = CF_API_URL.format(account_id=slot.account_id)  # Ghép URL theo account id.
        request = urllib.request.Request(  # Tạo request POST.
            url,  # Địa chỉ.
            data=json.dumps(payload).encode("utf-8"),  # Nội dung JSON.
            method="POST",  # Phương thức.
            headers={  # Tiêu đề HTTP.
                "Authorization": f"Bearer {slot.token}",  # Token chỉ nằm trong header, không vào log.
                "Content-Type": "application/json",  # Kiểu nội dung.
                "User-Agent": "han-admin-pool/1.0",  # Tên client.
            },  # Hết tiêu đề.
        )  # Hết request.
        status = 0  # Mã HTTP.
        headers: Any = {}  # Tiêu đề phản hồi khi lỗi.
        try:  # Bắt lỗi mạng.
            with urllib.request.urlopen(request, timeout=timeout) as response:  # Gửi và chờ phản hồi.
                status = response.status  # Lấy mã HTTP.
                raw = response.read(2_000_000)  # Đọc tối đa 2 MB.
        except urllib.error.HTTPError as error:  # Máy chủ trả mã lỗi.
            status = error.code  # Lấy mã lỗi.
            headers = error.headers  # Lấy tiêu đề (để đọc Retry-After).
            raw = error.read(200_000)  # Đọc nội dung lỗi.
        except (urllib.error.URLError, socket.timeout, TimeoutError, ConnectionError, OSError) as error:  # Lỗi mạng/timeout.
            raise _Rotate(f"network:{type(error).__name__}", COOLDOWN_SERVER)  # Cho tài khoản nghỉ ngắn rồi thử cái khác.
        try:  # Giải mã JSON.
            body = json.loads(raw.decode("utf-8", errors="replace")) if raw else {}  # Đọc phản hồi.
        except Exception:  # Không phải JSON.
            body = {}  # Coi như rỗng.
        if not isinstance(body, dict):  # JSON không phải đối tượng.
            body = {}  # Coi như rỗng.
        if 200 <= status < 300:  # Thành công.
            return body, str(((body.get("choices") or [{}])[0] or {}).get("finish_reason") or "")  # Trả nội dung và lý do dừng.
        errors = body.get("errors") if isinstance(body.get("errors"), list) else []  # Danh sách lỗi Cloudflare.
        codes = {str((e or {}).get("code")) for e in errors if isinstance(e, dict)}  # Các mã lỗi.
        text = " ".join(str((e or {}).get("message", "")) for e in errors if isinstance(e, dict)).lower()  # Thông điệp lỗi.
        if status in (400, 413, 422):  # Lỗi do nội dung yêu cầu.
            raise CloudflarePoolRequestError(f"Cloudflare từ chối yêu cầu (HTTP {status}): {redact(text, self._secrets(), 200)}")  # Không xoay.
        if status in (401, 403):  # Sai token hoặc thiếu quyền.
            raise _Rotate(f"http_{status}_auth", COOLDOWN_AUTH)  # Nghỉ dài.
        if status == 429 or "4006" in codes or "daily free allocation" in text:  # Hết lượt hoặc hết hạn mức ngày.
            if "4006" in codes or "daily" in text:  # Hết hạn mức ngày.
                raise _Rotate("quota_daily", _seconds_to_utc_midnight())  # Nghỉ tới nửa đêm UTC.
            try:  # Đọc Retry-After nếu có.
                wait = float(headers.get("Retry-After")) if headers else 0.0  # Số giây phải chờ.
            except Exception:  # Giá trị không hợp lệ.
                wait = 0.0  # Dùng mặc định.
            raise _Rotate("http_429", max(5.0, min(wait or COOLDOWN_RATE, 600.0)))  # Nghỉ theo Retry-After.
        raise _Rotate(f"http_{status}", COOLDOWN_SERVER)  # Lỗi khác: nghỉ ngắn.

    @staticmethod  # Không cần self.
    def _extract_text(body: dict[str, Any]) -> str:  # Lấy câu trả lời từ phản hồi.
        choices = body.get("choices") or (body.get("result") or {}).get("choices") or []  # Hai dạng phản hồi có thể gặp.
        content: Any = ""  # Nội dung trả lời.
        if choices:  # Dạng OpenAI.
            content = ((choices[0] or {}).get("message") or {}).get("content", "")  # Lấy nội dung.
        else:  # Dạng gốc của Workers AI.
            content = (body.get("result") or {}).get("response", "")  # Lấy nội dung.
        if isinstance(content, list):  # Nội dung dạng mảng các phần.
            content = "".join(str(p.get("text", "")) if isinstance(p, dict) else str(p) for p in content)  # Nối các phần.
        text = str(content or "")  # Đổi về chuỗi.
        text = re.sub(r"(?is)<think>.*?</think>", "", text)  # Bỏ phần suy luận nếu model trả kèm.
        return text.strip()  # Trả bản sạch.

    def complete_sync(self, purpose: str, messages: list[dict[str, str]], *, max_tokens: int = 3000, temperature: float = 0.0) -> dict[str, Any]:  # Gọi AI có xoay vòng + dự phòng.
        if purpose not in ALLOWED_PURPOSES:  # Khóa cứng tác vụ.
            raise PermissionError(f"Cụm Cloudflare Admin không phục vụ tác vụ '{purpose}'.")  # Từ chối tác vụ lạ.
        if not ADMIN_AI_SWITCH.enabled:  # Công tắc đang tắt.
            raise CloudflarePoolDisabled("AI giám sát đang TẮT. Admin cần bật lại ở tab AI Giám sát.")  # Chặn ngay, không gọi mạng.
        if not self._slots:  # Chưa có tài khoản nào.
            raise CloudflarePoolUnavailable("Chưa cấu hình tài khoản Cloudflare nào cho Web Admin.")  # Báo thiếu cấu hình.
        payload = {"model": CF_ADMIN_MODEL, "messages": messages, "max_completion_tokens": int(max_tokens), "temperature": float(temperature)}  # Nội dung gửi đi.
        deadline = time.monotonic() + TOTAL_TIMEOUT  # Hạn chót cho cả vòng.
        attempts = 0  # Số lần đã thử.
        with self._gate:  # Giới hạn số lệnh gọi song song.
            for slot in self._ready_order():  # Thử lần lượt các tài khoản sẵn sàng.
                remaining = deadline - time.monotonic()  # Thời gian còn lại.
                if remaining < 5:  # Gần hết giờ.
                    break  # Dừng thử.
                attempts += 1  # Đếm lần thử.
                try:  # Thử tài khoản này.
                    body, finish_reason = self._post(slot, payload, min(PER_ATTEMPT_TIMEOUT, remaining))  # Gọi HTTP.
                except _Rotate as error:  # Lỗi riêng của tài khoản.
                    self._mark_fail(slot, error)  # Cho nghỉ.
                    continue  # Thử tài khoản kế.
                text = self._extract_text(body)  # Lấy câu trả lời.
                if not text:  # Phản hồi rỗng.
                    if finish_reason == "length":  # Model dùng hết token cho suy luận.
                        raise CloudflarePoolRequestError("Model dùng hết token cho phần suy luận, chưa kịp trả lời. Hãy thu nhỏ dữ liệu đầu vào.")  # Xoay cũng vô ích.
                    self._mark_fail(slot, _Rotate("empty_response", COOLDOWN_SERVER))  # Coi là lỗi tạm.
                    continue  # Thử tài khoản kế.
                self._mark_ok(slot)  # Ghi nhận thành công.
                return {"text": text, "slot": slot.index, "attempts": attempts, "model": CF_ADMIN_MODEL}  # Trả kết quả.
        retry_in = self._soonest_retry()  # Bao lâu nữa có tài khoản dùng lại được.
        raise CloudflarePoolUnavailable(f"Cả {len(self._slots)} tài khoản Cloudflare đều chưa dùng được lúc này (đã thử {attempts}). Thử lại sau khoảng {retry_in} giây.")  # Báo hết cách.

    async def ask(self, purpose: str, system: str, user: str, **kwargs: Any) -> dict[str, Any]:  # Bản async cho FastAPI.
        messages = [{"role": "system", "content": system}, {"role": "user", "content": user}]  # Ghép hội thoại.
        return await asyncio.to_thread(self.complete_sync, purpose, messages, **kwargs)  # Chạy trong luồng phụ.

    def ping_all_sync(self) -> list[dict[str, Any]]:  # Thử từng tài khoản một lần để kiểm tra token/account id.
        if not ADMIN_AI_SWITCH.enabled:  # Công tắc đang tắt.
            raise CloudflarePoolDisabled("AI giám sát đang TẮT. Bật lên rồi mới kiểm tra được các tài khoản.")  # Không gọi mạng khi tắt.
        results = []  # Kết quả từng tài khoản.
        payload = {"model": CF_ADMIN_MODEL, "messages": [{"role": "user", "content": "ping"}], "max_completion_tokens": 16}  # Câu hỏi cực ngắn.
        for slot in list(self._slots):  # Duyệt từng tài khoản.
            started = time.monotonic()  # Mốc bắt đầu đo.
            try:  # Thử gọi.
                self._post(slot, payload, 40.0)  # HTTP 200 là đủ, không cần nội dung.
                self._mark_ok(slot)  # Ghi nhận thành công.
                outcome = "ok"  # Kết quả tốt.
            except _Rotate as error:  # Lỗi riêng của tài khoản.
                self._mark_fail(slot, error)  # Cho nghỉ.
                outcome = error.reason  # Ghi lý do.
            except CloudflarePoolRequestError as error:  # Yêu cầu bị từ chối.
                outcome = redact(str(error), self._secrets(), 160)  # Ghi lý do đã che.
            results.append({"slot": slot.index, "account_tail": slot.account_id[-4:], "result": outcome, "ms": int((time.monotonic() - started) * 1000)})  # Lưu kết quả.
        return results  # Trả kết quả.


CF_ADMIN_POOL = CloudflareAdminPool()  # Một cụm duy nhất cho cả tiến trình.


class AdminErrorMonitor(logging.Handler):  # Gom log WARNING trở lên (đã che nhạy cảm), nhóm lỗi giống nhau.
    def __init__(self, max_groups: int = 200, max_recent: int = 100) -> None:  # Giới hạn bộ nhớ.
        super().__init__(level=logging.WARNING)  # Chỉ nhận WARNING trở lên.
        self._guard = threading.Lock()  # Khóa an toàn đa luồng.
        self._groups: dict[str, dict[str, Any]] = {}  # Các nhóm lỗi theo dấu vân tay.
        self._recent: deque[dict[str, Any]] = deque(maxlen=max_recent)  # Sự kiện gần nhất.
        self._max_groups = max_groups  # Số nhóm tối đa.
        self._totals = {"WARNING": 0, "ERROR": 0, "CRITICAL": 0}  # Tổng theo mức độ.
        self._since = datetime.now(timezone.utc).isoformat(timespec="seconds")  # Thời điểm bắt đầu ghi.

    def emit(self, record: logging.LogRecord) -> None:  # Được gọi mỗi khi có log.
        try:  # Không bao giờ để lỗi ở đây làm hỏng chương trình.
            if record.name.startswith("gia_han.cf_admin_pool") or getattr(record, "_han_captured", False):  # Log của cụm này hoặc đã ghi rồi.
                return  # Bỏ qua để tránh vòng lặp và ghi trùng.
            record._han_captured = True  # type: ignore[attr-defined]  # Đánh dấu đã ghi.
            try:  # Lấy nội dung log.
                message = record.getMessage()  # Ghép thông điệp.
            except Exception:  # Định dạng log lỗi.
                message = str(record.msg)  # Dùng nguyên bản.
            exc_type, where = "", ""  # Loại lỗi và vị trí.
            if record.exc_info and record.exc_info[0] is not None:  # Có ngoại lệ đi kèm.
                exc_type = record.exc_info[0].__name__  # Tên loại lỗi.
                tb = record.exc_info[2]  # Dấu vết lỗi.
                while tb is not None and tb.tb_next is not None:  # Đi tới khung cuối cùng.
                    tb = tb.tb_next  # Khung kế.
                if tb is not None:  # Có khung.
                    where = f"{Path(tb.tb_frame.f_code.co_filename).name}:{tb.tb_lineno}:{tb.tb_frame.f_code.co_name}"  # File:dòng:hàm.
            clean = redact(message, limit=400)  # Che thông tin nhạy cảm.
            shape = re.sub(r"\d+", "N", clean)[:160]  # Thay số bằng N để gom các lỗi giống nhau.
            fingerprint = hashlib.sha1(f"{record.name}|{record.levelname}|{exc_type}|{shape}".encode("utf-8")).hexdigest()[:12]  # Dấu vân tay nhóm.
            now = datetime.now(timezone.utc).isoformat(timespec="seconds")  # Thời điểm ghi.
            with self._guard:  # Cập nhật an toàn.
                self._totals[record.levelname] = self._totals.get(record.levelname, 0) + 1  # Tăng tổng theo mức.
                group = self._groups.get(fingerprint)  # Tìm nhóm cũ.
                if group is None:  # Chưa có nhóm.
                    if len(self._groups) >= self._max_groups:  # Đầy.
                        oldest = min(self._groups, key=lambda k: self._groups[k]["last_seen"])  # Nhóm cũ nhất.
                        self._groups.pop(oldest, None)  # Bỏ nhóm cũ nhất.
                    group = {"id": fingerprint, "level": record.levelname, "logger": record.name, "message": clean, "exception": exc_type, "where": where, "count": 0, "first_seen": now, "last_seen": now}  # Nhóm mới.
                    self._groups[fingerprint] = group  # Lưu nhóm.
                group["count"] += 1  # Tăng số lần gặp.
                group["last_seen"] = now  # Cập nhật lần gặp gần nhất.
                self._recent.append({"at": now, "level": record.levelname, "logger": record.name, "message": clean, "exception": exc_type, "where": where})  # Lưu sự kiện gần nhất.
        except Exception:  # Mọi lỗi trong bộ bắt.
            pass  # Nuốt lỗi để không ảnh hưởng chương trình chính.

    def recent(self, count: int = 5) -> list[dict[str, Any]]:  # Lấy N lỗi kỹ thuật gần nhất (ưu tiên ERROR/CRITICAL).
        with self._guard:  # Đọc nhất quán.
            events = list(self._recent)  # Sao chép danh sách sự kiện gần đây.
        serious = [e for e in events if e["level"] in ("ERROR", "CRITICAL")]  # Chỉ lấy lỗi nặng trước.
        chosen = (serious or events)[-count:]  # Nếu chưa có lỗi nặng thì lấy cảnh báo.
        rows = []  # Kết quả trả về.
        for e in reversed(chosen):  # Mới nhất lên đầu.
            found = re.search(r"(?:http[_ ]?|status[ =:]*|mã[ =:]*)([1-5]\d\d)\b", e["message"], re.I) or re.search(r"\b([45]\d\d)\b", e["message"])  # Tìm mã HTTP trong thông điệp.
            cause = e["exception"] or e["message"][:120]  # Nguyên nhân: tên loại lỗi, nếu không có thì đầu thông điệp.
            rows.append({"luc": e["at"], "muc": e["level"], "ma_http": int(found.group(1)) if found else "không rõ", "nguyen_nhan": cause, "noi_xay_ra": e["where"] or e["logger"]})  # Một dòng lỗi.
        return rows  # Trả danh sách.

    def snapshot(self, limit: int = 40, min_level: str = "WARNING") -> dict[str, Any]:  # Ảnh chụp các nhóm lỗi.
        order = {"WARNING": 1, "ERROR": 2, "CRITICAL": 3}  # Thứ hạng mức độ.
        floor = order.get(min_level.upper(), 1)  # Mức thấp nhất cần lấy.
        with self._guard:  # Đọc nhất quán.
            groups = [dict(g) for g in self._groups.values() if order.get(g["level"], 1) >= floor]  # Sao chép các nhóm đủ mức.
            totals = dict(self._totals)  # Sao chép tổng.
            since = self._since  # Thời điểm bắt đầu.
        groups.sort(key=lambda g: (order.get(g["level"], 1), g["last_seen"]), reverse=True)  # Nặng và mới lên trước.
        return {"since": since, "totals": totals, "group_count": len(groups), "groups": groups[: max(1, min(limit, 100))]}  # Trả ảnh chụp.


ERROR_MONITOR = AdminErrorMonitor()  # Một bộ bắt lỗi duy nhất.


def install_error_capture() -> None:  # Gắn bộ bắt lỗi vào logging.
    for name in ("", "uvicorn", "uvicorn.error"):  # Root và hai logger của uvicorn.
        target = logging.getLogger(name)  # Lấy logger.
        if ERROR_MONITOR not in target.handlers:  # Chưa gắn.
            target.addHandler(ERROR_MONITOR)  # Gắn một lần.


# Lời nhắc hệ thống cho 3 tác vụ (chuỗi dài nên ghi chú nằm ở dòng này).
ANALYTICS_SYSTEM = (
    "Bạn là Analytics Agent của trang quản trị ứng dụng hỗ trợ sức khỏe tinh thần học sinh. "
    "Bạn nhận số liệu DASS-21 đã tổng hợp và ẩn danh. Nhiệm vụ: tóm tắt xu hướng cho người quản trị.\n"
    "Quy tắc:\n"
    "- Chỉ dùng số liệu được cung cấp. Mọi con số bạn nêu phải COPY NGUYÊN từ dữ liệu, không tự tính, không làm tròn.\n"
    "- Không chẩn đoán cá nhân; DASS-21 là công cụ sàng lọc, không phải chẩn đoán.\n"
    "- Nếu cỡ mẫu nhỏ (dưới 10 người) hãy nói rõ kết luận chưa chắc chắn.\n"
    "- Viết tiếng Việt dễ hiểu, ngắn gọn, gồm: Tổng quan, Điểm đáng chú ý, Xu hướng theo thời gian, Gợi ý hành động, Hạn chế của dữ liệu."
)
ERROR_SYSTEM = (
    "Bạn là trợ lý Error Monitoring của hệ thống backend (FastAPI/Python). Bạn nhận danh sách nhóm log lỗi "
    "đã che thông tin nhạy cảm. Nhiệm vụ: giúp quản trị viên hiểu và xử lý lỗi.\n"
    "Quy tắc:\n"
    "- Chỉ dựa vào log được cung cấp; nếu chưa đủ thông tin thì nói 'chưa đủ dữ liệu'.\n"
    "- Mọi con số bạn nêu phải COPY NGUYÊN từ log, không tự tính.\n"
    "- Không yêu cầu hay lặp lại token/khóa/mật khẩu.\n"
    "- Viết tiếng Việt, theo thứ tự ưu tiên xử lý: mức độ, nguyên nhân khả dĩ, cách kiểm tra, cách khắc phục."
)
# Lời dặn cho Admin AI Copilot (chuỗi dài nên ghi chú nằm ở dòng này).
MONITOR_SYSTEM = (
    "Bạn là Admin AI Copilot của ứng dụng hỗ trợ sức khỏe tinh thần học sinh. "
    "Bạn nhận khối REALTIME_SYSTEM_SNAPSHOT (JSON) do SERVER vừa truy vấn từ cơ sở dữ liệu: tài khoản, mã học sinh HS-..., DASS-21, trạng thái API key chính và key admin, lỗi hệ thống gần nhất.\n"
    "Quy tắc BẮT BUỘC:\n"
    "- Chỉ trả lời dựa trên REALTIME_SYSTEM_SNAPSHOT. Mọi con số phải COPY NGUYÊN từ đó. Không tự cộng, trừ, làm tròn hay tính phần trăm.\n"
    "- Thiếu dữ liệu thì nói rõ 'không có dữ liệu'. Tuyệt đối không suy diễn hay bịa số liệu.\n"
    "- Mã dạng HS-XXXXXXXX là mã ẩn danh: giữ nguyên, không đoán danh tính.\n"
    "- Bạn CHỈ quan sát và đề xuất. Không có quyền sửa, xóa, khóa tài khoản hay đổi API key; không bao giờ yêu cầu xem giá trị API key.\n"
    "- Không chẩn đoán tâm lý cá nhân. Trường hợp khẩn cấp phải nhắc quản trị viên liên hệ người thật theo quy trình an toàn.\n"
    "- Trả lời tiếng Việt có dấu, ngắn gọn, đi thẳng vào câu hỏi; không cần ghi giờ truy xuất vì hệ thống tự thêm."
)

_DOMAINS = ("depression", "anxiety", "stress")  # Ba thang đo của DASS-21.
_LEVELS = ("normal", "mild", "moderate", "severe", "extremely_severe")  # Năm mức độ.


def build_dass_summary(history: dict[str, Any]) -> dict[str, Any]:  # Tổng hợp DASS-21 chỉ bằng số liệu, không có định danh.
    users = history.get("users", {}) if isinstance(history, dict) else {}  # Khóa là mã băm, không đưa ra ngoài.
    total_tests = 0  # Tổng số lượt làm.
    latest: list[dict[str, Any]] = []  # Lần làm gần nhất của mỗi người.
    first_last: list[tuple[dict[str, Any], dict[str, Any]]] = []  # Cặp (đầu, cuối) của người làm từ 2 lần.
    first_at, last_at = "", ""  # Khoảng ngày.
    for entries in users.values():  # Duyệt từng người (ẩn danh).
        valid = [e for e in (entries or []) if isinstance(e, dict) and isinstance(e.get("scores"), dict)]  # Chỉ lấy bản ghi hợp lệ.
        if not valid:  # Không có bản ghi hợp lệ.
            continue  # Bỏ qua người này.
        total_tests += len(valid)  # Cộng số lượt.
        latest.append(valid[-1])  # Lấy lần cuối.
        if len(valid) >= 2:  # Có từ 2 lần.
            first_last.append((valid[0], valid[-1]))  # Lưu cặp đầu-cuối.
        for e in (valid[0], valid[-1]):  # Cập nhật khoảng ngày.
            stamp = str(e.get("at", ""))[:10]  # Lấy phần ngày YYYY-MM-DD.
            if stamp:  # Có ngày.
                first_at = min(first_at, stamp) if first_at else stamp  # Ngày sớm nhất.
                last_at = max(last_at, stamp)  # Ngày muộn nhất.

    def mean(values: list[float]) -> float | None:  # Trung bình làm tròn 2 chữ số.
        return round(sum(values) / len(values), 2) if values else None  # None nếu không có dữ liệu.

    summary: dict[str, Any] = {  # Kết quả tổng hợp.
        "so_nguoi_da_lam_test": len(latest),  # Số người đã làm test.
        "tong_so_luot_lam": total_tests,  # Tổng số lượt.
        "khoang_thoi_gian": {"tu": first_at or None, "den": last_at or None},  # Khoảng ngày.
        "lan_lam_gan_nhat": {},  # Sẽ điền theo thang đo.
        "so_nguoi_lam_tu_2_lan": len(first_last),  # Số người làm từ 2 lần.
        "thay_doi_trung_binh_lan_dau_den_lan_cuoi": {},  # Sẽ điền theo thang đo.
    }  # Hết khung kết quả.
    for domain in _DOMAINS:  # Từng thang đo.
        scores = [float(e["scores"][domain]) for e in latest if isinstance(e["scores"].get(domain), (int, float))]  # Điểm lần gần nhất.
        counts = {level: 0 for level in _LEVELS}  # Đếm theo mức độ.
        for e in latest:  # Duyệt lần gần nhất.
            level = (e.get("levels") or {}).get(domain)  # Mức độ của thang đo.
            if level in counts:  # Mức hợp lệ.
                counts[level] += 1  # Tăng bộ đếm.
        summary["lan_lam_gan_nhat"][domain] = {"diem_trung_binh": mean(scores), "so_nguoi_theo_muc": counts}  # Lưu thang đo.
        deltas = [  # Thay đổi từ lần đầu tới lần cuối.
            float(b["scores"][domain]) - float(a["scores"][domain])  # Điểm cuối trừ điểm đầu.
            for a, b in first_last  # Mỗi người làm từ 2 lần.
            if isinstance(a["scores"].get(domain), (int, float)) and isinstance(b["scores"].get(domain), (int, float))  # Cả hai điểm đều là số.
        ]  # Hết danh sách thay đổi.
        summary["thay_doi_trung_binh_lan_dau_den_lan_cuoi"][domain] = {"n": len(deltas), "thay_doi": mean(deltas)}  # Lưu thay đổi.
    return summary  # Trả bản tổng hợp.


_NUM_RE = re.compile(r"(?<![A-Za-z0-9_])\d+(?:[.,]\d+)?")  # Bắt số trong văn bản (bỏ số dính chữ như U1).


def _norm_number(text: str) -> str:  # Chuẩn hóa số để so sánh (5.0 = 5, 07 = 7).
    value = text.replace(",", ".")  # Dấu phẩy thập phân thành dấu chấm.
    if "." in value:  # Có phần thập phân.
        value = value.rstrip("0").rstrip(".")  # Bỏ số 0 thừa cuối.
    return value.lstrip("0") or "0"  # Bỏ số 0 đầu.


def verify_numbers(answer: str, facts: dict[str, Any]) -> dict[str, Any]:  # Kiểm tra mọi số AI nêu có nằm trong FACTS không.
    known = {_norm_number(n) for n in _NUM_RE.findall(json.dumps(facts, ensure_ascii=False, default=str))}  # Tập số có thật trong FACTS.
    known.add("21")  # Số 21 trong tên "DASS-21" luôn hợp lệ.
    text = re.sub(r"(?m)^\s*(?:#+\s*)?\d+[.)]\s+", "", answer)  # Bỏ số thứ tự đầu dòng (1., 2)).
    text = text.replace("DASS-21", "").replace("DASS21", "")  # Bỏ tên thang đo.
    used = [_norm_number(n) for n in _NUM_RE.findall(text)]  # Các số AI đã nêu.
    unmatched = sorted({n for n in used if n not in known})  # Số không có trong FACTS.
    return {"ok": not unmatched, "checked": len(used), "unmatched": unmatched[:20]}  # Kết quả kiểm tra.


LATENCY_YELLOW_MS = 3500  # Trên 3,5 giây: cảnh báo vàng.
LATENCY_RED_MS = 7000  # Trên 7 giây (gấp đôi ngưỡng vàng): cảnh báo đỏ.
VN_TZ = timezone(timedelta(hours=7))  # Múi giờ Việt Nam để tính "hôm nay".


def _read_tail_jsonl(path: Path, limit: int = 20000) -> list[dict[str, Any]]:  # Đọc tối đa N dòng JSON cuối của một file nhật ký.
    if not path.exists():  # Chưa có file.
        return []  # Chưa có dữ liệu.
    rows: list[dict[str, Any]] = []  # Kết quả.
    try:  # File lỗi không được làm hỏng bảng điều hành.
        for line in path.read_text(encoding="utf-8").splitlines()[-limit:]:  # Chỉ lấy phần cuối.
            try:  # Một dòng hỏng thì bỏ qua dòng đó.
                obj = json.loads(line)  # Đọc JSON.
            except Exception:  # Dòng hỏng.
                continue  # Bỏ qua.
            if isinstance(obj, dict):  # Chỉ nhận đối tượng.
                rows.append(obj)  # Thêm vào kết quả.
    except Exception:  # Không đọc được file.
        return []  # Coi như chưa có dữ liệu.
    return rows  # Trả danh sách.


def telemetry_summary(telemetry_file: Path | None, user_code: Callable[[str], str] | None = None) -> dict[str, Any]:  # Tổng hợp hiệu suất từng mô hình trong ngày (giờ Việt Nam).
    today = datetime.now(VN_TZ).strftime("%d/%m/%Y")  # Ngày hôm nay.
    records = _read_tail_jsonl(telemetry_file) if telemetry_file else []  # Đọc nhật ký.
    todays = [r for r in records if datetime.fromtimestamp(float(r.get("at", 0)), VN_TZ).strftime("%d/%m/%Y") == today]  # Chỉ giữ bản ghi hôm nay.
    result: dict[str, Any] = {"ngay": today, "tong_luot_goi_hom_nay": len(todays), "mo_hinh": [], "bat_thuong": [], "hoc_sinh_chuyen_du_phong_lien_tiep": [], "luot_goi_gan_nhat": []}  # Khung kết quả.
    if not todays:  # Chưa có lượt gọi nào hôm nay.
        result["ghi_chu"] = "Chưa ghi nhận lượt gọi mô hình nào hôm nay (nhật ký bắt đầu ghi từ lúc cập nhật code này)."  # Nói rõ thay vì để trống.
        return result  # Không cần tính tiếp.
    groups: dict[str, list[dict[str, Any]]] = {}  # Gom theo "nhà cung cấp:mô hình".
    for r in todays:  # Duyệt từng bản ghi.
        groups.setdefault(f"{r.get('provider')}:{r.get('model')}", []).append(r)  # Thêm vào nhóm.
    for name, items in sorted(groups.items()):  # Từng mô hình.
        latencies = [float(i["ms"]) for i in items if isinstance(i.get("ms"), (int, float))]  # Các độ trễ đo được.
        average = round(sum(latencies) / len(latencies), 1) if latencies else None  # Độ trễ trung bình.
        ordered = sorted(latencies)  # Sắp xếp để lấy p95.
        p95 = ordered[max(0, math.ceil(len(ordered) * 0.95) - 1)] if ordered else None  # Độ trễ p95.
        level = "chua_do" if average is None else ("do" if average > LATENCY_RED_MS else "vang" if average > LATENCY_YELLOW_MS else "binh_thuong")  # Màu cảnh báo.
        result["mo_hinh"].append({  # Thẻ thống kê của mô hình.
            "ten": name,  # Tên đầy đủ.
            "so_luot": len(items),  # Số lượt gọi hôm nay.
            "do_tre_trung_binh_ms": average,  # Độ trễ trung bình.
            "do_tre_p95_ms": p95,  # Độ trễ p95.
            "so_loi": sum(1 for i in items if i.get("error")),  # Số lượt lỗi.
            "so_chuyen_tuyen": sum(1 for i in items if i.get("retry")),  # Số lần phải thử lại sang key/lần khác.
            "ty_le_phan_tai_phan_tram": round(len(items) * 100 / len(todays), 1),  # Phần trăm lượt gọi thực tế của mô hình này.
            "muc_do_tre": level,  # binh_thuong / vang / do.
        })  # Hết thẻ.
        recent = [float(i["ms"]) for i in items[-5:] if isinstance(i.get("ms"), (int, float))]  # 5 lượt gần nhất.
        if len(items) >= 5 and recent and sum(recent) / len(recent) > LATENCY_YELLOW_MS:  # Chậm bất thường.
            result["bat_thuong"].append(f"Mô hình {name} đang chậm: trung bình 5 lượt gần nhất là {round(sum(recent) / len(recent))} ms (ngưỡng {LATENCY_YELLOW_MS} ms).")  # Câu cảnh báo do code viết.
        errors = sum(1 for i in items if i.get("error"))  # Số lỗi của mô hình.
        if len(items) >= 5 and errors * 100 / len(items) > 20:  # Tỷ lệ lỗi cao.
            result["bat_thuong"].append(f"Mô hình {name} có {errors} lỗi trên {len(items)} lượt gọi hôm nay.")  # Câu cảnh báo do code viết.
    streaks: dict[str, int] = {}  # Chuỗi lượt lỗi/chuyển tuyến liên tiếp theo mã HS.
    for r in todays:  # Duyệt theo thời gian.
        who = r.get("username")  # Tên tài khoản của lượt gọi.
        if not who:  # Tác vụ nền không gắn học sinh.
            continue  # Bỏ qua.
        code = user_code(str(who)) if user_code else str(who)  # Đổi sang mã HS-.
        streaks[code] = streaks.get(code, 0) + 1 if (r.get("retry") or r.get("error")) else 0  # Tăng chuỗi khi lỗi/chuyển tuyến, về 0 khi thành công.
    for code, count in sorted(streaks.items(), key=lambda kv: -kv[1]):  # Chuỗi dài lên trước.
        if count >= 3:  # Từ 3 lần liên tiếp trở lên.
            result["hoc_sinh_chuyen_du_phong_lien_tiep"].append({"ma": code, "so_lan_lien_tiep": count})  # Ghi nhận.
            result["bat_thuong"].append(f"Phiên của {code} vừa lỗi hoặc phải chuyển dự phòng {count} lần liên tiếp.")  # Câu cảnh báo do code viết.
    for r in reversed(todays[-10:]):  # 10 lượt gọi gần nhất, mới trước.
        status = "Lỗi" if r.get("error") else ("Fallback" if r.get("retry") else "Thành công")  # Trạng thái 3 mức.
        result["luot_goi_gan_nhat"].append({"luc": datetime.fromtimestamp(float(r["at"]), VN_TZ).strftime("%H:%M:%S"), "ma": (user_code(str(r["username"])) if (user_code and r.get("username")) else "nền"), "mo_hinh": f"{r.get('provider')}:{r.get('model')}", "key_so": r.get("key_so") if r.get("key_so") is not None else "không có", "ms": r.get("ms"), "token": r.get("tokens") if r.get("tokens") is not None else "chưa đo", "trang_thai": status})  # Một dòng nhật ký.
    return result  # Trả bản tổng hợp.


def _parse_ts(value: Any) -> datetime | None:  # Đọc chuỗi thời gian ISO, coi giờ không múi giờ là UTC.
    try:  # Chuỗi sai định dạng thì trả None.
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))  # Đọc ISO.
    except Exception:  # Sai định dạng.
        return None  # Không dùng được.
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)  # Gắn UTC nếu thiếu múi giờ.


def response_time_stats(alert_file: Path | None) -> dict[str, Any]:  # Thời gian từ lúc phát cảnh báo khẩn tới lúc admin bấm "Đã tiếp nhận".
    base: dict[str, Any] = {"pham_vi": "100 cảnh báo gần nhất", "so_canh_bao_khan": 0, "da_tiep_nhan": 0, "chua_tiep_nhan": 0, "trung_binh_phut": None, "trung_vi_phut": None, "lau_nhat_phut": None}  # Khung kết quả (None nghĩa là chưa đo).
    if alert_file is None:  # Chưa cấu hình file.
        return base  # Trả khung trống.
    try:  # Module cảnh báo lỗi thì không làm hỏng bảng điều hành.
        from canh_bao_admin_xac_nhan import recent_alerts, acks_path  # Dùng đúng module xác nhận hiện có.
        alerts = [a for a in recent_alerts(alert_file) if a.get("urgent")]  # Chỉ cảnh báo khẩn.
        acked: dict[str, str] = {}  # Khóa cảnh báo -> thời điểm tiếp nhận.
        for obj in _read_tail_jsonl(acks_path(alert_file), 5000):  # Đọc file xác nhận.
            if obj.get("key") and obj.get("acked_at"):  # Bản ghi đủ thông tin.
                acked[str(obj["key"])] = str(obj["acked_at"])  # Lưu lại.
    except Exception:  # Không đọc được.
        return base  # Trả khung trống.
    minutes: list[float] = []  # Các khoảng thời gian đo được (phút).
    for a in alerts:  # Duyệt từng cảnh báo khẩn.
        start, end = _parse_ts(a.get("created_at")), _parse_ts(acked.get(str(a.get("alert_key"))))  # Lúc phát và lúc tiếp nhận.
        if start and end and end >= start:  # Chỉ tính khi đủ cả hai mốc.
            minutes.append((end - start).total_seconds() / 60)  # Đổi sang phút.
    minutes.sort()  # Sắp xếp để lấy trung vị.
    base.update({"so_canh_bao_khan": len(alerts), "da_tiep_nhan": sum(1 for a in alerts if a.get("acknowledged")), "chua_tiep_nhan": sum(1 for a in alerts if not a.get("acknowledged"))})  # Đếm trạng thái.
    if minutes:  # Có ít nhất một cảnh báo đo được.
        base.update({"trung_binh_phut": round(sum(minutes) / len(minutes), 1), "trung_vi_phut": round(minutes[len(minutes) // 2] if len(minutes) % 2 else (minutes[len(minutes) // 2 - 1] + minutes[len(minutes) // 2]) / 2, 1), "lau_nhat_phut": round(minutes[-1], 1)})  # Tính thống kê.
    return base  # Trả kết quả.


_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}  # Nhớ tạm kết quả AI.
_CACHE_TTL = 120.0  # Nhớ 2 phút để bấm liên tục không tốn hạn mức.
_CACHE_LOCK = threading.Lock()  # Khóa cache.


def _cache_get(key: str) -> dict[str, Any] | None:  # Lấy kết quả đã nhớ.
    with _CACHE_LOCK:  # Truy cập an toàn.
        item = _CACHE.get(key)  # Tìm theo khóa.
        if item and item[0] > time.monotonic():  # Còn hạn.
            return item[1]  # Trả kết quả.
        _CACHE.pop(key, None)  # Hết hạn thì xóa.
    return None  # Không có.


def _cache_put(key: str, value: dict[str, Any]) -> None:  # Lưu kết quả vào cache.
    with _CACHE_LOCK:  # Truy cập an toàn.
        if len(_CACHE) > 20:  # Quá nhiều mục.
            _CACHE.clear()  # Dọn sạch.
        _CACHE[key] = (time.monotonic() + _CACHE_TTL, value)  # Lưu kèm hạn dùng.


def _raise_http(error: Exception) -> None:  # Đổi lỗi nội bộ thành mã HTTP dễ hiểu.
    if isinstance(error, CloudflarePoolDisabled):  # AI đang tắt.
        raise HTTPException(status_code=423, detail=str(error))  # 423 = bị khóa.
    if isinstance(error, CloudflarePoolRequestError):  # Nội dung yêu cầu bị từ chối.
        raise HTTPException(status_code=422, detail=str(error))  # 422.
    if isinstance(error, CloudflarePoolUnavailable):  # Không tài khoản nào dùng được.
        raise HTTPException(status_code=503, detail=str(error))  # 503.
    log.warning("[CF_ADMIN_POOL] lỗi không mong đợi: %s", type(error).__name__)  # Ghi tên lỗi, không ghi nội dung.
    raise HTTPException(status_code=500, detail="Lỗi nội bộ khi gọi cụm Cloudflare Admin.")  # 500.


def create_cloudflare_admin_router(  # Dựng router admin; main.py truyền các hàm đọc dữ liệu vào.
    *,  # Chỉ nhận tham số có tên.
    require_admin: Callable[..., None],  # Hàm kiểm tra quyền admin có sẵn của dự án.
    read_dass_history: Callable[[], dict[str, Any]],  # Hàm đọc lịch sử DASS-21.
    collect_facts: Callable[[], dict[str, Any]],  # Hàm gom số liệu thật về người dùng, cảnh báo, API key.
    research_stats: Callable[[], dict[str, Any]] | None = None,  # Hàm thống kê nghiên cứu trước/sau (tùy chọn).
    switch_file: Path | None = None,  # File lưu trạng thái bật/tắt.
    telemetry_file: Path | None = None,  # File nhật ký từng lượt gọi mô hình.
    alert_file: Path | None = None,  # File cảnh báo (để đo thời gian tiếp cận hỗ trợ).
    user_code: Callable[[str], str] | None = None,  # Hàm đổi tên tài khoản sang mã HS-.
) -> APIRouter:  # Trả router.
    router = APIRouter()  # Tạo router mới.
    if switch_file is not None:  # Có file lưu công tắc.
        ADMIN_AI_SWITCH.bind(switch_file)  # Nạp trạng thái bật/tắt đã lưu.

    def build_facts() -> tuple[dict[str, Any], dict[str, str]]:  # Gom REALTIME_SYSTEM_SNAPSHOT; mọi số do code tính.
        base = collect_facts()  # Số liệu từ main.py (tài khoản, mã HS-, key chính, cảnh báo).
        alias_map = base.pop("_alias_map", {}) if isinstance(base, dict) else {}  # Bảng mã HS- -> tên tài khoản, KHÔNG gửi cho AI.
        facts = dict(base)  # Sao chép phần còn lại.
        facts["dass21"] = build_dass_summary(read_dass_history())  # Thêm thống kê DASS-21.
        pool = CF_ADMIN_POOL.status()  # Trạng thái 7 tài khoản Cloudflare của admin.
        facts["cum_cloudflare_admin"] = {  # Nhóm 7 key admin.
            "so_tai_khoan_da_nap": pool["configured_slots"],  # Số key đã nạp.
            "so_tai_khoan_san_sang": pool["ready_slots"],  # Số key sẵn sàng.
            "chi_tiet": [{"slot": r["slot"], "trang_thai": "san_sang" if r["state"] == "ready" else "dang_nghi", "loi_gan_nhat": r["last_error"] or "không có"} for r in pool["slots"]],  # Từng key: trạng thái và mã lỗi gần nhất.
        }  # Hết nhóm.
        facts["hieu_suat_mo_hinh"] = telemetry_summary(telemetry_file, user_code)  # Hiệu suất từng mô hình hôm nay + bất thường.
        facts["thoi_gian_tiep_can_ho_tro"] = response_time_stats(alert_file)  # Thời gian từ cảnh báo khẩn tới lúc tiếp nhận.
        facts["loi_he_thong_gan_nhat"] = ERROR_MONITOR.recent(5)  # 5 lỗi gần nhất kèm mã HTTP và nguyên nhân.
        facts["tong_loi_tu_luc_khoi_dong"] = ERROR_MONITOR.snapshot(limit=1)["totals"]  # Tổng cảnh báo/lỗi từ lúc server chạy.
        now_utc = datetime.now(timezone.utc)  # Thời điểm truy xuất.
        facts["thoi_diem_truy_xuat_utc"] = now_utc.isoformat(timespec="seconds")  # Giờ UTC.
        facts["thoi_diem_truy_xuat_gio_viet_nam"] = now_utc.astimezone(timezone(timedelta(hours=7))).strftime("%d/%m/%Y %H:%M:%S") + " (GMT+7)"  # Giờ Việt Nam hiện cho admin.
        return facts, alias_map  # Trả snapshot và bảng mã.

    QUICK_INTENTS = {  # Bốn nút lệnh nhanh: server tự ghép câu hỏi, không tin chữ từ trình duyệt.
        "health": "Kiểm tra sức khỏe hệ thống: tình trạng các API key chính, cụm Cloudflare admin và các lỗi gần nhất.",  # Nút 1.
        "stats": "Thống kê người dùng và tâm lý: số tài khoản, DASS-21 và xu hướng chung.",  # Nút 2.
        "urgent": "Lọc các học sinh cần can thiệp gấp (mức High và Critical): nêu mã HS và mức.",  # Nút 3.
        "errors": "Xem 5 lỗi kỹ thuật gần nhất, kèm mã lỗi HTTP và nguyên nhân.",  # Nút 4.
    }  # Hết bốn nút.

    @router.get("/api/admin/ai-monitor/state")  # Trạng thái công tắc + cụm.
    def ai_state(x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint đọc.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        return {"ok": True, "switch": ADMIN_AI_SWITCH.info(), "pool": CF_ADMIN_POOL.status()}  # Trả trạng thái.

    @router.post("/api/admin/ai-monitor/switch")  # Bật/tắt AI.
    async def ai_switch(http_request: Request, x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint ghi.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        try:  # Đọc JSON.
            body = await http_request.json()  # Nội dung gửi lên.
        except Exception:  # Không phải JSON.
            body = {}  # Coi như rỗng.
        if not isinstance(body, dict) or not isinstance(body.get("enabled"), bool):  # Bắt buộc có enabled là true/false.
            raise HTTPException(status_code=400, detail="Cần gửi {\"enabled\": true|false}.")  # Báo lỗi rõ.
        info = ADMIN_AI_SWITCH.set(body["enabled"])  # Đổi và lưu.
        log.info("[CF_ADMIN_SWITCH] admin đã %s AI giám sát", "BẬT" if info["enabled"] else "TẮT")  # Ghi lại ai đó đã đổi.
        return {"ok": True, "switch": ADMIN_AI_SWITCH.info()}  # Trả trạng thái mới.

    @router.get("/api/admin/ai-monitor/telemetry")  # Hiệu suất mô hình + thời gian tiếp cận, KHÔNG gọi AI.
    def ai_telemetry(x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint đọc.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        return {"ok": True, "hieu_suat_mo_hinh": telemetry_summary(telemetry_file, user_code), "thoi_gian_tiep_can_ho_tro": response_time_stats(alert_file), "nguong_do_tre_ms": {"vang": LATENCY_YELLOW_MS, "do": LATENCY_RED_MS}}  # Trả số liệu cho giao diện.

    @router.get("/api/admin/ai-monitor/facts")  # Số liệu thật, KHÔNG gọi AI.
    def ai_facts(x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint đọc.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        facts, alias_map = build_facts()  # Gom số liệu.
        return {"ok": True, "facts": facts, "alias_map": alias_map}  # Trả số liệu và bảng mã cho trình duyệt.

    @router.post("/api/admin/ai-monitor/ask")  # Hỏi AI giám sát.
    async def ai_ask(http_request: Request, x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint hỏi.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        try:  # Đọc JSON.
            body = await http_request.json()  # Nội dung gửi lên.
        except Exception:  # Không phải JSON.
            body = {}  # Coi như rỗng.
        intent = str(body.get("intent", "")) if isinstance(body, dict) else ""  # Nút lệnh nhanh admin vừa bấm (nếu có).
        question = QUICK_INTENTS.get(intent) or redact(body.get("question") if isinstance(body, dict) else "", limit=500)  # Nút nhanh dùng câu có sẵn; còn lại dùng câu admin gõ (đã che).
        if not ADMIN_AI_SWITCH.enabled:  # Kiểm tra sớm để khỏi tốn công gom số liệu.
            raise HTTPException(status_code=423, detail="AI giám sát đang TẮT. Admin cần bật lại.")  # Chặn.
        facts, alias_map = build_facts()  # Truy vấn dữ liệu thật ngay lúc này (không dùng dữ liệu cũ).
        facts_text = json.dumps({"REALTIME_SYSTEM_SNAPSHOT": facts}, ensure_ascii=False, default=str)[:15000]  # Đóng gói snapshot gửi cho AI.
        user_prompt = f"REALTIME_SYSTEM_SNAPSHOT (JSON, do server vừa truy vấn):\n{facts_text}\n\nCÂU HỎI CỦA QUẢN TRỊ VIÊN: {question or 'Hãy tóm tắt tình hình hiện tại và việc cần chú ý.'}"  # Ghép câu hỏi.
        cache_key = "monitor:" + hashlib.sha1(user_prompt.encode("utf-8")).hexdigest()  # Khóa cache theo nội dung.
        cached = _cache_get(cache_key)  # Thử lấy kết quả đã nhớ.
        if cached:  # Có.
            return {**cached, "cached": True}  # Trả luôn, không tốn hạn mức.
        try:  # Gọi AI.
            result = await CF_ADMIN_POOL.ask("admin_monitor", MONITOR_SYSTEM, user_prompt, max_tokens=3500)  # Gọi cụm 7 tài khoản.
        except Exception as error:  # Mọi lỗi.
            _raise_http(error)  # Đổi sang mã HTTP.
        verification = verify_numbers(result["text"], facts)  # Kiểm tra từng con số AI nêu.
        payload = {"ok": True, "analysis": result["text"], "verification": verification, "facts": facts, "alias_map": alias_map, "retrieved_at": facts["thoi_diem_truy_xuat_gio_viet_nam"], "model": result["model"], "slot": result["slot"], "attempts": result["attempts"]}  # Gói kết quả, kèm giờ truy xuất do server ghi.
        _cache_put(cache_key, payload)  # Nhớ tạm.
        return payload  # Trả kết quả.

    @router.get("/api/admin/cloudflare-pool/status")  # Trạng thái 7 tài khoản.
    def pool_status(x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint đọc.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        return {"ok": True, **CF_ADMIN_POOL.status()}  # Trả trạng thái.

    @router.post("/api/admin/cloudflare-pool/ping")  # Kiểm tra từng tài khoản.
    async def pool_ping(x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint kiểm tra.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        try:  # Gọi trong luồng phụ.
            results = await asyncio.to_thread(CF_ADMIN_POOL.ping_all_sync)  # Thử từng tài khoản.
        except Exception as error:  # Có thể do công tắc tắt.
            _raise_http(error)  # Đổi sang mã HTTP.
        return {"ok": True, "results": results, **CF_ADMIN_POOL.status()}  # Trả kết quả.

    @router.post("/api/admin/analytics-agent")  # Analytics Agent: tổng hợp DASS-21.
    async def analytics_agent(http_request: Request, x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint hỏi.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        try:  # Đọc JSON.
            body = await http_request.json()  # Nội dung gửi lên.
        except Exception:  # Không phải JSON.
            body = {}  # Coi như rỗng.
        question = redact(body.get("question") if isinstance(body, dict) else "", limit=500)  # Câu hỏi đã che.
        summary = build_dass_summary(read_dass_history())  # Tổng hợp số liệu.
        if summary["so_nguoi_da_lam_test"] == 0:  # Chưa có dữ liệu.
            return {"ok": True, "analysis": "Chưa có dữ liệu DASS-21 nào để tổng hợp.", "stats": summary, "ai_used": False}  # Không cần gọi AI.
        if not ADMIN_AI_SWITCH.enabled:  # AI đang tắt.
            raise HTTPException(status_code=423, detail="AI giám sát đang TẮT. Admin cần bật lại.")  # Chặn.
        research: dict[str, Any] | None = None  # Thống kê nghiên cứu (tùy chọn).
        if research_stats is not None:  # Có hàm cung cấp.
            try:  # Lỗi không được làm hỏng cả yêu cầu.
                research = research_stats()  # Lấy thống kê.
            except Exception:  # Lỗi đọc dữ liệu.
                research = None  # Bỏ qua phần này.
        data = {"dass21": summary, "nghien_cuu_truoc_sau": research}  # Dữ liệu gửi cho AI.
        data_block = json.dumps(data, ensure_ascii=False, default=str)[:12000]  # Chuỗi JSON giới hạn kích thước.
        user_prompt = f"DỮ LIỆU ĐÃ ẨN DANH (JSON):\n{data_block}\n\nCÂU HỎI CỦA QUẢN TRỊ VIÊN: {question or 'Hãy tổng hợp tình hình chung.'}"  # Ghép câu hỏi.
        cache_key = "analytics:" + hashlib.sha1(user_prompt.encode("utf-8")).hexdigest()  # Khóa cache.
        cached = _cache_get(cache_key)  # Thử cache.
        if cached:  # Có.
            return {**cached, "cached": True}  # Trả luôn.
        try:  # Gọi AI.
            result = await CF_ADMIN_POOL.ask("analytics_agent", ANALYTICS_SYSTEM, user_prompt, max_tokens=3500)  # Gọi cụm.
        except Exception as error:  # Mọi lỗi.
            _raise_http(error)  # Đổi sang mã HTTP.
        payload = {"ok": True, "analysis": result["text"], "verification": verify_numbers(result["text"], data), "stats": summary, "ai_used": True, "model": result["model"], "slot": result["slot"], "attempts": result["attempts"]}  # Gói kết quả.
        _cache_put(cache_key, payload)  # Nhớ tạm.
        return payload  # Trả kết quả.

    @router.get("/api/admin/error-monitor")  # Danh sách nhóm lỗi, không gọi AI.
    def error_monitor(limit: int = 40, level: str = "WARNING", x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint đọc.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        return {"ok": True, **ERROR_MONITOR.snapshot(limit=limit, min_level=level)}  # Trả ảnh chụp lỗi.

    @router.post("/api/admin/error-monitor/analyze")  # AI phân tích lỗi.
    async def error_monitor_analyze(x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Endpoint phân tích.
        require_admin(x_admin_key, authorization)  # Chỉ admin.
        snapshot = ERROR_MONITOR.snapshot(limit=25, min_level="WARNING")  # Lấy lỗi đã gom.
        if not snapshot["groups"]:  # Chưa có lỗi.
            return {"ok": True, "analysis": "Chưa ghi nhận cảnh báo hay lỗi nào kể từ lúc server khởi động.", "snapshot": snapshot, "ai_used": False}  # Không cần gọi AI.
        if not ADMIN_AI_SWITCH.enabled:  # AI đang tắt.
            raise HTTPException(status_code=423, detail="AI giám sát đang TẮT. Admin cần bật lại.")  # Chặn.
        lines = [f"[{g['level']}] x{g['count']} | {g['logger']} | {g['exception'] or '-'} | {g['where'] or '-'} | {g['message']}" for g in snapshot["groups"]]  # Mỗi nhóm một dòng.
        user_prompt = f"Thời điểm bắt đầu ghi: {snapshot['since']}\nTổng: {json.dumps(snapshot['totals'])}\nCÁC NHÓM LỖI:\n" + "\n".join(lines)  # Ghép nội dung.
        cache_key = "errors:" + hashlib.sha1(user_prompt.encode("utf-8")).hexdigest()  # Khóa cache.
        cached = _cache_get(cache_key)  # Thử cache.
        if cached:  # Có.
            return {**cached, "cached": True}  # Trả luôn.
        try:  # Gọi AI.
            result = await CF_ADMIN_POOL.ask("error_monitoring", ERROR_SYSTEM, user_prompt, max_tokens=3500)  # Gọi cụm.
        except Exception as error:  # Mọi lỗi.
            _raise_http(error)  # Đổi sang mã HTTP.
        payload = {"ok": True, "analysis": result["text"], "verification": verify_numbers(result["text"], {"snapshot": snapshot}), "snapshot": snapshot, "ai_used": True, "model": result["model"], "slot": result["slot"], "attempts": result["attempts"]}  # Gói kết quả.
        _cache_put(cache_key, payload)  # Nhớ tạm.
        return payload  # Trả kết quả.

    return router  # Trả router cho main.py gắn vào app.