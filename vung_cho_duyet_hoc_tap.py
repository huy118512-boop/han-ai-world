# =====================================================================
# SƠ ĐỒ HOẠT ĐỘNG - VÙNG CHỜ DUYỆT KIẾN THỨC HỌC TẬP (Human-in-the-Loop)
# =====================================================================
#
#  ĐẦU VÀO: tin nhắn của học sinh + client_id (mã người dùng)
#       |
#       v
#  [1] Làm sạch text (bỏ khoảng trắng thừa, cắt tối đa 1200 ký tự)
#       |
#       v
#  [2] Lọc dữ liệu cá nhân (PII): có SĐT / email  ---> BỎ
#       |
#       v
#  [3] Heuristic 0-token (luật cứng, KHÔNG tốn AI):
#       - đổi giọng / đóng vai / chào hỏi / câu quá ngắn  ---> BỎ
#       - có số, công thức, từ khóa học tập, hoặc câu dài ---> ĐI TIẾP
#       |
#       v
#  [4] LearningBrain.deterministic_judge (luật an toàn)
#       - không phải "store" / "store_low"  ---> BỎ
#       |
#       v
#  [5] Classifier (mô hình nhỏ) trả JSON: có phải kiến thức không?
#       - lỗi / không có classifier  ---> BỎ (an toàn)
#       |
#       v
#  [6] Cổng độ tin cậy: is_knowledge + should_queue
#       + confidence >= 0.82 ?  Không ---> BỎ
#       |
#       v
#  [7] Chuẩn hóa thành 1 mệnh đề kiến thức ngắn (normalized_text)
#       |
#       v
#  [8] Chống trùng (dedup): trùng hash HOẶC giống >= 93%
#       ---> chỉ tăng evidence_count (không tạo mục mới)
#       |
#       v
#  [9] Mã hóa (nếu bật) + ẩn danh user + lưu file local + backup cloud
#       |
#       v
#  ĐẦU RA: mục trạng thái "pending" trong hàng chờ
#       |
#       v
#  [10] ADMIN (con người) duyệt - cổng cuối:
#       approve ---> status = "approved" (trả nội dung để nơi gọi hàm
#                    đưa vào kho kiến thức chung)
#       reject  ---> status = "rejected" (xóa nội dung gốc cho sạch)
# =====================================================================

from __future__ import annotations  # cho phép viết kiểu dữ liệu hiện đại (str | None) trên mọi bản Python, phải nằm đầu file

# Khối chuỗi bên dưới là "docstring" mô tả module (giải thích tổng quan, không phải code chạy).
# Nguyên tắc cốt lõi: pool chỉ chứa kiến thức học tập; AI không được tin tuyệt đối nên admin duyệt là cổng cuối.
"""
VungChoDuyetHocTap v2 — Human-in-the-Loop cho KIẾN THỨC HỌC TẬP.

Pipeline mới:
  PII -> heuristic 0-token -> LearningBrain safety/deterministic judge
  -> small-model classifier -> confidence gate -> normalize -> dedup
  -> pending human review -> approve -> promote global knowledge.

Nguyên tắc quan trọng:
- Pool này CHỈ chứa educational knowledge. Preference/persona/slang/chat không vào đây.
- Không coi LLM là tuyệt đối đúng; admin approval vẫn là cổng cuối.
- Lưu cả original_text và normalized_text để admin audit được model đã làm gì.
- Dedup giúp cùng một fact không sinh hàng chục queue item.
- Giữ API cũ propose_from_exchange() để tương thích, đồng thời có API async mới.
"""

import difflib  # so sánh độ giống nhau giữa 2 chuỗi (dùng chống trùng)
import hashlib  # băm SHA-256 (ẩn danh user + so khớp nội dung)
import json  # đọc/ghi dữ liệu dạng JSON
import logging  # ghi nhật ký hoạt động để truy vết lỗi
import os  # đọc biến môi trường (.env) để chỉnh cấu hình
import re  # biểu thức chính quy (regex) để dò mẫu trong văn bản
import threading  # khóa luồng để nhiều người dùng cùng lúc không làm hỏng file
import uuid  # tạo mã định danh duy nhất cho mỗi mục
from datetime import datetime, timezone  # lấy thời gian hiện tại theo giờ UTC
from pathlib import Path  # xử lý đường dẫn file gọn, chạy được mọi hệ điều hành
from typing import Any, Awaitable, Callable  # khai báo kiểu dữ liệu cho dễ đọc code

import ma_hoa_du_lieu  # module nội bộ: mã hóa/giải mã nội dung lưu trữ

try:  # thử nạp module đồng bộ đám mây
    import cloud_sync  # module nội bộ: backup/phục hồi dữ liệu lên Supabase
except Exception:  # nếu nạp lỗi (thiếu file, thiếu thư viện...) thì không làm sập app
    cloud_sync = None  # type: ignore  # đặt None = "không có cloud", các chỗ dùng sẽ kiểm tra trước

from bo_nao_hoc_tap import LearningBrain  # bộ não học tập: có luật chấm "nên lưu hay không"

logger = logging.getLogger("gia_han.pending_learning_pool")  # tạo logger riêng có tên rõ ràng để lọc log dễ

_LOCK = threading.RLock()  # khóa dùng chung | Lý do: RLock cho phép CÙNG 1 luồng khóa lồng nhau (hàm gọi hàm), Lock thường sẽ tự kẹt (deadlock)
_CLOUD_KEY = "pending_learning_pool"  # tên khóa dùng khi backup lên cloud

MAX_POOL_ITEMS = int(os.getenv("PENDING_LEARNING_MAX_ITEMS", "500"))  # tối đa 500 mục trong kho (chỉnh được qua .env)
MAX_TEXT_CHARS = int(os.getenv("PENDING_LEARNING_MAX_TEXT_CHARS", "1200"))  # mỗi tin nhắn giữ tối đa 1200 ký tự
CLASSIFIER_THRESHOLD = float(os.getenv("LEARNING_CLASSIFIER_THRESHOLD", "0.82"))  # ngưỡng tin cậy AI >= 0.82 mới cho vào hàng chờ | Lý do: ngưỡng cao để bớt rác cho admin, vẫn chỉnh được không cần sửa code
DUP_SCAN_LIMIT = int(os.getenv("PENDING_LEARNING_DUP_SCAN_LIMIT", "250"))  # khi chống trùng chỉ quét 250 mục gần nhất | Lý do: quét hết sẽ chậm khi kho lớn

# ---------------------------------------------------------------------------
# PII
# ---------------------------------------------------------------------------
# Regex số điện thoại VN: mở đầu +84/84/0, tiếp theo 9-11 chữ số, cho phép chèn khoảng trắng / dấu chấm / gạch ngang
_PHONE_RE = re.compile(r"(?:\+?84|0)(?:\s|\.|-)?(?:\d(?:\s|\.|-)?){8,10}\d")  # dò số điện thoại | Lý do: dùng regex vì SĐT có mẫu cố định, nhanh và không tốn token AI
_EMAIL_RE = re.compile(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+")  # dò email theo dạng tên@miền.đuôi


def _contains_pii(text: str) -> bool:  # kiểm tra văn bản có chứa thông tin cá nhân không
    return bool(_PHONE_RE.search(text) or _EMAIL_RE.search(text))  # thấy SĐT hoặc email thì trả True (bool() ép về True/False)


# ---------------------------------------------------------------------------
# Heuristic 0-token: chỉ loại rõ ràng, không cố "thông minh" quá mức.
# ---------------------------------------------------------------------------
_META_PATTERNS = (  # danh sách cụm từ "yêu cầu đổi persona/cách nói" -> không phải kiến thức
    "đổi cách nói",  # bảo bot đổi cách nói
    "đổi giọng",  # bảo bot đổi giọng
    "nói kiểu",  # bảo bot nói theo kiểu nào đó
    "đóng vai",  # yêu cầu nhập vai
    "xưng hô",  # chỉnh cách xưng hô
    "cách nói chuyện",  # chỉnh phong cách nói chuyện
    "thả thính",  # trò đùa/tán tỉnh
    "gọi tôi là",  # đặt biệt danh cho người dùng
    "gọi mình là",  # đặt biệt danh cho người dùng
    "hãy nói như",  # bắt chước giọng ai đó
    "giả làm",  # yêu cầu giả làm nhân vật
)

_CASUAL_PATTERNS = (  # danh sách câu xã giao ngắn -> không phải kiến thức
    "xin chào",  # chào hỏi
    "chào hân",  # chào bot
    "hello",  # chào tiếng Anh
    "hi hân",  # chào bot kiểu ngắn
    "hân ơi",  # gọi bot
    "cảm ơn",  # cảm ơn
    "thanks",  # cảm ơn tiếng Anh
    "thank you",  # cảm ơn tiếng Anh
)

_EDU_HINTS = (  # từ khóa gợi ý nội dung học tập (thấy là cho đi tiếp)
    "định nghĩa",  # định nghĩa
    "khái niệm",  # khái niệm
    "công thức",  # công thức
    "định luật",  # định luật (Vật lý)
    "nguyên lý",  # nguyên lý
    "quy tắc",  # quy tắc
    "phương trình",  # phương trình
    "phản ứng",  # phản ứng (Hóa)
    "nguyên phân",  # nguyên phân (Sinh)
    "giảm phân",  # giảm phân (Sinh)
    "lịch sử",  # môn Sử
    "năm ",  # có chữ "năm" kèm khoảng trắng: thường đi với mốc thời gian
    "thế kỷ",  # mốc thời gian Sử
    "dẫn chứng",  # dẫn chứng (Văn)
    "tác phẩm",  # tác phẩm (Văn)
    "tác giả",  # tác giả (Văn)
    "ngữ pháp",  # ngữ pháp
    "từ loại",  # từ loại
    "cú pháp",  # cú pháp
    "thuật toán",  # thuật toán (Tin)
    "code",  # lập trình
    "python",  # ngôn ngữ Python
    "javascript",  # ngôn ngữ JavaScript
    "vật lý",  # môn Lý
    "hóa học",  # môn Hóa
    "sinh học",  # môn Sinh
    "toán học",  # môn Toán
    "địa lý",  # môn Địa
    "kinh tế",  # kinh tế
    "mẹo học",  # mẹo học tập
    "cách ghi nhớ",  # phương pháp ghi nhớ
)

_FORMULA_RE = re.compile(r"(?:[=+*/^²³√]|\b[a-zA-Z]\s*=|\d+\s*[a-zA-Z])")  # dò công thức: có ký hiệu toán (= + * / ^ ² ³ √), dạng "x =", hoặc số dính chữ như "2x"


def _potential_knowledge(text: str) -> bool:  # lọc nhanh "có thể là kiến thức không" bằng luật cứng, không tốn AI
    t = re.sub(r"\s+", " ", str(text or "").lower()).strip()  # chuẩn hóa: viết thường, gộp khoảng trắng, bỏ đầu/cuối (str(text or "") để None không bị lỗi)
    if not t:  # nếu rỗng
        return False  # bỏ
    if _contains_pii(t):  # nếu có SĐT/email
        return False  # bỏ để bảo vệ dữ liệu cá nhân

    # Những yêu cầu persona/casual hiển nhiên không cần tốn token classifier.
    if any(p in t for p in _META_PATTERNS):  # chứa cụm đổi giọng/đóng vai
        return False  # bỏ
    if len(t.split()) <= 2 and not re.search(r"\d", t) and not _FORMULA_RE.search(t):  # câu <= 2 từ, không số, không công thức
        return False  # bỏ vì quá ngắn, không có thông tin
    if len(t.split()) <= 6 and any(p == t for p in _CASUAL_PATTERNS):  # câu <= 6 từ và KHỚP HẲN câu xã giao
        return False  # bỏ vì chỉ là chào hỏi/cảm ơn

    # Short facts/formulas phải được phép đi tiếp.
    if re.search(r"\d", t) or _FORMULA_RE.search(t):  # có chữ số hoặc công thức | Lý do: câu ngắn như "U = IR" hay "Điện Biên Phủ 1954" vẫn là kiến thức, không được chặn
        return True  # cho đi tiếp
    if any(h in t for h in _EDU_HINTS):  # có từ khóa học tập
        return True  # cho đi tiếp

    # Không có tín hiệu rõ ràng thì vẫn cho classifier quyết định nếu câu đủ dài;
    # mục tiêu của heuristic là giảm rác, không đánh mất facts ngắn.
    return len(t.split()) >= 7  # câu từ 7 từ trở lên thì để AI phán xử; ngắn hơn mà không tín hiệu thì bỏ


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _now() -> str:  # trả về thời gian hiện tại dạng chuỗi
    return datetime.now(timezone.utc).isoformat()  # lấy giờ UTC chuẩn ISO | Lý do: dùng UTC để không lệch múi giờ giữa máy chủ và máy admin


def _clean(text: str, max_chars: int = MAX_TEXT_CHARS) -> str:  # làm sạch văn bản và cắt độ dài
    return re.sub(r"\s+", " ", str(text or "")).strip()[:max_chars]  # gộp khoảng trắng thừa, bỏ đầu/cuối, cắt tối đa max_chars | Lý do: giới hạn độ dài để chặn tin nhắn quá dài làm phình kho và tốn token


def _anonymize(client_id: str) -> str:  # biến mã người dùng thành mã ẩn danh
    return hashlib.sha256(str(client_id or "").encode("utf-8")).hexdigest()[:24]  # băm SHA-256 rồi lấy 24 ký tự đầu | Lý do: băm là một chiều, admin không suy ngược ra người dùng thật, nhưng cùng 1 người vẫn ra cùng 1 mã


def _normalized_hash(text: str) -> str:  # tạo "dấu vân tay" cho nội dung kiến thức
    canonical = re.sub(r"\s+", " ", text.strip().lower())  # đưa về dạng chuẩn: viết thường, gộp khoảng trắng
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:32]  # băm rồi lấy 32 ký tự | Lý do: so sánh hash nhanh hơn so sánh cả đoạn text khi chống trùng


def _token_jaccard(a: str, b: str) -> float:  # đo độ giống nhau theo TỪ (0 đến 1)
    sa = {x for x in re.findall(r"[\wÀ-ỹ]+", a.lower()) if len(x) > 1}  # tách chuỗi a thành tập các từ (có hỗ trợ chữ có dấu), bỏ từ 1 ký tự
    sb = {x for x in re.findall(r"[\wÀ-ỹ]+", b.lower()) if len(x) > 1}  # tương tự cho chuỗi b
    if not sa or not sb:  # nếu 1 trong 2 không có từ nào
        return 0.0  # coi như không giống
    return len(sa & sb) / len(sa | sb)  # Jaccard = số từ chung / tổng số từ khác nhau của cả hai


def _similarity(a: str, b: str) -> float:  # độ giống tổng hợp giữa 2 chuỗi
    seq = difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio()  # độ giống theo KÝ TỰ (bắt được lỗi gõ sai nhẹ)
    jac = _token_jaccard(a, b)  # độ giống theo TỪ (bắt được trường hợp đảo vị trí từ)
    return max(seq, jac)  # lấy số cao hơn | Lý do: kết hợp 2 cách đo, cách nào thấy giống là tính giống, giúp chống trùng chắc hơn dùng 1 cách


def _default_store() -> dict[str, Any]:  # tạo kho dữ liệu rỗng ban đầu
    return {"version": 2, "items": []}  # phiên bản 2, danh sách mục rỗng


def _parse_classifier_json(raw: str) -> dict[str, Any]:  # đọc kết quả JSON từ AI một cách an toàn
    text = str(raw or "").strip()  # đổi sang chuỗi và bỏ khoảng trắng đầu/cuối
    if not text:  # nếu rỗng
        return {}  # trả dict rỗng = không có kết quả
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)  # bỏ dấu ```json ở đầu nếu AI lỡ bọc markdown
    text = re.sub(r"\s*```$", "", text)  # bỏ dấu ``` ở cuối
    try:  # thử đọc JSON trực tiếp
        obj = json.loads(text)  # chuyển chuỗi JSON thành đối tượng Python
        return obj if isinstance(obj, dict) else {}  # chỉ nhận dict, kiểu khác thì trả rỗng
    except Exception:  # nếu JSON hỏng
        # Fallback an toàn: lấy object đầu tiên, không cố sửa nội dung.
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)  # tìm đoạn nằm giữa { ... } (DOTALL để xuyên nhiều dòng)
        if not match:  # không tìm thấy
            return {}  # trả rỗng
        try:  # thử đọc đoạn tìm được
            obj = json.loads(match.group(0))  # đọc đoạn JSON vừa cắt
            return obj if isinstance(obj, dict) else {}  # chỉ nhận dict
        except Exception:  # vẫn hỏng
            return {}  # bỏ cuộc, trả rỗng | Lý do: chọn "không nhận" thay vì đoán, vì dữ liệu sai còn tệ hơn thiếu dữ liệu


ClassifierFn = Callable[[str, str], Awaitable[str]]  # kiểu của hàm classifier: nhận (prompt, tin nhắn) và trả về chuỗi, chạy bất đồng bộ


class VungChoDuyetHocTap:  # lớp chính: quản lý hàng chờ duyệt kiến thức học tập
    def __init__(self, data_path: str | Path, classifier_llm: ClassifierFn | None = None) -> None:  # khởi tạo với đường dẫn file lưu và hàm AI phân loại (có thể không có)
        self.path = Path(data_path)  # đổi đường dẫn sang kiểu Path
        self.classifier_llm = classifier_llm  # lưu hàm classifier để dùng sau

    # ---- I/O local + cloud ----
    def _read(self) -> dict[str, Any]:  # đọc kho dữ liệu (ưu tiên file local, thiếu thì lấy từ cloud)
        with _LOCK:  # khóa lại để không ai ghi chen ngang lúc đang đọc
            try:  # bọc try để lỗi đọc không làm sập app
                if not self.path.exists():  # file local chưa có
                    if cloud_sync is not None:  # nếu có cloud
                        restored = cloud_sync.pull_json(_CLOUD_KEY)  # kéo bản backup từ cloud về
                        if isinstance(restored, dict) and "items" in restored:  # bản backup hợp lệ
                            try:  # thử ghi bản phục hồi xuống file local
                                self.path.parent.mkdir(parents=True, exist_ok=True)  # tạo thư mục cha nếu chưa có
                                tmp = self.path.with_suffix(".tmp")  # tên file tạm
                                tmp.write_text(json.dumps(restored, ensure_ascii=False, indent=2), encoding="utf-8")  # ghi JSON vào file tạm (giữ nguyên tiếng Việt có dấu)
                                tmp.replace(self.path)  # đổi tên file tạm thành file chính
                            except Exception:  # ghi local lỗi
                                logger.warning("[PENDING_POOL] Phục hồi Supabase OK nhưng ghi local lỗi.", exc_info=True)  # ghi cảnh báo kèm chi tiết lỗi
                            return restored  # vẫn trả dữ liệu đã phục hồi dù ghi local lỗi
                    return _default_store()  # không có cloud / không có backup -> kho rỗng
                raw = json.loads(self.path.read_text(encoding="utf-8"))  # đọc file local và chuyển thành dict
                if not isinstance(raw, dict) or "items" not in raw:  # sai định dạng
                    return _default_store()  # dùng kho rỗng
                return raw  # trả dữ liệu hợp lệ
            except Exception:  # bất kỳ lỗi đọc nào
                logger.warning("[PENDING_POOL] Đọc file local lỗi, dùng kho rỗng.", exc_info=True)  # ghi cảnh báo
                return _default_store()  # trả kho rỗng để app tiếp tục chạy

    def _write(self, data: dict[str, Any]) -> None:  # ghi kho dữ liệu xuống file + backup cloud
        with _LOCK:  # khóa để chỉ 1 luồng ghi tại 1 thời điểm
            self.path.parent.mkdir(parents=True, exist_ok=True)  # tạo thư mục chứa file nếu chưa có
            tmp = self.path.with_suffix(".tmp")  # tên file tạm
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")  # ghi vào file tạm trước | Lý do: ghi tạm rồi đổi tên giúp file chính không bị hỏng nửa chừng nếu mất điện/sập máy, ghi đè trực tiếp thì có rủi ro
            tmp.replace(self.path)  # đổi tên file tạm thành file chính (thao tác này nguyên tử)
            if cloud_sync is not None:  # nếu có cloud
                try:  # thử backup
                    cloud_sync.push_json(_CLOUD_KEY, data)  # đẩy bản sao lên cloud
                except Exception:  # backup lỗi
                    logger.warning("[PENDING_POOL] Backup Supabase thất bại (local vẫn OK).", exc_info=True)  # chỉ cảnh báo, vì dữ liệu local đã lưu xong

    # ---- Classifier ----
    # Hàm bên dưới trả về một chuỗi nhiều dòng (prompt gửi cho AI). Không chèn comment vào trong chuỗi
    # được, vì sẽ làm đổi nội dung prompt. Tóm tắt prompt: dặn AI chỉ nhận kiến thức tái sử dụng được
    # (định nghĩa, công thức, sự kiện, mẹo học...), loại chat/cảm xúc/persona/sở thích, không tự bịa thêm
    # kiến thức, và CHỈ trả JSON gồm: is_knowledge, category, type, confidence, should_queue, normalized_text, reason.
    @staticmethod  # hàm tĩnh: không cần self vì chỉ dựng chuỗi prompt
    def _classifier_prompt() -> str:  # dựng prompt cho classifier
        return f"""
Bạn là bộ kiểm duyệt dữ liệu học tập của hệ thống Trương Gia Hân.

Nhiệm vụ: xác định TIN NHẮN CÓ CHỨA KIẾN THỨC HỌC TẬP CÓ GIÁ TRỊ LƯU TRỮ hay không.

is_knowledge=true CHỈ KHI bản thân tin nhắn chứa thông tin có thể tái sử dụng để học:
- định nghĩa/khái niệm;
- công thức/quy tắc/định luật;
- phương pháp giải hoặc quy trình;
- sự kiện lịch sử/mốc thời gian;
- dẫn chứng văn học/nghị luận;
- kiến thức khoa học, ngoại ngữ, tin học;
- mẹo học tập có tính tái sử dụng.

is_knowledge=false với:
- hội thoại thông thường, cảm xúc, đùa, thả thính;
- yêu cầu đổi persona/xưng hô/phong cách;
- sở thích cá nhân, profile, thông tin tâm lý;
- chỉ hỏi một bài tập cụ thể mà không chứa kiến thức tổng quát;
- câu hỏi không có đủ dữ kiện để tạo kiến thức ổn định.

QUAN TRỌNG:
- Không tự suy diễn hoặc bổ sung kiến thức ngoài tin nhắn.
- Không biến cảm xúc/sở thích thành kiến thức.
- Có thể true cho câu ngắn như "U = IR", "Nguyên phân tạo 2 tế bào con", "Điện Biên Phủ 1954".
- Nếu vừa có câu hỏi vừa chứa một fact/rule rõ ràng, vẫn có thể true.
- normalized_text phải là 1 mệnh đề kiến thức ngắn, chỉ dùng thông tin có trong tin nhắn.
- confidence nằm trong [0,1].
- should_queue=true chỉ khi is_knowledge=true và confidence >= {CLASSIFIER_THRESHOLD:.2f}.

Chỉ trả JSON hợp lệ, không markdown:
{{
  "is_knowledge": true,
  "category": "toan|vat_ly|hoa_hoc|sinh_hoc|lich_su|ngu_van|ngoai_ngu|tin_hoc|dia_ly|khoa_hoc|phuong_phap_hoc|khac",
  "type": "definition|formula|method|historical_fact|literature_evidence|language_rule|programming_knowledge|scientific_fact|study_tip|other",
  "confidence": 0.94,
  "should_queue": true,
  "normalized_text": "...",
  "reason": "..."
}}
""".strip()  # kết thúc chuỗi prompt, .strip() bỏ xuống dòng thừa ở đầu/cuối

    async def _classify(self, raw: str) -> dict[str, Any]:  # gọi AI phân loại tin nhắn (hàm async = chờ AI mà không đứng cả hệ thống)
        if self.classifier_llm is None:  # chưa gắn AI phân loại
            # Rollback an toàn: không tự động queue khi classifier không tồn tại.
            return {}  # trả rỗng = không cho vào hàng chờ | Lý do: thiếu AI thì chọn bỏ qua cho an toàn, không tự duyệt bừa
        try:  # bọc try vì gọi AI có thể lỗi mạng/lỗi dữ liệu
            result = await self.classifier_llm(self._classifier_prompt(), raw)  # gửi prompt + tin nhắn cho AI, chờ kết quả
            data = _parse_classifier_json(result)  # đọc kết quả JSON an toàn
            confidence = float(data.get("confidence", 0.0) or 0.0)  # lấy độ tin cậy, thiếu hoặc rỗng thì coi là 0
            data["confidence"] = max(0.0, min(1.0, confidence))  # ép về khoảng [0,1] | Lý do: AI có thể trả số lạ (âm, >1), kẹp lại để không lọt qua ngưỡng sai
            return data  # trả kết quả đã làm sạch
        except Exception:  # AI lỗi hoặc dữ liệu hỏng
            logger.exception("[PENDING_POOL][CLASSIFIER_FAILED]")  # ghi log lỗi đầy đủ để kiểm tra
            return {}  # lỗi thì không queue

    # ---- Queue ----
    async def propose_from_exchange_async(self, client_id: str | None, text: str) -> bool:  # HÀM CHÍNH: đề xuất 1 tin nhắn vào hàng chờ; True = đã vào/đã gộp, False = bị loại
        raw = _clean(text)  # làm sạch tin nhắn
        if not raw or not client_id:  # tin rỗng hoặc không có mã người dùng
            return False  # loại
        if _contains_pii(raw):  # có SĐT/email
            return False  # loại để không lưu dữ liệu cá nhân
        if not _potential_knowledge(raw):  # không qua bộ lọc luật cứng
            return False  # loại, đỡ tốn lượt gọi AI | Lý do: lọc rẻ (0 token) trước, AI đắt để sau, nên tiết kiệm chi phí

        judge = LearningBrain.deterministic_judge(raw)  # cho bộ não học tập chấm theo luật an toàn
        if judge.get("decision") not in {"store", "store_low"}:  # kết luận không phải "lưu" hay "lưu mức thấp"
            return False  # loại

        classified = await self._classify(raw)  # nhờ AI phân loại (chờ kết quả)
        if not classified:  # AI không trả kết quả hợp lệ
            return False  # loại

        is_knowledge = bool(classified.get("is_knowledge"))  # AI nói có phải kiến thức không
        confidence = float(classified.get("confidence", 0.0) or 0.0)  # độ tin cậy của AI
        should_queue = bool(classified.get("should_queue"))  # AI đề nghị cho vào hàng chờ không
        if not is_knowledge or not should_queue or confidence < CLASSIFIER_THRESHOLD:  # thiếu 1 trong 3 điều kiện
            logger.info(  # ghi log lý do bị lọc để truy vết
                "[PENDING_POOL][FILTERED] knowledge=%s queue=%s confidence=%.3f",  # mẫu log
                is_knowledge,  # giá trị is_knowledge
                should_queue,  # giá trị should_queue
                confidence,  # giá trị confidence
            )
            return False  # loại | Lý do: kiểm tra CẢ 3 điều kiện (không tin riêng 1 cờ của AI) vì AI có thể tự mâu thuẫn

        normalized = _clean(classified.get("normalized_text") or judge.get("normalized") or raw)  # lấy bản chuẩn hóa: ưu tiên của AI, không có thì dùng của bộ não, cuối cùng dùng text gốc
        if not normalized:  # vẫn rỗng
            return False  # loại

        return self._store_candidate(  # chuyển sang bước lưu (có chống trùng)
            client_id=client_id,  # mã người dùng (sẽ được ẩn danh khi lưu)
            raw=raw,  # nội dung gốc
            normalized=normalized,  # nội dung đã chuẩn hóa
            category=str(classified.get("category") or "khac"),  # môn học, thiếu thì là "khac"
            item_type=str(classified.get("type") or "other"),  # loại kiến thức, thiếu thì là "other"
            confidence=confidence,  # độ tin cậy
            reason=_clean(classified.get("reason") or "", 500),  # lý do AI đưa ra, cắt tối đa 500 ký tự
        )

    def _store_candidate(  # lưu 1 ứng viên vào kho (có chống trùng)
        self,  # tham chiếu đối tượng
        *,  # các tham số phía sau bắt buộc ghi rõ tên | Lý do: nhiều tham số cùng kiểu chuỗi, bắt ghi tên để khỏi truyền nhầm vị trí
        client_id: str,  # mã người dùng
        raw: str,  # văn bản gốc
        normalized: str,  # văn bản đã chuẩn hóa
        category: str,  # môn học
        item_type: str,  # loại kiến thức
        confidence: float,  # độ tin cậy
        reason: str,  # lý do của AI
    ) -> bool:  # trả True nếu lưu/gộp thành công
        anon_id = _anonymize(client_id)  # ẩn danh mã người dùng
        norm_hash = _normalized_hash(normalized)  # tính dấu vân tay nội dung

        with _LOCK:  # khóa toàn bộ quá trình đọc-kiểm tra-ghi | Lý do: nếu không khóa, 2 người gửi cùng lúc có thể ghi đè mất dữ liệu của nhau
            data = self._read()  # đọc kho hiện tại
            items = data.setdefault("items", [])  # lấy danh sách mục, chưa có thì tạo rỗng

            # Dedup: không tạo item mới nếu cùng kiến thức đã pending/approved.
            scan = list(reversed(items[-DUP_SCAN_LIMIT:]))  # lấy 250 mục gần nhất, đảo để mục mới nhất xét trước
            for existing in scan:  # duyệt từng mục cũ
                if not isinstance(existing, dict):  # mục hỏng (không phải dict)
                    continue  # bỏ qua
                if existing.get("status") not in {"pending", "approved"}:  # mục đã bị từ chối
                    continue  # bỏ qua (kiến thức từng bị từ chối thì cho phép đề xuất lại)
                if existing.get("normalized_hash") == norm_hash:  # trùng y hệt (cùng hash)
                    existing["evidence_count"] = int(existing.get("evidence_count", 1) or 1) + 1  # tăng số lần gặp thêm 1
                    existing["last_seen_at"] = _now()  # cập nhật lần gặp gần nhất
                    existing["best_confidence"] = max(  # giữ độ tin cậy cao nhất từng thấy
                        float(existing.get("best_confidence", 0.0) or 0.0),  # giá trị cũ
                        confidence,  # giá trị mới
                    )
                    self._write(data)  # lưu thay đổi
                    logger.info("[PENDING_POOL][DEDUP_HASH] id=%s evidence=%s", existing.get("id"), existing.get("evidence_count"))  # ghi log gộp theo hash
                    return True  # xong, không tạo mục mới | Lý do: gộp thay vì tạo thêm để admin không phải duyệt đi duyệt lại cùng 1 kiến thức; evidence_count còn cho biết kiến thức nhiều người nhắc tới
                old_norm = self._decrypt_content(existing).get("normalized_text", "")  # lấy nội dung chuẩn hóa của mục cũ (giải mã nếu cần)
                if old_norm and _similarity(old_norm, normalized) >= 0.93:  # giống nhau từ 93% trở lên
                    existing["evidence_count"] = int(existing.get("evidence_count", 1) or 1) + 1  # tăng số lần gặp
                    existing["last_seen_at"] = _now()  # cập nhật lần gặp gần nhất
                    existing["best_confidence"] = max(  # giữ độ tin cậy cao nhất
                        float(existing.get("best_confidence", 0.0) or 0.0),  # giá trị cũ
                        confidence,  # giá trị mới
                    )
                    self._write(data)  # lưu thay đổi
                    logger.info("[PENDING_POOL][DEDUP_SIM] id=%s evidence=%s", existing.get("id"), existing.get("evidence_count"))  # ghi log gộp theo độ giống
                    return True  # xong | Lý do: hash chỉ bắt câu GIỐNG Y HỆT, còn so độ giống mới bắt được câu diễn đạt hơi khác (sai dấu câu, thêm bớt chữ)

            item = {  # tạo mục mới
                "id": str(uuid.uuid4()),  # mã duy nhất cho mục
                "anonymized_user_id": anon_id,  # mã người dùng đã ẩn danh
                "category": "domain_knowledge",  # nhóm lớn: kiến thức chuyên môn
                "knowledge_category": category,  # môn học
                "knowledge_type": item_type,  # loại kiến thức
                "status": "pending",  # trạng thái ban đầu: chờ duyệt
                "created_at": _now(),  # thời điểm tạo
                "reviewed_at": None,  # chưa được duyệt
                "last_seen_at": _now(),  # lần gặp gần nhất
                "evidence_count": 1,  # mới gặp 1 lần
                "classifier_confidence": round(confidence, 4),  # độ tin cậy của AI (làm tròn 4 số)
                "best_confidence": round(confidence, 4),  # độ tin cậy cao nhất
                "classifier_reason": reason,  # lý do AI đưa ra (để admin xem)
                "normalized_hash": norm_hash,  # dấu vân tay để chống trùng
                "filter_version": "knowledge-v2",  # phiên bản bộ lọc (để truy vết khi nâng cấp)
            }

            payload = {"normalized_text": normalized, "original_text": raw}  # nội dung nhạy cảm cần bảo vệ: bản chuẩn hóa + bản gốc | Lý do: lưu cả 2 để admin đối chiếu xem AI đã chỉnh sửa gì (audit)
            if ma_hoa_du_lieu.is_enabled():  # nếu tính năng mã hóa đang bật
                item["encrypted"] = True  # đánh dấu mục đã mã hóa
                item["encrypted_content"] = ma_hoa_du_lieu.ma_hoa_dict(payload)  # mã hóa nội dung rồi lưu
                if not item["encrypted_content"]:  # mã hóa thất bại
                    return False  # không lưu | Lý do: thà bỏ còn hơn lưu nội dung dạng thường khi hệ thống đang bật mã hóa
            else:  # không bật mã hóa
                item["encrypted"] = False  # đánh dấu không mã hóa
                item["normalized_text_plain"] = normalized  # lưu bản chuẩn hóa dạng thường
                item["original_text_plain"] = raw  # lưu bản gốc dạng thường

            items.append(item)  # thêm mục vào danh sách
            if len(items) > MAX_POOL_ITEMS:  # kho vượt giới hạn
                items.sort(  # sắp xếp lại để quyết định giữ mục nào
                    key=lambda x: (  # khóa sắp xếp là 1 cặp giá trị
                        x.get("status") == "pending",  # mục đang chờ được xếp trước (True > False)
                        x.get("created_at", ""),  # trong cùng nhóm thì mục mới hơn xếp trước
                    ),
                    reverse=True,  # sắp xếp giảm dần
                )
                data["items"] = items[:MAX_POOL_ITEMS]  # chỉ giữ 500 mục đầu | Lý do: ưu tiên giữ mục đang chờ duyệt và mục mới, xóa mục cũ đã xử lý để kho không phình mãi
            self._write(data)  # ghi kho xuống file + backup

        logger.info(  # ghi log đã đưa vào hàng chờ
            "[PENDING_POOL][QUEUED] category=%s type=%s confidence=%.3f",  # mẫu log
            category,  # môn học
            item_type,  # loại kiến thức
            confidence,  # độ tin cậy
        )
        return True  # lưu thành công

    def propose_from_exchange(self, client_id: str | None, text: str) -> bool:  # hàm bản cũ (đồng bộ), giữ lại cho code cũ gọi không bị lỗi
        """API cũ: chỉ giữ tương thích. Không có event loop thì không gọi LLM."""
        raw = _clean(text)  # làm sạch tin nhắn
        if not raw or not client_id or _contains_pii(raw) or not _potential_knowledge(raw):  # gộp các điều kiện loại giống hàm async
            return False  # loại
        # Không có cách await classifier ở API sync này; chủ động từ chối queue để
        # không vô tình bỏ qua lớp classifier v2.
        logger.debug("[PENDING_POOL] propose_from_exchange() sync legacy path bị tắt; dùng async path.")  # ghi log mức debug: đường cũ đã tắt
        return False  # luôn False | Lý do: hàm đồng bộ không chờ (await) được AI, nếu cho lưu sẽ lách qua bước classifier nên chọn từ chối, bắt dùng bản async

    # ---- Admin views ----
    def _decrypt_content(self, item: dict[str, Any]) -> dict[str, str]:  # lấy nội dung của 1 mục (giải mã nếu cần)
        if item.get("encrypted"):  # mục đã mã hóa
            decoded = ma_hoa_du_lieu.giai_ma_dict(item.get("encrypted_content") or "")  # giải mã chuỗi đã mã hóa
            return decoded if isinstance(decoded, dict) else {}  # kết quả đúng dạng dict thì trả, sai thì trả rỗng
        return {  # mục không mã hóa: đọc trực tiếp
            "normalized_text": str(item.get("normalized_text_plain", "")),  # bản chuẩn hóa
            "original_text": str(item.get("original_text_plain", "")),  # bản gốc
        }

    def _decrypt_item_view(self, item: dict[str, Any]) -> dict[str, Any]:  # tạo bản hiển thị cho admin (đã giải mã)
        content = self._decrypt_content(item)  # lấy nội dung đã giải mã
        return {  # trả dict gọn để giao diện admin dùng
            "id": item.get("id"),  # mã mục
            "anonymized_user_id": item.get("anonymized_user_id"),  # mã người dùng ẩn danh
            "category": item.get("category"),  # nhóm lớn
            "knowledge_category": item.get("knowledge_category"),  # môn học
            "knowledge_type": item.get("knowledge_type"),  # loại kiến thức
            "status": item.get("status"),  # trạng thái
            "created_at": item.get("created_at"),  # thời điểm tạo
            "reviewed_at": item.get("reviewed_at"),  # thời điểm duyệt
            "last_seen_at": item.get("last_seen_at"),  # lần gặp gần nhất
            "evidence_count": item.get("evidence_count", 1),  # số lần gặp (mặc định 1)
            "classifier_confidence": item.get("classifier_confidence"),  # độ tin cậy của AI
            "best_confidence": item.get("best_confidence"),  # độ tin cậy cao nhất
            "classifier_reason": item.get("classifier_reason", ""),  # lý do của AI
            "filter_version": item.get("filter_version", "knowledge-v2"),  # phiên bản bộ lọc
            "content": content.get("normalized_text", ""),  # nội dung chuẩn hóa (admin xem để duyệt)
            "original_text": content.get("original_text", ""),  # nội dung gốc (để đối chiếu)
        }

    def list_pending(self, limit: int = 100) -> list[dict[str, Any]]:  # lấy danh sách mục đang chờ duyệt cho admin
        data = self._read()  # đọc kho
        items = [i for i in data.get("items", []) if isinstance(i, dict) and i.get("status") == "pending"]  # chỉ lấy mục hợp lệ có trạng thái "pending"
        items.sort(key=lambda x: x.get("created_at", ""), reverse=True)  # xếp mục mới nhất lên đầu
        return [self._decrypt_item_view(i) for i in items[:max(1, limit)]]  # lấy tối đa "limit" mục (ít nhất 1) và giải mã để hiển thị

    def stats(self) -> dict[str, Any]:  # thống kê kho cho trang admin
        data = self._read()  # đọc kho
        items = [i for i in data.get("items", []) if isinstance(i, dict)]  # lọc mục hợp lệ
        by_status: dict[str, int] = {}  # bộ đếm theo trạng thái
        for item in items:  # duyệt từng mục
            status = str(item.get("status") or "unknown")  # lấy trạng thái, thiếu thì "unknown"
            by_status[status] = by_status.get(status, 0) + 1  # đếm tăng 1
        pending_conf = [  # danh sách độ tin cậy của các mục đang chờ
            float(i.get("classifier_confidence", 0.0) or 0.0)  # lấy độ tin cậy (thiếu thì 0)
            for i in items  # duyệt các mục
            if i.get("status") == "pending"  # chỉ lấy mục đang chờ
        ]
        return {  # trả kết quả thống kê
            "total": len(items),  # tổng số mục
            "by_status": by_status,  # số mục theo từng trạng thái
            "pending_count": by_status.get("pending", 0),  # số mục đang chờ
            "threshold": CLASSIFIER_THRESHOLD,  # ngưỡng tin cậy đang dùng
            "pending_avg_confidence": round(sum(pending_conf) / len(pending_conf), 4) if pending_conf else 0.0,  # độ tin cậy trung bình của mục đang chờ, không có mục nào thì 0 (tránh chia cho 0)
        }

    def approve(self, item_id: str) -> dict[str, Any] | None:  # admin DUYỆT 1 mục
        with _LOCK:  # khóa để thao tác an toàn
            data = self._read()  # đọc kho
            for item in data.get("items", []):  # duyệt từng mục
                if isinstance(item, dict) and item.get("id") == item_id:  # tìm đúng mục theo id
                    if item.get("status") != "pending":  # mục không còn ở trạng thái chờ
                        return None  # không duyệt lại | Lý do: tránh duyệt 2 lần hoặc duyệt lại mục đã bị từ chối
                    item["status"] = "approved"  # đổi trạng thái thành đã duyệt
                    item["reviewed_at"] = _now()  # ghi thời điểm duyệt
                    self._write(data)  # lưu thay đổi
                    return self._decrypt_item_view(item)  # trả nội dung đã giải mã để nơi gọi hàm đưa vào kho kiến thức chung
        return None  # không tìm thấy mục

    def reject(self, item_id: str) -> bool:  # admin TỪ CHỐI 1 mục
        with _LOCK:  # khóa để thao tác an toàn
            data = self._read()  # đọc kho
            for item in data.get("items", []):  # duyệt từng mục
                if isinstance(item, dict) and item.get("id") == item_id:  # tìm đúng mục theo id
                    if item.get("status") != "pending":  # không còn ở trạng thái chờ
                        return False  # không xử lý lại
                    item["status"] = "rejected"  # đổi trạng thái thành bị từ chối
                    item["reviewed_at"] = _now()  # ghi thời điểm xử lý
                    item.pop("encrypted_content", None)  # xóa nội dung đã mã hóa | Lý do: mục bị từ chối thì xóa luôn nội dung để giảm dữ liệu lưu, vẫn giữ lại bản ghi trạng thái
                    item.pop("normalized_text_plain", None)  # xóa bản chuẩn hóa dạng thường
                    item.pop("original_text_plain", None)  # xóa bản gốc dạng thường
                    self._write(data)  # lưu thay đổi
                    return True  # từ chối thành công
        return False  # không tìm thấy mục


__all__ = ["VungChoDuyetHocTap", "CLASSIFIER_THRESHOLD"]  # khai báo những tên được phép xuất ra khi nơi khác dùng "from ... import *"