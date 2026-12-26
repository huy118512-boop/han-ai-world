"""Phân tích câu hỏi kiến thức học tập cho Trương Gia Hân.

Module này KHÔNG tạo dữ kiện. Nó chỉ phân loại câu hỏi để quyết định:
- môn/chủ đề gần đúng;
- loại yêu cầu (định nghĩa, nguyên nhân, so sánh, giải thích...);
- có nên ưu tiên kho kiến thức chuẩn hay cho phép model knowledge.
"""

# ==========================================================================
# SƠ ĐỒ HOẠT ĐỘNG
#
# ĐẦU VÀO:
#   Câu hỏi học tập do người dùng gửi
#                  |
#                  v
#          _normalize()
#       Chuẩn hóa câu hỏi
#                  |
#                  v
#       SUBJECT_KEYWORDS
#       Nhận diện môn học
#                  |
#                  v
#       INTENT_PATTERNS
#       Nhận diện yêu cầu
#                  |
#          +-------+-------+
#          |               |
#          v               v
#    exact_fact_risk  current_fact_risk
#    Kiểm tra dữ kiện  Kiểm tra tính
#    cụ thể            thời sự
#          |               |
#          +-------+-------+
#                  |
#                  v
#       Xác định có cần nguồn
#          kiến thức chuẩn
#                  |
#                  v
#       Tạo KnowledgeQuery
#                  |
#                  v
# ĐẦU RA:
#   - raw: Câu hỏi ban đầu
#   - normalized: Câu đã chuẩn hóa
#   - subject: Môn học được nhận diện
#   - intents: Loại yêu cầu
#   - exact_fact_risk: Có dữ kiện cụ thể
#   - current_fact_risk: Có dữ kiện thời sự
#   - needs_standard_source: Có cần ưu tiên nguồn chuẩn
#   - model_fallback_allowed: Có cho phép model dự phòng
#   - keywords: Các từ khóa quan trọng
#
# LƯU Ý:
#   Module chỉ phân loại câu hỏi, không tự tìm kiếm hoặc tạo đáp án.
# ==========================================================================

from __future__ import annotations  # Cho phép trì hoãn đánh giá kiểu dữ liệu, giúp khai báo type linh hoạt.

from dataclasses import dataclass, field  # Dùng dataclass để tạo lớp lưu kết quả và field để đặt giá trị mặc định.
import re  # Dùng biểu thức chính quy để tìm từ khóa, số và dữ kiện trong câu hỏi.
import unicodedata  # Dùng để chuẩn hóa Unicode, giữ cách viết tiếng Việt thống nhất.


SUBJECT_KEYWORDS: dict[str, tuple[str, ...]] = {  # Bảng từ khóa nhận diện môn học | Lý do: dùng dictionary để dễ thêm môn và nhóm từ khóa mà không phải viết nhiều if/else.
    "toan": ("toán", "đại số", "hình học", "xác suất", "thống kê", "đạo hàm", "tích phân"),  # Nhóm từ khóa môn Toán.
    "ngu_van": ("ngữ văn", "văn học", "tác phẩm", "thơ", "truyện", "nghị luận", "biện pháp tu từ"),  # Nhóm từ khóa môn Ngữ văn.
    "lich_su": ("lịch sử", "chiến tranh", "triều đại", "cách mạng", "hiệp định", "vua", "nhà nước"),  # Nhóm từ khóa môn Lịch sử.
    "dia_ly": ("địa lý", "địa lí", "khí hậu", "dân số", "địa hình", "sông", "biển", "đất"),  # Nhóm từ khóa môn Địa lý.
    "vat_ly": ("vật lý", "vật lí", "lực", "điện", "quang", "nhiệt", "cơ học", "dao động"),  # Nhóm từ khóa môn Vật lý.
    "hoa_hoc": ("hóa học", "hoá học", "phản ứng", "nguyên tố", "hợp chất", "axit", "bazơ", "mol"),  # Nhóm từ khóa môn Hóa học.
    "sinh_hoc": ("sinh học", "sinh lí", "di truyền", "tế bào", "gen", "hệ tuần hoàn", "tiến hóa", "tiến hoá"),  # Nhóm từ khóa môn Sinh học.
    "tin_hoc": ("tin học", "lập trình", "python", "thuật toán", "cơ sở dữ liệu", "mạng máy tính", "html", "css"),  # Nhóm từ khóa môn Tin học.
    "ngoai_ngu": ("tiếng anh", "tiếng nhật", "tiếng hàn", "ngữ pháp", "từ vựng", "dịch", "ielts", "toeic"),  # Nhóm từ khóa môn Ngoại ngữ.
    "tam_ly_hoc_duong": ("tâm lý học đường", "tâm lí học đường", "lo âu", "áp lực học", "stress", "burnout"),  # Nhóm từ khóa chủ đề tâm lý học đường.
}

INTENT_PATTERNS: dict[str, tuple[str, ...]] = {  # Bảng nhận diện người dùng muốn Hân thực hiện yêu cầu gì | Lý do: tách loại yêu cầu khỏi môn học để một câu có thể vừa thuộc môn học vừa có nhiều mục đích.
    "definition": ("là gì", "nghĩa là gì", "định nghĩa", "khái niệm"),  # Hỏi định nghĩa hoặc khái niệm.
    "explanation": ("tại sao", "vì sao", "giải thích", "cơ chế", "cách hoạt động"),  # Yêu cầu giải thích nguyên nhân hoặc cách hoạt động.
    "comparison": ("so sánh", "phân biệt", "khác nhau", "giống nhau"),  # Yêu cầu so sánh hoặc phân biệt.
    "list": ("nêu", "liệt kê", "kể tên", "các loại", "các đặc điểm", "đặc trưng"),  # Yêu cầu liệt kê thông tin.
    "cause_effect": ("nguyên nhân", "hậu quả", "tác động", "ảnh hưởng"),  # Yêu cầu tìm nguyên nhân hoặc hậu quả.
    "example": ("ví dụ", "minh họa", "minh hoạ"),  # Yêu cầu đưa ví dụ minh họa.
    "study_help": ("ôn tập", "học bài", "giúp học", "ghi nhớ", "mẹo học"),  # Yêu cầu hỗ trợ việc học và ôn tập.
}


@dataclass(frozen=True)  # Tạo lớp dữ liệu bất biến | Lý do: dùng frozen=True để tránh vô tình sửa kết quả sau khi đã phân tích, không cần tự viết hàm khởi tạo.
class KnowledgeQuery:  # Lớp chứa toàn bộ kết quả phân tích câu hỏi kiến thức.
    raw: str  # Câu hỏi nguyên bản người dùng đã nhập.
    normalized: str  # Câu hỏi sau khi chuẩn hóa chữ và khoảng trắng.
    subject: str | None  # Môn học được nhận diện; None nghĩa là chưa xác định được.
    intents: tuple[str, ...] = ()  # Các loại yêu cầu được phát hiện; một câu có thể có nhiều loại.
    exact_fact_risk: bool = False  # True nếu câu hỏi chứa dữ kiện cụ thể như năm, ngày hoặc số liệu.
    current_fact_risk: bool = False  # True nếu câu hỏi cần thông tin hiện tại hoặc mới nhất.
    needs_standard_source: bool = False  # True nếu nên ưu tiên tra cứu kho kiến thức chuẩn.
    model_fallback_allowed: bool = True  # Cho phép model dùng kiến thức sẵn có khi không có nguồn chuẩn.
    keywords: tuple[str, ...] = field(default_factory=tuple)  # Danh sách từ khóa quan trọng; dùng default_factory để mỗi đối tượng có tuple riêng.


def _normalize(text: str) -> str:  # Chuẩn hóa câu hỏi đầu vào | Lý do: gom khoảng trắng và thống nhất chữ thường trước khi so từ khóa, tránh bỏ sót do cách viết khác nhau.
    value = unicodedata.normalize("NFC", str(text or "")).lower()  # Chuẩn hóa Unicode theo NFC, đổi về chữ thường và xử lý an toàn khi đầu vào rỗng.
    value = re.sub(r"\s+", " ", value).strip()  # Gộp nhiều khoảng trắng thành một dấu cách và bỏ khoảng trắng ở hai đầu.
    return value  # Trả câu hỏi đã chuẩn hóa cho bước phân tích tiếp theo.


def analyze_knowledge_query(question: str) -> KnowledgeQuery:  # Hàm phân tích tổng hợp một câu hỏi học tập | Lý do: tập trung các bước nhận diện vào một đầu vào và trả về một đối tượng kết quả thống nhất cho module khác sử dụng.
    raw = str(question or "").strip()  # Chuyển đầu vào thành chuỗi an toàn và giữ lại nội dung gốc sau khi bỏ khoảng trắng thừa.
    text = _normalize(raw)  # Chuẩn hóa câu hỏi để tìm từ khóa chính xác hơn.

    subject_scores: dict[str, int] = {}  # Lưu điểm nhận diện của từng môn học; điểm cao hơn nghĩa là có nhiều từ khóa trùng hơn.
    for subject, terms in SUBJECT_KEYWORDS.items():  # Duyệt từng môn học và nhóm từ khóa tương ứng.
        score = sum(1 for term in terms if term in text)  # Đếm số từ khóa của môn xuất hiện trong câu hỏi.
        if score:  # Chỉ lưu môn có ít nhất một từ khóa trùng khớp.
            subject_scores[subject] = score  # Ghi điểm nhận diện của môn đó vào dictionary.
    subject = max(subject_scores, key=subject_scores.get) if subject_scores else None  # Chọn môn có điểm cao nhất; nếu không có môn nào phù hợp thì trả None | Lý do: chọn theo số từ khóa trùng thay vì cố định thứ tự môn trong bảng.

    intents = tuple(  # Gom các loại yêu cầu đã tìm thấy thành một tuple.
        name for name, terms in INTENT_PATTERNS.items()  # Duyệt tên loại yêu cầu và nhóm từ khóa của từng loại.
        if any(term in text for term in terms)  # Chỉ lấy loại yêu cầu khi có ít nhất một từ khóa xuất hiện trong câu hỏi.
    )  # Kết thúc việc tạo danh sách loại yêu cầu; tuple giúp kết quả gọn và không bị sửa ngoài ý muốn.

    exact_fact_risk = bool(  # Xác định câu hỏi có khả năng yêu cầu dữ kiện cụ thể hay không.
        re.search(r"\b\d{2,4}\b", text)  # Kiểm tra có số từ 2 đến 4 chữ số, thường là năm hoặc mã số cụ thể.
        or any(token in text for token in ("bao nhiêu", "năm nào", "ngày nào", "tháng nào", "ai là", "đầu tiên"))  # Kiểm tra các cụm từ thường yêu cầu con số, mốc thời gian hoặc danh tính cụ thể.
    )  # Chuyển kết quả kiểm tra thành True hoặc False.

    current_fact_risk = bool(  # Xác định câu hỏi có cần thông tin cập nhật theo thời gian hay không.
        any(token in text for token in ("hiện nay", "mới nhất", "hôm nay", "năm nay", "hiện tại", "cập nhật", "latest", "today"))  # Kiểm tra các cụm từ thể hiện yêu cầu thông tin hiện tại.
    )  # Chuyển kết quả kiểm tra thành True hoặc False.

    return KnowledgeQuery(  # Tạo đối tượng kết quả chứa toàn bộ thông tin phân tích.
        raw=raw,  # Giữ lại câu hỏi ban đầu để đối chiếu khi cần.
        normalized=text,  # Lưu câu hỏi đã chuẩn hóa.
        subject=subject,  # Lưu môn học được nhận diện.
        intents=intents,  # Lưu các loại yêu cầu được phát hiện.
        exact_fact_risk=exact_fact_risk,  # Lưu kết quả kiểm tra dữ kiện cụ thể.
        current_fact_risk=current_fact_risk,  # Lưu kết quả kiểm tra tính thời sự.
        # Exact/current claims nên ưu tiên nguồn chuẩn; model vẫn được dùng
        # nếu kho chuẩn chưa có, nhưng không nên giả vờ đã được kiểm chứng.
        needs_standard_source=exact_fact_risk or current_fact_risk,  # Cần ưu tiên nguồn chuẩn nếu câu hỏi có dữ kiện cụ thể hoặc cần thông tin mới.
        model_fallback_allowed=True,  # Vẫn cho phép model trả lời dự phòng nếu kho chuẩn không có dữ liệu; không đồng nghĩa câu trả lời đã được xác minh.
        keywords=tuple(word for word in re.findall(r"[0-9A-Za-zÀ-ỹĐđ]+", text) if len(word) >= 2)[:24],  # Tách từ khóa từ câu hỏi, bỏ từ quá ngắn và chỉ giữ tối đa 24 từ để giới hạn kích thước dữ liệu.
    )  # Trả đối tượng KnowledgeQuery cho module gọi hàm.