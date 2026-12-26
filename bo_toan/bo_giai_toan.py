"""Lớp điều phối giải toán.

Mô hình Groq/GPT-oss vẫn là phần hiểu đề và tạo lời giải. Bộ này chỉ:
1) nhận diện loại bài;
2) thử tính/kiểm chứng bằng SymPy khi bài đủ rõ;
3) tạo metadata/prompt tiếng Việt cho mô hình;
4) kiểm tra tối thiểu đầu ra.
"""
from __future__ import annotations

from typing import Any, Awaitable, Callable

try:
    from .che_do_toan import tao_thong_tin_che_do_toan
    from .bo_tinh_toan import KetQuaTinhToan, thu_tinh_toan_don_gian
    from .kiem_tra_loi_giai import kiem_tra_cau_tra_loi_toan
except ImportError:  # chạy trực tiếp ngoài package (ví dụ khi kiểm thử)
    from che_do_toan import tao_thong_tin_che_do_toan  # type: ignore
    from bo_tinh_toan import KetQuaTinhToan, thu_tinh_toan_don_gian  # type: ignore
    from kiem_tra_loi_giai import kiem_tra_cau_tra_loi_toan  # type: ignore

CallModel = Callable[[str, str], Awaitable[str]]


class BoGiaiToan:
    def phan_tich(self, de_bai: str) -> dict[str, Any]:
        thong_tin = tao_thong_tin_che_do_toan(de_bai)
        ket_qua = None
        if thong_tin["la_bai_toan"]:
            try:
                ket_qua = thu_tinh_toan_don_gian(de_bai)
            except Exception:       # bộ tính không bao giờ được làm hỏng luồng chat
                ket_qua = None
        thong_tin["ket_qua_kiem_chung"] = ket_qua
        return thong_tin

    def tao_bo_ngu_canh_kiem_chung(self, phan_tich: dict[str, Any]) -> str:
        ket_qua: KetQuaTinhToan | None = phan_tich.get("ket_qua_kiem_chung")
        if not ket_qua or not ket_qua.thanh_cong:
            return "Chưa có kết quả tính toán tự động đáng tin cậy; tự giải theo đề và tự kiểm tra."
        xap_xi = f" (≈ {ket_qua.gia_tri_xap_xi})" if getattr(ket_qua, "gia_tri_xap_xi", "") else ""
        return (
            "KẾT QUẢ TÍNH TOÁN ĐỂ ĐỐI CHIẾU: "
            f"loại={ket_qua.loai}; biểu thức={ket_qua.bieu_thuc}; kết quả={ket_qua.ket_qua}{xap_xi}. "
            "Chỉ dùng kết quả này để kiểm tra; nếu không khớp đề, quay lại phân tích đề."
        )

    def kiem_tra(self, de_bai: str, cau_tra_loi: str, phan_tich: dict[str, Any] | None = None) -> dict[str, Any]:
        ket_qua = (phan_tich or {}).get("ket_qua_kiem_chung")
        return kiem_tra_cau_tra_loi_toan(de_bai, cau_tra_loi, ket_qua)


BO_GIAI_TOAN = BoGiaiToan()