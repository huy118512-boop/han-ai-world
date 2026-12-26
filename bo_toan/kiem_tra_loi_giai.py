"""Kiểm tra cơ bản câu trả lời toán trước khi trả về cho người dùng.

v2.127: so khớp kết quả theo GIÁ TRỊ thay vì so chuỗi. Bản cũ kiểm `ket_qua not in answer` nên SymPy trả "5/2"
mà lời giải đúng viết "2,5" hoặc "\\frac{5}{2}" vẫn bị cảnh báo -> hậu kiểm gọi model viết lại lần nữa (tốn token)
và có thể thay một lời giải đúng bằng bản khác."""
from __future__ import annotations

import re
from typing import Any

try:
    from .bo_tinh_toan import KetQuaTinhToan  # type: ignore
except Exception:
    from bo_tinh_toan import KetQuaTinhToan

try:
    import sympy as _sp
except Exception:  # pragma: no cover
    _sp = None


def _so_trong_cau(answer: str) -> list[tuple[float, int]]:
    """Mọi số xuất hiện trong lời giải (kể cả phân số a/b, \\frac{a}{b}, dấu phẩy thập phân) kèm số chữ số thập phân."""
    t = str(answer or "").replace("−", "-").replace("–", "-")
    t = re.sub(r"\\d?frac\s*\{\s*(-?[\d.,]+)\s*\}\s*\{\s*([\d.,]+)\s*\}", r"\1/\2", t)
    out: list[tuple[float, int]] = []
    num = r"-?\d+(?:[.,]\d+)?"
    for m in re.finditer(rf"({num})\s*/\s*({num})|({num})", t):
        try:
            if m.group(1) is not None:
                b = float(m.group(2).replace(",", "."))
                if b != 0:
                    out.append((float(m.group(1).replace(",", ".")) / b, 12))
            else:
                raw = m.group(3)
                dec = len(raw.split(",")[-1].split(".")[-1]) if re.search(r"[.,]\d", raw) else 0
                out.append((float(raw.replace(",", ".")), dec))
        except ValueError:
            continue
    return out


def _khop_so(target: float, found: list[tuple[float, int]]) -> bool:
    for a, dec in found:
        if dec >= 12:
            if abs(a - target) <= 1e-9 * max(1.0, abs(target)):
                return True
        elif abs(round(target, dec) - a) < 10 ** -(dec + 1) or abs(a - target) <= 1e-9 * max(1.0, abs(target)):
            return True
    return False


def _chuan_chuoi(s: str) -> str:
    s = re.sub(r"\\(?:cdot|times|left|right)|[\s*\\{}$]", "", str(s or ""))
    return s.replace("**", "^").replace("−", "-").lower()


def ket_qua_co_trong_loi_giai(ket_qua: str, answer: str, cau_hoi: str = "") -> bool:
    """True nếu lời giải chứa kết quả kiểm chứng (so theo giá trị số, hoặc theo chuỗi đã chuẩn hoá nếu là biểu thức chữ).

    `cau_hoi` (nếu có) dùng để bỏ các phân số chỉ là chép lại đề: lời giải sai "10/4 = 3" không được tính là đúng
    chỉ vì nó viết lại "10/4" (= 2,5)."""
    ket_qua = str(ket_qua or "").strip()
    if not ket_qua:
        return True
    for frac in set(re.findall(r"\d+\s*/\s*\d+", str(cau_hoi or ""))):
        answer = answer.replace(frac, " ")
    if ket_qua in answer or _chuan_chuoi(ket_qua) in _chuan_chuoi(answer):
        return True
    if _sp is None:
        return False
    found = _so_trong_cau(answer)
    items = [x.strip() for x in ket_qua.split(",") if x.strip()]
    if not found or not items:
        return False
    try:
        targets = [float(_sp.N(_sp.sympify(item, rational=True))) for item in items]
    except Exception:
        return False
    return all(_khop_so(t, found) for t in targets)


def kiem_tra_cau_tra_loi_toan(cau_hoi: str, cau_tra_loi: str, ket_qua_tinh: KetQuaTinhToan | None = None) -> dict[str, Any]:
    """Kiểm tra định dạng/chất lượng tối thiểu, không đánh giá phong cách."""
    answer = str(cau_tra_loi or "").strip()
    issues: list[str] = []

    if not answer:
        issues.append("Câu trả lời rỗng.")
    if re.search(r"(?:đề bài|dữ kiện)\s+(?:là|gồm)?\s*[^.]{0,10}\.{0,1}\s*$", answer.lower()):
        issues.append("Có dấu hiệu kết thúc dang dở.")

    if ket_qua_tinh and ket_qua_tinh.thanh_cong and ket_qua_tinh.ket_qua:
        # Chỉ cảnh báo khi đáp án kiểm chứng được hoàn toàn nhưng không xuất hiện trong phần kết luận.
        co_loi_ket = any(k in answer.lower() for k in ("kết quả", "đáp án", "đáp số", "kết luận"))
        if not ket_qua_co_trong_loi_giai(ket_qua_tinh.ket_qua, answer, cau_hoi) and not co_loi_ket:
            issues.append("Chưa thấy kết quả kiểm chứng trong câu trả lời.")

    la_toan = bool(re.search(r"(?:=|→|=>|x\s*=|y\s*=|kết quả|đáp số|kết luận)", answer, flags=re.I))
    return {
        "hop_le": len(issues) == 0,
        "co_dau_hieu_toan": la_toan,
        "canh_bao": issues,
        "do_dai": len(answer),
    }