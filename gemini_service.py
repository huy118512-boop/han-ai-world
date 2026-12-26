"""Gemini text fallback + on-demand Live WebSocket bridge for Pure 2D Garden.

API keys are read only from environment variables (GEMINI_API_KEY_1..7). Each key is treated as an
independent account: cooldowns are tracked per (key, model), so one exhausted key never blocks the others.
"""
# Nạp `from __future__ import annotations` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
from __future__ import annotations

# Nạp `import asyncio` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import asyncio
# Nạp `import base64` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import base64
# Nạp `import inspect` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import inspect
# Nạp `import logging` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import logging
# Nạp `import os` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import os
# Nạp `import re` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import re
import secrets  # tạo mã ngẫu nhiên riêng cho mỗi phiên Live
import unicodedata
# Nạp `from typing import Any, Callable` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
from typing import Any, Callable

# Nạp `from fastapi import APIRouter, WebSocket, WebSocketDisconnect` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

# Bao thao tác có thể phát sinh lỗi; các nhánh `except/finally` xử lý và dọn tài nguyên.
try:
    # Nạp `from google import genai` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
    from google import genai
    # Nạp `from google.genai import types as genai_types` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
    from google.genai import types as genai_types
except Exception:  # app may still start without Gemini SDK in a local dev install
    genai = None
    # Khởi tạo/cập nhật `genai_types`; giá trị này được dùng ở các bước xử lý phía sau.
    genai_types = None

# Khởi tạo/cập nhật `logger`; giá trị này được dùng ở các bước xử lý phía sau.
logger = logging.getLogger("gia_han.gemini")

# Khởi tạo/cập nhật `GEMINI_FLASH_MODEL`; giá trị này được dùng ở các bước xử lý phía sau.
GEMINI_FLASH_MODEL = os.getenv("GEMINI_FLASH_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"
# Khởi tạo/cập nhật `GEMINI_LIVE_MODEL`; giá trị này được dùng ở các bước xử lý phía sau.
GEMINI_LIVE_MODEL = os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live").strip() or "gemini-3.8-live"
GEMINI_LIVE_VOICE_DEFAULT = "Aoede"  # giọng mặc định của dự án khi không cấu hình gì

# Deadline riêng để Gemini fallback không giữ một lượt chat vô hạn.
def _bounded_seconds(name: str, default: float, minimum: float, maximum: float) -> float:
    # Bao thao tác có thể phát sinh lỗi trong `_bounded_seconds`; các nhánh `except/finally` xử lý và dọn tài nguyên.
    try:
        # Trả `max(minimum, min(maximum, float(os.getenv(name, str(default…` về cho nơi gọi trong `_bounded_seconds`.
        return max(minimum, min(maximum, float(os.getenv(name, str(default)))))
    except (TypeError, ValueError):
        # Trả `default` về cho nơi gọi trong `_bounded_seconds`.
        return default

# Khởi tạo/cập nhật `GEMINI_REQUEST_TIMEOUT_SECONDS`; giá trị này được dùng ở các bước xử lý phía sau.
GEMINI_REQUEST_TIMEOUT_SECONDS = _bounded_seconds("GEMINI_REQUEST_TIMEOUT_SECONDS", 12.0, 2.0, 30.0)
# Khởi tạo/cập nhật `GEMINI_RETRY_BUDGET_SECONDS`; giá trị này được dùng ở các bước xử lý phía sau.
GEMINI_RETRY_BUDGET_SECONDS = _bounded_seconds("GEMINI_RETRY_BUDGET_SECONDS", 16.0, 3.0, 45.0)
# Số key Gemini khỏe tối đa được thử trong một lượt gọi (mặc định 5, tối đa 7 key độc lập).
GEMINI_MAX_KEY_ATTEMPTS = int(_bounded_seconds("GEMINI_MAX_KEY_ATTEMPTS", 5, 1, 7))
# Cooldown ngắn cho key gặp lỗi mạng/timeout/5xx tạm thời (giây).
GEMINI_TRANSIENT_COOLDOWN_SECONDS = _bounded_seconds("GEMINI_TRANSIENT_COOLDOWN_SECONDS", 5.0, 1.0, 60.0)
# Cooldown cho key hết hạn mức theo ngày (RPD), tránh gọi lại key đã cạn trong cùng ngày (giây).
GEMINI_DAILY_QUOTA_COOLDOWN_SECONDS = _bounded_seconds("GEMINI_DAILY_QUOTA_COOLDOWN_SECONDS", 3600.0, 60.0, 21600.0)
# Khởi tạo/cập nhật `GEMINI_LIVE_CONNECT_TIMEOUT_SEC…`; giá trị này được dùng ở các bước xử lý phía sau.
GEMINI_LIVE_CONNECT_TIMEOUT_SECONDS = _bounded_seconds("GEMINI_LIVE_CONNECT_TIMEOUT_SECONDS", 12.0, 3.0, 30.0)
# Khởi tạo/cập nhật `GEMINI_CLOSE_TIMEOUT_SECONDS`; giá trị này được dùng ở các bước xử lý phía sau.
GEMINI_CLOSE_TIMEOUT_SECONDS = 2.0


def _clean_voice_name(raw: Any) -> str:  # lọc tên giọng đọc lấy từ biến môi trường
    name = str(raw or "").strip()  # bỏ khoảng trắng thừa ở hai đầu
    if re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{1,31}", name):  # tên giọng hợp lệ chỉ gồm chữ, số, gạch dưới
        return name  # hợp lệ thì giữ nguyên chữ hoa chữ thường
    if name:  # có nhập nhưng sai định dạng
        logger.warning("GEMINI_LIVE_VOICE sai định dạng, dùng giọng mặc định %s", GEMINI_LIVE_VOICE_DEFAULT)  # không in giá trị sai ra log
    return GEMINI_LIVE_VOICE_DEFAULT  # trả về giọng mặc định


GEMINI_LIVE_VOICE = _clean_voice_name(os.getenv("GEMINI_LIVE_VOICE", ""))  # giọng thật sự dùng cho MỌI phiên Live
GEMINI_LIVE_TRACE = os.getenv("GEMINI_LIVE_TRACE", "").strip() == "1"  # đặt =1 để ghi log thứ tự sự kiện (không ghi nội dung)


# Hàm `_read_keys` dùng để thực hiện nhiệm vụ chuyên biệt; giữ đúng contract đầu vào/đầu ra của module.
def _read_keys() -> list[str]:
    # Khởi tạo/cập nhật `values` trong `_read_keys`; giá trị này được dùng ở các bước xử lý phía sau.
    values = [os.getenv(f"GEMINI_API_KEY_{i}", "").strip() for i in range(1, 8)]
    # Khởi tạo/cập nhật `legacy` trong `_read_keys`; giá trị này được dùng ở các bước xử lý phía sau.
    legacy = os.getenv("GEMINI_API_KEY", "").strip()
    # Rẽ nhánh khi `legacy and (not any(values))` trong `_read_keys`; các nhánh dưới xử lý từng trường hợp.
    if legacy and not any(values):
        # Khởi tạo/cập nhật `values` trong `_read_keys`; giá trị này được dùng ở các bước xử lý phía sau.
        values = [legacy]
    # Khai báo và khởi tạo `result` trong `_read_keys`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    result: list[str] = []
    # Khai báo và khởi tạo `seen` trong `_read_keys`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    seen: set[str] = set()
    # Duyệt `values` theo biến `value` trong `_read_keys`.
    for value in values:
        # Rẽ nhánh khi `value and value not in seen` trong `_read_keys`; các nhánh dưới xử lý từng trường hợp.
        if value and value not in seen:
            # Thực thi biểu thức `seen.add(value)` trong `_read_keys`; thao tác này tạo tác dụng phụ cần thiết.
            seen.add(value)
            # Thực thi biểu thức `result.append(value)` trong `_read_keys`; thao tác này tạo tác dụng phụ cần thiết.
            result.append(value)
    # Trả `result` về cho nơi gọi trong `_read_keys`.
    return result


# Hàm `_is_quota_error` dùng để thực hiện nhiệm vụ chuyên biệt; giữ đúng contract đầu vào/đầu ra của module.
def _is_quota_error(exc: BaseException) -> bool:
    # Khởi tạo/cập nhật `status` trong `_is_quota_error`; giá trị này được dùng ở các bước xử lý phía sau.
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    # Khởi tạo/cập nhật `code` trong `_is_quota_error`; giá trị này được dùng ở các bước xử lý phía sau.
    code = str(getattr(exc, "code", "") or "").upper()
    # Khởi tạo/cập nhật `message` trong `_is_quota_error`; giá trị này được dùng ở các bước xử lý phía sau.
    message = str(exc).upper()
    # Trả `str(status).strip() == '429' or 'RESOURCE_EXHAUSTED' in cod…` về cho nơi gọi trong `_is_quota_error`.
    return str(status).strip() == "429" or "RESOURCE_EXHAUSTED" in code or "RESOURCE_EXHAUSTED" in message or "QUOTA EXCEEDED" in message


# Hàm `_is_credential_error` dùng để thực hiện nhiệm vụ chuyên biệt; giữ đúng contract đầu vào/đầu ra của module.
def _is_credential_error(exc: BaseException) -> bool:
    # Khởi tạo/cập nhật `status` trong `_is_credential_error`; giá trị này được dùng ở các bước xử lý phía sau.
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    # Khởi tạo/cập nhật `code` trong `_is_credential_error`; giá trị này được dùng ở các bước xử lý phía sau.
    code = str(getattr(exc, "code", "") or "").upper()
    # Khởi tạo/cập nhật `message` trong `_is_credential_error`; giá trị này được dùng ở các bước xử lý phía sau.
    message = str(exc).upper()
    # Rẽ nhánh khi `str(status).strip() == '401'` trong `_is_credential_error`; các nhánh dưới xử lý từng trường hợp.
    if str(status).strip() == "401":
        # Trả `True` về cho nơi gọi trong `_is_credential_error`.
        return True
    # 403 thường còn có thể là quyền model/project; chỉ đổi key khi nói rõ key sai.
    return any(x in code or x in message for x in ("UNAUTHENTICATED", "API_KEY_INVALID", "INVALID API KEY", "API KEY INVALID", "INVALID CREDENTIAL"))


# Hàm `_is_transient_error` dùng để thực hiện nhiệm vụ chuyên biệt; giữ đúng contract đầu vào/đầu ra của module.
def _is_transient_error(exc: BaseException) -> bool:
    # Khởi tạo/cập nhật `status` trong `_is_transient_error`; giá trị này được dùng ở các bước xử lý phía sau.
    status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    # Trả `str(status).strip() in {'408', '500', '502', '503', '504'} …` về cho nơi gọi trong `_is_transient_error`.
    return str(status).strip() in {"408", "500", "502", "503", "504"} or isinstance(exc, (TimeoutError, asyncio.TimeoutError, ConnectionError)) or "TIMEOUT" in type(exc).__name__.upper() or "CONNECTION" in type(exc).__name__.upper()


# Hàm `_retry_after_seconds` dùng để Đọc Retry-After hoặc retryDelay; không log body/provider detail; giữ đúng contract đầu vào/đầu ra của module.
def _retry_after_seconds(exc: BaseException, default: float = 30.0) -> float:
    """Đọc Retry-After hoặc retryDelay; không log body/provider detail."""
    # Khởi tạo/cập nhật `response` trong `_retry_after_seconds`; giá trị này được dùng ở các bước xử lý phía sau.
    response = getattr(exc, "response", None)
    # Khởi tạo/cập nhật `headers` trong `_retry_after_seconds`; giá trị này được dùng ở các bước xử lý phía sau.
    headers = getattr(response, "headers", None)
    # Rẽ nhánh khi `headers is not None` trong `_retry_after_seconds`; các nhánh dưới xử lý từng trường hợp.
    if headers is not None:
        # Bao thao tác có thể phát sinh lỗi trong `_retry_after_seconds`; các nhánh `except/finally` xử lý và dọn tài nguyên.
        try:
            # Khởi tạo/cập nhật `raw` trong `_retry_after_seconds`; giá trị này được dùng ở các bước xử lý phía sau.
            raw = headers.get("retry-after") or headers.get("Retry-After")
            # Rẽ nhánh khi `raw is not None` trong `_retry_after_seconds`; các nhánh dưới xử lý từng trường hợp.
            if raw is not None:
                # Trả `max(5.0, min(float(raw) + 0.5, 300.0))` về cho nơi gọi trong `_retry_after_seconds`.
                return max(5.0, min(float(raw) + 0.5, 300.0))
        except (TypeError, ValueError):
            # Nhánh này cố ý không làm gì trong `_retry_after_seconds`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
            pass
    # Khởi tạo/cập nhật `detail` trong `_retry_after_seconds`; giá trị này được dùng ở các bước xử lý phía sau.
    detail = (str(getattr(exc, "body", "")) + " " + str(exc)).lower()
    # Khởi tạo/cập nhật `match` trong `_retry_after_seconds`; giá trị này được dùng ở các bước xử lý phía sau.
    match = re.search(r"retry(?:\s+in|delay)[^0-9]{0,24}(\d+(?:\.\d+)?)\s*s", detail)
    # Rẽ nhánh khi `match` trong `_retry_after_seconds`; các nhánh dưới xử lý từng trường hợp.
    if match:
        # Bao thao tác có thể phát sinh lỗi trong `_retry_after_seconds`; các nhánh `except/finally` xử lý và dọn tài nguyên.
        try:
            # Trả `max(5.0, min(float(match.group(1)) + 0.5, 300.0))` về cho nơi gọi trong `_retry_after_seconds`.
            return max(5.0, min(float(match.group(1)) + 0.5, 300.0))
        except ValueError:
            # Nhánh này cố ý không làm gì trong `_retry_after_seconds`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
            pass
    # Trả `max(5.0, min(float(default), 300.0))` về cho nơi gọi trong `_retry_after_seconds`.
    return max(5.0, min(float(default), 300.0))


# Hàm `_safe_key_label` dùng để thực hiện nhiệm vụ chuyên biệt; giữ đúng contract đầu vào/đầu ra của module.
def _safe_key_label(key: str) -> str:
    # Trả `'****' + key[-4:] if len(key) > 4 else '****'` về cho nơi gọi trong `_safe_key_label`.
    return "****" + key[-4:] if len(key) > 4 else "****"

# Số byte ảnh tối đa chấp nhận cho Gemini Vision (5 MB sau khi giải mã).
GEMINI_VISION_MAX_IMAGE_BYTES = 5 * 1024 * 1024
# Các loại ảnh Gemini hỗ trợ khi gửi trực tiếp bằng byte.
_VISION_MIME_TYPES = frozenset({"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"})


# Hàm `_decode_image_data_url` tách loại ảnh và byte từ data URL base64; trả None nếu sai định dạng hoặc quá lớn.
def _decode_image_data_url(data_url: Any) -> tuple[str, bytes] | None:
    # Khớp đúng dạng data:image/<loại>;base64,<dữ liệu>.
    found = re.fullmatch(r"data:(image/[A-Za-z0-9.+-]+);base64,(.+)", str(data_url or "").strip(), flags=re.DOTALL)
    # Không đúng dạng thì từ chối.
    if not found:
        # Trả None để caller bỏ qua.
        return None
    # Chuẩn hóa loại ảnh về chữ thường, đổi image/jpg thành image/jpeg.
    mime_type = found.group(1).lower().replace("image/jpg", "image/jpeg")
    # Loại ảnh không được hỗ trợ thì từ chối.
    if mime_type not in _VISION_MIME_TYPES:
        # Trả None để caller bỏ qua.
        return None
    # Bỏ mọi khoảng trắng/xuống dòng trong chuỗi base64.
    payload = re.sub(r"\s+", "", found.group(2))
    # Chặn sớm chuỗi quá dài trước khi giải mã (base64 lớn hơn byte khoảng 4/3 lần).
    if len(payload) > GEMINI_VISION_MAX_IMAGE_BYTES * 4 // 3 + 8:
        # Trả None để caller bỏ qua.
        return None
    # Giải mã base64 nghiêm ngặt, lỗi định dạng thì từ chối.
    try:
        # Giải mã thành byte ảnh.
        image_bytes = base64.b64decode(payload, validate=True)
    except Exception:
        # Trả None vì base64 không hợp lệ.
        return None
    # Ảnh rỗng hoặc vượt giới hạn thì từ chối.
    if not image_bytes or len(image_bytes) > GEMINI_VISION_MAX_IMAGE_BYTES:
        # Trả None để caller bỏ qua.
        return None
    # Trả loại ảnh và byte ảnh hợp lệ.
    return mime_type, image_bytes

def _pcm_ms(num_bytes: int, mime: str) -> int:  # tính độ dài âm thanh PCM 16-bit mono theo mili-giây
    found = re.search(r"rate=(\d+)", mime or "")  # tìm tốc độ lấy mẫu trong mime, ví dụ rate=24000
    rate = int(found.group(1)) if found else 24000  # không thấy thì dùng 24000 (đầu ra của Live luôn là 24 kHz)
    if rate <= 0:  # tránh chia cho 0
        rate = 24000  # đặt lại mặc định
    return int(round(num_bytes / 2 / rate * 1000))  # mỗi mẫu 2 byte nên chia 2, rồi đổi giây ra mili-giây


def _with_context_compression(config: dict[str, Any]) -> dict[str, Any]:  # thêm nén ngữ cảnh nếu SDK đang cài chấp nhận
    # Tài liệu Live API: không nén thì phiên có camera (âm thanh + hình) chỉ sống 2 phút, có nén thì kéo dài được.
    if os.getenv("GEMINI_LIVE_COMPRESSION", "1").strip() == "0":  # đặt =0 trong .env để tắt nhanh nếu có sự cố
        return config  # giữ cấu hình cũ
    candidate = {**config, "context_window_compression": {"sliding_window": {}}}  # bản cấu hình có thêm nén ngữ cảnh
    try:  # kiểm tra trước khi dùng thật
        genai_types.LiveConnectConfig(**candidate)  # SDK sẽ báo lỗi nếu không nhận cấu hình này
    except Exception:  # SDK chưa cài hoặc không nhận tên trường
        logger.warning("Không bật context_window_compression (SDK không chấp nhận); phiên có camera sẽ bị cắt sau khoảng 2 phút")  # báo rõ hậu quả
        return config  # dùng cấu hình cũ để vẫn kết nối được
    return candidate  # dùng cấu hình có nén ngữ cảnh


# Hàm `build_live_addressing_instruction` dùng để Câu hướng dẫn xưng hô cố định cho phiên Live (rỗng nếu người dùng không cố định); giữ đúng contract đầu vào/đầu ra của module.
def build_live_addressing_instruction(packet: Any) -> str:
    """Câu hướng dẫn xưng hô cố định cho phiên Live (rỗng nếu người dùng không cố định)."""
    # Rẽ nhánh khi `not isinstance(packet, dict) or str(packet.get('addressing_mode') or ''…` trong `build_live_addressing_instruction`; các nhánh dưới xử lý từng trường hợp.
    if not isinstance(packet, dict) or str(packet.get("addressing_mode") or "").lower() != "custom":
        # Trả `''` về cho nơi gọi trong `build_live_addressing_instruction`.
        return ""

    # Hàm `clean` dùng để thực hiện nhiệm vụ chuyên biệt trong `build_live_addressing_instruction`; giữ đúng contract đầu vào/đầu ra của module.
    def clean(value: Any) -> str:
        # Khởi tạo/cập nhật `text` trong `clean`; giá trị này được dùng ở các bước xử lý phía sau.
        text = re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(value or ""))).strip()
        # Trả `text if re.fullmatch('[A-Za-zÀ-ỹĐđ ]{1,24}', text) else ''` về cho nơi gọi trong `clean`.
        return text if re.fullmatch(r"[A-Za-zÀ-ỹĐđ ]{1,24}", text) else ""

    # Khởi tạo/cập nhật `you` trong `build_live_addressing_instruction`; giá trị này được dùng ở các bước xử lý phía sau.
    you = clean(packet.get("han_calls_user")).lower()
    # Khởi tạo/cập nhật `me` trong `build_live_addressing_instruction`; giá trị này được dùng ở các bước xử lý phía sau.
    me = clean(packet.get("user_calls_han"))
    # Rẽ nhánh khi `not you or not me` trong `build_live_addressing_instruction`; các nhánh dưới xử lý từng trường hợp.
    if not you or not me:
        # Trả `''` về cho nơi gọi trong `build_live_addressing_instruction`.
        return ""
    # Khởi tạo/cập nhật `me` trong `build_live_addressing_instruction`; giá trị này được dùng ở các bước xử lý phía sau.
    me = "Hân" if me.lower() == "hân" else me.lower()
    # Khởi tạo/cập nhật `self_rule` trong `build_live_addressing_instruction`; giá trị này được dùng ở các bước xử lý phía sau.
    self_rule = "tự xưng bằng tên \"Hân\"" if me == "Hân" else f"tự xưng là \"{me}\""
    # Trả `f' Xưng hô cố định do người dùng chọn: gọi người dùng là "{…` về cho nơi gọi trong `build_live_addressing_instruction`.
    return (
        f" Xưng hô cố định do người dùng chọn: gọi người dùng là \"{you}\" và {self_rule}. "
        "Giữ đúng cặp này trong cả phiên, không đổi sang đại từ khác dù người dùng nói kiểu khác."
    )


# Lớp `GeminiService` dùng để gom trạng thái và hành vi liên quan; các phương thức bên dưới thuộc lớp này.
class GeminiService:
    # Hàm `__init__` dùng để thực hiện nhiệm vụ chuyên biệt trong `GeminiService`; giữ đúng contract đầu vào/đầu ra của module.
    def __init__(self) -> None:
        # Khởi tạo/cập nhật `self.keys` trong `__init__`; giá trị này được dùng ở các bước xử lý phía sau.
        self.keys = _read_keys()
        # Khởi tạo/cập nhật `self._cursor` trong `__init__`; giá trị này được dùng ở các bước xử lý phía sau.
        self._cursor = 0
        # Khởi tạo/cập nhật `self._lock` trong `__init__`; giá trị này được dùng ở các bước xử lý phía sau.
        self._lock = asyncio.Lock()
        # Cooldown quota theo cặp (key, model) để một key hết 5 RPM / 20 RPD không khóa các key còn lại.
        self._model_quota_until: dict[tuple[str, str], float] = {}
        # Cooldown 403/404/credential/lỗi tạm thời theo cặp (key, model), không ảnh hưởng key hoặc model khác.
        self._model_unavailable_until: dict[tuple[str, str], float] = {}

    # Hàm `configured` dùng để thực hiện nhiệm vụ chuyên biệt trong `GeminiService`; giữ đúng contract đầu vào/đầu ra của module.
    @property
    # Báo Gemini Flash/Live đã có SDK và ít nhất một credential cấu hình.
    def configured(self) -> bool:
        # Trả `bool(self.keys and genai is not None)` về cho nơi gọi trong `configured`.
        return bool(self.keys and genai is not None)

    # Hàm `key_count` dùng để thực hiện nhiệm vụ chuyên biệt trong `GeminiService`; giữ đúng contract đầu vào/đầu ra của module.
    @property
    # Trả số lượng Gemini API key duy nhất đã nạp, không để lộ giá trị key.
    def key_count(self) -> int:
        # Trả `len(self.keys)` về cho nơi gọi trong `key_count`.
        return len(self.keys)

    # Hàm async `_rotated_keys` trả các key Gemini đang khỏe cho `model`, xoay đều theo con trỏ `_cursor`.
    async def _rotated_keys(self, model: str | None = None) -> list[str]:
        # Chưa có key nào thì trả danh sách rỗng.
        if not self.keys:
            # Trả danh sách rỗng cho caller.
            return []
        # Khóa bất đồng bộ khi đọc cooldown và dịch con trỏ vòng.
        async with self._lock:
            # Lấy mốc thời gian đơn điệu của event loop.
            now = asyncio.get_running_loop().time()
            # Điểm bắt đầu của lượt này trên vòng tròn tất cả các key.
            start = self._cursor % len(self.keys)
            # Dịch con trỏ để lượt sau bắt đầu từ key kế tiếp.
            self._cursor = (self._cursor + 1) % len(self.keys)
            # Danh sách tất cả key theo thứ tự vòng tròn bắt đầu từ `start`.
            rotated = self.keys[start:] + self.keys[:start]
            # Không biết model thì trả nguyên vòng tròn.
            if not model:
                # Trả tất cả key theo thứ tự xoay.
                return rotated
            # Chỉ giữ key không đang cooldown quota hoặc unavailable cho đúng cặp (key, model).
            return [
                key for key in rotated
                if max(self._model_quota_until.get((key, model), 0.0), self._model_unavailable_until.get((key, model), 0.0)) <= now
            ]

    # Hàm `_cooldown_pairs` trả các cặp (key, model) cần ghi cooldown; không truyền key thì áp cho mọi key (tương thích cũ).
    def _cooldown_pairs(self, model: str, key: str | None) -> list[tuple[str, str]]:
        # Có key cụ thể thì chỉ cooldown riêng key đó; không thì cooldown mọi key của model.
        return [(key, model)] if key else [(item, model) for item in self.keys]

    # Hàm `_is_daily_quota` nhận diện hết hạn mức theo ngày (RPD) để cooldown lâu hơn hạn mức theo phút (RPM).
    @staticmethod
    # Trả True khi lỗi nói rõ hết hạn mức theo ngày.
    def _is_daily_quota(exc: BaseException) -> bool:
        # Ghép thông tin lỗi về chữ thường để dò từ khóa.
        detail = (str(getattr(exc, "body", "")) + " " + str(exc)).lower()
        # Dấu hiệu quota theo ngày của Gemini.
        return any(marker in detail for marker in ("perday", "per day", "requests_per_day", "rpd"))

    # Hàm async `_mark_model_quota` ghi cooldown quota cho đúng cặp (key, model); thiếu key thì áp cho mọi key.
    async def _mark_model_quota(self, model: str, exc: BaseException, key: str | None = None) -> None:
        # Quota theo ngày nghỉ lâu, quota theo phút nghỉ theo Retry-After.
        wait = GEMINI_DAILY_QUOTA_COOLDOWN_SECONDS if self._is_daily_quota(exc) else _retry_after_seconds(exc)
        # Mốc hết cooldown theo đồng hồ đơn điệu của event loop.
        until = asyncio.get_running_loop().time() + wait
        # Khóa bất đồng bộ khi ghi bảng cooldown.
        async with self._lock:
            # Ghi cooldown cho từng cặp bị ảnh hưởng.
            for pair in self._cooldown_pairs(model, key):
                # Giữ mốc xa hơn nếu cặp này đã có cooldown dài hơn.
                self._model_quota_until[pair] = max(self._model_quota_until.get(pair, 0.0), until)

    # Hàm async `_mark_model_unavailable` ghi cooldown 403/404/credential cho đúng cặp (key, model).
    async def _mark_model_unavailable(self, model: str, seconds: float = 600.0, key: str | None = None) -> None:
        # Mốc hết cooldown, kẹp trong khoảng 30 giây đến 1 giờ.
        until = asyncio.get_running_loop().time() + max(30.0, min(float(seconds), 3600.0))
        # Khóa bất đồng bộ khi ghi bảng cooldown.
        async with self._lock:
            # Ghi cooldown cho từng cặp bị ảnh hưởng.
            for pair in self._cooldown_pairs(model, key):
                # Giữ mốc xa hơn nếu cặp này đã có cooldown dài hơn.
                self._model_unavailable_until[pair] = max(self._model_unavailable_until.get(pair, 0.0), until)

    # Hàm async `_mark_key_transient` ghi cooldown ngắn cho đúng cặp (key, model) khi gặp lỗi mạng/timeout/5xx.
    async def _mark_key_transient(self, key: str, model: str, seconds: float = GEMINI_TRANSIENT_COOLDOWN_SECONDS) -> None:
        # Mốc hết cooldown ngắn (không áp mức tối thiểu 30 giây).
        until = asyncio.get_running_loop().time() + max(0.5, float(seconds))
        # Khóa bất đồng bộ khi ghi bảng cooldown.
        async with self._lock:
            # Cặp (key, model) cần cooldown.
            pair = (key, model)
            # Giữ mốc xa hơn nếu cặp này đã có cooldown dài hơn.
            self._model_unavailable_until[pair] = max(self._model_unavailable_until.get(pair, 0.0), until)

    # Hàm async `_cooldown_key_after_error` phân loại lỗi, ghi cooldown riêng (key, model) và báo có nên thử key kế tiếp không.
    async def _cooldown_key_after_error(self, key: str, model: str, exc: BaseException) -> bool:
        # Hết quota của MỘT key: chỉ cooldown cặp (key, model), 6 key còn lại vẫn dùng được.
        if _is_quota_error(exc):
            # Ghi cooldown quota cho đúng cặp.
            await self._mark_model_quota(model, exc, key=key)
            # Báo caller thử key kế tiếp.
            return True
        # Key sai hoặc model bị từ chối quyền (403/404): cooldown dài cho đúng cặp (key, model).
        if _is_credential_error(exc) or self._is_model_unavailable_error(exc):
            # Ghi cooldown unavailable 10 phút cho đúng cặp.
            await self._mark_model_unavailable(model, 600.0, key=key)
            # Báo caller thử key kế tiếp.
            return True
        # Lỗi mạng/timeout/5xx tạm thời: cooldown ngắn cho đúng cặp.
        if _is_transient_error(exc):
            # Ghi cooldown ngắn cho đúng cặp.
            await self._mark_key_transient(key, model)
            # Báo caller thử key kế tiếp.
            return True
        # Lỗi khác (sai payload, cấu hình...) không do key nên không xoay key.
        return False

    # Hàm `_is_model_unavailable_error` dùng để thực hiện nhiệm vụ chuyên biệt trong `GeminiService`; giữ đúng contract đầu vào/đầu ra của module.
    @staticmethod
    # Nhận diện model Gemini không khả dụng để không retry vô ích cùng model.
    def _is_model_unavailable_error(exc: BaseException) -> bool:
        # Khởi tạo/cập nhật `status` trong `_is_model_unavailable_error`; giá trị này được dùng ở các bước xử lý phía sau.
        status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
        # Khởi tạo/cập nhật `code` trong `_is_model_unavailable_error`; giá trị này được dùng ở các bước xử lý phía sau.
        code = str(getattr(exc, "code", "") or "").upper()
        # Trả `str(status).strip() in {'403', '404'} or any((marker in cod…` về cho nơi gọi trong `_is_model_unavailable_error`.
        return str(status).strip() in {"403", "404"} or any(
            marker in code for marker in ("PERMISSION_DENIED", "MODEL_NOT_FOUND", "NOT_FOUND")
        )

    # Hàm async `_close_client` dùng để thực hiện một bước xử lý bất đồng bộ trong `GeminiService`; phần thân quản lý luồng chờ và kết quả.
    @staticmethod
    # Đóng Gemini async client có timeout, tránh giữ socket sau fallback.
    async def _close_client(client: Any) -> None:
        # Rẽ nhánh khi `client is None` trong `_close_client`; các nhánh dưới xử lý từng trường hợp.
        if client is None:
            # Trả `None` về cho nơi gọi trong `_close_client`.
            return
        # Bao thao tác có thể phát sinh lỗi trong `_close_client`; các nhánh `except/finally` xử lý và dọn tài nguyên.
        try:
            # Khởi tạo/cập nhật `aio` trong `_close_client`; giá trị này được dùng ở các bước xử lý phía sau.
            aio = getattr(client, "aio", None)
            # Khởi tạo/cập nhật `closer` trong `_close_client`; giá trị này được dùng ở các bước xử lý phía sau.
            closer = getattr(aio, "aclose", None) or getattr(aio, "close", None)
            # Rẽ nhánh khi `closer` trong `_close_client`; các nhánh dưới xử lý từng trường hợp.
            if closer:
                # Khởi tạo/cập nhật `result` trong `_close_client`; giá trị này được dùng ở các bước xử lý phía sau.
                result = closer()
                # Rẽ nhánh khi `inspect.isawaitable(result)` trong `_close_client`; các nhánh dưới xử lý từng trường hợp.
                if inspect.isawaitable(result):
                    # Thực thi biểu thức `await asyncio.wait_for(result, timeout=GEMINI_CLOSE_TIMEOUT_SECONDS)` trong `_close_client`; thao tác này tạo tác dụng phụ cần thiết.
                    await asyncio.wait_for(result, timeout=GEMINI_CLOSE_TIMEOUT_SECONDS)
                # Trả `None` về cho nơi gọi trong `_close_client`.
                return
            # Khởi tạo/cập nhật `closer` trong `_close_client`; giá trị này được dùng ở các bước xử lý phía sau.
            closer = getattr(client, "close", None)
            # Rẽ nhánh khi `closer` trong `_close_client`; các nhánh dưới xử lý từng trường hợp.
            if closer:
                # Khởi tạo/cập nhật `result` trong `_close_client`; giá trị này được dùng ở các bước xử lý phía sau.
                result = closer()
                # Rẽ nhánh khi `inspect.isawaitable(result)` trong `_close_client`; các nhánh dưới xử lý từng trường hợp.
                if inspect.isawaitable(result):
                    # Thực thi biểu thức `await asyncio.wait_for(result, timeout=GEMINI_CLOSE_TIMEOUT_SECONDS)` trong `_close_client`; thao tác này tạo tác dụng phụ cần thiết.
                    await asyncio.wait_for(result, timeout=GEMINI_CLOSE_TIMEOUT_SECONDS)
        except Exception:
            # Thực thi biểu thức `logger.debug('Gemini client close failed (%s)', 'timeout_or_close_error…` trong `_close_client`; thao tác này tạo tác dụng phụ cần thiết.
            logger.debug("Gemini client close failed (%s)", "timeout_or_close_error")

    # Hàm async `generate_text` sinh văn bản với ngân sách thời gian chặt, xoay tối đa GEMINI_MAX_KEY_ATTEMPTS key khỏe trong `GeminiService`.
    async def generate_text(
        self,
        *,
        system_instruction: str,
        prompt: str,
        max_output_tokens: int = 1000,
        temperature: float = 0.6,
    ) -> str:
        """Generate text within a strict wall-clock budget, rotating across up to GEMINI_MAX_KEY_ATTEMPTS healthy keys."""
        # Rẽ nhánh khi `not self.configured` trong `generate_text`; các nhánh dưới xử lý từng trường hợp.
        if not self.configured:
            # Trả `''` về cho nơi gọi trong `generate_text`.
            return ""
        # Khởi tạo/cập nhật `deadline` trong `generate_text`; giá trị này được dùng ở các bước xử lý phía sau.
        deadline = asyncio.get_running_loop().time() + GEMINI_RETRY_BUDGET_SECONDS
        # Khai báo và khởi tạo `last_error` trong `generate_text`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
        last_error: Exception | None = None
        # Lấy tối đa GEMINI_MAX_KEY_ATTEMPTS key Gemini khỏe cho Flash (không còn cắt cứng 2 key).
        keys = (await self._rotated_keys(GEMINI_FLASH_MODEL))[:GEMINI_MAX_KEY_ATTEMPTS]
        # Thử lần lượt từng key khỏe trong ngân sách thời gian.
        for key in keys:
            # Khởi tạo/cập nhật `client` trong `generate_text`; giá trị này được dùng ở các bước xử lý phía sau.
            client = None
            # Bao thao tác có thể phát sinh lỗi trong `generate_text`; các nhánh `except/finally` xử lý và dọn tài nguyên.
            try:
                # Khởi tạo/cập nhật `remaining` trong `generate_text`; giá trị này được dùng ở các bước xử lý phía sau.
                remaining = deadline - asyncio.get_running_loop().time()
                # Rẽ nhánh khi `remaining <= 0` trong `generate_text`; các nhánh dưới xử lý từng trường hợp.
                if remaining <= 0:
                    # Thoát vòng lặp hiện tại trong `generate_text` vì điều kiện dừng đã đạt.
                    break
                # Khởi tạo/cập nhật `client` trong `generate_text`; giá trị này được dùng ở các bước xử lý phía sau.
                client = genai.Client(api_key=key)
                # Khởi tạo/cập nhật `request` trong `generate_text`; giá trị này được dùng ở các bước xử lý phía sau.
                request = client.aio.models.generate_content(
                    model=GEMINI_FLASH_MODEL,
                    contents=prompt,
                    config={
                        "system_instruction": system_instruction,
                        "max_output_tokens": max(128, min(int(max_output_tokens), 4096)),
                        "temperature": max(0.0, min(float(temperature), 1.0)),
                    },
                )
                # Khởi tạo/cập nhật `response` trong `generate_text`; giá trị này được dùng ở các bước xử lý phía sau.
                response = await asyncio.wait_for(request, timeout=min(GEMINI_REQUEST_TIMEOUT_SECONDS, remaining))
                # Trả `str(getattr(response, 'text', '') or '').strip()` về cho nơi gọi trong `generate_text`.
                return str(getattr(response, "text", "") or "").strip()
            except asyncio.CancelledError:
                # Phát sinh lỗi có chủ đích trong `generate_text` để caller chọn nhánh xử lý/fallback phù hợp.
                raise
            except Exception as exc:
                # Khởi tạo/cập nhật `last_error` trong `generate_text`; giá trị này được dùng ở các bước xử lý phía sau.
                last_error = exc
                # Thực thi biểu thức `logger.warning('Gemini Flash request failed (key %s): %s', _safe_key_la…` trong `generate_text`; thao tác này tạo tác dụng phụ cần thiết.
                logger.warning("Gemini Flash request failed (key %s): %s", _safe_key_label(key), type(exc).__name__)
                # Ghi cooldown riêng (key, model Flash) cho lỗi quota/credential/unavailable/transient rồi thử key kế tiếp.
                if await self._cooldown_key_after_error(key, GEMINI_FLASH_MODEL, exc):
                    # Nhảy sang key Gemini khỏe kế tiếp trong ngân sách thời gian.
                    continue
                # Lỗi payload hoặc lỗi lạ không nên thử qua các key khác.
                break
            finally:
                # Thực thi biểu thức `await self._close_client(client)` trong `generate_text`; thao tác này tạo tác dụng phụ cần thiết.
                await self._close_client(client)
        # Rẽ nhánh khi `last_error` trong `generate_text`; các nhánh dưới xử lý từng trường hợp.
        if last_error:
            # Thực thi biểu thức `logger.info('Gemini Flash unavailable; use existing Groq/local fallback…` trong `generate_text`; thao tác này tạo tác dụng phụ cần thiết.
            logger.info("Gemini Flash unavailable; use existing Groq/local fallback.")
        # Trả `''` về cho nơi gọi trong `generate_text`.
        return ""

    # Hàm async `generate_grounded` dùng để Tra lời có Google Search grounding; giữ nguồn thật và deadline hữu hạn trong `GeminiService`; phần thân quản lý luồng chờ và kết quả.
    async def generate_grounded(
        self,
        *,
        system_instruction: str,
        prompt: str,
        max_output_tokens: int = 1400,
        temperature: float = 0.3,
    ) -> tuple[str, list[dict[str, str]]]:
        """Tra lời có Google Search grounding; giữ nguồn thật và deadline hữu hạn."""
        # Rẽ nhánh khi `not self.configured or genai_types is None` trong `generate_grounded`; các nhánh dưới xử lý từng trường hợp.
        if not self.configured or genai_types is None:
            # Trả `('', [])` về cho nơi gọi trong `generate_grounded`.
            return "", []
        # Khởi tạo/cập nhật `deadline` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
        deadline = asyncio.get_running_loop().time() + GEMINI_RETRY_BUDGET_SECONDS
        # Khởi tạo/cập nhật `keys` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
        # Lấy tối đa GEMINI_MAX_KEY_ATTEMPTS key Gemini khỏe cho Flash (không còn cắt cứng 2 key).
        keys = (await self._rotated_keys(GEMINI_FLASH_MODEL))[:GEMINI_MAX_KEY_ATTEMPTS]
        # Duyệt `enumerate(keys)` theo biến `(attempt, key)` trong `generate_grounded`.
        # Thử lần lượt từng key khỏe trong ngân sách thời gian.
        for key in keys:
            # Khởi tạo/cập nhật `client` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
            client = None
            # Bao thao tác có thể phát sinh lỗi trong `generate_grounded`; các nhánh `except/finally` xử lý và dọn tài nguyên.
            try:
                # Khởi tạo/cập nhật `remaining` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                remaining = deadline - asyncio.get_running_loop().time()
                # Rẽ nhánh khi `remaining <= 0` trong `generate_grounded`; các nhánh dưới xử lý từng trường hợp.
                if remaining <= 0:
                    # Thoát vòng lặp hiện tại trong `generate_grounded` vì điều kiện dừng đã đạt.
                    break
                # Khởi tạo/cập nhật `client` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                client = genai.Client(api_key=key)
                # Khởi tạo/cập nhật `request` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                request = client.aio.models.generate_content(
                    model=GEMINI_FLASH_MODEL,
                    contents=prompt,
                    config=genai_types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        max_output_tokens=max(256, min(int(max_output_tokens), 4096)),
                        temperature=max(0.0, min(float(temperature), 1.0)),
                        tools=[genai_types.Tool(google_search=genai_types.GoogleSearch())],
                    ),
                )
                # Khởi tạo/cập nhật `response` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                response = await asyncio.wait_for(request, timeout=min(GEMINI_REQUEST_TIMEOUT_SECONDS, remaining))
                # Khởi tạo/cập nhật `text` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                text = str(getattr(response, "text", "") or "").strip()
                # Khai báo và khởi tạo `sources` trong `generate_grounded`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
                sources: list[dict[str, str]] = []
                # Khai báo và khởi tạo `seen` trong `generate_grounded`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
                seen: set[str] = set()
                # Bao thao tác có thể phát sinh lỗi trong `generate_grounded`; các nhánh `except/finally` xử lý và dọn tài nguyên.
                try:
                    # Khởi tạo/cập nhật `candidate` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                    candidate = (getattr(response, "candidates", None) or [None])[0]
                    # Khởi tạo/cập nhật `meta` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                    meta = getattr(candidate, "grounding_metadata", None)
                    # Duyệt `getattr(meta, 'grounding_chunks', None) or []` theo biến `chunk` trong `generate_grounded`.
                    for chunk in (getattr(meta, "grounding_chunks", None) or []):
                        # Khởi tạo/cập nhật `web` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                        web = getattr(chunk, "web", None)
                        # Khởi tạo/cập nhật `uri` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                        uri = str(getattr(web, "uri", "") or "").strip()
                        # Khởi tạo/cập nhật `title` trong `generate_grounded`; giá trị này được dùng ở các bước xử lý phía sau.
                        title = str(getattr(web, "title", "") or "").strip()
                        # Rẽ nhánh khi `not uri or uri in seen` trong `generate_grounded`; các nhánh dưới xử lý từng trường hợp.
                        if not uri or uri in seen:
                            # Bỏ phần còn lại của lượt lặp hiện tại trong `generate_grounded` và chuyển sang phần tử tiếp theo.
                            continue
                        # Thực thi biểu thức `seen.add(uri)` trong `generate_grounded`; thao tác này tạo tác dụng phụ cần thiết.
                        seen.add(uri)
                        # Thực thi biểu thức `sources.append({'title': title or uri, 'uri': uri})` trong `generate_grounded`; thao tác này tạo tác dụng phụ cần thiết.
                        sources.append({"title": title or uri, "uri": uri})
                except Exception:
                    # Thực thi biểu thức `logger.debug('Không đọc được grounding_metadata', exc_info=True)` trong `generate_grounded`; thao tác này tạo tác dụng phụ cần thiết.
                    logger.debug("Không đọc được grounding_metadata", exc_info=True)
                # Trả `(text, sources)` về cho nơi gọi trong `generate_grounded`.
                return text, sources
            except asyncio.CancelledError:
                # Phát sinh lỗi có chủ đích trong `generate_grounded` để caller chọn nhánh xử lý/fallback phù hợp.
                raise
            except Exception as exc:
                # Thực thi biểu thức `logger.warning('Gemini grounded search failed (key %s): %s', _safe_key_…` trong `generate_grounded`; thao tác này tạo tác dụng phụ cần thiết.
                logger.warning("Gemini grounded search failed (key %s): %s", _safe_key_label(key), type(exc).__name__)
                # Ghi cooldown riêng (key, model Flash) cho lỗi quota/credential/unavailable/transient rồi thử key kế tiếp.
                if await self._cooldown_key_after_error(key, GEMINI_FLASH_MODEL, exc):
                    # Nhảy sang key Gemini khỏe kế tiếp trong ngân sách thời gian.
                    continue
                # Lỗi payload hoặc lỗi lạ không nên thử qua các key khác.
                break
            finally:
                # Thực thi biểu thức `await self._close_client(client)` trong `generate_grounded`; thao tác này tạo tác dụng phụ cần thiết.
                await self._close_client(client)
        # Trả `('', [])` về cho nơi gọi trong `generate_grounded`.
        return "", []
    # Hàm async `generate_vision` hỏi Gemini Flash kèm ảnh, xoay qua các key độc lập và đóng client trong finally.
    async def generate_vision(
        self,
        *,
        system_instruction: str,
        prompt: str,
        image_data_url: str,
        max_output_tokens: int = 700,
        temperature: float = 0.7,
    ) -> str:
        """Trả lời câu hỏi về một ảnh (data URL base64) bằng GEMINI_FLASH_MODEL; trả chuỗi rỗng nếu lỗi."""
        # Chưa có key/SDK thì trả rỗng để caller dùng đường dự phòng khác.
        if not self.configured or genai_types is None:
            # Thoát sớm với chuỗi rỗng.
            return ""
        # Giải mã ảnh một lần duy nhất trước khi xoay key.
        decoded = _decode_image_data_url(image_data_url)
        # Ảnh sai định dạng hoặc quá lớn thì không gọi Gemini.
        if decoded is None:
            # Ghi log không kèm dữ liệu ảnh.
            logger.warning("Gemini Vision bỏ qua: ảnh không hợp lệ hoặc quá lớn.")
            # Thoát sớm với chuỗi rỗng.
            return ""
        # Tách loại ảnh và byte ảnh đã giải mã.
        mime_type, image_bytes = decoded
        # Mốc hết hạn chung cho tất cả các lần thử key.
        deadline = asyncio.get_running_loop().time() + GEMINI_RETRY_BUDGET_SECONDS
        # Lưu lỗi cuối để ghi log tổng hợp.
        last_error: Exception | None = None
        # Lấy tối đa GEMINI_MAX_KEY_ATTEMPTS key Gemini khỏe cho Flash.
        keys = (await self._rotated_keys(GEMINI_FLASH_MODEL))[:GEMINI_MAX_KEY_ATTEMPTS]
        # Thử lần lượt từng key khỏe trong ngân sách thời gian.
        for key in keys:
            # Client của lượt thử này, đóng trong finally.
            client = None
            # Bao thao tác có thể phát sinh lỗi; except xử lý cooldown, finally dọn client.
            try:
                # Tính thời gian còn lại của ngân sách.
                remaining = deadline - asyncio.get_running_loop().time()
                # Hết ngân sách thì dừng vòng lặp.
                if remaining <= 0:
                    # Thoát vòng lặp vì điều kiện dừng đã đạt.
                    break
                # Tạo client riêng cho key này.
                client = genai.Client(api_key=key)
                # Ghép ảnh (Part.from_bytes) và câu hỏi thành nội dung gửi đi.
                request = client.aio.models.generate_content(
                    model=GEMINI_FLASH_MODEL,
                    contents=[genai_types.Part.from_bytes(data=image_bytes, mime_type=mime_type), prompt],
                    config={
                        "system_instruction": system_instruction,
                        "max_output_tokens": max(128, min(int(max_output_tokens), 4096)),
                        "temperature": max(0.0, min(float(temperature), 1.0)),
                    },
                )
                # Chờ kết quả trong giới hạn thời gian của một request và ngân sách còn lại.
                response = await asyncio.wait_for(request, timeout=min(GEMINI_REQUEST_TIMEOUT_SECONDS, remaining))
                # Trả văn bản đã cắt khoảng trắng thừa.
                return str(getattr(response, "text", "") or "").strip()
            except asyncio.CancelledError:
                # Không nuốt tín hiệu hủy của caller.
                raise
            except Exception as exc:
                # Ghi nhận lỗi cuối.
                last_error = exc
                # Ghi log chỉ kèm nhãn key đã che và tên lỗi.
                logger.warning("Gemini Vision request failed (key %s): %s", _safe_key_label(key), type(exc).__name__)
                # Cooldown riêng (key, model Flash) rồi thử key kế tiếp nếu là lỗi quota/credential/unavailable/transient.
                if await self._cooldown_key_after_error(key, GEMINI_FLASH_MODEL, exc):
                    # Nhảy sang key Gemini khỏe kế tiếp.
                    continue
                # Lỗi payload hoặc lỗi lạ không nên thử qua các key khác.
                break
            finally:
                # Luôn đóng client để không giữ socket.
                await self._close_client(client)
        # Có lỗi thì ghi log để caller dùng đường dự phòng khác.
        if last_error:
            # Ghi log mức INFO, không kèm nội dung ảnh hay câu hỏi.
            logger.info("Gemini Vision unavailable; use existing fallback.")
        # Không có kết quả thì trả chuỗi rỗng.
        return ""

    # Hàm async `open_live` dùng để Open one Live session. Returns (client, context_manager, session, key) trong `GeminiService`; phần thân quản lý luồng chờ và kết quả.
    async def open_live(self, extra_instruction: str = "") -> tuple[Any, Any, Any, str]:
        """Open one Live session. Returns (client, context_manager, session, key)."""
        # Rẽ nhánh khi `not self.configured` trong `open_live`; các nhánh dưới xử lý từng trường hợp.
        if not self.configured:
            # Phát sinh lỗi có chủ đích trong `open_live` để caller chọn nhánh xử lý/fallback phù hợp.
            raise RuntimeError("Chưa cấu hình GEMINI_API_KEY_1..7 hoặc thiếu google-genai.")
        # Khai báo và khởi tạo `last_error` trong `open_live`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
        last_error: Exception | None = None
        # Khởi tạo/cập nhật `deadline` trong `open_live`; giá trị này được dùng ở các bước xử lý phía sau.
        deadline = asyncio.get_running_loop().time() + GEMINI_RETRY_BUDGET_SECONDS
        # Lấy tối đa GEMINI_MAX_KEY_ATTEMPTS key Gemini khỏe cho model Live (không còn cắt cứng 2 key).
        live_keys = (await self._rotated_keys(GEMINI_LIVE_MODEL))[:GEMINI_MAX_KEY_ATTEMPTS]
        # Thử lần lượt từng key khỏe trong ngân sách thời gian.
        for key in live_keys:
            client = None# Khởi tạo biến client trước khi mở kết nối Live.
            # Khởi tạo/cập nhật `manager` trong `open_live`; giá trị này được dùng ở các bước xử lý phía sau.
            manager = None
            # Bao thao tác có thể phát sinh lỗi trong `open_live`; các nhánh `except/finally` xử lý và dọn tài nguyên.
            try:
                # Khởi tạo/cập nhật `remaining` trong `open_live`; giá trị này được dùng ở các bước xử lý phía sau.
                remaining = deadline - asyncio.get_running_loop().time()
                # Rẽ nhánh khi `remaining <= 0` trong `open_live`; các nhánh dưới xử lý từng trường hợp.
                if remaining <= 0:
                    # Thoát vòng lặp hiện tại trong `open_live` vì điều kiện dừng đã đạt.
                    break
                # Khởi tạo/cập nhật `client` trong `open_live`; giá trị này được dùng ở các bước xử lý phía sau.
                client = genai.Client(api_key=key)
                # Khởi tạo/cập nhật `config` trong `open_live`; giá trị này được dùng ở các bước xử lý phía sau.
                config = {
                    "response_modalities": ["AUDIO"],
                    "system_instruction": (
                        "Bạn là Trương Gia Hân, trợ lý AI đồng hành với học sinh. "
                        "Nói tiếng Việt tự nhiên, gần gũi, ấm áp và gọn vừa phải. "
                        "Bạn nhận được các khung hình từ camera của người dùng trong lúc trò chuyện; "
                        "khi họ hỏi bạn có thấy gì không, hãy nhìn khung hình mới nhất và mô tả ngắn gọn, "
                        "tự nhiên những gì thực sự thấy, không đoán bừa nếu hình không rõ. "
                        "Nghe trọn ý rồi phản hồi bằng giọng nói; không chẩn đoán bệnh, "
                        "không thay thế chuyên gia, không tạo sự phụ thuộc cảm xúc. "
                        "Khi người dùng gặp chuyện khó khăn, phản hồi bình tĩnh, tôn trọng "
                        "và khuyến khích tìm người lớn đáng tin cậy khi cần. "
                        "Nếu người dùng nêu vấn đề cụ thể hoặc hỏi cách giải quyết, hãy đưa hướng xử lý thực tế ngay; "
                        "không chỉ nói 'cứ kể tiếp đi' hoặc 'mình đang lắng nghe'. "
                        "Chỉ hỏi thêm khi thiếu một thông tin quan trọng; nếu đã đủ thông tin thì không hỏi để kéo dài. "
                        "Chỉ nghe mà chưa đưa lời khuyên khi người dùng nói rõ họ chỉ muốn được lắng nghe. "
                        "Giọng nói của bạn là giọng nữ trẻ, nhẹ nhàng, giữ nguyên như vậy suốt phiên. "  # củng cố giọng nữ (chưa phải bằng chứng đã cố định)
                        "Mặc định hãy nghe, hiểu và trả lời bằng tiếng Việt; chỉ dùng ngôn ngữ khác khi người dùng yêu cầu rõ. "  # tránh nghe nhầm ngôn ngữ
                        "Khi được nhờ đọc thơ hoặc văn bản nhiều dòng, hãy đọc đủ từng dòng theo đúng thứ tự, không bỏ dòng, không tóm tắt."  # đọc thơ đủ dòng
                        + extra_instruction
                    ),
                    "input_audio_transcription": {},
                    "output_audio_transcription": {},
                    "speech_config": {
                        "voice_config": {
                            "prebuilt_voice_config": {"voice_name": GEMINI_LIVE_VOICE}
                        }
                    },
                }
                config = _with_context_compression(config)  # bật nén ngữ cảnh để phiên có camera không bị cắt sau 2 phút
                manager = client.aio.live.connect(model=GEMINI_LIVE_MODEL, config=config)
                # Khởi tạo/cập nhật `session` trong `open_live`; giá trị này được dùng ở các bước xử lý phía sau.
                session = await asyncio.wait_for(
                    manager.__aenter__(),
                    timeout=min(GEMINI_LIVE_CONNECT_TIMEOUT_SECONDS, remaining),
                )
                logger.info("Gemini Live opened model=%s voice=%s key=%s", GEMINI_LIVE_MODEL, GEMINI_LIVE_VOICE, _safe_key_label(key))  # ghi cả giọng để kiểm tra
                return client, manager, session, key
            except asyncio.CancelledError:
                # Rẽ nhánh khi `manager is not None` trong `open_live`; các nhánh dưới xử lý từng trường hợp.
                if manager is not None:
                    # Bao thao tác có thể phát sinh lỗi trong `open_live`; các nhánh `except/finally` xử lý và dọn tài nguyên.
                    try:
                        # Thực thi biểu thức `await asyncio.wait_for(manager.__aexit__(None, None, None), timeout=GEM…` trong `open_live`; thao tác này tạo tác dụng phụ cần thiết.
                        await asyncio.wait_for(manager.__aexit__(None, None, None), timeout=GEMINI_CLOSE_TIMEOUT_SECONDS)
                    except Exception:
                        # Nhánh này cố ý không làm gì trong `open_live`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
                        pass
                # Thực thi biểu thức `await self._close_client(client)` trong `open_live`; thao tác này tạo tác dụng phụ cần thiết.
                await self._close_client(client)
                # Phát sinh lỗi có chủ đích trong `open_live` để caller chọn nhánh xử lý/fallback phù hợp.
                raise
            except Exception as exc:
                # Khởi tạo/cập nhật `last_error` trong `open_live`; giá trị này được dùng ở các bước xử lý phía sau.
                last_error = exc
                # Thực thi biểu thức `logger.warning('Gemini Live connect failed (key %s): %s', _safe_key_lab…` trong `open_live`; thao tác này tạo tác dụng phụ cần thiết.
                logger.warning("Gemini Live connect failed (key %s): %s", _safe_key_label(key), type(exc).__name__)
                # Rẽ nhánh khi `manager is not None` trong `open_live`; các nhánh dưới xử lý từng trường hợp.
                if manager is not None:
                    # Bao thao tác có thể phát sinh lỗi trong `open_live`; các nhánh `except/finally` xử lý và dọn tài nguyên.
                    try:
                        # Thực thi biểu thức `await asyncio.wait_for(manager.__aexit__(type(exc), exc, exc.__tracebac…` trong `open_live`; thao tác này tạo tác dụng phụ cần thiết.
                        await asyncio.wait_for(
                            manager.__aexit__(type(exc), exc, exc.__traceback__),
                            timeout=GEMINI_CLOSE_TIMEOUT_SECONDS,
                        )
                    except Exception:
                        # Nhánh này cố ý không làm gì trong `open_live`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
                        pass
                # Thực thi biểu thức `await self._close_client(client)` trong `open_live`; thao tác này tạo tác dụng phụ cần thiết.
                await self._close_client(client)
                # Ghi cooldown riêng (key, model Live) cho lỗi quota/credential/unavailable/transient rồi thử key kế tiếp.
                if await self._cooldown_key_after_error(key, GEMINI_LIVE_MODEL, exc):
                    # Nhảy sang key Gemini khỏe kế tiếp trong ngân sách thời gian.
                    continue
                # Lỗi model/config hoặc lỗi lạ không nên thử qua các key khác.
                break
        # Phát sinh lỗi có chủ đích trong `open_live` để caller chọn nhánh xử lý/fallback phù hợp.
        raise RuntimeError(f"Gemini Live không kết nối được ({type(last_error).__name__ if last_error else 'no-key'}).")


# Khởi tạo/cập nhật `GEMINI_SERVICE`; giá trị này được dùng ở các bước xử lý phía sau.
GEMINI_SERVICE = GeminiService()


# Hàm `create_gemini_live_router` dùng để thực hiện nhiệm vụ chuyên biệt; giữ đúng contract đầu vào/đầu ra của module.
def create_gemini_live_router(authenticate_token: Callable[[str], Any]) -> APIRouter:
    # Khởi tạo/cập nhật `router` trong `create_gemini_live_router`; giá trị này được dùng ở các bước xử lý phía sau.
    router = APIRouter(tags=["gemini-live"])
    # Khởi tạo/cập nhật `default_limit` trong `create_gemini_live_router`; giá trị này được dùng ở các bước xử lý phía sau.
    default_limit = 8
    # Bao thao tác có thể phát sinh lỗi trong `create_gemini_live_router`; các nhánh `except/finally` xử lý và dọn tài nguyên.
    try:
        # Khởi tạo/cập nhật `max_sessions` trong `create_gemini_live_router`; giá trị này được dùng ở các bước xử lý phía sau.
        max_sessions = max(1, min(40, int(os.getenv("GEMINI_LIVE_MAX_SESSIONS", str(default_limit)))))
    except (TypeError, ValueError):
        # Khởi tạo/cập nhật `max_sessions` trong `create_gemini_live_router`; giá trị này được dùng ở các bước xử lý phía sau.
        max_sessions = default_limit
    # Khởi tạo/cập nhật `slots` trong `create_gemini_live_router`; giá trị này được dùng ở các bước xử lý phía sau.
    slots = asyncio.Semaphore(max_sessions)
    # Khởi tạo/cập nhật `pcm_sample_rate` trong `create_gemini_live_router`; giá trị này được dùng ở các bước xử lý phía sau.
    pcm_sample_rate = 16000

    # Hàm async `gemini_live_websocket` dùng để thực hiện một bước xử lý bất đồng bộ trong `create_gemini_live_router`; phần thân quản lý luồng chờ và kết quả.
    @router.websocket("/api/gemini-live/ws")
    # Xử lý một phiên Gemini Live WebSocket; quản lý vòng đời và cleanup phiên.
    async def gemini_live_websocket(ws: WebSocket) -> None:
        # Thực thi biểu thức `await ws.accept()` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
        await ws.accept()
        # Rẽ nhánh khi `not GEMINI_SERVICE.configured` trong `gemini_live_websocket`; các nhánh dưới xử lý từng trường hợp.
        if not GEMINI_SERVICE.configured:
            # Thực thi biểu thức `await ws.send_json({'type': 'error', 'message': 'Gemini Live chưa được …` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
            await ws.send_json({"type": "error", "message": "Gemini Live chưa được cấu hình trên máy chủ."})
            # Thực thi biểu thức `await ws.close(code=1011)` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
            await ws.close(code=1011)
            # Trả `None` về cho nơi gọi trong `gemini_live_websocket`.
            return

        # Bao thao tác có thể phát sinh lỗi trong `gemini_live_websocket`; các nhánh `except/finally` xử lý và dọn tài nguyên.
        try:
            # Khởi tạo/cập nhật `auth_packet` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
            auth_packet = await asyncio.wait_for(ws.receive_json(), timeout=8.0)
        except Exception:
            # Thực thi biểu thức `await ws.close(code=1008, reason='auth_required')` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
            await ws.close(code=1008, reason="auth_required")
            # Trả `None` về cho nơi gọi trong `gemini_live_websocket`.
            return
        # Khởi tạo/cập nhật `token` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
        token = str(auth_packet.get("token") or "") if isinstance(auth_packet, dict) and auth_packet.get("type") == "auth" else ""
        # Khởi tạo/cập nhật `auth_result` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
        auth_result = authenticate_token(token) if token else None
        # Rẽ nhánh khi `not auth_result` trong `gemini_live_websocket`; các nhánh dưới xử lý từng trường hợp.
        if not auth_result:
            # Thực thi biểu thức `await ws.send_json({'type': 'error', 'message': 'Phiên đăng nhập hết hạ…` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
            await ws.send_json({"type": "error", "message": "Phiên đăng nhập hết hạn. Hãy đăng nhập lại."})
            # Thực thi biểu thức `await ws.close(code=4401, reason='unauthorized')` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
            await ws.close(code=4401, reason="unauthorized")
            # Trả `None` về cho nơi gọi trong `gemini_live_websocket`.
            return
        # Khởi tạo/cập nhật `username` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
        username = str(auth_result[0] if isinstance(auth_result, (tuple, list)) and auth_result else "user")

        # Khởi tạo/cập nhật `acquired` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
        acquired = False
        # Khởi tạo/cập nhật `client, manager, session` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
        client = manager = session = None
        # Khởi tạo/cập nhật `send_lock` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
        send_lock = asyncio.Lock()
        sid = secrets.token_hex(4)  # mã riêng của kết nối này, để trình duyệt bỏ tin của kết nối cũ
        counters = {"seq": 0, "turn": 0}  # seq: số thứ tự tin đã gửi; turn: số thứ tự lượt trả lời hiện tại
        turn_event_types = ("audio", "output_transcription", "interrupted", "turn_complete")  # các tin thuộc về một lượt Hân trả lời

        # Hàm async `safe_send` dùng để thực hiện một bước xử lý bất đồng bộ trong `gemini_live_websocket`; phần thân quản lý luồng chờ và kết quả.
        async def safe_send(payload: dict[str, Any]) -> None:
            async with send_lock:  # khóa để đánh số và gửi theo đúng một thứ tự
                counters["seq"] += 1  # tăng số thứ tự tin
                payload["sid"] = sid  # gắn mã kết nối
                payload["seq"] = counters["seq"]  # gắn số thứ tự để phát hiện mất hoặc trùng tin
                if payload.get("type") in turn_event_types:  # chỉ tin phía Hân nói mới gắn số lượt
                    payload["turn"] = counters["turn"]  # gắn số lượt hiện tại
                if GEMINI_LIVE_TRACE:  # chỉ khi bật chế độ theo dõi
                    logger.info("live-trace sid=%s seq=%s turn=%s type=%s size=%s", sid, payload["seq"], payload.get("turn"), payload.get("type"), len(str(payload.get("text") or payload.get("data") or "")))  # chỉ ghi loại và kích thước, KHÔNG ghi nội dung
                await ws.send_json(payload)  # gửi cho trình duyệt

        # Bao thao tác có thể phát sinh lỗi trong `gemini_live_websocket`; các nhánh `except/finally` xử lý và dọn tài nguyên.
        try:
            # Bao thao tác có thể phát sinh lỗi trong `gemini_live_websocket`; các nhánh `except/finally` xử lý và dọn tài nguyên.
            try:
                # Thực thi biểu thức `await asyncio.wait_for(slots.acquire(), timeout=0.25)` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                await asyncio.wait_for(slots.acquire(), timeout=0.25)
                # Khởi tạo/cập nhật `acquired` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
                acquired = True
            except asyncio.TimeoutError:
                # Thực thi biểu thức `await safe_send({'type': 'error', 'message': 'Đang có nhiều phiên Live.…` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                await safe_send({"type": "error", "message": "Đang có nhiều phiên Live. Bạn chờ một chút rồi thử lại nhé."})
                # Thực thi biểu thức `await ws.close(code=1013, reason='live_capacity')` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                await ws.close(code=1013, reason="live_capacity")
                # Trả `None` về cho nơi gọi trong `gemini_live_websocket`.
                return

            # Bao thao tác có thể phát sinh lỗi trong `gemini_live_websocket`; các nhánh `except/finally` xử lý và dọn tài nguyên.
            try:
                # Khởi tạo/cập nhật `(client, manager, session, _key)` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
                client, manager, session, _key = await GEMINI_SERVICE.open_live(build_live_addressing_instruction(auth_packet))
            except Exception as exc:
                # Thực thi biểu thức `logger.warning('Gemini Live setup failed for user=%s: %s', username, ty…` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                logger.warning("Gemini Live setup failed for user=%s: %s", username, type(exc).__name__)
                # Thực thi biểu thức `await safe_send({'type': 'error', 'message': 'Hân chưa kết nối được Liv…` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                await safe_send({"type": "error", "message": "Hân chưa kết nối được Live lúc này. Bạn thử lại sau nhé."})
                # Thực thi biểu thức `await ws.close(code=1011, reason='gemini_unavailable')` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                await ws.close(code=1011, reason="gemini_unavailable")
                # Trả `None` về cho nơi gọi trong `gemini_live_websocket`.
                return

            await safe_send({"type": "ready", "model": GEMINI_LIVE_MODEL, "sample_rate": 24000, "voice": GEMINI_LIVE_VOICE})  # báo thêm giọng đang dùng

            # Hàm async `send_browser_input` dùng để thực hiện một bước xử lý bất đồng bộ trong `gemini_live_websocket`; phần thân quản lý luồng chờ và kết quả.
            async def send_browser_input() -> None:
                # Lặp khi `True` trong `send_browser_input`; phải có điều kiện dừng hữu hạn.
                while True:
                    # Khởi tạo/cập nhật `packet` trong `send_browser_input`; giá trị này được dùng ở các bước xử lý phía sau.
                    packet = await ws.receive_json()
                    # Rẽ nhánh khi `not isinstance(packet, dict)` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                    if not isinstance(packet, dict):
                        # Bỏ phần còn lại của lượt lặp hiện tại trong `send_browser_input` và chuyển sang phần tử tiếp theo.
                        continue
                    # Khởi tạo/cập nhật `kind` trong `send_browser_input`; giá trị này được dùng ở các bước xử lý phía sau.
                    kind = str(packet.get("type") or "")
                    # Rẽ nhánh khi `kind == 'close'` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                    if kind == "close":
                        # Trả `None` về cho nơi gọi trong `send_browser_input`.
                        return
                    # Rẽ nhánh khi `kind == 'text'` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                    if kind == "text":
                        # Khởi tạo/cập nhật `text` trong `send_browser_input`; giá trị này được dùng ở các bước xử lý phía sau.
                        text = str(packet.get("text") or "").strip()[:2000]
                        # Rẽ nhánh khi `text` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                        if text:
                            # Thực thi biểu thức `await session.send_realtime_input(text=text)` trong `send_browser_input`; thao tác này tạo tác dụng phụ cần thiết.
                            await session.send_realtime_input(text=text)
                    # Rẽ nhánh khi `kind == 'end_audio'` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                    elif kind == "end_audio":
                        # Thực thi biểu thức `await session.send_realtime_input(audio_stream_end=True)` trong `send_browser_input`; thao tác này tạo tác dụng phụ cần thiết.
                        await session.send_realtime_input(audio_stream_end=True)
                    # Rẽ nhánh khi `kind == 'video'` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                    elif kind == "video":
                        # Khung hình camera (JPEG base64) để Gemini "nhìn". Lỗi ở đây
                        # không được làm sập cả phiên, nên bắt riêng.
                        encoded = str(packet.get("data") or "")
                        # Rẽ nhánh khi `not encoded or len(encoded) > 400000` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                        if not encoded or len(encoded) > 400_000:
                            # Bỏ phần còn lại của lượt lặp hiện tại trong `send_browser_input` và chuyển sang phần tử tiếp theo.
                            continue
                        # Bao thao tác có thể phát sinh lỗi trong `send_browser_input`; các nhánh `except/finally` xử lý và dọn tài nguyên.
                        try:
                            # Khởi tạo/cập nhật `frame_bytes` trong `send_browser_input`; giá trị này được dùng ở các bước xử lý phía sau.
                            frame_bytes = base64.b64decode(encoded, validate=True)
                            # Rẽ nhánh khi `not frame_bytes or len(frame_bytes) > 300000` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                            if not frame_bytes or len(frame_bytes) > 300_000:
                                # Bỏ phần còn lại của lượt lặp hiện tại trong `send_browser_input` và chuyển sang phần tử tiếp theo.
                                continue
                            # Thực thi biểu thức `await session.send_realtime_input(video=genai_types.Blob(data=frame_byt…` trong `send_browser_input`; thao tác này tạo tác dụng phụ cần thiết.
                            await session.send_realtime_input(
                                video=genai_types.Blob(data=frame_bytes, mime_type="image/jpeg")
                            )
                        except Exception as exc:
                            # Thực thi biểu thức `logger.warning('Gemini Live video frame failed user=%s: %s', username, …` trong `send_browser_input`; thao tác này tạo tác dụng phụ cần thiết.
                            logger.warning("Gemini Live video frame failed user=%s: %s", username, type(exc).__name__)
                    # Rẽ nhánh khi `kind == 'audio'` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                    elif kind == "audio":
                        # Khởi tạo/cập nhật `encoded` trong `send_browser_input`; giá trị này được dùng ở các bước xử lý phía sau.
                        encoded = str(packet.get("data") or "")
                        # Rẽ nhánh khi `not encoded or len(encoded) > 220000` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                        if not encoded or len(encoded) > 220_000:
                            # Bỏ phần còn lại của lượt lặp hiện tại trong `send_browser_input` và chuyển sang phần tử tiếp theo.
                            continue
                        # Bao thao tác có thể phát sinh lỗi trong `send_browser_input`; các nhánh `except/finally` xử lý và dọn tài nguyên.
                        try:
                            # Khởi tạo/cập nhật `audio_bytes` trong `send_browser_input`; giá trị này được dùng ở các bước xử lý phía sau.
                            audio_bytes = base64.b64decode(encoded, validate=True)
                        except Exception:
                            # Bỏ phần còn lại của lượt lặp hiện tại trong `send_browser_input` và chuyển sang phần tử tiếp theo.
                            continue
                        # Rẽ nhánh khi `not audio_bytes or len(audio_bytes) > 160000` trong `send_browser_input`; các nhánh dưới xử lý từng trường hợp.
                        if not audio_bytes or len(audio_bytes) > 160_000:
                            # Bỏ phần còn lại của lượt lặp hiện tại trong `send_browser_input` và chuyển sang phần tử tiếp theo.
                            continue
                        # Thực thi biểu thức `await session.send_realtime_input(audio=genai_types.Blob(data=audio_byt…` trong `send_browser_input`; thao tác này tạo tác dụng phụ cần thiết.
                        await session.send_realtime_input(
                            audio=genai_types.Blob(
                                data=audio_bytes,
                                mime_type=f"audio/pcm;rate={pcm_sample_rate}",
                            )
                        )

            # Hàm async `handle_model_response` dùng để thực hiện một bước xử lý bất đồng bộ trong `gemini_live_websocket`; phần thân quản lý luồng chờ và kết quả.
            async def handle_model_response(response: Any) -> None:
                # Khởi tạo/cập nhật `content` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                content = getattr(response, "server_content", None)
                # Rẽ nhánh khi `content is None` trong `handle_model_response`; các nhánh dưới xử lý từng trường hợp.
                if content is None:
                    # Trả `None` về cho nơi gọi trong `handle_model_response`.
                    return
                # Theo tài liệu Live API, MỘT sự kiện có thể chứa nhiều phần cùng lúc (chữ, tiếng, interrupted, turn_complete).
                # Nên luôn gửi nội dung của lượt TRƯỚC, rồi mới gửi interrupted / turn_complete để đóng lượt đó.
                was_interrupted = bool(getattr(content, "interrupted", False))  # đọc cờ ngắt lời trước, nhưng gửi sau cùng
                input_transcription = getattr(content, "input_transcription", None)
                # Rẽ nhánh khi `input_transcription and getattr(input_transcription, 'text', None)` trong `handle_model_response`; các nhánh dưới xử lý từng trường hợp.
                if input_transcription and getattr(input_transcription, "text", None):
                    # Thực thi biểu thức `await safe_send({'type': 'input_transcription', 'text': str(input_trans…` trong `handle_model_response`; thao tác này tạo tác dụng phụ cần thiết.
                    await safe_send({"type": "input_transcription", "text": str(input_transcription.text)})
                # Khởi tạo/cập nhật `output_transcription` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                output_transcription = getattr(content, "output_transcription", None)
                # Rẽ nhánh khi `output_transcription and getattr(output_transcription, 'text', None)` trong `handle_model_response`; các nhánh dưới xử lý từng trường hợp.
                if output_transcription and getattr(output_transcription, "text", None):
                    # Thực thi biểu thức `await safe_send({'type': 'output_transcription', 'text': str(output_tra…` trong `handle_model_response`; thao tác này tạo tác dụng phụ cần thiết.
                    await safe_send({"type": "output_transcription", "text": str(output_transcription.text)})
                # Khởi tạo/cập nhật `model_turn` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                model_turn = getattr(content, "model_turn", None)
                # Duyệt `getattr(model_turn, 'parts', None) or []` theo biến `part` trong `handle_model_response`.
                for part in (getattr(model_turn, "parts", None) or []):
                    # Khởi tạo/cập nhật `inline_data` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                    inline_data = getattr(part, "inline_data", None)
                    # Khởi tạo/cập nhật `raw` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                    raw = getattr(inline_data, "data", None) if inline_data else None
                    # Khởi tạo/cập nhật `mime` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                    mime = str(getattr(inline_data, "mime_type", "audio/pcm;rate=24000") or "audio/pcm;rate=24000") if inline_data else ""
                    # Rẽ nhánh khi `not raw or not mime.startswith('audio/')` trong `handle_model_response`; các nhánh dưới xử lý từng trường hợp.
                    if not raw or not mime.startswith("audio/"):
                        # Bỏ phần còn lại của lượt lặp hiện tại trong `handle_model_response` và chuyển sang phần tử tiếp theo.
                        continue
                    # Rẽ nhánh khi `isinstance(raw, str)` trong `handle_model_response`; các nhánh dưới xử lý từng trường hợp.
                    if isinstance(raw, str):
                        # Bao thao tác có thể phát sinh lỗi trong `handle_model_response`; các nhánh `except/finally` xử lý và dọn tài nguyên.
                        try:
                            # Khởi tạo/cập nhật `audio_out` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                            audio_out = base64.b64decode(raw)
                        except Exception:
                            # Khởi tạo/cập nhật `audio_out` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                            audio_out = raw.encode("latin1", errors="ignore")
                    else:
                        # Khởi tạo/cập nhật `audio_out` trong `handle_model_response`; giá trị này được dùng ở các bước xử lý phía sau.
                        audio_out = bytes(raw)
                    # Rẽ nhánh khi `audio_out` trong `handle_model_response`; các nhánh dưới xử lý từng trường hợp.
                    if audio_out:
                        await safe_send({"type": "audio", "data": base64.b64encode(audio_out).decode("ascii"), "mime_type": mime, "ms": _pcm_ms(len(audio_out), mime)})  # thêm ms để trình duyệt canh chữ theo tiếng
                if was_interrupted:  # bị ngắt lời thì báo SAU khi đã gửi hết nội dung của lượt bị ngắt
                    await safe_send({"type": "interrupted"})  # tin này mang số lượt bị ngắt
                if getattr(content, "turn_complete", False):  # hết lượt
                    await safe_send({"type": "turn_complete"})  # tin này mang số lượt vừa kết thúc
                    counters["turn"] += 1  # sau khi gửi xong mới tăng số lượt, tin kế tiếp thuộc lượt mới

            # Hàm async `send_model_output` dùng để thực hiện một bước xử lý bất đồng bộ trong `gemini_live_websocket`; phần thân quản lý luồng chờ và kết quả.
            async def send_model_output() -> None:
                # QUAN TRỌNG: session.receive() của google-genai chỉ yield tới hết MỘT
                # lượt (turn_complete) rồi tự kết thúc. Trước đây hàm này chỉ chạy
                # `async for` một lần => sau lượt trả lời đầu tiên task kết thúc, cả
                # cầu nối bị đóng và trình duyệt báo "Gemini Live đã ngắt kết nối".
                # Phải lặp lại để nhận lượt kế tiếp.
                while True:
                    # Khởi tạo/cập nhật `got_any` trong `send_model_output`; giá trị này được dùng ở các bước xử lý phía sau.
                    got_any = False
                    # Duyệt `session.receive()` theo biến `response` trong `send_model_output`.
                    async for response in session.receive():
                        # Khởi tạo/cập nhật `got_any` trong `send_model_output`; giá trị này được dùng ở các bước xử lý phía sau.
                        got_any = True
                        # Thực thi biểu thức `await handle_model_response(response)` trong `send_model_output`; thao tác này tạo tác dụng phụ cần thiết.
                        await handle_model_response(response)
                    # Rẽ nhánh khi `not got_any` trong `send_model_output`; các nhánh dưới xử lý từng trường hợp.
                    if not got_any:
                        # receive() trả về rỗng ngay: phía Gemini đã đóng phiên.
                        # Thoát để không quay vòng vô hạn.
                        logger.info("Gemini Live session closed by Gemini user=%s", username)
                        # Trả `None` về cho nơi gọi trong `send_model_output`.
                        return

            # Khởi tạo/cập nhật `tasks` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
            tasks = [asyncio.create_task(send_browser_input()), asyncio.create_task(send_model_output())]
            # Khởi tạo/cập nhật `(done, pending)` trong `gemini_live_websocket`; giá trị này được dùng ở các bước xử lý phía sau.
            done, pending = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            # Duyệt `pending` theo biến `task` trong `gemini_live_websocket`.
            for task in pending:
                # Thực thi biểu thức `task.cancel()` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                task.cancel()
            # Thực thi biểu thức `await asyncio.gather(*pending, return_exceptions=True)` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
            await asyncio.gather(*pending, return_exceptions=True)
            # Duyệt `done` theo biến `task` trong `gemini_live_websocket`.
            for task in done:
                # Bao thao tác có thể phát sinh lỗi trong `gemini_live_websocket`; các nhánh `except/finally` xử lý và dọn tài nguyên.
                try:
                    # Thực thi biểu thức `task.result()` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                    task.result()
                except WebSocketDisconnect:
                    # Nhánh này cố ý không làm gì trong `gemini_live_websocket`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
                    pass
                except asyncio.CancelledError:
                    # Nhánh này cố ý không làm gì trong `gemini_live_websocket`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
                    pass
                except Exception as exc:
                    # Thực thi biểu thức `logger.info('Gemini Live websocket ended user=%s reason=%s', username, …` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                    logger.info("Gemini Live websocket ended user=%s reason=%s", username, type(exc).__name__)
        except WebSocketDisconnect:
            # Nhánh này cố ý không làm gì trong `gemini_live_websocket`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
            pass
        except Exception as exc:
            # Thực thi biểu thức `logger.exception('Gemini Live websocket failure user=%s reason=%s', use…` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
            logger.exception("Gemini Live websocket failure user=%s reason=%s", username, type(exc).__name__)
            # Bao thao tác có thể phát sinh lỗi trong `gemini_live_websocket`; các nhánh `except/finally` xử lý và dọn tài nguyên.
            try:
                # Thực thi biểu thức `await safe_send({'type': 'error', 'message': 'Kết nối Live bị gián đoạn…` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                await safe_send({"type": "error", "message": "Kết nối Live bị gián đoạn. Bạn có thể tắt rồi bật Live lại."})
            except Exception:
                # Nhánh này cố ý không làm gì trong `gemini_live_websocket`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
                pass
        finally:
            # Rẽ nhánh khi `manager is not None` trong `gemini_live_websocket`; các nhánh dưới xử lý từng trường hợp.
            if manager is not None:
                # Bao thao tác có thể phát sinh lỗi trong `gemini_live_websocket`; các nhánh `except/finally` xử lý và dọn tài nguyên.
                try:
                    # Thực thi biểu thức `await manager.__aexit__(None, None, None)` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                    await manager.__aexit__(None, None, None)
                except Exception:
                    # Nhánh này cố ý không làm gì trong `gemini_live_websocket`; giữ chỗ cho cấu trúc xử lý lỗi/điều kiện.
                    pass
            # Thực thi biểu thức `await GEMINI_SERVICE._close_client(client)` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
            await GEMINI_SERVICE._close_client(client)
            # Rẽ nhánh khi `acquired` trong `gemini_live_websocket`; các nhánh dưới xử lý từng trường hợp.
            if acquired:
                # Thực thi biểu thức `slots.release()` trong `gemini_live_websocket`; thao tác này tạo tác dụng phụ cần thiết.
                slots.release()

    # Hàm async `gemini_live_health` dùng để thực hiện một bước xử lý bất đồng bộ trong `create_gemini_live_router`; phần thân quản lý luồng chờ và kết quả.
    @router.get("/api/gemini-live/health")
    # Endpoint health-check Gemini Live, chỉ trả trạng thái cấu hình an toàn.
    async def gemini_live_health() -> dict[str, Any]:
        # Trả `{'ok': True, 'sdk_ready': genai is not None, 'configured': …` về cho nơi gọi trong `gemini_live_health`.
        return {
            "ok": True,
            "sdk_ready": genai is not None,
            "configured": GEMINI_SERVICE.configured,
            "configured_key_count": GEMINI_SERVICE.key_count,
            "live_model": GEMINI_LIVE_MODEL,
            "live_voice": GEMINI_LIVE_VOICE,  # cho phép kiểm tra giọng đang cấu hình
            "flash_model": GEMINI_FLASH_MODEL,
            "max_live_sessions_per_process": max_sessions,
        }

    # Trả `router` về cho nơi gọi trong `create_gemini_live_router`.
    return router