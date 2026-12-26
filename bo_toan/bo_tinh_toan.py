"""Bộ tính toán và kiểm chứng toán học cho Hân.

Dùng SymPy nếu có thể để kiểm tra các phép tính có cấu trúc. Mô-đun này
không thay thế mô hình ngôn ngữ ở phần hiểu đề; nó chỉ làm lớp tính toán/kiểm chứng.

v2.127 — sửa 3 lỗi nghiêm trọng của bản cũ:
1. AN TOÀN/TREO: `sympify` chạy eval trên chuỗi của người dùng; "Tính 9^9^9^9" làm treo tiến trình
   (phan_tich được gọi đồng bộ trong luồng chat nên cả server đứng). Nay biểu thức được kiểm bằng cây AST
   với danh sách cho phép (chỉ số, biến một chữ cái, + - * / **, vài hàm toán) và giới hạn độ dài/số mũ/độ sâu.
2. DẤU PHẨY THẬP PHÂN: "Tính 1,5 + 2" từng cho "(1, 7)" (SymPy hiểu là tuple) nhưng vẫn được đưa cho model
   như "kết quả đối chiếu". Nay 1,5 được hiểu là 1.5 và không bao giờ trả về tuple.
3. PHỦ SÓNG: "Giải phương trình 2x+3=7" / "tính ... bằng mấy" trước đây không bao giờ chạy được (tiền tố tiếng Việt
   làm hỏng bộ lọc ký tự, và không hiểu "2x"). Nay có bỏ tiền tố/hậu tố và nhân ngầm "2x" -> 2*x.
"""
from __future__ import annotations

import ast
import re
from dataclasses import dataclass
from typing import Any

try:
    import sympy as sp
except Exception:  # pragma: no cover
    sp = None

MAX_LEN = 120          # độ dài biểu thức tối đa
MAX_NODES = 60         # số nút AST tối đa
MAX_EXP = 1000         # số mũ tối đa khi chỉ tính giá trị
MAX_EXP_PT = 12        # số mũ tối đa khi GIẢI phương trình (tránh x**1000 = 1)
MAX_DIGITS = 40        # số chữ số tối đa của một hằng số


@dataclass
class KetQuaTinhToan:
    thanh_cong: bool
    loai: str
    ket_qua: str = ""
    bieu_thuc: str = ""
    loi: str = ""
    gia_tri_xap_xi: str = ""     # thêm ở v2.127: dạng số thập phân để so khớp "5/2" với "2,5"


class _BieuThucKhongHopLe(ValueError):
    pass


_HAM = ("sqrt", "sin", "cos", "tan", "log", "ln", "abs")
_HANG = ("pi", "e")


def _chuan_hoa_dau_vao(text: str) -> str:
    s = str(text or "").strip()
    s = s.replace("−", "-").replace("–", "-").replace("×", "*").replace("·", "*").replace("÷", "/")
    s = re.sub(r"(?i)\bcăn\s*bậc\s*hai\s*(?:của)?\s*", "sqrt", s)
    s = re.sub(r"(?i)\bcan\s*bac\s*hai\s*(?:cua)?\s*", "sqrt", s)
    s = re.sub(r"√\s*\(", "sqrt(", s)
    s = re.sub(r"√\s*([A-Za-z0-9.]+)", r"sqrt(\1)", s)
    s = re.sub(r"(?<=\d),(?=\d)", ".", s)                  # dấu phẩy thập phân kiểu Việt: 1,5 -> 1.5
    s = s.replace("^", "**")
    s = re.sub(r"(?<=[\d)])(?=[A-Za-z(])", "*", s)          # 2x -> 2*x, 2(x+1) -> 2*(x+1), )x -> )*x
    s = re.sub(r"(?<=\))(?=\d)", "*", s)
    s = re.sub(r"(?<![A-Za-z])([xyzabctnmk])\s*\(", r"\1*(", s)   # x(x+1) -> x*(x+1)
    return re.sub(r"\s+", "", s)


def _kiem_tra_ast(node: ast.AST, dem: list[int], max_exp: int) -> None:
    dem[0] += 1
    if dem[0] > MAX_NODES:
        raise _BieuThucKhongHopLe("Biểu thức quá dài/phức tạp.")
    if isinstance(node, ast.Expression):
        _kiem_tra_ast(node.body, dem, max_exp)
    elif isinstance(node, ast.BinOp):
        if not isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow)):
            raise _BieuThucKhongHopLe("Phép toán không được hỗ trợ.")
        if isinstance(node.op, ast.Pow):
            e = node.right
            if isinstance(e, ast.UnaryOp) and isinstance(e.op, (ast.USub, ast.UAdd)):
                e = e.operand
            if not (isinstance(e, ast.Constant) and isinstance(e.value, (int, float)) and abs(e.value) <= max_exp):
                raise _BieuThucKhongHopLe("Số mũ quá lớn hoặc không phải hằng số.")
        _kiem_tra_ast(node.left, dem, max_exp)
        _kiem_tra_ast(node.right, dem, max_exp)
    elif isinstance(node, ast.UnaryOp):
        if not isinstance(node.op, (ast.USub, ast.UAdd)):
            raise _BieuThucKhongHopLe("Phép toán không được hỗ trợ.")
        _kiem_tra_ast(node.operand, dem, max_exp)
    elif isinstance(node, ast.Constant):
        if not isinstance(node.value, (int, float)) or isinstance(node.value, bool):
            raise _BieuThucKhongHopLe("Hằng số không hợp lệ.")
        if len(str(node.value).replace(".", "").replace("-", "")) > MAX_DIGITS:
            raise _BieuThucKhongHopLe("Số quá lớn.")
    elif isinstance(node, ast.Name):
        if not (node.id in _HANG or (len(node.id) == 1 and node.id.isalpha() and node.id.isascii())):
            raise _BieuThucKhongHopLe(f"Tên '{node.id}' không được hỗ trợ.")
    elif isinstance(node, ast.Call):
        if not (isinstance(node.func, ast.Name) and node.func.id in _HAM and not node.keywords and 1 <= len(node.args) <= 1):
            raise _BieuThucKhongHopLe("Hàm không được hỗ trợ.")
        for arg in node.args:
            _kiem_tra_ast(arg, dem, max_exp)
    else:
        raise _BieuThucKhongHopLe("Cú pháp không được hỗ trợ.")


def _bieu_thuc_an_toan(chuoi: str, max_exp: int = MAX_EXP):
    """Chuẩn hoá + kiểm tra AST rồi mới giao cho SymPy. Ném _BieuThucKhongHopLe nếu không an toàn."""
    if sp is None:
        raise _BieuThucKhongHopLe("Chưa cài SymPy.")
    s = _chuan_hoa_dau_vao(chuoi)
    if not s or len(s) > MAX_LEN:
        raise _BieuThucKhongHopLe("Biểu thức rỗng hoặc quá dài.")
    if re.search(r"[^0-9A-Za-z.+\-*/()]", s) or "__" in s:
        raise _BieuThucKhongHopLe("Có ký tự không được hỗ trợ.")
    try:
        tree = ast.parse(s, mode="eval")
    except SyntaxError as exc:
        raise _BieuThucKhongHopLe("Không đọc được biểu thức.") from exc
    _kiem_tra_ast(tree, [0], max_exp)
    ns: dict[str, Any] = {"sqrt": sp.sqrt, "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "log": sp.log,
                          "ln": sp.log, "abs": sp.Abs, "pi": sp.pi, "e": sp.E}
    expr = sp.sympify(s, locals=ns, rational=True)
    if not isinstance(expr, sp.Basic):
        raise _BieuThucKhongHopLe("Kết quả không phải biểu thức.")
    return expr, s


def _dinh_dang(value: Any) -> tuple[str, str]:
    kq = str(value)
    xap_xi = ""
    try:
        if getattr(value, "is_number", False) and getattr(value, "is_real", False) and not getattr(value, "is_Integer", False):
            xap_xi = str(sp.N(value, 8)).rstrip("0").rstrip(".")
    except Exception:
        xap_xi = ""
    return kq, xap_xi


def tinh_bieu_thuc(bieu_thuc: str) -> KetQuaTinhToan:
    if sp is None:
        return KetQuaTinhToan(False, "bieu_thuc", loi="Chưa cài SymPy.")
    try:
        expr, s = _bieu_thuc_an_toan(bieu_thuc)
        if expr.has(sp.zoo, sp.nan, sp.oo, -sp.oo):
            return KetQuaTinhToan(False, "bieu_thuc", bieu_thuc=s, loi="Biểu thức không xác định (chia cho 0?).")
        value = sp.simplify(expr)
        kq, xap_xi = _dinh_dang(value)
        return KetQuaTinhToan(True, "bieu_thuc", kq, s, gia_tri_xap_xi=xap_xi)
    except _BieuThucKhongHopLe as exc:
        return KetQuaTinhToan(False, "bieu_thuc", bieu_thuc=str(bieu_thuc)[:MAX_LEN], loi=str(exc))
    except Exception as exc:
        return KetQuaTinhToan(False, "bieu_thuc", bieu_thuc=str(bieu_thuc)[:MAX_LEN], loi=str(exc)[:200])


def giai_phuong_trinh_phac(thong_bao: str) -> KetQuaTinhToan:
    """Cố gắng nhận một phương trình đơn giản MỘT ẩn (ví dụ 2x+3=7, x^2=9)."""
    if sp is None:
        return KetQuaTinhToan(False, "phuong_trinh", loi="Chưa cài SymPy.")
    text = str(thong_bao or "")
    text = re.sub(r"(?i)^\s*(giải\s+phương\s+trình|giải|phương\s+trình)\s*[:：]?\s*", "", text)
    text = re.sub(r"(?i)\s*(bằng bao nhiêu|là bao nhiêu)\s*[?？.]*\s*$", "", text)
    m = re.match(r"^\s*([a-zA-Z])\s*:\s*(.+)$", text)
    expr_text = m.group(2) if m else text
    if re.search(r"[<>]", expr_text) or expr_text.count("=") != 1 or "==" in expr_text:
        return KetQuaTinhToan(False, "phuong_trinh", loi="Không nhận ra dạng phương trình một ẩn.")
    trai, phai = expr_text.split("=")
    try:
        l, _ = _bieu_thuc_an_toan(trai, MAX_EXP_PT)
        r, _ = _bieu_thuc_an_toan(phai, MAX_EXP_PT)
        bien = sorted((l.free_symbols | r.free_symbols), key=lambda x: x.name)
        if len(bien) != 1:
            return KetQuaTinhToan(False, "phuong_trinh", loi="Cần đúng một ẩn để giải tự động.")
        sols = sp.solve(sp.Eq(l, r), bien[0])
        sols = sorted(sols, key=sp.default_sort_key)
        ket_qua = ", ".join(map(str, sols)) or "Không có nghiệm"
        return KetQuaTinhToan(True, "phuong_trinh", ket_qua, f"{l} = {r}")
    except _BieuThucKhongHopLe as exc:
        return KetQuaTinhToan(False, "phuong_trinh", loi=str(exc))
    except Exception as exc:
        return KetQuaTinhToan(False, "phuong_trinh", loi=str(exc)[:200])


_TIEN_TO = re.compile(
    r"(?i)^\s*(giải\s+phương\s+trình|giải\s+pt|giải|tính\s+giá\s+trị\s+biểu\s+thức|tính\s+giá\s+trị|tính\s+toán|tính|"
    r"rút\s+gọn\s+biểu\s+thức|rút\s+gọn|tìm\s+x|cho\s+mình\s+hỏi|cho\s+em\s+hỏi|hỏi)\s*[:：]?\s*"
)
_HAU_TO = re.compile(r"(?i)\s*(bằng\s+bao\s+nhiêu|bằng\s+mấy|là\s+bao\s+nhiêu|là\s+mấy|bằng|=\s*\?|\?)\s*[?？.!]*\s*$")
_KY_TU_HOP_LE = re.compile(r"[0-9A-Za-z\s+\-*/^().,=×÷·−–√]+")


def thu_tinh_toan_don_gian(question: str) -> KetQuaTinhToan | None:
    """Tự động thử các trường hợp ít rủi ro; thất bại thì trả None để mô hình xử lý."""
    text = str(question or "").strip()
    if not text or len(text) > 160:
        return None

    cleaned = text
    for _ in range(2):
        cleaned = _TIEN_TO.sub("", cleaned)
    cleaned = _HAU_TO.sub("", cleaned).strip()
    # Chỉ coi toàn bộ câu là biểu thức khi nó gần như chỉ gồm ký tự toán học.
    if not cleaned or not _KY_TU_HOP_LE.fullmatch(cleaned) or not re.search(r"\d", cleaned):
        return None
    if not re.search(r"[+\-*/^=×÷√]|\d[A-Za-z(]", cleaned):
        return None
    if "=" in cleaned:
        result = giai_phuong_trinh_phac(cleaned)
    else:
        result = tinh_bieu_thuc(cleaned)
    return result if result.thanh_cong else None