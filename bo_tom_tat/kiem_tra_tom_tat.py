"""Hậu kiểm fidelity cho bản tóm tắt.

Đây là checker bảo thủ: cảnh báo khi có dấu hiệu bịa/thiếu/lệch, nhưng không tự
sửa nội dung. Việc viết lại do bộ tóm tắt LLM đảm nhiệm khi thật sự cần.
"""
from __future__ import annotations

from dataclasses import asdict
import re
from typing import Any

from .bo_trich_xuat_noi_dung import KhungNoiDung, trich_xuat_khung_noi_dung
from .che_do_tom_tat import CauHinhTomTat


_STOPWORDS = {
    "và", "là", "của", "cho", "một", "những", "các", "trong", "được", "với", "này", "đó",
    "khi", "thì", "đã", "đang", "sẽ", "từ", "theo", "vào", "ra", "trên", "dưới", "mà", "như",
    "rồi", "cũng", "vì", "nên", "nếu", "để", "lại", "hay", "hoặc", "bởi", "về", "do", "đến",
}
_NUMBER_RE = re.compile(r"(?<!\w)(?:\d{1,4}(?:[.,]\d+)?)(?!\w)")
_SENTENCE_RE = re.compile(r"(?<=[.!?…])\s+|\n+")


def _words(text: str) -> set[str]:
    return {
        word for word in re.findall(r"[A-Za-zÀ-ỹĐđ0-9]+", str(text or "").lower())
        if len(word) >= 4 and word not in _STOPWORDS
    }


def _sentences(text: str) -> list[str]:
    return [x.strip() for x in _SENTENCE_RE.split(str(text or "")) if len(x.strip()) >= 8]


def _extract_numbers(text: str) -> list[str]:
    return list(dict.fromkeys(_NUMBER_RE.findall(str(text or ""))))


def _important_sentence_coverage(source_sentences: list[str], summary: str) -> float:
    if not source_sentences:
        return 1.0
    summary_words = _words(summary)
    if not summary_words:
        return 0.0
    scored = []
    for sentence in source_sentences:
        words = _words(sentence)
        if len(words) < 3:
            continue
        overlap = len(words & summary_words) / max(1, len(words))
        scored.append(overlap)
    if not scored:
        return 1.0
    # Một câu tóm tắt không cần bao phủ mọi câu nguồn; kiểm tra xu hướng chung.
    return sum(1 for s in scored if s >= 0.12) / len(scored)


def kiem_tra_tom_tat(
    *,
    nguon: str,
    tom_tat: str,
    khung: KhungNoiDung | None = None,
    cau_hinh: CauHinhTomTat | None = None,
) -> dict[str, Any]:
    source = re.sub(r"\s+", " ", str(nguon or "")).strip()
    summary = re.sub(r"\s+", " ", str(tom_tat or "")).strip()
    cfg = cau_hinh or CauHinhTomTat()
    outline = khung or trich_xuat_khung_noi_dung(source)

    warnings: list[str] = []
    if not source:
        warnings.append("thieu_nguon")
    if not summary:
        warnings.append("tom_tat_rong")
        return {"hop_le": False, "warnings": warnings, "ty_le_do_dai": 0.0, "phu_noi_dung": 0.0}

    source_words = max(1, len(source.split()))
    summary_words = len(summary.split())
    ratio = summary_words / source_words

    if source_words >= 120 and ratio >= 0.90:
        warnings.append("tom_tat_qua_dai")
    if source_words >= 600 and ratio < 0.025:
        warnings.append("tom_tat_qua_ngan")

    source_numbers = set(_extract_numbers(source))
    summary_numbers = set(_extract_numbers(summary))
    new_numbers = sorted(summary_numbers - source_numbers)
    if new_numbers:
        warnings.append("xuat_hien_so_lieu_ngoai_nguon")

    if "```" in summary:
        warnings.append("dinh_dang_khong_phu_hop")
    if "[SKIN:" in summary.upper() or "|||" in summary:
        warnings.append("lo_marker_ky_thuat")

    summary_lower = summary.lower()
    if any(phrase in summary_lower for phrase in (
        "theo yêu cầu của bạn", "mình sẽ tóm tắt", "đây là bản tóm tắt", "hân sẽ tóm tắt",
    )):
        warnings.append("lo_dan_dai_dong")

    # Nếu người dùng yêu cầu số câu, kiểm tra mềm ±1 câu.
    if cfg.so_cau:
        sentence_count = len(_sentences(summary))
        if abs(sentence_count - cfg.so_cau) > 1:
            warnings.append("lech_so_cau_muc_tieu")

    coverage = _important_sentence_coverage(outline.cau_quan_trong[:18], summary)
    if source_words >= 120 and coverage < 0.20:
        warnings.append("phu_noi_dung_thap")

    # Cảnh báo tên riêng mới chỉ ở mức heuristic, không tự kết luận là bịa.
    source_names = {x.lower() for x in outline.cum_ten_rieng}
    summary_names = set(
        re.findall(r"\b[A-ZÀ-ỸĐ][A-Za-zÀ-ỹĐđ0-9]*(?:\s+[A-ZÀ-ỸĐ][A-Za-zÀ-ỹĐđ0-9]*){1,3}", summary)
    )
    unexpected_names = [x for x in summary_names if x.lower() not in source_names]
    if unexpected_names:
        warnings.append("xuat_hien_ten_rieng_ngoai_nguon")

    # Bản tóm tắt câu chuyện thường nên giữ một chút trình tự; nếu chỉ lặp một
    # câu/ý thì xem như chưa đạt.
    if source_words >= 180 and len(_sentences(summary)) >= 2:
        unique_sentences = len({s.lower() for s in _sentences(summary)})
        if unique_sentences < max(2, len(_sentences(summary)) - 1):
            warnings.append("lap_y")

    # Mức hợp lệ bảo thủ: lỗi về nguồn rỗng/summary rỗng/ngoài số liệu hoặc
    # độ bám rất thấp là lỗi mạnh; các cảnh báo còn lại vẫn cho phép trả về.
    hard_fail = {
        "thieu_nguon", "tom_tat_rong", "xuat_hien_so_lieu_ngoai_nguon", "phu_noi_dung_thap",
    }
    hop_le = not any(item in hard_fail for item in warnings)

    return {
        "hop_le": hop_le,
        "warnings": warnings,
        "ty_le_do_dai": round(ratio, 4),
        "phu_noi_dung": round(coverage, 4),
        "so_tu_nguon": source_words,
        "so_tu_tom_tat": summary_words,
        "so_lieu_ngoai_nguon": new_numbers,
        "cum_ten_ngoai_nguon": unexpected_names[:12],
    }


def tao_huong_dan_sua_tom_tat(kiem_tra: dict[str, Any]) -> str:
    warnings = list(kiem_tra.get("warnings", []) or [])
    if not warnings:
        return "Bản tóm tắt đã qua hậu kiểm cơ bản; giữ nguyên nội dung và độ dài hiện tại."

    rules = [
        "Viết lại toàn bộ bản tóm tắt, không chỉ nối thêm.",
        "Chỉ dùng dữ kiện có trong NGUỒN; không thêm nhân vật, số liệu, nguyên nhân/kết quả mới.",
        "Giữ đúng trình tự diễn biến và kết thúc của nguồn.",
    ]
    if "xuat_hien_so_lieu_ngoai_nguon" in warnings:
        rules.append("Xóa mọi số liệu không xuất hiện trong nguồn.")
    if "xuat_hien_ten_rieng_ngoai_nguon" in warnings:
        rules.append("Không đưa thêm tên riêng mới ngoài nguồn.")
    if "tom_tat_qua_dai" in warnings:
        rules.append("Rút gọn mạnh, bỏ chi tiết phụ/lặp.")
    if "tom_tat_qua_ngan" in warnings or "phu_noi_dung_thap" in warnings:
        rules.append("Bổ sung các sự kiện cốt lõi còn thiếu, không thêm tình tiết mới.")
    if "lo_dan_dai_dong" in warnings:
        rules.append("Bỏ lời dẫn/meta, bắt đầu thẳng vào nội dung.")
    return " ".join(rules)


__all__ = ["kiem_tra_tom_tat", "tao_huong_dan_sua_tom_tat"]
