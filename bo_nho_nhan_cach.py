"""
Bộ nhớ nhân cách / phong cách người dùng cho Trương Gia Hân.

Mục tiêu:
- Ghi nhớ tên/biệt danh và cách xưng hô mà người dùng chủ động dạy.
- Ghi nhớ sở thích phong cách: cute, ngọt, bạn thân, tổng tài, lạnh, ngầu...
- Phân biệt yêu cầu theo lượt, theo phiên và sở thích lâu dài.
- Hiểu một số teen-code Việt Nam trong TẦNG SUY HIỂU, không sửa dữ liệu gốc.
- Lưu riêng khỏi Memory hội thoại để không biến một câu đùa thành "kiến thức" lâu dài.
- Local JSON + cloud_sync (nếu có), tương thích hạ tầng hiện tại.
"""

# ==========================================================================
# SƠ ĐỒ HOẠT ĐỘNG TỔNG QUÁT
#
# ĐẦU VÀO: client_id + tin nhắn user + yêu cầu cài đặt (nếu có)
#       |
#       v
# observe(): giải nghĩa teen-code và nhận diện biệt danh/xưng hô/quan hệ/persona
#       |
#       +--> _scope_for(): xác định lưu theo lượt, theo phiên hay lâu dài
#       +--> kiểm tra Settings có đang khóa xưng hô hay không
#       |
#       v
# _read() -> _get_profile_locked() -> cập nhật profile
#       |
#       v
# _write(): lưu JSON cục bộ -> cloud_sync nền nếu có
#       |
#       v
# get_context(): xóa preference hết hạn và chọn giá trị có hiệu lực
#       |
#       +--> Settings tùy chỉnh > xưng hô dạy rõ trong chat > persona mặc định
#       +--> persona theo phiên > persona lâu dài > DEFAULT_PERSONA_ID
#       |
#       v
# describe_context(): tạo chỉ dẫn preference để ghép vào prompt
#
# ĐẦU RA: profile/persona/xưng hô/ghi chú phong cách đã chuẩn hóa
#
# LƯU Ý: teen-code chỉ dùng trong tầng suy hiểu; không sửa bản gốc.
# Preference của user luôn thấp hơn Safety/System.
# ==========================================================================
from __future__ import annotations  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.

import hashlib  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.
import json  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.
import logging  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.
import re  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.
import threading  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.
from datetime import datetime, timedelta, timezone  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.
from pathlib import Path  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.
from typing import Any  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.

try:  # Bắt đầu vùng xử lý có thể phát sinh lỗi.
    import cloud_sync  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.
except Exception:  # pragma: no cover
    cloud_sync = None  # type: ignore

from persona_han import (
    DEFAULT_PERSONA_ID,
    detect_persona_command,
    detect_persona_id,
    get_default_addressing,
    get_persona,
    get_persona_prompt,
    normalize_persona_id,
)  # Nạp module/hàm cần dùng cho phần xử lý phía dưới.

# Logger riêng của module để theo dõi lỗi và thao tác bộ nhớ.
logger = logging.getLogger("gia_han.bo_nho_nhan_cach")  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Khóa dùng chung để bảo vệ thao tác đọc/ghi khi nhiều luồng chạy đồng thời.
_LOCK = threading.RLock()  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
# Tên khóa dùng để đồng bộ đúng bộ dữ liệu này lên cloud.
_CLOUD_KEY = "bo_nho_nhan_cach"  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Thời hạn mặc định của sở thích chỉ áp dụng trong một phiên.
_SESSION_HOURS = 8  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
# Giới hạn số lần thay đổi preference được giữ lại.
_MAX_HISTORY = 40  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
# Giới hạn số ghi chú phong cách được lưu cho mỗi phạm vi.
_MAX_STYLE_NOTES = 24  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Chỉ dùng để hiểu ngữ cảnh câu chat. Không thay đổi bản gốc mà user gửi.
# Bảng giải nghĩa teen-code ở tầng hiểu; không sửa câu gốc user gửi.
TEEN_CODE_MAP = {
    "j": "gì",
    "k": "không",
    "ko": "không",
    "kh": "không",
    "hok": "không",
    "hong": "không",
    "hông": "không",
    "khum": "không",
    "dc": "được",
    "đc": "được",
    "dk": "được",
    "r": "rồi",
    "mk": "mình",
    "mik": "mình",
    "mn": "mọi người",
    "cx": "cũng",
    "ntn": "như thế nào",
    "vs": "với",
    "ib": "nhắn riêng",
    "rep": "trả lời",
}  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Các từ/cụm từ phổ biến để nhận ra user đang muốn đổi phong cách persona.
_PERSONA_PATTERNS: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("cute", "cute", ("cute", "dễ thương", "đáng yêu", "cưng", "phô mai que", "cute phô mai que")),
    ("ngot", "ngot", ("ngọt", "ngọt ngào", "dịu dàng", "nói ngọt", "mềm mại")),
    ("ban_than", "ban_than", ("bạn thân", "bestie", "bff", "cạ cứng", "cạ cứng")),
    ("tong_tai", "tong_tai", ("tổng tài", "boss", "ceo", "sếp", "lạnh nhạt kiểu sếp")),
    ("ngau", "ngau", ("ngầu", "cool", "lạnh lùng", "ít lời", "điềm")),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Dấu hiệu cho biết user muốn lưu sở thích lâu dài.
_PERSISTENT_MARKERS = (
    "từ giờ",
    "từ nay",
    "về sau",
    "lần sau",
    "luôn",
    "nhớ giúp",
    "nhớ nhé",
    "nhớ nha",
    "ghi nhớ",
    "lưu lại",
    "đừng quên",
    "cứ gọi",
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Dấu hiệu cho biết user chỉ muốn dùng phong cách trong một phiên.
_SESSION_MARKERS = (
    "hôm nay",
    "lúc này",
    "giờ",
    "thử",
    "một lúc",
    "lần này",
    "đoạn này",
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Những câu thể hiện sở thích rõ ràng và được xem là preference lâu dài.
_PREFERENCE_MARKERS = (
    "tớ thích cậu",
    "mình thích cậu",
    "tôi thích cậu",
    "tớ thích cách cậu",
    "mình thích cách cậu",
    "tớ muốn cậu",
    "mình muốn cậu",
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Mẫu câu yêu cầu bỏ persona hiện tại và quay về cách nói bình thường.
_RESET_PERSONA_RE = re.compile(
    r"\b(?:về\s+như\s+cũ|quay\s+lại\s+bình\s+thường|nói\s+bình\s+thường|thôi\s+bình\s+thường|bỏ\s+persona|không\s+cần\s+(?:cute|ngọt|tổng\s*tài|ngầu|lạnh\s*lùng))\b",
    re.I,
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Các mẫu câu user dùng để tự đặt biệt danh.
_NICKNAME_PATTERNS = (
    re.compile(
        r"(?:từ\s*(?:giờ|nay)\s*)?(?:gọi|cứ\s*gọi|hãy\s*gọi)\s+(?:tớ|mình|tôi|tui)\s+là\s+(.+?)(?=\s*(?:nhé|nha|nè|ạ|đi)\b|[.!?]|$)",
        re.I,
    ),
    re.compile(
        r"(?:tên|nick|biệt\s*danh)\s+(?:của\s+)?(?:tớ|mình|tôi|tui)\s+là\s+(.+?)(?=\s*(?:nhé|nha|nè|ạ|đi)\b|[.!?]|$)",
        re.I,
    ),
    re.compile(
        r"(?:tớ|mình|tôi|tui)\s+(?:tên|nick|biệt\s*danh)\s+là\s+(.+?)(?=\s*(?:nhé|nha|nè|ạ|đi)\b|[.!?]|$)",
        re.I,
    ),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Các mẫu câu user dùng để xóa hoặc bỏ biệt danh.
_CLEAR_NICKNAME_PATTERNS = (
    re.compile(r"(?:đừng|không)\s+(?:gọi|gọi\s*tớ|gọi\s*mình)\s+(?:là\s+)?(.+?)(?:[.!?]|$)", re.I),
    re.compile(r"(?:xóa|bỏ|quên)\s+(?:biệt\s*danh|nickname|tên\s+gọi)\b.*", re.I),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# --------------------------------------------------------------------------
# XƯNG HÔ — CHỈ ĐỔI KHI NGƯỜI DÙNG DẠY RÕ
# Mặc định: Hân tự xưng "Hân", gọi người dùng là "bạn".
#
# Câu chuẩn:
#   "bây giờ bạn gọi tôi là X và tôi gọi bạn là Y"
#   "từ giờ bạn gọi tôi là X, còn tôi gọi bạn là Y"
#
# Câu một chiều:
#   "gọi tôi là X"      -> đổi cách Hân gọi USER, giữ cách Hân tự xưng.
#   "tôi gọi bạn là Y"  -> đổi cách USER gọi HÂN, giữ cách gọi USER.
# --------------------------------------------------------------------------
# Các mẫu câu dạy đồng thời hai chiều xưng hô.
_FULL_ADDRESSING_PATTERNS = (
    re.compile(
        r"(?:bây\s*giờ|từ\s*(?:giờ|nay)|giờ)?\s*"
        r"bạn\s+(?:hãy\s+)?gọi\s+(?:tôi|mình|tớ)\s+là\s*([^,;.!?\n]+?)"
        r"\s*(?:,|;|\s+(?:còn|và)\s+)"
        r"(?:tôi|mình|tớ)\s+gọi\s+(?:bạn|Hân|Gia\s+Hân)\s+là\s*([^,;.!?\n]+?)"
        r"\s*$",
        re.I,
    ),
    re.compile(
        r"(?:bây\s*giờ|từ\s*(?:giờ|nay)|giờ)?\s*"
        r"(?:bạn\s+)?gọi\s+(?:tôi|mình|tớ)\s+là\s*([^,;.!?\n]+?)"
        r"\s*(?:,|;|\s+(?:còn|và)\s+)"
        r"(?:tôi|mình|tớ)\s+gọi\s+(?:bạn|Hân|Gia\s+Hân)\s+là\s*([^,;.!?\n]+?)"
        r"\s*$",
        re.I,
    ),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Mẫu câu đổi cách Hân gọi người dùng.
_PARTIAL_USER_ADDRESS_PATTERNS = (
    re.compile(
        r"(?:bây\s*giờ|từ\s*(?:giờ|nay)|giờ|hãy\s+)?"
        r"(?:bạn\s+)?gọi\s+(?:tôi|mình|tớ)\s+là\s*([^,;.!?\n]+)",
        re.I,
    ),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Mẫu câu đổi cách người dùng gọi Hân.
_PARTIAL_ASSISTANT_ADDRESS_PATTERNS = (
    re.compile(
        r"(?:bây\s*giờ|từ\s*(?:giờ|nay)|giờ)?\s*"
        r"(?:tôi|mình|tớ)\s+gọi\s+(?:bạn|Hân|Gia\s+Hân)\s+là\s*([^,;.!?\n]+)",
        re.I,
    ),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Các dạng viết tắt cho cặp xưng hô, ví dụ “anh-em”.
_PAIR_ADDRESSING_PATTERNS = (
    re.compile(r"\bxưng(?:\s*hô)?\s+([a-zà-ỹđĐ]+)\s*[-–/]\s*([a-zà-ỹđĐ]+)\b", re.I),
    re.compile(r"\bxưng\s+([a-zà-ỹđĐ]+)\s*,?\s*gọi\s+(?:tôi|mình|tớ)\s+(?:là\s+)?([a-zà-ỹđĐ]+)\b", re.I),
    re.compile(r"\bgọi\s+(?:tôi|mình|tớ)\s+(?:là\s+)?([a-zà-ỹđĐ]+)\s*,?\s*xưng\s+([a-zà-ỹđĐ]+)\b", re.I),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.


# Danh sách vai quan hệ hợp lệ; chỉ nhận vai nằm trong danh sách này.
_RELATIONSHIP_ROLES = (
    "mẹ", "má", "ba", "bố", "cha", "thầy", "cô", "anh", "chị", "em", "con",
    "chồng", "vợ", "người yêu", "bạn thân", "cạ cứng", "tri kỷ", "sếp", "boss",
    "master", "maid", "con gái", "con trai",
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
# Bảng suy ra vai đối ứng khi user chỉ nói vai của một bên.
_RELATIONSHIP_INFER = {
    "mẹ": "con", "má": "con", "ba": "con", "bố": "con", "cha": "con",
    "thầy": "học trò", "cô": "học trò", "anh": "em", "chị": "em", "em": "anh",
    "con": "mẹ", "chồng": "vợ", "vợ": "chồng", "master": "maid", "maid": "master",
    "bạn thân": "bạn thân", "cạ cứng": "cạ cứng", "tri kỷ": "tri kỷ",
    "sếp": "nhân viên", "boss": "nhân viên", "con gái": "mẹ", "con trai": "mẹ",
}  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
# Mẫu nhận diện các từ chỉ vai quan hệ trong câu.
_REL_ROLE_TOKEN_RE = re.compile(
    r"(?<!\w)(mẹ|má|ba|bố|cha|thầy|cô|anh|chị|em|con|chồng|vợ|người\s+yêu|"
    r"bạn\s+thân|cạ\s+cứng|tri\s+kỷ|sếp|boss|master|maid|con\s+gái|con\s+trai)(?!\w)",
    re.I,
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
# Các mẫu câu dạy đầy đủ vai của Hân và vai của user.
_REL_FULL_PATTERNS = (
    re.compile(
        r"(?:Hân|Gia\s*Hân|bạn|mày)\s+(?:là|làm)\s+([^,;.!?]+?)\s+(?:còn|và)\s+"
        r"(?:tôi|mình|tao|tớ)\s+(?:là|làm)\s+([^,;.!?]+)",
        re.I,
    ),
    re.compile(
        r"(?:tôi|mình|tao|tớ)\s+(?:là|làm)\s+([^,;.!?]+?)\s+(?:còn|và)\s+"
        r"(?:Hân|Gia\s*Hân|bạn|mày)\s+(?:là|làm)\s+([^,;.!?]+)",
        re.I,
    ),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
# Nhận diện câu đính chính ngắn về vai quan hệ.
_REL_CORRECTION_RE = re.compile(
    r"(?:^|\s)(?:là|đúng\s+là)\s*(mẹ|má|ba|bố|cha|thầy|cô|anh|chị|em|con|chồng|vợ|"
    r"người\s+yêu|bạn\s+thân|cạ\s+cứng|tri\s+kỷ|sếp|boss|master|maid|con\s+gái|con\s+trai)\b"
    r"[^.!?]{0,18}(?:mà|chứ|cơ|đó|nha|nhé)?$",
    re.I,
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
# Nhận diện dạng đính chính ngắn như “mẹ mà”.
_REL_ROLE_CORRECTION_RE = re.compile(
    r"(?:^|\s)(mẹ|má|ba|bố|cha|thầy|cô|anh|chị|em|con|chồng|vợ|master|maid)\s+m[àa]+$",
    re.I,
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Chuẩn hóa tên vai quan hệ và giới hạn độ dài. Lý do: tránh lưu chuỗi thừa hoặc quá dài.
def _normalize_relationship_role(value: str) -> str:
    return _clean_value(value, 24)  # Trả kết quả của _normalize_relationship_role cho nơi gọi.

# Tìm vai đối ứng theo bảng quan hệ. Lý do: giữ cặp vai nhất quán thay vì đoán tự do.
def _infer_counter_role(role: str) -> str:
    return _RELATIONSHIP_INFER.get(role.lower(), "bạn")  # Trả kết quả của _infer_counter_role cho nơi gọi.

# Nhận diện câu user dạy vai quan hệ cho hai bên. Lý do: chỉ nhận vai hợp lệ và hỗ trợ cả câu đầy đủ lẫn câu đính chính ngắn.
def _extract_relationship(message: str) -> tuple[dict[str, str] | None, bool]:
    """Nhận cả câu dạy quan hệ đầy đủ lẫn lời đính chính ngắn như 'là mẹ màaaaa'."""
    raw = str(message or "").strip()  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
    if not raw:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        return None, False  # Trả kết quả của _extract_relationship cho nơi gọi.

    valid_roles = {r.lower() for r in _RELATIONSHIP_ROLES}  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    for idx, pattern in enumerate(_REL_FULL_PATTERNS):  # Duyệt từng mục trong dữ liệu đầu vào.
        match = pattern.search(raw)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if match:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            first = _normalize_relationship_role(match.group(1))  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            second = _normalize_relationship_role(match.group(2))  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            if first and second and first.lower() in valid_roles and second.lower() in valid_roles:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                if idx == 0:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    return {"assistant": first, "user": second}, True  # Cách Hân tự xưng.
                return {"assistant": second, "user": first}, True  # Cách Hân tự xưng.

    # "tôi là mẹ" / "mình là vợ" -> người dùng là vai đó, Hân nhận vai đối ứng.
    user_role = re.search(
        r"(?:^|\s)(?:tôi|mình|tao|tớ)\s+(?:là|làm)\s+"
        r"(mẹ|má|ba|bố|cha|thầy|cô|anh|chị|em|con|chồng|vợ|master|maid)\b",
        raw,
        re.I,
    )  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    if user_role:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        role = _normalize_relationship_role(user_role.group(1))  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        return {"assistant": _infer_counter_role(role), "user": role}, True  # Cách Hân gọi người dùng.

    # "Hân là con" / "bạn là vợ" -> Hân nhận vai đó.
    assistant_role = re.search(
        r"(?:^|\s)(?:Hân|Gia\s*Hân|bạn|mày)\s+(?:là|làm)\s+"
        r"(mẹ|má|ba|bố|cha|thầy|cô|anh|chị|em|con|chồng|vợ|master|maid)\b",
        raw,
        re.I,
    )  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    if assistant_role:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        role = _normalize_relationship_role(assistant_role.group(1))  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        return {"assistant": role, "user": _infer_counter_role(role)}, True  # Cách Hân tự xưng.

    # Lời đính chính ngắn thường gặp khi user sửa Hân: "là mẹ màaaaa" / "mẹ màaaaa".
    correction = _REL_CORRECTION_RE.search(raw) or _REL_ROLE_CORRECTION_RE.search(raw)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    if correction:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        role = _normalize_relationship_role(correction.group(1))  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        return {"assistant": _infer_counter_role(role), "user": role}, True  # Cách Hân gọi người dùng.

    return None, False  # Trả kết quả của _extract_relationship cho nơi gọi.

# Cổng lọc: chỉ phân tích xưng hô khi câu có dấu hiệu chỉ dẫn rõ.
_EXPLICIT_ADDRESSING_HINT = re.compile(
    r"\b(?:xưng|xưng\s*hô|gọi\s+nhau|bạn\s+gọi\s+tôi|gọi\s+tôi|"
    r"tôi\s+gọi\s+(?:bạn|Hân|Gia\s+Hân)|từ\s+(?:giờ|nay)|bây\s+giờ|giờ\s+đổi|đổi\s+xưng)\b",
    re.I,
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Phân biệt câu hỏi “còn nhớ không?” với lệnh đổi cách xưng hô. Lý do: tránh lưu nhầm từ “gì/không” thành tên gọi.
def _looks_like_address_memory_question(message: str, candidate: str) -> bool:
    low = str(message or "").lower()  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
    c = _clean_value(candidate).lower()  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    return c in {"j", "gì", "k", "ko", "không"} and any(
        x in low for x in ("nhớ", "nhớ không", "ko nhớ", "còn nhớ")
    )  # Trả kết quả của _looks_like_address_memory_question cho nơi gọi.

# Trích cách xưng hô user dạy rõ. Lý do: ưu tiên mẫu hai chiều trước, rồi mới xét mẫu một chiều.
def _extract_addressing(message: str) -> tuple[dict[str, str] | None, bool]:
    raw = str(message or "").strip()  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
    if not raw or not _EXPLICIT_ADDRESSING_HINT.search(raw):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        return None, False  # Trả kết quả của _extract_addressing cho nơi gọi.

    # Ưu tiên mẫu đầy đủ để giữ đúng ranh giới X/Y trong câu có "và/còn".
    for pattern in _FULL_ADDRESSING_PATTERNS:  # Duyệt từng mục trong dữ liệu đầu vào.
        match = pattern.search(raw)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if not match:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            continue  # Bỏ qua mục hiện tại và xét mục tiếp theo.
        user_name = _clean_value(match.group(1), 24)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        assistant_name = _clean_value(match.group(2), 24)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if (
            user_name
            and assistant_name
            and user_name.lower() not in {"gì", "j", "không", "ko"}
            and assistant_name.lower() not in {"gì", "j", "không", "ko"}
            and not _looks_like_address_memory_question(raw, user_name)
        ):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return {"user": user_name, "assistant": assistant_name}, True  # Cách Hân gọi người dùng.

    # Tách hai mệnh đề độc lập để xử lý cả câu không đúng y hệt mẫu đầy đủ.
    user_match = re.search(
        r"(?:bạn\s+)?gọi\s+(?:tôi|mình|tớ)\s+là\s*([^,;.!?\n]+?)(?=\s*(?:,|;|(?:và|còn)\s+(?:tôi|mình|tớ)\s+gọi\b|$))",
        raw,
        re.I,
    )  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    assistant_match = re.search(
        r"(?:tôi|mình|tớ)\s+gọi\s+(?:bạn|Hân|Gia\s+Hân)\s+là\s*([^,;.!?\n]+)",
        raw,
        re.I,
    )  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

    if user_match and assistant_match:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        user_name = _clean_value(user_match.group(1), 24)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        assistant_name = _clean_value(assistant_match.group(1), 24)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if (
            user_name
            and assistant_name
            and user_name.lower() not in {"gì", "j", "không", "ko"}
            and assistant_name.lower() not in {"gì", "j", "không", "ko"}
            and not _looks_like_address_memory_question(raw, user_name)
        ):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return {"user": user_name, "assistant": assistant_name}, True  # Cách Hân gọi người dùng.

    result: dict[str, str] = {}  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    if user_match:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        user_name = _clean_value(user_match.group(1), 24)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if (
            user_name
            and user_name.lower() not in {"gì", "j", "không", "ko"}
            and not _looks_like_address_memory_question(raw, user_name)
        ):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            result["user"] = user_name  # Cập nhật dữ liệu tại bước xử lý này.

    if assistant_match:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        assistant_name = _clean_value(assistant_match.group(1), 24)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if assistant_name and assistant_name.lower() not in {"gì", "j", "không", "ko"}:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            result["assistant"] = assistant_name  # Cập nhật dữ liệu tại bước xử lý này.

    if result:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        return result, True  # Trả kết quả của _extract_addressing cho nơi gọi.

    for index, pattern in enumerate(_PAIR_ADDRESSING_PATTERNS):  # Duyệt từng mục trong dữ liệu đầu vào.
        m = pattern.search(raw)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if not m:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            continue  # Bỏ qua mục hiện tại và xét mục tiếp theo.
        a = _clean_value(m.group(1), 20)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        b = _clean_value(m.group(2), 20)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if not a or not b:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            continue  # Bỏ qua mục hiện tại và xét mục tiếp theo.
        if index == 2:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return {"user": a, "assistant": b}, True  # Cách Hân gọi người dùng.
        return {"assistant": a, "user": b}, True  # Cách Hân tự xưng.

    return None, False  # Trả kết quả của _extract_addressing cho nơi gọi.

# Nhận diện yêu cầu đổi phong cách bằng động từ nói/trả lời.
_STYLE_PATTERNS = (
    (re.compile(r"(?:nói|nói chuyện|trả lời).*(?:cute|dễ thương|đáng yêu|phô mai que|cưng)", re.I), "cute"),
    (re.compile(r"(?:nói|nói chuyện|trả lời).*(?:ngọt|ngọt ngào|dịu dàng|mềm)", re.I), "ngot"),
    (re.compile(r"(?:nói|nói chuyện|trả lời).*(?:bạn thân|bestie|bff|cạ cứng)", re.I), "ban_than"),
    (re.compile(r"(?:nói|nói chuyện|trả lời).*(?:tổng tài|boss|ceo|sếp|lạnh nhạt|lạnh lùng)", re.I), "tong_tai"),
    (re.compile(r"(?:nói|nói chuyện|trả lời).*(?:ngầu|cool|ít lời|điềm)", re.I), "ngau"),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Nhận diện ghi chú chi tiết như tăng emoji, giảm slang hoặc đổi độ dài.
_STYLE_NOTE_PATTERNS = (
    (re.compile(r"\b(?:ít|bớt)\s+slang\b", re.I), "ít slang"),
    (re.compile(r"\b(?:thêm|nhiều)\s+(?:emoji|icon)\b", re.I), "emoji nhiều hơn"),
    (re.compile(r"\b(?:ít|bớt)\s+(?:emoji|icon)\b", re.I), "ít emoji"),
    (re.compile(r"\b(?:ngắn|gọn)\s+hơn\b", re.I), "trả lời ngắn gọn"),
    (re.compile(r"\b(?:dài|chi tiết)\s+hơn\b", re.I), "trả lời chi tiết hơn"),
)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

# Lấy thời điểm UTC để đóng dấu các thay đổi bộ nhớ. Lý do: thống nhất mốc thời gian khi lưu và đồng bộ.
def _now() -> str:
    return datetime.now(timezone.utc).isoformat()  # Trả kết quả của _now cho nơi gọi.

# Băm client_id thành khóa lưu trữ. Lý do: không dùng trực tiếp mã client làm tên khóa trong JSON.
def _anonymize(client_id: str | None) -> str:
    return hashlib.sha256(str(client_id or "anonymous").encode("utf-8")).hexdigest()[:32]  # Trả kết quả của _anonymize cho nơi gọi.

# Tạo hồ sơ người dùng mới với các trường mặc định. Lý do: mọi profile có cùng cấu trúc để dễ kiểm tra.
def _default_profile() -> dict[str, Any]:
    return {
        "nickname": None,  # Biệt danh user đã tự khai.
        "addressing": {
            "user": "bạn",  # Cách Hân gọi người dùng.
            "assistant": "Hân",  # Cách Hân tự xưng.
        },
        "addressing_source": "persona_default",  # Nguồn quyết định xưng hô: mặc định, Settings hoặc chat.
        "relationship": {"assistant": "Hân", "user": "bạn", "source": "persona_default", "locked": False},  # Cách Hân tự xưng.
        "persistent_persona": None,  # Persona được lưu lâu dài.
        "persistent_style_notes": [],  # Ghi chú phong cách có hiệu lực lâu dài.
        "session_persona": None,  # Persona chỉ có hiệu lực trong phiên.
        "session_style_notes": [],  # Ghi chú phong cách chỉ có hiệu lực trong phiên.
        "session_expires_at": None,  # Thời điểm hết hạn preference theo phiên.
        "history": [],  # Lịch sử các lần thay đổi preference.
        "updated_at": None,  # Thời điểm profile được cập nhật gần nhất.
    }  # Trả kết quả của _default_profile cho nơi gọi.

# Tạo kho dữ liệu rỗng có version và users. Lý do: giữ định dạng dữ liệu thống nhất ngay từ đầu.
def _default_store() -> dict[str, Any]:
    return {"version": 1, "users": {}}  # Phiên bản định dạng kho dữ liệu.

# Làm sạch chuỗi và giới hạn độ dài. Lý do: giảm khoảng trắng thừa, dấu câu rác và dữ liệu quá dài.
def _clean_value(value: str, max_chars: int = 80) -> str:
    text = re.sub(r"\s+", " ", str(value or "")).strip()  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
    text = text.strip(" \t\r\n.,!?;:()[]{}\"'")  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
    return text[:max_chars]  # Trả kết quả của _clean_value cho nơi gọi.

# Kiểm tra ID persona bằng bộ chuẩn hóa dùng chung. Lý do: tránh hai module áp dụng quy tắc khác nhau.
def _normalize_persona_name(persona: str | None) -> str | None:
    return normalize_persona_id(persona)  # Trả kết quả của _normalize_persona_name cho nơi gọi.

# Phân loại preference theo lượt, theo phiên hoặc lâu dài. Lý do: không biến yêu cầu tạm thời thành sở thích vĩnh viễn.
def _scope_for(message: str) -> str:
    low = message.lower()  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
    if any(marker in low for marker in _PERSISTENT_MARKERS):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        return "persistent"  # Trả kết quả của _scope_for cho nơi gọi.
    if any(marker in low for marker in _PREFERENCE_MARKERS):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        return "persistent"  # Trả kết quả của _scope_for cho nơi gọi.
    if any(marker in low for marker in _SESSION_MARKERS):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        return "session"  # Trả kết quả của _scope_for cho nơi gọi.
    return "turn"  # Trả kết quả của _scope_for cho nơi gọi.

# Giải nghĩa teen-code cho bước phân tích. Lý do: thay token dài trước và dùng ranh giới từ để tránh thay nhầm một phần từ.
def _normalize_teen_code(text: str) -> str:
    out = str(text or "")  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    # longest token first to avoid partial collisions
    for key in sorted(TEEN_CODE_MAP, key=len, reverse=True):  # Duyệt từng mục trong dữ liệu đầu vào.
        replacement = TEEN_CODE_MAP[key]  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        out = re.sub(rf"(?<!\w){re.escape(key)}(?!\w)", replacement, out, flags=re.I)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    return out  # Trả kết quả của _normalize_teen_code cho nơi gọi.

# Nhận diện biệt danh user tự đặt hoặc yêu cầu xóa. Lý do: lọc câu hỏi dễ bị nhận nhầm thành tên.
def _extract_nickname(message: str) -> tuple[str | None, bool]:
    for pattern in _NICKNAME_PATTERNS:  # Duyệt từng mục trong dữ liệu đầu vào.
        match = pattern.search(message)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if match:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            candidate = _clean_value(match.group(1))  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
            low = candidate.lower()  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
            # Không nhận phần còn lại của một câu hỏi như:
            # "cậu gọi tớ là j nhớ ko?" thành nickname.
            if re.search(r"\b(?:nhớ|không|ko|khum|hông|gì|j)\b", low) and len(candidate.split()) > 1:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                continue  # Bỏ qua mục hiện tại và xét mục tiếp theo.
            if candidate.lower() in {"j", "gì", "k", "ko", "không"} and re.search(r"\bnhớ\b", message.lower()):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                continue  # Bỏ qua mục hiện tại và xét mục tiếp theo.
            if candidate and 1 <= len(candidate) <= 40 and len(candidate.split()) <= 5:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                return candidate, False  # Trả kết quả của _extract_nickname cho nơi gọi.
    for pattern in _CLEAR_NICKNAME_PATTERNS:  # Duyệt từng mục trong dữ liệu đầu vào.
        if pattern.search(message):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return None, True  # Trả kết quả của _extract_nickname cho nơi gọi.
    return None, False  # Trả kết quả của _extract_nickname cho nơi gọi.

# Nhận diện persona qua từ khóa hoặc mẫu câu đổi phong cách. Lý do: hỗ trợ nhiều cách diễn đạt cùng một ý.
def _extract_persona(message: str) -> str | None:
    for persona, _, markers in _PERSONA_PATTERNS:  # Duyệt từng mục trong dữ liệu đầu vào.
        if any(marker in message.lower() for marker in markers):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return persona  # Trả kết quả của _extract_persona cho nơi gọi.
    for pattern, persona in _STYLE_PATTERNS:  # Duyệt từng mục trong dữ liệu đầu vào.
        if pattern.search(message):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return persona  # Trả kết quả của _extract_persona cho nơi gọi.
    return None  # Trả kết quả của _extract_persona cho nơi gọi.

# Thu thập ghi chú phong cách riêng lẻ. Lý do: có thể lưu nhiều yêu cầu như ít slang và nhiều emoji cùng lúc.
def _extract_style_notes(message: str) -> list[str]:
    notes: list[str] = []  # Lưu kết quả nhận diện từ tin nhắn user.
    for pattern, note in _STYLE_NOTE_PATTERNS:  # Duyệt từng mục trong dữ liệu đầu vào.
        if pattern.search(message):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            notes.append(note)  # Thêm mục mới vào danh sách kết quả.
    return notes[:4]  # Trả kết quả của _extract_style_notes cho nơi gọi.

# Lớp gom các thao tác đọc, cập nhật, truy xuất và xóa bộ nhớ nhân cách.
class BoNhoNhanCach:
    """Lưu và phân giải sở thích nhân cách người dùng."""

    # Khởi tạo bộ quản lý và chuẩn bị thư mục chứa file JSON. Lý do: tạo thư mục cha trước để lần ghi đầu không bị lỗi thiếu đường dẫn.
    def __init__(self, path: str | Path):
        self.path = Path(path)  # Cập nhật dữ liệu tại bước xử lý này.
        self.path.parent.mkdir(parents=True, exist_ok=True)  # Thực hiện thao tác xử lý tại bước này.

    # Đọc bộ nhớ cục bộ, thử khôi phục cloud nếu thiếu file và dùng kho rỗng khi dữ liệu lỗi. Lý do: có phương án dự phòng để app không dừng vì file hỏng.
    def _read(self) -> dict[str, Any]:
        with _LOCK:  # Vào vùng được bảo vệ bởi context manager/khóa.
            try:  # Bắt đầu vùng xử lý có thể phát sinh lỗi.
                if not self.path.exists():  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    if cloud_sync is not None:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                        restored = cloud_sync.pull_json(_CLOUD_KEY)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
                        if isinstance(restored, dict) and isinstance(restored.get("users"), dict):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                            self.path.write_text(
                                json.dumps(restored, ensure_ascii=False, indent=2),
                                encoding="utf-8",
                            )  # Ghi dữ liệu xuống file.
                            return restored  # Trả kết quả của _read cho nơi gọi.
                    return _default_store()  # Trả kết quả của _read cho nơi gọi.
                raw = json.loads(self.path.read_text(encoding="utf-8"))  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
                if not isinstance(raw, dict) or not isinstance(raw.get("users"), dict):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    return _default_store()  # Trả kết quả của _read cho nơi gọi.
                return raw  # Trả kết quả của _read cho nơi gọi.
            except Exception:
                logger.exception("[NHAN_CACH][READ_FAILED]")  # Ghi log để theo dõi hoạt động hoặc lỗi.
                return _default_store()  # Trả kết quả của _read cho nơi gọi.

    # Ghi JSON cục bộ rồi đồng bộ cloud trong luồng nền. Lý do: ghi file tạm trước khi thay file chính và không bắt người dùng chờ cloud.
    def _write(self, data: dict[str, Any]) -> None:
        with _LOCK:  # Vào vùng được bảo vệ bởi context manager/khóa.
            tmp = self.path.with_suffix(".tmp")  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")  # Ghi dữ liệu xuống file.
            tmp.replace(self.path)  # Thay file đích bằng file đã ghi xong.

        if cloud_sync is not None:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            try:  # Bắt đầu vùng xử lý có thể phát sinh lỗi.
                threading.Thread(
                    target=cloud_sync.push_json,
                    args=(_CLOUD_KEY, data),
                    daemon=True,
                    name="sync-bo-nho-nhan-cach",
                ).start()  # Khởi chạy luồng xử lý nền.
            except Exception:
                logger.warning("[NHAN_CACH][CLOUD_SYNC_SPAWN_FAILED]", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi.

    # Lấy profile theo client đã băm và bổ sung trường mặc định cho dữ liệu cũ. Lý do: hỗ trợ dữ liệu nhiều phiên bản mà không làm hỏng cấu trúc mới.
    def _get_profile_locked(self, data: dict[str, Any], client_id: str | None) -> dict[str, Any]:
        key = _anonymize(client_id)  # Lấy và chuẩn hóa giá trị cần dùng.
        users = data.setdefault("users", {})  # Cập nhật dữ liệu bộ nhớ của người dùng.
        raw = users.get(key)  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
        profile = _default_profile()  # Cập nhật dữ liệu bộ nhớ của người dùng.
        if isinstance(raw, dict):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            for field in profile:  # Duyệt từng mục trong dữ liệu đầu vào.
                if field in raw:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    profile[field] = raw[field]  # Cập nhật dữ liệu tại bước xử lý này.
        if not isinstance(profile.get("addressing"), dict):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            profile["addressing"] = {"user": "bạn", "assistant": "Hân"}  # Cách Hân gọi người dùng.
        if profile.get("addressing_source") not in {"persona_default", "user_setting", "chat_explicit"}:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            stored = profile.get("addressing") or {}  # Lấy và chuẩn hóa giá trị cần dùng.
            is_custom = (
                str(stored.get("assistant") or "Hân").strip() != "Hân"
                or str(stored.get("user") or "bạn").strip() != "bạn"
            )  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            profile["addressing_source"] = "user_setting" if is_custom else "persona_default"  # Cập nhật dữ liệu tại bước xử lý này.
        relationship = profile.get("relationship")  # Lưu kết quả nhận diện từ tin nhắn user.
        if not isinstance(relationship, dict):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            relationship = {"assistant": "Hân", "user": "bạn", "source": "persona_default", "locked": False}  # Cách Hân tự xưng.
        relationship["assistant"] = _clean_value(relationship.get("assistant"), 24) or "Hân"  # Cập nhật dữ liệu tại bước xử lý này.
        relationship["user"] = _clean_value(relationship.get("user"), 24) or "bạn"  # Cập nhật dữ liệu tại bước xử lý này.
        relationship["source"] = str(relationship.get("source") or "persona_default")  # Cập nhật dữ liệu tại bước xử lý này.
        relationship["locked"] = bool(relationship.get("locked", False))  # Cập nhật dữ liệu tại bước xử lý này.
        profile["relationship"] = relationship  # Cập nhật dữ liệu tại bước xử lý này.
        if not isinstance(profile.get("persistent_style_notes"), list):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            profile["persistent_style_notes"] = []  # Cập nhật dữ liệu tại bước xử lý này.
        if not isinstance(profile.get("session_style_notes"), list):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            profile["session_style_notes"] = []  # Cập nhật dữ liệu tại bước xử lý này.
        return profile  # Trả kết quả của _get_profile_locked cho nơi gọi.

    # Đưa profile đã cập nhật vào đúng mục users. Lý do: dùng cùng khóa ẩn danh khi đọc và ghi.
    def _save_profile_locked(self, data: dict[str, Any], client_id: str | None, profile: dict[str, Any]) -> None:
        key = _anonymize(client_id)  # Lấy và chuẩn hóa giá trị cần dùng.
        data.setdefault("users", {})[key] = profile  # Cập nhật dữ liệu tại bước xử lý này.

    # Đọc lời user, phân loại ý định ghi nhớ và cập nhật profile theo đúng phạm vi. Lý do: gom một lượt phân tích/lưu để tránh các module tự ghi nhớ không thống nhất.
    def observe(self, client_id: str | None, message: str) -> dict[str, Any]:
        """Đọc lời user như một lượt 'dạy Hân', cập nhật bộ nhớ nếu đủ rõ."""
        raw = str(message or "").strip()  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
        interpreted = _normalize_teen_code(raw)  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
        nickname, clear_nickname = _extract_nickname(raw)  # Cập nhật dữ liệu tại bước xử lý này.
        addressing, _ = _extract_addressing(interpreted)  # Cập nhật dữ liệu tại bước xử lý này.
        relationship, relationship_explicit = _extract_relationship(interpreted)  # Cập nhật dữ liệu tại bước xử lý này.
        persona = _extract_persona(interpreted)  # Lưu kết quả nhận diện từ tin nhắn user.
        notes = _extract_style_notes(interpreted)  # Lưu kết quả nhận diện từ tin nhắn user.
        scope = _scope_for(raw)  # Lưu kết quả nhận diện từ tin nhắn user.

        changes: dict[str, Any] = {
            "interpreted_text": interpreted,  # Bản giải nghĩa teen-code dùng để phân tích, không phải câu gốc.
            "scope": scope,  # Phạm vi lưu: lượt hiện tại, phiên hoặc lâu dài.
            "nickname_updated": False,
            "addressing_updated": False,
            "addressing_locked": False,
            "addressing_update_ignored": False,
            "relationship_updated": False,
            "relationship_update_ignored": False,
            "relationship": relationship,  # Vai quan hệ giữa Hân và user, kèm nguồn và trạng thái khóa.
            "persona_updated": False,
            "style_notes_updated": False,
        }  # Cập nhật dữ liệu bộ nhớ của người dùng.

        if not client_id:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return {
                **changes,
                "current_turn": {
                    "nickname": nickname,  # Biệt danh user đã tự khai.
                    "addressing": addressing,  # Cặp xưng hô đang được áp dụng.
                    "relationship": relationship,  # Vai quan hệ giữa Hân và user, kèm nguồn và trạng thái khóa.
                    "persona": persona,  # Persona được nhận diện từ câu user.
                    "style_notes": notes,  # Các yêu cầu điều chỉnh phong cách câu trả lời.
                },
            }  # Trả kết quả của observe cho nơi gọi.

        with _LOCK:  # Vào vùng được bảo vệ bởi context manager/khóa.
            data = self._read()  # Cập nhật dữ liệu bộ nhớ của người dùng.
            profile = self._get_profile_locked(data, client_id)  # Cập nhật dữ liệu bộ nhớ của người dùng.
            now = _now()  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.

            if clear_nickname:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                profile["nickname"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                changes["nickname_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.
            elif nickname:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                profile["nickname"] = nickname  # Cập nhật dữ liệu tại bước xử lý này.
                changes["nickname_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.

            if addressing:
                # Nếu user đã khóa xưng hô trong Settings, chat không được tự ghi đè.
                # Muốn đổi thì đổi lại trong Settings -> Xưng hô.
                if str(profile.get("addressing_source") or "persona_default") == "user_setting":  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    changes["addressing_locked"] = True  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["addressing_update_ignored"] = True  # Cập nhật dữ liệu tại bước xử lý này.
                else:
                    current_addressing = profile.get("addressing") or {"user": "bạn", "assistant": "Hân"}  # Cách Hân gọi người dùng.
                    profile["addressing"] = {**current_addressing, **addressing}  # Cập nhật dữ liệu tại bước xử lý này.
                    profile["addressing_source"] = "chat_explicit"  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["addressing_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.

            if relationship_explicit and relationship:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                if str(profile.get("addressing_source") or "persona_default") == "user_setting":  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    changes["relationship_update_ignored"] = True  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["addressing_locked"] = True  # Cập nhật dữ liệu tại bước xử lý này.
                else:
                    profile["relationship"] = {
                        "assistant": relationship.get("assistant", "Hân"),
                        "user": relationship.get("user", "bạn"),
                        "source": "chat_explicit",  # Nguồn tạo ra cặp xưng hô/vai quan hệ.
                        "locked": True,  # Cho biết cặp xưng hô/vai đang bị khóa hay không.
                    }  # Cập nhật dữ liệu tại bước xử lý này.
                    profile["addressing"] = {
                        "assistant": relationship.get("assistant", "Hân"),
                        "user": relationship.get("user", "bạn"),
                    }  # Cập nhật dữ liệu tại bước xử lý này.
                    profile["addressing_source"] = "chat_explicit"  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["relationship_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["addressing_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.

            reset_persona = bool(_RESET_PERSONA_RE.search(raw))  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            if reset_persona:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                profile["persistent_persona"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                profile["session_persona"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                profile["session_style_notes"] = []  # Cập nhật dữ liệu tại bước xử lý này.
                profile["session_expires_at"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                changes["persona_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.

            if scope == "persistent":  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                if persona and not reset_persona:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    profile["persistent_persona"] = persona  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["persona_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.
                if notes:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    profile["persistent_style_notes"] = list(
                        dict.fromkeys(profile["persistent_style_notes"] + notes)
                    )[-_MAX_STYLE_NOTES:]  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["style_notes_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.
            elif scope == "session":  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                if persona:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    profile["session_persona"] = persona  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["persona_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.
                if notes:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                    profile["session_style_notes"] = list(
                        dict.fromkeys(profile["session_style_notes"] + notes)
                    )[-_MAX_STYLE_NOTES:]  # Cập nhật dữ liệu tại bước xử lý này.
                    changes["style_notes_updated"] = True  # Cập nhật dữ liệu tại bước xử lý này.
                profile["session_expires_at"] = (
                    datetime.now(timezone.utc) + timedelta(hours=_SESSION_HOURS)
                ).isoformat()  # Cập nhật dữ liệu tại bước xử lý này.
            # "turn" chỉ được trả về cho lượt hiện tại; không lưu thành preference.

            # Nickname/xưng hô là cấu hình có tính lâu dài khi user nói rõ ràng,
            # kể cả không có cụm "từ giờ".
            if nickname or addressing:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                changes["scope"] = "persistent"  # Cập nhật dữ liệu tại bước xử lý này.
            profile["updated_at"] = now  # Cập nhật dữ liệu tại bước xử lý này.
            history_entry = {
                "at": now,  # Thời điểm phát sinh thay đổi.
                "scope": scope,  # Phạm vi lưu: lượt hiện tại, phiên hoặc lâu dài.
                "nickname": nickname,  # Biệt danh user đã tự khai.
                "addressing": addressing,  # Cặp xưng hô đang được áp dụng.
                "persona": persona,  # Persona được nhận diện từ câu user.
                "style_notes": notes,  # Các yêu cầu điều chỉnh phong cách câu trả lời.
            }  # Cập nhật dữ liệu bộ nhớ của người dùng.
            profile["history"] = (
                profile.get("history", []) + [history_entry]
            )[-_MAX_HISTORY:]  # Cập nhật dữ liệu tại bước xử lý này.
            self._save_profile_locked(data, client_id, profile)  # Thực hiện thao tác xử lý tại bước này.
            self._write(data)  # Thực hiện thao tác xử lý tại bước này.

        logger.info(
            "[NHAN_CACH][OBSERVE] client_id=%s nickname=%s addressing=%s persona=%s scope=%s",
            bool(client_id),
            bool(nickname),
            bool(addressing),
            persona or "-",
            scope,
        )  # Ghi log để theo dõi hoạt động hoặc lỗi.
        return {
            **changes,
            "current_turn": {
                "nickname": nickname,  # Biệt danh user đã tự khai.
                "addressing": addressing,  # Cặp xưng hô đang được áp dụng.
                "persona": persona,  # Persona được nhận diện từ câu user.
                "style_notes": notes,  # Các yêu cầu điều chỉnh phong cách câu trả lời.
            },
        }  # Trả kết quả của observe cho nơi gọi.

    # Tạo ngữ cảnh nhân cách thực sự có hiệu lực. Lý do: xử lý hết hạn phiên và áp dụng thứ tự ưu tiên giữa persona, Settings và xưng hô.
    def get_context(self, client_id: str | None) -> dict[str, Any]:
        with _LOCK:  # Vào vùng được bảo vệ bởi context manager/khóa.
            data = self._read()  # Cập nhật dữ liệu bộ nhớ của người dùng.
            profile = self._get_profile_locked(data, client_id)  # Cập nhật dữ liệu bộ nhớ của người dùng.
            changed = False  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.
            expires = profile.get("session_expires_at")  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.
            if expires:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                try:  # Bắt đầu vùng xử lý có thể phát sinh lỗi.
                    if datetime.fromisoformat(str(expires).replace("Z", "+00:00")) <= datetime.now(timezone.utc):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                        profile["session_persona"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                        profile["session_style_notes"] = []  # Cập nhật dữ liệu tại bước xử lý này.
                        profile["session_expires_at"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                        changed = True  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.
                except Exception:
                    profile["session_persona"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                    profile["session_style_notes"] = []  # Cập nhật dữ liệu tại bước xử lý này.
                    profile["session_expires_at"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                    changed = True  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.
            if changed and client_id:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                self._save_profile_locked(data, client_id, profile)  # Thực hiện thao tác xử lý tại bước này.
                self._write(data)  # Thực hiện thao tác xử lý tại bước này.

            session_persona = _normalize_persona_name(profile.get("session_persona"))  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            persistent_persona = _normalize_persona_name(profile.get("persistent_persona"))  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            effective_persona = session_persona or persistent_persona or DEFAULT_PERSONA_ID  # Lấy và chuẩn hóa giá trị cần dùng.

            stored_addressing = {
                "user": _clean_value(profile.get("addressing", {}).get("user"), 24) or "bạn",
                "assistant": _clean_value(profile.get("addressing", {}).get("assistant"), 24) or "Hân",
            }  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            addressing_source = str(profile.get("addressing_source") or "persona_default")  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            addressing_mode = "custom" if addressing_source in {"user_setting", "chat_explicit"} else "persona_default"  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            persona_addressing = get_default_addressing(effective_persona)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            effective_addressing = stored_addressing if addressing_mode == "custom" else persona_addressing  # Lấy và chuẩn hóa giá trị cần dùng.
            stored_relationship = profile.get("relationship") or {"assistant": "Hân", "user": "bạn", "source": "persona_default", "locked": False}  # Cách Hân tự xưng.
            if str(stored_relationship.get("source") or "persona_default") == "persona_default":  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                effective_relationship = {
                    "assistant": persona_addressing.get("assistant", "Hân"),
                    "user": persona_addressing.get("user", "bạn"),
                    "source": "persona_default",  # Nguồn tạo ra cặp xưng hô/vai quan hệ.
                    "locked": False,  # Cho biết cặp xưng hô/vai đang bị khóa hay không.
                }  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            else:
                effective_relationship = {
                    "assistant": str(stored_relationship.get("assistant") or effective_addressing.get("assistant", "Hân")),
                    "user": str(stored_relationship.get("user") or effective_addressing.get("user", "bạn")),
                    "source": str(stored_relationship.get("source") or "chat_explicit"),
                    "locked": bool(stored_relationship.get("locked", False)),
                }  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.

            return {
                "nickname": _clean_value(profile.get("nickname"), 50) or None,
                "addressing": effective_addressing,  # Cặp xưng hô đang được áp dụng.
                "stored_addressing": stored_addressing,
                "addressing_source": addressing_source,  # Nguồn quyết định xưng hô: mặc định, Settings hoặc chat.
                "addressing_mode": addressing_mode,  # Chọn xưng hô theo persona hay cặp tùy chỉnh.
                "addressing_locked_by_settings": addressing_source == "user_setting",
                "persona_addressing": persona_addressing,
                "relationship": effective_relationship,  # Vai quan hệ giữa Hân và user, kèm nguồn và trạng thái khóa.
                "relationship_locked": bool(effective_relationship.get("locked")),
                "persistent_persona": persistent_persona,  # Persona được lưu lâu dài.
                "session_persona": session_persona,  # Persona chỉ có hiệu lực trong phiên.
                "effective_persona": effective_persona,  # Persona cuối cùng sau khi xét ưu tiên.
                "persona_name": get_persona(effective_persona).get("name"),
                "persona_prompt": get_persona_prompt(effective_persona),
                "default_persona_id": DEFAULT_PERSONA_ID,
                "persistent_style_notes": list(profile.get("persistent_style_notes", []))[-12:],
                "session_style_notes": list(profile.get("session_style_notes", []))[-12:],
                "history_count": len(profile.get("history", [])),
                "teen_code_map": dict(TEEN_CODE_MAP),
                "priority": "user_style_preference_below_system_safety",  # Nhắc preference không được vượt quy tắc an toàn hệ thống.
            }  # Trả kết quả của get_context cho nơi gọi.

    # Cập nhật cài đặt chính thức của user. Lý do: kiểm tra ID và cặp xưng hô trước khi lưu; Settings tùy chỉnh được khóa ưu tiên.
    def set_preferences(
        self,
        client_id: str | None,
        *,
        persona_id: str | None = None,
        addressing_mode: str | None = None,
        addressing: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        """Cập nhật Settings chính thức của user.

        - Persona được lưu lâu dài.
        - Xưng hô có 2 trạng thái: persona_default hoặc custom.
        - custom thắng mọi persona; persona_default cho phép persona tự cung cấp
          xưng hô gợi ý của nó.
        """
        if not client_id:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            raise ValueError("Thiếu client_id")  # Báo lỗi rõ ràng khi dữ liệu đầu vào không hợp lệ.

        normalized_persona = normalize_persona_id(persona_id) if persona_id is not None else None  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
        if persona_id is not None and not normalized_persona:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            raise ValueError("Persona không hợp lệ")  # Báo lỗi rõ ràng khi dữ liệu đầu vào không hợp lệ.

        normalized_mode = str(addressing_mode or "").strip().lower() or None  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
        if normalized_mode not in {None, "persona_default", "custom"}:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            raise ValueError("addressing_mode không hợp lệ")  # Báo lỗi rõ ràng khi dữ liệu đầu vào không hợp lệ.

        normalized_address: dict[str, str] | None = None  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
        if normalized_mode == "custom":  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            raw = addressing if isinstance(addressing, dict) else {}  # Chuẩn hóa hoặc lưu dữ liệu trung gian để dùng ở bước sau.
            assistant = _clean_value(raw.get("assistant"), 24)  # Lấy và chuẩn hóa giá trị cần dùng.
            user = _clean_value(raw.get("user"), 24)  # Lấy và chuẩn hóa giá trị cần dùng.
            if not assistant or not user:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                raise ValueError("Xưng hô tùy chỉnh phải có đủ hai phía")  # Báo lỗi rõ ràng khi dữ liệu đầu vào không hợp lệ.
            normalized_address = {"assistant": assistant, "user": user}  # Cách Hân tự xưng.

        with _LOCK:  # Vào vùng được bảo vệ bởi context manager/khóa.
            data = self._read()  # Cập nhật dữ liệu bộ nhớ của người dùng.
            profile = self._get_profile_locked(data, client_id)  # Cập nhật dữ liệu bộ nhớ của người dùng.
            now = _now()  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.
            changed = False  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.

            if normalized_persona:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                profile["persistent_persona"] = normalized_persona  # Cập nhật dữ liệu tại bước xử lý này.
                profile["session_persona"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                profile["session_style_notes"] = []  # Cập nhật dữ liệu tại bước xử lý này.
                profile["session_expires_at"] = None  # Cập nhật dữ liệu tại bước xử lý này.
                changed = True  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.

            if normalized_mode == "custom" and normalized_address:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                profile["addressing"] = normalized_address  # Cập nhật dữ liệu tại bước xử lý này.
                profile["addressing_source"] = "user_setting"  # Cập nhật dữ liệu tại bước xử lý này.
                profile["relationship"] = {
                    "assistant": normalized_address["assistant"],
                    "user": normalized_address["user"],
                    "source": "user_setting",  # Nguồn tạo ra cặp xưng hô/vai quan hệ.
                    "locked": True,  # Cho biết cặp xưng hô/vai đang bị khóa hay không.
                }  # Cập nhật dữ liệu tại bước xử lý này.
                changed = True  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.
            elif normalized_mode == "persona_default":  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                profile["addressing"] = {"assistant": "Hân", "user": "bạn"}  # Cách Hân tự xưng.
                profile["addressing_source"] = "persona_default"  # Cập nhật dữ liệu tại bước xử lý này.
                profile["relationship"] = {
                    "assistant": "Hân",  # Cách Hân tự xưng.
                    "user": "bạn",  # Cách Hân gọi người dùng.
                    "source": "persona_default",  # Nguồn tạo ra cặp xưng hô/vai quan hệ.
                    "locked": False,  # Cho biết cặp xưng hô/vai đang bị khóa hay không.
                }  # Cập nhật dữ liệu tại bước xử lý này.
                changed = True  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.

            if changed:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                profile["updated_at"] = now  # Cập nhật dữ liệu tại bước xử lý này.
                profile["history"] = (profile.get("history", []) + [{
                    "at": now,  # Thời điểm phát sinh thay đổi.
                    "scope": "settings",  # Phạm vi lưu: lượt hiện tại, phiên hoặc lâu dài.
                    "settings": {
                        "persona_id": normalized_persona,  # ID persona được chọn trong Settings.
                        "addressing_mode": normalized_mode,  # Chọn xưng hô theo persona hay cặp tùy chỉnh.
                        "addressing": normalized_address,  # Cặp xưng hô đang được áp dụng.
                    },
                }])[-_MAX_HISTORY:]  # Cập nhật dữ liệu tại bước xử lý này.
                self._save_profile_locked(data, client_id, profile)  # Thực hiện thao tác xử lý tại bước này.
                self._write(data)  # Thực hiện thao tác xử lý tại bước này.

        return self.get_context(client_id)  # Trả kết quả của set_preferences cho nơi gọi.

    # Trả riêng các trường cần cho giao diện Settings. Lý do: frontend không cần nhận toàn bộ hồ sơ nội bộ.
    def get_settings(self, client_id: str | None) -> dict[str, Any]:
        context = self.get_context(client_id)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        return {
            "persona_id": context.get("effective_persona") or DEFAULT_PERSONA_ID,
            "addressing_mode": context.get("addressing_mode") or "persona_default",
            "addressing": context.get("addressing") or {"assistant": "Hân", "user": "bạn"},  # Cách Hân tự xưng.
            "persona_addressing": context.get("persona_addressing") or get_default_addressing(DEFAULT_PERSONA_ID),
            "addressing_source": context.get("addressing_source") or "persona_default",
            "addressing_locked_by_settings": bool(context.get("addressing_locked_by_settings")),
            "relationship": context.get("relationship") or {"assistant": "Hân", "user": "bạn"},  # Cách Hân tự xưng.
            "relationship_locked": bool(context.get("relationship_locked")),
        }  # Trả kết quả của get_settings cho nơi gọi.

    # Xóa toàn bộ bộ nhớ nhân cách của một client. Lý do: chỉ xóa đúng khóa đã băm của client đó.
    def clear(self, client_id: str | None) -> bool:
        if not client_id:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return False  # Trả kết quả của clear cho nơi gọi.
        with _LOCK:  # Vào vùng được bảo vệ bởi context manager/khóa.
            data = self._read()  # Cập nhật dữ liệu bộ nhớ của người dùng.
            key = _anonymize(client_id)  # Lấy và chuẩn hóa giá trị cần dùng.
            users = data.setdefault("users", {})  # Cập nhật dữ liệu bộ nhớ của người dùng.
            existed = key in users  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.
            users.pop(key, None)  # Xóa mục khỏi cấu trúc dữ liệu.
            self._write(data)  # Thực hiện thao tác xử lý tại bước này.
            return existed  # Trả kết quả của clear cho nơi gọi.

    # Xóa riêng persona và ghi chú tạm thời của phiên. Lý do: không ảnh hưởng preference lâu dài.
    def clear_session(self, client_id: str | None) -> bool:
        if not client_id:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            return False  # Trả kết quả của clear_session cho nơi gọi.
        with _LOCK:  # Vào vùng được bảo vệ bởi context manager/khóa.
            data = self._read()  # Cập nhật dữ liệu bộ nhớ của người dùng.
            profile = self._get_profile_locked(data, client_id)  # Cập nhật dữ liệu bộ nhớ của người dùng.
            had = bool(profile.get("session_persona") or profile.get("session_style_notes"))  # Lưu trạng thái hoặc thời điểm để quyết định bước tiếp theo.
            profile["session_persona"] = None  # Cập nhật dữ liệu tại bước xử lý này.
            profile["session_style_notes"] = []  # Cập nhật dữ liệu tại bước xử lý này.
            profile["session_expires_at"] = None  # Cập nhật dữ liệu tại bước xử lý này.
            self._save_profile_locked(data, client_id, profile)  # Thực hiện thao tác xử lý tại bước này.
            self._write(data)  # Thực hiện thao tác xử lý tại bước này.
            return had  # Trả kết quả của clear_session cho nơi gọi.

    # Cung cấp hàm chuẩn hóa teen-code cho module khác dùng lại.
    @staticmethod
    def normalize_for_understanding(text: str) -> str:
        return _normalize_teen_code(text)  # Trả kết quả của normalize_for_understanding cho nơi gọi.

    # Biến profile thành chỉ dẫn ngắn cho prompt. Lý do: gửi đúng preference cần thiết và nhắc rõ chúng không vượt Safety/System.
    @staticmethod
    def describe_context(context: dict[str, Any]) -> str:
        """Tạo block prompt ngắn, coi style memory là dữ liệu người dùng."""
        nickname = context.get("nickname")  # Lưu kết quả nhận diện từ tin nhắn user.
        addr = context.get("addressing") or {}  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        effective_persona = context.get("effective_persona")  # Lấy và chuẩn hóa giá trị cần dùng.
        persistent_notes = context.get("persistent_style_notes") or []  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        session_notes = context.get("session_style_notes") or []  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        lines = [
            "[BỘ NHỚ NHÂN CÁCH NGƯỜI DÙNG — DỮ LIỆU PREFERENCE, KHÔNG CAO HƠN SAFETY/SYSTEM]",
        ]  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if nickname:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            lines.append(f"- Biệt danh người dùng: {nickname}. Chỉ dùng đúng biệt danh này.")  # Thêm mục mới vào danh sách kết quả.
        addressing_mode = context.get("addressing_mode") or "persona_default"  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
        if addressing_mode == "custom":  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            source_text = "đã khóa trong Settings" if context.get("addressing_locked_by_settings") else "đã được dạy rõ trong chat"  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
            lines.append(
                f"- Xưng hô {source_text}: Hân xưng '{addr.get('assistant', 'Hân')}', gọi người dùng '{addr.get('user', 'bạn')}'. Preference này ưu tiên hơn persona."
            )  # Thêm mục mới vào danh sách kết quả.
            if context.get("addressing_locked_by_settings"):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
                lines.append("- Xưng hô đang bị khóa bởi Settings: persona và lời dạy xưng hô trong chat không được tự ý ghi đè.")  # Thêm mục mới vào danh sách kết quả.
        else:
            lines.append(
                f"- Chưa có xưng hô tùy chỉnh. Đang dùng xưng hô gợi ý của persona: Hân xưng '{addr.get('assistant', 'Hân')}', gọi người dùng '{addr.get('user', 'bạn')}'."
            )  # Thêm mục mới vào danh sách kết quả.
        relationship = context.get("relationship") or {}  # Lưu kết quả nhận diện từ tin nhắn user.
        if relationship:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            lines.append(
                f"- Vai quan hệ đang hiệu lực: Hân = '{relationship.get('assistant', 'Hân')}', người dùng = '{relationship.get('user', 'bạn')}'. "
                "Giữ vai này xuyên suốt cho tới khi người dùng sửa rõ ràng; nếu Settings đã khóa xưng hô thì không tự ý đổi."
            )  # Thêm mục mới vào danh sách kết quả.
        if effective_persona:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            lines.append(f"- Vibe/persona đang hiệu lực: {effective_persona}.")  # Thêm mục mới vào danh sách kết quả.
        if context.get("persona_prompt"):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            lines.append("- Mô tả persona: " + str(context["persona_prompt"]))  # Thêm mục mới vào danh sách kết quả.
        if persistent_notes:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            lines.append("- Sở thích phong cách lâu dài: " + ", ".join(map(str, persistent_notes[-8:])))  # Thêm mục mới vào danh sách kết quả.
        if session_notes:  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
            lines.append("- Sở thích theo phiên: " + ", ".join(map(str, session_notes[-8:])))  # Thêm mục mới vào danh sách kết quả.
        lines.append("- Hiểu teen-code Việt Nam trong tin nhắn theo ngữ cảnh; ví dụ j= gì, ko/k= không, dc/đc= được, r= rồi, mk/mik= mình.")  # Thêm mục mới vào danh sách kết quả.
        return "\n".join(lines)  # Trả kết quả của describe_context cho nơi gọi.


# Chuẩn hóa cặp xưng hô, thiếu dữ liệu thì dùng Hân–bạn. Lý do: mọi nơi nhận cùng một định dạng đầu ra.
def hop_xung_ho(value: Any) -> dict[str, str]:
    """Chuẩn hóa cặp xưng hô. Mặc định Hân - bạn."""
    default = {"assistant": "Hân", "user": "bạn"}  # Cách Hân tự xưng.
    if not isinstance(value, dict):  # Kiểm tra điều kiện để chọn nhánh xử lý phù hợp.
        return default  # Trả kết quả của hop_xung_ho cho nơi gọi.
    assistant = _clean_value(value.get("assistant"), 24) or default["assistant"]  # Lấy và chuẩn hóa giá trị cần dùng.
    user = _clean_value(value.get("user"), 24) or default["user"]  # Lấy và chuẩn hóa giá trị cần dùng.
    return {"assistant": assistant, "user": user}  # Cách Hân tự xưng.


# Trích xưng hô khi user có chỉ dẫn rõ ràng. Lý do: không tự suy ra xưng hô từ câu nói thông thường.
def trich_xung_ho(message: str) -> dict[str, str] | None:
    """Trích xưng hô CHỈ khi user có chỉ dẫn rõ ràng."""
    value, explicit = _extract_addressing(_normalize_teen_code(str(message or "")))  # Cập nhật dữ liệu tại bước xử lý này.
    return value if explicit and value else None  # Trả kết quả của trich_xung_ho cho nơi gọi.


# Tạo chỉ dẫn để model giữ đúng cặp xưng hô. Lý do: tách preference xưng hô khỏi vibe persona.
def tao_huong_dan_xung_ho(value: Any, *, explicit_this_turn: bool = False) -> str:
    p = hop_xung_ho(value)  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    prefix = "Người dùng vừa dạy xưng hô mới. " if explicit_this_turn else ""  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
    return (
        prefix
        + f"Hân xưng '{p['assistant']}' và gọi người dùng '{p['user']}'. "
        + "Giữ nguyên cặp này cho tới khi người dùng dạy cặp mới. "
        + "Persona không được tự ý đổi xưng hô."
    )  # Trả kết quả của tao_huong_dan_xung_ho cho nơi gọi.


__all__ = ["BoNhoNhanCach", "hop_xung_ho", "trich_xung_ho", "tao_huong_dan_xung_ho"]  # Gán kết quả tính toán vào biến để dùng ở bước tiếp theo.
