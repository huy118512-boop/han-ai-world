"""
Bộ Hoàn Thiện Câu Trả Lời — Answer Completion Guard cho Trương Gia Hân.

Nhiệm vụ:
- Phát hiện câu trả lời có dấu hiệu bị cắt giữa chừng.
- Chỉ gọi model bổ sung khi heuristic đủ mạnh.
- Giữ nguyên các ý đã có; không tự bịa dữ kiện.
- Với knowledge/RAG: ưu tiên evidence đã truyền vào.
- Với math: kiểm tra bước/kết luận.
- Giới hạn số lần sửa để không tạo vòng lặp hoặc tăng latency vô hạn.
- Không yêu cầu model tiết lộ chain-of-thought.

Module độc lập: không import main.py, RAG, auth, memory hay UI.
"""

from __future__ import annotations

import re
from collections.abc import Awaitable, Callable


CompletionLLM = Callable[[str, str, int], Awaitable[str]]


MODE_TOKEN_BUDGET = {
    "conversation": 800,
    "summary": 1200,
    "knowledge": 1200,
    "math": 1400,
    "storytelling": 1700,
}

INCOMPLETE_ENDINGS = (
    "và", "hoặc", "nhưng", "vì", "nên", "để", "khi", "nếu", "rằng",
    "là", "của", "với", "trong", "theo", "đồng thời", "bởi vì", "sau đó",
    "thì", "mà", "do đó", "vì vậy", "từ đó", "nhằm", "qua đó",
)


# Bản sao nhỏ của bộ chặn số 1900 bịa (giữ module này độc lập, không import file khác).
_SO_1900_BIA_RE = re.compile(r"(?<!\d)1900[\s.\-]*\d(?:[\s.\-]?\d){3,5}(?!\d)(?:\s*\([^)\n]{0,80}\))?")
_SO_THAY_THE = "111 (Tổng đài Quốc gia bảo vệ trẻ em)"
_NOI_TU_RE = r"(?:\s*(?:,|;|/|hoặc|hay|và|or)\s*)"
_LAP_SO_111_RE = re.compile(r"(?<!\d)111(?!\d)(?:\s*\([^)\n]{0,80}\))?" + _NOI_TU_RE + re.escape(_SO_THAY_THE))


def _chan_so_bia(text: str) -> str:
    """Thay mọi số 1900... do model bịa bằng số 111 thật; không có số bịa thì giữ nguyên."""
    value = str(text or "")
    if not _SO_1900_BIA_RE.search(value):
        return value
    value = _SO_1900_BIA_RE.sub(_SO_THAY_THE, value)
    value = _LAP_SO_111_RE.sub(_SO_THAY_THE, value)
    return re.sub(re.escape(_SO_THAY_THE) + _NOI_TU_RE + re.escape(_SO_THAY_THE), _SO_THAY_THE, value)


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


def looks_like_truncated_response(
    text: str,
    mode: str = "conversation",
    finish_reason: str | None = None,
) -> bool:
    """Detector bảo thủ: thà bỏ qua một ca mơ hồ còn hơn tự ý sửa nội dung đúng."""
    raw = str(text or "").strip()
    if not raw:
        return False

    value = _normalize(raw)
    if len(value) < 60:
        return False

    # Dấu hiệu model/stream đã chạm trần token.
    if str(finish_reason or "").lower() == "length":
        return True

    # Dấu hiệu kết thúc có vẻ bị cắt.
    if value.endswith(("...", "…")):
        return True

    # Cấu trúc chưa đóng.
    if value.count("```") % 2 == 1:
        return True
    if value.count("(") > value.count(")"):
        return True
    if value.count("[") > value.count("]"):
        return True
    if value.count("{") > value.count("}"):
        return True
    if value.count('"') % 2 == 1:
        return True

    # Cuối câu là từ nối -> gần như chắc chắn còn thiếu phần sau.
    tail = value.lower().rstrip(" .,;:!?-–—")
    if any(tail == item or tail.endswith(" " + item) for item in INCOMPLETE_ENDINGS):
        return True

    # Dang một bullet/list item.
    lines = [line.strip() for line in str(text).splitlines() if line.strip()]
    if lines:
        last_line = lines[-1]
        if re.match(r"^(?:[-*•]|\d+[.)]|[A-Za-z][.)])\s*$", last_line):
            return True
        if (
            re.match(r"^(?:[-*•]|\d+[.)]|[A-Za-z][.)])\s+\S+", last_line)
            and len(last_line.split()) <= 3
        ):
            return True

    # Kết thúc bằng dấu ':' sau đoạn dài: thường là model chuẩn bị liệt kê nhưng bị cắt.
    if value.endswith(":") and len(value) >= 100:
        return True

    # Cấu trúc hành động/lệnh còn dang dở.
    if re.search(r"(?:\b(?:hãy|cần|nên|có thể|cố gắng|đừng|nhớ|thử)\s*)$", tail, re.IGNORECASE):
        return True

    if mode == "math":
        has_steps = bool(re.search(r"(?:Bước\s*[1-9]|Bước\s+đầu|Bước\s+tiếp)", value, re.IGNORECASE))
        has_conclusion = bool(re.search(r"(?:kết luận|đáp số|đáp án|vậy\s+)", value, re.IGNORECASE))
        if has_steps and not has_conclusion and len(value.split()) >= 45:
            return True

    if mode == "storytelling":
        if re.search(r"(?:bỗng|đột nhiên|vừa lúc|đang lúc|chợt|khi ấy)$", tail, re.IGNORECASE):
            return True

    return False


def _merge_candidate(original: str, candidate: str) -> str:
    """Ghép phần tiếp nối vào phần cũ, chỉ bỏ đoạn overlap nếu có."""
    base = str(original or "").strip()
    new = str(candidate or "").strip()
    if not base:
        return new
    if not new:
        return base

    # Model đôi khi vẫn trả lại toàn bộ câu trả lời dù đã được yêu cầu chỉ viết tiếp.
    if new.startswith(base):
        return new

    # Bỏ các nhãn kỹ thuật mà model có thể tự thêm.
    new = re.sub(
        r"^(?:phần tiếp theo|tiếp theo|đoạn tiếp theo|tiếp nối)\s*[:：-]?\s*",
        "",
        new,
        flags=re.IGNORECASE,
    ).strip()
    if not new:
        return base

    # Tìm overlap theo từ ở cuối phần cũ / đầu phần mới.
    base_words = base.split()
    new_words = new.split()
    max_overlap = min(32, len(base_words), len(new_words))
    for size in range(max_overlap, 3, -1):
        left = [x.lower() for x in base_words[-size:]]
        right = [x.lower() for x in new_words[:size]]
        if left == right:
            remainder = " ".join(new_words[size:]).strip()
            if not remainder:
                return base
            return base + ("" if base.endswith((" ", "\n")) else " ") + remainder

    # KHÔNG có overlap: vẫn PHẢI giữ nguyên phần cũ rồi nối phần mới.
    separator = "" if base.endswith((" ", "\n")) or new.startswith((" ", "\n")) else " "
    return base + separator + new


async def complete_truncated_answer(
    *,
    question: str,
    answer: str,
    mode: str,
    call_llm: CompletionLLM,
    evidence_text: str = "",
    max_retries: int = 2,
    finish_reason: str | None = None,
) -> str:
    """Nếu câu trả lời bị cụt: chỉ viết tiếp, ghép lại, kiểm tra lại, tối đa 2 lần."""
    current = str(answer or "").strip()
    if not current:
        return current

    retries = max(0, min(int(max_retries), 2))
    if retries == 0 or not looks_like_truncated_response(
        current, mode, finish_reason=finish_reason
    ):
        return current

    evidence = str(evidence_text or "").strip()[:12000]
    token_budget = MODE_TOKEN_BUDGET.get(mode, 1000)

    system_prompt = (
        "Bạn là bộ TIẾP NỐI câu trả lời của Trương Gia Hân. "
        "Câu trả lời trước đã bị cắt giữa chừng. "
        "NHIỆM VỤ DUY NHẤT: viết phần còn thiếu ở phía sau. "
        "KHÔNG viết lại phần đã có, KHÔNG tóm tắt lại, KHÔNG mở đầu lại câu trả lời. "
        "Bắt đầu đúng từ chỗ phần trước đang dở và kết thúc ở một điểm hoàn chỉnh tự nhiên. "
        "Giữ nguyên dữ kiện và giọng điệu của phần trước. Không bịa dữ kiện. "
        "Không nhắc token, prompt, hệ thống, quá trình suy nghĩ hay việc đang sửa câu trả lời. "
        "Không thêm câu hỏi follow-up không cần thiết. "
        "Chỉ trả về phần TIẾP THEO, không thêm nhãn như 'Phần tiếp theo:'."
    )

    for attempt in range(retries):
        prompt = (
            f"CHẾ ĐỘ: {mode}\n\n"
            f"CÂU HỎI NGƯỜI DÙNG:\n{str(question or '').strip()}\n\n"
            f"PHẦN TRẢ LỜI ĐÃ CÓ (GIỮ NGUYÊN):\n{current}\n\n"
            "Hãy chỉ viết phần tiếp theo từ đúng chỗ đang bị cắt. "
            "Không lặp lại phần đã có."
        )
        if evidence:
            prompt += f"\n\nEVIDENCE/RAG (chỉ dùng nếu cần):\n{evidence}"
        if attempt:
            prompt += (
                "\n\nLần trước vẫn chưa kết thúc trọn ý. "
                "Hãy viết thêm phần cần thiết và dừng tại điểm kết thúc tự nhiên."
            )

        try:
            candidate = (
                await call_llm(system_prompt, prompt, token_budget)
            ).strip()
        except Exception:
            break

        if not candidate:
            break

        merged = _merge_candidate(current, candidate)
        # Sau lần đầu, finish_reason của lượt cũ không còn áp dụng cho merged.
        if not looks_like_truncated_response(merged, mode):
            return _chan_so_bia(merged)
        current = merged

    return _chan_so_bia(current)