"""
ma_hoa_du_lieu.py — Lớp mã hoá dữ liệu phía ứng dụng (Application-Layer
Encryption), phục vụ kiến trúc Zero-Knowledge Cloud DB.

Ý TƯỞNG:
Trước khi bất kỳ dữ liệu nào (tài khoản, lịch sử chat, kiến thức đã dạy...)
được đẩy lên Supabase, dữ liệu đó được mã hoá AES (qua Fernet) ngay tại
server của mình. Supabase — hay bất kỳ ai chiếm được quyền truy cập
Supabase — chỉ nhìn thấy một chuỗi ký tự vô nghĩa, không thể đọc được nội
dung thật nếu không có khoá bí mật (DATA_ENCRYPTION_KEY), khoá này CHỈ nằm
trong biến môi trường của server, không bao giờ được lưu cùng dữ liệu.

THUẬT TOÁN:
Fernet (thuộc thư viện `cryptography`) dùng AES-128-CBC kèm HMAC để vừa mã
hoá vừa xác thực toàn vẹn dữ liệu (chống việc dữ liệu bị chỉnh sửa trái
phép mà không bị phát hiện). Đây là lựa chọn an toàn, tiêu chuẩn công
nghiệp cho việc mã hoá dữ liệu dạng "blob" như JSON.

AN TOÀN:
- Nếu chưa cấu hình DATA_ENCRYPTION_KEY, is_enabled() trả về False và các
  hàm mã hoá/giải mã sẽ không được gọi tới (cloud_sync.py tự kiểm tra
  trước) — không làm crash app.
- giai_ma_dict() KHÔNG BAO GIỜ raise exception ra ngoài: khoá sai, dữ liệu
  hỏng, hay bị chỉnh sửa trái phép đều chỉ trả về {} kèm log cảnh báo.
- Biến môi trường được đọc LƯỜI (bên trong hàm, không đọc ở top-level lúc
  import module) — tránh lặp lại đúng lỗi từng gặp với cloud_sync.py, nơi
  đọc os.getenv() quá sớm khiến .env chưa kịp nạp.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any

logger = logging.getLogger("gia_han.ma_hoa_du_lieu")


def _get_key() -> str:
    """Đọc khoá mã hoá từ biến môi trường MỖI LẦN gọi (đọc lười — xem lý do
    ở docstring đầu file)."""
    return os.getenv("DATA_ENCRYPTION_KEY", "").strip()


def is_enabled() -> bool:
    """True nếu đã cấu hình khoá mã hoá hợp lệ."""
    return bool(_get_key())


def _fernet():
    """Khởi tạo đối tượng Fernet từ khoá hiện tại. Trả về None nếu chưa
    cấu hình hoặc khoá không hợp lệ (sai định dạng)."""
    key = _get_key()
    if not key:
        return None
    try:
        # Import trong hàm: nếu `cryptography` chưa được cài (lỡ quên thêm
        # vào requirements.txt), app vẫn không bị crash lúc khởi động —
        # chỉ tính năng mã hoá sẽ báo lỗi và tắt an toàn.
        from cryptography.fernet import Fernet

        return Fernet(key.encode("utf-8"))
    except Exception:
        logger.warning(
            "[SECURITY_VAULT] DATA_ENCRYPTION_KEY không hợp lệ hoặc thiếu "
            "thư viện 'cryptography'. Mã hoá bị tắt.",
            exc_info=True,
        )
        return None


def ma_hoa_dict(data: dict[str, Any]) -> str:
    """Chuyển một dict thành chuỗi đã mã hoá (an toàn để lưu công khai).

    Trả về chuỗi rỗng "" nếu chưa cấu hình khoá hoặc mã hoá thất bại —
    cloud_sync.py cần tự kiểm tra is_enabled() trước khi gọi hàm này để
    tránh lưu nhầm chuỗi rỗng.
    """
    fernet = _fernet()
    if fernet is None:
        return ""
    try:
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        token = fernet.encrypt(raw)
        return token.decode("utf-8")
    except Exception:
        logger.warning("[SECURITY_VAULT] Mã hoá dữ liệu thất bại.", exc_info=True)
        return ""


def giai_ma_dict(encrypted_str: str) -> dict[str, Any]:
    """Giải mã một chuỗi đã mã hoá ngược lại thành dict.

    LUÔN trả về {} nếu: chưa cấu hình khoá, khoá sai, chuỗi bị hỏng, hoặc
    dữ liệu từng bị chỉnh sửa trái phép (Fernet phát hiện qua HMAC). Không
    bao giờ raise exception ra ngoài — an toàn để gọi ở bất kỳ đâu.
    """
    if not encrypted_str:
        return {}
    fernet = _fernet()
    if fernet is None:
        return {}
    try:
        from cryptography.fernet import InvalidToken

        raw = fernet.decrypt(encrypted_str.encode("utf-8"))
        parsed = json.loads(raw.decode("utf-8"))
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        # Bắt cả InvalidToken lẫn mọi lỗi khác (JSON hỏng, encoding sai...)
        # trong cùng một nhánh, vì mọi trường hợp đều xử lý giống nhau: bỏ
        # qua an toàn, không để lộ chi tiết lỗi có thể bị lợi dụng.
        logger.warning("[SECURITY_VAULT] Giải mã dữ liệu thất bại, bỏ qua.")
        return {}


if __name__ == "__main__":
    # Chạy trực tiếp file này (python ma_hoa_du_lieu.py) để tạo nhanh 1
    # Fernet Master Key mới dùng cho DATA_ENCRYPTION_KEY.
    from cryptography.fernet import Fernet

    print(Fernet.generate_key().decode("utf-8"))
