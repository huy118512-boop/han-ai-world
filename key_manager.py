# Nạp `from __future__ import annotations` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
from __future__ import annotations

# Nạp `import asyncio` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import asyncio
# Nạp `import inspect` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import inspect
# Nạp `import logging` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import logging
# Nạp `import os` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import os
# Nạp `import random` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import random
# Nạp `import re` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import re
# Nạp `import time` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
import time
# Nạp `from dataclasses import dataclass` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
from dataclasses import dataclass
# Nạp `from typing import Any, AsyncIterator, Awaitable, Callable, Sequence` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
from typing import Any, AsyncIterator, Awaitable, Callable, Sequence

# Nạp `from groq import AsyncGroq` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
from groq import AsyncGroq

# Bao thao tác có thể phát sinh lỗi; các nhánh `except/finally` xử lý và dọn tài nguyên.
try:
    # Nạp `from groq import APIConnectionError, APITimeoutError, APIStatusError, RateLimitError` để dùng chức năng tương ứng; không chứa dữ liệu người dùng.
    from groq import APIConnectionError, APITimeoutError, APIStatusError, RateLimitError
except ImportError:  # pragma: no cover - compatibility with older SDKs
    # Gán tuple rỗng khi SDK cũ thiếu các lớp ngoại lệ này.
    APIConnectionError = APITimeoutError = APIStatusError = RateLimitError = ()

# Khởi tạo/cập nhật `logger`; giá trị này được dùng ở các bước xử lý phía sau.
logger = logging.getLogger("gia_han.groq_key_manager")

try:  # Nối với bộ điều hành để ghi lại "key số mấy" cho nhật ký mô hình của Admin.
    from dieu_hanh_ai import DIEU_HANH as _DIEU_HANH  # Singleton đo vận hành.
except Exception:  # Chạy độc lập (ví dụ khi test) thì không có.
    _DIEU_HANH = None  # Bỏ qua việc ghi số key.


def _ghi_so_key(index: int) -> None:  # Ghi số thứ tự key (bắt đầu từ 1) cho lượt gọi hiện tại.
    if _DIEU_HANH is not None:  # Chỉ khi có bộ điều hành.
        _DIEU_HANH.key_so.set(index + 1)  # Đổi chỉ số 0-based thành số thứ tự 1-based.


# Khởi tạo/cập nhật `FALLBACK_RESPONSE`; giá trị này được dùng ở các bước xử lý phía sau.
FALLBACK_RESPONSE = (
    "Hân đang nạp lại chút năng lượng nè, "
    "chờ Hân xíu rồi nhắn tiếp nha!"
)

# Chính sách HA mới: nạp tối đa 64 key Groq độc lập (dự kiến 19 tài khoản) và xoay vòng khi một key lỗi.
MAX_KEYS = 64
DEFAULT_KEY_COUNT = MAX_KEYS  # tên cũ, giữ lại để module khác import vẫn chạy

# Key bị 429 mà Groq không báo Retry-After -> nghỉ chừng này giây.
DEFAULT_429_COOLDOWN_SECONDS = 20
# Key gặp lỗi tạm thời (timeout, mất kết nối, 5xx) -> nghỉ ngắn để request sau không dội lại ngay.
DEFAULT_ERROR_COOLDOWN_SECONDS = 5
# Key bị từ chối (401/403: sai key, bị khoá, tài khoản không có quyền) -> nghỉ lâu.
INVALID_KEY_COOLDOWN_SECONDS = 600
# Chặn Retry-After quá lớn (tránh khoá key cả ngày vì một con số bất thường).
MAX_RETRY_AFTER_SECONDS = 6 * 3600
# Tổng thời gian tối đa dành cho một request Groq trước khi chuyển sang phương án dự phòng (Gemini/local).
DEFAULT_RETRY_BUDGET_SECONDS = 9.0

# Khởi tạo/cập nhật `RETRYABLE_STATUS_CODES`; giá trị này được dùng ở các bước xử lý phía sau.
RETRYABLE_STATUS_CODES = frozenset({408, 429, 500, 502, 503, 504})
# Khởi tạo/cập nhật `KEY_REJECTED_STATUS_CODES`; giá trị này được dùng ở các bước xử lý phía sau.
KEY_REJECTED_STATUS_CODES = frozenset({401, 403})


# Lớp `GroqAllKeysExhausted` dùng để Raised only by execute_stream(); các phương thức bên dưới thuộc lớp này.
class GroqAllKeysExhausted(RuntimeError):
    """
    Raised only by execute_stream() when the primary key fails before any
    chunk has been streamed back to the caller, or no key is configured.
    """


# Lớp `GroqKeyState` dùng để gom trạng thái và hành vi liên quan; các phương thức bên dưới thuộc lớp này.
@dataclass(slots=True)
# Cấu trúc trạng thái của tài khoản Groq chính: client, cooldown và bộ đếm vận hành.
class GroqKeyState:
    # Khai báo và khởi tạo `key` trong `GroqKeyState`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    key: str
    # Khai báo và khởi tạo `client` trong `GroqKeyState`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    client: AsyncGroq
    # Khai báo và khởi tạo `cooldown_until` trong `GroqKeyState`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    cooldown_until: float = 0.0
    # Khai báo và khởi tạo `total_uses` trong `GroqKeyState`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    total_uses: int = 0
    # Khai báo và khởi tạo `total_429` trong `GroqKeyState`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    total_429: int = 0
    # Khai báo và khởi tạo `total_errors` trong `GroqKeyState`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    total_errors: int = 0
    # Khai báo và khởi tạo `total_rejected` trong `GroqKeyState`; kiểu dữ liệu giúp kiểm soát cấu trúc giá trị.
    total_rejected: int = 0

    # Hàm `is_available` dùng để thực hiện nhiệm vụ chuyên biệt trong `GroqKeyState`; giữ đúng contract đầu vào/đầu ra của module.
    @property
    # Kiểm tra tài khoản đã hết thời gian cooldown riêng hay chưa.
    def is_available(self) -> bool:
        # Trả `time.monotonic() >= self.cooldown_until` về cho nơi gọi trong `is_available`.
        return time.monotonic() >= self.cooldown_until


# Hàm `mask_key` dùng để thực hiện nhiệm vụ chuyên biệt; giữ đúng contract đầu vào/đầu ra của module.
def mask_key(key: str, visible_suffix: int = 4) -> str:
    # Rẽ nhánh khi `not key` trong `mask_key`; các nhánh dưới xử lý từng trường hợp.
    if not key:
        # Trả `'(empty)'` về cho nơi gọi trong `mask_key`.
        return "(empty)"
    # Khởi tạo/cập nhật `suffix` trong `mask_key`; giá trị này được dùng ở các bước xử lý phía sau.
    suffix = max(0, int(visible_suffix))
    # Rẽ nhánh khi `suffix == 0 or len(key) <= suffix` trong `mask_key`; các nhánh dưới xử lý từng trường hợp.
    if suffix == 0 or len(key) <= suffix:
        # Trả `'****'` về cho nơi gọi trong `mask_key`.
        return "****"
    # Trả `f'****{key[-suffix:]}'` về cho nơi gọi trong `mask_key`.
    return f"****{key[-suffix:]}"


# Lớp `GroqKeyManager` quản lý nhiều API key Groq độc lập, xoay vòng khi một key lỗi và cooldown riêng từng tài khoản.
class GroqKeyManager:
    """
    Multi-credential async Groq manager (MAX_KEYS = 64).
    A key that hits 429/401/403/timeout/connection/5xx is put on its own cooldown
    (per account or per (account, model)); the request jumps to the next healthy
    key within the retry budget, and only when all keys fail does the caller's
    fallback path (Gemini / local fallback) take over.
    """

    # Hàm `__init__` khởi tạo manager với nhiều key Groq độc lập; chữ ký giữ nguyên để tương thích mọi nơi gọi.
    def __init__(
        self,
        api_keys: Sequence[str] | None = None,
        cooldown_seconds: float = DEFAULT_429_COOLDOWN_SECONDS,
        timeout_seconds: float = 9.0,
        max_retries: int = 0,
        max_keys: int = MAX_KEYS,
        retry_budget_seconds: float = DEFAULT_RETRY_BUDGET_SECONDS,
        error_cooldown_seconds: float = DEFAULT_ERROR_COOLDOWN_SECONDS,
        rotate_on_429: bool | None = None,
    ) -> None:
        # Giới hạn số key nạp vào trong khoảng 1..MAX_KEYS (tối đa 64).
        key_limit = max(1, min(int(max_keys), MAX_KEYS))
        # Làm sạch danh sách (bỏ rỗng, loại trùng) rồi cắt theo giới hạn.
        cleaned = self._clean_keys(api_keys or [])[:key_limit]
        # Khởi tạo/cập nhật `self.cooldown_seconds` trong `__init__`.
        self.cooldown_seconds = max(0.0, float(cooldown_seconds))
        # Khởi tạo/cập nhật `self.error_cooldown_seconds` trong `__init__`.
        self.error_cooldown_seconds = max(0.0, float(error_cooldown_seconds))
        # Khởi tạo/cập nhật `self.retry_budget_seconds` trong `__init__`.
        self.retry_budget_seconds = max(0.1, float(retry_budget_seconds))
        # Khởi tạo/cập nhật `self.timeout_seconds` trong `__init__`.
        self.timeout_seconds = max(0.1, float(timeout_seconds))
        # Khởi tạo/cập nhật `self.max_retries` trong `__init__`.
        self.max_retries = max(0, int(max_retries))
        # Bật/tắt xoay key khi gặp 429 theo biến môi trường GROQ_ROTATE_ON_429 (mặc định bật); tham số rotate_on_429 giữ lại chỉ để tương thích chữ ký.
        self.rotate_on_429 = os.getenv("GROQ_ROTATE_ON_429", "1").strip().lower() in {"1", "true", "yes", "on"}
        # Chỉ dùng cho cooldown chung ở chế độ cũ (tắt xoay key).
        self._shared_rate_limit_until = 0.0
        # Cooldown riêng theo từng model (chế độ cũ).
        self._model_rate_limit_until: dict[str, float] = {}
        # Bảng cooldown quota theo cặp (tài khoản, model).
        self._account_model_rate_until: dict[tuple[int, str], float] = {}
        # Bảng cooldown toàn tài khoản (429 không rõ phạm vi, 403 cấp tổ chức).
        self._account_wide_until: dict[int, float] = {}
        # Cooldown quyền tổ chức dùng chung (chế độ cũ).
        self._organization_permission_until = 0.0
        # Cooldown quyền theo từng model (chế độ cũ).
        self._model_permission_until: dict[str, float] = {}
        # Bảng cooldown quyền theo cặp (tài khoản, model).
        self._account_model_permission_until: dict[tuple[int, str], float] = {}
        # Khoá bất đồng bộ bảo vệ trạng thái cooldown.
        self._lock = asyncio.Lock()
        # Bắt đầu vòng xoay từ key ngẫu nhiên để 80 người dùng không dồn vào cùng một key; rỗng thì dùng 0.
        self._next_index = random.randrange(len(cleaned)) if cleaned else 0
        # Khai báo và khởi tạo `self.keys` với mỗi key độc lập một GroqKeyState.
        self.keys: list[GroqKeyState] = [
            GroqKeyState(
                key=key,
                client=AsyncGroq(
                    api_key=key,
                    timeout=self.timeout_seconds,
                    max_retries=self.max_retries,
                ),
            )
            for key in cleaned
        ]

        # Ghi log số lượng key đã nạp, không ghi giá trị key.
        logger.info(
            "GroqKeyManager initialized with %d independent key(s) (rotate_on_429=%s).",
            len(self.keys), self.rotate_on_429,
        )

    # Hàm `_clean_keys` chuẩn hóa danh sách API key, bỏ chuỗi rỗng và loại trùng.
    @staticmethod
    # Chuẩn hóa danh sách API key, bỏ chuỗi rỗng và loại credential trùng.
    def _clean_keys(api_keys: Sequence[str]) -> list[str]:
        # Tập hợp kiểm tra trùng lặp.
        seen: set[str] = set()
        # Danh sách kết quả sau làm sạch.
        cleaned: list[str] = []
        # Duyệt từng phần tử trong danh sách đầu vào.
        for value in api_keys:
            # Bỏ qua phần tử không phải chuỗi.
            if not isinstance(value, str):
                # Chuyển sang phần tử kế tiếp.
                continue
            # Cắt khoảng trắng thừa hai đầu.
            key = value.strip()
            # Bỏ qua chuỗi rỗng hoặc key đã gặp.
            if not key or key in seen:
                # Chuyển sang phần tử kế tiếp.
                continue
            # Đánh dấu key đã gặp.
            seen.add(key)
            # Thêm key hợp lệ vào kết quả.
            cleaned.append(key)
        # Trả danh sách key sạch.
        return cleaned

    # Hàm `keys_from_env` nạp toàn bộ key Groq độc lập: GROQ_API_KEY_1..64, rồi GROQ_API_KEYS, rồi GROQ_API_KEY.
    @classmethod
    # Đọc đủ các key Groq từ môi trường theo thứ tự ưu tiên, loại trùng và chuỗi rỗng.
    def keys_from_env(cls, max_keys: int = MAX_KEYS) -> list[str]:
        """Nạp key Groq: GROQ_API_KEY_1..64 (theo số), GROQ_API_KEYS (danh sách), GROQ_API_KEY (cũ)."""
        # Danh sách thô gom từ mọi nguồn theo đúng thứ tự ưu tiên.
        raw: list[str] = []
        # Duyệt số 1..MAX_KEYS theo thứ tự số tăng dần (không phải thứ tự chữ cái).
        for number in range(1, MAX_KEYS + 1):
            # Đọc GROQ_API_KEY_<số>; biến không tồn tại thì là chuỗi rỗng.
            raw.append(os.getenv(f"GROQ_API_KEY_{number}", ""))
        # Thêm các key trong GROQ_API_KEYS, tách theo dấu phẩy, chấm phẩy hoặc xuống dòng.
        raw.extend(re.split(r"[,;\s]+", os.getenv("GROQ_API_KEYS", "") or ""))
        # Cuối cùng thêm biến cũ GROQ_API_KEY để tương thích .env đời đầu.
        raw.append(os.getenv("GROQ_API_KEY", ""))
        # Bỏ khoảng trắng và dấu nháy thừa dính khi copy vào .env.
        stripped = [item.strip().strip('"').strip("'").strip() for item in raw]
        # Giới hạn số key trong khoảng 1..MAX_KEYS.
        limit = max(1, min(int(max_keys), MAX_KEYS))
        # Loại chuỗi rỗng và key trùng rồi cắt theo giới hạn.
        return cls._clean_keys(stripped)[:limit]

    # Hàm `from_env` tạo manager trực tiếp từ biến môi trường.
    @classmethod
    # Tạo manager trực tiếp từ cấu hình môi trường với toàn bộ key độc lập.
    def from_env(cls, max_keys: int = MAX_KEYS, **kwargs: Any) -> "GroqKeyManager":
        # Trả về đối tượng GroqKeyManager đã khởi tạo.
        return cls(cls.keys_from_env(max_keys), max_keys=max_keys, **kwargs)

    # Hàm đồng bộ `_account_blocked` cho biết một tài khoản (hoặc cặp tài khoản-model) có đang cooldown riêng không.
    def _account_blocked(self, index: int, quota_model: str | None, now: float) -> bool:
        # Tài khoản đang cooldown toàn tài khoản thì bị chặn với mọi model.
        if now < self._account_wide_until.get(index, 0.0):
            # Báo đang bị chặn.
            return True
        # Nếu biết model thì kiểm tra cooldown riêng của cặp (tài khoản, model).
        if quota_model:
            # Tạo khóa cặp (index, model).
            pair = (index, quota_model)
            # Lấy mốc cooldown xa nhất giữa quota và quyền của cặp này.
            pair_until = max(self._account_model_rate_until.get(pair, 0.0), self._account_model_permission_until.get(pair, 0.0))
            # Cặp còn cooldown thì bị chặn.
            if now < pair_until:
                # Báo đang bị chặn.
                return True
        # Không bị chặn.
        return False

    # Hàm async `_next_available_index` chọn key Groq khỏe kế tiếp, bắt đầu từ con trỏ vòng tròn.
    async def _next_available_index(self, attempted: set[int], quota_model: str | None = None) -> int | None:
        # Khóa bất đồng bộ khi đọc trạng thái cooldown.
        async with self._lock:
            # Tổng số key hiện có.
            total = len(self.keys)
            # Không có key nào thì dừng ngay.
            if total == 0:
                # Trả None để caller chuyển fallback.
                return None
            # Lấy mốc thời gian đơn điệu hiện tại.
            now = time.monotonic()
            # Chế độ cũ (tắt xoay key): cooldown chung do 429 hoặc 403 tổ chức thì dừng ngay.
            if not self.rotate_on_429 and (now < self._shared_rate_limit_until or now < self._organization_permission_until):
                # Trả None để chuyển sang Gemini/local fallback.
                return None
            # Chế độ cũ (tắt xoay key): model đang cooldown riêng thì dừng ngay.
            if not self.rotate_on_429 and quota_model and max(self._model_rate_limit_until.get(quota_model, 0.0), self._model_permission_until.get(quota_model, 0.0)) > now:
                # Trả None để chuyển fallback.
                return None

            # Duyệt các key theo vòng tròn để tìm key khỏe.
            for offset in range(total):
                # Tính chỉ số key hiện tại.
                index = (self._next_index + offset) % total
                # Bỏ qua nếu đã thử trong request này hoặc key đang cooldown.
                if index in attempted or not self.keys[index].is_available:
                    # Kiểm tra phần tử tiếp theo.
                    continue
                # Bỏ qua tài khoản đang cooldown riêng (toàn tài khoản hoặc theo model).
                if self._account_blocked(index, quota_model, now):
                    # Kiểm tra phần tử tiếp theo.
                    continue
                # Cập nhật con trỏ vòng để lượt sau bắt đầu từ key kế tiếp.
                self._next_index = (index + 1) % total
                # Trả chỉ số key hợp lệ.
                return index
            # Không còn key nào khả dụng.
            return None

    # Hàm async `_mark_429` ghi nhận lỗi giới hạn quota và đặt cooldown riêng đúng tài khoản.
    async def _mark_429(
        self,
        index: int,
        retry_after: float | None = None,
        *,
        quota_model: str | None = None,
        scope: str = "unknown",
    ) -> None:
        # Khóa bất đồng bộ khi cập nhật cooldown.
        async with self._lock:
            # Lấy trạng thái key hiện tại.
            state = self.keys[index]
            # Dùng cooldown mặc định nếu provider không gửi Retry-After.
            if retry_after is None:
                # Gán thời gian nghỉ mặc định.
                duration = self.cooldown_seconds
            else:
                # Tôn trọng Retry-After nhưng giới hạn trong khoảng an toàn.
                duration = max(1.0, min(float(retry_after) + 0.5, MAX_RETRY_AFTER_SECONDS))
            # Tính mốc thời gian hết cooldown.
            until = time.monotonic() + duration
            # Tăng bộ đếm số lần gặp 429.
            state.total_429 += 1
            # Khi bật xoay key: chỉ cooldown riêng đúng tài khoản, tuyệt đối không khóa các tài khoản khác.
            if self.rotate_on_429:
                # Quota theo model (TPM/RPM/TPD/RPD) thì chỉ khóa cặp (tài khoản, model).
                if scope in {"TPM", "RPM", "TPD", "RPD"} and quota_model:
                    # Tạo khóa cặp (index, model).
                    pair = (index, quota_model)
                    # Ghi mốc hết cooldown cho cặp này, giữ mốc xa hơn nếu đã có.
                    self._account_model_rate_until[pair] = max(self._account_model_rate_until.get(pair, 0.0), until)
                else:
                    # Quota ITPM/OTPM/không rõ thì khóa cả tài khoản đó (vẫn chỉ riêng tài khoản này).
                    self._account_wide_until[index] = max(self._account_wide_until.get(index, 0.0), until)
            # Chế độ cũ (tắt xoay key): giữ cooldown theo model cho cả manager.
            elif scope in {"TPM", "RPM", "TPD", "RPD"} and quota_model:
                # Chỉ cooldown model vừa chạm hạn mức.
                self._model_rate_limit_until[quota_model] = max(self._model_rate_limit_until.get(quota_model, 0.0), until)
            else:
                # Cooldown chung cho ITPM/OTPM/unknown.
                self._shared_rate_limit_until = max(self._shared_rate_limit_until, until)

    # Hàm async `_mark_error` ghi nhận lỗi mạng/5xx tạm thời.
    async def _mark_error(self, index: int) -> None:
        # Khóa bất đồng bộ khi cập nhật lỗi.
        async with self._lock:
            # Lấy trạng thái key hiện tại.
            state = self.keys[index]
            # Tăng bộ đếm lỗi tạm thời.
            state.total_errors += 1
            # Đặt cooldown ngắn nếu được cấu hình.
            if self.error_cooldown_seconds > 0:
                # Cập nhật mốc hết cooldown.
                state.cooldown_until = max(
                    state.cooldown_until,
                    time.monotonic() + self.error_cooldown_seconds,
                )

    # Hàm async `_mark_rejected` ghi nhận lỗi xác thực 401/403 key hỏng.
    async def _mark_rejected(self, index: int) -> None:
        # Khóa bất đồng bộ khi cập nhật trạng thái bị từ chối.
        async with self._lock:
            # Lấy trạng thái key hiện tại.
            state = self.keys[index]
            # Tăng bộ đếm bị từ chối.
            state.total_rejected += 1
            # Đặt cooldown dài cho key lỗi xác thực.
            state.cooldown_until = time.monotonic() + INVALID_KEY_COOLDOWN_SECONDS

    # Hàm async `_mark_used` tăng bộ đếm lượt sử dụng.
    async def _mark_used(self, index: int) -> None:
        # Khóa bất đồng bộ khi tăng bộ đếm.
        async with self._lock:
            # Cộng thêm 1 lượt gọi.
            self.keys[index].total_uses += 1

    # Hàm `_status_code` trích xuất mã HTTP từ exception của SDK.
    @staticmethod
    # Chuẩn hóa HTTP status từ nhiều dạng exception của SDK.
    def _status_code(exc: BaseException) -> int | None:
        # Đọc thuộc tính status_code nếu có.
        value = getattr(exc, "status_code", None)
        # Nếu thiếu status_code thì thử đọc thuộc tính code.
        if value is None:
            # Lấy giá trị từ code.
            value = getattr(exc, "code", None)
        # Trả trực tiếp nếu là số nguyên (trừ bool).
        if isinstance(value, int) and not isinstance(value, bool):
            # Trả mã HTTP dạng int.
            return value
        # Chuyển chuỗi số thành int nếu hợp lệ.
        if isinstance(value, str) and value.isdigit():
            # Trả kết quả ép kiểu int.
            return int(value)
        # Không xác định được mã HTTP.
        return None

    # Hàm `_rate_scope` phân biệt phạm vi quota (ITPM/OTPM/TPM/RPM/TPD/RPD).
    @classmethod
    # Phân biệt TPM/RPM/TPD/RPD và ITPM/OTPM để cooldown đúng phạm vi.
    def _rate_scope(cls, exc: BaseException) -> str:
        # Lấy body lỗi nếu SDK đính kèm.
        body = getattr(exc, "body", None)
        # Ghép thông tin lỗi về chữ thường để đối chiếu từ khóa.
        detail = (str(body) + " " + str(exc)).lower()
        # Kiểm tra giới hạn ITPM.
        if "input tokens per minute" in detail or re.search(r"\bitpm\b", detail):
            # Trả nhãn ITPM.
            return "ITPM"
        # Kiểm tra giới hạn OTPM.
        if "output tokens per minute" in detail or re.search(r"\botpm\b", detail):
            # Trả nhãn OTPM.
            return "OTPM"
        # Kiểm tra giới hạn TPM.
        if "tokens per minute" in detail or "token per minute" in detail or re.search(r"\btpm\b", detail):
            # Trả nhãn TPM.
            return "TPM"
        # Kiểm tra giới hạn RPM.
        if "requests per minute" in detail or re.search(r"\brpm\b", detail):
            # Trả nhãn RPM.
            return "RPM"
        # Kiểm tra giới hạn TPD.
        if "tokens per day" in detail or re.search(r"\btpd\b", detail):
            # Trả nhãn TPD.
            return "TPD"
        # Kiểm tra giới hạn RPD.
        if "requests per day" in detail or re.search(r"\brpd\b", detail):
            # Trả nhãn RPD.
            return "RPD"
        # Không xác định rõ scope.
        return "unknown"

    # Hàm `_is_429` nhận diện lỗi quota kể cả khi gateway trả 413 kèm rate_limit_exceeded.
    @classmethod
    # Nhận diện quota 429 kể cả gateway trả 413 nhưng body vẫn báo rate_limit_exceeded.
    def _is_429(cls, exc: BaseException) -> bool:
        # Kiểm tra đúng lớp RateLimitError của SDK.
        if RateLimitError and isinstance(exc, RateLimitError):
            # Xác nhận là lỗi 429.
            return True
        # Kiểm tra mã trạng thái HTTP 429.
        if cls._status_code(exc) == 429:
            # Xác nhận là lỗi 429.
            return True
        # Một số gateway trả 413 nhưng body vẫn là rate_limit_exceeded/TPM.
        body = getattr(exc, "body", None)
        # Ghép chuỗi lỗi về chữ thường.
        detail = (str(body) + " " + str(exc)).lower()
        # Trả True nếu thấy dấu hiệu rate limit.
        return "rate_limit_exceeded" in detail or cls._rate_scope(exc) != "unknown"

    # Hàm `_is_key_rejected` nhận diện 401 hoặc 403 do sai API key.
    @classmethod
    # Chỉ coi 401 hoặc 403 có dấu hiệu key sai là credential bị từ chối.
    def _is_key_rejected(cls, exc: BaseException) -> bool:
        # Lấy mã HTTP.
        status = cls._status_code(exc)
        # 401 luôn là lỗi xác thực key.
        if status == 401:
            # Trả True cho lỗi 401.
            return True
        # Khác 403 thì không phải lỗi từ chối key.
        if status != 403:
            # Trả False.
            return False
        # 403 có thể là quyền model/tổ chức, nên kiểm tra thêm từ khóa key sai.
        body = getattr(exc, "body", None)
        # Ghép chuỗi lỗi về chữ thường.
        detail = (str(body) + " " + str(exc)).lower()
        # Chỉ trả True nếu thông điệp chỉ rõ key không hợp lệ.
        return any(marker in detail for marker in ("invalid_api_key", "api key invalid", "invalid api key", "incorrect api key", "unauthenticated"))

    # Hàm `_is_retryable` xác định lỗi tạm thời về mạng/5xx/quota.
    @classmethod
    # Xác định lỗi tạm thời để áp dụng cooldown và trả về nhánh dự phòng.
    def _is_retryable(cls, exc: BaseException) -> bool:
        # Lỗi 429 thuộc nhóm cần cooldown.
        if cls._is_429(exc):
            # Trả True.
            return True
        # Lỗi mất kết nối từ SDK.
        if APIConnectionError and isinstance(exc, APIConnectionError):
            # Trả True.
            return True
        # Lỗi timeout từ SDK.
        if APITimeoutError and isinstance(exc, APITimeoutError):
            # Trả True.
            return True
        # Lỗi timeout/kết nối chuẩn của Python.
        if isinstance(exc, (TimeoutError, asyncio.TimeoutError, ConnectionError)):
            # Trả True.
            return True
        # Kiểm tra mã HTTP thuộc nhóm tạm thời (408/429/5xx).
        status = cls._status_code(exc)
        # Mọi mã 5xx (500-599) và các mã trong RETRYABLE_STATUS_CODES đều là lỗi tạm thời để nhảy sang key khác.
        return status is not None and (status in RETRYABLE_STATUS_CODES or 500 <= status <= 599)

    # Hàm `_retry_after` đọc header Retry-After nếu có.
    @staticmethod
    # Đọc Retry-After nếu SDK cung cấp để không thử lại quá sớm.
    def _retry_after(exc: BaseException) -> float | None:
        # Lấy đối tượng response gắn trên lỗi.
        headers = getattr(exc, "response", None)
        # Lấy bảng header từ response.
        headers = getattr(headers, "headers", None)
        # Thiếu header thì trả None.
        if headers is None:
            # Không có thông tin Retry-After.
            return None
        # Đọc giá trị retry-after an toàn.
        try:
            # Lấy chuỗi retry-after.
            raw = headers.get("retry-after")
        except Exception:
            # Lỗi đọc header -> trả None.
            return None
        # Không có header retry-after -> trả None.
        if raw is None:
            # Không có giá trị để ép kiểu.
            return None
        # Ép kiểu sang số thực không âm.
        try:
            # Trả số giây chờ tối thiểu 0.
            return max(0.0, float(raw))
        except (TypeError, ValueError):
            # Giá trị không phải số -> bỏ qua.
            return None

    # Hàm async `_handle_failure` ghi nhận lỗi, cooldown riêng đúng tài khoản và cho biết có nên nhảy sang key khác không.
    async def _handle_failure(
        self,
        exc: BaseException,
        index: int,
        *,
        streaming: bool = False,
        quota_model: str | None = None,
    ) -> bool:
        """Ghi nhận lỗi và đặt cooldown riêng; trả True để caller nhảy ngay sang key Groq khỏe kế tiếp."""
        # Lấy trạng thái key hiện tại.
        state = self.keys[index]
        # Nhãn ngữ cảnh cho log.
        where = "before streaming any content" if streaming else "on this request"

        # Nhánh xử lý lỗi giới hạn quota 429.
        if self._is_429(exc):
            # Xác định phạm vi quota.
            scope = self._rate_scope(exc)
            # Cập nhật cooldown riêng (tài khoản, model) hoặc cả tài khoản, không khóa cả pool.
            await self._mark_429(index, self._retry_after(exc), quota_model=quota_model, scope=scope)
            # Ghi log cảnh báo mà không lộ key.
            logger.warning(
                "Groq rate limit reached account=%d model=%s scope=%s (%s); rotate_on_429=%s.",
                index + 1, quota_model or "unknown", scope, where, self.rotate_on_429,
            )
            # Trả True khi bật xoay key để nhảy sang key khỏe; trả False (dừng) khi đã tắt xoay key.
            return self.rotate_on_429

        # Đọc mã HTTP để xử lý lỗi quyền 403.
        status = self._status_code(exc)
        # Nhánh 403 không phải sai key (lỗi quyền model/tổ chức).
        if status == 403 and not self._is_key_rejected(exc):
            # Ghép thông tin chi tiết về chữ thường.
            detail = (str(getattr(exc, "body", None)) + " " + str(exc)).lower()
            # Nếu bị chặn cấp tổ chức thì cooldown tài khoản này (hoặc toàn manager khi tắt xoay key).
            if "model_permission_blocked_org" in detail or "organization_restricted" in detail:
                # Khóa khi cập nhật cooldown tổ chức.
                async with self._lock:
                    # Khi bật xoay key chỉ khóa đúng tài khoản bị chặn.
                    if self.rotate_on_429:
                        # Đặt cooldown 10 phút cho riêng tài khoản này.
                        self._account_wide_until[index] = max(self._account_wide_until.get(index, 0.0), time.monotonic() + 600.0)
                    else:
                        # Chế độ cũ: đặt cooldown 10 phút cho toàn manager.
                        self._organization_permission_until = max(self._organization_permission_until, time.monotonic() + 600.0)
                # Ghi log lỗi quyền tổ chức.
                logger.error("Groq organization permission denied account=%d; cooldown applied.", index + 1)
                # Trả True để nhảy sang key khác.
                return True
            # Nếu biết tên model thì cooldown riêng model đó.
            if quota_model:
                # Khóa khi cập nhật cooldown model.
                async with self._lock:
                    # Khi bật xoay key chỉ khóa cặp (tài khoản, model).
                    if self.rotate_on_429:
                        # Khóa cặp (tài khoản, model) trong 10 phút.
                        pair = (index, quota_model)
                        # Ghi mốc hết cooldown quyền cho cặp này.
                        self._account_model_permission_until[pair] = max(self._account_model_permission_until.get(pair, 0.0), time.monotonic() + 600.0)
                    else:
                        # Chế độ cũ: khóa model này cho toàn manager 10 phút.
                        self._model_permission_until[quota_model] = max(self._model_permission_until.get(quota_model, 0.0), time.monotonic() + 600.0)
                # Ghi log cảnh báo quyền model.
                logger.warning("Groq model permission denied account=%d model=%s; cooldown applied.", index + 1, quota_model)
                # Trả True để nhảy sang key khác.
                return True
            # Thiếu metadata model thì áp cooldown bảo thủ.
            async with self._lock:
                # Khi bật xoay key chỉ khóa đúng tài khoản này.
                if self.rotate_on_429:
                    # Đặt cooldown 10 phút cho riêng tài khoản này.
                    self._account_wide_until[index] = max(self._account_wide_until.get(index, 0.0), time.monotonic() + 600.0)
                else:
                    # Chế độ cũ: đặt cooldown 10 phút cho toàn manager.
                    self._organization_permission_until = max(self._organization_permission_until, time.monotonic() + 600.0)
            # Ghi log lỗi quyền.
            logger.error("Groq model permission denied without model metadata account=%d; cooldown applied.", index + 1)
            # Trả True để nhảy sang key khác.
            return True

        # Nhánh key bị từ chối (401/403 sai key).
        if self._is_key_rejected(exc):
            # Đặt cooldown dài cho đúng key lỗi xác thực.
            await self._mark_rejected(index)
            # Ghi log lỗi xác thực kèm key đã che.
            logger.error(
                "Groq Key #%d (%s) was rejected (HTTP %s) — kiểm tra lại key; nghỉ %ds.",
                index + 1, mask_key(state.key), self._status_code(exc), INVALID_KEY_COOLDOWN_SECONDS,
            )
            # Trả True để nhảy sang key khác.
            return True

        # Nhánh lỗi mạng/timeout/5xx tạm thời.
        if self._is_retryable(exc):
            # Đặt cooldown ngắn cho đúng key này.
            await self._mark_error(index)
            # Ghi log cảnh báo.
            logger.warning(
                "Groq Key #%d (%s) hit transient error %s: %s",
                index + 1, mask_key(state.key), where, type(exc).__name__,
            )
            # Trả True để nhảy sang key khác.
            return True

        # Các lỗi khác (vd. 400 sai payload) để caller tự xử lý.
        return False

    # Hàm async `_aclose_quietly` đóng stream SDK an toàn, không ném lỗi.
    @staticmethod
    # Đóng stream SDK theo kiểu best-effort với timeout ngắn, không làm treo shutdown.
    async def _aclose_quietly(obj: Any) -> None:
        """Best-effort close of an SDK stream object; never raises."""
        # Không có đối tượng thì thoát ngay.
        if obj is None:
            # Kết thúc sớm.
            return
        # Tìm phương thức aclose hoặc close.
        closer = getattr(obj, "aclose", None) or getattr(obj, "close", None)
        # Không có hàm đóng thì thoát.
        if closer is None:
            # Kết thúc sớm.
            return
        # Thử đóng stream trong giới hạn 2 giây.
        try:
            # Gọi hàm đóng.
            result = closer()
            # Nếu là coroutine thì chờ hoàn tất có timeout.
            if inspect.isawaitable(result):
                # Chờ đóng tối đa 2 giây.
                await asyncio.wait_for(result, timeout=2.0)
        except Exception:
            # Bỏ qua mọi lỗi khi dọn dẹp stream.
            pass

    # Hàm async `execute` thực thi 1 lời gọi non-streaming, tự nhảy sang key khỏe khác khi key hiện tại lỗi.
    async def execute(
        self,
        request_func: Callable[[AsyncGroq], Awaitable[Any] | Any],
    ) -> Any:
        """Execute a non-streaming request, rotating across independent Groq keys on failure."""
        # Tập chỉ số key đã thử trong request này.
        attempted: set[int] = set()
        # Lấy nhãn model nếu callback có gắn kèm.
        quota_model = str(getattr(request_func, "_groq_model", "") or "").strip() or None
        # Tổng số key (0 hoặc 1).
        total = len(self.keys)

        # Không có key nào thì trả fallback ngay.
        if total == 0:
            # Trả câu dự phòng chuẩn.
            return FALLBACK_RESPONSE

        # Mốc bắt đầu để kiểm soát ngân sách thời gian.
        started = time.monotonic()
        # Lặp tối đa số key có sẵn (1 lần).
        while len(attempted) < total:
            # Hết ngân sách thời gian thì trả fallback ngay.
            if attempted and time.monotonic() - started > self.retry_budget_seconds:
                # Ghi log hết ngân sách thời gian.
                logger.warning(
                    "Groq retry budget (%.0fs) exhausted after %d key(s); falling back.",
                    self.retry_budget_seconds, len(attempted),
                )
                # Trả câu dự phòng.
                return FALLBACK_RESPONSE

            # Chọn key sẵn sàng.
            index = await self._next_available_index(attempted, quota_model)
            # Key đang cooldown thì trả fallback ngay.
            if index is None:
                # Trả câu dự phòng.
                return FALLBACK_RESPONSE

            # Đánh dấu đã thử key này.
            attempted.add(index)
            # Lấy đối tượng trạng thái key.
            state = self.keys[index]
            # Tăng bộ đếm lượt dùng.
            await self._mark_used(index)
            # Ghi nhớ số thứ tự key cho bảng quản trị.
            _ghi_so_key(index)

            # Gọi API trong giới hạn timeout.
            try:
                # Tính thời gian còn lại trong ngân sách.
                remaining = max(0.05, self.retry_budget_seconds - (time.monotonic() - started))
                # Gọi hàm thực thi của caller.
                result = request_func(state.client)
                # Nếu là coroutine thì await kèm timeout.
                if inspect.isawaitable(result):
                    # Giới hạn không vượt quá timeout_seconds và thời gian còn lại.
                    result = await asyncio.wait_for(result, timeout=min(self.timeout_seconds, remaining))
                # Trả kết quả thành công.
                return result
            except Exception as exc:
                # Ghi nhận lỗi và cooldown.
                if await self._handle_failure(exc, index, quota_model=quota_model):
                    # Tiếp tục vòng lặp: nhảy ngay sang key Groq khỏe kế tiếp trong ngân sách thời gian.
                    continue
                # Với lỗi 429 khi không xoay key -> trả FALLBACK_RESPONSE ngay.
                if self._is_429(exc) and not self.rotate_on_429:
                    # Ghi log chuyển nhanh sang fallback.
                    logger.warning("Groq rate limit reached; fast-fail to caller fallback.")
                    # Trả câu dự phòng chuẩn.
                    return FALLBACK_RESPONSE
                # Ném lại các lỗi không phải lỗi provider (vd. 400).
                raise

        # Hết lượt thử -> trả câu dự phòng.
        return FALLBACK_RESPONSE

    # Hàm async `execute_stream` thực thi lời gọi streaming, xoay sang key khỏe khác nếu key hiện tại lỗi trước chunk đầu.
    async def execute_stream(
        self,
        request_func: Callable[[AsyncGroq], Awaitable[Any] | Any],
    ) -> AsyncIterator[Any]:
        """Streaming counterpart to execute(): rotates across independent Groq keys before the first chunk."""
        # Tổng số key hiện có.
        total = len(self.keys)
        # Không có key nào -> báo lỗi để caller chuyển fallback.
        if total == 0:
            # Ném ngoại lệ báo hết key.
            raise GroqAllKeysExhausted("No Groq API keys configured.")

        # Tập chỉ số đã thử.
        attempted: set[int] = set()
        # Tên model nếu có.
        quota_model = str(getattr(request_func, "_groq_model", "") or "").strip() or None
        # Lưu lỗi cuối cùng để báo chẩn đoán.
        last_error: Exception | None = None
        # Mốc bắt đầu đo thời gian.
        started = time.monotonic()

        # Lặp qua từng key chưa thử trong cùng một request, tối đa bằng số key hiện có.
        while len(attempted) < total:
            # Hết ngân sách thời gian -> dừng sớm.
            if attempted and time.monotonic() - started > self.retry_budget_seconds:
                # Ghi log cảnh báo hết ngân sách.
                logger.warning(
                    "Groq retry budget (%.0fs) exhausted after %d key(s) while streaming.",
                    self.retry_budget_seconds, len(attempted),
                )
                # Thoát vòng lặp.
                break

            # Kiểm tra key chính có khả dụng không.
            index = await self._next_available_index(attempted, quota_model)
            # Không khả dụng -> thoát vòng lặp.
            if index is None:
                # Thoát để báo GroqAllKeysExhausted.
                break

            # Đánh dấu đã thử.
            attempted.add(index)
            # Lấy trạng thái key.
            state = self.keys[index]
            # Tăng bộ đếm lượt dùng.
            await self._mark_used(index)
            # Ghi nhớ số key cho dashboard.
            _ghi_so_key(index)

            # Biến giữ đối tượng stream để đóng khi lỗi.
            stream_obj: Any = None
            # Cờ đánh dấu đã phát ít nhất 1 chunk cho caller chưa.
            yielded_any = False
            # Thực thi mở stream và đọc từng chunk.
            try:
                # Tính thời gian còn lại.
                remaining = max(0.05, self.retry_budget_seconds - (time.monotonic() - started))
                # Gọi hàm tạo stream.
                stream_obj = request_func(state.client)
                # Await nếu là coroutine.
                if inspect.isawaitable(stream_obj):
                    # Giới hạn thời gian mở stream.
                    stream_obj = await asyncio.wait_for(stream_obj, timeout=min(self.timeout_seconds, remaining))

                # Lấy async iterator của stream.
                iterator = stream_obj.__aiter__()
                # Đọc lần lượt từng chunk.
                while True:
                    # Tính thời gian chờ cho chunk tiếp theo.
                    remaining = max(0.05, self.retry_budget_seconds - (time.monotonic() - started))
                    # Trước chunk đầu dùng ngân sách tổng; sau đó dùng timeout mỗi chunk.
                    chunk_timeout = min(self.timeout_seconds, remaining) if not yielded_any else self.timeout_seconds
                    # Đọc 1 chunk có timeout.
                    try:
                        # Chờ chunk kế tiếp.
                        chunk = await asyncio.wait_for(iterator.__anext__(), timeout=chunk_timeout)
                    except StopAsyncIteration:
                        # Hết stream bình thường.
                        break
                    # Đánh dấu đã có dữ liệu gửi ra ngoài.
                    yielded_any = True
                    # Phát chunk cho caller.
                    yield chunk

                # Kết thúc stream thành công.
                return
            except Exception as exc:
                # Đóng stream an toàn.
                await self._aclose_quietly(stream_obj)

                # Nếu đã phát chunk rồi thì ném lỗi thẳng ra ngoài, không retry.
                if yielded_any:
                    # Ghi log lỗi giữa chừng.
                    logger.error(
                        "Groq Key #%d (%s) failed mid-stream after partial output: %s",
                        index + 1,
                        mask_key(state.key),
                        type(exc).__name__,
                    )
                    # Truyền nguyên lỗi ra ngoài.
                    raise

                # Lưu lỗi trước khi phát chunk đầu.
                last_error = exc
                # Ghi nhận cooldown nếu là lỗi provider.
                if await self._handle_failure(exc, index, streaming=True, quota_model=quota_model):
                    # Tiếp tục vòng lặp: nhảy sang key Groq khỏe kế tiếp (nếu còn) trong ngân sách thời gian.
                    continue
                # Với 429 không xoay key -> dừng ngay để chuyển fallback.
                if self._is_429(exc) and not self.rotate_on_429:
                    # Thoát vòng lặp.
                    break
                # Ném lại các lỗi khác.
                raise

        # Báo lỗi tổng hợp để caller chuyển sang Gemini/local fallback.
        if last_error is not None:
            # Ném GroqAllKeysExhausted kèm tên lỗi.
            raise GroqAllKeysExhausted(
                f"Groq request could not start before streaming any content "
                f"(tried {len(attempted)}/{total}; error={type(last_error).__name__})."
            )

        # Trường hợp key đang cooldown từ trước.
        raise GroqAllKeysExhausted(
            "No Groq API key was available (all on cooldown)."
        )

    # Hàm async `get_status` trả trạng thái an toàn cho trang quản trị, tính cooldown riêng từng tài khoản.
    async def get_status(self) -> list[dict[str, Any]]:
        # Khóa bất đồng bộ khi đọc trạng thái.
        async with self._lock:
            # Lấy mốc thời gian đơn điệu hiện tại.
            now = time.monotonic()
            # Khi bật xoay key thì cooldown chung không áp dụng; chỉ tính cooldown riêng của từng tài khoản.
            shared_until = 0.0 if self.rotate_on_429 else self._shared_rate_limit_until
            # Cooldown quyền cấp tổ chức dùng chung cũng chỉ áp dụng khi tắt xoay key.
            org_until = 0.0 if self.rotate_on_429 else self._organization_permission_until
            # Trả danh sách trạng thái đã che key (giữ nguyên tên các trường cho trang quản trị).
            return [
                {
                    "index": index + 1,
                    "masked_key": mask_key(state.key),
                    "available": state.cooldown_until <= now and self._account_wide_until.get(index, 0.0) <= now and shared_until <= now and org_until <= now,
                    "cooldown_remaining": max(0.0, state.cooldown_until - now, self._account_wide_until.get(index, 0.0) - now, shared_until - now, org_until - now),
                    "shared_rate_limited": max(shared_until, self._account_wide_until.get(index, 0.0)) > now,
                    "total_uses": state.total_uses,
                    "total_429": state.total_429,
                    "total_errors": state.total_errors,
                    "total_rejected": state.total_rejected,
                }
                for index, state in enumerate(self.keys)
            ]

    # Hàm async `close` giải phóng kết nối khi server tắt.
    async def close(self) -> None:
        # Khóa khi lấy danh sách client.
        async with self._lock:
            # Trích danh sách client cần đóng.
            clients = [state.client for state in self.keys]
        # Đóng từng client trong giới hạn 2 giây.
        for index, client in enumerate(clients, start=1):
            # Bọc lỗi để không cản quá trình shutdown.
            try:
                # Gọi hàm đóng client.
                result = client.close()
                # Await nếu là coroutine.
                if inspect.isawaitable(result):
                    # Giới hạn thời gian đóng 2 giây.
                    await asyncio.wait_for(result, timeout=2.0)
            except Exception:
                # Ghi log mức cảnh báo khi đóng chậm.
                logger.warning("Groq client #%d close did not finish within the cleanup budget.", index)