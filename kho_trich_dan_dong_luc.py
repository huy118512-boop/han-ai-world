"""Đọc và chọn đúng một câu từ kho trích dẫn động lực của Hân.

Chỉ chọn câu khi người dùng đang kể khó khăn cá nhân/xin hỗ trợ; không dùng
cho hội thoại vui hoặc câu hỏi kiến thức thuần túy. Câu và attribution được
giữ nguyên theo file nguồn, không xác nhận độc lập tính chính xác nguồn trích.
"""
from __future__ import annotations

import os
import random
import re
import threading
import unicodedata
from collections import OrderedDict, deque
from functools import lru_cache
from pathlib import Path
from typing import TypedDict


class MotivationalQuote(TypedDict):
    group: str
    text: str
    attribution: str


_GROUP_MARKERS: dict[str, tuple[str, ...]] = {
    "tu_duy_khoi_nghiep": (
        "khoi nghiep", "startup", "mo cong ty", "kinh doanh", "y tuong kinh doanh",
        "mo doanh nghiep", "bat dau kinh doanh",
    ),
    "that_bai_tam_thoi": (
        "diem kem", "diem te", "thi rot", "rot mon", "truot mon", "thi truot",
        "thi khong tot", "lam sai bai", "sai bai", "that bai", "ket qua kem",
        "ket qua khong nhu y", "bi diem thap", "khong qua mon", "thi hong",
        "thi khong dat", "lam bai te",
    ),
    "qua_tai_ap_luc": (
        "qua tai", "ap luc", "deadline", "stress", "cang thang", "kiet suc",
        "khong kham noi", "bai vo ngap dau", "qua nhieu viec", "hoc khong kip",
        "burnout", "met moi vi hoc", "ap luc thi cu", "qua tai bai vo",
    ),
    "mat_dinh_huong": (
        "mat dinh huong", "khong biet chon nganh", "khong biet tuong lai",
        "khong biet minh muon gi", "hoang mang ve tuong lai", "phan van chon nganh",
        "khong biet nen chon", "lac huong", "loay hoay tuong lai", "khong biet lam gi",
        "chua biet minh muon gi",
    ),
    "tu_ti_so_sanh": (
        "tu ti", "thua kem", "so sanh ban than", "ban gioi hon minh", "khong bang ban be",
        "kem coi", "khong du tot", "khong du gioi", "vo dung", "thua xa ban be",
        "tu thay minh kem", "khong bang nguoi ta",
    ),
    "chan_nan_bo_cuoc": (
        "chan nan", "nan long", "muon bo cuoc", "bo cuoc", "mat dong luc",
        "khong con dong luc", "khong muon co gang", "buong xuoi", "that vong",
        "khong con hy vong", "muon bo het", "khong the tiep tuc",
    ),
    "chua_lanh_binh_than": (
        "buon", "co don", "ton thuong", "khoc", "lo lang", "bat an", "overthinking",
        "suy nghi qua nhieu", "khong on", "chia tay", "mat ngu vi lo", "dau long",
        "khong ai hieu minh", "tam su", "can an ui", "an ui minh", "dong vien minh",
        "ho tro tam ly", "giup minh binh tinh", "cam thay bat luc", "cam thay tuyet vong",
        "kho khan trong cuoc song", "gap chuyen kho khan", "co chuyen khong vui",
        "can nguoi lang nghe", "minh dang gap chuyen kho", "em dang gap chuyen kho",
        "kho khan tam ly", "van de tam ly", "tam ly khong on", "chuyen ca nhan kho noi",
        "co chuyen lam minh buon", "gap chuyen khong biet ke voi ai",
        "em dang gap kho khan", "minh dang gap kho khan", "toi dang gap kho khan",
        "gap kho khan trong cuoc song", "dang gap chuyen kho",
    ),
}

# Không đưa câu truyền động lực vào phản hồi thay cho xử lý tình huống nguy cấp.
_URGENT_MARKERS = (
    "muon chet", "khong muon song", "khong muon ton tai", "tu tu", "tu sat",
    "tu hai", "tu lam dau minh", "self harm", "self-harm", "suicide",
    "minh muon bien mat", "em muon bien mat", "khong chiu noi nua",
    "khong con chiu noi", "se tu lam dau", "dang lam dau minh",
)

_PERSONAL_OR_HELP_MARKERS = (
    "minh", "toi", "em", "to", "tui", "tao", "ban than", "cam thay", "dang bi",
    "minh bi", "toi bi", "em bi", "minh dang", "toi dang", "em dang", "vua bi",
    "giup minh", "giup toi", "giup em", "lam sao vuot qua", "cach vuot qua",
    "khong biet phai lam sao", "khong biet lam sao", "can loi khuyen", "cho loi khuyen",
    "can an ui", "an ui minh", "dong vien minh", "ho tro tam ly", "tam su voi minh",
    "minh nen lam gi", "em nen lam gi", "toi nen lam gi", "qua", "rat", "that su",
    "khong the", "khong con", "cam thay", "met qua", "buon qua", "ap luc qua",
)

_INFORMATION_ONLY_MARKERS = (
    "la gi", "nghia la gi", "giai thich", "dinh nghia", "vi sao hoc sinh",
    "phan tich khai niem", "khai niem ve", "trich dan nao", "cho minh danh sach cau noi",
)


def normalize_vietnamese(text: str) -> str:
    value = str(text or "").lower().replace("đ", "d")
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", value).strip()


def _quote_file_candidates() -> list[Path]:
    configured = os.getenv("HAN_MOTIVATIONAL_QUOTES_FILE", "").strip()
    candidates: list[Path] = []
    if configured:
        candidates.append(Path(configured).expanduser())
    here = Path(__file__).resolve().parent
    candidates.extend((
        here / "kho_trich_dan_dong_luc.txt",
        here.parent / "kho_trich_dan_dong_luc.txt",
        here.parent.parent / "kho_trich_dan_dong_luc.txt",
    ))
    seen: set[str] = set()
    unique: list[Path] = []
    for candidate in candidates:
        key = str(candidate)
        if key not in seen:
            seen.add(key)
            unique.append(candidate)
    return unique


def _parse_quote_line(line: str) -> tuple[str, str] | None:
    """Hỗ trợ cả định dạng hướng dẫn `nội dung | tác giả` và file đang dùng `“...” – tác giả`."""
    raw = line.strip()
    if not raw or raw.startswith("#"):
        return None
    if "|" in raw:
        quote, attribution = (part.strip() for part in raw.split("|", 1))
        quote = quote.strip(' \t\"“”')
        if quote and attribution:
            return quote, attribution
    match = re.match(r'^\s*["“](?P<quote>.+)["”]\s*[–—-]\s*(?P<author>.+?)\s*$', raw)
    if match:
        quote = match.group("quote").strip()
        attribution = match.group("author").strip()
        if quote and attribution:
            return quote, attribution
    return None


@lru_cache(maxsize=2)
def load_motivational_quote_bank(file_path: str | None = None) -> dict[str, tuple[MotivationalQuote, ...]]:
    """Nạp file một lần; lỗi file không làm hỏng chat, chỉ tắt chức năng trích dẫn."""
    paths = [Path(file_path).expanduser()] if file_path else _quote_file_candidates()
    source = next((path for path in paths if path.is_file()), None)
    if source is None:
        return {}
    try:
        lines = source.read_text(encoding="utf-8-sig").splitlines()
    except (OSError, UnicodeError):
        return {}

    active_group: str | None = None
    collected: dict[str, list[MotivationalQuote]] = {}
    for line in lines:
        stripped = line.strip()
        header = re.match(r"^##\s*NHOM\s*:\s*([a-z0-9_]+)\s*$", stripped, re.I)
        if header:
            active_group = header.group(1).lower()
            collected.setdefault(active_group, [])
            continue
        if not active_group or not stripped or stripped.startswith("#"):
            continue
        parsed = _parse_quote_line(stripped)
        if not parsed:
            continue
        quote_text, attribution = parsed
        collected[active_group].append({
            "group": active_group,
            "text": quote_text,
            "attribution": attribution,
        })
    return {group: tuple(quotes) for group, quotes in collected.items() if quotes}


# Lịch sử chỉ nằm trong RAM của process, được tách theo tài khoản + nhóm chủ đề.
# Không ghi thêm dữ liệu cá nhân ra đĩa; giới hạn số scope để tránh tăng RAM vô hạn.
_RECENT_QUOTES: OrderedDict[tuple[str, str], deque[str]] = OrderedDict()
_RECENT_QUOTES_LOCK = threading.RLock()
_RECENT_SCOPE_LIMIT = 512
_DEFAULT_RECENT_LIMIT = 8


def _remember_and_choose_quote(
    quotes: tuple[MotivationalQuote, ...],
    group: str,
    selection_scope: str | None,
    recent_limit: int,
) -> MotivationalQuote:
    """Chọn ngẫu nhiên, tránh dùng lại câu trong N lần gần nhất của cùng scope/nhóm."""
    pool = list(quotes[:25])  # giữ pool chất lượng hơn; các câu trong kho không bị chỉnh sửa
    scope = str(selection_scope or "anonymous").strip()[:160] or "anonymous"
    key = (scope, group)
    limit = max(0, min(int(recent_limit), max(0, len(pool) - 1)))

    with _RECENT_QUOTES_LOCK:
        recent = _RECENT_QUOTES.get(key)
        if recent is None:
            recent = deque(maxlen=max(1, limit))
            _RECENT_QUOTES[key] = recent
        else:
            _RECENT_QUOTES.move_to_end(key)

        recent_values = set(recent)
        candidates = [quote for quote in pool if quote["text"] not in recent_values]
        # Nếu pool nhỏ đến mức đã dùng hết, reset riêng nhóm này rồi tiếp tục chọn.
        if not candidates:
            recent.clear()
            candidates = pool

        chosen = dict(random.SystemRandom().choice(candidates))
        if limit > 0:
            recent.append(chosen["text"])
        else:
            recent.clear()
        _RECENT_QUOTES.move_to_end(key)

        while len(_RECENT_QUOTES) > _RECENT_SCOPE_LIMIT:
            _RECENT_QUOTES.popitem(last=False)
        return chosen


def _clear_quote_selection_history_for_tests() -> None:
    """Xóa history trong test; không cần dùng trong ứng dụng bình thường."""
    with _RECENT_QUOTES_LOCK:
        _RECENT_QUOTES.clear()


def select_motivational_quote(
    question: str,
    safety_tier: str = "none",
    *,
    selection_scope: str | None = None,
    recent_limit: int = _DEFAULT_RECENT_LIMIT,
) -> MotivationalQuote | None:
    """Chọn câu đúng chủ đề một cách ngẫu nhiên, có chống lặp gần đây.

    selection_scope nên là ID tài khoản/cuộc trò chuyện để lịch sử dùng câu
    không bị trộn giữa người dùng. Nếu không truyền thì dùng scope anonymous.
    Câu và attribution được giữ nguyên như trong file nguồn.
    """
    text = normalize_vietnamese(question)
    if not text or str(safety_tier or "").lower() == "red":
        return None
    if any(marker in text for marker in _URGENT_MARKERS):
        return None
    if not any(marker in text for marker in _PERSONAL_OR_HELP_MARKERS):
        return None
    if any(marker in text for marker in _INFORMATION_ONLY_MARKERS) and not any(
        phrase in text for phrase in ("minh bi", "toi bi", "em bi", "minh dang", "toi dang", "em dang", "giup minh", "giup toi", "giup em", "vuot qua")
    ):
        return None

    selected_group: str | None = None
    # Chọn nhóm cụ thể trước nhóm cảm xúc chung để câu trích đúng chuyện hơn.
    for group in _GROUP_MARKERS:
        if any(marker in text for marker in _GROUP_MARKERS[group]):
            # Nhóm khởi nghiệp chỉ khi câu thực sự nhắc đến thử thách cá nhân;
            # đã kiểm tra personal/help markers ở trên.
            selected_group = group
            break
    if not selected_group:
        generic_support_markers = (
            "minh khong on", "toi khong on", "em khong on", "that su khong on",
            "khong biet phai lam sao", "minh khong biet lam sao", "em khong biet lam sao",
            "can nguoi lang nghe", "tam su voi minh", "minh muon tam su",
            "toi muon tam su", "em muon tam su", "an ui minh", "dong vien minh",
            "giup minh binh tinh", "giup toi binh tinh", "can ho tro tam ly",
            "van de tam ly", "kho khan tam ly", "dang gap kho khan trong cuoc song",
        )
        if any(marker in text for marker in generic_support_markers):
            selected_group = "chua_lanh_binh_than"
        else:
            return None

    bank = load_motivational_quote_bank()
    quotes = bank.get(selected_group, ())
    if not quotes:
        return None
    # Random cục bộ, không gọi API. Tránh 8 câu vừa dùng gần nhất trong cùng
    # tài khoản và nhóm chủ đề để các lần động viên đa dạng nhưng vẫn đúng ý.
    return _remember_and_choose_quote(
        quotes, selected_group, selection_scope=selection_scope, recent_limit=recent_limit
    )


def format_motivational_quote(quote: MotivationalQuote) -> str:
    return f'“{quote["text"]}” — {quote["attribution"]}'


def ensure_motivational_quote_in_reply(reply: str, quote: MotivationalQuote) -> str:
    """Bảo đảm câu trong kho thực sự xuất hiện; giữ marker skin cuối câu nếu có."""
    body = str(reply or "").strip()
    exact_quote = quote["text"].strip()
    if not body:
        return body
    if exact_quote in body:
        if quote["attribution"].casefold() not in body.casefold():
            marker_match = re.search(r"\s*(\[SKIN:[a-z_]+\])\s*$", body, re.I)
            marker = marker_match.group(1) if marker_match else ""
            if marker_match:
                body = body[:marker_match.start()].rstrip()
            body = f'{body} — {quote["attribution"]}'.strip()
            return f"{body} {marker}".strip() if marker else body
        return body
    marker_match = re.search(r"\s*(\[SKIN:[a-z_]+\])\s*$", body, re.I)
    marker = marker_match.group(1) if marker_match else ""
    if marker_match:
        body = body[:marker_match.start()].rstrip()
    formatted = format_motivational_quote(quote)
    separator = "|||" if "|||" in body else "\n\n"
    body = f"{body}{separator}{formatted}" if body else formatted
    return f"{body} {marker}".strip() if marker else body


__all__ = [
    "MotivationalQuote",
    "load_motivational_quote_bank",
    "select_motivational_quote",
    "format_motivational_quote",
    "ensure_motivational_quote_in_reply",
    "normalize_vietnamese",
]
