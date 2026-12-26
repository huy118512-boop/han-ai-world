"""
SƠ ĐỒ LUỒNG BẢO MẬT REQUEST

Đầu vào: POST /api/relationship/analyze + token + challenge + nonce + timestamp + ảnh
    |
    v
Kiểm tra Content-Length và token đăng nhập
    |
    v
Rate limit theo tài khoản (Sliding Window)
    |
    v
Xác minh HMAC challenge + timestamp + account + JTI + nonce
    |
    v
Tiêu thụ nonce nguyên tử trong SQLite (chống replay)
    |
    v
Memory Guard kiểm tra RAM
    |
    v
Semaphore + hàng đợi giới hạn số request ảnh đồng thời
    |
    v
Chuyển request hợp lệ tới endpoint xử lý ảnh
    |
    v
Đầu ra: endpoint tiếp tục xử lý hoặc JSON lỗi 400/401/403/413/429/503

Admin: GET/POST /api/admin/security -> xác thực admin -> đọc/cập nhật cấu hình JSON
Challenge: GET /api/security/challenge -> xác thực tài khoản -> cấp challenge HMAC có hạn dùng

cong_bao_mat.py — Cổng bảo mật request cho Trương Gia Hân
==========================================================

Mục tiêu:
1) Chống replay bằng HMAC challenge + nonce dùng một lần + timestamp.
2) Rate limit Sliding Window theo tài khoản, không chỉ theo IP.
3) Bảo vệ endpoint ảnh bằng backpressure + semaphore + memory guard.
4) Không đụng vào logic RAG/AI; lớp này đứng trước endpoint nặng.
5) Có cấu hình runtime cho admin và cấu hình mặc định từ .env.

Thiết kế an toàn:
- KHÔNG đưa AUTH_SECRET ra trình duyệt.
- Trình duyệt chỉ nhận một "challenge" đã ký HMAC bởi server.
- Challenge bị khóa vào tài khoản, JTI của token, method và path.
- Nonce được tiêu thụ nguyên tử trong SQLite => chống replay giữa nhiều worker
  trong cùng instance tốt hơn Set RAM thuần túy.
- Hết hạn challenge + cửa sổ timestamp => gói tin cũ không thể dùng lại.
- Nếu muốn scale nhiều instance/replica khác máy, nên đặt SECURITY_SHARED_NONCE_STORE
  sang Redis (module này có sẵn móc mở rộng nhưng mặc định không bắt buộc Redis).
"""

from __future__ import annotations  # Bật cách xử lý type hint tương thích với kiểu tham chiếu phía sau.

import asyncio  # Dùng tác vụ bất đồng bộ và Semaphore để giới hạn request.
import base64  # Mã hóa/giải mã Base64 URL-safe cho challenge và nonce.
import hashlib  # Tạo dấu băm SHA-256 phục vụ chữ ký HMAC.
import hmac  # Tạo và so sánh chữ ký HMAC an toàn.
import json  # Đọc/ghi dữ liệu cấu hình và payload ở định dạng JSON.
import logging  # Ghi log cảnh báo/lỗi của cổng bảo mật.
import os  # Đọc biến môi trường và sinh nonce ngẫu nhiên.
import sqlite3  # Lưu nonce đã dùng vào SQLite.
import threading  # Khóa thao tác đa luồng để tránh tranh chấp dữ liệu.
import time  # Lấy thời gian hiện tại và kiểm tra hạn challenge.
from collections import defaultdict, deque  # defaultdict tạo hàng đợi tự động; deque lưu mốc thời gian hiệu quả.
from dataclasses import dataclass, asdict  # dataclass tạo lớp cấu hình; asdict chuyển cấu hình thành dict.
from pathlib import Path  # Quản lý đường dẫn file độc lập hệ điều hành.
from typing import Any, Awaitable, Callable  # Khai báo kiểu dữ liệu linh hoạt và hàm bất đồng bộ.

from fastapi import APIRouter, Header, HTTPException, Request  # Dùng FastAPI tạo router, đọc header, báo HTTP error và nhận request.
from fastapi.responses import JSONResponse  # Trả phản hồi JSON tùy chỉnh cho request bị từ chối.
from pydantic import BaseModel, Field  # Khai báo model và ràng buộc dữ liệu đầu vào bằng Pydantic.

from auth_core import (  # Lấy các hàm/khóa xác thực dùng chung từ auth_core; không tự tạo AUTH_SECRET ở module này.
    ADMIN_KEY,  # Khóa dành cho quản trị viên nếu hệ thống cấu hình.
    AUTH_SECRET,  # Bí mật server dùng ký HMAC; tuyệt đối không gửi giá trị này xuống trình duyệt.
    _authenticate_token,  # Hàm xác thực token và lấy thông tin session/tài khoản.
    _decode_auth_token,  # Hàm giải mã token đã ký để đọc payload.
    _is_admin_account,  # Hàm kiểm tra tài khoản có quyền quản trị hay không.
    _normalize_username,  # Chuẩn hóa username để so sánh thống nhất.
)

logger = logging.getLogger("gia_han.cong_bao_mat")  # Tạo logger riêng để lọc log của module bảo mật.

# ---------------------------------------------------------------------------
# ĐƯỜNG DẪN DỮ LIỆU
# ---------------------------------------------------------------------------
_THU_MUC_GOC = Path(__file__).resolve().parent  # Lấy thư mục chứa chính file Python hiện tại.
_THU_MUC_DU_LIEU_MOI_TRUONG = os.getenv("PERSISTENT_DATA_DIR", "").strip()  # Đọc thư mục lưu dữ liệu bền vững do môi trường triển khai cấu hình.
THU_MUC_DU_LIEU = (  # Bắt đầu chọn thư mục dữ liệu thực tế.
    Path(_THU_MUC_DU_LIEU_MOI_TRUONG).expanduser().resolve()  # Nếu có cấu hình thì mở rộng dấu ~ và chuẩn hóa đường dẫn tuyệt đối.
    if _THU_MUC_DU_LIEU_MOI_TRUONG  # Điều kiện chọn nhánh cấu hình từ môi trường.
    else _THU_MUC_GOC / "data"  # Nếu không cấu hình thì lưu dữ liệu trong thư mục data cạnh file này.
)
THU_MUC_DU_LIEU.mkdir(parents=True, exist_ok=True)  # Tạo thư mục dữ liệu nếu chưa tồn tại; parents cho phép tạo cả thư mục cha.

TEP_CAU_HINH = THU_MUC_DU_LIEU / "cau_hinh_bao_mat.json"  # Đường dẫn file JSON chứa cấu hình bảo mật admin.
TEP_NONCE = THU_MUC_DU_LIEU / "nonce_bao_mat.sqlite3"  # Đường dẫn SQLite lưu nonce đã tiêu thụ để chống replay.

DUONG_DAN_ẢNH = "/api/relationship/analyze"  # Chỉ bảo vệ endpoint phân tích ảnh relationship này.
PHUONG_THUC_ẢNH = "POST"  # Chỉ áp dụng middleware bảo mật với phương thức POST.
DUONG_DAN_THACH_THUC = "/api/security/challenge"  # Đường dẫn endpoint cấp challenge cho client.

# ---------------------------------------------------------------------------
# CẤU HÌNH MẶC ĐỊNH
# ---------------------------------------------------------------------------
def _so_nguyen_moi_truong(ten: str, mac_dinh: int, toi_thieu: int, toi_da: int) -> int:  # Đọc một biến môi trường dạng số nguyên và giới hạn trong biên an toàn.
    try:  # Bắt đầu vùng xử lý cấu hình có thể sai định dạng.
        gia_tri = int(os.getenv(ten, str(mac_dinh)))  # Đọc biến môi trường; nếu thiếu thì dùng giá trị mặc định, sau đó đổi sang int.
    except (TypeError, ValueError):  # Bắt lỗi khi giá trị không thể chuyển thành số nguyên.
        gia_tri = mac_dinh  # Dùng mặc định để ứng dụng vẫn khởi động khi cấu hình sai.
    return max(toi_thieu, min(toi_da, gia_tri))  # Ép giá trị nằm giữa tối thiểu và tối đa để tránh cấu hình nguy hiểm.


def _so_thuc_moi_truong(ten: str, mac_dinh: float, toi_thieu: float, toi_da: float) -> float:  # Đọc biến môi trường dạng số thực và giới hạn trong biên cho phép.
    try:  # Bắt đầu xử lý chuyển kiểu số thực.
        gia_tri = float(os.getenv(ten, str(mac_dinh)))  # Đọc giá trị môi trường và đổi sang float.
    except (TypeError, ValueError):  # Bắt lỗi giá trị không hợp lệ.
        gia_tri = mac_dinh  # Dùng giá trị mặc định khi chuyển đổi thất bại.
    return max(toi_thieu, min(toi_da, gia_tri))  # Giới hạn số thực nằm trong khoảng an toàn.


@dataclass(frozen=True)  # Tạo dataclass bất biến để các cấu hình không bị sửa ngoài ý muốn sau khi tạo.
class CauHinhBaoMat:  # Khai báo cấu trúc tập trung chứa toàn bộ tham số bảo mật.
    cua_so_thoi_gian_giay: int  # Độ lệch thời gian timestamp được chấp nhận, tính bằng giây.
    gioi_han_anh_moi_tai_khoan: int  # Số request ảnh tối đa mỗi tài khoản trong một cửa sổ thời gian.
    cua_so_gioi_han_anh_giay: int  # Độ dài cửa sổ rate limit, tính bằng giây.
    so_luong_xu_ly_anh_dong_thoi: int  # Số request ảnh được xử lý đồng thời.
    so_luong_cho_anh: int  # Số request tối đa được phép xếp hàng chờ.
    thoi_gian_cho_anh_giay: float  # Thời gian tối đa một request chờ đến lượt xử lý.
    thoi_gian_thach_thuc_giay: int  # Thời gian sống của challenge/nonce, tính bằng giây.
    kich_thuoc_request_toi_da: int  # Giới hạn kích thước toàn bộ request body.
    kich_thuoc_anh_ma_hoa_toi_da: int  # Giới hạn kích thước dữ liệu ảnh đã mã hóa.
    nguong_ram_percent: float  # Ngưỡng phần trăm RAM sử dụng để kích hoạt chặn request.
    ram_kha_dung_toi_thieu_mb: int  # Mức RAM khả dụng tối thiểu trước khi tạm từ chối xử lý ảnh.
    gioi_han_thach_thuc_moi_phut: int  # Số lần một tài khoản được xin challenge trong một phút.
    bat_dong_bo_nonce_sqlite: bool = True  # Bật cơ chế lưu nonce nguyên tử bằng SQLite theo mặc định.

    @classmethod  # Đánh dấu phương thức tạo cấu hình từ biến môi trường.
    def tu_moi_truong(cls) -> "CauHinhBaoMat":  # Đọc các tham số bảo mật từ .env/biến môi trường.
        return cls(  # Tạo object cấu hình với các giá trị đã đọc và kiểm tra.
            cua_so_thoi_gian_giay=_so_nguyen_moi_truong(  # Gán độ lệch timestamp từ biến môi trường.
                "SECURITY_TIMESTAMP_TOLERANCE_SECONDS", 30, 5, 120  # Mặc định 30 giây; cho phép từ 5 đến 120 giây.
            ),
            gioi_han_anh_moi_tai_khoan=_so_nguyen_moi_truong(  # Gán giới hạn số request ảnh mỗi tài khoản.
                "SECURITY_RELATIONSHIP_RATE_LIMIT", 3, 1, 30  # Mặc định 3 request trong cửa sổ; giới hạn cấu hình từ 1 đến 30.
            ),
            cua_so_gioi_han_anh_giay=_so_nguyen_moi_truong(  # Gán độ dài cửa sổ rate limit.
                "SECURITY_RELATIONSHIP_RATE_WINDOW_SECONDS", 60, 10, 600  # Mặc định 60 giây; cho phép từ 10 đến 600 giây.
            ),
            so_luong_xu_ly_anh_dong_thoi=_so_nguyen_moi_truong(  # Gán số tác vụ ảnh được xử lý cùng lúc.
                "SECURITY_RELATIONSHIP_CONCURRENCY", 3, 1, 16  # Mặc định 3 tác vụ; giới hạn từ 1 đến 16.
            ),
            so_luong_cho_anh=_so_nguyen_moi_truong(  # Gán số vị trí chờ trong hàng đợi.
                "SECURITY_RELATIONSHIP_QUEUE_SIZE", 6, 0, 64  # Mặc định 6 vị trí; có thể đặt 0 để không nhận chờ.
            ),
            thoi_gian_cho_anh_giay=_so_thuc_moi_truong(  # Gán thời gian chờ tối đa của request ảnh.
                "SECURITY_RELATIONSHIP_QUEUE_WAIT_SECONDS", 20.0, 1.0, 120.0  # Mặc định 20 giây; giới hạn từ 1 đến 120 giây.
            ),
            thoi_gian_thach_thuc_giay=_so_nguyen_moi_truong(  # Gán thời gian tồn tại của nonce/challenge.
                "SECURITY_NONCE_TTL_SECONDS", 45, 15, 180  # Mặc định 45 giây; giới hạn từ 15 đến 180 giây.
            ),
            kich_thuoc_request_toi_da=_so_nguyen_moi_truong(  # Gán giới hạn kích thước request.
                "SECURITY_MAX_REQUEST_BYTES", 6_291_456, 256_000, 16_777_216  # Mặc định khoảng 6 MB; giới hạn cấu hình khoảng 256 KB đến 16 MB.
            ),
            kich_thuoc_anh_ma_hoa_toi_da=_so_nguyen_moi_truong(  # Gán giới hạn kích thước ảnh mã hóa.
                "SECURITY_MAX_IMAGE_BYTES", 4_194_304, 64_000, 12_000_000  # Mặc định khoảng 4 MB; giới hạn cấu hình 64 KB đến 12 MB.
            ),
            nguong_ram_percent=_so_thuc_moi_truong(  # Gán ngưỡng RAM được xem là quá cao.
                "SECURITY_MEMORY_HIGH_WATERMARK", 85.0, 50.0, 98.0  # Mặc định 85%; chỉ cho phép cấu hình từ 50% đến 98%.
            ),
            ram_kha_dung_toi_thieu_mb=_so_nguyen_moi_truong(  # Gán mức RAM trống tối thiểu.
                "SECURITY_MEMORY_MIN_AVAILABLE_MB", 256, 32, 8192  # Mặc định 256 MB; giới hạn từ 32 MB đến 8192 MB.
            ),
            gioi_han_thach_thuc_moi_phut=_so_nguyen_moi_truong(  # Gán số lần xin challenge tối đa mỗi phút.
                "SECURITY_CHALLENGE_RATE_LIMIT", 12, 2, 120  # Mặc định 12 lần/phút; giới hạn từ 2 đến 120.
            ),
        )

    @classmethod  # Đánh dấu phương thức tạo cấu hình từ dictionary.
    def tu_dict(cls, data: dict[str, Any]) -> "CauHinhBaoMat":  # Nhận dữ liệu ghi đè từ file JSON hoặc admin.
        co_so = asdict(cls.tu_moi_truong())  # Chuyển cấu hình môi trường thành dict để làm bộ giá trị nền.
        for khoa, gia_tri in (data or {}).items():  # Duyệt các cặp khóa/giá trị được cung cấp.
            if khoa in co_so:  # Chỉ nhận khóa có sẵn trong cấu trúc cấu hình.
                co_so[khoa] = gia_tri  # Ghi đè giá trị nền bằng giá trị từ dữ liệu nhập.
        # Re-use env bounds through a bounded constructor.
        base = cls.tu_moi_truong()  # Tạo cấu hình nền từ môi trường; biến này hiện được khởi tạo nhưng không được dùng tiếp bên dưới.
        return cls(  # Tạo cấu hình mới sau khi đã giới hạn từng giá trị.
            cua_so_thoi_gian_giay=max(5, min(120, int(co_so["cua_so_thoi_gian_giay"]))),  # Giới hạn timestamp tolerance từ 5 đến 120 giây.
            gioi_han_anh_moi_tai_khoan=max(1, min(30, int(co_so["gioi_han_anh_moi_tai_khoan"]))),  # Giới hạn rate limit ảnh mỗi tài khoản từ 1 đến 30.
            cua_so_gioi_han_anh_giay=max(10, min(600, int(co_so["cua_so_gioi_han_anh_giay"]))),  # Giới hạn cửa sổ rate limit từ 10 đến 600 giây.
            so_luong_xu_ly_anh_dong_thoi=max(1, min(16, int(co_so["so_luong_xu_ly_anh_dong_thoi"]))),  # Giới hạn số tác vụ ảnh đồng thời từ 1 đến 16.
            so_luong_cho_anh=max(0, min(64, int(co_so["so_luong_cho_anh"]))),  # Giới hạn hàng đợi từ 0 đến 64 request.
            thoi_gian_cho_anh_giay=max(1.0, min(120.0, float(co_so["thoi_gian_cho_anh_giay"]))),  # Giới hạn thời gian chờ từ 1 đến 120 giây.
            thoi_gian_thach_thuc_giay=max(15, min(180, int(co_so["thoi_gian_thach_thuc_giay"]))),  # Giới hạn TTL challenge từ 15 đến 180 giây.
            kich_thuoc_request_toi_da=max(256_000, min(16_777_216, int(co_so["kich_thuoc_request_toi_da"]))),  # Giới hạn request body từ 256 KB đến 16 MB.
            kich_thuoc_anh_ma_hoa_toi_da=max(64_000, min(12_000_000, int(co_so["kich_thuoc_anh_ma_hoa_toi_da"]))),  # Giới hạn ảnh mã hóa từ 64 KB đến 12 MB.
            nguong_ram_percent=max(50.0, min(98.0, float(co_so["nguong_ram_percent"]))),  # Giới hạn ngưỡng RAM từ 50% đến 98%.
            ram_kha_dung_toi_thieu_mb=max(32, min(8192, int(co_so["ram_kha_dung_toi_thieu_mb"]))),  # Giới hạn RAM trống tối thiểu từ 32 đến 8192 MB.
            gioi_han_thach_thuc_moi_phut=max(2, min(120, int(co_so["gioi_han_thach_thuc_moi_phut"]))),  # Giới hạn số challenge mỗi phút từ 2 đến 120.
            bat_dong_bo_nonce_sqlite=bool(co_so.get("bat_dong_bo_nonce_sqlite", True)),  # Đọc cờ bật/tắt cơ chế nonce SQLite; mặc định True nếu thiếu.
        )


class BoQuanLyCauHinh:  # Lớp quản lý cấu hình có thể tự đọc lại file và nhận thay đổi runtime của admin.
    """Cấu hình đọc .env khi khởi động, có override runtime của admin."""  # Mô tả ngắn nhiệm vụ của lớp.

    def __init__(self, duong_dan: Path) -> None:  # Khởi tạo bộ quản lý bằng đường dẫn file cấu hình.
        self.duong_dan = duong_dan  # Lưu đường dẫn file JSON cấu hình.
        self._khoa = threading.RLock()  # Dùng RLock để bảo vệ khi nhiều luồng đọc/ghi cấu hình.
        self._mtime_ns = -1  # Lưu thời điểm sửa file gần nhất; -1 nghĩa là chưa đọc/không có file.
        self._ghi_de: dict[str, Any] = {}  # Lưu các khóa override do admin cập nhật.
        self._tai_lai_neu_can()  # Đọc file cấu hình ngay khi khởi tạo.

    def _tai_lai_neu_can(self) -> None:  # Tải lại cấu hình chỉ khi file có thay đổi.
        try:  # Thử lấy thông tin file để kiểm tra lần chỉnh sửa gần nhất.
            mtime = self.duong_dan.stat().st_mtime_ns  # Lấy thời điểm sửa file ở độ chính xác nano giây.
        except FileNotFoundError:  # Xử lý trường hợp file cấu hình chưa tồn tại.
            mtime = -1  # Đánh dấu file không tồn tại bằng -1.
        with self._khoa:  # Khóa dữ liệu trong khi kiểm tra và thay đổi cache cấu hình.
            if mtime == self._mtime_ns:  # So sánh mốc sửa file với lần đọc trước.
                return  # Nếu file chưa đổi thì không cần đọc lại.
            du_lieu: dict[str, Any] = {}  # Tạo dict rỗng làm dữ liệu cấu hình tạm.
            if mtime >= 0:  # Chỉ đọc file nếu mtime cho biết file tồn tại.
                try:  # Bắt lỗi đọc/giải mã JSON.
                    raw = json.loads(self.duong_dan.read_text(encoding="utf-8"))  # Đọc nội dung UTF-8 và phân tích JSON thành object Python.
                    if isinstance(raw, dict):  # Chỉ nhận nội dung JSON ở dạng dictionary.
                        du_lieu = raw  # Lưu dictionary đọc được làm cấu hình override.
                except Exception:
                    logger.exception("[BAO_MAT][CONFIG_READ_FAILED]")  # Ghi đầy đủ traceback khi cấu hình hỏng để phục vụ debug.
            self._ghi_de = du_lieu  # Cập nhật cache override mới.
            self._mtime_ns = mtime  # Cập nhật mốc sửa file đã đọc.

    def hien_tai(self) -> CauHinhBaoMat:  # Trả về cấu hình hiện hành sau khi kiểm tra file có cần tải lại.
        self._tai_lai_neu_can()  # Đảm bảo cache đã được cập nhật nếu file đổi.
        with self._khoa:  # Khóa khi lấy dữ liệu cấu hình dùng chung.
            return CauHinhBaoMat.tu_dict(self._ghi_de)  # Dựng object cấu hình, đồng thời ép các giá trị về giới hạn an toàn.

    def cap_nhat(self, cap_nhat: dict[str, Any]) -> CauHinhBaoMat:  # Cập nhật cấu hình từ các trường admin gửi lên.
        self._tai_lai_neu_can()  # Đọc lại file nếu có thay đổi trước khi cập nhật.
        cfg = self.hien_tai()  # Lấy cấu hình hiện tại làm nền cho lần cập nhật.
        du_lieu = asdict(cfg)  # Chuyển dataclass thành dict để cập nhật từng khóa.
        du_lieu.update(cap_nhat)  # Ghi đè các trường admin gửi vào dict cấu hình.
        cfg_moi = CauHinhBaoMat.tu_dict(du_lieu)  # Dựng lại cấu hình mới sau khi kiểm tra và giới hạn giá trị.

        tep_tam = self.duong_dan.with_suffix(".tmp")  # Dùng file .tmp để ghi trước, tránh ghi đè trực tiếp file chính khi đang ghi dở.
        with self._khoa:  # Khóa quá trình ghi để tránh hai luồng cập nhật cùng lúc.
            tep_tam.write_text(  # Ghi nội dung cấu hình xuống file tạm.
                json.dumps(asdict(cfg_moi), ensure_ascii=False, indent=2),  # Chuyển cấu hình thành JSON dễ đọc; ensure_ascii=False giữ tiếng Việt, indent=2 dễ kiểm tra.
                encoding="utf-8",  # Đảm bảo file được ghi bằng UTF-8.
            )
            tep_tam.replace(self.duong_dan)  # Đổi tên file tạm thành file chính; thao tác replace giúp thay thế file cũ sau khi ghi xong.
            try:  # Kiểm tra lại thông tin file sau khi thay thế.
                self._mtime_ns = self.duong_dan.stat().st_mtime_ns  # Lấy mtime mới của file cấu hình để cache biết file đã được cập nhật.
            except FileNotFoundError:  # Bắt trường hợp file chưa có sau thao tác.
                self._mtime_ns = -1  # Đặt mtime về -1 nếu file không tồn tại.
            self._ghi_de = asdict(cfg_moi)  # Cập nhật cache ngay bằng cấu hình vừa ghi, không cần đợi đọc file lại.
        return cfg_moi  # Trả cấu hình mới để endpoint admin phản hồi.


QUAN_LY_CAU_HINH = BoQuanLyCauHinh(TEP_CAU_HINH)  # Tạo singleton quản lý cấu hình dùng chung cho module.

# ---------------------------------------------------------------------------
# NONCE STORE — SQLite nguyên tử, có cache RAM ngắn hạn
# ---------------------------------------------------------------------------
class KhoNonce:  # Kho lưu nonce đã dùng; SQLite là nguồn quyết định, RAM chỉ tăng tốc tra cứu.
    def __init__(self, duong_dan: Path) -> None:  # Khởi tạo kho nonce với đường dẫn cơ sở dữ liệu.
        self.duong_dan = duong_dan  # Lưu đường dẫn file SQLite.
        self._khoa = threading.RLock()  # Khóa các thao tác cache/SQLite trong cùng tiến trình.
        self._cache: dict[str, float] = {}  # Cache nonce đã gặp trong RAM kèm thời điểm hết hạn.
        self._khoi_tao_db()  # Tạo bảng và index SQLite nếu chưa có.

    def _ket_noi(self) -> sqlite3.Connection:  # Mở một kết nối SQLite mới.
        ket_noi = sqlite3.connect(  # Mở database tại đường dẫn đã cấu hình.
            self.duong_dan,  # Trỏ đến file SQLite chứa nonce.
            timeout=1.5,  # Chờ khóa database tối đa 1.5 giây.
            isolation_level=None,  # Tắt transaction ngầm để tự điều khiển BEGIN/COMMIT/ROLLBACK.
            check_same_thread=False,  # Cho phép dùng connection trong luồng hiện tại theo thiết lập check_same_thread.
        )
        ket_noi.execute("PRAGMA journal_mode=WAL")  # Bật WAL giúp đọc/ghi SQLite đồng thời tốt hơn trong nhiều tình huống.
        ket_noi.execute("PRAGMA busy_timeout=1500")  # Đặt thời gian chờ database bận là 1500 ms.
        return ket_noi  # Trả connection để hàm gọi thực hiện truy vấn.

    def _khoi_tao_db(self) -> None:  # Khởi tạo cấu trúc database nonce.
        ket_noi = self._ket_noi()  # Mở kết nối database.
        try:  # Đảm bảo đóng connection kể cả khi tạo bảng lỗi.
            ket_noi.execute(  # Thực thi lệnh tạo bảng nếu chưa tồn tại.
                "CREATE TABLE IF NOT EXISTS nonce_da_dung ("  # Bắt đầu khai báo bảng chứa nonce đã tiêu thụ.
                "nonce TEXT PRIMARY KEY, het_han INTEGER NOT NULL)"  # Nonce là khóa chính; het_han lưu thời điểm hết hạn bắt buộc.
            )
            ket_noi.execute(  # Tạo index để truy vấn/xóa nonce theo hạn nhanh hơn.
                "CREATE INDEX IF NOT EXISTS idx_nonce_het_han "  # Tên index phục vụ cột het_han.
                "ON nonce_da_dung(het_han)"  # Index trỏ đến cột hết hạn trong bảng nonce.
            )
        finally:  # Đóng database sau khi hoàn tất tạo cấu trúc.
            ket_noi.close()

    def _don_dep(self, bay_gio: int) -> None:  # Dọn nonce đã hết hạn khỏi cache RAM và SQLite.
        # Dọn cache RAM.
        for nonce, het_han in list(self._cache.items()):  # Duyệt bản sao các mục cache để có thể xóa an toàn trong lúc lặp.
            if het_han <= bay_gio:  # Kiểm tra nonce đã hết hạn chưa.
                self._cache.pop(nonce, None)  # Xóa nonce đã quá hạn khỏi RAM.

        # Dọn SQLite thưa theo cơ hội.
        try:  # Thử dọn các bản ghi hết hạn trong SQLite.
            ket_noi = self._ket_noi()  # Mở kết nối SQLite phục vụ dọn dẹp.
            try:  # Đảm bảo connection được đóng sau câu lệnh DELETE.
                ket_noi.execute("DELETE FROM nonce_da_dung WHERE het_han <= ?", (bay_gio,))  # Xóa tất cả nonce có hạn nhỏ hơn hoặc bằng thời điểm hiện tại.
            finally:
                ket_noi.close()  # Đóng connection dù DELETE thành công hay lỗi.
        except Exception:  # Bắt lỗi dọn dẹp để không làm hỏng luồng xác minh request.
            logger.warning("[BAO_MAT][NONCE_CLEANUP_FAILED]", exc_info=True)  # Ghi cảnh báo kèm traceback khi không dọn được nonce.

    def tieu_thu_nguyen_tu(self, nonce: str, het_han: int) -> bool:  # Tiêu thụ nonce đúng một lần; trả True nếu mới, False nếu đã dùng hoặc không thể xác minh an toàn.
        """True nếu nonce CHƯA từng dùng; False nếu replay."""  # Hợp đồng hàm: nonce đã dùng lại bị xem là replay.
        bay_gio = int(time.time())  # Lấy thời điểm hiện tại theo giây.
        with self._khoa:  # Khóa cả thao tác kiểm tra và ghi nonce trong tiến trình.
            self._don_dep(bay_gio)  # Dọn dữ liệu đã hết hạn trước khi kiểm tra nonce mới.

            # Fast path RAM.
            if nonce in self._cache and self._cache[nonce] > bay_gio:  # Tra cache RAM trước để xử lý nhanh nonce đã biết.
                return False  # Nonce còn hạn đã xuất hiện trong cache thì coi là dùng lại.

            # SQLite là lớp quyết định cuối cùng giữa nhiều worker.
            try:  # Bắt đầu truy vấn SQLite làm nguồn xác nhận cuối cùng.
                ket_noi = self._ket_noi()  # Mở connection database.
                try:  # Đảm bảo đóng connection sau giao dịch.
                    ket_noi.execute("BEGIN IMMEDIATE")  # Bắt đầu transaction ghi ngay để khóa việc kiểm tra/ghi, giảm nguy cơ hai worker nhận cùng nonce.
                    row = ket_noi.execute(  # Truy vấn xem nonce này đã tồn tại và vẫn còn hạn chưa.
                        "SELECT 1 FROM nonce_da_dung WHERE nonce = ? AND het_han > ?",  # Chọn một giá trị nếu nonce trùng và chưa hết hạn.
                        (nonce, bay_gio),  # Truyền nonce và thời điểm hiện tại theo placeholder, tránh nối chuỗi SQL.
                    ).fetchone()  # Lấy kết quả truy vấn đầu tiên nếu có.
                    if row:  # Nếu tìm thấy thì nonce đã được sử dụng trước đó.
                        ket_noi.execute("ROLLBACK")  # Hủy transaction đọc hiện tại vì không cần ghi mới.
                        self._cache[nonce] = het_han  # Đưa nonce vào cache để lần kiểm tra tiếp theo bị chặn nhanh.
                        return False  # Trả False vì đây là request replay.
                    ket_noi.execute(  # Nếu chưa có nonce thì bắt đầu thêm bản ghi mới.
                        "INSERT OR IGNORE INTO nonce_da_dung(nonce, het_han) VALUES (?, ?)",  # INSERT OR IGNORE tránh lỗi trùng khóa nếu có tranh chấp.
                        (nonce, int(het_han)),  # Lưu nonce cùng thời hạn hết hiệu lực.
                    )
                    inserted = ket_noi.execute(  # Kiểm tra kết quả câu lệnh INSERT.
                        "SELECT changes()"  # SQLite trả số thay đổi của câu lệnh gần nhất.
                    ).fetchone()[0] == 1  # True khi thực sự thêm được đúng một bản ghi; False nếu insert bị bỏ qua.
                    ket_noi.execute("COMMIT")  # Commit transaction để nonce được ghi bền vững.
                except Exception:  # Bắt lỗi bên trong transaction.
                    try:  # Thử rollback nếu có thao tác thất bại.
                        ket_noi.execute("ROLLBACK")  # Hủy transaction chưa hoàn tất.
                    except Exception:  # Bỏ qua lỗi phụ khi rollback cũng thất bại.
                        pass
                    raise  # Ném lại lỗi gốc để tầng xử lý bên ngoài áp dụng fail-closed.
                finally:
                    ket_noi.close()  # Đóng kết nối sau giao dịch.
            except Exception:  # Bắt lỗi SQLite/connection ở mức ngoài.
                # Fail-closed: nếu không xác định được nonce đã dùng hay chưa,
                # từ chối để ưu tiên bảo mật thay vì cho request đi qua.
                logger.exception("[BAO_MAT][NONCE_STORE_UNAVAILABLE]")  # Ghi lỗi để biết kho nonce không khả dụng.
                return False  # Từ chối request khi không thể xác nhận nonce, ưu tiên an toàn.

            if inserted:  # Nếu insert thành công thì nonce mới được tiêu thụ.
                self._cache[nonce] = het_han  # Ghi nonce vào cache RAM để các lần kiểm tra tiếp theo nhanh hơn.
                return True  # Trả True vì nonce vừa được ghi thành công lần đầu.
            self._cache[nonce] = het_han  # Nếu SQLite báo không insert mới thì vẫn đánh dấu cache để chặn nhanh.
            return False  # Trả False vì nonce không phải lần sử dụng mới.


KHO_NONCE = KhoNonce(TEP_NONCE)  # Tạo kho nonce dùng chung, đồng thời khởi tạo file SQLite.

# ---------------------------------------------------------------------------
# RATE LIMITER SLIDING WINDOW
# ---------------------------------------------------------------------------
class BoGioiHanTruotCuaSo:  # Bộ giới hạn request theo Sliding Window: đếm request trong cửa sổ thời gian gần nhất.
    def __init__(self) -> None:  # Khởi tạo bộ lưu lịch sử request.
        self._du_lieu: dict[str, deque[float]] = defaultdict(deque)  # Mỗi khóa tài khoản/IP có một deque chứa các mốc thời gian request.
        self._khoa = threading.RLock()  # Khóa để cập nhật các hàng đợi an toàn giữa nhiều luồng.

    def kiem_tra(self, khoa: str, gioi_han: int, cua_so_giay: int) -> tuple[bool, int]:  # Kiểm tra khóa còn được phép gửi request không; trả (được phép, số giây cần đợi).
        bay_gio = time.monotonic()  # Dùng monotonic để đo khoảng thời gian, không bị ảnh hưởng khi đồng hồ hệ thống đổi.
        with self._khoa:  # Khóa dữ liệu rate limiter khi đọc và cập nhật.
            lich = self._du_lieu[khoa]  # Lấy lịch sử request của khóa hiện tại; defaultdict tự tạo deque nếu chưa có.
            moc = bay_gio - cua_so_giay  # Tính mốc thời gian bắt đầu cửa sổ đang xét.
            while lich and lich[0] <= moc:  # Trong khi request cũ nằm ngoài cửa sổ thì loại bỏ khỏi đầu hàng đợi.
                lich.popleft()  # Xóa request cũ nhất khỏi lịch sử.

            if len(lich) >= gioi_han:  # Nếu số request còn trong cửa sổ đã đạt giới hạn thì từ chối.
                con_lai = max(0.1, cua_so_giay - (bay_gio - lich[0]))  # Tính số giây còn lại đến khi request cũ nhất rời khỏi cửa sổ.
                return False, max(1, int(con_lai + 0.999))  # Trả False và số giây nên chờ, làm tròn lên để client dễ retry.

            lich.append(bay_gio)  # Ghi nhận request mới vào cuối hàng đợi thời gian.

            # Dọn key cũ để RAM không tăng vô hạn.
            if len(self._du_lieu) > 10_000:  # Chỉ dọn key khi số khóa lớn hơn 10.000 để hạn chế RAM tăng vô hạn.
                for key, values in list(self._du_lieu.items()):  # Duyệt bản sao dictionary để có thể xóa khóa trong lúc lặp.
                    while values and values[0] <= moc:  # Loại bỏ các timestamp quá cũ trong từng khóa.
                        values.popleft()  # Bỏ timestamp cũ khỏi đầu deque.
                    if not values:  # Nếu không còn request nào trong khóa thì kiểm tra để xóa key.
                        self._du_lieu.pop(key, None)  # Xóa khóa không còn lịch sử request.

            return True, 0  # Trả True nghĩa là request được phép; 0 nghĩa là không cần chờ.


BO_GIOI_HAN = BoGioiHanTruotCuaSo()  # Khởi tạo rate limiter dùng chung cho request ảnh.

# ---------------------------------------------------------------------------
# CONCURRENCY / BACKPRESSURE
# ---------------------------------------------------------------------------
class BoKiemSoatDongThoi:  # Bộ điều phối concurrency: giới hạn số request đang xử lý và số request đang chờ.
    def __init__(self) -> None:  # Khởi tạo bộ kiểm soát đồng thời.
        self._khoa = threading.RLock()  # Khóa các bộ đếm queue và map semaphore.
        self._dang_cho = 0  # Đếm số request hiện đang ở hàng chờ.
        self._semaphore_theo_loop: dict[int, asyncio.Semaphore] = {}  # Mỗi event loop có semaphore riêng để tránh dùng nhầm semaphore giữa các loop.

    def _semaphore(self, so_luong: int) -> asyncio.Semaphore:  # Lấy hoặc tạo Semaphore phù hợp với event loop hiện tại.
        loop = asyncio.get_running_loop()  # Lấy event loop đang thực thi coroutine này.
        key = id(loop)  # Dùng ID loop làm khóa nhận diện semaphore.
        with self._khoa:  # Khóa map semaphore khi truy cập.
            sem = self._semaphore_theo_loop.get(key)  # Tìm semaphore đã tạo cho loop hiện tại.
            if sem is None:  # Nếu chưa tồn tại thì tạo semaphore mới.
                sem = asyncio.Semaphore(so_luong)  # Khởi tạo số slot xử lý đồng thời theo cấu hình.
                setattr(sem, "_gia_tri_ban_dau", so_luong)  # Lưu capacity ban đầu để biết khi nào có thể thay semaphore an toàn.
                self._semaphore_theo_loop[key] = sem  # Lưu semaphore vào map theo loop ID.
            else:
                old_capacity = getattr(sem, "_gia_tri_ban_dau", so_luong)  # Đọc capacity cũ; nếu chưa có metadata thì xem như bằng cấu hình hiện tại.
                # Chỉ thay capacity khi không còn tác vụ đang chạy/đang đợi.
                # Không thay semaphore giữa chừng vì tác vụ cũ sẽ giải phóng nhầm.
                if old_capacity != so_luong and sem._value == old_capacity and self._dang_cho == 0:  # Chỉ thay semaphore khi capacity đổi, toàn bộ slot đang rảnh và queue không còn người chờ.
                    sem = asyncio.Semaphore(so_luong)  # Tạo semaphore mới theo capacity mới.
                    setattr(sem, "_gia_tri_ban_dau", so_luong)  # Cập nhật metadata capacity của semaphore mới.
                    self._semaphore_theo_loop[key] = sem  # Thay semaphore cũ trong map bằng semaphore mới.
            return sem  # Trả semaphore của event loop hiện tại.

    async def vao_hang_va_xu_ly(  # Xếp request vào hàng chờ nếu hết slot, sau đó chạy hàm tiếp theo khi lấy được slot.
        self,
        so_luong: int,  # Số request được phép chạy đồng thời.
        so_luong_cho: int,  # Số request tối đa được phép đứng chờ.
        thoi_gian_cho: float,  # Thời gian chờ tối đa để lấy slot.
        ham_tiep: Callable[[], Awaitable[Any]],  # Hàm bất đồng bộ sẽ chạy khi request lấy được slot.
    ) -> Any:  # Kiểu dữ liệu đầu ra của hàm xử lý tiếp.
        sem = self._semaphore(so_luong)  # Lấy Semaphore theo event loop và capacity cấu hình.
        acquired = False  # Cờ ghi nhận request đã chiếm được slot hay chưa để finally biết có cần release.
        queued = False  # Cờ ghi nhận request đã được tính vào hàng đợi hay chưa.
        try:  # Bắt đầu vùng try/finally để luôn trả lại slot và bộ đếm queue.
            if not sem.locked():  # Nếu semaphore chưa khóa thì còn slot xử lý.
                # acquire() khi còn slot trả ngay, không nhường event loop:
                # tránh race 2 request cùng thấy còn slot rồi cùng vượt queue.
                await sem.acquire()  # Chiếm ngay một slot khi còn khả dụng.
                acquired = True  # Đánh dấu đã lấy slot để cuối hàm gọi release.
            else:
                with self._khoa:  # Khóa bộ đếm queue trong lúc kiểm tra và tăng số người chờ.
                    if self._dang_cho >= so_luong_cho:  # Nếu số người chờ đã đạt giới hạn thì không nhận thêm request.
                        raise HTTPException(  # Tạo HTTPException để middleware trả phản hồi phù hợp.
                            status_code=503,  # HTTP 503 báo dịch vụ tạm thời quá tải.
                            detail="Hệ thống đang xử lý nhiều ảnh cùng lúc. Cậu thử lại sau một chút nha.",  # Thông báo thân thiện khi hàng đợi đã đầy.
                            headers={"Retry-After": "5"},  # Gợi ý client chờ 5 giây trước khi thử lại.
                        )
                    self._dang_cho += 1  # Tăng số request đang chờ.
                    queued = True  # Đánh dấu request đã được đưa vào queue.
                try:  # Thử chờ lấy slot; finally bên trong sẽ giảm bộ đếm queue.
                    await asyncio.wait_for(sem.acquire(), timeout=thoi_gian_cho)  # Chờ Semaphore tối đa thoi_gian_cho giây; hết hạn sẽ phát TimeoutError.
                    acquired = True  # Đánh dấu request đã chiếm được slot.
                except asyncio.TimeoutError:  # Xử lý trường hợp hết thời gian chờ.
                    raise HTTPException(  # Báo lỗi HTTP 503 khi queue chờ quá lâu.
                        status_code=503,  # Mã 503 nghĩa là server tạm thời không thể xử lý.
                        detail="Hệ thống ảnh đang bận. Cậu thử lại sau một chút nha.",  # Thông báo server đang bận.
                        headers={"Retry-After": "5"},  # Đề nghị client thử lại sau 5 giây.
                    )
                finally:  # Dù thành công hay timeout đều phải giảm số lượng đang chờ.
                    if queued:  # Chỉ giảm nếu request thực sự đã được đưa vào queue.
                        with self._khoa:  # Khóa bộ đếm queue khi giảm.
                            self._dang_cho = max(0, self._dang_cho - 1)  # Giảm queue và không để số đếm âm.
                        queued = False  # Đặt cờ về False để finally bên ngoài không giảm lần thứ hai.
            return await ham_tiep()  # Sau khi lấy slot thì chạy middleware/endpoint tiếp theo và trả kết quả.
        finally:  # Finally ngoài cùng đảm bảo không giữ slot hoặc queue khi có lỗi.
            if queued:  # Nếu vì nhánh lỗi mà cờ queue vẫn bật thì phải dọn.
                with self._khoa:  # Khóa bộ đếm trước khi dọn.
                    self._dang_cho = max(0, self._dang_cho - 1)  # Giảm số đang chờ an toàn.
            if acquired:  # Chỉ release nếu request đã acquire semaphore.
                sem.release()  # Trả slot để request khác được xử lý.

    def thong_ke(self) -> dict[str, int]:  # Trả thống kê hiện tại của hàng đợi.
        with self._khoa:  # Khóa khi đọc bộ đếm queue.
            return {"dang_cho": self._dang_cho}  # Trả số lượng request đang chờ.


BO_DONG_THOI = BoKiemSoatDongThoi()  # Tạo bộ kiểm soát đồng thời dùng chung.

# ---------------------------------------------------------------------------
# MEMORY GUARD
# ---------------------------------------------------------------------------
def _ram_he_thong() -> tuple[float | None, int | None]:  # Đọc mức sử dụng RAM và số byte RAM còn khả dụng; có thể trả None nếu môi trường không hỗ trợ.
    try:  # Thử dùng thư viện psutil trước vì cung cấp thông tin RAM trực tiếp.
        import psutil  # type: ignore
        vm = psutil.virtual_memory()  # Lấy thông tin bộ nhớ hệ thống.
        return float(vm.percent), int(vm.available)  # Trả phần trăm RAM sử dụng và số byte khả dụng.
    except Exception:  # Nếu psutil chưa cài hoặc lỗi thì thử cách dự phòng.
        pass  # Không dừng ở lỗi psutil; chuyển sang đọc /proc/meminfo.

    # Fallback Linux/Render, không cần dependency ngoài.
    try:  # Bắt đầu phương án đọc thông tin RAM trực tiếp từ Linux.
        thong_tin = {}  # Tạo dictionary chứa thông số RAM đọc được.
        for dong in Path("/proc/meminfo").read_text(encoding="utf-8").splitlines():  # Đọc file /proc/meminfo và tách thành từng dòng.
            ten, gia_tri, don_vi = dong.split()[:3]  # Tách tên thông số, giá trị và đơn vị của từng dòng.
            thong_tin[ten.rstrip(":")] = (int(gia_tri), don_vi)  # Lưu thông số vào dict; bỏ dấu hai chấm ở cuối tên và chuyển giá trị sang int.
        tong_kb = thong_tin.get("MemTotal", (0, "kB"))[0]  # Lấy tổng RAM theo kB; mặc định 0 nếu không tìm thấy.
        kha_dung_kb = thong_tin.get("MemAvailable", (0, "kB"))[0]  # Lấy RAM khả dụng theo kB; mặc định 0 nếu thiếu.
        if tong_kb > 0 and kha_dung_kb >= 0:  # Chỉ tính toán khi tổng RAM dương và số RAM khả dụng hợp lệ.
            percent = (1.0 - (kha_dung_kb / tong_kb)) * 100.0  # Tính phần trăm RAM đang sử dụng từ tổng RAM trừ RAM khả dụng.
            return float(percent), int(kha_dung_kb * 1024)  # Trả phần trăm RAM và đổi RAM khả dụng từ kB sang byte.
    except Exception:  # Bắt lỗi khi file hệ thống không đọc được hoặc dữ liệu sai.
        pass  # Bỏ qua để thử kết thúc an toàn.

    return None, None  # Không đọc được thông tin RAM từ cả hai cách thì trả hai giá trị None.


def kiem_tra_bao_ve_ram(cfg: CauHinhBaoMat) -> tuple[bool, dict[str, Any]]:  # Kiểm tra RAM có vượt ngưỡng bảo vệ không; trả (được phép, thông tin đo được).
    percent, available = _ram_he_thong()  # Lấy phần trăm RAM sử dụng và số byte còn khả dụng.
    info = {  # Tạo object mô tả số liệu RAM sẽ trả về/log.
        "ram_percent": round(percent, 2) if percent is not None else None,  # Làm tròn phần trăm RAM hai chữ số; None nếu không đo được.
        "ram_available_mb": round(available / 1024 / 1024, 1) if available is not None else None,  # Đổi số byte RAM trống sang MB và làm tròn một chữ số.
    }

    # Không đọc được telemetry thì KHÔNG tự khóa toàn hệ thống.
    # Giữ an toàn UX và tránh false-positive do môi trường lạ.
    if percent is None and available is None:  # Nếu không có telemetry RAM thì không tự chặn toàn bộ dịch vụ.
        info["decision"] = "allow_telemetry_unavailable"  # Ghi rõ quyết định cho biết không đọc được dữ liệu giám sát.
        return True, info  # Cho request đi tiếp khi môi trường không cung cấp được số liệu RAM.

    if percent is not None and percent >= cfg.nguong_ram_percent:  # Nếu phần trăm RAM đã đạt/vượt ngưỡng cấu hình thì chặn.
        info["decision"] = "reject_high_percent"  # Ghi lý do chặn là RAM sử dụng quá cao.
        return False, info  # Trả False để middleware từ chối request.

    if available is not None and available < cfg.ram_kha_dung_toi_thieu_mb * 1024 * 1024:  # Nếu RAM khả dụng thấp hơn mức tối thiểu cấu hình thì chặn.
        info["decision"] = "reject_low_available"  # Ghi lý do chặn là RAM trống quá thấp.
        return False, info  # Trả False để tạm ngừng xử lý ảnh.

    info["decision"] = "allow"  # Ghi nhận RAM đủ điều kiện xử lý.
    return True, info  # Cho phép request đi tiếp và trả kèm thông tin RAM.

# ---------------------------------------------------------------------------
# HMAC CHALLENGE
# ---------------------------------------------------------------------------
def _ma_hoa_b64(du_lieu: bytes) -> str:  # Mã hóa bytes thành chuỗi Base64 URL-safe, phù hợp truyền qua HTTP.
    return base64.urlsafe_b64encode(du_lieu).rstrip(b"=").decode("ascii")  # Encode URL-safe, bỏ dấu = cuối và chuyển sang chuỗi ASCII.


def _giai_ma_b64(chuoi: str) -> bytes:  # Giải mã chuỗi Base64 URL-safe trở lại bytes.
    return base64.urlsafe_b64decode(chuoi + "=" * (-len(chuoi) % 4))  # Bổ sung padding = cần thiết rồi decode dữ liệu.


def _ky_challenge(payload_b64: str) -> str:  # Tạo chữ ký HMAC-SHA256 cho payload challenge đã mã hóa.
    sig = hmac.new(  # Gọi HMAC với thuật toán băm được chỉ định.
        AUTH_SECRET.encode("utf-8"),  # Dùng AUTH_SECRET của server làm khóa bí mật ký.
        payload_b64.encode("ascii"),  # Ký chính xác chuỗi payload Base64 ở dạng ASCII.
        hashlib.sha256,  # Chọn SHA-256 làm hàm băm cho HMAC.
    ).digest()  # Tạo chữ ký bytes từ HMAC.
    return _ma_hoa_b64(sig)  # Đưa chữ ký về Base64 URL-safe để gửi trong challenge.


def tao_thach_thuc(ten_tai_khoan: str, token_payload: dict[str, Any]) -> dict[str, Any]:  # Tạo challenge mới gắn với tài khoản, token, endpoint và thời hạn.
    cfg = QUAN_LY_CAU_HINH.hien_tai()  # Đọc cấu hình bảo mật hiện tại để lấy TTL và dung sai timestamp.
    bay_gio = int(time.time())  # Lấy thời điểm cấp challenge theo giây.
    nonce = os.urandom(24)  # Sinh nonce ngẫu nhiên 24 byte; khó đoán và gần như không trùng.
    nonce_text = _ma_hoa_b64(nonce)  # Đổi nonce thành Base64 URL-safe để gửi cho client.
    het_han = bay_gio + cfg.thoi_gian_thach_thuc_giay  # Tính thời điểm hết hạn bằng thời điểm cấp cộng TTL.

    payload = {  # Tạo payload chứa thông tin ràng buộc của challenge.
        "v": 1,  # Phiên bản định dạng challenge để sau này có thể thay đổi giao thức.
        "u": _normalize_username(ten_tai_khoan),  # Gắn challenge với username đã được chuẩn hóa.
        "jti": str(token_payload.get("jti") or ""),  # Gắn JTI của token đăng nhập để challenge chỉ hợp lệ với token đó.
        "n": nonce_text,  # Ghi nonce duy nhất vào payload.
        "iat": bay_gio,  # iat là thời điểm cấp challenge.
        "exp": het_han,  # exp là thời điểm challenge hết hạn.
        "m": PHUONG_THUC_ẢNH,  # Khóa challenge vào HTTP method POST.
        "p": DUONG_DAN_ẢNH,  # Khóa challenge vào đúng endpoint phân tích ảnh.
    }
    payload_b64 = _ma_hoa_b64(  # Bắt đầu mã hóa payload thành Base64.
        json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")  # Serialize JSON gọn, giữ nguyên tiếng Việt rồi mã hóa UTF-8.
    )
    token = f"{payload_b64}.{_ky_challenge(payload_b64)}"  # Ghép payload và chữ ký bằng dấu chấm để tạo token challenge.

    return {  # Trả thông tin challenge cho trình duyệt.
        "challenge": token,  # Challenge đầy đủ gồm payload đã mã hóa và chữ ký HMAC.
        "nonce": nonce_text,  # Nonce client cần gửi lại trong request ảnh.
        "issued_at": bay_gio,  # Thời điểm challenge được cấp.
        "expires_at": het_han,  # Thời điểm challenge hết hạn.
        "timestamp_tolerance_seconds": cfg.cua_so_thoi_gian_giay,  # Dung sai timestamp mà server chấp nhận.
    }


def _xac_minh_thach_thuc(  # Kiểm tra challenge gửi kèm request có hợp lệ và chưa bị dùng lại không.
    request: Request,  # Nhận request để đọc các header bảo mật.
    ten_tai_khoan: str,  # Username đã xác thực từ token đăng nhập.
    token_payload: dict[str, Any],  # Payload token đã giải mã để đối chiếu JTI.
) -> tuple[bool, str]:  # Trả cờ hợp lệ và mã lý do nếu bị từ chối.
    challenge = request.headers.get("X-GH-Request-Proof", "").strip()  # Đọc chữ ký/challenge do client gửi.
    nonce_request = request.headers.get("X-GH-Request-Nonce", "").strip()  # Đọc nonce client gửi kèm request.
    timestamp_raw = request.headers.get("X-GH-Request-Timestamp", "").strip()  # Đọc timestamp client gửi để chống dùng lại request cũ.

    if not challenge or not nonce_request or not timestamp_raw:  # Bắt buộc phải có đủ challenge, nonce và timestamp.
        return False, "missing_proof"  # Thiếu một trong các header thì từ chối.

    try:
        timestamp = int(timestamp_raw)  # Chuyển timestamp header sang số nguyên.
    except ValueError:  # Bắt lỗi nếu timestamp không phải số.
        return False, "invalid_timestamp"  # Từ chối timestamp sai định dạng.

    cfg = QUAN_LY_CAU_HINH.hien_tai()  # Lấy dung sai timestamp hiện tại.
    bay_gio = int(time.time())  # Lấy thời gian server hiện tại.

    if abs(bay_gio - timestamp) > cfg.cua_so_thoi_gian_giay:  # Đối chiếu giờ server và giờ client; lệch quá giới hạn thì từ chối.
        return False, "timestamp_out_of_window"  # Mã lỗi cho timestamp nằm ngoài cửa sổ cho phép.

    if "." not in challenge:  # Challenge bắt buộc có dấu chấm phân cách payload và chữ ký.
        return False, "malformed_proof"  # Từ chối challenge sai cấu trúc.

    payload_b64, sig_b64 = challenge.rsplit(".", 1)  # Tách chuỗi ở dấu chấm cuối để lấy payload và chữ ký.
    try:  # Bắt đầu tạo lại chữ ký để đối chiếu.
        expected = _ky_challenge(payload_b64)  # Tính chữ ký HMAC kỳ vọng từ payload client gửi.
    except Exception:  # Bắt lỗi nếu payload không thể ký đúng định dạng.
        return False, "proof_signature_error"  # Từ chối khi có lỗi tính chữ ký.

    if not hmac.compare_digest(expected, sig_b64):  # So sánh chữ ký theo cách constant-time để giảm nguy cơ rò rỉ qua thời gian so sánh.
        return False, "proof_bad_signature"  # Từ chối chữ ký không khớp.

    try:  # Bắt đầu giải mã payload sau khi chữ ký đã hợp lệ.
        payload = json.loads(_giai_ma_b64(payload_b64))  # Giải mã Base64 rồi phân tích JSON thành object.
    except Exception:  # Bắt lỗi payload bị lỗi mã hóa hoặc JSON.
        return False, "proof_bad_payload"  # Từ chối payload không đọc được.

    if not isinstance(payload, dict):  # Chỉ chấp nhận payload là dictionary.
        return False, "proof_bad_payload"  # Từ chối payload sai kiểu.

    if payload.get("v") != 1:  # Kiểm tra phiên bản payload có đúng phiên bản 1 không.
        return False, "proof_version"  # Từ chối phiên bản challenge không hỗ trợ.

    if str(payload.get("p")) != DUONG_DAN_ẢNH or str(payload.get("m")).upper() != PHUONG_THUC_ẢNH:  # Kiểm tra challenge có đúng path và HTTP method được bảo vệ không.
        return False, "proof_audience_mismatch"  # Từ chối challenge dùng sai endpoint hoặc method.

    if _normalize_username(str(payload.get("u") or "")) != _normalize_username(ten_tai_khoan):  # So sánh username trong payload với tài khoản đang xác thực sau khi chuẩn hóa.
        return False, "proof_account_mismatch"  # Từ chối challenge thuộc tài khoản khác.

    if str(payload.get("jti") or "") != str(token_payload.get("jti") or ""):  # So sánh JTI challenge với JTI của token hiện tại.
        return False, "proof_session_mismatch"  # Từ chối nếu challenge không thuộc phiên đăng nhập hiện tại.

    issued_at = int(payload.get("iat", 0))  # Đọc thời điểm phát hành challenge.
    expires_at = int(payload.get("exp", 0))  # Đọc thời điểm hết hạn challenge.
    if issued_at <= 0 or expires_at <= issued_at:  # Thời gian cấp phải dương và hết hạn phải sau thời điểm cấp.
        return False, "proof_time_invalid"  # Từ chối khoảng thời gian không hợp lệ.

    if bay_gio > expires_at or bay_gio < issued_at - cfg.cua_so_thoi_gian_giay:  # Kiểm tra challenge đã hết hạn hoặc được phát hành quá xa về quá khứ chưa.
        return False, "proof_expired"  # Từ chối challenge hết hạn hoặc lệch thời gian quá mức.

    if nonce_request != str(payload.get("n") or ""):  # Nonce trong header phải trùng nonce đã ký trong payload.
        return False, "nonce_mismatch"  # Từ chối khi client gửi nonce không khớp.

    # Consume một lần, nguyên tử.
    if not KHO_NONCE.tieu_thu_nguyen_tu(nonce_request, expires_at):  # Tiêu thụ nonce nguyên tử trong SQLite; lần đầu mới trả True, lần sau bị từ chối.
        return False, "nonce_replay"  # Từ chối request nếu nonce đã dùng hoặc kho nonce không xác minh được.

    return True, "ok"  # Tất cả điều kiện đều đạt nên challenge hợp lệ.

# ---------------------------------------------------------------------------
# NHẬN DIỆN TOKEN / TÀI KHOẢN
# ---------------------------------------------------------------------------
def _token_payload_tu_request(request: Request) -> dict[str, Any] | None:  # Đọc payload token từ header Authorization của request.
    header = request.headers.get("Authorization", "")  # Lấy header Authorization.
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""  # Nếu header bắt đầu bằng Bearer thì bỏ phần tiền tố và lấy token.
    if not token:  # Nếu không có token thì không thể giải mã.
        return None  # Trả None để middleware xử lý thiếu/không hợp lệ.
    return _decode_auth_token(token)  # Giải mã token bằng hàm dùng chung trong auth_core.


def _khoa_gioi_han(request: Request, token_payload: dict[str, Any] | None) -> str:  # Tạo khóa định danh để rate limit theo tài khoản; chưa có tài khoản thì fallback IP.
    if token_payload and token_payload.get("u"):  # Nếu payload token có username thì giới hạn theo tài khoản.
        return "tai_khoan:" + _normalize_username(str(token_payload["u"]))  # Chuẩn hóa username và thêm tiền tố để phân biệt loại khóa.
    client = request.client.host if request.client else "unknown"  # Lấy IP client khi request có thông tin client.
    return "ip:" + str(client or "unknown")  # Fallback rate limit theo IP nếu không đọc được username.


def _tra_loi_tu_choi_bao_mat(status: int, detail: str, ma_loi: str, retry_after: int | None = None):  # Tạo phản hồi JSON thống nhất cho request bị chặn bởi lớp bảo mật.
    headers = {}  # Tạo dictionary header phụ.
    if retry_after is not None:  # Chỉ thêm Retry-After khi có thời gian đề nghị chờ.
        headers["Retry-After"] = str(max(1, int(retry_after)))  # Ép Retry-After thành số nguyên dương tối thiểu 1 giây.
    return JSONResponse(  # Khởi tạo JSONResponse.
        status_code=status,  # Đặt mã HTTP trả về, ví dụ 401, 403, 413, 429 hoặc 503.
        content={  # Bắt đầu nội dung JSON phản hồi.
            "detail": detail,  # Thông điệp dễ hiểu dành cho client.
            "error": ma_loi,  # Mã lỗi máy đọc được để frontend/log phân loại.
        },
        headers=headers or None,  # Không gửi header rỗng; nếu không có header phụ thì truyền None.
    )

# ---------------------------------------------------------------------------
# PUBLIC API: middleware
# ---------------------------------------------------------------------------
async def middleware_bao_mat(  # Middleware bảo vệ request trước khi endpoint phân tích ảnh nhận body.
    request: Request,  # Nhận đối tượng Request từ FastAPI/Starlette.
    call_next: Callable[[Request], Awaitable[Any]],  # Nhận hàm gọi middleware/endpoint tiếp theo và kiểu kết quả bất đồng bộ.
):
    path = request.url.path  # Lấy đường dẫn endpoint từ URL request.
    method = request.method.upper()  # Chuẩn hóa HTTP method thành chữ hoa.

    if method != PHUONG_THUC_ẢNH or path != DUONG_DAN_ẢNH:  # Chỉ áp dụng lớp bảo vệ cho đúng POST endpoint phân tích ảnh.
        return await call_next(request)  # Các request khác được chuyển tiếp bình thường, không bị ảnh hưởng.

    cfg = QUAN_LY_CAU_HINH.hien_tai()  # Đọc cấu hình bảo mật hiện tại cho request.
    request_id = request.headers.get("X-Request-ID") or _ma_hoa_b64(os.urandom(12))  # Dùng request ID từ client hoặc tự tạo ID ngẫu nhiên để truy vết log.

    # 1) Chặn body quá lớn bằng Content-Length TRƯỚC khi FastAPI parse body.
    content_length_raw = request.headers.get("content-length")  # Đọc Content-Length để chặn request lớn trước khi FastAPI parse body.
    if content_length_raw:  # Chỉ kiểm tra nếu header Content-Length được gửi.
        try:
            content_length = int(content_length_raw)  # Chuyển kích thước Content-Length sang số nguyên.
        except ValueError:  # Bắt lỗi khi header kích thước không hợp lệ.
            return _tra_loi_tu_choi_bao_mat(  # Trả lỗi 400 với response bảo mật thống nhất.
                400, "Kích thước request không hợp lệ.", "SECURITY_INVALID_CONTENT_LENGTH"  # Mã lỗi cho Content-Length sai định dạng.
            )
        if content_length > cfg.kich_thuoc_request_toi_da:  # So sánh kích thước request với giới hạn cấu hình.
            return _tra_loi_tu_choi_bao_mat(  # Nếu vượt giới hạn thì bắt đầu trả lỗi 413.
                413,  # 413 nghĩa là payload quá lớn.
                "Ảnh hoặc request quá lớn, cậu giảm kích thước ảnh rồi thử lại nha.",  # Thông báo đề nghị người dùng giảm kích thước ảnh.
                "SECURITY_REQUEST_TOO_LARGE",  # Mã lỗi để frontend biết request bị chặn do quá lớn.
            )

    # 2) Token payload chỉ để lấy subject/JTI đã ký; endpoint vẫn _require_account()
    #    lại một lần để kiểm tra approved/active.
    token_payload = _token_payload_tu_request(request)  # Lấy thông tin token đã giải mã để phục vụ kiểm tra subject/JTI.
    if not token_payload:  # Không có payload token thì không cho request đi tiếp.
        return _tra_loi_tu_choi_bao_mat(  # Trả phản hồi từ chối xác thực.
            401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.", "SECURITY_AUTH_REQUIRED"  # Mã 401 báo phiên đăng nhập không hợp lệ hoặc hết hạn.
        )

    # 3) Rate limit account trước concurrency / body parse.
    khoa = _khoa_gioi_han(request, token_payload)  # Tạo khóa rate limit theo tài khoản (hoặc IP fallback).
    duoc_phep, retry_after = BO_GIOI_HAN.kiem_tra(  # Kiểm tra tài khoản còn lượt gửi ảnh trong cửa sổ này không.
        khoa, cfg.gioi_han_anh_moi_tai_khoan, cfg.cua_so_gioi_han_anh_giay  # Truyền khóa, số lượt tối đa và độ dài cửa sổ thời gian.
    )
    if not duoc_phep:  # Nếu đã vượt giới hạn thì từ chối request.
        return _tra_loi_tu_choi_bao_mat(  # Tạo phản hồi rate limit.
            429,  # 429 là Too Many Requests.
            "Cậu gửi hơi nhiều yêu cầu ảnh trong thời gian ngắn. Chờ một chút rồi thử lại nha.",  # Thông báo người dùng gửi quá nhiều ảnh trong thời gian ngắn.
            "SECURITY_RELATIONSHIP_RATE_LIMITED",  # Mã lỗi để frontend nhận diện bị giới hạn tần suất.
            retry_after,  # Gửi số giây client nên chờ trước lần thử tiếp theo.
        )

    # 4) Replay proof.
    ten = str(token_payload.get("u") or "")  # Lấy username từ token đã giải mã.
    hop_le, ly_do = _xac_minh_thach_thuc(request, ten, token_payload)  # Kiểm tra chữ ký challenge, timestamp, account, JTI và nonce.
    if not hop_le:  # Nếu challenge không hợp lệ thì đi vào nhánh từ chối.
        status = 403 if ly_do == "nonce_replay" else 401  # Nonce replay trả 403; các lỗi proof khác trả 401.
        if ly_do == "nonce_replay":  # Kiểm tra riêng trường hợp nonce đã bị dùng.
            detail = "Yêu cầu này đã được dùng trước đó và đã bị khóa để chống gửi lại."  # Thông báo request bị phát lại đã bị chặn.
        else:  # Các lỗi challenge còn lại dùng thông báo chung.
            detail = "Phiên bảo mật của yêu cầu ảnh không hợp lệ. Cậu thử bấm phân tích lại nha."
        logger.warning(  # Ghi log cảnh báo khi proof không hợp lệ.
            "[BAO_MAT][PROOF_REJECT] request_id=%s account=%s reason=%s",  # Mẫu log kèm request ID, tài khoản và nguyên nhân.
            request_id, khoa, ly_do,  # Truyền các giá trị tương ứng vào mẫu log.
        )
        return _tra_loi_tu_choi_bao_mat(status, detail, "SECURITY_CHALLENGE_REJECTED")  # Trả lỗi challenge bị từ chối cho trình duyệt.

    # 5) Memory guard trước khi FastAPI parse body/model.
    du_ram, ram_info = kiem_tra_bao_ve_ram(cfg)  # Kiểm tra RAM trước khi FastAPI đọc/parse ảnh vào bộ nhớ.
    if not du_ram:  # Chỉ tiếp tục nhánh chặn nếu RAM không đủ.
        logger.error(  # Ghi log lỗi về tình trạng RAM.
            "[BAO_MAT][MEMORY_GUARD] request_id=%s account=%s info=%s",  # Mẫu log có request ID, tài khoản và thông tin RAM.
            request_id, khoa, ram_info,  # Đưa các thông tin thực tế vào log.
        )
        return _tra_loi_tu_choi_bao_mat(  # Tạo phản hồi từ chối do memory guard.
            503,  # 503 nghĩa là máy chủ đang tạm thời không thể xử lý.
            "Máy chủ đang gần đầy bộ nhớ nên Hân tạm hoãn phân tích ảnh để tránh lỗi. Cậu thử lại sau một chút nha.",  # Thông báo người dùng server đang gần đầy bộ nhớ.
            "SECURITY_MEMORY_GUARD",  # Mã lỗi riêng cho memory guard.
            10,  # Đề nghị chờ 10 giây trước khi thử lại.
        )

    # 6) Bounded backpressure + semaphore.
    async def go():  # Hàm tiếp tục middleware chain sau khi request vượt qua kiểm tra bảo mật.
        request.state.id_bao_mat = request_id  # Gắn request ID vào state để endpoint phía sau có thể dùng.
        request.state.ram_bao_mat = ram_info  # Gắn số liệu RAM đo được vào request state.
        return await call_next(request)  # Chuyển request sang middleware/endpoint tiếp theo.

    try:  # Bắt đầu thực thi qua bộ giới hạn đồng thời.
        return await BO_DONG_THOI.vao_hang_va_xu_ly(  # Xếp hàng hoặc cấp slot trước khi cho request đi vào endpoint nặng.
            so_luong=cfg.so_luong_xu_ly_anh_dong_thoi,  # Số request ảnh tối đa được xử lý đồng thời.
            so_luong_cho=cfg.so_luong_cho_anh,  # Số request tối đa có thể chờ trong queue.
            thoi_gian_cho=cfg.thoi_gian_cho_anh_giay,  # Thời gian chờ queue tối đa.
            ham_tiep=go,  # Hàm sẽ được gọi khi request lấy được slot.
        )
    except HTTPException as exc:  # Bắt HTTPException do giới hạn queue/concurrency phát ra.
        return _tra_loi_tu_choi_bao_mat(  # Chuyển lỗi concurrency thành JSON response chuẩn.
            exc.status_code,  # Giữ nguyên HTTP status mà lớp concurrency yêu cầu.
            str(exc.detail),  # Lấy nội dung chi tiết của lỗi để hiển thị.
            "SECURITY_BACKPRESSURE",  # Mã lỗi chung cho backpressure.
            int((exc.headers or {}).get("Retry-After", "5")),  # Đọc Retry-After; nếu thiếu thì mặc định 5 giây.
        )

# ---------------------------------------------------------------------------
# VALIDATE dữ liệu ảnh mà không decode base64
# ---------------------------------------------------------------------------
def kiem_tra_du_lieu_anh_ma_hoa(anh_du_lieu: str) -> None:  # Kiểm tra chuỗi ảnh mã hóa trước khi giải mã hoặc xử lý ảnh.
    cfg = QUAN_LY_CAU_HINH.hien_tai()  # Lấy giới hạn ảnh hiện tại.
    gia_tri = str(anh_du_lieu or "").strip()  # Ép dữ liệu đầu vào về chuỗi và bỏ khoảng trắng đầu/cuối.
    if not gia_tri:  # Kiểm tra chuỗi ảnh có rỗng không.
        raise HTTPException(status_code=422, detail="Ảnh trống.")  # Báo HTTP 422 nếu không có dữ liệu ảnh.

    # Base64 tăng ~4/3 so với bytes; chặn đầu vào ngay tại chuỗi.
    if len(gia_tri.encode("utf-8")) > cfg.kich_thuoc_anh_ma_hoa_toi_da * 2:  # Ước lượng giới hạn dựa trên độ dài chuỗi Base64; chặn sớm mà không decode.
        raise HTTPException(  # Nếu quá lớn thì tạo HTTPException.
            status_code=413,  # 413 báo dữ liệu ảnh vượt giới hạn.
            detail="Dữ liệu ảnh quá lớn. Cậu giảm kích thước ảnh rồi thử lại nha.",  # Thông báo người dùng giảm kích thước ảnh.
        )

# ---------------------------------------------------------------------------
# ADMIN API
# ---------------------------------------------------------------------------
class CauHinhBaoMatCapNhat(BaseModel):  # Model Pydantic nhận cấu hình mới từ admin và tự kiểm tra kiểu/biên.
    cua_so_thoi_gian_giay: int | None = Field(default=None, ge=5, le=120)  # Giới hạn dung sai timestamp từ 5 đến 120 giây.
    gioi_han_anh_moi_tai_khoan: int | None = Field(default=None, ge=1, le=30)  # Giới hạn số ảnh mỗi tài khoản từ 1 đến 30.
    cua_so_gioi_han_anh_giay: int | None = Field(default=None, ge=10, le=600)  # Giới hạn cửa sổ rate limit từ 10 đến 600 giây.
    so_luong_xu_ly_anh_dong_thoi: int | None = Field(default=None, ge=1, le=16)  # Giới hạn số request xử lý đồng thời từ 1 đến 16.
    so_luong_cho_anh: int | None = Field(default=None, ge=0, le=64)  # Giới hạn hàng đợi từ 0 đến 64 request.
    thoi_gian_cho_anh_giay: float | None = Field(default=None, ge=1.0, le=120.0)  # Giới hạn thời gian chờ từ 1 đến 120 giây.
    thoi_gian_thach_thuc_giay: int | None = Field(default=None, ge=15, le=180)  # Giới hạn TTL challenge từ 15 đến 180 giây.
    kich_thuoc_request_toi_da: int | None = Field(default=None, ge=256_000, le=16_777_216)  # Giới hạn request body từ 256 KB đến 16 MB.
    kich_thuoc_anh_ma_hoa_toi_da: int | None = Field(default=None, ge=64_000, le=12_000_000)  # Giới hạn ảnh mã hóa từ 64 KB đến 12 MB.
    nguong_ram_percent: float | None = Field(default=None, ge=50.0, le=98.0)  # Giới hạn ngưỡng RAM từ 50% đến 98%.
    ram_kha_dung_toi_thieu_mb: int | None = Field(default=None, ge=32, le=8192)  # Giới hạn RAM khả dụng tối thiểu từ 32 đến 8192 MB.
    gioi_han_thach_thuc_moi_phut: int | None = Field(default=None, ge=2, le=120)  # Giới hạn số challenge mỗi phút từ 2 đến 120.


def _yeu_cau_admin(request: Request, x_admin_key: str | None, authorization: str | None) -> tuple[str, dict[str, Any]]:  # Xác thực quyền admin qua admin key hoặc token của tài khoản admin.
    if ADMIN_KEY and x_admin_key and hmac.compare_digest(x_admin_key, ADMIN_KEY):  # Chỉ so sánh admin key khi cả server key và key gửi lên đều tồn tại; compare_digest giúp so sánh an toàn hơn.
        return "admin_key", {"role": "admin"}  # Trả danh tính admin nếu xác thực bằng admin key thành công.

    header = (authorization or request.headers.get("Authorization") or "").strip()  # Ưu tiên authorization truyền vào; nếu thiếu thì đọc trực tiếp từ header request.
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""  # Tách token khỏi tiền tố Bearer.
    session = _authenticate_token(token)  # Dùng auth_core xác thực token và lấy session.
    if session:  # Chỉ xét tiếp nếu token xác thực thành công.
        username, account = session  # Tách username và thông tin tài khoản từ session.
        if _is_admin_account(username, account):  # Kiểm tra username/account có quyền admin hay không.
            return username, account  # Trả thông tin admin nếu hợp lệ.

    raise HTTPException(status_code=403, detail="Chỉ quản trị viên mới được chỉnh cổng bảo mật.")  # Từ chối HTTP 403 nếu người gọi không phải quản trị viên.


router_bao_mat = APIRouter(tags=["Bảo mật"])  # Tạo router riêng nhóm Bảo mật để gắn vào ứng dụng FastAPI chính.


@router_bao_mat.get("/api/security/challenge")  # Đăng ký endpoint GET cấp challenge bảo mật cho client.
async def lay_thach_thuc_bao_mat(request: Request) -> dict[str, Any]:  # Hàm xử lý yêu cầu cấp challenge.
    # Challenge phải yêu cầu một session hợp lệ, nhưng không tăng questions_used.
    header = request.headers.get("Authorization", "")  # Đọc header Authorization từ request.
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""  # Lấy token phía sau tiền tố Bearer nếu header đúng định dạng.
    session = _authenticate_token(token)  # Xác thực token và lấy session tài khoản.
    if not session:  # Nếu không xác thực được thì dừng.
        raise HTTPException(status_code=401, detail="Cậu cần đăng nhập trước khi phân tích ảnh nha.")  # Trả HTTP 401 yêu cầu đăng nhập trước khi phân tích ảnh.

    ten, _account = session  # Lấy username và thông tin tài khoản; account không cần dùng ở bước này.
    token_payload = _decode_auth_token(token)  # Giải mã token để lấy JTI gắn vào challenge.
    if not token_payload:  # Nếu token payload không đọc được thì từ chối.
        raise HTTPException(status_code=401, detail="Phiên bảo mật đã hết hạn. Cậu đăng nhập lại nha.")  # Báo phiên bảo mật hết hạn và yêu cầu đăng nhập lại.

    cfg = QUAN_LY_CAU_HINH.hien_tai()  # Lấy cấu hình bảo mật hiện tại.
    khoa = "challenge:" + _normalize_username(ten)  # Tạo khóa rate limit riêng cho việc xin challenge của tài khoản.
    duoc_phep, retry_after = BO_GIOI_HAN.kiem_tra(  # Kiểm tra số lần xin challenge trong một cửa sổ.
        khoa,  # Truyền khóa theo username đã chuẩn hóa.
        cfg.gioi_han_thach_thuc_moi_phut,  # Giới hạn số lần challenge mỗi phút theo cấu hình.
        60,  # Cửa sổ kiểm tra là 60 giây.
    )
    if not duoc_phep:  # Nếu đã vượt giới hạn thì không cấp thêm challenge.
        return _tra_loi_tu_choi_bao_mat(  # Trả phản hồi từ chối rate limit challenge.
            429,  # 429 báo gửi quá nhiều yêu cầu.
            "Cậu vừa yêu cầu quá nhiều phiên bảo mật. Chờ một chút rồi thử lại nha.",  # Thông báo người dùng đợi trước khi xin phiên bảo mật khác.
            "SECURITY_CHALLENGE_RATE_LIMITED",  # Mã lỗi riêng cho rate limit challenge.
            retry_after,  # Gửi thời gian nên chờ.
        )
    return tao_thach_thuc(ten, token_payload)  # Tạo và trả challenge HMAC cho đúng tài khoản/token.


@router_bao_mat.get("/api/admin/security")  # Đăng ký endpoint GET cho admin đọc cấu hình bảo mật.
async def lay_cau_hinh_bao_mat(  # Hàm trả thông tin cấu hình hiện tại.
    request: Request,  # Nhận request để xác thực quyền truy cập.
    x_admin_key: str | None = Header(default=None),  # Đọc header X-Admin-Key nếu có.
    authorization: str | None = Header(default=None),  # Đọc header Authorization nếu có.
) -> dict[str, Any]:
    _yeu_cau_admin(request, x_admin_key, authorization)  # Kiểm tra người gọi có quyền admin; không hợp lệ thì hàm tự ném HTTP 403.
    cfg = QUAN_LY_CAU_HINH.hien_tai()  # Lấy cấu hình đang có hiệu lực.
    return {  # Trả object JSON chứa cấu hình và tình trạng bảo mật.
        "ok": True,  # Đánh dấu API đọc cấu hình thành công.
        "cau_hinh": asdict(cfg),  # Chuyển dataclass cấu hình thành dict để JSON có thể serialize.
        "trang_thai": bao_mat_trang_thai(),  # Gắn thông tin sức khỏe/bảo mật hiện tại.
    }


@router_bao_mat.post("/api/admin/security")  # Đăng ký endpoint POST cho admin cập nhật cấu hình bảo mật.
async def cap_nhat_cau_hinh_bao_mat(  # Hàm nhận request cập nhật cấu hình.
    request: Request,  # Request phục vụ xác thực admin.
    du_lieu: CauHinhBaoMatCapNhat,  # Dữ liệu cấu hình được Pydantic kiểm tra trước khi vào hàm.
    x_admin_key: str | None = Header(default=None),  # Cho phép xác thực bằng admin key.
    authorization: str | None = Header(default=None),  # Hoặc xác thực bằng Bearer token admin.
) -> dict[str, Any]:
    _yeu_cau_admin(request, x_admin_key, authorization)  # Chặn người không có quyền admin.
    thay_doi = {k: v for k, v in du_lieu.model_dump().items() if v is not None}  # Lọc bỏ trường None để chỉ cập nhật các giá trị được gửi lên.
    cfg = QUAN_LY_CAU_HINH.cap_nhat(thay_doi)  # Lưu cấu hình mới qua bộ quản lý cấu hình, có kiểm tra biên và ghi file.
    logger.warning("[BAO_MAT][ADMIN_CONFIG_UPDATED] fields=%s", sorted(thay_doi))  # Ghi log cảnh báo để kiểm toán lần admin thay đổi cấu hình.
    return {"ok": True, "cau_hinh": asdict(cfg), "trang_thai": bao_mat_trang_thai()}  # Trả cấu hình sau cập nhật cùng trạng thái bảo mật.


def bao_mat_trang_thai() -> dict[str, Any]:  # Tổng hợp thông tin trạng thái hiện tại của cổng bảo mật để admin theo dõi.
    cfg = QUAN_LY_CAU_HINH.hien_tai()  # Lấy cấu hình đang có hiệu lực.
    du_ram, ram_info = kiem_tra_bao_ve_ram(cfg)  # Kiểm tra RAM có đang đủ điều kiện xử lý hay không.
    return {  # Bắt đầu object trạng thái trả về.
        "relationship_path": DUONG_DAN_ẢNH,  # Cho biết endpoint đang được bảo vệ.
        "rate_limit": f"{cfg.gioi_han_anh_moi_tai_khoan}/{cfg.cua_so_gioi_han_anh_giay}s/account",  # Hiển thị giới hạn request ảnh theo cửa sổ và tài khoản.
        "concurrency": cfg.so_luong_xu_ly_anh_dong_thoi,  # Hiển thị số request ảnh xử lý đồng thời.
        "queue": cfg.so_luong_cho_anh,  # Hiển thị số request tối đa được chờ.
        "memory_guard_allow": du_ram,  # Cho biết memory guard hiện có cho phép xử lý không.
        "memory": ram_info,  # Đính kèm số liệu RAM hiện tại.
        "nonce_store": "sqlite_atomic",  # Cho biết nơi lưu nonce là SQLite với thao tác nguyên tử.
        "challenge_ttl_seconds": cfg.thoi_gian_thach_thuc_giay,  # Hiển thị thời gian sống của challenge tính bằng giây.
    }