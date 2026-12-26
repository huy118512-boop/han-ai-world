"""Chế độ tóm tắt tiếng Việt cho Trương Gia Hân.

Module thuần Python, không gọi mạng/LLM. Nhiệm vụ:
- nhận diện yêu cầu tóm tắt;
- phân tích độ dài/phong cách mong muốn;
- tạo hướng dẫn để bộ tóm tắt dùng thống nhất.
"""
from __future__ import annotations

from dataclasses import dataclass
import re
from typing import Any


@dataclass(frozen=True)
class CauHinhTomTat:
    kieu: str = "can_bang"  # sieu_ngan | ngan | can_bang | chi_tiet
    so_cau: int | None = None
    so_tu: int | None = None
    giu_nhan_vat: bool = True
    giu_trinh_tu: bool = True
    giu_ket_thuc: bool = True
    uu_tien_nguyen_nhan_ket_qua: bool = True


TAP_HOP_TU_KHOA_TOM_TAT = (
    "tóm tắt", "tóm lược", "tóm gọn", "tóm lại", "tóm nội dung",
    "tóm tắt truyện", "tóm tắt câu chuyện", "tóm tắt đoạn văn",
    "tóm tắt bài", "tóm tắt chương", "tóm tắt văn bản", "nội dung chính",
    "ý chính của truyện", "ý chính câu chuyện", "cốt truyện chính",
)

_TU_KHOA_KIEU_NGAN = (
    "ngắn", "ngắn gọn", "ngắn thôi", "siêu ngắn", "cực ngắn", "vắn tắt",
    "ít câu", "một đoạn ngắn",
)
_TU_KHOA_KIEU_CHI_TIET = (
    "đầy đủ", "chi tiết", "kỹ", "kĩ", "chi tiết hơn", "đủ ý", "ôn tập",
    "để học", "để ôn", "theo diễn biến",
)
_TU_KHOA_NHAN_VAT = ("nhân vật", "nhân vật chính", "ai là nhân vật")
_TU_KHOA_DIEN_BIEN = ("diễn biến", "theo trình tự", "theo mạch", "từ đầu đến cuối")


_NUMBER_OF_SENTENCES_RE = re.compile(
    r"(?:\b|^)(\d{1,2})\s*(?:câu|ý|dòng)\b", re.IGNORECASE
)
_NUMBER_OF_WORDS_RE = re.compile(
    r"(?:\b|^)(\d{2,4})\s*(?:từ|words?)\b", re.IGNORECASE
)


def _chuan_hoa(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "").lower()).strip()


def la_yeu_cau_tom_tat(question: str, recent: list[dict[str, Any]] | None = None) -> bool:
    """Nhận diện yêu cầu tóm tắt mà không cần gọi model."""
    text = _chuan_hoa(question)
    if not text:
        return False
    if any(pattern in text for pattern in TAP_HOP_TU_KHOA_TOM_TAT):
        return True

    # "viết ngắn nội dung này" là một dạng tóm tắt dù không có chữ "tóm tắt".
    if any(x in text for x in ("viết ngắn", "rút gọn nội dung", "rút gọn đoạn văn", "rút gọn truyện")):
        return True

    # Có thể dùng ngữ cảnh trước đó: "tóm lại đoạn vừa gửi".
    if recent and any(x in text for x in ("đoạn vừa gửi", "phần vừa gửi", "nội dung trên", "câu chuyện trên")):
        return True
    return False


def phan_tich_yeu_cau_tom_tat(question: str) -> CauHinhTomTat:
    """Đọc yêu cầu độ dài/phong cách từ câu hỏi."""
    text = _chuan_hoa(question)
    sentence_match = _NUMBER_OF_SENTENCES_RE.search(text)
    word_match = _NUMBER_OF_WORDS_RE.search(text)

    so_cau = int(sentence_match.group(1)) if sentence_match else None
    so_tu = int(word_match.group(1)) if word_match else None

    if "siêu ngắn" in text or "cực ngắn" in text:
        kieu = "sieu_ngan"
    elif so_cau is not None or "ngắn" in text or "vắn tắt" in text:
        kieu = "ngan"
    elif any(x in text for x in _TU_KHOA_KIEU_CHI_TIET):
        kieu = "chi_tiet"
    else:
        kieu = "can_bang"

    return CauHinhTomTat(
        kieu=kieu,
        so_cau=so_cau,
        so_tu=so_tu,
        giu_nhan_vat=True,
        giu_trinh_tu=bool(any(x in text for x in _TU_KHOA_DIEN_BIEN) or "câu chuyện" in text or "truyện" in text),
        giu_ket_thuc=True,
        uu_tien_nguyen_nhan_ket_qua=True,
    )


def tao_huong_dan_tom_tat(cau_hinh: CauHinhTomTat | None = None) -> str:
    """Tạo system guidance ngắn, rõ và dùng được cho cả model 20B/120B."""
    cfg = cau_hinh or CauHinhTomTat()
    do_dai = {
        "sieu_ngan": "Chỉ giữ cốt lõi, thường 2-3 câu hoặc rất ít ý.",
        "ngan": "Ưu tiên bản tóm tắt ngắn, tránh kể lại toàn bộ chi tiết.",
        "can_bang": "Giữ đủ mạch chính nhưng loại bỏ chi tiết phụ/lặp.",
        "chi_tiet": "Giữ nhiều sự kiện quan trọng hơn, nhưng vẫn phải ngắn hơn nguồn đáng kể.",
    }.get(cfg.kieu, "Giữ mạch chính và loại chi tiết phụ.")
    exact = []
    if cfg.so_cau:
        exact.append(f"Mục tiêu khoảng {cfg.so_cau} câu.")
    if cfg.so_tu:
        exact.append(f"Mục tiêu khoảng {cfg.so_tu} từ.")

    return (
        "CHẾ ĐỘ TÓM TẮT CHUYÊN DỤNG: Chỉ dùng nội dung nguồn làm nguồn sự thật. "
        "Không thêm tình tiết, nhân vật, số liệu, nguyên nhân hoặc kết quả không có trong nguồn. "
        "Giữ đúng tên nhân vật và các sự kiện cốt lõi. Với truyện/câu chuyện, giữ trình tự diễn biến, "
        "quan hệ nguyên nhân-kết quả và kết thúc theo nguồn; không tự viết tiếp truyện. "
        "Bỏ lời dẫn dài, ví dụ phụ, lặp ý và mô tả không cần thiết. Viết thành bản tóm tắt tự nhiên, "
        "không biến thành phân tích văn học nếu người dùng không yêu cầu. "
        f"{do_dai} " + " ".join(exact)
    )


__all__ = [
    "CauHinhTomTat",
    "TAP_HOP_TU_KHOA_TOM_TAT",
    "la_yeu_cau_tom_tat",
    "phan_tich_yeu_cau_tom_tat",
    "tao_huong_dan_tom_tat",
]
