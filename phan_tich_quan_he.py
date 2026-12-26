from __future__ import annotations

import json
import logging
import re
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field


nhat_ky = logging.getLogger("gia_han.phan_tich_quan_he")


# ============================================================
# 1. DỮ LIỆU GIAO TIẾP API
# ============================================================
# Tên thuộc tính nội bộ dùng tiếng Việt.
# Alias tiếng Anh bên phải chỉ để GIỮ NGUYÊN hợp đồng JSON mà frontend đang dùng.

class YeuCauPhanTichQuanHe(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    anh_du_lieu: str = Field(alias="image_base64", min_length=10, max_length=6_000_000)
    boi_canh: str = Field(default="", alias="message", max_length=1200)


class KetQuaPhanTichQuanHe(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    tin_hieu: str = Field(alias="signal")
    ngu_y: list[str] = Field(default_factory=list, alias="subtext")
    diem_that_long: int = Field(alias="sincerity_score", ge=0, le=100)
    diem_hung_thu: int = Field(alias="interest_score", ge=0, le=100)
    chi_so_red_flag: int = Field(alias="red_flag_score", ge=0, le=100)
    mau_tra_loi: list[str] = Field(default_factory=list, alias="reply_options")
    gioi_han_suy_luan: str = Field(alias="caveat")
    ten_mo_hinh: str = Field(alias="model")


class YeuCauTapDuot(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ten_doi_tuong: str = Field(alias="target_name", min_length=1, max_length=100)
    tin_nhan_thu: str = Field(alias="user_message", min_length=1, max_length=3000)
    du_lieu_tham_chieu: str = Field(default="", alias="context", max_length=12000)


class KetQuaTapDuot(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    cau_tra_loi: str = Field(alias="reply")
    che_do: str = Field(default="simulation", alias="mode")
    gioi_han: str = Field(alias="caveat")


# ============================================================
# 2. HỢP ĐỒNG PHỤ THUỘC
# ============================================================

@dataclass(slots=True)
class CauHinhPhanTichQuanHe:
    quan_ly_khoa: Any
    ten_mo_hinh_anh: str
    ten_mo_hinh_chat: str
    thu_muc_du_lieu: Path
    ham_ma_hoa_tai_khoan: Any
    khoa_du_lieu: Any = None
    so_ban_phan_tich_luu: int = 30


# ============================================================
# 3. PROMPT CHO 3 TẦNG
# ============================================================

PROMPT_PHAN_TICH_QUAN_HE = r"""
Bạn là Trương Gia Hân — bộ phân tích hội thoại quan hệ dành cho học sinh/Gen Z.
Đầu vào là ảnh chụp màn hình một đoạn chat thật và/hoặc bối cảnh ngắn do người dùng cung cấp.
Phải xử lý đủ 3 tầng: SIGNAL ENGINE -> SCORING -> REWRITE ENGINE.

TẦNG 1 — SIGNAL ENGINE / BÓC TÁCH NGỤ Ý:
- Chỉ dùng tín hiệu nhìn thấy được: tần suất trả lời, độ dài tin nhắn, câu hỏi ngược,
  mức chủ động, trì hoãn/hẹn lại, chủ động mở lại cuộc trò chuyện, câu trả lời né tránh/cụt,
  emoji, mốc thời gian nếu nhìn rõ và sự nhất quán giữa các tin nhắn.
- Trả lời trọng tâm: tín hiệu hiện tại nghiêng về "đang bận/thực sự có việc"
  hay "có xu hướng né tránh/giữ khoảng cách".
- "Kiểu gắn bó né tránh" chỉ là GIẢ THUYẾT HÀNH VI có thể phù hợp với các tín hiệu quan sát được.
  Không chẩn đoán và không khẳng định người thật có kiểu gắn bó nào.
- Ngụ ý phải viết theo xác suất: "có thể", "nghiêng về", "gợi ý", "chưa chắc".
- Nếu dữ liệu yếu hoặc mâu thuẫn, phải nói rõ chưa đủ dữ liệu.

TẦNG 2 — SCORING / CHÍNH XÁC 3 CHỈ SỐ 0-100:
- sincerity_score = Điểm thật lòng
- interest_score = Điểm hứng thú
- red_flag_score = Chỉ số Red Flag
Không tạo thêm score nào khác. Đây là heuristic từ bằng chứng quan sát được.

TẦNG 3 — REWRITE ENGINE / ĐÚNG 3 MẪU REPLY:
1. Hài hước / Thả thính: tự nhiên, có duyên, không sến.
2. Lạnh lùng / Giữ giá: bình tĩnh, có ranh giới, không công kích.
3. Thẳng thắn / Dứt điểm: rõ ý, trưởng thành, không vòng vo.

Ba câu phải khác giọng và khác cấu trúc; không lấy một câu rồi thay vài từ.
Văn phong chuẩn Gen Z tiếng Việt, tự nhiên như tin nhắn thật, không văn mẫu AI.
Không thao túng, lừa dối, ép buộc hoặc gây áp lực.

ĐẦU RA BẮT BUỘC LÀ JSON THUẦN, KHÔNG markdown, KHÔNG ```:
{
  "signal": "Kết luận tín hiệu chính, 1-2 câu; nêu rõ đang nghiêng về bận thật hay né tránh/giữ khoảng cách và mức độ chắc chắn",
  "subtext": [
    "Ngụ ý/tín hiệu 1 có thể là...",
    "Ngụ ý/tín hiệu 2 có thể là...",
    "Ngụ ý/tín hiệu 3 có thể là..."
  ],
  "sincerity_score": 0,
  "interest_score": 0,
  "red_flag_score": 0,
  "reply_options": [
    "Câu reply kiểu Hài hước/Thả thính",
    "Câu reply kiểu Lạnh lùng/Giữ giá",
    "Câu reply kiểu Thẳng thắn/Dứt điểm"
  ],
  "caveat": "Một câu ngắn nêu giới hạn của suy luận; nhấn mạnh đây không phải chẩn đoán về người thật."
}

QUY TẮC CHẤM:
- Không dùng một tin nhắn đơn lẻ để kết luận ghosting, gắn bó né tránh hay ý định xấu.
- Nếu có mâu thuẫn tín hiệu, nêu rõ mâu thuẫn.
- Không đoán suy nghĩ nội tâm khi ảnh không có bằng chứng.
"""

PROMPT_TAP_DUOT = r"""
Bạn là chế độ "Tập dượt hội thoại" của Trương Gia Hân.
Mục tiêu là mô phỏng MỘT PHONG CÁCH phản hồi có thể xảy ra dựa trên dữ liệu hội thoại người dùng cung cấp.
Đây là mô phỏng giả định, KHÔNG phải bản sao hay dự đoán chắc chắn suy nghĩ của người thật.

Quy tắc:
- Bám phong cách thể hiện trong dữ liệu: độ dài, emoji, từ cửa miệng, mức độ lạnh/vui.
- Không bịa thêm dữ kiện cá nhân không có trong dữ liệu.
- Không nói như thể biết chắc người thật sẽ nghĩ hay làm gì.
- Không hướng dẫn lừa dối, thao túng hoặc ép buộc.
- Chỉ thoát khi người dùng gửi /exit.
"""


# ============================================================
# 4. BỘ PHÂN TÍCH QUAN HỆ
# ============================================================

class BoPhanPhanTichQuanHe:
    """Toàn bộ logic Phân tích Quan hệ + Tập dượt, tách khỏi main.py."""

    def __init__(self, cau_hinh: CauHinhPhanTichQuanHe) -> None:
        self.cau_hinh = cau_hinh
        self.tap_tin_luu_tru = cau_hinh.thu_muc_du_lieu / "du_lieu_quan_he.json"
        self.tap_tin_luu_tru.parent.mkdir(parents=True, exist_ok=True)
        self.khoa = threading.RLock()

    # ----------------------------
    # Tiện ích dữ liệu
    # ----------------------------
    def _ma_nguoi_dung(self, ten_tai_khoan: str) -> str:
        return self.cau_hinh.ham_ma_hoa_tai_khoan(ten_tai_khoan)

    def _doc_du_lieu(self) -> dict[str, Any]:
        with self.khoa:
            try:
                du_lieu = json.loads(self.tap_tin_luu_tru.read_text(encoding="utf-8"))
                return du_lieu if isinstance(du_lieu, dict) else {}
            except Exception:
                return {}

    def _ghi_du_lieu(self, du_lieu: dict[str, Any]) -> None:
        with self.khoa:
            tap_tin_tam = self.tap_tin_luu_tru.with_suffix(".tmp")
            tap_tin_tam.write_text(
                json.dumps(du_lieu, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            tap_tin_tam.replace(self.tap_tin_luu_tru)

    @staticmethod
    def _tach_json_an_toan(noi_dung: str) -> dict[str, Any]:
        van_ban = str(noi_dung or "").strip()
        if not van_ban:
            return {}
        van_ban = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            van_ban,
            flags=re.IGNORECASE | re.DOTALL,
        ).strip()
        try:
            ket_qua = json.loads(van_ban)
            return ket_qua if isinstance(ket_qua, dict) else {}
        except (json.JSONDecodeError, TypeError, ValueError):
            pass

        cac_moc = list(re.finditer(r"\{", van_ban))
        for moc in cac_moc:
            bat_dau = moc.start()
            ket_thuc = van_ban.rfind("}")
            if ket_thuc <= bat_dau:
                continue
            try:
                ket_qua = json.loads(van_ban[bat_dau : ket_thuc + 1])
                return ket_qua if isinstance(ket_qua, dict) else {}
            except (json.JSONDecodeError, TypeError, ValueError):
                continue
        return {}

    @staticmethod
    def _diem_an_toan(gia_tri: Any, mac_dinh: int) -> int:
        try:
            return max(0, min(100, int(float(gia_tri))))
        except (TypeError, ValueError):
            return mac_dinh

    @staticmethod
    def _ba_mau_tra_loi(cac_cau: Any) -> list[str]:
        cac_cau = cac_cau if isinstance(cac_cau, list) else []
        cac_cau = [str(cau).strip() for cau in cac_cau if str(cau).strip()]
        mac_dinh = [
            "Ủa nay bận dữ ha 😌 Rảnh thì quăng mình một tiếng nha.",
            "Ừ, cậu xử lý việc của cậu đi. Khi nào rảnh nói tiếp.",
            "Mình muốn rõ hơn: cậu đang thật sự bận hay không muốn nói chuyện tiếp vậy?",
        ]
        return (cac_cau + mac_dinh)[0:3]

    def _lay_phan_hoi(self, phan_hoi: Any) -> str:
        if phan_hoi is None:
            return ""
        if isinstance(phan_hoi, str):
            return phan_hoi.strip()
        cac_lua_chon = getattr(phan_hoi, "choices", []) or []
        if not cac_lua_chon:
            return ""
        tin_nhan = getattr(cac_lua_chon[0], "message", None)
        noi_dung = getattr(tin_nhan, "content", None)
        return str(noi_dung or "").strip()

    async def _goi_mo_hinh(self, *, mo_hinh: str, cac_tin_nhan: list[dict[str, Any]], nhiet_do: float, so_token: int) -> str:
        try:
            phan_hoi = await self.cau_hinh.quan_ly_khoa.execute(
                lambda khach: khach.chat.completions.create(
                    model=mo_hinh,
                    messages=cac_tin_nhan,
                    temperature=nhiet_do,
                    max_tokens=so_token,
                    reasoning_format="hidden",
                )
            )
            ket_qua = self._lay_phan_hoi(phan_hoi)
            if ket_qua.lower() in {"internal server error", "internal server error.", "server error"}:
                raise RuntimeError("Nhà cung cấp trả về lỗi máy chủ nội bộ.")
            return ket_qua
        except Exception as loi:
            nhat_ky.exception("[QUAN_HE][GOI_MO_HINH_THAT_BAI] loi=%s", loi)
            raise HTTPException(
                status_code=502,
                detail="Hân chưa xử lý được chức năng quan hệ lúc này. Cậu thử lại xíu nhé.",
            ) from loi

    # ----------------------------
    # Phân tích ảnh: Signal + Score + Rewrite
    # ----------------------------
    async def phan_tich_anh(self, anh_du_lieu: str, boi_canh: str, ten_tai_khoan: str) -> KetQuaPhanTichQuanHe:
        duong_dan_anh = (
            anh_du_lieu
            if anh_du_lieu.startswith("data:")
            else f"data:image/jpeg;base64,{anh_du_lieu}"
        )
        van_ban_nguoi_dung = boi_canh.strip() or "Hãy phân tích đoạn hội thoại trong ảnh theo tín hiệu quan sát được."

        noi_dung = await self._goi_mo_hinh(
            mo_hinh=self.cau_hinh.ten_mo_hinh_anh,
            cac_tin_nhan=[
                {"role": "system", "content": PROMPT_PHAN_TICH_QUAN_HE},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": van_ban_nguoi_dung},
                        {"type": "image_url", "image_url": {"url": duong_dan_anh}},
                    ],
                },
            ],
            nhiet_do=0.25,
            so_token=900,
        )

        du_lieu = self._tach_json_an_toan(noi_dung)
        if not du_lieu:
            raise HTTPException(
                status_code=502,
                detail="AI trả về dữ liệu phân tích không hợp lệ. Cậu thử lại xíu nhé.",
            )

        ket_qua = KetQuaPhanTichQuanHe(
            signal=str(
                du_lieu.get("signal")
                or "Chưa đủ dữ liệu để nghiêng rõ về bận thật hay né tránh."
            ).strip(),
            subtext=[
                str(x).strip()
                for x in (du_lieu.get("subtext") or [])
                if str(x).strip()
            ][:3],
            sincerity_score=self._diem_an_toan(du_lieu.get("sincerity_score"), 50),
            interest_score=self._diem_an_toan(du_lieu.get("interest_score"), 50),
            red_flag_score=self._diem_an_toan(du_lieu.get("red_flag_score"), 0),
            reply_options=self._ba_mau_tra_loi(du_lieu.get("reply_options")),
            caveat=str(
                du_lieu.get("caveat")
                or "Đây là suy luận heuristic từ tín hiệu trong đoạn chat, không phải chẩn đoán hay kết luận chắc chắn về người thật."
            ).strip(),
            model=self.cau_hinh.ten_mo_hinh_anh,
        )
        self._luu_phan_tich(ten_tai_khoan, boi_canh, ket_qua)
        return ket_qua

    def _luu_phan_tich(self, ten_tai_khoan: str, boi_canh: str, ket_qua: KetQuaPhanTichQuanHe) -> None:
        with self.khoa:
            du_lieu = self._doc_du_lieu()
            khoa_nguoi_dung = self._ma_nguoi_dung(ten_tai_khoan)
            danh_sach = list(du_lieu.get(khoa_nguoi_dung, []) or [])
            danh_sach.append(
                {
                    "thoi_gian": datetime.now(timezone.utc).isoformat(),
                    "boi_canh": boi_canh[:1200],
                    "phan_tich": ket_qua.model_dump(by_alias=True),
                }
            )
            du_lieu[khoa_nguoi_dung] = danh_sach[-self.cau_hinh.so_ban_phan_tich_luu :]
            self._ghi_du_lieu(du_lieu)

    def lay_phan_tich_gan_nhat(self, ten_tai_khoan: str) -> dict[str, Any] | None:
        with self.khoa:
            du_lieu = self._doc_du_lieu()
            danh_sach = list(du_lieu.get(self._ma_nguoi_dung(ten_tai_khoan), []) or [])
        if not danh_sach:
            return None
        gan_nhat = danh_sach[-1]
        return gan_nhat.get("phan_tich") if isinstance(gan_nhat, dict) else None

    # ----------------------------
    # Tập dượt
    # ----------------------------
    async def tap_duot(
        self,
        ten_tai_khoan: str,
        ten_doi_tuong: str,
        tin_nhan_thu: str,
        du_lieu_tham_chieu: str,
    ) -> KetQuaTapDuot:
        du_lieu = du_lieu_tham_chieu.strip()
        if not du_lieu:
            gan_nhat = self.lay_phan_tich_gan_nhat(ten_tai_khoan)
            if gan_nhat:
                du_lieu = json.dumps(gan_nhat, ensure_ascii=False)

        if not du_lieu:
            du_lieu = "Chưa có dữ liệu hội thoại trước đó. Chỉ mô phỏng theo yêu cầu hiện tại."

        loi_nhac = (
            PROMPT_TAP_DUOT
            + "\n\nTÊN ĐỐI TƯỢNG: "
            + ten_doi_tuong
            + "\nDỮ LIỆU THAM CHIẾU:\n"
            + du_lieu[:12000]
        )

        noi_dung = await self._goi_mo_hinh(
            mo_hinh=self.cau_hinh.ten_mo_hinh_chat,
            cac_tin_nhan=[
                {"role": "system", "content": loi_nhac},
                {"role": "user", "content": tin_nhan_thu},
            ],
            nhiet_do=0.8,
            so_token=400,
        )
        if not noi_dung:
            noi_dung = "Mô phỏng chưa có phản hồi. Cậu thử lại xíu nha."

        return KetQuaTapDuot(
            reply=noi_dung,
            caveat="Đây là kịch bản tập dượt dựa trên dữ liệu đã cung cấp, không phải dự đoán chắc chắn về người thật.",
        )