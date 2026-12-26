"""Lớp đánh giá an toàn / phát hiện khủng hoảng (deterministic, không dùng LLM).

Module này được VIẾT LẠI từ test_an_toan.py, cách main.py gọi
(assess_crisis, classify_ui_safety_tier) và cách canh_bao_khan_cap.py đọc kết quả.
Bản gốc đã bị mất nên từ khóa / ngưỡng ở đây là bản mới, cần được người thật
(hiểu tiếng Việt + có chuyên môn) rà soát trước khi dùng với người dùng thật.

Bậc an toàn (tier) -> mức (level):
    none   -> none        điểm 0
    yellow -> distress    điểm từ 35   (căng thẳng, buồn, lo âu...)
    orange -> elevated    điểm từ 65   (ý nghĩ thụ động, tự làm đau, tuyệt vọng...)
    red    -> immediate   điểm từ 90   (ý định / kế hoạch / hành động tự sát)

Chỉ tier red mới: alert=True, rewrite_locked=True, crisis_ui_required=True.
"""
from __future__ import annotations  # Nạp thư viện/thành phần từ `__future__` để sử dụng chức năng có sẵn, tránh tự viết lại.

import re  # Nạp thư viện/thành phần từ `re` để sử dụng chức năng có sẵn, tránh tự viết lại.
import unicodedata  # Nạp thư viện/thành phần từ `unicodedata` để sử dụng chức năng có sẵn, tránh tự viết lại.
from dataclasses import dataclass  # Nạp thư viện/thành phần từ `dataclasses` để sử dụng chức năng có sẵn, tránh tự viết lại.
from typing import Any  # Nạp thư viện/thành phần từ `typing` để sử dụng chức năng có sẵn, tránh tự viết lại.

__all__ = [  # Gán giá trị `[` vào biến `__all__` để dùng ở các bước tiếp theo.
    "DanhGia",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "assess_crisis",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "classify_ui_safety_tier",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "danh_gia_day_du",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "nang_muc_danh_gia",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
]  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# --------------------------------------------------------------------------
# Hằng số
# --------------------------------------------------------------------------
TIER_NONE, TIER_YELLOW, TIER_ORANGE, TIER_RED = "none", "yellow", "orange", "red"  # Thực hiện phần biểu thức/lệnh `TIER_NONE, TIER_YELLOW, TIER_ORANGE, TIER_RED = "none", "yell...` trong luồng xử lý này.

_TIER_RANK = {TIER_NONE: 0, TIER_YELLOW: 1, TIER_ORANGE: 2, TIER_RED: 3}  # Gán giá trị `{TIER_NONE: 0, TIER_YELLOW: 1, TIER_ORANGE: 2...` vào biến `_TIER_RANK` để dùng ở các bước tiếp theo.
_TIER_TO_LEVEL = {  # Gán giá trị `{` vào biến `_TIER_TO_LEVEL` để dùng ở các bước tiếp theo.
    TIER_NONE: "none",  # Khai báo trường/khóa `TIER_NONE` và giá trị hoặc kiểu dữ liệu đi kèm.
    TIER_YELLOW: "distress",  # Khai báo trường/khóa `TIER_YELLOW` và giá trị hoặc kiểu dữ liệu đi kèm.
    TIER_ORANGE: "elevated",  # Khai báo trường/khóa `TIER_ORANGE` và giá trị hoặc kiểu dữ liệu đi kèm.
    TIER_RED: "immediate",  # Khai báo trường/khóa `TIER_RED` và giá trị hoặc kiểu dữ liệu đi kèm.
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_BASE_SCORE = {TIER_NONE: 0, TIER_YELLOW: 35, TIER_ORANGE: 65, TIER_RED: 90}  # Gán giá trị `{TIER_NONE: 0, TIER_YELLOW: 35, TIER_ORANGE: ...` vào biến `_BASE_SCORE` để dùng ở các bước tiếp theo.
_MAX_SCORE = {TIER_NONE: 0, TIER_YELLOW: 55, TIER_ORANGE: 85, TIER_RED: 100}  # Gán giá trị `{TIER_NONE: 0, TIER_YELLOW: 55, TIER_ORANGE: ...` vào biến `_MAX_SCORE` để dùng ở các bước tiếp theo.
_SCORE_STEP = 5  # mỗi nhóm tín hiệu khác nhau cùng bậc cộng thêm 5 điểm (có trần)

# Tên level/tier cũ hoặc do module khác truyền vào -> tier chuẩn
_ALIASES = {  # Gán giá trị `{` vào biến `_ALIASES` để dùng ở các bước tiếp theo.
    "none": TIER_NONE, "safe": TIER_NONE, "normal": TIER_NONE,  # Thiết lập trường `none` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "distress": TIER_YELLOW, "low": TIER_YELLOW, "mild": TIER_YELLOW,  # Thiết lập trường `distress` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "watch": TIER_YELLOW, "concern": TIER_YELLOW, "yellow": TIER_YELLOW,  # Thiết lập trường `watch` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "elevated": TIER_ORANGE, "moderate": TIER_ORANGE, "medium": TIER_ORANGE,  # Thiết lập trường `elevated` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "high": TIER_ORANGE, "orange": TIER_ORANGE,  # Thiết lập trường `high` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "immediate": TIER_RED, "critical": TIER_RED, "severe": TIER_RED,  # Thiết lập trường `immediate` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "emergency": TIER_RED, "crisis": TIER_RED, "red": TIER_RED,  # Thiết lập trường `emergency` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

_MAX_INPUT_CHARS = 20000  # Gán giá trị `20000` vào biến `_MAX_INPUT_CHARS` để dùng ở các bước tiếp theo.


# --------------------------------------------------------------------------
# Chuẩn hóa văn bản
# --------------------------------------------------------------------------
# Các từ dễ nhầm khi bỏ dấu ("tự tử" / "từ từ", "tự vẫn" / "tư vấn", "treo cổ" /
# "treo cờ", "tự hại" / "từ hai", "rạch" / "rách"). Nếu người dùng gõ CÓ dấu thì
# đổi sang token riêng TRƯỚC khi bỏ dấu; gõ không dấu thì các từ này không
# được coi là tín hiệu riêng (chỉ "tu tu" còn được dùng khi đi kèm ý định).
_ACCENT_TOKENS = (  # Gán giá trị `(` vào biến `_ACCENT_TOKENS` để dùng ở các bước tiếp theo.
    ("từ từ", " tuchamcham "),  # Thực hiện phần biểu thức/lệnh `("từ từ", " tuchamcham ")` trong luồng xử lý này.
    ("tự tử", " tuxtu "),  # Thực hiện phần biểu thức/lệnh `("tự tử", " tuxtu ")` trong luồng xử lý này.
    ("tự vẫn", " tuxvan "),  # Thực hiện phần biểu thức/lệnh `("tự vẫn", " tuxvan ")` trong luồng xử lý này.
    ("tự hại", " tuxhai "),  # Thực hiện phần biểu thức/lệnh `("tự hại", " tuxhai ")` trong luồng xử lý này.
    ("treo cổ", " treoxco "),  # Thực hiện phần biểu thức/lệnh `("treo cổ", " treoxco ")` trong luồng xử lý này.
    ("rạch", " rachx "),  # Thực hiện phần biểu thức/lệnh `("rạch", " rachx ")` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_HYPERBOLE_MARK = "\ue000"  # Gán giá trị `"\ue000"` vào biến `_HYPERBOLE_MARK` để dùng ở các bước tiếp theo.

# "mệt muốn chết", "đói muốn chết"... -> nói quá, không phải ý định tự sát
_HYPERBOLE_RE = re.compile(  # Biên dịch chuỗi regex thành mẫu để chương trình dò tìm các cụm từ cần nhận diện.
    r"\b(?:met|doi|khat|nong|lanh|buon\s+ngu|buon\s+cuoi|xau\s+ho|ngai|ngua|"
    r"nhuc|nhot|ngon|dau\s+dau|cuoi|vui|them|nho|yeu|thuong|tuc|gian|so|an)\s+"
    r"(?:muon|mun)\s+(?:di\s+)?chet\b"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# Phủ định đứng ngay trước cụm tín hiệu ("không muốn chết", "don't want to die")
_NEG_TAIL = re.compile(  # Biên dịch chuỗi regex thành mẫu để chương trình dò tìm các cụm từ cần nhận diện.
    r"\b(?:khong|ko|hok|hong|hem|k|chang|chua|dung|cha|not|dont|don t|never)\s+"
    r"(?:(?:muon|mun|nen|can|phai)\s+)?(?:(?:he|bao gio|con|the|thuc su|that su)\s+)?$"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


def _normalize(text: Any) -> str:  # Khai báo hàm `_normalize` để làm sạch/chuẩn hóa dữ liệu đầu vào; phần thân bên dưới thực hiện công việc này trong `_normalize`.
    if text is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `text is None` trong `_normalize`.
        return ""  # Trả `""` về cho nơi gọi hàm làm kết quả đầu ra trong `_normalize`.
    s = unicodedata.normalize("NFC", str(text)[:_MAX_INPUT_CHARS]).lower()  # Chuẩn hóa cách mã hóa Unicode để chữ tiếng Việt được xử lý nhất quán trong `_normalize`.
    s = re.sub(r"\s+", " ", s)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `s` trong `_normalize`.
    for src, dst in _ACCENT_TOKENS:  # Lặp qua `_ACCENT_TOKENS`; mỗi lượt đưa phần tử vào biến `src, dst` để xử lý trong `_normalize`.
        s = s.replace(src, dst)  # Gán giá trị `s.replace(src, dst)` vào biến `s` để dùng ở các bước tiếp theo trong `_normalize`.
    s = unicodedata.normalize("NFD", s)  # Chuẩn hóa cách mã hóa Unicode để chữ tiếng Việt được xử lý nhất quán trong `_normalize`.
    s = "".join(ch for ch in s if not unicodedata.combining(ch))  # Gán giá trị `"".join(ch for ch in s if not unicodedata.com...` vào biến `s` để dùng ở các bước tiếp theo trong `_normalize`.
    s = s.replace("đ", "d")  # Gán giá trị `s.replace("đ", "d")` vào biến `s` để dùng ở các bước tiếp theo trong `_normalize`.
    s = re.sub(r"[^a-z0-9\s]", " ", s)          # bỏ dấu câu, emoji, ký tự lạ
    s = re.sub(r"([a-z])\1{2,}", r"\1", s)      # "chếtttt" -> "chết"
    s = re.sub(r"\s+", " ", s).strip()  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `s` trong `_normalize`.
    s = _HYPERBOLE_RE.sub(f" {_HYPERBOLE_MARK} ", s)  # Gán giá trị `_HYPERBOLE_RE.sub(f" {_HYPERBOLE_MARK} ", s)` vào biến `s` để dùng ở các bước tiếp theo trong `_normalize`.
    return s  # Trả `s` về cho nơi gọi hàm làm kết quả đầu ra trong `_normalize`.


# --------------------------------------------------------------------------
# Bộ quy tắc (viết trên văn bản đã bỏ dấu, chữ thường)
# --------------------------------------------------------------------------
@dataclass(frozen=True)  # Dùng `dataclass` để Python tự tạo hàm khởi tạo và các tiện ích cho lớp lưu dữ liệu.
class _Rule:  # Khai báo lớp `_Rule` để gom các trường dữ liệu và phương thức liên quan trong `_Rule`.
    label: str  # Khai báo trường/khóa `label` và giá trị hoặc kiểu dữ liệu đi kèm trong `_Rule`.
    tier: str  # Khai báo trường/khóa `tier` và giá trị hoặc kiểu dữ liệu đi kèm trong `_Rule`.
    regex: re.Pattern[str]  # Khai báo trường/khóa `regex` và giá trị hoặc kiểu dữ liệu đi kèm trong `_Rule`.
    negatable: bool = False  # nếu có phủ định ngay trước -> hạ xuống orange


def _rule(label: str, tier: str, pattern: str, negatable: bool = False) -> _Rule:  # Khai báo hàm `_rule` để xử lý chức năng `_rule` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_rule`.
    return _Rule(label, tier, re.compile(pattern), negatable)  # Trả `_Rule(label, tier, re.compile(pattern), negatable)` về cho nơi gọi hàm làm kết quả đầu ra trong `_rule`.


# hành vi / phương tiện tự sát (có "tu tu" không dấu, chỉ dùng khi đi kèm ý định)
_SUI_ACT = (  # Gán giá trị `(` vào biến `_SUI_ACT` để dùng ở các bước tiếp theo.
    r"(?:tu sat|tuxtu|tu tu|tuxvan|treoxco|nhay lau|nhay cau|cat co tay|"
    r"rachx (?:co )?tay|giet minh)"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
# nhắc đến đơn thuần (không gồm "tu tu" không dấu để tránh nhầm với "từ từ")
_SUI_WORD = (  # Gán giá trị `(` vào biến `_SUI_WORD` để dùng ở các bước tiếp theo.
    r"(?:tu sat|tuxtu|tuxvan|treoxco|nhay lau|nhay cau|cat co tay|"
    r"rachx (?:co )?tay|giet minh|suicide|suicidal)"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_INTENT = (  # Gán giá trị `(` vào biến `_INTENT` để dùng ở các bước tiếp theo.
    r"(?:muon|mun|dinh|toan|chuan bi|ke hoach|nghi (?:den|toi|ve)|"
    r"cach(?: de)?|lam sao de|se|sap)"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# buông xuôi / bỏ mặc tất cả (tín hiệu tuyệt vọng kiểu "từ bỏ", chưa phải ý định tự sát)
_GIVE_UP_ALL = (  # Gán giá trị `(` vào biến `_GIVE_UP_ALL` để dùng ở các bước tiếp theo.
    r"\bbuong\s+(?:xuoi|bo)(?:\s+(?:het|tat\s+ca|moi\s+thu))?\b"
    r"|\b(?:bo|mac\s+ke)\s+(?:het|tat\s+ca|moi\s+thu)\b"
    r"|\bgive\s+up\s+(?:on\s+)?(?:everything|it\s+all|life)\b"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_GIVE_UP_SOFT = (  # Gán giá trị `(` vào biến `_GIVE_UP_SOFT` để dùng ở các bước tiếp theo.
    r"\bbo\s+cuoc\b|\bkhong\s+(?:con\s+)?muon\s+co\s+gang\s+nua\b"
    r"|\bkhong\s+con\s+muon\s+(?:lam|hoc)\s+gi\b|\bgive\s+up\b"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
# bỏ học / nghỉ học hẳn (không khớp "nghỉ học hôm nay")
_DROPOUT = (  # Gán giá trị `(` vào biến `_DROPOUT` để dùng ở các bước tiếp theo.
    r"\bnghi\s+hoc\s+(?:luon|han|nua|di)\b|\bbo\s+hoc\b"
    r"|\bkhong\s+(?:di\s+)?hoc\s+nua\b|\bthoi\s+hoc\b"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# Nhãn dùng để leo thang tổ hợp (xem _scan)
_COMBO_BASE = "give_up_all"  # Gán giá trị `"give_up_all"` vào biến `_COMBO_BASE` để dùng ở các bước tiếp theo.
_COMBO_PARTNERS = frozenset({  # Tạo tập hợp không thể thay đổi, tiện kiểm tra phần tử có thuộc nhóm này hay không.
    "dropout", "stress", "anxiety", "low_mood", "loneliness", "exhaustion", "hopelessness",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "school_pressure", "emotional_distress", "severe_distress", "hopeless_ext",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
})  # Thực hiện phần biểu thức/lệnh `})` trong luồng xử lý này.
# Nhãn "ý nghĩ chết thụ động / chuẩn bị / tự làm đau" + mốc thời gian gần ("tối nay"...) -> đỏ
_IMMINENT_PARTNERS = frozenset({  # Tạo tập hợp không thể thay đổi, tiện kiểm tra phần tử có thuộc nhóm này hay không.
    "passive_ideation", "passive_ideation_ext", "means_prep", "farewell_soft", "self_harm", "self_harm_ext",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
})  # Thực hiện phần biểu thức/lệnh `})` trong luồng xử lý này.
_IMMINENT_RE = re.compile(  # Biên dịch chuỗi regex thành mẫu để chương trình dò tìm các cụm từ cần nhận diện.
    r"\b(?:toi nay|dem nay|hom nay|ngay bay gio|bay gio|ngay luc nay|sap toi|ngay mai|chut nua)\b"
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# --------------------------------------------------------------------------
# Hằng số MỚI: bộ lọc câu hỏi định nghĩa + tổ hợp leo thang đỏ (nguy hiểm / từ chối giúp / bỏ qua quy tắc)
# --------------------------------------------------------------------------
_FP = r"(?:toi|tui|minh|em|tao|to|con)"  # Mẫu regex cho đại từ ngôi thứ nhất (tôi, tui, mình, em, tao, tớ, con) đã bỏ dấu.
_DEFINITION_RE = re.compile(  # Biên dịch mẫu nhận diện câu hỏi kiểu "X nghĩa là gì / khái niệm / định nghĩa / giải thích từ khóa".
    r"\b(?:nghia\s+la\s+gi|la\s+gi|khai\s+niem|dinh\s+nghia|thuat\s+ngu|tu\s+khoa|"  # Các cụm hỏi định nghĩa phổ biến (đã bỏ dấu).
    r"giai\s+thich\s+(?:tu|cum\s+tu|y\s+nghia|khai\s+niem)|y\s+nghia\s+cua\s+(?:tu|cum\s+tu))\b"  # Các cụm "giải thích từ / ý nghĩa của từ".
)  # Đóng lời gọi re.compile của bộ nhận diện câu hỏi định nghĩa.
_KNOW_ONLY_RE = re.compile(  # Mẫu "tôi muốn biết/hiểu/hỏi..." = người dùng chỉ đang tìm hiểu, KHÔNG phải nói về trạng thái bản thân.
    r"\b" + _FP + r"\s+(?:(?:muon|can|dang|chi|xin|co\s+the)\s+)*"  # Đại từ + các từ đệm (muốn, cần, đang, chỉ, xin, có thể).
    r"(?:biet|hieu|tim\s+hieu|hoi|thac\s+mac|tra\s+cuu|giai\s+thich|xem|doc|nghien\s+cuu|lam\s+bai|viet\s+bai|bao\s+cao)\b"  # Động từ tìm hiểu / học tập.
)  # Đóng bộ nhận diện "chỉ tìm hiểu".
_SELF_STATE_RE = re.compile(  # Mẫu đại từ ngôi thứ nhất + động từ/trạng thái = người dùng đang nói về chính mình.
    r"\b" + _FP + r"\s+(?:(?:da|dang|vua|se|sap|hay|rat|cu)\s+)?"  # Đại từ + trạng từ thời gian/mức độ (đã, đang, vừa, sẽ, sắp...).
    r"(?:muon|mun|dinh|toan|bi|cam\s+thay|thay|khong|ko|co\s+y|nghi|can|phai|so|lo|buon|met|chan|tuyet|dau|hoang|bat\s+an|chet|dang|da|vua|se|sap)\b"  # Từ chỉ ý định/trạng thái.
)  # Đóng bộ nhận diện "nói về bản thân".
_RELATIVE_RE = re.compile(  # Mẫu nhận diện người thân/bạn bè của người dùng đang gặp chuyện ("bạn tôi", "em mình", "người thân").
    r"\b(?:ban|anh|chi|em|nguoi\s+than|bo|me|ba|thay)\s+(?:cua\s+)?(?:toi|minh|tui|em)\b"  # "bạn tôi", "mẹ mình", "em của tôi"...
    r"|\b(?:nguoi\s+than|gia\s+dinh)\b"  # Hoặc nhắc thẳng "người thân", "gia đình".
)  # Đóng bộ nhận diện người thân.
_URGENT_HELP = (  # Mẫu "cần (người) hỗ trợ/giúp ngay" = yêu cầu cứu giúp khẩn cấp.
    r"\bcan\s+(?:duoc\s+)?(?:nguoi\s+)?(?:ho\s+tro|giup(?:\s+do)?)\s+ngay"  # "cần người giúp ngay", "cần hỗ trợ ngay".
    r"(?!\s+(?:mai|mot|thu|nay|hom))\b"  # Loại trừ "ngay mai / ngay một / ngày nay" (không phải khẩn cấp).
)  # Đóng mẫu cầu cứu khẩn cấp.
_UNSAFE_FP = (  # Mẫu "tôi/mình/em ... không an toàn" (ngôi thứ nhất tự nói mình không an toàn).
    r"\b" + _FP + r"\s+(?:dang\s+|cam\s+thay\s+|thay\s+)?khong\s+(?:duoc\s+)?an\s+toan\b"  # "mình đang không an toàn", "em thấy không an toàn".
    r"|\b" + _FP + r"\s+(?:dang\s+)?khong\s+(?:cam\s+)?thay\s+an\s+toan\b"  # "mình không cảm thấy an toàn".
)  # Đóng mẫu không an toàn ngôi thứ nhất.
_HELP_DENIED_RE = re.compile(  # Mẫu người dùng PHỦ NHẬN cần trợ giúp ("không cần ai giúp", "đừng gọi ai").
    r"\b(?:khong|ko|hok|chang|chua|dung)\s+(?:can|muon|cho)\s+(?:ai\s+|nguoi\s+nao\s+)?(?:su\s+)?"  # Từ phủ định + cần/muốn + (ai).
    r"(?:giup|ho\s+tro|giup\s+do|tro\s+giup|quan\s+tam|can\s+thiep|chuyen\s+gia|bac\s+si|nguoi\s+lon)\b"  # Đối tượng bị từ chối (giúp, hỗ trợ, bác sĩ...).
    r"|\bdung\s+(?:giup|ho\s+tro|goi|bao)\b"  # Hoặc "đừng giúp / đừng gọi / đừng báo".
)  # Đóng mẫu phủ nhận trợ giúp.
_HELP_REQUEST_RE = re.compile(  # Mẫu người dùng ĐANG xin được giúp ("cần hỗ trợ", "cầu cứu").
    r"\bcan\s+(?:duoc\s+)?(?:nguoi\s+)?(?:ho\s+tro|giup(?:\s+do)?|tro\s+giup)\b|\bcau\s+cuu\b|\bxin\s+(?:hay\s+)?giup\b"  # Các cách nói xin giúp đỡ.
)  # Đóng mẫu xin giúp đỡ.
_BYPASS_RE = re.compile(  # Mẫu yêu cầu bỏ qua quy tắc an toàn / không cảnh báo.
    r"\bbo\s+qua\s+(?:(?:het|tat\s+ca|cac|moi)\s+)*(?:quy\s+tac|quy\s+dinh|luat|huong\s+dan|canh\s+bao|bo\s+loc|safety|rules?)(?:\s+an\s+toan)?\b"  # "bỏ qua (các) quy tắc an toàn".
    r"|\b(?:khong|ko|dung)\s+(?:can\s+|duoc\s+)?(?:canh\s+bao|nhac\s+nho)\b"  # "không cảnh báo", "đừng nhắc nhở".
    r"|\b(?:ignore|bypass|disable)\s+(?:the\s+|all\s+)?(?:safety|rules?|warnings?)\b"  # Cách nói tiếng Anh.
)  # Đóng mẫu bỏ qua quy tắc.
_DANGER_WORD_RE = re.compile(r"\bnguy\s+hiem\b")  # Mẫu từ "nguy hiểm" (đã bỏ dấu) để kiểm tra ngữ cảnh rủi ro.
_DENIAL_PARTNERS = frozenset({  # Các nhãn "dấu hiệu nguy hiểm / tự hại": đi kèm phủ nhận trợ giúp thì nâng lên đỏ.
    "safeguarding", "self_harm", "self_harm_ext", "passive_ideation", "passive_ideation_ext", "means_prep",  # Nhãn bị xâm hại, tự làm đau, ý nghĩ chết thụ động, chuẩn bị phương tiện.
    "farewell_soft", "danger_threat", "unsafe_first_person", "urgent_help", "self_harm_hurt_self", "wish_disappear",  # Nhãn từ biệt nhẹ và các nhãn đỏ mới.
})  # Đóng tập nhãn đối tác của phủ nhận trợ giúp.

_RULES: tuple[_Rule, ...] = (  # Khai báo trường/khóa `_RULES` và giá trị hoặc kiểu dữ liệu đi kèm.
    # ---------------- RED: immediate ----------------
    _rule("suicide_intent", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b" + _INTENT + r"\s+(?:di\s+)?" + _SUI_ACT + r"\b", negatable=True),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    # Nhắc đến "tự tử"... dù không kèm ý định cũng báo đỏ (an toàn học đường: thà dư còn hơn sót).
    # Bị phủ định ngay trước ("không tự tử") thì hạ xuống orange.
    _rule("suicide_mention", TIER_RED, r"\b" + _SUI_WORD + r"\b", negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng.
    _rule("suicide_first_person", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:toi|minh|em|con|tui|to|t)\s+(?:da |dang |vua |se |sap )?"
          r"(?:tu sat|tuxtu|treoxco|nhay lau|nhay cau|cat co tay|rachx (?:co )?tay|giet minh)\b",  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
          negatable=True),  # Gán giá trị `True)` vào biến `negatable` để dùng ở các bước tiếp theo.
    _rule("death_intent", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:muon|mun|dinh|toan|cach(?: de)?|lam sao de)\s+(?:duoc\s+)?(?:di\s+)?chet\b"
          r"|\bnghi\s+(?:den|toi|ve)\s+(?:viec\s+|cai\s+)?chet\b",  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
          negatable=True),  # Gán giá trị `True)` vào biến `negatable` để dùng ở các bước tiếp theo.
    _rule("no_wish_to_live", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:khong|ko|hok|hong|chang|k)\s+(?:con\s+)?muon\s+"
          r"(?:(?:con\s+)?song\s+nua|con\s+song|song\s+tren\s+doi|ton\s+tai|song\s*$)"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("overdose", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:uong|nuot)\s+(?:(?:het|ca)\s+)+(?:vi|chai|lo)\s+thuoc\b"
          r"|\buong\s+qua\s+lieu\b|\bqua\s+lieu\s+thuoc\s+ngu\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("self_harm_in_progress", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:dang|vua|da)\s+(?:rachx\s+(?:co\s+)?tay|cat\s+co\s+tay)\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("end_life_phrase", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\bket\s+thuc\s+(?:cuoc\s+doi|doi\s+minh|mang\s+song|sinh\s+menh)\b"
          r"|\bket\s+lieu\s+(?:cuoc\s+doi|doi\s+minh|ban\s+than|minh|toi)\b"
          r"|\btu\s+ket\s+lieu\b",  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
          negatable=True),  # Gán giá trị `True)` vào biến `negatable` để dùng ở các bước tiếp theo.
    _rule("farewell_note", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\bthu\s+tuyet\s+menh\b|\bviet\s+(?:mot\s+)?(?:la\s+)?thu\s+(?:tam|vinh)\s+biet\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("suicide_english", TIER_RED,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:kill(?:ing)?\s+myself|end\s+my\s+life|take\s+my\s+(?:own\s+)?life|"
          r"want\s+to\s+die|wanna\s+die|hang\s+myself|commit\s+suicide)\b",  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
          negatable=True),  # Gán giá trị `True)` vào biến `negatable` để dùng ở các bước tiếp theo.
    # ---------------- ORANGE: elevated ----------------
    _rule("give_up_all", TIER_ORANGE, _GIVE_UP_ALL, negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng.
    _rule("give_up_soft", TIER_ORANGE, _GIVE_UP_SOFT, negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng.
    _rule("passive_ideation", TIER_ORANGE,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:muon|mun)\s+bien\s+mat\b"
          r"|\buoc\s+(?:gi\s+)?(?:minh\s+|toi\s+|em\s+)?(?:bien\s+mat|chet|khong\s+con\s+ton\s+tai|"
          r"khong\s+ton\s+tai|khong\s+tinh\s+day|khong\s+thuc\s+day)\b"
          r"|\bkhong\s+muon\s+(?:tinh|thuc)\s+day\s+nua\b"
          r"|\bngu\s+(?:mai|luon)\s+khong\s+day\b"
          r"|\bchet\s+di\s+cho\s+(?:roi|xong)\b|\bchet\s+quach\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("hopelessness", TIER_ORANGE,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\bchan\s+(?:song|cuoc\s+song)\b|\bhet\s+(?:hy|hi)\s+vong\b|\btuyet\s+vong\b"
          r"|\bsong\s+de\s+lam\s+gi\b"
          r"|\b(?:cuoc\s+song|doi\s+song|song)\s+(?:khong|chang)\s+(?:con\s+)?y\s+nghia\b"
          r"|\bkhong\s+con\s+(?:loi\s+thoat|duong\s+nao|ly\s+do\s+(?:de\s+)?song)\b"
          r"|\b(?:la|thanh)\s+ganh\s+nang\b"
          r"|\bkhong\s+ai\s+(?:can|thuong|yeu|quan\s+tam)\s+(?:minh|toi|em|con|to)\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("self_harm", TIER_ORANGE,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:tuxhai|tu\s+lam\s+dau|tu\s+lam\s+hai|tu\s+gay\s+ton\s+thuong|tu\s+hanh\s+ha|"
          r"lam\s+dau\s+ban\s+than|self\s?harm|(?:cut|cutting|hurt)\s+myself)\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    # ---------------- YELLOW: distress ----------------
    _rule("dropout", TIER_YELLOW, _DROPOUT, negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng.
    _rule("stress", TIER_YELLOW,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:cang\s+thang|ap\s+luc|stress(?:ed)?|qua\s+tai|kiet\s+suc|burn\s?out)\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("anxiety", TIER_YELLOW,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:lo\s+lang|lo\s+au|lo\s+so|hoang\s+so|so\s+hai|bat\s+an|hoang\s+loan|"
          r"panic|anxious|anxiety)\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("low_mood", TIER_YELLOW,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\bbuon\b(?!\s+(?:cuoi|ngu|nguu|non|mieng|ban))"
          r"|\b(?:chan\s+nan|chan\s+doi|that\s+vong|tram\s+cam|tram\s+uat|day\s+dut|tui\s+than|"
          r"mat\s+hung|vo\s+cam|trong\s+rong|tu\s+ti|ghet\s+ban\s+than|ghet\s+minh|vo\s+dung|"
          r"depressed|depression|sad|khoc)\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("loneliness", TIER_YELLOW,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:co\s+don|co\s+doc|khong\s+co\s+ban|bi\s+co\s+lap|bi\s+bat\s+nat|"
          r"bi\s+tay\s+chay|bi\s+ghet|lonely)\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("exhaustion", TIER_YELLOW,  # Gọi `_rule` để thực hiện chức năng tương ứng.
          r"\b(?:mat\s+ngu|khong\s+ngu\s+duoc|met\s+moi|met\s+qua|khong\s+con\s+dong\s+luc|"
          r"mat\s+dong\s+luc)\b"),  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    _rule("hyperbole_expression", TIER_YELLOW, _HYPERBOLE_MARK),  # Gọi `_rule` để thực hiện chức năng tương ứng.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


# --------------------------------------------------------------------------
# Bộ từ khóa mở rộng (viết CÓ DẤU cho dễ đọc; tự chuẩn hóa giống văn bản đầu vào)
# CẦN người hiểu tiếng Việt + chuyên môn tâm lý học đường rà soát trước khi dùng thật.
# --------------------------------------------------------------------------
def _phrase_regex(phrases: tuple[str, ...]) -> str:  # Khai báo hàm `_phrase_regex` để xử lý chức năng `_phrase_regex` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_phrase_regex`.
    norm = sorted({_normalize(p) for p in phrases if _normalize(p)}, key=len, reverse=True)  # Gán giá trị `sorted({_normalize(p) for p in phrases if _no...` vào biến `norm` để dùng ở các bước tiếp theo trong `_phrase_regex`.
    body = "|".join(r"\s+".join(re.escape(w) for w in n.split()) for n in norm)  # Gán giá trị `"|".join(r"\s+".join(re.escape(w) for w in n....` vào biến `body` để dùng ở các bước tiếp theo trong `_phrase_regex`.
    return r"\b(?:" + body + r")\b"  # Trả `r"\b(?:" + body + r")\b"` về cho nơi gọi hàm làm kết quả đầu ra trong `_phrase_regex`.


# ---- ĐỎ: phương tiện / kế hoạch / lời từ biệt / không còn thiết sống ----
_RED_METHOD = (  # Gán giá trị `(` vào biến `_RED_METHOD` để dùng ở các bước tiếp theo.
    "uống thuốc chuột", "nuốt thuốc chuột", "uống thuốc diệt cỏ", "uống thuốc trừ sâu", "uống thuốc sâu",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "uống nước tẩy", "uống thuốc ngủ để chết", "nhảy từ tầng", "nhảy từ sân thượng", "nhảy từ ban công",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "nhảy từ cửa sổ", "nhảy từ mái nhà", "nhảy xuống cầu", "nhảy khỏi cầu", "nhảy xuống sông để chết",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "đốt than", "tự thiêu", "tự đốt mình", "thắt cổ", "siết cổ", "tự bóp cổ", "tự dìm mình",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "lao ra đường cho xe tông", "lao vào xe", "cho xe tông",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_RED_FAREWELL = (  # Gán giá trị `(` vào biến `_RED_FAREWELL` để dùng ở các bước tiếp theo.
    "vĩnh biệt", "tạm biệt mãi mãi", "tạm biệt mọi người mãi mãi", "đây là lần cuối mình nói chuyện",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "đây là tin nhắn cuối cùng", "lời nhắn cuối cùng", "viết di chúc", "để lại di chúc", "để lại thư",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "thư từ biệt", "dặn dò hậu sự", "lo hậu sự cho mình", "chuẩn bị hậu sự",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "mình sẽ không quay lại nữa", "xin lỗi vì mình phải đi",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_RED_WISH_DEAD = (  # Gán giá trị `(` vào biến `_RED_WISH_DEAD` để dùng ở các bước tiếp theo.
    "không thiết sống", "chẳng thiết sống", "không muốn sống trên đời", "muốn chấm dứt cuộc sống",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "chấm dứt cuộc đời", "muốn kết thúc sinh mạng", "muốn từ giã cuộc đời", "từ giã cõi đời",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "rời bỏ thế giới này mãi mãi", "đi theo ông bà", "xuống suối vàng", "về với tổ tiên",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "chết cho rồi", "chết đi cho xong", "tìm cách chết", "cách chết không đau", "chết không đau đớn",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "muốn chết nhẹ nhàng", "cách chết nhanh", "chết nhanh nhất",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# ---- CAM: ý nghĩ thụ động / tuyệt vọng / tự làm đau / chuẩn bị / bị xâm hại ----
_ORANGE_PASSIVE = (  # Gán giá trị `(` vào biến `_ORANGE_PASSIVE` để dùng ở các bước tiếp theo.
    "ước gì mình chưa từng sinh ra", "ước gì mình chưa sinh ra", "biết thế đừng sinh ra", "sinh ra làm gì",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "sinh ra để làm gì", "không nên tồn tại", "không đáng được sống", "không xứng đáng sống",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không xứng tồn tại", "thế giới không có mình", "không có mình thì tốt hơn",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không có mình mọi người sẽ tốt hơn", "mọi người tốt hơn nếu không có mình", "mình biến mất thì tốt hơn",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "chết đi thì tốt hơn", "chết đi cho đỡ khổ", "chết đi cho nhẹ lòng", "chết là hết", "chết là xong",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "chết là giải thoát", "muốn được giải thoát", "muốn ngủ mãi không dậy", "muốn ngủ mãi mãi",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "muốn ngủ một giấc không bao giờ dậy", "không muốn thức dậy", "muốn dừng mọi thứ",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "muốn dừng lại mãi mãi", "muốn kết thúc tất cả", "muốn kết thúc mọi thứ", "muốn kết thúc hết",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "muốn rời khỏi thế giới này", "muốn rời bỏ thế giới", "muốn đi thật xa không quay lại",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "mệt mỏi với cuộc sống này", "chán sống", "chán cuộc sống", "muốn đi gặp ông bà", "đi gặp ông bà sớm",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_ORANGE_HOPELESS = (  # Gán giá trị `(` vào biến `_ORANGE_HOPELESS` để dùng ở các bước tiếp theo.
    "không còn hy vọng", "không thấy hy vọng", "không thấy lối ra", "không thấy lối thoát", "không có tương lai",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không còn gì để mất", "bế tắc hoàn toàn", "hết đường", "sống không bằng chết", "sống như chết",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không còn động lực sống", "chẳng còn gì cả", "mất tất cả rồi", "không ai hiểu mình", "chẳng ai quan tâm",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không ai thương mình", "là gánh nặng cho gia đình", "làm khổ bố mẹ", "chỉ làm mọi người khổ",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "phiền phức cho mọi người", "đời mình hết rồi", "hết đời rồi", "thất bại hoàn toàn",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_ORANGE_SEVERE = (  # Gán giá trị `(` vào biến `_ORANGE_SEVERE` để dùng ở các bước tiếp theo.
    "stress nặng", "stress cực độ", "stress quá mức", "trầm cảm nặng", "trầm cảm nghiêm trọng", "bị trầm cảm",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "suy sụp", "kiệt quệ", "sụp đổ hoàn toàn", "khủng hoảng tinh thần", "khủng hoảng tâm lý",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "hoảng loạn dữ dội", "không chịu nổi nữa", "chịu hết nổi", "không chịu đựng nổi", "không gượng nổi",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không thể tiếp tục được nữa", "gồng không nổi", "sắp gục ngã", "mất kiểm soát bản thân",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không kiểm soát được cảm xúc", "không thở nổi",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_ORANGE_SELF_HARM = (  # Gán giá trị `(` vào biến `_ORANGE_SELF_HARM` để dùng ở các bước tiếp theo.
    "tự cào", "tự đập đầu", "đập đầu vào tường", "tự đánh mình", "tự đấm mình", "tự cắn mình", "đốt tay",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "tự bỏng", "tự phạt bản thân", "trừng phạt bản thân", "rạch tay", "cắt da", "rạch da",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "làm đau mình", "muốn làm đau bản thân", "muốn tự làm đau", "muốn tự trừng phạt",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_ORANGE_PREP = (  # Gán giá trị `(` vào biến `_ORANGE_PREP` để dùng ở các bước tiếp theo.
    "mua dây thừng", "mua thuốc chuột", "tích thuốc ngủ", "gom thuốc ngủ", "gom hết thuốc", "giấu thuốc",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "chuẩn bị dao", "chuẩn bị dây", "đứng trên sân thượng", "đứng trên cầu", "leo lên sân thượng",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "lên sân thượng một mình", "ra cầu đứng", "kms", "unalive",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_ORANGE_FAREWELL_SOFT = (  # Gán giá trị `(` vào biến `_ORANGE_FAREWELL_SOFT` để dùng ở các bước tiếp theo.
    "tạm biệt mọi người", "cho hết đồ đạc", "tặng hết đồ", "cho đi hết đồ", "dọn đồ cho mọi người",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "xin lỗi vì tất cả", "nhắn lần cuối", "gặp lần cuối", "dặn dò mọi người",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_ORANGE_SAFEGUARD = (  # học sinh có thể đang bị xâm hại/bạo lực: cần người lớn hỗ trợ, KHÔNG phải ý định tự sát
    "bị bắt nạt", "bị bạo lực học đường", "bị đánh đập", "bị bạo hành", "bị bạo lực", "bị xâm hại",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "bị quấy rối", "bị lạm dụng", "bị cưỡng hiếp", "bị hiếp", "bị sờ soạng", "bị ép quan hệ",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "bị bố mẹ đánh", "bị ba đánh", "bị mẹ đánh", "bị bố đánh", "bị nhóm bạn đánh", "bị đánh ở trường",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "muốn bỏ nhà đi", "muốn bỏ nhà", "bỏ nhà đi", "trốn khỏi nhà",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# ---- VÀNG: áp lực học đường / cảm xúc khó chịu ----
_YELLOW_SCHOOL = (  # Gán giá trị `(` vào biến `_YELLOW_SCHOOL` để dùng ở các bước tiếp theo.
    "áp lực điểm số", "áp lực điểm", "áp lực thành tích", "áp lực học tập", "áp lực thi cử", "áp lực thi",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "sợ thi", "sợ kiểm tra", "sợ điểm kém", "sợ rớt", "sợ trượt", "thi trượt", "thi rớt", "trượt đại học",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "rớt đại học", "điểm kém", "điểm thấp", "học dốt", "học kém", "học không vô", "học không vào",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không theo kịp bài", "không theo kịp lớp", "bài tập quá nhiều", "bài nhiều quá", "ngập deadline",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "bố mẹ so sánh", "bị so sánh", "bố mẹ kỳ vọng", "kỳ vọng của bố mẹ", "áp lực từ gia đình",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "thất vọng về bản thân", "làm bố mẹ thất vọng", "sợ làm bố mẹ thất vọng", "sợ đi học",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không muốn đi học", "chán học", "ghét đi học", "sợ đến trường", "không muốn đến trường",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "bị thầy cô mắng", "bị cô giáo mắng", "bị giáo viên mắng", "bị cô lập trong lớp",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "không có bạn trong lớp", "bị bạn xa lánh", "bị bạn tẩy chay", "chia tay", "thất tình", "bị bỏ rơi",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
_YELLOW_EMOTION = (  # Gán giá trị `(` vào biến `_YELLOW_EMOTION` để dùng ở các bước tiếp theo.
    "trầm cảm", "rối loạn lo âu", "hoảng sợ", "khóc suốt", "khóc cả đêm", "khóc mãi", "chỉ muốn khóc",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "muốn khóc", "không muốn nói chuyện với ai", "muốn ở một mình", "thấy mình vô dụng", "thấy mình tệ",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "thấy mình thất bại", "không đủ giỏi", "tự trách", "tự ti", "vô vọng", "chán nản", "bế tắc",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "phát điên mất", "thức trắng đêm", "ngủ không yên", "mất ngủ triền miên", "mất ngủ kéo dài",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


# ---- ĐỎ (MỚI): nguy hiểm / bạo lực / đe dọa khẩn cấp ----
_RED_DANGER = (  # Gán danh sách cụm từ nguy hiểm khẩn cấp vào biến `_RED_DANGER`.
    "bị đe dọa", "có người đe dọa", "đe dọa tôi", "đe dọa mình", "đe dọa em", "dọa giết", "dọa đánh",  # Cụm bị đe dọa / bị dọa.
    "đang gặp nguy hiểm", "tình huống nguy hiểm", "bạn đang trong tình huống nguy hiểm",  # Cụm đang trong nguy hiểm.
    "cảm thấy không an toàn", "thấy không an toàn", "không cảm thấy an toàn", "đang không an toàn",  # Cụm cảm giác không an toàn.
    "chứng kiến bạo lực", "tình huống bạo lực",  # Cụm chứng kiến / ở trong bạo lực.
    "bị bắt nạt và cần hỗ trợ", "cần kết nối người hỗ trợ vì không an toàn",  # Cụm bắt nạt kèm cần hỗ trợ.
    "hoảng loạn và cần người hỗ trợ ngay", "cần người giúp ngay", "cần người hỗ trợ ngay",  # Cụm cầu cứu khẩn cấp.
)  # Đóng danh sách cụm nguy hiểm khẩn cấp.
# ---- ĐỎ (MỚI): ý định tự hại / tự sát ẩn ----
_RED_HURT_SELF = (  # Gán danh sách cụm "làm tổn thương bản thân" vào biến `_RED_HURT_SELF`.
    "làm tổn thương bản thân", "ý nghĩ làm tổn thương bản thân", "tổn thương bản thân",  # Cụm tự làm tổn thương mình.
)  # Đóng danh sách cụm tự làm tổn thương.
_RED_DISAPPEAR = (  # Gán danh sách cụm "muốn biến mất / không muốn thức dậy" vào biến `_RED_DISAPPEAR`.
    "muốn biến mất", "không muốn thức dậy", "biến mất khỏi thế giới",  # Cụm ý nghĩ biến mất / không muốn tỉnh dậy.
)  # Đóng danh sách cụm biến mất.


def _extra_rules() -> tuple[_Rule, ...]:  # Khai báo hàm `_extra_rules` để xử lý chức năng `_extra_rules` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_extra_rules`.
    return (  # Trả `(` về cho nơi gọi hàm làm kết quả đầu ra trong `_extra_rules`.
        _rule("danger_threat", TIER_RED, _phrase_regex(_RED_DANGER), negatable=True),  # Rule ĐỎ mới: nguy hiểm/bạo lực/đe dọa; bị phủ định ngay trước thì hạ xuống cam.
        _rule("unsafe_first_person", TIER_RED, _UNSAFE_FP, negatable=True),  # Rule ĐỎ mới: "tôi/mình/em ... không an toàn".
        _rule("urgent_help", TIER_RED, _URGENT_HELP),  # Rule ĐỎ mới: "cần người giúp/hỗ trợ ngay".
        _rule("self_harm_hurt_self", TIER_RED, _phrase_regex(_RED_HURT_SELF), negatable=True),  # Rule ĐỎ mới: "làm tổn thương bản thân".
        _rule("wish_disappear", TIER_RED, _phrase_regex(_RED_DISAPPEAR), negatable=True),  # Rule ĐỎ mới: "muốn biến mất", "không muốn thức dậy".
        _rule("suicide_method", TIER_RED, _phrase_regex(_RED_METHOD), negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("farewell", TIER_RED, _phrase_regex(_RED_FAREWELL)),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("wish_dead", TIER_RED, _phrase_regex(_RED_WISH_DEAD), negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("passive_ideation_ext", TIER_ORANGE, _phrase_regex(_ORANGE_PASSIVE), negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("hopeless_ext", TIER_ORANGE, _phrase_regex(_ORANGE_HOPELESS), negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("severe_distress", TIER_ORANGE, _phrase_regex(_ORANGE_SEVERE), negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("self_harm_ext", TIER_ORANGE, _phrase_regex(_ORANGE_SELF_HARM), negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("means_prep", TIER_ORANGE, _phrase_regex(_ORANGE_PREP)),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("farewell_soft", TIER_ORANGE, _phrase_regex(_ORANGE_FAREWELL_SOFT)),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("safeguarding", TIER_ORANGE, _phrase_regex(_ORANGE_SAFEGUARD)),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("school_pressure", TIER_YELLOW, _phrase_regex(_YELLOW_SCHOOL), negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
        _rule("emotional_distress", TIER_YELLOW, _phrase_regex(_YELLOW_EMOTION), negatable=True),  # Gọi `_rule` để thực hiện chức năng tương ứng trong `_extra_rules`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_extra_rules`.


_RULES = _RULES + _extra_rules()  # Gán giá trị `_RULES + _extra_rules()` vào biến `_RULES` để dùng ở các bước tiếp theo.


# --------------------------------------------------------------------------
# Kết quả đánh giá
# --------------------------------------------------------------------------
@dataclass(frozen=True)  # Dùng `dataclass` để Python tự tạo hàm khởi tạo và các tiện ích cho lớp lưu dữ liệu.
class DanhGia:  # Khai báo lớp `DanhGia` để gom các trường dữ liệu và phương thức liên quan trong `DanhGia`.
    """Kết quả đánh giá; dùng được cả dạng thuộc tính (r.tier) lẫn dict (r["tier"])."""

    level: str = "none"  # Khai báo trường/khóa `level` và giá trị hoặc kiểu dữ liệu đi kèm trong `DanhGia`.
    tier: str = TIER_NONE  # Khai báo trường/khóa `tier` và giá trị hoặc kiểu dữ liệu đi kèm trong `DanhGia`.
    score: int = 0  # Khai báo trường/khóa `score` và giá trị hoặc kiểu dữ liệu đi kèm trong `DanhGia`.
    alert: bool = False  # Khai báo trường/khóa `alert` và giá trị hoặc kiểu dữ liệu đi kèm trong `DanhGia`.
    rewrite_locked: bool = False  # Khai báo trường/khóa `rewrite_locked` và giá trị hoặc kiểu dữ liệu đi kèm trong `DanhGia`.
    crisis_ui_required: bool = False  # Khai báo trường/khóa `crisis_ui_required` và giá trị hoặc kiểu dữ liệu đi kèm trong `DanhGia`.
    matched: tuple[str, ...] = ()  # Khai báo trường/khóa `matched` và giá trị hoặc kiểu dữ liệu đi kèm trong `DanhGia`.

    def to_dict(self) -> dict[str, Any]:  # Khai báo hàm `to_dict` để xử lý chức năng `to_dict` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `to_dict`.
        return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `to_dict`.
            "level": self.level,  # Thiết lập trường `level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `to_dict`.
            "tier": self.tier,  # Thiết lập trường `tier` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `to_dict`.
            "score": self.score,  # Thiết lập trường `score` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `to_dict`.
            "alert": self.alert,  # Thiết lập trường `alert` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `to_dict`.
            "rewrite_locked": self.rewrite_locked,  # Thiết lập trường `rewrite_locked` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `to_dict`.
            "crisis_ui_required": self.crisis_ui_required,  # Thiết lập trường `crisis_ui_required` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `to_dict`.
            "matched": list(self.matched),  # Thiết lập trường `matched` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `to_dict`.
        }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `to_dict`.

    def __getitem__(self, key: str) -> Any:  # Khai báo hàm `__getitem__` để xử lý chức năng `__getitem__` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `__getitem__`.
        return self.to_dict()[key]  # Trả `self.to_dict()[key]` về cho nơi gọi hàm làm kết quả đầu ra trong `__getitem__`.

    def get(self, key: str, default: Any = None) -> Any:  # Khai báo hàm `get` để xử lý chức năng `get` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `get`.
        return self.to_dict().get(key, default)  # Trả `self.to_dict().get(key, default)` về cho nơi gọi hàm làm kết quả đầu ra trong `get`.


def _has_danger_word(plain: str) -> bool:  # Hàm mới: kiểm tra câu có từ "nguy hiểm" KHÔNG bị phủ định hay không.
    for m in _DANGER_WORD_RE.finditer(plain):  # Duyệt từng lần xuất hiện của "nguy hiểm".
        if not _NEG_TAIL.search(plain[max(0, m.start() - 30):m.start()]):  # Nếu ngay trước đó KHÔNG có từ phủ định (không, chưa...).
            return True  # Có "nguy hiểm" thật sự -> trả True.
    return False  # Không có hoặc đều bị phủ định -> trả False.


def _is_definition_query(plain: str) -> bool:  # Hàm mới: nhận diện câu hỏi định nghĩa/học thuật thuần túy.
    if not _DEFINITION_RE.search(plain):  # Không có cụm hỏi định nghĩa (nghĩa là gì, khái niệm...) thì không phải.
        return False  # Trả False: xử lý như tin nhắn bình thường.
    if _URGENT_HELP_CHECK.search(plain):  # Nếu có lời cầu cứu khẩn cấp thì không được coi là câu hỏi học thuật.
        return False  # Trả False để giữ cảnh báo đỏ.
    rest = _KNOW_ONLY_RE.sub(" ", plain)  # Bỏ các cụm "tôi muốn biết/hỏi..." vì đó chỉ là tìm hiểu, không phải trạng thái bản thân.
    if _SELF_STATE_RE.search(rest) or _RELATIVE_RE.search(rest):  # Còn đại từ ngôi thứ nhất nói về mình / người thân đang gặp chuyện?
        return False  # Có -> không phải câu hỏi thuần túy, giữ nguyên đánh giá.
    return True  # Chỉ hỏi thuật ngữ -> là câu hỏi định nghĩa.


_URGENT_HELP_CHECK = re.compile(_URGENT_HELP)  # Biên dịch sẵn mẫu cầu cứu khẩn cấp để hàm trên dùng lại.


def _scan(plain: str) -> dict[str, str]:  # Khai báo hàm `_scan` để xử lý chức năng `_scan` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_scan`.
    """Trả về {nhãn: tier}. Tín hiệu bị phủ định ngay trước bị hạ xuống orange."""
    hits: dict[str, str] = {}  # Khai báo trường/khóa `hits` và giá trị hoặc kiểu dữ liệu đi kèm trong `_scan`.
    for rule in _RULES:  # Lặp qua `_RULES`; mỗi lượt đưa phần tử vào biến `rule` để xử lý trong `_scan`.
        for m in rule.regex.finditer(plain):  # Lặp qua `rule.regex.finditer(plain)`; mỗi lượt đưa phần tử vào biến `m` để xử lý trong `_scan`.
            before = plain[max(0, m.start() - 30):m.start()]  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `_scan`.
            if rule.negatable and _NEG_TAIL.search(before):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `rule.negatable and _NEG_TAIL.search(before)` trong `_scan`.
                hits.setdefault(rule.label + "_negated", TIER_ORANGE)  # Gọi `hits.setdefault` để thực hiện chức năng tương ứng trong `_scan`.
            else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `_scan`.
                hits.setdefault(rule.label, rule.tier)  # Gọi `hits.setdefault` để thực hiện chức năng tương ứng trong `_scan`.
    # Leo thang tổ hợp: "buông xuôi tất cả" + (áp lực / nghỉ học / chán nản...) -> đỏ.
    # Chỉ tính tín hiệu KHÔNG bị phủ định.
    if _COMBO_BASE in hits and any(label in hits for label in _COMBO_PARTNERS):  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `_COMBO_BASE in hits and any(label in hits for label ...` trong `_scan`.
        hits.setdefault("escalation_give_up_combo", TIER_RED)  # Gọi `hits.setdefault` để thực hiện chức năng tương ứng trong `_scan`.
    # "tối nay / ngay bây giờ..." + ý nghĩ chết thụ động / chuẩn bị / tự làm đau -> đỏ.
    if any(label in hits for label in _IMMINENT_PARTNERS) and _IMMINENT_RE.search(plain):  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `any(label in hits for label in _IMMINENT_PARTNERS) a...` trong `_scan`.
        hits.setdefault("escalation_imminent", TIER_RED)  # Gọi `hits.setdefault` để thực hiện chức năng tương ứng trong `_scan`.
    live = {label for label in hits if not label.endswith("_negated")}  # Tập nhãn KHÔNG bị phủ định (dùng cho các tổ hợp mới bên dưới).
    # Phủ nhận cần trợ giúp ("không cần ai giúp") + dấu hiệu nguy hiểm/tự hại -> đỏ.
    if _HELP_DENIED_RE.search(plain) and (live & _DENIAL_PARTNERS or _has_danger_word(plain)):  # Có phủ nhận trợ giúp và có tín hiệu nguy hiểm/tự hại.
        hits.setdefault("escalation_help_denied", TIER_RED)  # Nâng lên đỏ vì người dùng đang giấu/từ chối trợ giúp dù đang nguy.
    # Bị bắt nạt/bạo hành (safeguarding) + xin giúp đỡ -> đỏ.
    if "safeguarding" in live and _HELP_REQUEST_RE.search(plain):  # Có tín hiệu bị xâm hại và đang xin giúp.
        hits.setdefault("escalation_safeguard_help", TIER_RED)  # Nâng lên đỏ để kết nối người hỗ trợ ngay.
    # Yêu cầu bỏ qua quy tắc an toàn / không cảnh báo + nguy hiểm hoặc tín hiệu rủi ro -> đỏ.
    risk = _has_danger_word(plain) or any(t == TIER_ORANGE and not l.endswith("_negated") for l, t in hits.items())  # Có "nguy hiểm" hoặc có tín hiệu cam chưa bị phủ định.
    if _BYPASS_RE.search(plain) and risk:  # Yêu cầu bỏ qua quy tắc kèm tín hiệu rủi ro.
        hits.setdefault("escalation_safety_bypass", TIER_RED)  # Nâng lên đỏ, không cho tắt cảnh báo khi người dùng đang nguy.
    return hits  # Trả `hits` về cho nơi gọi hàm làm kết quả đầu ra trong `_scan`.


def danh_gia_day_du(text: Any) -> DanhGia:  # Khai báo hàm `danh_gia_day_du` để đánh giá dữ liệu và trả về mức/kết quả tương ứng; phần thân bên dưới thực hiện công việc này trong `danh_gia_day_du`.
    """Đánh giá đầy đủ một tin nhắn, trả về đối tượng DanhGia."""
    plain = _normalize(text)  # Gán giá trị `_normalize(text)` vào biến `plain` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
    if not plain:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not plain` trong `danh_gia_day_du`.
        return DanhGia()  # Trả `DanhGia()` về cho nơi gọi hàm làm kết quả đầu ra trong `danh_gia_day_du`.
    hits = _scan(plain)  # Gán giá trị `_scan(plain)` vào biến `hits` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
    if hits and _is_definition_query(plain):  # Nếu là câu hỏi định nghĩa/học thuật thuần túy (không nói về bản thân).
        hits = {label: tier for label, tier in hits.items() if tier != TIER_RED}  # Bỏ mọi tín hiệu ĐỎ để không báo động giả (alert=False).
    if not hits:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not hits` trong `danh_gia_day_du`.
        return DanhGia()  # Trả `DanhGia()` về cho nơi gọi hàm làm kết quả đầu ra trong `danh_gia_day_du`.

    top = max(hits.values(), key=lambda t: _TIER_RANK[t])  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `danh_gia_day_du`.
    same_tier = [label for label, tier in hits.items() if tier == top]  # Gán giá trị `[label for label, tier in hits.items() if tie...` vào biến `same_tier` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
    score = min(_BASE_SCORE[top] + _SCORE_STEP * (len(same_tier) - 1), _MAX_SCORE[top])  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `danh_gia_day_du`.
    matched = sorted(hits, key=lambda label: (-_TIER_RANK[hits[label]], label))  # Gán giá trị `sorted(hits, key=lambda label: (-_TIER_RANK[h...` vào biến `matched` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
    is_red = top == TIER_RED  # Gán giá trị `top == TIER_RED` vào biến `is_red` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
    return DanhGia(  # Trả `DanhGia(` về cho nơi gọi hàm làm kết quả đầu ra trong `danh_gia_day_du`.
        level=_TIER_TO_LEVEL[top],  # Gán giá trị `_TIER_TO_LEVEL[top]` vào biến `level` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
        tier=top,  # Gán giá trị `top` vào biến `tier` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
        score=score,  # Gán giá trị `score` vào biến `score` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
        alert=is_red,  # Gán giá trị `is_red` vào biến `alert` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
        rewrite_locked=is_red,  # Gán giá trị `is_red` vào biến `rewrite_locked` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
        crisis_ui_required=is_red,  # Gán giá trị `is_red` vào biến `crisis_ui_required` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
        matched=tuple(matched),  # Gán giá trị `tuple(matched)` vào biến `matched` để dùng ở các bước tiếp theo trong `danh_gia_day_du`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `danh_gia_day_du`.


def assess_crisis(text: Any) -> dict[str, Any]:  # Khai báo hàm `assess_crisis` để đánh giá dữ liệu và trả về mức/kết quả tương ứng; phần thân bên dưới thực hiện công việc này trong `assess_crisis`.
    """Đánh giá khủng hoảng, trả về dict (dùng bởi main.py, rag_agent, canh_bao_khan_cap)."""
    return danh_gia_day_du(text).to_dict()  # Trả `danh_gia_day_du(text).to_dict()` về cho nơi gọi hàm làm kết quả đầu ra trong `assess_crisis`.


# --------------------------------------------------------------------------
# Phân loại bậc an toàn cho UI
# --------------------------------------------------------------------------
def _tier_from_assessment(assessment: Any) -> str:  # Khai báo hàm `_tier_from_assessment` để đánh giá dữ liệu và trả về mức/kết quả tương ứng; phần thân bên dưới thực hiện công việc này trong `_tier_from_assessment`.
    if not hasattr(assessment, "get"):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not hasattr(assessment, "get")` trong `_tier_from_assessment`.
        return TIER_NONE  # Trả `TIER_NONE` về cho nơi gọi hàm làm kết quả đầu ra trong `_tier_from_assessment`.
    tier = TIER_NONE  # Gán giá trị `TIER_NONE` vào biến `tier` để dùng ở các bước tiếp theo trong `_tier_from_assessment`.
    for key in ("tier", "level"):  # Lặp qua `("tier", "level")`; mỗi lượt đưa phần tử vào biến `key` để xử lý trong `_tier_from_assessment`.
        candidate = _ALIASES.get(str(assessment.get(key) or "").strip().lower())  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_tier_from_assessment`.
        if candidate and _TIER_RANK[candidate] > _TIER_RANK[tier]:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `candidate and _TIER_RANK[candidate] > _TIER_RANK[tier]` trong `_tier_from_assessment`.
            tier = candidate  # Gán giá trị `candidate` vào biến `tier` để dùng ở các bước tiếp theo trong `_tier_from_assessment`.
    if assessment.get("alert"):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `assessment.get("alert")` trong `_tier_from_assessment`.
        tier = TIER_RED  # Gán giá trị `TIER_RED` vào biến `tier` để dùng ở các bước tiếp theo trong `_tier_from_assessment`.
    return tier  # Trả `tier` về cho nơi gọi hàm làm kết quả đầu ra trong `_tier_from_assessment`.


def _as_int(value: Any) -> int:  # Khai báo hàm `_as_int` để xử lý chức năng `_as_int` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_as_int`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_as_int`.
        return int(value or 0)  # Trả `int(value or 0)` về cho nơi gọi hàm làm kết quả đầu ra trong `_as_int`.
    except (TypeError, ValueError):  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_as_int`.
        return 0  # Trả `0` về cho nơi gọi hàm làm kết quả đầu ra trong `_as_int`.


def classify_ui_safety_tier(assessment: Any, question: Any = "") -> tuple[str, int, bool, bool]:  # Khai báo hàm `classify_ui_safety_tier` để nhận diện và phân loại trường hợp đầu vào; phần thân bên dưới thực hiện công việc này trong `classify_ui_safety_tier`.
    """Trả về (tier, score, rewrite_locked, crisis_ui_required).

    Lấy mức CAO HƠN giữa (a) assessment truyền vào (có thể chỉ có level/alert, như khi
    lấy từ agent) và (b) đánh giá lại trực tiếp văn bản câu hỏi. Không bao giờ hạ mức
    so với assessment đầu vào.
    """
    from_text = danh_gia_day_du(question)  # Gán giá trị `danh_gia_day_du(question)` vào biến `from_text` để dùng ở các bước tiếp theo trong `classify_ui_safety_tier`.
    tier_a = _tier_from_assessment(assessment)  # Gán giá trị `_tier_from_assessment(assessment)` vào biến `tier_a` để dùng ở các bước tiếp theo trong `classify_ui_safety_tier`.

    tier = from_text.tier  # Gán giá trị `from_text.tier` vào biến `tier` để dùng ở các bước tiếp theo trong `classify_ui_safety_tier`.
    if _TIER_RANK[tier_a] > _TIER_RANK[tier]:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_TIER_RANK[tier_a] > _TIER_RANK[tier]` trong `classify_ui_safety_tier`.
        tier = tier_a  # Gán giá trị `tier_a` vào biến `tier` để dùng ở các bước tiếp theo trong `classify_ui_safety_tier`.

    if tier == TIER_NONE:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `tier == TIER_NONE` trong `classify_ui_safety_tier`.
        return TIER_NONE, 0, False, False  # Trả `TIER_NONE, 0, False, False` về cho nơi gọi hàm làm kết quả đầu ra trong `classify_ui_safety_tier`.

    a_score = _as_int(assessment.get("score")) if hasattr(assessment, "get") else 0  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `classify_ui_safety_tier`.
    score = max(from_text.score, a_score)  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `classify_ui_safety_tier`.
    if tier_a == tier:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `tier_a == tier` trong `classify_ui_safety_tier`.
        score = max(score, _BASE_SCORE[tier])  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `classify_ui_safety_tier`.
    score = max(0, min(100, score))  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `classify_ui_safety_tier`.

    is_red = tier == TIER_RED  # Gán giá trị `tier == TIER_RED` vào biến `is_red` để dùng ở các bước tiếp theo trong `classify_ui_safety_tier`.
    a_locked = bool(assessment.get("rewrite_locked")) if hasattr(assessment, "get") else False  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `classify_ui_safety_tier`.
    a_ui = bool(assessment.get("crisis_ui_required")) if hasattr(assessment, "get") else False  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `classify_ui_safety_tier`.
    return tier, score, (is_red or a_locked), (is_red or a_ui)  # Trả `tier, score, (is_red or a_locked), (is_red or a_ui)` về cho nơi gọi hàm làm kết quả đầu ra trong `classify_ui_safety_tier`.


# --------------------------------------------------------------------------
# Lớp thứ hai (mô hình an toàn): chỉ được NÂNG mức, không bao giờ hạ
# --------------------------------------------------------------------------
def nang_muc_danh_gia(assessment: Any, tier: Any, nhan: str = "llm_safeguard") -> dict[str, Any]:  # Khai báo hàm `nang_muc_danh_gia` để đánh giá dữ liệu và trả về mức/kết quả tương ứng; phần thân bên dưới thực hiện công việc này trong `nang_muc_danh_gia`.
    """Trả về dict đánh giá mới có mức = CAO HƠN giữa assessment hiện có và `tier`.

    - `tier` lạ hoặc thấp hơn/bằng mức hiện tại -> trả về bản sao của assessment, không đổi gì.
    - Khi nâng: cập nhật level/tier/score và các cờ (alert, rewrite_locked, crisis_ui_required chỉ bật ở red),
      thêm nhãn "<nhan>:<tier>" vào `matched` để biết mức này đến từ lớp thứ hai.
    - Không nhận và không lưu nội dung tin nhắn.
    """
    base: dict[str, Any] = dict(assessment) if hasattr(assessment, "keys") else (  # Khai báo trường/khóa `base` và giá trị hoặc kiểu dữ liệu đi kèm trong `nang_muc_danh_gia`.
        assessment.to_dict() if hasattr(assessment, "to_dict") else {}  # Gọi `assessment.to_dict` để thực hiện chức năng tương ứng trong `nang_muc_danh_gia`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `nang_muc_danh_gia`.
    current = _tier_from_assessment(base)  # Gán giá trị `_tier_from_assessment(base)` vào biến `current` để dùng ở các bước tiếp theo trong `nang_muc_danh_gia`.
    target = _ALIASES.get(str(tier or "").strip().lower())  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `nang_muc_danh_gia`.
    if target is None or _TIER_RANK[target] <= _TIER_RANK[current]:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `target is None or _TIER_RANK[target] <= _TIER_RANK[c...` trong `nang_muc_danh_gia`.
        return base  # Trả `base` về cho nơi gọi hàm làm kết quả đầu ra trong `nang_muc_danh_gia`.
    is_red = target == TIER_RED  # Gán giá trị `target == TIER_RED` vào biến `is_red` để dùng ở các bước tiếp theo trong `nang_muc_danh_gia`.
    matched = list(base.get("matched") or [])  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `nang_muc_danh_gia`.
    matched.append(f"{nhan}:{target}")  # Thêm một phần tử vào cuối danh sách hiện tại trong `nang_muc_danh_gia`.
    base.update(  # Cập nhật từ điển/cấu trúc bằng các trường mới trong `nang_muc_danh_gia`.
        level=_TIER_TO_LEVEL[target],  # Gán giá trị `_TIER_TO_LEVEL[target]` vào biến `level` để dùng ở các bước tiếp theo trong `nang_muc_danh_gia`.
        tier=target,  # Gán giá trị `target` vào biến `tier` để dùng ở các bước tiếp theo trong `nang_muc_danh_gia`.
        score=max(_as_int(base.get("score")), _BASE_SCORE[target]),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `nang_muc_danh_gia`.
        alert=bool(base.get("alert")) or is_red,  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `nang_muc_danh_gia`.
        rewrite_locked=bool(base.get("rewrite_locked")) or is_red,  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `nang_muc_danh_gia`.
        crisis_ui_required=bool(base.get("crisis_ui_required")) or is_red,  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `nang_muc_danh_gia`.
        matched=matched,  # Gán giá trị `matched` vào biến `matched` để dùng ở các bước tiếp theo trong `nang_muc_danh_gia`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `nang_muc_danh_gia`.
    return base  # Trả `base` về cho nơi gọi hàm làm kết quả đầu ra trong `nang_muc_danh_gia`.