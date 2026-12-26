"""
cloud_sync.py — Sao lưu / phục hồi dữ liệu JSON lên Supabase (bản chịu lỗi).

VÌ SAO CẦN FILE NÀY:
Render gói Free không có ổ đĩa bền vững (ephemeral filesystem). Mỗi khi
server "ngủ" rồi được đánh thức lại, hoặc mỗi lần deploy code mới, toàn bộ
thư mục data/ (chứa accounts.json, memory.json...) bị xoá về trạng thái
ban đầu -> người dùng bị mất tài khoản, phải đăng ký lại.

CÁCH HOẠT ĐỘNG:
- push_json(key, data): đẩy 1 dict lên Supabase, lưu dưới 1 "key" (ví dụ
  "accounts"). Gọi mỗi khi ghi file local để giữ bản sao luôn mới nhất.
  Với dữ liệu hệ thống cũ, chạy ngầm (background thread). Dữ liệu tài khoản
  mới dùng push_user_json() đồng bộ và chỉ xác nhận lưu sau khi Supabase nhận.
- pull_json(key): tải dict đã lưu từ Supabase về. Gọi lúc khởi động server,
  TRƯỚC khi đọc file local — nếu file local không tồn tại (vừa bị xoá do
  restart) thì phục hồi từ Supabase, không thì người dùng vẫn thấy dữ liệu
  local bình thường. Hàm này CHẠY ĐỒNG BỘ (chờ kết quả) vì lúc gọi (chỉ
  khi file local trống, thường ngay sau khi restart) cần có dữ liệu ngay
  trước khi tiếp tục mới có ý nghĩa.

KHÔNG BỊ ĐƠ (Non-blocking writes):
push_json chỉ giao việc cho 1 luồng nền rồi trả về ngay — người dùng luôn
nhận phản hồi tức thì, dù backup có đang gặp sự cố phía sau hay không.

CHỊU LỖI (MỤC 2 — RTO <= 5 giây):
1) Timeout mặc định 2.5s/lần (đổi qua env CLOUD_SYNC_TIMEOUT_SECONDS), tối
   đa 2 lần thử, backoff ngắn (0.2s -> 0.4s). Ngoài ra có "ngân sách thời
   gian" tổng 5s cho MỘT request (env CLOUD_SYNC_DEADLINE_SECONDS), nên một
   request không bao giờ treo quá ~5s (trước đây có thể treo ~21s).
2) Circuit Breaker: 2 lỗi liên tiếp (mạng / timeout / HTTP 5xx) -> mở mạch
   15s. Trong lúc mở, mọi request tới Supabase trả về "thất bại" NGAY LẬP
   TỨC (chế độ suy giảm), không treo dây chuyền. Hết 15s, mạch chuyển sang
   "half-open": chỉ cho đúng 1 request thăm dò đi qua; thành công thì đóng
   mạch, thất bại thì mở lại 15s nữa. Chỉnh bằng env
   CLOUD_SYNC_BREAKER_THRESHOLD / CLOUD_SYNC_BREAKER_COOLDOWN_SECONDS.
3) Pending Sync Queue (RAM): ghi (upsert/delete) thất bại vì lỗi TẠM THỜI
   được xếp vào hàng đợi, mỗi (bảng, key) chỉ giữ SNAPSHOT MỚI NHẤT. Mỗi
   lần ghi có số thứ tự (seq) tăng dần; bản cũ không bao giờ được ghi đè lên
   bản mới hơn đã được Supabase xác nhận. Hàng đợi bị giới hạn số mục
   (CLOUD_SYNC_PENDING_MAX_ITEMS, mặc định 200) và dung lượng
   (CLOUD_SYNC_PENDING_MAX_BYTES, mặc định 5MB); tràn thì bỏ mục CŨ NHẤT và
   ghi log lỗi. 1 luồng nền "reconciler" tự đẩy dữ liệu tồn đọng lên ngay
   khi kết nối phục hồi.
4) sync_status() và flush_pending_sync(max_items=50) để admin / bộ test dùng.

GIỚI HẠN RPO TRÊN RENDER GÓI FREE (ĐỌC KỸ):
Hàng đợi chỉ nằm trong RAM của tiến trình. Render Free có ổ đĩa ephemeral
và còn tự "ngủ" khi không có truy cập. Vì vậy queue CHỈ BẢO TOÀN dữ liệu
trong tình huống "Supabase lỗi nhưng Render vẫn đang sống". Nếu tiến trình
bị tắt / ngủ / deploy lại khi hàng đợi còn dữ liệu chưa đẩy, phần đó MẤT
(RPO > 0). Có 1 hook atexit cố gắng đẩy nốt tối đa ~4 giây khi tắt êm
(SIGTERM), nhưng không có gì đảm bảo nếu bị kill cứng. Muốn RPO = 0 thật
sự cần ổ đĩa bền vững (Render Disk trả phí) hoặc hàng đợi ngoài.

AN TOÀN:
- Nếu chưa cấu hình SUPABASE_URL / SUPABASE_KEY, mọi hàm ở đây tự động
  không làm gì cả (no-op) — app vẫn chạy y như trước, không bị ảnh hưởng.
- Mọi lỗi mạng/timeout đều được bắt và chỉ log cảnh báo, KHÔNG bao giờ làm
  crash app hay chặn luồng đăng nhập/đăng ký của người dùng.
- Dữ liệu trong queue vẫn được mã hoá (ma_hoa_du_lieu) ở thời điểm GỬI,
  đúng như luồng cũ; queue không đổi cách mã hoá.

CẤU HÌNH CẦN THÊM VÀO .env (xem README_SUPABASE.md để biết cách lấy):
  SUPABASE_URL=https://xxxxxxxx.supabase.co
  SUPABASE_KEY=<service_role hoặc sb_secret key, KHÔNG phải anon key>
  SUPABASE_TABLE=han_kv_store   (tuỳ chọn, mặc định đã đúng nếu làm theo hướng dẫn)
"""

from __future__ import annotations  # cho phép dùng kiểu gợi ý mới trên Python cũ

import atexit  # đăng ký hàm chạy khi tiến trình thoát êm
import json  # mã hoá/giải mã JSON
import hashlib  # băm SHA-256 để ẩn danh khoá
import logging  # ghi log
import os  # đọc biến môi trường
import socket  # bắt lỗi socket/DNS
import threading  # luồng nền + khoá
import time  # đo thời gian
import urllib.error  # các lỗi HTTP/URL
import urllib.request  # gửi request HTTP
from typing import Any  # kiểu gợi ý
from urllib.parse import quote as _urlquote, urlsplit  # mã hoá URL + tách host

try:  # thử nạp module mã hoá
    import ma_hoa_du_lieu  # lớp mã hoá phía ứng dụng (KHÔNG sửa file này)
except Exception:  # module có thể chưa được thêm ở một số môi trường khác
    ma_hoa_du_lieu = None  # type: ignore  # không có thì bỏ qua mã hoá

logger = logging.getLogger("gia_han.cloud_sync")  # logger riêng của module

# --- Giá trị mặc định (có thể chỉnh qua env, xem các hàm _xxx() bên dưới) ---
_TIMEOUT_SECONDS = 2.5  # timeout mỗi lần thử (giây)
_RETRIES = 2  # số lần thử tối đa cho 1 request
_DEADLINE_SECONDS = 5.0  # ngân sách thời gian tổng cho 1 request (RTO)
_BREAKER_THRESHOLD = 2  # số lỗi liên tiếp để mở mạch
_BREAKER_COOLDOWN_SECONDS = 15.0  # thời gian mạch mở (giây)
_PENDING_MAX_ITEMS = 200  # số mục tối đa trong hàng đợi
_PENDING_MAX_BYTES = 5 * 1024 * 1024  # dung lượng tối đa của hàng đợi (5MB)
_RECONCILE_INTERVAL_SECONDS = 3.0  # chu kỳ luồng reconciler thức dậy
_FLUSH_BATCH = 20  # số mục reconciler đẩy mỗi lượt
_ACKED_MAX = 5000  # số key tối đa nhớ "seq đã xác nhận"
_EXIT_FLUSH_SECONDS = 4.0  # thời gian tối đa đẩy nốt khi tắt êm

_USER_TABLE = "user_memories"  # bảng dữ liệu theo từng người dùng
_KIND_KV = "kv"  # loại bản ghi: bảng han_kv_store
_KIND_UM = "um"  # loại bản ghi: bảng user_memories

_USER_PUSH_LOCKS_LOCK = threading.Lock()  # khoá bảo vệ từ điển khoá theo key
_USER_PUSH_LOCKS: dict[str, threading.RLock] = {}  # mỗi (loại,key) 1 khoá gửi

# Một worker sao lưu cho mỗi key, luôn gửi các snapshot theo thứ tự.
_BACKGROUND_PUSH_LOCK = threading.RLock()  # khoá cho worker nền
_BACKGROUND_PUSH_PENDING: dict[str, dict[str, Any]] = {}  # key -> {"seq","data"} mới nhất
_BACKGROUND_PUSH_ACTIVE: set[str] = set()  # các key đang có worker chạy

# --- Trạng thái Circuit Breaker ---
_BREAKER_LOCK = threading.Lock()  # khoá bảo vệ trạng thái mạch
_BREAKER: dict[str, Any] = {  # trạng thái mạch
    "failures": 0,  # số lỗi liên tiếp hiện tại
    "open_until": 0.0,  # mốc monotonic mạch được thử lại (0 = đang đóng)
    "probing": False,  # đang có 1 request thăm dò (half-open)
    "opened_count": 0,  # tổng số lần mạch đã mở
    "last_error": None,  # lý do lỗi gần nhất
    "last_failure_at": None,  # epoch lúc lỗi gần nhất
    "last_success_at": None,  # epoch lúc thành công gần nhất
}

# --- Pending Sync Queue ---
_QUEUE_LOCK = threading.RLock()  # khoá bảo vệ hàng đợi + seq
_PENDING: dict[tuple[str, str], dict[str, Any]] = {}  # (loại,key) -> mục tồn đọng mới nhất
_PENDING_BYTES = 0  # tổng dung lượng ước tính của hàng đợi
_SEQ = 0  # bộ đếm số thứ tự toàn cục
_ACKED: dict[tuple[str, str], int] = {}  # (loại,key) -> seq mới nhất đã được Supabase nhận
_STATS: dict[str, Any] = {  # số liệu thống kê cho sync_status()
    "enqueued": 0,  # tổng số lần xếp hàng
    "synced_from_queue": 0,  # số mục đã đẩy thành công từ hàng đợi
    "dropped_overflow": 0,  # số mục bị bỏ do tràn hàng đợi
    "dropped_permanent": 0,  # số mục bị bỏ do lỗi vĩnh viễn (HTTP 4xx...)
    "last_flush_at": None,  # epoch lần flush gần nhất
    "last_flush": None,  # kết quả lần flush gần nhất
}

# --- Luồng reconciler ---
_RECONCILER_LOCK = threading.Lock()  # khoá khi khởi tạo luồng
_RECONCILER_THREAD: threading.Thread | None = None  # luồng reconciler (tạo lười)
_WAKE = threading.Event()  # sự kiện để đánh thức reconciler
_FLUSH_LOCK = threading.Lock()  # chỉ cho 1 lượt flush chạy cùng lúc


def _env_float(name: str, default: float, minimum: float) -> float:
    """Đọc số thực từ env (đọc lười), sai định dạng thì dùng mặc định."""
    raw = os.getenv(name, "").strip()  # lấy chuỗi env
    if not raw:  # không cấu hình
        return default  # dùng mặc định
    try:  # thử đổi sang số
        return max(float(raw), minimum)  # không cho nhỏ hơn mức tối thiểu
    except ValueError:  # sai định dạng
        return default  # dùng mặc định


def _env_int(name: str, default: int, minimum: int) -> int:
    """Đọc số nguyên từ env (đọc lười), sai định dạng thì dùng mặc định."""
    raw = os.getenv(name, "").strip()  # lấy chuỗi env
    if not raw:  # không cấu hình
        return default  # dùng mặc định
    try:  # thử đổi sang số nguyên
        return max(int(raw), minimum)  # không cho nhỏ hơn mức tối thiểu
    except ValueError:  # sai định dạng
        return default  # dùng mặc định


def _timeout_seconds() -> float:
    return _env_float("CLOUD_SYNC_TIMEOUT_SECONDS", float(_TIMEOUT_SECONDS), 0.2)  # timeout mỗi lần thử


def _deadline_seconds() -> float:
    return _env_float("CLOUD_SYNC_DEADLINE_SECONDS", float(_DEADLINE_SECONDS), 0.5)  # ngân sách tổng 1 request


def _breaker_threshold() -> int:
    return _env_int("CLOUD_SYNC_BREAKER_THRESHOLD", int(_BREAKER_THRESHOLD), 1)  # ngưỡng mở mạch


def _breaker_cooldown() -> float:
    return _env_float("CLOUD_SYNC_BREAKER_COOLDOWN_SECONDS", float(_BREAKER_COOLDOWN_SECONDS), 0.1)  # thời gian nghỉ


def _pending_max_items() -> int:
    return _env_int("CLOUD_SYNC_PENDING_MAX_ITEMS", int(_PENDING_MAX_ITEMS), 1)  # giới hạn số mục


def _pending_max_bytes() -> int:
    return _env_int("CLOUD_SYNC_PENDING_MAX_BYTES", int(_PENDING_MAX_BYTES), 1024)  # giới hạn dung lượng


def _reconcile_interval() -> float:
    return _env_float("CLOUD_SYNC_RECONCILE_SECONDS", float(_RECONCILE_INTERVAL_SECONDS), 0.2)  # chu kỳ reconciler


def _config() -> tuple[str, str, str]:
    """Đọc biến môi trường MỖI LẦN gọi (không đọc 1 lần lúc import module).

    LÝ DO QUAN TRỌNG: nếu đọc os.getenv() ngay ở top-level module (lúc
    `import cloud_sync` chạy), mà lệnh `load_dotenv()` ở main.py lại nằm
    SAU dòng import đó, thì lúc đọc biến môi trường .env CHƯA được nạp ->
    SUPABASE_URL/SUPABASE_KEY luôn rỗng -> is_enabled() luôn False -> toàn
    bộ tính năng backup bị tắt VĨNH VIỄN mà không hề báo lỗi gì. Đây chính
    là lỗi từng khiến app "vẫn mất dữ liệu dù đã cấu hình Supabase". Đọc
    lười (bên trong hàm) giúp bug này không thể tái diễn, bất kể file nào
    import cloud_sync trước/sau load_dotenv().
    """
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")  # địa chỉ Supabase
    key = os.getenv("SUPABASE_KEY", "").strip()  # khoá chính
    if not key:  # nếu thiếu thì thử tên biến dự phòng
        key = os.getenv("SUPABASE_SECRET_KEY", "").strip()  # khoá dự phòng
    table = os.getenv("SUPABASE_TABLE", "han_kv_store").strip() or "han_kv_store"  # tên bảng KV
    return url, key, table  # trả về cấu hình


def is_enabled() -> bool:
    """True nếu đã cấu hình đủ để đồng bộ lên Supabase."""
    url, key, _table = _config()  # đọc cấu hình
    return bool(url and key)  # cần cả URL lẫn key


def _base_url() -> str:
    url, _key, _table = _config()  # đọc cấu hình
    return url  # trả về URL gốc


def _endpoint() -> str:
    url, _key, table = _config()  # đọc cấu hình
    return f"{url}/rest/v1/{table}"  # endpoint REST của bảng KV


def _headers(extra: dict[str, str] | None = None) -> dict[str, str]:
    _url, key, _table = _config()  # đọc key
    headers = {  # header cơ bản
        "apikey": key,  # khoá API
        "Content-Type": "application/json",  # kiểu nội dung
    }
    # Supabase's new sb_secret_* keys are opaque API keys, not JWTs. Send
    # them only as `apikey`; legacy service_role keys remain JWTs and need
    # the Authorization header for PostgREST.
    if not key.startswith("sb_secret_"):  # key kiểu JWT cũ
        headers["Authorization"] = f"Bearer {key}"  # cần thêm Authorization
    if extra:  # có header bổ sung
        headers.update(extra)  # gộp vào
    return headers  # trả về header


# =====================================================================
# CIRCUIT BREAKER
# =====================================================================


def _breaker_allow() -> tuple[bool, bool]:
    """Hỏi mạch có cho request đi qua không. Trả về (được_phép, là_probe)."""
    now = time.monotonic()  # thời điểm hiện tại
    with _BREAKER_LOCK:  # khoá trạng thái mạch
        open_until = _BREAKER["open_until"]  # mốc mạch được thử lại
        if open_until <= 0.0:  # mạch đang đóng
            return True, False  # cho đi qua bình thường
        if now < open_until:  # mạch đang mở, chưa hết cooldown
            return False, False  # chặn ngay (chế độ suy giảm)
        if _BREAKER["probing"]:  # đã có request thăm dò đang chạy
            return False, False  # các request khác tiếp tục bị chặn
        _BREAKER["probing"] = True  # nhận làm request thăm dò (half-open)
        return True, True  # cho đúng 1 request đi qua


def _breaker_blocking() -> bool:
    """True nếu mạch đang mở và còn trong thời gian nghỉ."""
    with _BREAKER_LOCK:  # khoá trạng thái mạch
        open_until = _BREAKER["open_until"]  # mốc thử lại
        return open_until > 0.0 and time.monotonic() < open_until  # đang trong cooldown


def _breaker_success() -> None:
    """Ghi nhận Supabase phản hồi tốt -> đóng mạch, xoá bộ đếm lỗi."""
    with _BREAKER_LOCK:  # khoá trạng thái mạch
        was_open = _BREAKER["open_until"] > 0.0  # trước đó mạch có mở không
        _BREAKER["failures"] = 0  # xoá bộ đếm lỗi liên tiếp
        _BREAKER["open_until"] = 0.0  # đóng mạch
        _BREAKER["probing"] = False  # hết thăm dò
        _BREAKER["last_success_at"] = time.time()  # nhớ lúc thành công
    if was_open:  # vừa phục hồi
        logger.info("[CLOUD_SYNC] Supabase đã phục hồi -> ĐÓNG mạch.")  # báo log


def _breaker_failure(reason: str) -> bool:
    """Ghi nhận 1 lỗi mạng/timeout/5xx. Trả về True nếu mạch đang mở sau lỗi này."""
    now = time.monotonic()  # thời điểm hiện tại
    newly_opened = False  # cờ: vừa mới mở mạch
    with _BREAKER_LOCK:  # khoá trạng thái mạch
        _BREAKER["failures"] += 1  # tăng bộ đếm lỗi liên tiếp
        _BREAKER["last_error"] = str(reason)[:200]  # nhớ lý do (cắt ngắn)
        _BREAKER["last_failure_at"] = time.time()  # nhớ lúc lỗi
        should_open = _BREAKER["probing"] or _BREAKER["failures"] >= _breaker_threshold()  # có cần mở mạch
        if should_open:  # đạt ngưỡng hoặc probe hỏng
            if _BREAKER["open_until"] <= 0.0 or _BREAKER["probing"]:  # mở mới hoặc mở lại
                _BREAKER["opened_count"] += 1  # đếm số lần mở
                _BREAKER["open_until"] = now + _breaker_cooldown()  # đặt mốc thử lại
                newly_opened = True  # đánh dấu vừa mở
            _BREAKER["probing"] = False  # kết thúc lượt thăm dò
    if newly_opened:  # chỉ log khi vừa mở
        logger.warning(
            "[CLOUD_SYNC] MỞ mạch %.0fs (lỗi liên tiếp, gần nhất: %s) -> chế độ suy giảm.",
            _breaker_cooldown(), reason,
        )
    return should_open  # báo mạch có đang mở không


def _breaker_release_probe() -> None:
    """Nhả cờ thăm dò (dùng khi request kết thúc mà không rõ thành/bại)."""
    with _BREAKER_LOCK:  # khoá trạng thái mạch
        _BREAKER["probing"] = False  # cho phép lượt thăm dò khác


def _request_with_retry(
    req: urllib.request.Request, *, bypass_breaker: bool = False
) -> tuple[int, bytes] | None:
    """Gửi request, tự thử lại tối đa _RETRIES lần cho lỗi MẠNG TẠM THỜI
    (mất kết nối thoáng qua, DNS chập chờn, timeout, HTTP 5xx). Lỗi HTTP
    4xx (400, 404, 409...) trả về ngay, không retry, vì retry không giúp gì.

    Có 3 lớp bảo vệ để không treo app:
    - Circuit Breaker: mạch đang mở -> trả None NGAY, không đụng mạng.
    - Timeout mỗi lần thử = min(_timeout_seconds(), thời gian còn lại).
    - Ngân sách tổng _deadline_seconds() (mặc định 5s) cho cả request.
    (Lưu ý: việc phân giải DNS của urllib có thể không tuân theo timeout.)

    QUAN TRỌNG: hàm này KHÔNG BAO GIỜ raise exception ra ngoài — nếu hết
    lượt thử vẫn thất bại, trả về None (hoặc kết quả 5xx cuối cùng) để
    caller tự xử lý an toàn (log + bỏ qua / xếp hàng đồng bộ lại).

    bypass_breaker=True chỉ dành cho diagnostic(): vẫn ghi nhận kết quả vào
    mạch nhưng không bị chặn bởi mạch đang mở.
    """
    is_probe = False  # request này có phải lượt thăm dò không
    if not bypass_breaker:  # request thường phải qua cổng mạch
        allowed, is_probe = _breaker_allow()  # hỏi mạch
        if not allowed:  # mạch đang mở
            return None  # suy giảm ngay lập tức
    deadline = time.monotonic() + _deadline_seconds()  # mốc hết ngân sách thời gian
    retries = max(1, int(_RETRIES))  # số lần thử tối thiểu là 1
    last_outcome: tuple[int, bytes] | None = None  # kết quả 5xx cuối cùng (nếu có)
    try:  # đảm bảo luôn nhả cờ probe ở finally
        for attempt in range(1, retries + 1):  # vòng thử lại
            remaining = deadline - time.monotonic()  # thời gian còn lại
            if remaining <= 0.05:  # hết ngân sách
                break  # dừng thử
            timeout = min(_timeout_seconds(), remaining)  # timeout lần này
            try:  # gửi request
                with urllib.request.urlopen(req, timeout=timeout) as resp:  # mở kết nối
                    status = int(resp.status)  # mã HTTP
                    body = resp.read()  # nội dung phản hồi
                _breaker_success()  # Supabase phản hồi tốt
                return status, body  # trả kết quả
            except urllib.error.HTTPError as exc:  # server trả mã lỗi HTTP
                body = b""  # nội dung lỗi mặc định
                try:  # cố đọc nội dung lỗi
                    body = exc.read()  # đọc body
                except Exception:
                    pass  # bỏ qua nếu đọc lỗi
                code = int(exc.code)  # mã lỗi
                if code < 500:  # 4xx: server vẫn sống, lỗi do yêu cầu
                    _breaker_success()  # coi là kết nối tốt
                    return code, body  # trả ngay, không retry
                last_outcome = (code, body)  # nhớ kết quả 5xx
                opened = _breaker_failure(f"HTTP {code}")  # tính vào mạch
                logger.warning("[CLOUD_SYNC] Thử %d/%d: Supabase trả HTTP %d.", attempt, retries, code)
                if opened:  # mạch vừa mở
                    break  # dừng thử ngay
            except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as exc:  # lỗi mạng
                opened = _breaker_failure(repr(exc))  # tính vào mạch
                logger.warning(
                    "[CLOUD_SYNC] Thử %d/%d do lỗi mạng tạm thời: %s",
                    attempt, retries, repr(exc),
                )
                last_outcome = None  # lỗi mạng -> không có kết quả HTTP
                if opened:  # mạch vừa mở
                    break  # dừng thử ngay
            except Exception:  # lỗi lạ (không phải do Supabase sập)
                logger.warning("[CLOUD_SYNC] Request thất bại (lỗi không xác định).", exc_info=True)
                return None  # bỏ qua an toàn
            if attempt < retries:  # còn lượt thử nữa
                pause = min(0.2 * (2 ** (attempt - 1)), 0.5)  # backoff ngắn 0.2s, 0.4s...
                if deadline - time.monotonic() > pause + 0.05:  # còn đủ thời gian
                    time.sleep(pause)  # nghỉ ngắn rồi thử lại
                else:  # không đủ thời gian
                    break  # dừng thử
        return last_outcome  # hết lượt: trả 5xx cuối hoặc None
    finally:  # luôn chạy
        if is_probe:  # nếu là lượt thăm dò
            _breaker_release_probe()  # nhả cờ để lượt sau còn thăm dò được


def diagnostic() -> dict[str, Any]:
    """Chẩn đoán tình trạng kết nối Supabase — dùng cho log lúc boot hoặc
    trang quản trị. Không bao giờ trả về SUPABASE_KEY thật."""
    url, key, table = _config()  # đọc cấu hình
    try:  # tách host từ URL
        host = urlsplit(url).hostname  # tên máy chủ
    except Exception:
        host = None  # URL hỏng
    result: dict[str, Any] = {  # kết quả chẩn đoán
        "configured": bool(url and key),  # đã cấu hình chưa
        "host": host,  # tên máy chủ
        "table": table,  # tên bảng
        "dns_ok": False,  # DNS có phân giải được không
        "dns_ip": None,  # IP phân giải được
        "rest_ok": False,  # REST có phản hồi tốt không
        "rest_status": None,  # mã HTTP của REST
        "error": None,  # mô tả lỗi
    }
    if not url or not key or not host:  # thiếu cấu hình
        result["error"] = "SUPABASE_URL hoặc SUPABASE_KEY chưa cấu hình đủ."  # báo lỗi
        return result  # dừng
    try:  # thử phân giải DNS
        result["dns_ip"] = socket.gethostbyname(host)  # lấy IP
        result["dns_ok"] = True  # DNS tốt
    except Exception as exc:
        result["error"] = f"DNS: {exc}"  # báo lỗi DNS
        return result  # dừng
    req = urllib.request.Request(  # request thử nhẹ
        f"{url}/rest/v1/{table}?select=key&limit=1",  # đọc 1 dòng
        headers=_headers(),  # header xác thực
        method="GET",  # phương thức GET
    )
    outcome = _request_with_retry(req, bypass_breaker=True)  # bỏ qua cổng mạch để thấy tình trạng thật
    if outcome is None:  # không kết nối được
        result["error"] = "Không kết nối được tới Supabase REST sau khi thử lại."  # báo lỗi
        return result  # dừng
    status, _body = outcome  # tách kết quả
    result["rest_status"] = status  # ghi mã HTTP
    result["rest_ok"] = 200 <= status < 300  # 2xx là tốt
    if not result["rest_ok"]:  # không tốt
        result["error"] = f"Supabase REST trả HTTP {status}."  # báo lỗi
    return result  # trả kết quả


def pull_json_with_status(key: str) -> tuple[dict[str, Any] | None, str]:
    """Đọc cloud kèm lý do, để KHÔNG nhầm lỗi mạng với database chưa có bản ghi.

    status: ok | missing | disabled | network_error | http_error | invalid_response
            | decrypt_unavailable | decrypt_failed | invalid_value.
    Khi mạch đang mở (chế độ suy giảm) trả "network_error" ngay lập tức.
    Dành cho các nơi cần khởi tạo tài khoản hoặc seed dữ liệu an toàn.
    """
    if not is_enabled():  # chưa cấu hình
        return None, "disabled"  # bỏ qua
    encoded_key = _urlquote(str(key), safe="")  # mã hoá key cho URL
    url = f"{_endpoint()}?key=eq.{encoded_key}&select=value"  # URL truy vấn
    req = urllib.request.Request(url, headers=_headers(), method="GET")  # tạo request
    outcome = _request_with_retry(req)  # gửi (qua mạch + timeout ngắn)
    if outcome is None:  # lỗi mạng hoặc mạch đang mở
        logger.warning("[CLOUD_SYNC] pull('%s') lỗi mạng; KHÔNG xem là chưa có dữ liệu.", key)
        return None, "network_error"  # báo lỗi mạng
    status, body = outcome  # tách kết quả
    if not (200 <= status < 300):  # HTTP không thành công
        logger.warning("[CLOUD_SYNC] pull('%s') lỗi HTTP %s.", key, status)
        return None, "http_error"  # báo lỗi HTTP
    try:  # phân tích JSON
        rows = json.loads(body.decode("utf-8") or "[]")  # đọc danh sách dòng
    except Exception:
        return None, "invalid_response"  # phản hồi hỏng
    if not isinstance(rows, list):  # không phải danh sách
        return None, "invalid_response"  # phản hồi hỏng
    if not rows:  # chưa có bản ghi
        return None, "missing"  # chưa có dữ liệu
    if not isinstance(rows[0], dict):  # dòng sai kiểu
        return None, "invalid_value"  # giá trị hỏng
    value = rows[0].get("value")  # lấy cột value
    if isinstance(value, dict) and set(value.keys()) == {"enc"}:  # bản ghi đã mã hoá
        if ma_hoa_du_lieu is None or not ma_hoa_du_lieu.is_enabled():  # thiếu khoá giải mã
            logger.error("[CLOUD_SYNC] Bản ghi '%s' được mã hóa nhưng server thiếu DATA_ENCRYPTION_KEY.", key)
            return None, "decrypt_unavailable"  # không giải mã được
        try:  # thử giải mã
            decrypted = ma_hoa_du_lieu.giai_ma_dict(value["enc"])  # giải mã
        except Exception:
            decrypted = None  # giải mã lỗi
        if isinstance(decrypted, dict):  # giải mã được
            return decrypted, "ok"  # thành công
        return None, "decrypt_failed"  # giải mã thất bại
    if isinstance(value, dict):  # bản ghi không mã hoá
        return value, "ok"  # thành công
    return None, "invalid_value"  # giá trị hỏng


def pull_json(key: str) -> dict[str, Any] | None:
    """Giữ API cũ: lấy JSON hoặc None, xem pull_json_with_status khi cần phân biệt lỗi."""
    value, _status = pull_json_with_status(key)  # gọi hàm có status
    return value  # chỉ trả giá trị


# =====================================================================
# TẦNG GỬI (mỗi hàm trả (ok, retryable)) — KHÔNG tự xếp hàng
# =====================================================================


def _finish(outcome: tuple[int, bytes] | None, label: str) -> tuple[bool, bool]:
    """Đổi kết quả request thành (ok, retryable) và log lỗi nếu có."""
    if outcome is None:  # lỗi mạng / timeout / mạch đang mở
        logger.warning("[CLOUD_SYNC] %s thất bại (mạng hoặc mạch hở).", label)
        return False, True  # lỗi tạm thời -> nên thử lại sau
    status, body = outcome  # tách kết quả
    if 200 <= status < 300:  # thành công
        return True, False  # xong
    logger.warning(
        "[CLOUD_SYNC] %s lỗi HTTP %s: %s",
        label, status, body[:300].decode("utf-8", errors="replace"),
    )
    return False, (status >= 500 or status in (408, 425, 429))  # chỉ lỗi tạm thời mới thử lại


def _send_kv_upsert(key: str, data: dict[str, Any]) -> tuple[bool, bool]:
    """Upsert 1 bản ghi vào han_kv_store (mã hoá nếu đã có khoá)."""
    if ma_hoa_du_lieu is not None and ma_hoa_du_lieu.is_enabled():  # có bật mã hoá
        encrypted = ma_hoa_du_lieu.ma_hoa_dict(data)  # mã hoá dữ liệu
        if not encrypted:  # mã hoá thất bại
            logger.warning("[CLOUD_SYNC] push('%s') huỷ vì mã hoá thất bại.", key)
            return False, False  # lỗi cấu hình, không thử lại
        value: dict[str, Any] = {"enc": encrypted}  # đóng gói bản mã
    else:  # không mã hoá
        value = data  # lưu nguyên dict
    url = _endpoint() + "?on_conflict=key"  # upsert theo khoá chính "key"
    payload = json.dumps({  # thân request
        "key": key,  # khoá bản ghi
        "value": value,  # giá trị
        "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),  # dấu thời gian UTC
    }, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(  # tạo request
        url,
        data=payload,
        # resolution=merge-duplicates -> UPSERT theo primary key "key"
        headers=_headers({"Prefer": "resolution=merge-duplicates,return=minimal"}),
        method="POST",
    )
    return _finish(_request_with_retry(req), f"push('{key}')")  # gửi và phân loại kết quả


def _send_kv_delete(key: str) -> tuple[bool, bool]:
    """Xoá 1 bản ghi khỏi han_kv_store."""
    req = urllib.request.Request(  # tạo request xoá
        f"{_endpoint()}?key=eq.{_urlquote(key, safe='')}",  # lọc theo key
        headers=_headers(),  # header xác thực
        method="DELETE",  # phương thức DELETE
    )
    return _finish(_request_with_retry(req), f"delete('{key}')")  # gửi và phân loại kết quả


def _um_label(user_id_hash: str) -> str:
    return hashlib.sha256(str(user_id_hash).encode("utf-8")).hexdigest()[:12]  # nhãn ẩn danh để log


def _send_um_upsert(user_id_hash: str, payload_dict: dict[str, Any]) -> tuple[bool, bool]:
    """Upsert dữ liệu người dùng vào bảng user_memories (mã hoá nếu có khoá)."""
    if ma_hoa_du_lieu is not None and ma_hoa_du_lieu.is_enabled():  # có bật mã hoá
        payload_str = ma_hoa_du_lieu.ma_hoa_dict(payload_dict)  # mã hoá
        if not payload_str:  # mã hoá thất bại
            logger.warning(
                "[CLOUD_SYNC] luu_du_lieu_nguoi_dung('%s') huỷ vì mã hoá thất bại.",
                user_id_hash,
            )
            return False, False  # lỗi cấu hình, không thử lại
    else:  # không mã hoá
        payload_str = json.dumps(payload_dict, ensure_ascii=False)  # lưu JSON thường
    url = f"{_base_url()}/rest/v1/{_USER_TABLE}?on_conflict=user_id"  # upsert theo user_id
    body = json.dumps(  # thân request
        {"user_id": user_id_hash, "payload": payload_str}, ensure_ascii=False
    ).encode("utf-8")
    req = urllib.request.Request(  # tạo request
        url,
        data=body,
        headers=_headers({"Prefer": "resolution=merge-duplicates,return=minimal"}),
        method="POST",
    )
    return _finish(_request_with_retry(req), f"luu_du_lieu_nguoi_dung('{user_id_hash}')")  # gửi + phân loại


def _send_um_delete(user_id_hash: str) -> tuple[bool, bool]:
    """Xoá dữ liệu người dùng khỏi bảng user_memories."""
    req = urllib.request.Request(  # tạo request xoá
        f"{_base_url()}/rest/v1/{_USER_TABLE}?user_id=eq.{_urlquote(str(user_id_hash), safe='')}",  # lọc theo user_id
        headers=_headers(),  # header xác thực
        method="DELETE",  # phương thức DELETE
    )
    return _finish(_request_with_retry(req), f"delete_user_memory('{_um_label(user_id_hash)}')")  # gửi + phân loại


def _send(kind: str, op: str, key: str, data: dict[str, Any] | None) -> tuple[bool, bool]:
    """Điều phối tới đúng hàm gửi theo (loại bảng, thao tác)."""
    if kind == _KIND_KV:  # bảng han_kv_store
        if op == "upsert":  # ghi
            return _send_kv_upsert(key, data or {})  # upsert KV
        return _send_kv_delete(key)  # xoá KV
    if op == "upsert":  # bảng user_memories: ghi
        return _send_um_upsert(key, data or {})  # upsert user_memories
    return _send_um_delete(key)  # xoá user_memories


def _push_json_now(key: str, data: dict[str, Any]) -> bool:
    """Perform one synchronous upsert with retries; caller chooses threading.
    (Giữ chữ ký cũ; hàm này KHÔNG tự xếp hàng — việc xếp hàng do _deliver lo.)"""
    ok, _retryable = _send_kv_upsert(key, data)  # gửi 1 lần
    return ok  # chỉ trả thành/bại


# =====================================================================
# PENDING SYNC QUEUE + CHỐNG GHI ĐÈ BẢN CŨ
# =====================================================================


def _next_seq() -> int:
    """Cấp số thứ tự tăng dần cho mỗi lần ghi (bản mới có seq lớn hơn)."""
    global _SEQ  # sửa biến toàn cục
    with _QUEUE_LOCK:  # khoá để không trùng seq
        _SEQ += 1  # tăng bộ đếm
        return _SEQ  # trả seq mới


def _lock_for(kind: str, key: str) -> threading.RLock:
    """Khoá gửi riêng cho từng (loại, key) để các lần gửi cùng key luôn tuần tự."""
    name = f"{kind}\x00{key}"  # tên khoá tổng hợp
    with _USER_PUSH_LOCKS_LOCK:  # khoá bảo vệ từ điển
        return _USER_PUSH_LOCKS.setdefault(name, threading.RLock())  # lấy hoặc tạo khoá


def _size_of(key: str, data: dict[str, Any] | None) -> int:
    """Ước tính dung lượng 1 mục hàng đợi (byte)."""
    size = len(key.encode("utf-8"))  # dung lượng của key
    if data is not None:  # có dữ liệu
        size += len(json.dumps(data, ensure_ascii=False).encode("utf-8"))  # cộng dung lượng JSON
    return size  # trả tổng


def _queue_discard(ident: tuple[str, str], upto_seq: int) -> None:
    """Xoá mục hàng đợi nếu nó không mới hơn upto_seq (đã có bản mới/bằng được xác nhận)."""
    global _PENDING_BYTES  # sửa biến toàn cục
    with _QUEUE_LOCK:  # khoá hàng đợi
        entry = _PENDING.get(ident)  # mục hiện có
        if entry is not None and entry["seq"] <= upto_seq:  # mục cũ hơn hoặc bằng
            _PENDING.pop(ident, None)  # gỡ khỏi hàng đợi
            _PENDING_BYTES = max(0, _PENDING_BYTES - entry["size"])  # trừ dung lượng


def _enforce_capacity(protect: tuple[str, str]) -> None:
    """Giữ hàng đợi trong giới hạn: tràn thì bỏ mục CŨ NHẤT (trừ mục vừa thêm). Gọi khi đang giữ _QUEUE_LOCK."""
    global _PENDING_BYTES  # sửa biến toàn cục
    max_items = _pending_max_items()  # giới hạn số mục
    max_bytes = _pending_max_bytes()  # giới hạn dung lượng
    while len(_PENDING) > max_items or _PENDING_BYTES > max_bytes:  # còn vượt giới hạn
        candidates = [i for i in _PENDING if i != protect]  # các mục có thể bỏ
        if not candidates:  # chỉ còn mục vừa thêm mà vẫn quá lớn
            entry = _PENDING.pop(protect, None)  # bỏ luôn mục đó
            if entry is not None:  # có mục
                _PENDING_BYTES = max(0, _PENDING_BYTES - entry["size"])  # trừ dung lượng
                _STATS["dropped_overflow"] += 1  # đếm mục bị bỏ
                logger.error("[CLOUD_SYNC] Mục '%s' quá lớn so với giới hạn hàng đợi, đã bỏ.", protect[1])
            break  # xong
        oldest = min(candidates, key=lambda i: _PENDING[i]["seq"])  # mục có seq nhỏ nhất
        dropped = _PENDING.pop(oldest)  # bỏ mục cũ nhất
        _PENDING_BYTES = max(0, _PENDING_BYTES - dropped["size"])  # trừ dung lượng
        _STATS["dropped_overflow"] += 1  # đếm mục bị bỏ
        logger.error("[CLOUD_SYNC] Hàng đợi tràn: bỏ mục cũ nhất '%s' (có thể mất dữ liệu chưa đồng bộ).", oldest[1])


def _queue_put(kind: str, key: str, seq: int, op: str, data: dict[str, Any] | None) -> None:
    """Xếp 1 thao tác tồn đọng vào hàng đợi, chỉ giữ bản MỚI NHẤT theo (loại, key)."""
    global _PENDING_BYTES  # sửa biến toàn cục
    ident = (kind, key)  # định danh mục
    try:  # tính dung lượng
        size = _size_of(key, data)  # ước tính byte
    except Exception:
        logger.warning("[CLOUD_SYNC] Không xếp hàng được '%s' (dữ liệu không phải JSON).", key)
        return  # bỏ qua
    with _QUEUE_LOCK:  # khoá hàng đợi
        if seq <= _ACKED.get(ident, 0):  # đã có bản mới hơn được xác nhận
            return  # không cần xếp hàng
        old = _PENDING.get(ident)  # mục đang chờ cho cùng key
        if old is not None and old["seq"] >= seq:  # đã có bản mới hơn hoặc bằng
            return  # giữ bản mới, bỏ bản cũ
        if old is not None:  # thay thế bản cũ
            _PENDING_BYTES = max(0, _PENDING_BYTES - old["size"])  # trừ dung lượng bản cũ
        _PENDING[ident] = {  # lưu mục mới
            "seq": seq,  # số thứ tự
            "op": op,  # upsert hoặc delete
            "data": data,  # snapshot (None nếu xoá)
            "size": size,  # dung lượng ước tính
            "queued_at": time.time(),  # lúc xếp hàng
            "attempts": (old["attempts"] if old else 0),  # số lần đã thử lại
            "last_error": None,  # lỗi gần nhất
        }
        _PENDING_BYTES += size  # cộng dung lượng
        _STATS["enqueued"] += 1  # đếm số lần xếp hàng
        _enforce_capacity(protect=ident)  # giữ trong giới hạn
    _ensure_reconciler()  # đảm bảo có luồng nền đẩy lại


def _deliver(kind: str, key: str, seq: int, op: str, data: dict[str, Any] | None) -> tuple[bool, bool]:
    """Gửi 1 thao tác, tuần tự theo key và KHÔNG cho bản cũ ghi đè bản mới.

    Trả về (ok, retryable). Nếu seq <= seq đã được Supabase xác nhận cho key
    này thì coi như xong (đã có bản mới hơn), không gửi."""
    ident = (kind, key)  # định danh mục
    with _lock_for(kind, key):  # tuần tự hoá theo key
        with _QUEUE_LOCK:  # đọc seq đã xác nhận
            acked = _ACKED.get(ident, 0)  # seq mới nhất đã được nhận
        if seq <= acked:  # có bản mới hơn đã lên cloud
            _queue_discard(ident, acked)  # dọn mục cũ trong hàng đợi
            return True, False  # không cần gửi
        ok, retryable = _send(kind, op, key, data)  # gửi thật
        if ok:  # thành công
            with _QUEUE_LOCK:  # cập nhật seq đã xác nhận
                _ACKED[ident] = max(_ACKED.get(ident, 0), seq)  # ghi nhận
                while len(_ACKED) > _ACKED_MAX:  # tránh phình bộ nhớ
                    _ACKED.pop(next(iter(_ACKED)))  # bỏ mục nhập sớm nhất
            _queue_discard(ident, seq)  # gỡ mục tồn đọng cũ hơn/bằng
        return ok, retryable  # báo kết quả


def _deliver_or_queue(kind: str, key: str, seq: int, op: str, data: dict[str, Any] | None) -> bool:
    """Gửi; nếu lỗi tạm thời thì xếp hàng để reconciler đẩy lại. Trả True nếu đã gửi xong."""
    try:  # không để lỗi lạ làm sập luồng gọi
        ok, retryable = _deliver(kind, key, seq, op, data)  # gửi
    except Exception:
        logger.exception("[CLOUD_SYNC] Lỗi bất ngờ khi gửi key=%s", key)
        ok, retryable = False, True  # coi như lỗi tạm thời
    if not ok and retryable:  # cần thử lại sau
        _queue_put(kind, key, seq, op, data)  # xếp hàng
    return ok  # trả kết quả


def _queue_mark_failed(ident: tuple[str, str], seq: int) -> None:
    """Ghi nhận 1 lần reconciler thử lại thất bại."""
    with _QUEUE_LOCK:  # khoá hàng đợi
        entry = _PENDING.get(ident)  # mục hiện có
        if entry is not None and entry["seq"] == seq:  # đúng bản đang thử
            entry["attempts"] += 1  # tăng số lần thử
            entry["last_error"] = _BREAKER.get("last_error")  # lý do gần nhất


def _queue_drop_permanent(ident: tuple[str, str], seq: int) -> None:
    """Bỏ mục gặp lỗi vĩnh viễn (vd HTTP 4xx) để không chặn hàng đợi mãi."""
    global _PENDING_BYTES  # sửa biến toàn cục
    with _QUEUE_LOCK:  # khoá hàng đợi
        entry = _PENDING.get(ident)  # mục hiện có
        if entry is not None and entry["seq"] == seq:  # đúng bản đang xử lý
            _PENDING.pop(ident, None)  # gỡ khỏi hàng đợi
            _PENDING_BYTES = max(0, _PENDING_BYTES - entry["size"])  # trừ dung lượng
            _STATS["dropped_permanent"] += 1  # đếm
            logger.error("[CLOUD_SYNC] Bỏ mục '%s' khỏi hàng đợi do lỗi vĩnh viễn (không thể đồng bộ).", ident[1])


def _flush_impl(max_items: int, deadline: float | None = None) -> dict[str, Any]:
    """Lõi của flush_pending_sync: đẩy tối đa max_items mục cũ nhất, dừng ở lỗi tạm thời đầu tiên."""
    result: dict[str, Any] = {  # kết quả lượt flush
        "attempted": 0,  # số mục đã thử gửi
        "synced": 0,  # số mục gửi thành công
        "dropped_permanent": 0,  # số mục bỏ vì lỗi vĩnh viễn
        "remaining": 0,  # số mục còn lại trong hàng đợi
        "stopped_reason": None,  # lý do dừng sớm (nếu có)
    }
    try:  # chuẩn hoá max_items
        limit = max(1, int(max_items))  # ít nhất 1
    except (TypeError, ValueError):
        limit = 50  # sai kiểu -> mặc định
    if not is_enabled():  # chưa cấu hình Supabase
        result["stopped_reason"] = "disabled"  # không làm gì
        with _QUEUE_LOCK:  # đếm hàng đợi
            result["remaining"] = len(_PENDING)  # số mục còn lại
        return result  # dừng
    if not _FLUSH_LOCK.acquire(blocking=False):  # đang có lượt flush khác
        result["stopped_reason"] = "busy"  # báo bận
        with _QUEUE_LOCK:  # đếm hàng đợi
            result["remaining"] = len(_PENDING)  # số mục còn lại
        return result  # dừng
    try:  # luôn nhả khoá ở finally
        with _QUEUE_LOCK:  # lấy danh sách mục cũ nhất
            items = sorted(_PENDING.items(), key=lambda kv: kv[1]["seq"])[:limit]  # theo seq tăng dần
            items = [(ident, dict(entry)) for ident, entry in items]  # sao chép để dùng ngoài khoá
        for ident, entry in items:  # duyệt từng mục
            if deadline is not None and time.monotonic() >= deadline:  # hết thời gian cho phép
                result["stopped_reason"] = "deadline"  # báo hết giờ
                break  # dừng
            if _breaker_blocking():  # mạch đang mở, chưa hết cooldown
                result["stopped_reason"] = "circuit_open"  # báo mạch mở
                break  # dừng, khỏi gõ cửa vô ích
            kind, key = ident  # tách định danh
            result["attempted"] += 1  # đếm lượt thử
            try:  # gửi mục này
                ok, retryable = _deliver(kind, key, entry["seq"], entry["op"], entry["data"])  # gửi (có chống ghi đè cũ)
            except Exception:
                logger.exception("[CLOUD_SYNC] Lỗi bất ngờ khi flush key=%s", key)
                ok, retryable = False, True  # coi như lỗi tạm thời
            if ok:  # thành công
                result["synced"] += 1  # đếm thành công
                with _QUEUE_LOCK:  # cập nhật thống kê
                    _STATS["synced_from_queue"] += 1  # tổng đã đồng bộ từ hàng đợi
            elif not retryable:  # lỗi vĩnh viễn
                _queue_drop_permanent(ident, entry["seq"])  # bỏ mục
                result["dropped_permanent"] += 1  # đếm
            else:  # lỗi tạm thời -> Supabase có vẻ vẫn chưa ổn
                _queue_mark_failed(ident, entry["seq"])  # ghi nhận thử thất bại
                result["stopped_reason"] = "still_failing"  # báo vẫn lỗi
                break  # dừng lượt này, chờ lượt sau
    finally:  # luôn chạy
        _FLUSH_LOCK.release()  # nhả khoá flush
    with _QUEUE_LOCK:  # tổng kết
        result["remaining"] = len(_PENDING)  # số mục còn lại
        _STATS["last_flush_at"] = time.time()  # lúc flush
        _STATS["last_flush"] = dict(result)  # lưu kết quả
    return result  # trả kết quả


def flush_pending_sync(max_items: int = 50) -> dict[str, Any]:
    """Đẩy ngay tối đa `max_items` mục tồn đọng (cũ nhất trước) lên Supabase.

    Dành cho admin và bộ test. An toàn khi gọi bất cứ lúc nào, không raise.
    Trả về dict: attempted, synced, dropped_permanent, remaining,
    stopped_reason (None | disabled | busy | circuit_open | still_failing |
    deadline). Khi mạch đang mở và chưa hết 15s, hàm trả về ngay với
    stopped_reason="circuit_open" thay vì treo."""
    try:  # không để lỗi lạ lọt ra ngoài
        return _flush_impl(max_items)  # chạy lõi flush
    except Exception:
        logger.exception("[CLOUD_SYNC] flush_pending_sync lỗi bất ngờ.")
        return {"attempted": 0, "synced": 0, "dropped_permanent": 0,
                "remaining": len(_PENDING), "stopped_reason": "error"}  # báo lỗi an toàn


def _reconciler_loop() -> None:
    """Luồng nền: định kỳ đẩy dữ liệu tồn đọng lên Supabase khi kết nối phục hồi."""
    while True:  # chạy mãi (luồng daemon)
        _WAKE.wait(_reconcile_interval())  # ngủ tới chu kỳ sau hoặc khi được đánh thức
        _WAKE.clear()  # xoá cờ đánh thức
        try:  # không để luồng chết vì lỗi lạ
            with _QUEUE_LOCK:  # kiểm tra hàng đợi
                has_work = bool(_PENDING)  # còn việc không
            if has_work and is_enabled():  # có việc và đã cấu hình
                _flush_impl(_FLUSH_BATCH)  # đẩy 1 lượt
        except Exception:
            logger.exception("[CLOUD_SYNC] Reconciler gặp lỗi bất ngờ (sẽ thử lại lượt sau).")


def _ensure_reconciler() -> None:
    """Tạo luồng reconciler nếu chưa có (tạo lười — chỉ khi thật sự có hàng đợi)."""
    global _RECONCILER_THREAD  # sửa biến toàn cục
    with _RECONCILER_LOCK:  # tránh tạo trùng
        thread = _RECONCILER_THREAD  # luồng hiện tại
        if thread is not None and thread.is_alive():  # đã chạy
            return  # không làm gì
        try:  # tạo luồng mới
            thread = threading.Thread(
                target=_reconciler_loop,  # hàm chạy nền
                daemon=True,  # không cản việc tắt app
                name="cloud_sync-reconciler",  # tên luồng
            )
            thread.start()  # chạy
            _RECONCILER_THREAD = thread  # nhớ luồng
        except Exception:
            logger.exception("[CLOUD_SYNC] Không tạo được luồng reconciler.")


def sync_status() -> dict[str, Any]:
    """Ảnh chụp tình trạng đồng bộ cho trang admin / bộ test. Không chứa
    SUPABASE_KEY hay nội dung dữ liệu, chỉ có số liệu và trạng thái."""
    now_m = time.monotonic()  # thời gian monotonic hiện tại
    with _BREAKER_LOCK:  # đọc trạng thái mạch
        breaker = dict(_BREAKER)  # sao chép
    if breaker["open_until"] <= 0.0:  # mạch đóng
        state = "closed"  # bình thường
    elif breaker["probing"] or now_m >= breaker["open_until"]:  # hết cooldown
        state = "half_open"  # đang chờ/thăm dò
    else:  # còn trong cooldown
        state = "open"  # suy giảm
    retry_in = max(0.0, breaker["open_until"] - now_m) if state == "open" else 0.0  # còn bao lâu thì thử lại
    with _QUEUE_LOCK:  # đọc hàng đợi
        items = len(_PENDING)  # số mục
        size = _PENDING_BYTES  # dung lượng
        oldest = min((e["queued_at"] for e in _PENDING.values()), default=None)  # mục cũ nhất
        by_kind = {  # số mục theo bảng
            "kv": sum(1 for (k, _key) in _PENDING if k == _KIND_KV),  # bảng han_kv_store
            "user_memories": sum(1 for (k, _key) in _PENDING if k == _KIND_UM),  # bảng user_memories
        }
        stats = dict(_STATS)  # sao chép thống kê
    thread = _RECONCILER_THREAD  # luồng reconciler
    return {
        "enabled": is_enabled(),  # đã cấu hình Supabase chưa
        "degraded": state != "closed" or items > 0,  # đang suy giảm hoặc còn tồn đọng
        "circuit": {  # trạng thái mạch
            "state": state,  # closed | open | half_open
            "consecutive_failures": breaker["failures"],  # số lỗi liên tiếp
            "retry_in_seconds": round(retry_in, 1),  # còn bao lâu thì thử lại
            "opened_count": breaker["opened_count"],  # số lần đã mở
            "last_error": breaker["last_error"],  # lỗi gần nhất
            "last_failure_at": breaker["last_failure_at"],  # epoch lỗi gần nhất
            "last_success_at": breaker["last_success_at"],  # epoch thành công gần nhất
        },
        "pending": {  # hàng đợi tồn đọng
            "items": items,  # số mục
            "bytes": size,  # dung lượng ước tính
            "max_items": _pending_max_items(),  # giới hạn số mục
            "max_bytes": _pending_max_bytes(),  # giới hạn dung lượng
            "by_kind": by_kind,  # chia theo bảng
            "oldest_age_seconds": (round(time.time() - oldest, 1) if oldest else None),  # tuổi mục cũ nhất
            "enqueued_total": stats["enqueued"],  # tổng lần xếp hàng
            "synced_from_queue": stats["synced_from_queue"],  # tổng đã đẩy từ hàng đợi
            "dropped_overflow": stats["dropped_overflow"],  # số mục bỏ do tràn
            "dropped_permanent": stats["dropped_permanent"],  # số mục bỏ do lỗi vĩnh viễn
        },
        "reconciler": {  # luồng nền
            "alive": bool(thread is not None and thread.is_alive()),  # còn sống không
            "last_flush_at": stats["last_flush_at"],  # epoch lần flush gần nhất
            "last_flush": stats["last_flush"],  # kết quả lần flush gần nhất
        },
        "config": {  # cấu hình đang áp dụng
            "timeout_seconds": _timeout_seconds(),  # timeout mỗi lần thử
            "retries": max(1, int(_RETRIES)),  # số lần thử
            "deadline_seconds": _deadline_seconds(),  # ngân sách thời gian 1 request
            "breaker_threshold": _breaker_threshold(),  # ngưỡng mở mạch
            "breaker_cooldown_seconds": _breaker_cooldown(),  # thời gian nghỉ
        },
        "rpo_note": (  # nhắc giới hạn RPO
            "Hàng đợi chỉ nằm trong RAM: mất nếu Render Free ngủ/restart/deploy "
            "khi còn dữ liệu chưa đẩy."
        ),
    }


def _flush_on_exit() -> None:
    """Hook atexit: khi tắt êm, cố đẩy nốt hàng đợi tối đa vài giây (best-effort)."""
    try:  # không để lỗi làm hỏng việc tắt app
        with _QUEUE_LOCK:  # còn gì tồn đọng không
            has_work = bool(_PENDING)  # kiểm tra
        if not has_work or not is_enabled() or _breaker_blocking():  # không cần/không thể
            return  # bỏ qua
        _flush_impl(_pending_max_items(), deadline=time.monotonic() + _EXIT_FLUSH_SECONDS)  # đẩy có giới hạn thời gian
    except Exception:
        pass  # lúc tắt máy: im lặng bỏ qua


atexit.register(_flush_on_exit)  # đăng ký hook khi tiến trình thoát êm


# =====================================================================
# API CÔNG KHAI GHI DỮ LIỆU
# =====================================================================


def _drain_background_push(key: str) -> None:
    """Gửi snapshot tuần tự; nếu có nhiều thay đổi nhanh, chỉ giữ bản mới nhất.

    Tồn tại một thread tại một thời điểm cho mỗi key. Nếu một bản đang đẩy lên
    Supabase, bản đến sau phải được gửi SAU bản đó, không được đẩy song song.
    Gửi lỗi tạm thời -> xếp vào Pending Sync Queue thay vì mất.
    """
    while True:  # lặp tới khi hết snapshot chờ
        with _BACKGROUND_PUSH_LOCK:  # khoá worker nền
            item = _BACKGROUND_PUSH_PENDING.pop(key, None)  # lấy snapshot mới nhất
            if item is None:  # hết việc
                _BACKGROUND_PUSH_ACTIVE.discard(key)  # worker kết thúc
                return  # thoát
        try:  # gửi snapshot
            _deliver_or_queue(_KIND_KV, key, item["seq"], "upsert", item["data"])  # gửi hoặc xếp hàng
        except Exception:
            logger.exception("[CLOUD_SYNC] Lỗi bất ngờ trong worker push_json key=%s", key)


def push_json(key: str, data: dict[str, Any]) -> None:
    """Sao lưu JSON không chặn request; không cho bản cũ ghi đè bản mới.

    Khi server bị tắt đột ngột, việc chạy nền vẫn có thể chưa xong: với dữ liệu
    cần cam kết chắc chắn (Garden/account giao dịch), dùng push_user_json đồng bộ
    hoặc DB transaction thay vì xem đây là lưu thành công tức thì.
    Nếu Supabase lỗi tạm thời, snapshot được giữ trong Pending Sync Queue (RAM)
    và tự đẩy lại khi phục hồi (xem giới hạn RPO ở docstring đầu file).
    """
    if not is_enabled():  # chưa cấu hình
        return  # bỏ qua
    try:  # tạo snapshot sâu
        # Snapshot sâu trước khi rời thread request: dict(data) trước đây chỉ
        # copy tầng trên và có thể bị thay đổi các dict/list con lúc đang gửi.
        snapshot = json.loads(json.dumps(data, ensure_ascii=False))  # sao chép sâu qua JSON
    except (TypeError, ValueError):
        logger.warning("[CLOUD_SYNC] push_json rejected non-JSON input key=%s", key)
        return  # bỏ qua dữ liệu không hợp lệ
    seq = _next_seq()  # số thứ tự của lần ghi này
    with _BACKGROUND_PUSH_LOCK:  # khoá worker nền
        _BACKGROUND_PUSH_PENDING[key] = {"seq": seq, "data": snapshot}  # chỉ giữ bản mới nhất
        if key in _BACKGROUND_PUSH_ACTIVE:  # đã có worker
            return  # worker sẽ tự lấy bản mới
        _BACKGROUND_PUSH_ACTIVE.add(key)  # đánh dấu worker đang chạy
    try:  # tạo worker
        threading.Thread(
            target=_drain_background_push,  # hàm worker
            args=(key,),  # tham số
            daemon=True,  # không cản việc tắt app
            name=f"cloud_sync-push-{key}",  # tên luồng
        ).start()
    except Exception:
        with _BACKGROUND_PUSH_LOCK:  # khoá worker nền
            _BACKGROUND_PUSH_ACTIVE.discard(key)  # gỡ cờ
        logger.exception("[CLOUD_SYNC] Không tạo được worker push_json key=%s", key)


def _user_kv_key(user_id: str, namespace: str) -> str:
    """Return a stable, non-identifying han_kv_store key for an account scope.

    The custom account system does not expose a Supabase Auth UUID, so callers
    pass the server-derived account principal. Only its SHA-256 digest is put
    in the shared KV key; the browser never supplies this value.
    """
    principal = str(user_id or "").strip()  # định danh tài khoản
    scope = str(namespace or "").strip()  # phạm vi dữ liệu
    if not principal or not scope:  # thiếu thông tin
        raise ValueError("user_id and namespace are required")
    digest = hashlib.sha256(principal.encode("utf-8")).hexdigest()  # băm ẩn danh
    safe_scope = _urlquote(scope, safe="")[:80]  # phạm vi đã mã hoá URL
    return f"user:{digest}:{safe_scope}"  # khoá KV ổn định


def pull_user_json(user_id: str, namespace: str) -> dict[str, Any] | None:
    """Read one account-scoped document from the existing han_kv_store."""
    try:  # không để lỗi lọt ra ngoài
        return pull_json(_user_kv_key(user_id, namespace))  # đọc theo khoá người dùng
    except Exception:
        logger.warning("[CLOUD_SYNC] pull_user_json failed for namespace=%s.", namespace, exc_info=True)
        return None  # lỗi -> None


def push_user_json(user_id: str, namespace: str, data: dict[str, Any]) -> bool:
    """Synchronously upsert one account-scoped document in han_kv_store.

    Account data is cloud-first: a configured Supabase write completes before
    the request is treated as saved. Per-document locks and sequence numbers
    prevent an older concurrent snapshot from winning. Returns False when
    cloud is disabled or the write fails; callers can retain their local cache
    and report the state. Khi lỗi TẠM THỜI (mạng/timeout/5xx/mạch hở) hàm vẫn
    trả False NGAY (<= ~5s, hoặc tức thì khi mạch mở) nhưng snapshot được xếp
    vào Pending Sync Queue để tự đẩy lại khi Supabase phục hồi.
    """
    if not is_enabled():  # chưa cấu hình
        return False  # không làm gì
    try:  # chuẩn bị khoá + snapshot
        key = _user_kv_key(user_id, namespace)  # khoá KV
        snapshot = json.loads(json.dumps(data, ensure_ascii=False))  # snapshot sâu
    except Exception:
        logger.warning("[CLOUD_SYNC] push_user_json rejected namespace=%s.", namespace, exc_info=True)
        return False  # dữ liệu không hợp lệ
    seq = _next_seq()  # số thứ tự của lần ghi này
    return _deliver_or_queue(_KIND_KV, key, seq, "upsert", snapshot)  # gửi đồng bộ, lỗi tạm thì xếp hàng


def delete_user_json(user_id: str, namespace: str) -> bool:
    """Delete one account-scoped document from han_kv_store.

    Chỉ backend gọi hàm này; user_id được server suy ra từ tài khoản đã
    xác thực. Trả False khi cloud tắt hoặc request thất bại. Xoá thất bại
    do lỗi tạm thời được xếp hàng (dạng "tombstone" mới nhất) để thử lại, và
    một bản ghi chờ ghi cũ của cùng key sẽ không thể "sống lại" sau khi xoá.
    """
    if not is_enabled():  # chưa cấu hình
        return False  # không làm gì
    try:  # tạo khoá
        key = _user_kv_key(user_id, namespace)  # khoá KV (chưa mã hoá URL)
    except Exception:
        logger.warning("[CLOUD_SYNC] delete_user_json rejected namespace=%s.", namespace, exc_info=True)
        return False  # tham số không hợp lệ
    seq = _next_seq()  # số thứ tự của thao tác xoá
    return _deliver_or_queue(_KIND_KV, key, seq, "delete", None)  # xoá, lỗi tạm thì xếp hàng


def delete_user_memory(user_id_hash: str) -> bool:
    """Delete account-scoped memory row from user_memories."""
    if not is_enabled():  # chưa cấu hình
        return False  # không làm gì
    user_id = str(user_id_hash or "").strip()  # id đã làm sạch
    if not user_id:  # rỗng
        return False  # không hợp lệ
    seq = _next_seq()  # số thứ tự của thao tác xoá
    return _deliver_or_queue(_KIND_UM, user_id, seq, "delete", None)  # xoá, lỗi tạm thì xếp hàng


# =====================================================================
# LUỒNG RIÊNG THEO TỪNG NGƯỜI DÙNG (bảng `user_memories` tách biệt)
# =====================================================================
# Cần tạo bảng này trên Supabase trước khi dùng (SQL Editor):
#   create table user_memories (
#     user_id text primary key,
#     payload text not null,
#     updated_at timestamptz default now()
#   );


def _luu_du_lieu_nguoi_dung_now(
    user_id_hash: str, payload_dict: dict[str, Any], seq: int | None = None
) -> None:
    """Phần việc THẬT — chạy trong luồng nền, xem luu_du_lieu_nguoi_dung()."""
    if seq is None:  # gọi trực tiếp không kèm seq
        seq = _next_seq()  # tự cấp seq mới
    _deliver_or_queue(_KIND_UM, user_id_hash, seq, "upsert", payload_dict)  # gửi, lỗi tạm thì xếp hàng


def luu_du_lieu_nguoi_dung(user_id_hash: str, payload_dict: dict[str, Any]) -> None:
    """Mã hoá + lưu (upsert) dữ liệu của một người dùng cụ thể vào bảng
    `user_memories`, khoá theo `user_id_hash` (nên là 1 chuỗi hash, không
    phải username thật — giữ đúng tinh thần ẩn danh hoá).

    KHÔNG CHẶN — chạy nền giống push_json(). Mỗi lần gọi có seq riêng nên
    bản cũ không ghi đè bản mới; lỗi tạm thời được xếp hàng đồng bộ lại."""
    if not is_enabled():  # chưa cấu hình
        return  # không làm gì
    try:  # snapshot sâu
        payload_copy = json.loads(json.dumps(payload_dict, ensure_ascii=False))  # sao chép sâu
    except (TypeError, ValueError):
        logger.warning("[CLOUD_SYNC] luu_du_lieu_nguoi_dung('%s') bỏ qua: dữ liệu không phải JSON.", user_id_hash)
        return  # bỏ qua dữ liệu không hợp lệ
    seq = _next_seq()  # số thứ tự của lần ghi này (cấp ngay lúc gọi để giữ đúng thứ tự)
    threading.Thread(  # giao việc cho luồng nền
        target=_luu_du_lieu_nguoi_dung_now,  # hàm làm việc thật
        args=(user_id_hash, payload_copy, seq),  # tham số
        daemon=True,  # không cản việc tắt app
        name=f"cloud_sync-user-push-{user_id_hash}",  # tên luồng
    ).start()


def tai_du_lieu_nguoi_dung(user_id_hash: str) -> dict[str, Any]:
    """Tải + giải mã dữ liệu của một người dùng cụ thể từ bảng
    `user_memories`. Luôn trả về {} nếu chưa có dữ liệu, chưa cấu hình,
    hoặc giải mã thất bại — không bao giờ raise ra ngoài."""
    if not is_enabled():  # chưa cấu hình
        return {}  # không có dữ liệu
    url = f"{_base_url()}/rest/v1/{_USER_TABLE}?user_id=eq.{_urlquote(user_id_hash, safe='')}&select=payload"  # URL truy vấn
    req = urllib.request.Request(url, headers=_headers(), method="GET")  # tạo request
    outcome = _request_with_retry(req)  # gửi (qua mạch + timeout ngắn)
    if outcome is None:  # lỗi mạng hoặc mạch đang mở
        logger.warning(
            "[CLOUD_SYNC] tai_du_lieu_nguoi_dung('%s') thất bại (mạng hoặc mạch hở).",
            user_id_hash,
        )
        return {}  # suy giảm: trả rỗng
    status, body = outcome  # tách kết quả
    if not (200 <= status < 300):  # HTTP không thành công
        return {}  # trả rỗng
    try:  # phân tích JSON
        rows = json.loads(body.decode("utf-8") or "[]")  # đọc danh sách dòng
    except Exception:
        return {}  # phản hồi hỏng
    if not (isinstance(rows, list) and rows):  # không có dòng nào
        return {}  # trả rỗng
    payload_str = rows[0].get("payload") or ""  # lấy cột payload
    if not payload_str:  # payload rỗng
        return {}  # trả rỗng
    if ma_hoa_du_lieu is not None and ma_hoa_du_lieu.is_enabled():  # có bật mã hoá
        return ma_hoa_du_lieu.giai_ma_dict(payload_str)  # giải mã rồi trả về
    try:  # không mã hoá: đọc JSON thường
        parsed = json.loads(payload_str)  # phân tích
        return parsed if isinstance(parsed, dict) else {}  # chỉ nhận dict
    except Exception:
        return {}  # JSON hỏng