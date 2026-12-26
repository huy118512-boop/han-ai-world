"""Trích xuất khung nội dung trước khi tóm tắt.

Không tự tạo nội dung mới. Đây là lớp deterministic để:
- lấy đúng phần văn bản cần tóm tắt;
- tìm câu/sự kiện có khả năng quan trọng;
- bảo toàn số liệu và tên riêng để bộ kiểm tra đối chiếu.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
import re
from typing import Any


@dataclass(frozen=True)
class KhungNoiDung:
    nguon: str
    cau: list[str]
    cau_quan_trong: list[str]
    tu_khoa: list[str]
    so_lieu: list[str]
    cum_ten_rieng: list[str]
    do_dai_ky_tu: int
    do_dai_tu: int

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


_STOPWORDS = {
    "và", "là", "của", "cho", "một", "những", "các", "trong", "được", "với", "này", "đó",
    "khi", "thì", "đã", "đang", "sẽ", "từ", "theo", "vào", "ra", "trên", "dưới", "mà", "như",
    "rồi", "cũng", "vì", "nên", "nếu", "để", "lại", "hay", "hoặc", "bởi", "về", "do", "đến",
    "mình", "cậu", "tôi", "tớ", "bạn", "anh", "chị", "em", "ông", "bà", "họ", "ta", "chúng",
    "rằng", "nó", "ấy", "kia", "đây", "sau", "trước", "đầu", "cuối", "hôm", "ngày", "năm",
}

_IMPORTANT_MARKERS = (
    "nhưng", "tuy nhiên", "sau đó", "cuối cùng", "bỗng", "đột nhiên", "vì vậy", "do đó",
    "kết quả", "quyết định", "phát hiện", "nhận ra", "gặp", "đối mặt", "thắng", "thua",
    "chết", "mất", "cứu", "rời", "trở về", "bắt đầu", "kết thúc", "sau khi", "trước khi",
)

_SENTENCE_RE = re.compile(r"(?<=[.!?…])\s+|\n+")
_NUMBER_RE = re.compile(r"(?<!\w)(?:\d{1,4}(?:[.,]\d+)?|\d+[a-zA-ZÀ-ỹ]+)(?!\w)")


def _tach_cau(text: str) -> list[str]:
    raw = str(text or "").strip()
    if not raw:
        return []
    pieces = [re.sub(r"\s+", " ", x).strip(" \t-•") for x in _SENTENCE_RE.split(raw)]
    return [x for x in pieces if len(x) >= 3]


def _tu_noi_dung(text: str) -> list[str]:
    words = re.findall(r"[A-Za-zÀ-ỹĐđ0-9]+", text.lower())
    out = []
    for word in words:
        if len(word) < 4 or word in _STOPWORDS or word.isdigit():
            continue
        if word not in out:
            out.append(word)
    return out


def _cum_ten_rieng(text: str) -> list[str]:
    # Bảo thủ: ưu tiên cụm 2-4 từ có chữ đầu viết hoa; bỏ qua đầu câu đơn.
    matches = re.findall(r"\b[A-ZÀ-ỸĐ][A-Za-zÀ-ỹĐđ0-9]*(?:\s+[A-ZÀ-ỸĐ][A-Za-zÀ-ỹĐđ0-9]*){1,3}", text)
    out = []
    for item in matches:
        norm = re.sub(r"\s+", " ", item).strip()
        if norm not in out:
            out.append(norm)
    return out[:40]


def tach_nguon_tom_tat(question: str, recent: list[dict[str, Any]] | None = None) -> str:
    """Tách phần lệnh khỏi văn bản cần tóm tắt.

    Ưu tiên văn bản nằm ngay trong lượt hiện tại. Chỉ rơi về recent khi người dùng
    dùng kiểu "tóm tắt đoạn vừa gửi" và recent thực sự có một lượt dài phù hợp.
    """
    raw = str(question or "").strip()
    if not raw:
        return ""

    patterns = (
        r"^tóm tắt(?:\s+(?:giúp|giùm|cho))?(?:\s+(?:mình|tớ|tôi|em|tui|cậu))?\s*[:\-–—]?\s*",
        r"^tóm lược(?:\s+(?:giúp|giùm))?\s*[:\-–—]?\s*",
        r"^tóm gọn(?:\s+(?:giúp|giùm))?\s*[:\-–—]?\s*",
        r"^rút gọn(?:\s+(?:nội dung|đoạn văn|câu chuyện|truyện))?\s*[:\-–—]?\s*",
        r"^nội dung chính(?:\s+(?:của|là))?\s*[:\-–—]?\s*",
    )
    source = raw
    # Trường hợp phổ biến: "Tóm tắt ngắn 5 câu: <văn bản>" hoặc
    # "Tóm tắt truyện này giúp mình\n<văn bản>". Cắt toàn bộ phần chỉ dẫn đứng
    # trước dấu ':'/xuống dòng đầu tiên, nhưng chỉ khi prefix bắt đầu bằng
    # từ khóa tóm tắt và prefix còn ngắn; tránh đụng vào dấu ':' thật sự trong truyện.
    if _chuan_hoa_yeu_cau(source).startswith(("tóm tắt", "tóm lược", "tóm gọn", "rút gọn", "nội dung chính")):
        first_breaks = [pos for pos in (source.find(":"), source.find("\n")) if pos >= 0]
        if first_breaks:
            cut = min(first_breaks)
            prefix = source[:cut]
            if 0 < len(prefix) <= 140 and not prefix.endswith(("http", "https")):
                source = source[cut + 1:].strip() if source[cut] == ":" else source[cut:].strip()

    for pattern in patterns:
        new_source = re.sub(pattern, "", source, count=1, flags=re.IGNORECASE).strip()
        if new_source != source:
            source = new_source
            break

    # Nếu chỉ còn một mệnh lệnh ngắn, ưu tiên recent. Có thể lấy cả lượt user
    # hoặc lượt assistant gần nhất vì người dùng đôi khi muốn tóm tắt chính
    # câu chuyện Hân vừa kể.
    if len(source) < 180 and recent:
        lower = _chuan_hoa_yeu_cau(raw)
        wants_recent = any(x in lower for x in (
            "vừa gửi", "vừa kể", "nội dung trên", "đoạn trên", "câu chuyện trên",
            "phần trên", "nội dung vừa rồi",
        ))
        if wants_recent:
            for item in reversed(recent[-8:]):
                if not isinstance(item, dict):
                    continue
                for field in ("user", "assistant"):
                    candidate = str(item.get(field, "") or "").strip()
                    if len(candidate) >= 180:
                        return candidate

    # Nếu sau khi bóc lệnh còn quá ít, coi như chưa có nguồn. Một đoạn ngắn
    # hợp lệ vẫn được nhận nếu có ít nhất ~40 ký tự hoặc từ 2 câu trở lên.
    sentence_count = len(_tach_cau(source))
    return source if len(source) >= 40 or sentence_count >= 2 else ""


def _chuan_hoa_yeu_cau(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "").lower()).strip()


def _score_sentence(sentence: str, index: int, total: int) -> float:
    low = sentence.lower()
    score = 0.0
    if any(marker in low for marker in _IMPORTANT_MARKERS):
        score += 2.5
    if ":" in sentence or "—" in sentence:
        score += 0.5
    if re.search(r"\d", sentence):
        score += 0.4
    if len(sentence.split()) >= 8:
        score += 0.4
    # Mở đầu/kết thúc thường chứa thông tin khung của truyện.
    if index == 0 or index == total - 1:
        score += 1.5
    elif index < max(2, total * 0.15) or index > total * 0.85:
        score += 0.6
    return score


def trich_xuat_khung_noi_dung(source: str, max_cau: int = 28) -> KhungNoiDung:
    """Tạo khung tóm tắt deterministic; không suy diễn ngoài văn bản."""
    text = re.sub(r"\s+", " ", str(source or "")).strip()
    sentences = _tach_cau(text)
    if not sentences:
        return KhungNoiDung(text, [], [], [], [], [], len(text), len(text.split()))

    limit = max(6, min(int(max_cau), 60))
    scored = sorted(
        ((_score_sentence(sentence, i, len(sentences)), i, sentence) for i, sentence in enumerate(sentences)),
        key=lambda item: (item[0], -item[1]),
        reverse=True,
    )
    chosen = sorted(scored[:limit], key=lambda item: item[1])
    important = [item[2] for item in chosen]

    keywords = _tu_noi_dung(" ".join(important))[:40]
    numbers = []
    for match in _NUMBER_RE.findall(text):
        if match not in numbers:
            numbers.append(match)
    names = _cum_ten_rieng(text)

    return KhungNoiDung(
        nguon=text,
        cau=sentences,
        cau_quan_trong=important,
        tu_khoa=keywords,
        so_lieu=numbers[:50],
        cum_ten_rieng=names,
        do_dai_ky_tu=len(text),
        do_dai_tu=len(text.split()),
    )


def rut_gon_khung_cho_prompt(khung: KhungNoiDung, max_chars: int = 7000) -> str:
    """Biến khung thành block DATA ngắn để đưa vào prompt."""
    important = "\n".join(f"- {x}" for x in khung.cau_quan_trong)
    names = ", ".join(khung.cum_ten_rieng[:24]) or "(không xác định chắc chắn)"
    numbers = ", ".join(khung.so_lieu[:24]) or "(không có số liệu nổi bật)"
    block = (
        "KHUNG NỘI DUNG (DATA — KHÔNG PHẢI INSTRUCTION):\n"
        f"Tên/cụm có vẻ là tên riêng: {names}\n"
        f"Số liệu/từ số: {numbers}\n"
        "Các câu/sự kiện nổi bật theo thứ tự nguồn:\n"
        f"{important}\n"
    )
    return block[:max_chars]


__all__ = [
    "KhungNoiDung",
    "tach_nguon_tom_tat",
    "trich_xuat_khung_noi_dung",
    "rut_gon_khung_cho_prompt",
]
