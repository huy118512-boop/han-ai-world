"""
che_do_ke_chuyen.py — STORYTELLING MODE cho Hân.

Module TÁCH RIÊNG, không đụng tới kiến trúc RAG / Safety / Memory / Persona /
Model Routing / API contract của main.py. Nhiệm vụ duy nhất của file này là
nâng cấp khả năng KỂ CHUYỆN của Hân, gồm 3 phần:

    1. detect_storytelling_intent(...)   — phát hiện ý định kể chuyện / kể tiếp
    2. build_storytelling_guidance(...)  — sinh khối hướng dẫn kể chuyện để
                                            main.py chèn thêm vào system_prompt
                                            hiện có của generate_answer()
    3. hau_kiem_ke_chuyen(...)           — hậu kiểm NHẸ trên text đã sinh ra,
                                            chỉ sửa lỗi cơ học (không gọi lại
                                            model, không đổi nội dung/ý nghĩa)

Cách dùng trong main.py (generate_answer), xem chú thích "STORYTELLING MODE"
tại các điểm chèn tương ứng.
"""

from __future__ import annotations

import re
from typing import Any

# ---------------------------------------------------------------------------
# 1) PHÁT HIỆN Ý ĐỊNH KỂ CHUYỆN
# ---------------------------------------------------------------------------

_CONTINUE_PATTERNS = [
    r"\bkể tiếp\b",
    r"\bkể nốt\b",
    r"\bviết tiếp(?:\s+(?:chuyện|câu chuyện|truyện))?\b",
    r"\btiếp tục(?:\s+(?:câu )?(?:chuyện|truyện))\b",
    r"\bchương\s+(?:tiếp|sau|kế|\d{1,2})\b",
    r"\bphần\s+(?:tiếp|sau|kế|\d{1,2})(?:\s+theo)?\b",
    r"\btập\s+(?:tiếp|sau|kế|\d{1,2})\b",
]

_STORY_PATTERNS = [
    r"\bkể(?!\s+từ\b)\b(?:\s+\S+){0,7}?\s+(?:chuyện|truyện)\b",
    r"\bkể\s+(?:mình|tớ|tôi|tui|cậu|bạn)\s+nghe\b",
    r"\bcho\s+(?:mình|tớ|tôi|tui|cậu|bạn)\s+(?:nghe|một)\b.{0,120}\b(?:truyện|chuyện)\b",
    r"\b(?:sáng tác|viết|tạo|làm)\b.{0,80}(?:truyện|chuyện|tiểu thuyết|novel|story)\b",
    r"\b(?:một|một câu)\s+(?:truyện|câu chuyện)\s+(?:về|kể về)\b",
    r"\btruyện\s+ngắn\s+(?:về|kể về)\b",
    r"\bcâu chuyện\s+(?:về|kể về)\b",
    r"\bđóng vai\b.{0,60}(?:cốt truyện|theo truyện|theo kịch bản|roleplay)\b",
    r"\broleplay\b.{0,90}(?:truyện|cốt truyện|nhân vật|kịch bản)\b",
    r"\bkể\b.{0,40}(?:huyền thoại|sự tích|cổ tích|truyện dân gian|truyền thuyết)\b",
]


_GENRE_KEYWORDS: dict[str, list[str]] = {
    "hai": ["hài", "hài hước", "buồn cười", "vui nhộn", "chọc cười", "comedy", "sitcom"],
    "parody": ["parody", "nhại", "spoof", "châm biếm nhẹ"],
    "kinh_di": ["kinh dị", "ma quái", "ma", "rùng rợn", "horror", "ám ảnh", "siêu nhiên"],
    "trinh_tham": ["trinh thám", "phá án", "thám tử", "detective", "hình sự"],
    "bi_an": ["bí ẩn", "mystery", "mật mã", "manh mối", "ẩn số"],
    "thriller": ["thriller", "giật gân", "căng thẳng", "nghẹt thở", "hồi hộp"],
    "phieu_luu": ["phiêu lưu", "adventure", "hành trình", "thám hiểm", "khám phá"],
    "hanh_dong": ["hành động", "action", "đấu", "truy đuổi", "đánh nhau"],
    "survival": ["sinh tồn", "survival", "sống sót", "sống còn"],
    "fantasy": ["fantasy", "kỳ ảo", "phép thuật", "pháp sư", "thế giới phép thuật", "rồng", "elf"],
    "sci_fi": ["sci-fi", "khoa học viễn tưởng", "viễn tưởng", "tàu vũ trụ", "robot", "android", "người máy"],
    "cyberpunk": ["cyberpunk", "thành phố neon", "hacker", "hack", "megacorp"],
    "dystopia": ["phản địa đàng", "dystopia", "xã hội phản địa đàng", "thế giới sụp đổ"],
    "noir": ["noir", "trinh thám noir", "u tối", "thám tử đường phố"],
    "tam_ly": ["tâm lý", "psychological", "nội tâm", "đấu tranh nội tâm"],
    "co_tich": ["cổ tích", "fairy tale", "truyện cổ tích"],
    "than_thoai": ["thần thoại", "mythology", "vị thần", "thần linh"],
    "dan_gian": ["dân gian", "truyện dân gian", "sự tích", "ca dao", "truyền thuyết dân gian"],
    "lich_su": ["lịch sử", "historical", "thời phong kiến", "thời chiến", "triều đại"],
    "hoc_duong": ["học đường", "học sinh", "lớp học", "sân trường", "trường học", "cấp 2", "cấp 3"],
    "tinh_ban": ["tình bạn", "bạn thân", "tình bằng hữu", "best friend"],
    "gia_dinh": ["gia đình", "cha mẹ", "anh em", "chị em", "mẹ con", "ba con"],
    "tinh_cam": ["tình yêu", "ngôn tình", "yêu đương", "romance", "romantic", "crush", "tình cảm"],
    "cam_dong": ["cảm động", "lấy nước mắt", "chữa lành", "ấm áp", "xúc động"],
    "bi_kich": ["bi kịch", "tragic", "bi thương", "đau lòng"],
    "doi_thuong": ["đời thường", "slice of life", "chuyện thường ngày", "bình dị"],
    "chinh_kich": ["chính kịch", "drama", "kịch tính"],
    "u_me": ["gothic", "u mê", "lạnh lẽo", "cổ điển u tối"],
    "huyen_bi": ["huyền bí", "occult", "nghi lễ", "cổ vật"],
}

_GENRE_PRIORITY = [
    "trinh_tham", "bi_an", "thriller", "kinh_di", "survival", "sci_fi", "cyberpunk",
    "dystopia", "fantasy", "than_thoai", "lich_su", "phieu_luu", "hanh_dong", "noir",
    "tam_ly", "bi_kich", "cam_dong", "tinh_cam", "tinh_ban", "hoc_duong", "gia_dinh",
    "doi_thuong", "hai", "parody", "co_tich", "dan_gian", "chinh_kich", "u_me", "huyen_bi",
]

_TONE_KEYWORDS: dict[str, list[str]] = {
    "vui": ["vui", "vui vẻ", "tươi", "dễ thương", "cute"],
    "am_ap": ["ấm áp", "chữa lành", "dịu dàng", "thân tình"],
    "buon": ["buồn", "u sầu", "day dứt", "man mác"],
    "u_toi": ["u tối", "dark", "đen tối", "lạnh gáy", "ám ảnh"],
    "hoi_hop": ["hồi hộp", "căng thẳng", "nghẹt thở", "khẩn trương"],
    "dien_anh": ["điện ảnh", "cinematic", "như phim", "epic"],
    "tho_mong": ["thơ mộng", "mộng mơ", "trữ tình", "thơ"],
    "absurd": ["absurd", "phi lý", "lầy", "phi lý có chủ đích"],
    "chan_thuc": ["chân thực", "đời", "tự nhiên", "realistic"],
}

_POV_PATTERNS: list[tuple[str, list[str]]] = [
    ("ngoi_1", ["ngôi thứ nhất", "ngôi 1", "góc nhìn của tôi", "xưng tôi", "xưng mình"]),
    ("ngoi_2", ["ngôi thứ hai", "ngôi 2", "xưng bạn", "xưng cậu"]),
    ("ngoi_3", ["ngôi thứ ba", "ngôi 3", "góc nhìn khách quan"]),
]

_FORMAT_PATTERNS: list[tuple[str, list[str]]] = [
    ("one_shot", ["truyện ngắn", "one shot", "one-shot", "một phần", "đọc một lần"]),
    ("series", ["series", "nhiều tập", "dài kỳ", "nhiều phần"]),
    ("chapters", ["nhiều chương", "chia chương", "theo chương", "chương"]),
    ("interactive", ["tương tác", "choose your own adventure", "chọn hướng đi", "cho mình chọn"]),
    ("roleplay", ["roleplay", "đóng vai", "nhập vai"]),
]


_LONG_HINTS = [
    "truyện dài",
    "nhiều chương",
    "nhiều phần",
    "chia chương",
    "chương 1",
    "series",
    "dài kỳ",
    "nhiều tập",
]


def _normalize(text: str) -> str:
    return (text or "").strip().lower()


def _matches_any(patterns: list[str], text: str) -> bool:
    return any(re.search(p, text) for p in patterns)


def _extract_count(text: str) -> int | None:
    patterns = (
        r"(?:chương|phần|tập)\s*(\d{1,2})",
        r"(\d{1,2})\s+(?:chương|phần|tập)",
    )
    for pattern in patterns:
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            try:
                value = int(match.group(1))
                if 1 <= value <= 30:
                    return value
            except ValueError:
                pass
    return None


def _first_match(group_map: dict[str, list[str]], text: str, priority: list[str] | None = None) -> str | None:
    keys = priority or list(group_map.keys())
    for key in keys:
        for word in group_map.get(key, []):
            if re.search(rf"(?<!\\w){re.escape(word)}(?!\\w)", text, flags=re.IGNORECASE):
                return key
    return None


def detect_storytelling_intent(
    question: str,
    recent: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Nhận diện yêu cầu kể chuyện + tham số sáng tác, không gọi LLM."""
    low = _normalize(question)
    empty = {
        "active": False,
        "is_continuation": False,
        "genre": None,
        "genres": [],
        "is_long_request": False,
        "tone": None,
        "pov": None,
        "format": None,
        "requested_count": None,
        "pace": None,
    }
    if not low:
        return empty

    is_continuation = _matches_any(_CONTINUE_PATTERNS, low)
    if is_continuation:
        has_previous = bool(recent) and any(
            isinstance(item, dict) and str(item.get("assistant", "") or "").strip()
            for item in recent
        )
        if not has_previous:
            is_continuation = False

    is_new_story = _matches_any(_STORY_PATTERNS, low)
    active = is_continuation or is_new_story
    if not active:
        return empty

    genre_hits: list[tuple[int, str]] = []
    for key in _GENRE_PRIORITY:
        positions = [
            low.find(word.lower())
            for word in _GENRE_KEYWORDS.get(key, [])
            if low.find(word.lower()) >= 0
        ]
        if positions:
            genre_hits.append((min(positions), key))
    genre_hits.sort(key=lambda item: (item[0], _GENRE_PRIORITY.index(item[1])))
    genres = [key for _position, key in genre_hits]
    genre = genres[0] if genres else None

    tone = _first_match(_TONE_KEYWORDS, low)
    pov = next((key for key, words in _POV_PATTERNS if any(re.search(rf"(?<!\\w){re.escape(word)}(?!\\w)", low) for word in words)), None)
    format_name = next((key for key, words in _FORMAT_PATTERNS if any(re.search(rf"(?<!\\w){re.escape(word)}(?!\\w)", low) for word in words)), None)
    requested_count = _extract_count(low)
    pace = "nhanh" if any(k in low for k in ("nhanh", "dồn dập", "gấp", "fast")) else "chậm" if any(k in low for k in ("chậm", "chậm rãi", "slow")) else None
    is_long_request = any(h in low for h in _LONG_HINTS) or (requested_count is not None and requested_count > 1)

    return {
        **empty,
        "active": True,
        "is_continuation": is_continuation,
        "genre": genre,
        "genres": genres,
        "is_long_request": is_long_request,
        "tone": tone,
        "pov": pov,
        "format": format_name,
        "requested_count": requested_count,
        "pace": pace,
    }


# ---------------------------------------------------------------------------
# 2) SINH KHỐI HƯỚNG DẪN KỂ CHUYỆN (chèn vào system_prompt)
# ---------------------------------------------------------------------------

_GENRE_LABELS = {
    "hai": "hài hước, dí dỏm",
    "parody": "parody/nhại vui",
    "kinh_di": "kinh dị, hồi hộp, không gore chi tiết",
    "trinh_tham": "trinh thám, phá án",
    "bi_an": "bí ẩn, mystery",
    "thriller": "thriller, căng thẳng",
    "phieu_luu": "phiêu lưu, khám phá",
    "hanh_dong": "hành động",
    "survival": "sinh tồn",
    "fantasy": "fantasy/kỳ ảo",
    "sci_fi": "khoa học viễn tưởng",
    "cyberpunk": "cyberpunk",
    "dystopia": "phản địa đàng",
    "noir": "noir, u tối",
    "tam_ly": "tâm lý, nội tâm",
    "co_tich": "cổ tích",
    "than_thoai": "thần thoại",
    "dan_gian": "dân gian/truyền thuyết",
    "lich_su": "lịch sử",
    "hoc_duong": "học đường",
    "tinh_ban": "tình bạn",
    "gia_dinh": "gia đình",
    "tinh_cam": "tình cảm lãng mạn trong sáng",
    "cam_dong": "cảm động/chữa lành",
    "bi_kich": "bi kịch",
    "doi_thuong": "đời thường",
    "chinh_kich": "chính kịch/drama",
    "u_me": "gothic/u tối",
    "huyen_bi": "huyền bí/occult",
}

_PACE_RULES = {
    "nhanh": "ưu tiên câu ngắn, nhịp dồn, cắt cảnh gọn",
    "chậm": "ưu tiên câu mềm, khoảng lặng, miêu tả cảm giác vừa đủ",
}


def _extract_previous_story_hint(recent: list[dict[str, Any]] | None) -> str:
    if not recent:
        return ""
    snippets: list[str] = []
    for item in reversed(recent[-8:]):
        if not isinstance(item, dict):
            continue
        assistant = str(item.get("assistant", "") or "").strip()
        if len(assistant) > 80:
            assistant = re.sub(r"\s*\[SKIN:[a-z_]+\]\s*$", "", assistant, flags=re.IGNORECASE).strip()
            snippets.append(assistant[:6500])
        if len(snippets) >= 2:
            break
    return "\n---\n".join(snippets)


def build_storytelling_guidance(
    intent: dict[str, Any],
    recent: list[dict[str, Any]] | None = None,
) -> str:
    if not intent or not intent.get("active"):
        return ""

    genres = list(intent.get("genres") or [])
    if not genres and intent.get("genre"):
        genres = [str(intent["genre"])]
    genre_line = ", ".join(_GENRE_LABELS.get(g, g) for g in genres[:4]) if genres else "tự chọn theo premise"
    tone = intent.get("tone")
    pov = intent.get("pov")
    format_name = intent.get("format")
    pace = intent.get("pace")

    parts = [
        "STORYTELLING MODE — BỘ ĐẠO DIỄN KỂ CHUYỆN:",
        "Người dùng muốn nghe/trải nghiệm một câu chuyện, không phải câu trả lời chat thường.",
        f"- THỂ LOẠI: {genre_line}.",
    ]
    if tone:
        parts.append(f"- TONE: {tone}.")
    if pov:
        parts.append(f"- POV: {pov}.")
    if pace:
        parts.append(f"- NHỊP: {_PACE_RULES.get(pace, pace)}.")
    if format_name:
        parts.append(f"- FORMAT: {format_name}.")
    if intent.get("requested_count"):
        parts.append(f"- SỐ CHƯƠNG/PHẦN ĐƯỢC YÊU CẦU: {intent['requested_count']}.")

    parts.extend([
        "- HOOK: mở bằng chi tiết, câu thoại, biến cố hoặc hình ảnh có sức kéo; tránh 'Ngày xửa ngày xưa'.",
        "- NHÂN VẬT: có tên, mục tiêu, trở ngại; thể hiện tính cách qua hành động/thoại.",
        "- BỐI CẢNH: đủ rõ để hình dung, tránh infodump.",
        "- CAUSE → EFFECT: biến cố dẫn tới quyết định, quyết định tạo hậu quả.",
        "- XUNG ĐỘT: có áp lực/câu hỏi trung tâm; stakes tăng dần.",
        "- DIALOGUE: mỗi nhân vật có cách nói riêng và thoại phải có tác dụng.",
        "- PAYOFF: chi tiết đã gieo phải được sử dụng hợp lý; twist không dựa vào thông tin chưa xuất hiện.",
        "- KẾT: one-shot khép mạch; truyện dài có payoff ở cảnh/chương và chỉ cliffhanger khi có chủ đích.",
        "- NHỊP: câu ngắn khi căng thẳng/hành động; mềm và chậm hơn khi cảm xúc/lắng đọng.",
        "- KHÔNG list hóa, không meta, không emoji/slang trong narration, không dùng ||| trong truyện.",
        "- Nếu premise ngắn, tự bổ sung chi tiết hợp lý để kể trọn vẹn; không hỏi lại lan man.",
    ])

    prev_hint = _extract_previous_story_hint(recent)
    if intent.get("is_continuation"):
        parts.extend([
            "- KỂ TIẾP: giữ nguyên tên, quan hệ, vật phẩm, luật thế giới, timeline, địa điểm và hậu quả.",
            "- Không reset hoặc kể lại toàn bộ phần trước; bắt đầu từ trạng thái cuối cùng có thể suy ra.",
            "- BẮT BUỘC: toàn bộ nội dung lượt này phải là tình tiết, câu thoại và diễn biến MỚI, "
            "chưa từng xuất hiện trong đoạn tham chiếu bên dưới. TUYỆT ĐỐI KHÔNG được chép lại nguyên "
            "văn hoặc gần như nguyên văn bất kỳ câu nào trong đoạn tham chiếu — đoạn đó CHỈ để tra "
            "cứu continuity (tên, bối cảnh, sự kiện), KHÔNG phải mẫu để lặp lại.",
        ])
        if prev_hint:
            parts.append("- THAM CHIẾU TRUYỆN GẦN NHẤT (chỉ để giữ continuity, không lặp nguyên văn):\n" + prev_hint)
            parts.append(
                "- NHẮC LẠI: câu trả lời lượt này không được trùng với đoạn tham chiếu ở trên; "
                "nếu thấy mình sắp viết lại câu đã có, hãy chuyển ngay sang diễn biến tiếp theo."
            )
    elif prev_hint:
        parts.append("- TRUYỆN MỚI: tránh sao chép mở đầu, motif, twist, tên nhân vật hoặc nhịp đoạn gần nhất.")

    return "\n".join(parts)


# ---------------------------------------------------------------------------
# 3) HẬU KIỂM NHẸ (light post-check) — chỉ sửa lỗi cơ học, không gọi lại model
# ---------------------------------------------------------------------------

_CLICHE_OPENERS = [
    r"^ngày xửa ngày xưa[,.\s-]*",
    r"^có một lần nọ[,.\s-]*",
    r"^chuyện kể rằng[,.\s-]*",
    r"^ngày xưa[,.\s-]*",
    r"^thuở xưa[,.\s-]*",
    r"^có một câu chuyện[,.\s-]*",
]

_SENTENCE_END_CHARS = (".", "!", "?", "…", "”", '"', ")", "»")

_NUMBERED_LINE_RE = re.compile(r"^\s*(\d+[\.\)]|[-*•])\s+")


def _strip_cliche_opener(text: str) -> str:
    stripped = text.lstrip()
    lowered = stripped.lower()
    for pattern in _CLICHE_OPENERS:
        match = re.match(pattern, lowered)
        if match:
            rest = stripped[match.end():].lstrip(" ,.-")
            if rest:
                return rest[0].upper() + rest[1:]
    return text


def _dedupe_consecutive_sentences(text: str) -> str:
    parts = re.split(r"(?<=[.!?…])\s+", text)
    out: list[str] = []
    prev_norm = None
    for part in parts:
        norm = re.sub(r"\s+", " ", part.strip().lower())
        if norm and norm == prev_norm:
            continue
        out.append(part)
        prev_norm = norm
    return " ".join(out)


def _de_listify(text: str) -> str:
    """Nếu narration bị lẫn kiểu liệt kê đánh số/gạch đầu dòng (>=2 dòng),
    gỡ bỏ ký hiệu liệt kê để đọc liền mạch hơn như văn kể chuyện."""
    lines = text.split("\n")
    numbered_count = sum(1 for line in lines if _NUMBERED_LINE_RE.match(line))
    if numbered_count < 2:
        return text
    return "\n".join(_NUMBERED_LINE_RE.sub("", line) for line in lines)


def _trim_abrupt_ending(text: str) -> str:
    """Nếu câu cuối cùng bị cụt (không có dấu kết câu) do giới hạn token,
    cắt về điểm hoàn chỉnh gần nhất — chỉ khi phần bị cắt đủ ngắn (<=200 ký
    tự) để không làm mất cả đoạn nếu model không dùng dấu câu chuẩn."""
    stripped = text.rstrip()
    if not stripped or stripped[-1] in _SENTENCE_END_CHARS:
        return text
    last_end = max((stripped.rfind(ch) for ch in _SENTENCE_END_CHARS), default=-1)
    if last_end == -1:
        return text
    if len(stripped) - (last_end + 1) <= 200:
        return stripped[: last_end + 1]
    return text


def hau_kiem_ke_chuyen(text: str) -> str:
    """Hậu kiểm NHẸ cho Storytelling Mode. Chỉ sửa lỗi cơ học trên text đã
    sinh ra — KHÔNG gọi lại model, KHÔNG đổi ý nghĩa/nội dung câu chuyện:
      - Bỏ mở đầu sáo mòn kiểu 'Ngày xửa ngày xưa...'.
      - Gỡ liệt kê đánh số/gạch đầu dòng nếu narration bị lẫn dạng danh sách.
      - Loại câu bị lặp liên tiếp.
      - Cắt câu cuối bị cụt (thiếu dấu kết câu) nếu phần cụt đủ ngắn.
    An toàn khi gọi trên text rỗng/None — trả lại nguyên trạng.
    """
    if not text or not text.strip():
        return text
    result = text
    result = _strip_cliche_opener(result)
    result = _de_listify(result)
    result = _dedupe_consecutive_sentences(result)
    result = _trim_abrupt_ending(result)
    return result.strip()


def _normalize_for_dup_check(text: str) -> str:
    cleaned = re.sub(r"\s*\[SKIN:[a-z_]+\]\s*$", "", str(text or ""), flags=re.IGNORECASE)
    cleaned = re.sub(r"[^\w\sÀ-ỹĐđ]", " ", cleaned.lower())
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def is_near_duplicate_of_last_reply(
    new_text: str,
    recent: list[dict[str, Any]] | None,
) -> bool:
    """Phát hiện new_text gần như là bản sao của câu trả lời (assistant) gần
    nhất trong recent — dùng để bắt trường hợp model được yêu cầu 'kể tiếp'
    nhưng lại chỉ chép lại y nguyên/gần nguyên văn câu chuyện cũ thay vì viết
    tiếp nội dung mới. Thuần deterministic, KHÔNG gọi LLM.
    """
    if not new_text or not recent:
        return False

    last_assistant = ""
    for item in reversed(recent):
        if isinstance(item, dict) and str(item.get("assistant", "") or "").strip():
            last_assistant = str(item["assistant"]).strip()
            break
    if not last_assistant:
        return False

    a = _normalize_for_dup_check(new_text)
    b = _normalize_for_dup_check(last_assistant)
    if not a or not b:
        return False
    if a == b:
        return True

    tokens_a = set(a.split())
    tokens_b = set(b.split())
    if not tokens_a or not tokens_b:
        return False
    overlap = len(tokens_a & tokens_b) / max(1, min(len(tokens_a), len(tokens_b)))
    # Câu mới gần như chỉ là tập con/superset của câu cũ → coi là chép lại,
    # không phải một cảnh mới thật sự (một cảnh mới sẽ có nhiều từ khác đi).
    return overlap >= 0.85 and (a in b or b in a or overlap >= 0.92)


# ---------------------------------------------------------------------------
# 4) STORY VOICE DIRECTOR — lập kế hoạch giọng đọc theo câu/cảnh
# ---------------------------------------------------------------------------

# Các cue này cố tình dùng từ khóa nhẹ, không gọi LLM. Mục tiêu là Render Free
# vẫn chạy được, nhưng giọng đọc thay đổi theo diễn biến thay vì một cảm xúc duy nhất.
_VOICE_ROLE_KEYWORDS: dict[str, tuple[str, ...]] = {
    "whisper": (
        "thì thầm", "khẽ nói", "nói khẽ", "thở khẽ", "lẩm bẩm", "rón rén",
        "rất khẽ", "nhỏ giọng",
    ),
    "suspense": (
        "im lặng", "tiếng động", "bóng tối", "cánh cửa", "hành lang", "đằng sau",
        "bỗng", "đột nhiên", "lạnh gáy", "sột soạt", "tiếng bước chân", "bí mật",
    ),
    "action": (
        "chạy", "la lên", "đánh", "đấm", "né", "đuổi theo", "truy đuổi", "nổ",
        "bắn", "nhảy", "xông tới", "gầm lên", "phóng", "kích hoạt",
    ),
    "emotional": (
        "ôm", "khóc", "nước mắt", "rưng rưng", "trái tim", "nhớ", "chia tay",
        "xin lỗi", "cảm ơn", "xúc động", "cảm động", "đừng đi", "ở lại",
    ),
    "warm": (
        "mỉm cười", "ấm áp", "bình yên", "nhẹ nhõm", "dịu dàng", "nắng", "bữa cơm",
        "gia đình", "bạn thân", "cùng nhau", "hạnh phúc",
    ),
}

_VOICE_EMOTION_KEYWORDS: dict[str, tuple[str, ...]] = {
    "laugh": ("haha", "ha ha", "buồn cười", "cười", "phì cười", "khúc khích", "dở khóc dở cười"),
    "happy": ("vui", "hạnh phúc", "phấn khích", "mừng", "háo hức", "tuyệt vời", "chiến thắng"),
    "sad": ("buồn", "khóc", "đau lòng", "cô đơn", "mất mát", "chia tay", "tuyệt vọng"),
    "scared": ("sợ", "hoảng", "khiếp", "rùng mình", "lạnh gáy", "ma", "bóng tối", "kinh dị"),
    "angry": ("giận", "tức", "quát", "gầm", "phẫn nộ", "bực", "căm giận"),
    "touched": ("cảm động", "xúc động", "rưng rưng", "ấm lòng", "biết ơn", "trân trọng"),
    "love": ("yêu", "thương", "nhớ em", "nhớ anh", "ôm", "trái tim", "crush"),
    "cute": ("dễ thương", "đáng yêu", "lí lắc", "ngây ngô", "cute"),
    "proud": ("tự hào", "chiến thắng", "đỉnh", "can đảm", "anh hùng"),
    "silly": ("lú", "ngơ", "ngốc", "khùng", "lầy", "vấp", "té"),
}

_STORY_GENRE_DEFAULT_EMOTION = {
    "hai": "laugh",
    "parody": "silly",
    "kinh_di": "scared",
    "trinh_tham": "scared",
    "bi_an": "scared",
    "thriller": "scared",
    "phieu_luu": "happy",
    "hanh_dong": "proud",
    "survival": "scared",
    "fantasy": "happy",
    "sci_fi": "happy",
    "cyberpunk": "scared",
    "dystopia": "sad",
    "noir": "scared",
    "tam_ly": "sad",
    "co_tich": "warm",
    "than_thoai": "proud",
    "dan_gian": "warm",
    "lich_su": "proud",
    "hoc_duong": "happy",
    "tinh_ban": "touched",
    "gia_dinh": "touched",
    "tinh_cam": "love",
    "cam_dong": "touched",
    "bi_kich": "sad",
    "doi_thuong": "warm",
    "chinh_kich": "touched",
    "u_me": "scared",
    "lich_thuong": "scared",
}


def _split_story_sentences(text: str) -> list[str]:
    """Tách câu nhưng vẫn giữ nguyên câu thoại/dấu câu cho TTS."""
    cleaned = str(text or "").strip()
    if not cleaned:
        return []
    cleaned = cleaned.replace("\r", "\n")
    # Các dòng thoại kiểu "- Minh nói..." vẫn được coi là một unit.
    parts = re.split(r"(?<=[.!?…])\s+|(?<=\")\s+(?=[A-ZÀ-Ỹ])|\n+", cleaned)
    return [part.strip() for part in parts if part.strip()]


def _count_signal(text: str, keywords: tuple[str, ...]) -> int:
     low = text.lower()
     return sum(1 for item in keywords if item in low)

def _phrase_present(text: str, phrase: str) -> bool:
      """Kiểm tra một cụm từ/khoá có xuất hiện trong đoạn text hay không."""
      if not phrase:
          return False
      return phrase.lower() in text
      
def _infer_story_genre_for_voice(text: str, requested_genre: str | None = None) -> str | None:
    if requested_genre and requested_genre in _GENRE_LABELS:
        return requested_genre
    for genre in _GENRE_PRIORITY:
        if any(_phrase_present(text.lower(), word) for word in _GENRE_KEYWORDS.get(genre, [])):
            return genre
    return None


def _infer_voice_role(sentence: str, index: int, total: int) -> str:
    low = sentence.lower()
    if index >= max(0, total - 2) and any(k in low for k in ("cuối cùng", "sáng hôm sau", "từ đó", "kể từ đó", "sau tất cả")):
        return "ending"
    if _count_signal(low, _VOICE_ROLE_KEYWORDS["whisper"]) > 0:
        return "whisper"
    if _count_signal(low, _VOICE_ROLE_KEYWORDS["action"]) >= 2 or sentence.count("!") >= 2:
        return "action"
    if _count_signal(low, _VOICE_ROLE_KEYWORDS["suspense"]) >= 1 or "..." in sentence or "…" in sentence:
        return "suspense"
    # Dấu ngoặc kép hoặc mẫu thoại phổ biến.
    if '"' in sentence or "“" in sentence or "”" in sentence or re.match(r"^[-–—]\s+", sentence):
        return "dialogue"
    if index == total - 1:
        return "ending"
    return "narration"


def _infer_voice_emotion(sentence: str, genre: str | None, role: str, index: int, total: int) -> tuple[str, float]:
    low = sentence.lower()

    # Cue mạnh trong câu được ưu tiên hơn cảm xúc mặc định của thể loại.
    for emotion, keywords in _VOICE_EMOTION_KEYWORDS.items():
        if any(keyword in low for keyword in keywords):
            intensity = 0.72 if role in {"action", "suspense"} else 0.58
            return emotion, intensity

    if role == "whisper":
        return ("scared" if genre in {"kinh_di", "thriller", "bi_an", "trinh_tham", "u_me", "lich_thuong"} else "sad", 0.52)
    if role == "action":
        return ("angry" if any(k in low for k in ("giận", "quát", "gầm", "phẫn nộ")) else "proud", 0.78)
    if role == "suspense":
        return "scared", 0.70
    if role == "ending":
        if genre in {"bi_kich", "buon"}:
            return "sad", 0.54
        if genre in {"cam_dong", "tinh_ban", "gia_dinh", "tinh_cam", "doi_thuong"}:
            return "touched", 0.58
        return "happy", 0.48

    default_emotion = _STORY_GENRE_DEFAULT_EMOTION.get(genre or "doi_thuong", "default")
    if default_emotion == "warm":
        default_emotion = "touched"
    # Đầu truyện thường giữ mức nhẹ; gần cao trào nhích lên một chút.
    progress = index / max(1, total - 1)
    intensity = 0.36 + 0.20 * progress
    return default_emotion, min(0.75, intensity)


def tao_ke_hoach_giong_doc(
    text: str,
    *,
    genre: str | None = None,
    tone: str | None = None,
    max_units: int = 24,
) -> dict[str, Any]:
    """Tạo kế hoạch giọng đọc cho truyện mà không gọi LLM.

    Output ổn định để Voice Engine V4 render tuần tự:
        {
            "storytelling": True,
            "genre": str | None,
            "tone": str | None,
            "units": [{"text", "role", "emotion", "intensity", "pace"}, ...]
        }
    """
    raw = str(text or "").strip()
    sentences = _split_story_sentences(raw)
    if not sentences:
        return {"storytelling": True, "genre": genre, "tone": tone, "units": []}

    chosen_genre = _infer_story_genre_for_voice(raw, genre)
    drafts: list[dict[str, Any]] = []
    total = len(sentences)
    for index, sentence in enumerate(sentences):
        role = _infer_voice_role(sentence, index, total)
        emotion, intensity = _infer_voice_emotion(sentence, chosen_genre, role, index, total)
        pace = "slow" if role in {"whisper", "ending"} else "fast" if role == "action" else "medium"
        if tone == "tho_mong":
            pace = "slow" if role != "action" else "medium"
        elif tone == "hoi_hop" and role != "ending":
            pace = "fast" if role in {"action", "suspense"} else "medium"
        drafts.append({
            "text": sentence,
            "role": role,
            "emotion": emotion,
            "intensity": round(float(intensity), 2),
            "pace": pace,
        })

    # Gộp các câu liền nhau có cùng acting profile để giảm số lần gọi Edge TTS,
    # nhưng không vượt quá giới hạn Render Free.
    grouped: list[dict[str, Any]] = []
    for item in drafts:
        if grouped:
            prev = grouped[-1]
            same_profile = (
                prev["emotion"] == item["emotion"]
                and prev["role"] == item["role"]
                and prev["pace"] == item["pace"]
            )
            if same_profile and len(prev["text"]) + len(item["text"]) + 1 <= 360:
                prev["text"] = f'{prev["text"]} {item["text"]}'
                prev["intensity"] = max(prev["intensity"], item["intensity"])
                continue
        grouped.append(dict(item))

    if len(grouped) > max_units:
        # Gộp từ cuối về đầu để giữ các cue mạnh ở đầu/cuối mà vẫn giữ toàn bộ text.
        while len(grouped) > max_units:
            best_index = None
            best_score = 10**9
            for i in range(len(grouped) - 1):
                a, b = grouped[i], grouped[i + 1]
                compatibility = 0 if a["emotion"] == b["emotion"] else 3
                size_penalty = len(a["text"]) + len(b["text"])
                score = compatibility * 1000 + size_penalty
                if score < best_score:
                    best_score = score
                    best_index = i
            if best_index is None:
                break
            a = grouped[best_index]
            b = grouped[best_index + 1]
            a["text"] = f'{a["text"]} {b["text"]}'
            a["intensity"] = max(a["intensity"], b["intensity"])
            grouped.pop(best_index + 1)

    return {
        "storytelling": True,
        "genre": chosen_genre,
        "tone": tone,
        "units": grouped,
    }


def nhan_dien_van_ban_ke_chuyen(text: str) -> bool:
    """Nhận diện story text để /api/tts tự dùng acting khi client cũ chỉ gửi text."""
    raw = str(text or "").strip()
    if len(raw) < 180:
        return False
    low = raw.lower()
    sentence_count = len(_split_story_sentences(raw))
    score = 0

    if re.search(r"\b(?:chương|phần|tập)\s*\d*\b", low):
        score += 3

    quote_count = raw.count("“") + raw.count("”") + raw.count('"')
    if quote_count >= 2:
        score += 2

    if len(re.findall(r"(?m)^\s*[-–—]\s+", raw)) >= 2:
        score += 1

    narrative_words = (
        "anh ấy", "cô ấy", "cậu ấy", "hắn", "nàng", "chàng", "bỗng", "đột nhiên",
        "sáng hôm sau", "đêm đó", "ngày hôm ấy", "trong căn phòng", "ngoài cửa sổ",
        "lúc ấy", "khi đó", "một lúc sau", "cuối cùng", "chạy về", "bước vào", "nhìn thấy",
    )
    narrative_hits = sum(1 for word in narrative_words if word in low)
    if narrative_hits >= 2:
        score += 2
    if narrative_hits >= 5:
        score += 1

    if sentence_count >= 6:
        score += 1

    # Cần tín hiệu kể chuyện đủ mạnh; tránh bắt nhầm bài tư vấn dài chỉ vì có nhiều câu.
    return score >= 4 or (quote_count >= 2 and narrative_hits >= 2 and sentence_count >= 5)