"""chuan_hoa_ky_hieu.py — Đưa câu trả lời về CHỮ THUẦN cho khung chat không render markdown/LaTeX.

Khung chat của Hân hiển thị chữ thuần, nên `**đậm**`, `# tiêu đề`, `\\[ n_{\\text{axit}} = C \\times V \\]` hiện nguyên
dạng và rất khó đọc. Hàm `lam_sach_van_ban_chat` đổi chúng thành chữ dễ đọc:

    **axit + bazơ**            -> axit + bazơ
    \\[ n_{\\text{axit}} = C \\times V \\]  -> n(axit) = C × V
    H_2O, x^2, \\frac{a}{b}   -> H₂O, x², (a)/(b)

Khối code ```...``` được giữ nguyên (không đụng vào code). Có thể tắt bằng biến môi trường HAN_CHUAN_HOA_KY_HIEU=0
(ví dụ sau này frontend đã render được markdown/KaTeX).
"""
from __future__ import annotations

import re

_SUB = {"0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉",
        "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎"}
_SUP = {"0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
        "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", "n": "ⁿ", "i": "ⁱ"}
_SYMBOLS = {
    r"\times": "×", r"\cdot": "·", r"\div": "÷", r"\pm": "±", r"\mp": "∓", r"\leq": "≤", r"\le": "≤", r"\geq": "≥",
    r"\ge": "≥", r"\neq": "≠", r"\ne": "≠", r"\approx": "≈", r"\equiv": "≡", r"\infty": "∞", r"\degree": "°",
    r"\rightarrow": "→", r"\Rightarrow": "⇒", r"\to": "→", r"\leftarrow": "←", r"\leftrightarrow": "↔",
    r"\rightleftharpoons": "⇌", r"\Leftrightarrow": "⇔", r"\longrightarrow": "→", r"\uparrow": "↑", r"\downarrow": "↓",
    r"\alpha": "α", r"\beta": "β", r"\gamma": "γ", r"\delta": "δ", r"\Delta": "Δ", r"\theta": "θ", r"\lambda": "λ",
    r"\mu": "μ", r"\pi": "π", r"\sigma": "σ", r"\Sigma": "Σ", r"\omega": "ω", r"\Omega": "Ω", r"\sum": "Σ",
    r"\angle": "∠", r"\perp": "⊥", r"\parallel": "∥", r"\in": "∈", r"\subset": "⊂", r"\cup": "∪", r"\cap": "∩",
    r"\ldots": "…", r"\dots": "…", r"\%": "%", r"\&": "&", r"\$": "$", r"\_": "_", r"\#": "#",
}
_SYMBOLS_SORTED = sorted(_SYMBOLS.items(), key=lambda kv: -len(kv[0]))
_WRAP_CMDS = ("text", "mathrm", "mathbf", "textbf", "textit", "mathit", "mathbb", "mathcal", "boldsymbol", "operatorname", "ce", "mbox")


def _map(chars: str, table: dict[str, str]) -> str | None:
    if chars and all(c in table for c in chars):
        return "".join(table[c] for c in chars)
    return None


def _latex_to_text(expr: str) -> str:
    t = expr
    for cmd in _WRAP_CMDS:                                   # \text{axit} -> axit
        t = re.sub(r"\\" + cmd + r"\s*\{([^{}]*)\}", r"\1", t)
    for _ in range(3):                                       # \frac{a}{b} (cho phép lồng vài tầng)
        t = re.sub(r"\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}", r"(\1)/(\2)", t)
    t = re.sub(r"\\sqrt\s*\[([^\]]*)\]\s*\{([^{}]*)\}", r"\1√(\2)", t)
    t = re.sub(r"\\sqrt\s*\{([^{}]*)\}", r"√(\1)", t)
    t = re.sub(r"\\sqrt\s*(\w)", r"√\1", t)
    t = re.sub(r"\\left\s*|\\right\s*", "", t)
    t = re.sub(r"\\(?:,|;|:|!|quad|qquad)", " ", t)
    t = t.replace("\\ ", " ").replace("\\\\", " ")
    for cmd, sym in _SYMBOLS_SORTED:
        t = t.replace(cmd, sym)

    def sub(m: re.Match[str]) -> str:
        body = m.group(1) if m.group(1) is not None else m.group(2)
        mapped = _map(body, _SUB)
        return mapped if mapped is not None else f"({body})"

    def sup(m: re.Match[str]) -> str:
        body = m.group(1) if m.group(1) is not None else m.group(2)
        mapped = _map(body, _SUP)
        return mapped if mapped is not None else f"^{body}" if len(body) == 1 else f"^({body})"

    t = re.sub(r"_\{([^{}]*)\}|_([A-Za-z0-9])", sub, t)
    t = re.sub(r"\^\{([^{}]*)\}|\^([A-Za-z0-9+\-])", sup, t)
    t = re.sub(r"\\([A-Za-z]+)", r"\1", t)                   # lệnh lạ: bỏ dấu \ giữ chữ
    t = t.replace("{", "").replace("}", "")
    return re.sub(r"[ \t]{2,}", " ", t).strip()


_MATH_BLOCKS = [
    re.compile(r"\\\[(.+?)\\\]", re.S),
    re.compile(r"\$\$(.+?)\$\$", re.S),
    re.compile(r"\\\((.+?)\\\)", re.S),
    re.compile(r"(?<![\\$\d])\$([^$\n]*?[\\^_{][^$\n]*?)\$(?!\d)"),      # $...$ chỉ khi có dấu hiệu công thức, tránh nhầm tiền
]


def _convert_math(text: str) -> str:
    def block(m: re.Match[str]) -> str:
        inner = _latex_to_text(m.group(1))
        return inner

    for rx in _MATH_BLOCKS:
        text = rx.sub(block, text)
    # Công thức "trần" không có dấu bao: n_{\text{axit}}, \times ... còn sót
    if "\\" in text or re.search(r"_\{|\^\{", text):
        text = _latex_to_text(text) if "\\" in text or "_{" in text or "^{" in text else text
    # Công thức hoá học viết trần: H_2O, CO_2 (chữ hoa + _số) -> H₂O, CO₂. Không đụng tên biến snake_case chữ thường.
    text = re.sub(r"\b([A-Z][a-z]?)_(\d+)\b", lambda m: m.group(1) + (_map(m.group(2), _SUB) or "_" + m.group(2)), text)
    text = re.sub(r"(?<=[A-Za-z\d₀-₉])_(\d+)(?=[A-Z]|\b)", lambda m: _map(m.group(1), _SUB) or m.group(0), text) if re.search(r"[A-Z][a-z]?\d*_\d", text) else text
    return text


def _strip_markdown(text: str) -> str:
    t = re.sub(r"\*\*\*(.+?)\*\*\*", r"\1", text, flags=re.S)
    t = re.sub(r"\*\*(.+?)\*\*", r"\1", t, flags=re.S)
    t = re.sub(r"__(.+?)__", r"\1", t, flags=re.S)
    t = re.sub(r"(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])", r"\1", t)           # *nghiêng*
    t = re.sub(r"(?m)^\s{0,3}#{1,6}\s+", "", t)                                         # # Tiêu đề
    t = re.sub(r"(?m)^\s{0,3}>\s?", "", t)                                              # > trích
    t = re.sub(r"(?m)^(\s*)[*•]\s+", r"\1- ", t)                                        # * mục -> - mục
    t = re.sub(r"`([^`\n]+)`", r"\1", t)                                                # `code` inline
    t = re.sub(r"(?m)^\s*([-*_])\1{2,}\s*$", "", t)                                      # --- đường kẻ
    return t


def lam_sach_van_ban_chat(text: str) -> str:
    """Chuẩn hoá một câu trả lời để hiện đẹp trong khung chat chữ thuần. An toàn với văn bản thường (không đổi)."""
    text = str(text or "")
    if not text:
        return text
    # Giữ nguyên khối code ```...```
    parts = re.split(r"(```.*?```)", text, flags=re.S)
    out = []
    for part in parts:
        if part.startswith("```") and part.endswith("```") and len(part) >= 6:
            out.append(part)
            continue
        part = _convert_math(part)
        part = _strip_markdown(part)
        out.append(part)
    result = "".join(out)
    result = re.sub(r"[ \t]+\n", "\n", result)
    result = re.sub(r"\n{3,}", "\n\n", result)
    return result.strip()


_MO_NGOAC = [("\\[", "\\]"), ("$$", "$$"), ("\\(", "\\)"), ("**", "**"), ("```", "```")]


def lam_sach_stream(text: str) -> str:
    """Làm sạch một đoạn stream ĐÃ ĐÓNG KÍN (không còn công thức/đậm dang dở): đổi LaTeX và bỏ ký hiệu markdown
    nhưng KHÔNG đụng tiêu đề/gạch đầu dòng (không biết đoạn này có bắt đầu đầu dòng thật hay không)."""
    if not text:
        return text
    parts = re.split(r"(```.*?```)", text, flags=re.S)
    out = []
    for part in parts:
        if part.startswith("```") and part.endswith("```") and len(part) >= 6:
            out.append(part)
            continue
        dau = part[: len(part) - len(part.lstrip())]
        cuoi = part[len(part.rstrip()):] if part.strip() else ""
        loi = part.strip()
        loi = _convert_math(loi)
        loi = re.sub(r"\*\*\*(.+?)\*\*\*", r"\1", loi, flags=re.S)
        loi = re.sub(r"\*\*(.+?)\*\*", r"\1", loi, flags=re.S)
        out.append(dau + loi + cuoi if part.strip() else part)      # không làm mất dấu cách ở mép đoạn
    return "".join(out)


class BoLocStream:
    """Làm sạch khi STREAM: giữ lại (chưa gửi) phần có công thức/đậm chưa đóng cho tới khi đóng, rồi mới đổi
    sang chữ thuần và gửi đi. Nhờ vậy người dùng không thấy `\\[`, `\\text{...}`, `**` thoáng qua ngay cả khi UI
    ghép các mảnh stream thay vì dùng câu cuối. Kết thúc stream phải gọi `flush()`.

    Đổi lại, một công thức dài sẽ xuất hiện một lần khi nó đóng, thay vì từng chữ."""

    MAX_HOLD = 1500          # giữ tối đa bấy nhiêu ký tự rồi cứ gửi (tránh nghẽn nếu model quên đóng)

    def __init__(self) -> None:
        self.buf = ""
        self.ngu_canh = ""        # vài ký tự cuối đã gửi, chỉ để quy tắc cần "chữ đứng trước" hoạt động qua ranh giới mảnh

    def _lam_sach(self, ready: str) -> str:
        if not ready:
            return ready
        ctx = self.ngu_canh
        gop = lam_sach_stream(ctx + ready)
        out = gop[len(ctx):] if ctx and gop.startswith(ctx) else lam_sach_stream(ready)
        self.ngu_canh = (ctx + out)[-3:]
        return out

    _LENH_DOI_SO = {"frac": 2, "dfrac": 2, "sqrt": 1, "text": 1, "mathrm": 1, "mathbf": 1, "textbf": 1, "textit": 1,
                    "mathit": 1, "mathbb": 1, "mathcal": 1, "boldsymbol": 1, "operatorname": 1, "ce": 1, "mbox": 1}

    @staticmethod
    def _doc_nhom(text: str, pos: int, so_nhom: int) -> int | None:
        """Đọc `so_nhom` nhóm {...} cân bằng liên tiếp từ `pos`; trả về vị trí sau nhóm cuối, hoặc None nếu chưa đủ."""
        for _ in range(so_nhom):
            while pos < len(text) and text[pos] in " \t":
                pos += 1
            if pos >= len(text) or text[pos] != "{":
                return None if pos >= len(text) else pos      # không có nhóm: coi như không cần chờ nữa
            depth = 0
            while pos < len(text):
                depth += (text[pos] == "{") - (text[pos] == "}")
                pos += 1
                if depth == 0:
                    break
            else:
                return None                                    # nhóm chưa đóng
            if depth != 0:
                return None
        return pos

    @staticmethod
    def _latex_pending_start(text: str) -> int:
        best = -1

        def lay(k: int) -> None:
            nonlocal best
            best = k if best == -1 else min(best, k)

        m = re.search(r"\\[A-Za-z]*$", text)                  # "\\" hoặc "\\tim" ở cuối: lệnh có thể còn dài ra
        if m:
            lay(m.start())
        for m in re.finditer(r"\\(d?frac|sqrt|text|mathrm|mathbf|textbf|textit|mathit|mathbb|mathcal|boldsymbol|operatorname|ce|mbox)(?![A-Za-z])", text):
            need = BoLocStream._LENH_DOI_SO[m.group(1)]
            pos = m.end()
            if m.group(1) == "sqrt" and text[pos:pos + 1] == "[":          # \\sqrt[n]{x}
                close = text.find("]", pos)
                if close == -1:
                    lay(m.start())
                    continue
                pos = close + 1
            if BoLocStream._doc_nhom(text, pos, need) is None:
                lay(m.start())
        for m in re.finditer(r"[_^]\{", text):                  # n_{abc}, x^{2}
            if BoLocStream._doc_nhom(text, m.end() - 1, 1) is None:
                lay(m.start())
        if text and text[-1] in "_^":                           # có thể là phần đầu của _{ hoặc ^{
            lay(len(text) - 1)
        return best

    @staticmethod
    def _unclosed_start(text: str) -> int:
        """Vị trí bắt đầu của đoạn mở mà chưa đóng (hoặc ký tự có thể là nửa đầu của dấu mở), -1 nếu không có."""
        best = -1
        spans: list[tuple[int, int]] = []              # các cặp mở-đóng ĐÃ khép kín: (đầu, cuối không gồm)
        for opener, closer in _MO_NGOAC:
            i = text.find(opener)
            while i != -1:
                j = text.find(closer, i + len(opener))
                if j == -1:
                    best = i if best == -1 else min(best, i)
                    break
                spans.append((i, j + len(closer)))
                i = text.find(opener, j + len(closer))
        # ký tự cuối có thể là nửa đầu của dấu mở ("*", "\\", "$", "`") — trừ khi nó đang nằm trong cặp đã khép kín
        tail = len(text) - 1
        if text and text[-1] in "*\\$`" and not any(a <= tail < b for a, b in spans) and (best == -1 or tail < best):
            best = tail
        # LaTeX không có dấu bao: lệnh \\xxx đang gõ dở, lệnh cần {đối số} chưa đủ, _{...}/^{...} chưa đóng
        pend = BoLocStream._latex_pending_start(text)
        if pend != -1:
            best = pend if best == -1 else min(best, pend)
        return best

    def feed(self, piece: str) -> str:
        self.buf += str(piece or "")
        cut = self._unclosed_start(self.buf)
        if cut == -1 or len(self.buf) > self.MAX_HOLD:
            ready, self.buf = self.buf, ""
        else:
            ready, self.buf = self.buf[:cut], self.buf[cut:]
        return self._lam_sach(ready)

    def flush(self) -> str:
        rest, self.buf = self.buf, ""
        return self._lam_sach(rest)