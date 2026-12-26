"""Bộ nhận diện và định hướng cho chế độ giải toán của Hân.

Mục tiêu:
- Tách logic nhận diện bài toán khỏi main.py.
- Ưu tiên các tín hiệu tiếng Việt thường gặp trong bài tập.
- Không tự suy diễn dữ kiện.
- Không yêu cầu hoặc tiết lộ suy luận nội bộ của mô hình.

v2.127: sửa nhận diện quá rộng. Trước đây mọi câu có chữ "toán" (kể cả "kế toán"), "lim " (kể cả "lim dim"),
"giới hạn", hay ngày tháng như "18/10", "2-3 ngày" đều bị coi là bài toán, nên tin tâm sự như
"mình thi toán được 4 điểm, buồn quá" bị đẩy sang chế độ giải toán (prompt giải toán + trần 1700 token).
"""
from __future__ import annotations

import re
from typing import Any

# Từ khoá MẠNH: gần như chắc chắn là yêu cầu toán học.
TU_KHOA_MANH = (
    "giải phương trình", "giải hệ", "giải bất phương trình", "giải bất đẳng thức", "bất phương trình",
    "hệ phương trình", "phương trình", "tìm nghiệm", "đạo hàm", "nguyên hàm", "tích phân",
    "tính diện tích", "tính chu vi", "tính thể tích", "tính xác suất", "tính giá trị",
    "rút gọn biểu thức", "phân tích đa thức", "phân tích nhân tử", "khai triển", "chứng minh toán",
    "cấp số cộng", "cấp số nhân", "bài toán",
)
# Từ khoá YẾU: có thể là chuyện đời thường ("thi toán", "tổ hợp môn", "giới hạn của bản thân"),
# chỉ tính là toán khi kèm yêu cầu giải + có số/ký hiệu toán và không phải lời tâm sự.
TU_KHOA_YEU = (
    "toán", "bài tập", "giới hạn", "hình học", "đại số", "xác suất", "thống kê", "tổ hợp", "chỉnh hợp",
    "nhị thức", "vector", "vectơ", "tọa độ", "giá trị lớn nhất", "giá trị nhỏ nhất", "tính toán", "lim",
)
# Giữ tên cũ để code bên ngoài còn import được.
TAP_HOP_TU_KHOA_TOAN = TU_KHOA_MANH + TU_KHOA_YEU

TAP_HOP_TU_KHOA_TOM_TAT = (
    "tóm tắt", "tóm lược", "tóm gọn", "tóm lại",
)

_DONG_TU_YEU_CAU = re.compile(
    r"\b(giải|tính|tìm|chứng minh|rút gọn|khai triển|phân tích|hướng dẫn|giúp|làm giúp|cách làm|làm sao|"
    r"cho mình hỏi|cho em hỏi|cho tớ hỏi|bài này|câu này|đề bài|bằng bao nhiêu|bằng mấy|là bao nhiêu)\b"
)
_TAM_SU = re.compile(
    r"\b(buồn|chán|mệt|stress|áp lực|sợ|khóc|thất vọng|tủi|nản|điểm thấp|điểm kém|tệ quá|dở quá|"
    r"thi xong|vừa thi|kế toán|lim dim|được \d+(?:[.,]\d+)? điểm|chia tay|nhớ|cô đơn|lo lắng|lo quá)\b"
)
_CO_SO = re.compile(r"\d")
_KY_HIEU_TOAN = re.compile(r"[=^×÷√]|\d\s*[+*]\s*[\dxyzabc(]|[xyz]\s*[+\-*/]\s*\d")
_TU_KHOA_MANH_RX = re.compile("|".join(re.escape(k) for k in TU_KHOA_MANH) + r"|\btìm\s+[xyz]\b")
_TU_KHOA_YEU_RX = re.compile(r"(?<![\wÀ-ỹ])(?:" + "|".join(re.escape(k) for k in TU_KHOA_YEU) + r")(?![\wÀ-ỹ])")
_CUE_PHEP_TINH = re.compile(r"\bbằng\b|\bkết quả\b|\bbao nhiêu\b|\btính\s+[\d(√]|=")


def _chuan_hoa(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "").lower()).strip()


def co_bieu_thuc_toan(question: str) -> bool:
    """True nếu câu có biểu thức/phương trình thật, KHÔNG nhầm với ngày tháng, giờ giấc, khoảng "2-3 ngày",
    điểm số "9,5/10" hay số nhà "12/3"."""
    text = _chuan_hoa(question)
    if not text:
        return False
    cue = bool(_CUE_PHEP_TINH.search(text))
    t = re.sub(r"\b\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\b", " ", text)           # 18/10/2025, 2025-10-18
    t = re.sub(r"\b\d{1,2}h\d{0,2}\s*[-–]\s*\d{1,2}h\d{0,2}\b", " ", t)    # 8h-9h
    if not cue:
        t = re.sub(r"\b\d+(?:[.,]\d+)?[/-]\d+(?:[.,]\d+)?\b", " ", t)  # 18/10, 9,5/10, 2-3 ngày, 12/3 (viết liền)
    if re.search(r"\d\s*[+*×÷^]\s*\d", t):
        return True
    if cue and re.search(r"\d\s*[/-]\s*\d", t):                                # "10/4 bằng mấy", "tính 10/4"
        return True
    if re.search(r"\d\s+-\s+\d", t):                                         # "5 - 3" có khoảng trắng hai bên
        return True
    if re.search(r"(?:\b[a-z]\s*[=<>]=?\s*-?\d)|(?:\d\s*=\s*\d)|(?:\d[a-z]\s*[+\-=]\s*\d)", t):
        return True
    return False


def la_bai_toan(question: str) -> bool:
    """Trả về True khi câu hỏi có tín hiệu toán đủ rõ."""
    text = _chuan_hoa(question)
    if not text:
        return False

    co_so = bool(_CO_SO.search(text))
    tam_su = bool(_TAM_SU.search(text))
    ky_hieu = bool(_KY_HIEU_TOAN.search(text)) or co_bieu_thuc_toan(text)

    if _TU_KHOA_MANH_RX.search(text):
        # "ghét giải phương trình quá" (không có số liệu nào) là tâm sự, không phải đề bài.
        return not (tam_su and not co_so)

    if _TU_KHOA_YEU_RX.search(text):
        return bool(_DONG_TU_YEU_CAU.search(text)) and (co_so or ky_hieu) and not tam_su

    return ky_hieu and not tam_su


def xac_dinh_loai_bai_toan(question: str) -> str:
    """Phân loại mức cao; phần giải chi tiết vẫn do mô hình + bộ tính toán xử lý."""
    text = _chuan_hoa(question)
    checks = (
        ("he_phuong_trinh", ("giải hệ", "hệ phương trình", "hệ pt")),
        ("phuong_trinh", ("giải phương trình", "phương trình", "tìm x", "tìm y", "tìm nghiệm")),
        ("bat_phuong_trinh", ("bất phương trình", "giải bất phương trình")),
        ("dao_ham", ("đạo hàm", "derivative")),
        ("nguyen_ham", ("nguyên hàm", "antiderivative")),
        ("tich_phan", ("tích phân", "integral")),
        ("gioi_han", ("giới hạn", "lim(", "lim ")),
        ("rut_gon", ("rút gọn biểu thức", "rút gọn", "simplify")),
        ("phan_tich", ("phân tích nhân tử", "phân tích đa thức", "factor")),
        ("khai_trien", ("khai triển", "expand")),
        ("xac_suat", ("xác suất", "tổ hợp", "chỉnh hợp", "nhị thức")),
        ("hinh_hoc", ("hình học", "diện tích", "chu vi", "thể tích", "tam giác", "đường tròn")),
        ("thong_ke", ("thống kê", "trung bình", "phương sai", "độ lệch chuẩn")),
        ("cuc_tri", ("giá trị lớn nhất", "giá trị nhỏ nhất", "cực trị")),
    )
    for loai, patterns in checks:
        if any(p in text for p in patterns):
            return loai
    return "tinh_toan_tong_quat"


_QUY_TAC_HIEN_THI = (
    " Khung chat chỉ hiện chữ thuần: KHÔNG dùng LaTeX (\\[ \\], \\( \\), \\frac, \\times) và không dùng ** hay #. "
    "Viết công thức bằng chữ/ký hiệu thường, ví dụ: 2x + 3 = 7, x², √5, (a)/(b), n = C × V."
)


def tao_huong_dan_giai_toan(loai_bai: str) -> str:
    """Tạo hướng dẫn tiếng Việt để gắn vào system prompt."""
    chung = (
        "ĐÂY LÀ CHẾ ĐỘ GIẢI TOÁN. Hãy giải chính xác theo cách trình bày dễ học của học sinh Việt Nam. "
        "Chỉ xuất phần lời giải người dùng có thể đọc; không tiết lộ suy luận nội bộ. "
        "Không tự bịa dữ kiện hoặc điều kiện chưa có trong đề. Nếu đề thiếu dữ kiện, nêu rõ phần thiếu. "
        "Sau khi tính xong, kiểm tra lại kết quả nếu có thể." + _QUY_TAC_HIEN_THI
    )
    rieng = {
        "phuong_trinh": " Ưu tiên: xác định điều kiện -> biến đổi tương đương -> nghiệm -> thử lại/kết luận.",
        "he_phuong_trinh": " Ưu tiên: đặt điều kiện nếu cần -> chọn thế/cộng đại số hoặc phương pháp phù hợp -> kiểm tra nghiệm.",
        "bat_phuong_trinh": " Luôn chú ý chiều bất đẳng thức khi nhân/chia số âm và biểu diễn tập nghiệm rõ ràng.",
        "dao_ham": " Xác định hàm và miền xác định -> áp dụng quy tắc đạo hàm -> rút gọn kết quả.",
        "nguyen_ham": " Nhận dạng dạng hàm -> áp dụng công thức/đổi biến nếu cần -> thêm hằng số C.",
        "tich_phan": " Xác định loại tích phân -> chọn phương pháp -> tính cận hoặc nguyên hàm -> kiểm tra dấu và cận.",
        "gioi_han": " Xác định dạng vô định nếu có -> chọn biến đổi/phương pháp phù hợp -> kết luận điều kiện tồn tại.",
        "rut_gon": " Quy đồng, đặt nhân tử chung hoặc biến đổi đại số hợp lệ; cuối cùng kiểm tra điều kiện xác định.",
        "phan_tich": " Tìm nhân tử chung hoặc dùng hằng đẳng thức/phương pháp thích hợp; kiểm tra bằng khai triển lại.",
        "khai_trien": " Khai triển từng ngoặc theo quy tắc; gom hạng tử đồng dạng và kiểm tra bằng nhân ngược nếu thuận tiện.",
        "xac_suat": " Xác định không gian mẫu/số trường hợp và biến cố; nêu rõ công thức xác suất hoặc tổ hợp đã dùng.",
        "hinh_hoc": " Ghi dữ kiện hình học -> chọn định lý/công thức -> thay số -> ghi đơn vị và kết luận.",
        "thong_ke": " Xác định đúng đại lượng cần tính, công thức và tập dữ liệu; giữ nhất quán mẫu số/n.",
        "cuc_tri": " Xác định miền xét -> tìm đạo hàm/điểm tới hạn khi phù hợp -> so sánh giá trị để kết luận.",
    }.get(loai_bai, " Ưu tiên: xác định dữ kiện -> chọn phương pháp -> tính toán -> kiểm tra -> kết luận.")
    return chung + rieng


def tao_thong_tin_che_do_toan(question: str) -> dict[str, Any]:
    """Trả về gói metadata để main hoặc tác nhân suy luận dùng mà không phụ thuộc nhau."""
    loai = xac_dinh_loai_bai_toan(question) if la_bai_toan(question) else "khong_phai_toan"
    return {
        "la_bai_toan": loai != "khong_phai_toan",
        "loai_bai": loai,
        "huong_dan": tao_huong_dan_giai_toan(loai) if loai != "khong_phai_toan" else "",
    }