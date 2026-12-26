# =====================================================================
# SƠ ĐỒ HOẠT ĐỘNG - auth_core.py (Lõi xác thực tài khoản của Hân AI)
# =====================================================================
#
#  ĐẦU VÀO                      CÁC BƯỚC CHÍNH                         ĐẦU RA
#  -------                      --------------                         ------
#
#  [Biến môi trường]       -->  1. Nạp cấu hình (admin, JWT_SECRET,
#   DATABASE_URL hoặc            thời hạn token). Trên Render thiếu database
#   SUPABASE_URL + KEY           hoặc thiếu khóa ký -> DỪNG NGAY.
#
#  [Đăng ký / Đăng nhập]   -->  2. _create_account_locked() tạo tài khoản
#   username + password            _hash_password() băm mật khẩu PBKDF2
#                                  _write_auth() ghi DATABASE (Supabase)
#                                          |                          --> Token
#                                          v                              JWT "header.payload.chữ_ký"
#                                  3. _issue_auth_token()
#                                     ký HMAC-SHA256 bằng JWT_SECRET, hạn 30 ngày
#
#  [Mỗi request có header]  -->  4. _require_account()
#   Authorization: Bearer ...       |-> _authenticate_token()
#                                   |     |-> _decode_auth_token()
#                                   |     |     (chữ ký đúng? còn hạn? bị thu hồi?)
#                                   |     |-> _get_user() đọc 1 dòng từ database
#                                   |     |-> _auth_status() (duyệt? khóa? hết hạn?)
#                                   |     '-> cập nhật last_seen (tối đa 1 lần/phút)
#                                   '-> trừ lượt chat (nếu consume_question)
#                                                                     --> (username, account)
#                                                                         hoặc lỗi 401/403/429/503
#
#  [Đăng xuất]             -->  5. _revoke_token_jti()                --> Token bị vô hiệu ngay
#   jti của token                  ghi jti vào bảng revoked_tokens
#
#  [Trang Admin]           -->  6. _safe_account_view()               --> Dữ liệu tài khoản đã lọc
#                                  bỏ mật khẩu, tính online/urgent        (an toàn để gửi ra frontend)
#
#  NGUYÊN TẮC AN TOÀN CHÍNH (giám khảo hay hỏi):
#   - Mật khẩu KHÔNG lưu thô, chỉ lưu "muối + băm" (PBKDF2, 240.000 vòng).
#   - Token "stateless" ký HMAC bằng khóa CỐ ĐỊNH: redeploy vẫn sống.
#   - Tài khoản nằm trong DATABASE bền vững, không nằm ổ đĩa tạm của Render.
#   - Chữ ký đúng CHƯA đủ: luôn đọc lại tài khoản thật để kiểm tra khóa/hết hạn.
#   - Lỗi đọc database -> "fail-closed" (báo 503), không coi như "chưa có ai".
# =====================================================================

from __future__ import annotations  # cho phép viết kiểu dữ liệu (type hint) linh hoạt, không lỗi thứ tự khai báo

from dotenv import load_dotenv  # thư viện đọc file .env
load_dotenv()  # nạp biến môi trường từ file .env vào chương trình

import base64  # mã hóa/giải mã base64 (đổi bytes <-> chữ)
import hashlib  # các hàm băm (SHA-256, PBKDF2)
import hmac  # tạo/kiểm tra chữ ký HMAC cho token
import json  # đọc/ghi dữ liệu dạng JSON
import logging  # ghi nhật ký (log) thay cho print
import os  # đọc biến môi trường
import re  # biểu thức chính quy (xử lý chuỗi)
import secrets  # sinh số ngẫu nhiên an toàn cho bảo mật
import threading  # khóa (lock) chống 2 luồng ghi cùng lúc
import time  # lấy thời gian hiện tại dạng số giây
from datetime import datetime, timezone, timedelta  # xử lý ngày giờ (có múi giờ)
from pathlib import Path  # làm việc với đường dẫn file dễ hơn chuỗi thường
from typing import Any  # kiểu "bất kỳ" cho type hint

from fastapi import HTTPException, Request  # HTTPException: trả mã lỗi HTTP; Request: gói yêu cầu từ client

import auth_db  # kho lưu trữ bền vững (Postgres/Supabase) cho tài khoản + sổ đen token
try:  # module backup cũ chỉ còn dùng để NHẬP dữ liệu cũ một lần
    import cloud_sync  # module riêng: backup kiểu cũ lên Supabase
except Exception:  # không có/lỗi import cũng không sao
    cloud_sync = None  # bỏ qua bước nhập dữ liệu cũ từ cloud

logger = logging.getLogger("gia_han.auth_core")  # tạo bộ ghi log có tên riêng cho file này

# Lưu ý: tài khoản/phiên KHÔNG còn nằm ở DATA_DIR nữa (xem auth_db.py). Thư mục này chỉ giữ để tương thích code cũ.
PROJECT_DIR = Path(__file__).resolve().parent  # thư mục chứa file code này
_persistent_root = os.getenv("PERSISTENT_DATA_DIR", "").strip()  # đường dẫn ổ đĩa bền (nếu có cấu hình)
DATA_DIR = Path(_persistent_root) if _persistent_root else PROJECT_DIR / "data"  # có ổ bền thì dùng, không thì dùng thư mục data/ cạnh code | Lý do: Render xóa ổ tạm khi restart, ổ bền giữ được tài khoản
DATA_DIR.mkdir(parents=True, exist_ok=True)  # tạo thư mục nếu chưa có, có rồi thì bỏ qua (không lỗi)

AUTH_FILE = DATA_DIR / "accounts.json"  # file lưu toàn bộ tài khoản
_AUTH_LOCK = threading.RLock()  # khóa bảo vệ file tài khoản | Lý do: dùng RLock (khóa lồng được) vì hàm này gọi hàm kia cùng giữ khóa, Lock thường sẽ tự kẹt (deadlock)

ADMIN_USERNAME = re.sub(r"\s+", " ", os.getenv("ADMIN_USERNAME", "Huy").strip()).lower() or "huy"  # tên admin: lấy từ env, gộp khoảng trắng thừa, viết thường; rỗng thì mặc định "huy"
# BẢO MẬT: Không dùng mật khẩu admin công khai/mặc định trong mã nguồn.
# Nếu thiếu biến môi trường ADMIN_PASSWORD, tạo mật khẩu ngẫu nhiên KHÔNG hiển
# thị ra logs; phải đặt ADMIN_PASSWORD ở môi trường triển khai để đăng nhập admin.
# Tài khoản beta/người dùng vẫn sử dụng như cũ.
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "").strip()  # mật khẩu admin lấy từ môi trường | Lý do: không viết cứng trong code vì ai xem mã nguồn cũng thấy mật khẩu
if not ADMIN_PASSWORD:  # nếu quên cấu hình mật khẩu admin
    ADMIN_PASSWORD = secrets.token_urlsafe(36)  # tạo mật khẩu ngẫu nhiên dài, không ai đoán được | Lý do: thà admin không đăng nhập được còn hơn dùng mật khẩu mặc định bị lộ
    logger.error("[AUTH][ADMIN_PASSWORD_MISSING] Hãy cấu hình ADMIN_PASSWORD bí mật trong môi trường trước khi sử dụng tài khoản admin.")  # báo lỗi nhắc người triển khai (không in mật khẩu ra log)
ADMIN_KEY = os.getenv("ADMIN_KEY", "").strip()  # khóa admin phụ lấy từ môi trường

AUTH_TOKEN_TTL_SECONDS = int(os.getenv("AUTH_TOKEN_TTL_SECONDS", str(60 * 60 * 24 * 30)))  # thời gian sống của token (giây), mặc định 30 ngày

JWT_SECRET = os.getenv("JWT_SECRET", "").strip()  # khóa DUY NHẤT dùng để ký token mới, đặt cố định trong môi trường
if not JWT_SECRET:  # thiếu khóa thì dừng ngay, KHÔNG tự sinh ngẫu nhiên (restart sẽ làm mọi token thành 401)
    raise RuntimeError("Thiếu biến môi trường JWT_SECRET. Thêm vào Render (hoặc file .env) rồi chạy lại.")
_LEGACY_SECRET_ENV = os.getenv("AUTH_SECRET", "").strip()  # khóa của token kiểu cũ (2 phần)
AUTH_SECRET = _LEGACY_SECRET_ENV or JWT_SECRET  # giữ tên biến cũ để file khác import không bị lỗi
_VERIFY_SECRETS = [k for k in (JWT_SECRET, os.getenv("HAN_AUTH_SECRET", "").strip(), _LEGACY_SECRET_ENV) if k]  # chấp nhận thêm khóa cũ để token đã cấp vẫn dùng được

# BUGFIX: hằng số này trước đây bị bỏ quên bên main.py (dead code, không hàm
# nào ở main.py dùng tới) trong khi _safe_account_view() ở CHÍNH FILE NÀY lại
# cần nó -> NameError mỗi khi last_seen có giá trị (tức là mọi lượt sau khi
# login thành công, vì login luôn set last_seen trước khi gọi
# _safe_account_view). Coi là "đang online" nếu last_seen trong 5 phút gần nhất.
_ONLINE_WINDOW_SECONDS = 5 * 60  # cửa sổ "đang online" = 5 phút (300 giây)

REVOKED_TOKENS_FILE = DATA_DIR / "revoked_tokens.json"  # giữ tên cũ vì main.py còn import (không còn đọc/ghi file này)

def _load_revoked_tokens_from_disk() -> None:  # giữ tên cũ vì main.py còn import
    return None  # không cần nạp gì: jti được tra thẳng trên database ở mỗi request

def _revoke_token_jti(jti: str | None, exp_epoch: int | None) -> None:  # đăng xuất: ghi jti vào bảng revoked_tokens trên Supabase
    """Thu hồi 1 token (logout). An toàn nếu jti rỗng."""
    if not jti:  # không có gì để thu hồi
        return
    exp = int(exp_epoch) if exp_epoch else int(time.time()) + AUTH_TOKEN_TTL_SECONDS  # hạn của dòng thu hồi
    try:
        auth_db.add_revoked(jti, exp)  # lưu bền trên database, không giữ trong RAM
        auth_db.purge_revoked()  # dọn dòng hết hạn
    except Exception:
        logger.warning("[AUTH] Không lưu được token đã đăng xuất vào database.", exc_info=True)

def _is_jti_revoked(jti: str | None) -> bool:  # hỏi thẳng database, restart không ảnh hưởng
    if not jti:
        return False
    try:
        return auth_db.is_revoked(jti)
    except Exception as exc:
        raise _db_error(exc) from None  # database lỗi -> 503 (không phải 401, frontend không nên xóa token)

def _b64url_encode(raw: bytes) -> str:  # đổi bytes thành chuỗi base64 an toàn cho URL/header
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")  # bỏ dấu "=" đệm cho token gọn | Lý do: dùng urlsafe (dùng - và _) vì +,/ của base64 thường dễ lỗi trong URL

def _b64url_decode(text: str) -> bytes:  # đổi ngược chuỗi base64url về bytes
    padded = text + "=" * (-len(text) % 4)  # bù lại dấu "=" cho đủ bội số của 4 (vì lúc mã hóa đã cắt đi)
    return base64.urlsafe_b64decode(padded.encode("ascii"))  # giải mã ra bytes gốc

def _sign(text: str, secret: str) -> str:  # ký HMAC-SHA256 rồi đổi sang base64url
    return _b64url_encode(hmac.new(secret.encode("utf-8"), text.encode("ascii"), hashlib.sha256).digest())  # chữ ký

def _issue_auth_token(username: str, session_type: str) -> str:  # tạo JWT chuẩn HS256
    now = int(time.time())  # thời điểm phát hành
    header = {"alg": "HS256", "typ": "JWT"}  # phần đầu của JWT
    payload = {  # nội dung (giữ nguyên tên trường cũ để code khác không bị ảnh hưởng)
        "user_id": username,  # mã người dùng (hệ thống này dùng tên đăng nhập làm khóa duy nhất)
        "username": username,  # tên đăng nhập
        "u": username,  # giữ tên trường cũ để code khác vẫn đọc được
        "st": session_type,  # loại phiên
        "iat": now,  # lúc phát hành
        "exp": now + AUTH_TOKEN_TTL_SECONDS,  # lúc hết hạn
        "jti": secrets.token_urlsafe(16),  # mã riêng để thu hồi khi đăng xuất
    }
    signing_input = ".".join(  # ghép "header.payload"
        _b64url_encode(json.dumps(part, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))  # mã hóa từng phần
        for part in (header, payload)  # lần lượt header rồi payload
    )
    return f"{signing_input}.{_sign(signing_input, JWT_SECRET)}"  # header.payload.chữ_ký

def _reject(reason: str) -> None:  # ghi lý do từ chối token (không ghi token ra log)
    logger.warning("[AUTH][401] reason=%s", reason)  # xem trong Logs của Render
    return None  # từ chối

def _decode_auth_token(token: str) -> dict[str, Any] | None:  # kiểm tra chữ ký, hạn dùng, sổ đen
    """Chỉ kiểm tra token. Quyền của tài khoản do _authenticate_token kiểm tra."""
    parts = (token or "").split(".")  # tách theo dấu chấm
    try:  # token lạ không được gây lỗi 500
        if len(parts) == 3:  # JWT mới
            signing_input = f"{parts[0]}.{parts[1]}"  # phần được ký
            if not any(hmac.compare_digest(_sign(signing_input, key).encode(), parts[2].encode()) for key in _VERIFY_SECRETS):  # không khóa nào khớp
                return _reject("bad_signature")  # khóa đã đổi hoặc token giả
            if json.loads(_b64url_decode(parts[0])).get("alg") != "HS256":  # chỉ nhận HS256
                return _reject("bad_algorithm")  # từ chối
            body = parts[1]  # phần payload
        elif len(parts) == 2 and _LEGACY_SECRET_ENV:  # token kiểu cũ, chỉ nhận khi AUTH_SECRET đã được đặt cố định
            if not hmac.compare_digest(_sign(parts[0], _LEGACY_SECRET_ENV).encode(), parts[1].encode()):  # sai chữ ký
                return _reject("bad_signature_legacy")  # từ chối
            body = parts[0]  # phần payload
        else:  # sai định dạng
            return _reject("bad_format")  # từ chối
        payload = json.loads(_b64url_decode(body))  # đọc nội dung
        if not isinstance(payload, dict) or not payload.get("u"):  # thiếu tên người dùng
            return _reject("bad_payload")  # từ chối
        if int(payload.get("exp", 0)) < int(time.time()):  # quá hạn
            return _reject("expired")  # từ chối
    except Exception:  # dữ liệu hỏng
        return _reject("unreadable")  # từ chối
    if _is_jti_revoked(payload.get("jti")):  # đã đăng xuất
        return _reject("revoked")  # từ chối
    return payload  # hợp lệ

_SNAPSHOT: dict[str, str] = {}  # ảnh chụp trạng thái database lần đọc gần nhất: {tên: JSON chuẩn hóa} | Lý do: để _write_auth biết dòng nào đổi, dòng nào bị xóa

def _dump(account: dict[str, Any]) -> str:  # chuẩn hóa 1 tài khoản thành chuỗi để so sánh
    return json.dumps(account, sort_keys=True, ensure_ascii=False, default=str)  # sắp khóa để 2 dict giống nhau luôn ra cùng chuỗi

def _db_error(exc: Exception) -> HTTPException:  # đổi lỗi database thành lỗi HTTP dễ hiểu
    if isinstance(exc, auth_db.AuthDbConflict):  # trùng email/google_sub/tên
        return HTTPException(status_code=409, detail="Email hoặc tài khoản Google này đã thuộc về một tài khoản khác.")  # 409 = xung đột
    logger.exception("[AUTH][DB_FAILED]")  # ghi log đầy đủ
    return HTTPException(status_code=503, detail="Không kết nối được cơ sở dữ liệu tài khoản. Hãy thử lại sau ít phút.")  # 503 = tạm thời lỗi, TUYỆT ĐỐI không coi như "chưa có ai"

def _get_user(username: str) -> dict[str, Any] | None:  # đọc đúng 1 tài khoản từ database
    try:  # bắt lỗi database
        account = auth_db.get_user(_normalize_username(username))  # tra theo khóa chính
    except Exception as exc:  # lỗi kết nối
        raise _db_error(exc) from None  # đổi sang 503
    if isinstance(account, dict):  # có tài khoản
        _SNAPSHOT[_normalize_username(username)] = _dump(account)  # nhớ trạng thái vừa đọc
    return account  # trả tài khoản hoặc None

def _put_user(username: str, account: dict[str, Any]) -> None:  # ghi đúng 1 tài khoản xuống database
    key = _normalize_username(username)  # chuẩn hóa tên
    try:  # bắt lỗi database
        auth_db.upsert_users({key: account})  # thêm mới hoặc cập nhật 1 dòng
    except Exception as exc:  # lỗi kết nối hoặc trùng khóa
        raise _db_error(exc) from None  # đổi sang lỗi HTTP
    _SNAPSHOT[key] = _dump(account)  # cập nhật ảnh chụp

def _find_account_by_google(sub: str, email: str) -> tuple[str, dict[str, Any]] | None:  # tìm tài khoản theo google_sub, rồi theo email
    try:  # bắt lỗi database
        found = auth_db.find_google_user(sub, email)  # truy vấn có chỉ mục UNIQUE
    except Exception as exc:  # lỗi kết nối
        raise _db_error(exc) from None  # đổi sang 503
    if found:  # có tài khoản
        _SNAPSHOT[found[0]] = _dump(found[1])  # nhớ trạng thái vừa đọc
    return found  # (tên, tài khoản) hoặc None

def _legacy_accounts_sources() -> list[dict[str, Any]]:  # gom tài khoản từ nguồn cũ (file accounts.json, backup Supabase kiểu cũ)
    sources: list[dict[str, Any]] = []  # danh sách các bảng {tên: tài khoản}
    try:  # lỗi đọc file không được làm sập server
        if AUTH_FILE.exists():  # có file cũ
            old = json.loads(AUTH_FILE.read_text(encoding="utf-8"))  # đọc JSON
            if isinstance(old, dict) and isinstance(old.get("users"), dict):  # đúng cấu trúc
                sources.append(old["users"])  # thêm vào nguồn
    except Exception:  # file hỏng
        logger.warning("[AUTH][MIGRATE] Không đọc được accounts.json cũ.", exc_info=True)  # chỉ cảnh báo
    try:  # lỗi cloud không được làm sập server
        if cloud_sync is not None and cloud_sync.is_enabled():  # có module backup cũ
            old, status = cloud_sync.pull_json_with_status("accounts")  # kéo bản backup kiểu cũ
            if status == "ok" and isinstance(old, dict) and isinstance(old.get("users"), dict):  # đọc được và đúng cấu trúc
                sources.append(old["users"])  # thêm vào nguồn
    except Exception:  # lỗi mạng/khóa giải mã
        logger.warning("[AUTH][MIGRATE] Không đọc được backup accounts cũ trên Supabase.", exc_info=True)  # chỉ cảnh báo
    return sources  # trả về các nguồn

def _migrate_legacy_accounts_once() -> None:  # nhập tài khoản cũ vào database (chỉ chạy khi bảng users còn TRỐNG)
    try:  # lỗi DB thì thôi, thử lại lần khởi động sau
        if auth_db.count_users() > 0:  # database đã có dữ liệu
            return  # không nhập gì nữa (tránh ghi đè)
    except Exception:  # không đếm được
        logger.warning("[AUTH][MIGRATE] Không kiểm tra được bảng users, bỏ qua nhập dữ liệu cũ.", exc_info=True)  # cảnh báo
        return  # thoát
    candidates: list[tuple[str, dict[str, Any]]] = []  # tất cả tài khoản cũ
    for users in _legacy_accounts_sources():  # từng nguồn cũ
        for name, acc in users.items():  # từng tài khoản
            if isinstance(acc, dict):  # chỉ nhận dữ liệu đúng dạng
                candidates.append((_normalize_username(name), acc))  # thêm vào danh sách
    candidates.sort(key=lambda item: str(item[1].get("created_at") or ""))  # tài khoản tạo sớm nhất đứng trước -> được giữ lại khi trùng
    merged: dict[str, dict[str, Any]] = {}  # kết quả sau khi khử trùng
    seen_sub: set[str] = set()  # các google_sub đã giữ
    seen_email: set[str] = set()  # các email đã giữ
    for name, acc in candidates:  # lần lượt từng tài khoản
        sub = str(acc.get("google_sub") or "").strip()  # mã Google
        email = str(acc.get("email") or "").strip().lower()  # email
        if not name or name in merged or (sub and sub in seen_sub) or (email and email in seen_email):  # trùng tên/Google/email
            logger.warning("[AUTH][MIGRATE] Bỏ qua tài khoản trùng: %s", name)  # ghi lại tài khoản bị bỏ
            continue  # sang tài khoản kế
        merged[name] = acc  # giữ lại
        if sub:  # có mã Google
            seen_sub.add(sub)  # nhớ lại
        if email:  # có email
            seen_email.add(email)  # nhớ lại
    if merged:  # có gì để nhập
        auth_db.upsert_users(merged)  # ghi vào database
        logger.warning("[AUTH][MIGRATE] Đã nhập %d tài khoản cũ vào database.", len(merged))  # báo kết quả

def _read_auth() -> dict[str, Any]:  # đọc toàn bộ tài khoản TỪ DATABASE | Lý do: hàm quan trọng nhất, ưu tiên "không mất tài khoản" hơn là "chạy tiếp bằng mọi giá"
    with _AUTH_LOCK:  # khóa để không ai ghi trong lúc đang đọc
        try:  # bọc try để bắt mọi lỗi và xử lý an toàn ở cuối
            users = auth_db.load_users()  # đọc mọi tài khoản từ database (lỗi -> nhảy xuống except, KHÔNG trả rỗng)
            data: dict[str, Any] = {"users": users}  # đóng gói giống định dạng cũ để code khác dùng được
            _SNAPSHOT.clear()  # xóa ảnh chụp cũ
            _SNAPSHOT.update({name: _dump(acc) for name, acc in users.items() if isinstance(acc, dict)})  # chụp lại trạng thái hiện tại
            changed = False  # cờ đánh dấu có thay đổi cần ghi lại

            # Tài khoản admin chỉ dùng mật khẩu cấu hình ở môi trường.
            admin_account = users.get(ADMIN_USERNAME)  # lấy tài khoản admin (nếu có)
            if not isinstance(admin_account, dict):  # chưa có admin
                salt_b64, digest_b64 = _hash_password(ADMIN_PASSWORD)  # băm mật khẩu admin (muối + băm)
                now = datetime.now(timezone.utc).isoformat()  # giờ hiện tại chuẩn UTC dạng chuỗi
                users[ADMIN_USERNAME] = {  # tạo tài khoản admin mới
                    "password_salt": salt_b64,  # muối ngẫu nhiên
                    "password_hash": digest_b64,  # mật khẩu đã băm
                    "role": "admin",  # vai trò admin
                    "created_at": now,  # ngày tạo
                    "approved_at": now,  # ngày duyệt (tự duyệt)
                    "approved": True,  # đã được duyệt
                    "active": True,  # đang hoạt động
                    "expires_at": None,  # không có ngày hết hạn
                    "max_questions": 0,  # 0 = không giới hạn lượt chat
                    "questions_used": 0,  # số lượt đã dùng
                    "last_seen": None,  # chưa từng hoạt động
                    "latest_emotion": {"label": "neutral", "level": "low", "at": None},  # cảm xúc gần nhất mặc định: bình thường
                }
                changed = True  # có thay đổi cần lưu
                admin_account = users[ADMIN_USERNAME]  # lấy lại tham chiếu tới admin vừa tạo

            # Migration/sync: admin luôn là admin, đã duyệt, đang active và dùng đúng ADMIN_PASSWORD hiện tại.
            if isinstance(admin_account, dict):  # đồng bộ lại quyền admin mỗi lần đọc
                if admin_account.get("role") != "admin":  # vai trò bị sai
                    admin_account["role"] = "admin"  # sửa lại thành admin
                    changed = True  # đánh dấu cần lưu
                if not admin_account.get("approved"):  # chưa được duyệt
                    admin_account["approved"] = True  # tự duyệt
                    changed = True  # đánh dấu cần lưu
                if not admin_account.get("approved_at"):  # thiếu ngày duyệt
                    admin_account["approved_at"] = datetime.now(timezone.utc).isoformat()  # điền ngày hiện tại
                    changed = True  # đánh dấu cần lưu
                if not admin_account.get("active", True):  # admin bị khóa
                    admin_account["active"] = True  # mở khóa | Lý do: tránh tự khóa luôn cả admin rồi không ai quản trị được hệ thống
                    changed = True  # đánh dấu cần lưu
                if not _verify_password(  # mật khẩu lưu có khớp ADMIN_PASSWORD hiện tại không
                    ADMIN_PASSWORD,  # mật khẩu từ môi trường
                    str(admin_account.get("password_salt", "")),  # muối đã lưu
                    str(admin_account.get("password_hash", "")),  # băm đã lưu
                ):
                    salt_b64, digest_b64 = _hash_password(ADMIN_PASSWORD)  # không khớp -> băm lại mật khẩu mới
                    admin_account["password_salt"] = salt_b64  # cập nhật muối mới
                    admin_account["password_hash"] = digest_b64  # cập nhật băm mới
                    changed = True  # đánh dấu cần lưu

            # Profile migration: tài khoản cũ được bổ sung tên hiển thị/ảnh đại diện mặc định.
            for _username, _account in users.items():  # duyệt mọi tài khoản để bổ sung trường còn thiếu
                if not isinstance(_account, dict):  # dữ liệu hỏng
                    continue  # bỏ qua tài khoản này
                if not str(_account.get("display_name") or "").strip():  # chưa có tên hiển thị
                    _account["display_name"] = str(_username)[:60]  # dùng tên đăng nhập, cắt tối đa 60 ký tự
                    changed = True  # đánh dấu cần lưu
                if "avatar_data_url" not in _account:  # chưa có trường ảnh đại diện
                    _account["avatar_data_url"] = None  # đặt rỗng
                    changed = True  # đánh dấu cần lưu

            if changed:  # chỉ ghi khi thật sự có thay đổi | Lý do: tránh ghi database liên tục
                _write_auth(data)  # ghi các dòng đã đổi (chỉ những dòng khác ảnh chụp)
            return data  # trả về dữ liệu tài khoản
        except HTTPException:  # lỗi HTTP đã chủ động tạo ở trên
            raise  # ném nguyên lỗi ra ngoài, không nuốt
        except Exception as exc:  # mọi lỗi bất ngờ khác (mất kết nối database...)
            # Fail-closed: lỗi đọc database KHÔNG được hiểu là "chưa có tài khoản nào",
            # nếu không lần đăng nhập Google kế tiếp sẽ đẻ thêm nick mới.
            raise _db_error(exc) from None  # báo 503 | Lý do: "fail-closed" - không chắc thì TỪ CHỐI

def _write_auth(data: dict[str, Any]) -> None:  # ghi các thay đổi xuống DATABASE (chỉ dòng nào đổi) | Lý do: tên hàm giữ nguyên để main.py và các route cũ không phải sửa
    with _AUTH_LOCK:  # khóa để không ghi chồng nhau
        users = data.get("users") if isinstance(data, dict) else None  # lấy danh sách tài khoản cần lưu
        if not isinstance(users, dict):  # sai cấu trúc
            raise HTTPException(status_code=500, detail="Dữ liệu tài khoản không hợp lệ, từ chối ghi.")  # không ghi gì
        if not users and _SNAPSHOT:  # danh sách rỗng trong khi database đang có người
            logger.error("[AUTH][WRITE_BLOCKED] Từ chối ghi danh sách tài khoản rỗng.")  # ghi log
            raise HTTPException(status_code=500, detail="Từ chối ghi đè danh sách tài khoản rỗng.")  # chặn xóa sạch nhầm
        changed = {n: a for n, a in users.items() if isinstance(a, dict) and _SNAPSHOT.get(n) != _dump(a)}  # các dòng mới hoặc đã sửa
        removed = [n for n in list(_SNAPSHOT) if n not in users]  # các dòng đã bị xóa khỏi danh sách
        try:  # ghi database
            if changed:  # có dòng cần thêm/sửa
                auth_db.upsert_users(changed)  # upsert trong 1 giao dịch
            if removed:  # có dòng cần xóa
                auth_db.delete_users(removed)  # xóa
        except Exception as exc:  # lỗi database hoặc trùng khóa
            raise _db_error(exc) from None  # KHÔNG nuốt lỗi: database là bản chính, ghi hỏng phải báo cho người dùng
        for n, a in changed.items():  # cập nhật ảnh chụp
            _SNAPSHOT[n] = _dump(a)  # nhớ trạng thái đã lưu
        for n in removed:  # các dòng đã xóa
            _SNAPSHOT.pop(n, None)  # bỏ khỏi ảnh chụp

def _normalize_username(value: str) -> str:  # chuẩn hóa tên đăng nhập
    return re.sub(r"\s+", " ", str(value or "").strip()).lower()  # bỏ khoảng trắng thừa 2 đầu, gộp khoảng trắng giữa, viết thường | Lý do: để "Huy", "huy ", "HUY" cùng là 1 tài khoản, tránh tạo trùng

def _hash_password(password: str, salt: bytes | None = None) -> tuple[str, str]:  # băm mật khẩu, trả về (muối, băm) | Lý do: dùng PBKDF2 + muối ngẫu nhiên, không lưu mật khẩu thô và không dùng MD5/SHA đơn giản vì chúng băm quá nhanh nên dễ bị dò thử hàng loạt
    salt = salt or secrets.token_bytes(16)  # chưa có muối thì sinh 16 byte ngẫu nhiên | Lý do: mỗi người 1 muối riêng, 2 người trùng mật khẩu vẫn ra băm khác nhau
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 240_000)  # băm 240.000 vòng | Lý do: cố ý làm chậm để kẻ trộm file thử từng mật khẩu rất tốn thời gian
    return base64.urlsafe_b64encode(salt).decode("ascii"), base64.urlsafe_b64encode(digest).decode("ascii")  # đổi muối và băm thành chữ để lưu vào JSON

def _verify_password(password: str, salt_b64: str, digest_b64: str) -> bool:  # kiểm tra mật khẩu nhập có đúng không
    try:  # bọc try: dữ liệu lưu hỏng thì coi như sai
        salt = base64.urlsafe_b64decode(salt_b64.encode("ascii"))  # lấy lại muối đã lưu
        _, digest = _hash_password(password, salt)  # băm mật khẩu nhập vào bằng đúng muối cũ
        return secrets.compare_digest(digest, digest_b64)  # so sánh với băm đã lưu | Lý do: dùng compare_digest chống timing attack, không dùng == vì == để lộ độ giống qua thời gian xử lý
    except Exception:  # lỗi giải mã/dữ liệu hỏng
        return False  # trả về sai (từ chối đăng nhập)

def _account_memory_id(username: str) -> str:  # tạo mã bộ nhớ riêng cho từng tài khoản
    return "account:" + _normalize_username(username)  # ghép tiền tố "account:" + tên đã chuẩn hóa

def _auth_status(account: dict[str, Any]) -> dict[str, Any]:  # tính trạng thái của tài khoản (duyệt, khóa, hết hạn, lượt chat)
    now = datetime.now(timezone.utc)  # giờ hiện tại UTC
    expires_at = account.get("expires_at")  # ngày hết hạn (có thể rỗng = vô hạn)
    expired = False  # mặc định chưa hết hạn
    if expires_at:  # có đặt ngày hết hạn
        try:  # đọc ngày
            expired = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00")) <= now  # đổi chuỗi thành ngày giờ (đổi "Z" thành "+00:00" cho Python hiểu) rồi so với hiện tại
        except Exception:  # ngày sai định dạng
            expired = True  # coi như đã hết hạn | Lý do: dữ liệu lỗi thì chặn cho an toàn, không cho qua
    active = bool(account.get("active", True))  # tài khoản có đang bật không (mặc định bật)
    approved = bool(account.get("approved", False))  # đã được admin duyệt chưa (mặc định CHƯA)
    if expired:  # hết hạn
        active = False  # thì coi như bị tắt
    return {  # trả về bảng trạng thái
        "approved": approved,  # đã duyệt?
        "active": active,  # còn hoạt động?
        "expired": expired,  # đã hết hạn?
        "expires_at": expires_at,  # ngày hết hạn
        "max_questions": int(account.get("max_questions", 0) or 0),  # số lượt chat tối đa (0 = không giới hạn)
        "questions_used": int(account.get("questions_used", 0) or 0),  # số lượt đã dùng
        "questions_left": (  # số lượt còn lại
            max(0, int(account.get("max_questions", 0)) - int(account.get("questions_used", 0)))  # lấy (tối đa - đã dùng), không để số âm
            if int(account.get("max_questions", 0) or 0) > 0 else None  # nếu không giới hạn thì trả None
        ),
    }

def _safe_account_view(username: str, account: dict[str, Any]) -> dict[str, Any]:  # tạo bản tài khoản "an toàn" để gửi cho frontend | Lý do: chọn từng trường để gửi thay vì gửi cả account, nhằm không làm lộ mật khẩu băm và muối
    # GHI CHÚ: trước đây "online" được suy ra từ việc còn 1 session "beta"
    # sống trong _ACTIVE_SESSIONS (RAM). Vì auth giờ là stateless (không còn
    # session lưu RAM), online được tính theo last_seen gần đây — tương
    # đương về mặt hiển thị (chấm 🟢 trong admin panel) mà không cần RAM.
    last_seen = account.get("last_seen")  # lần hoạt động gần nhất
    online_beta = False  # mặc định chưa online
    if last_seen:  # có ghi nhận hoạt động
        try:  # tính khoảng cách thời gian
            last_seen_dt = datetime.fromisoformat(str(last_seen).replace("Z", "+00:00"))  # đổi chuỗi thành ngày giờ
            online_beta = (datetime.now(timezone.utc) - last_seen_dt).total_seconds() <= _ONLINE_WINDOW_SECONDS  # trong vòng 5 phút gần nhất thì là đang online
        except Exception:  # ngày sai định dạng
            online_beta = False  # coi như offline
    latest_emotion = account.get("latest_emotion") or {  # lấy cảm xúc gần nhất; chưa có thì dùng mặc định
        "label": "neutral", "level": "low", "at": None  # nhãn bình thường, mức thấp, chưa có thời điểm
    }
    # Cờ top-level để Admin UI không phải đoán từ nhiều field khác nhau.
    # urgent chỉ là tín hiệu điều hành dựa trên level đã ghi nhận, không phải chẩn đoán.
    emotion_level = str(latest_emotion.get("level", "low")).strip().lower() if isinstance(latest_emotion, dict) else "low"  # lấy mức cảm xúc dạng chữ thường; dữ liệu sai dạng thì coi là "low"
    urgent = emotion_level in {"urgent", "red", "critical", "khẩn", "khẩn cấp"}  # mức nào thuộc nhóm khẩn thì bật cờ urgent | Lý do: chỉ là tín hiệu để admin chú ý, KHÔNG phải chẩn đoán tâm lý
    return {  # dữ liệu trả về cho frontend
        "username": username,  # tên đăng nhập
        "display_name": str(account.get("display_name") or username)[:60],  # tên hiển thị (tối đa 60 ký tự)
        "avatar_data_url": account.get("avatar_data_url"),  # ảnh đại diện
        "role": "admin" if _is_admin_account(username, account) else "beta",  # vai trò: admin hoặc người dùng beta
        "created_at": account.get("created_at"),  # ngày tạo
        "approved_at": account.get("approved_at"),  # ngày duyệt
        "last_seen": account.get("last_seen"),  # lần hoạt động gần nhất
        "online": online_beta,  # đang online không
        "urgent": urgent,  # có cần chú ý khẩn không
        "status": _auth_status(account),  # trạng thái tài khoản
        "latest_emotion": latest_emotion,  # cảm xúc gần nhất
        # NÂNG CẤP — Human-in-the-Loop Centralized Learning: cho frontend
        # biết trạng thái opt-in hiện tại để hiển thị đúng công tắc trong
        # Cài đặt (mặc định False nếu chưa từng bật).
        "learning_opt_in": bool(account.get("learning_opt_in", False)),  # người dùng có đồng ý cho hệ thống học từ dữ liệu của mình không (mặc định KHÔNG)
    }

def _create_account_locked(data: dict[str, Any], username: str, password: str, approved: bool,
                           duration_minutes: int, max_questions: int) -> dict[str, Any]:  # tạo tài khoản mới (gọi khi đang giữ khóa)
    key = _normalize_username(username)  # chuẩn hóa tên làm khóa tra cứu
    if not key:  # tên rỗng
        raise HTTPException(status_code=422, detail="Tên tài khoản không được để trống.")  # 422 = dữ liệu gửi lên không hợp lệ
    if len(key) < 2:  # tên quá ngắn
        raise HTTPException(status_code=422, detail="Tên tài khoản cần ít nhất 2 ký tự.")  # báo lỗi
    if key in data["users"]:  # tên đã có người dùng
        raise HTTPException(status_code=409, detail="Tên tài khoản đã tồn tại.")  # 409 = xung đột (trùng)
    salt_b64, digest_b64 = _hash_password(password)  # băm mật khẩu, không lưu mật khẩu thô
    now = datetime.now(timezone.utc)  # giờ hiện tại UTC
    expires = None if duration_minutes == 0 else (now + timedelta(minutes=duration_minutes)).isoformat()  # 0 phút = không bao giờ hết hạn; còn lại = hiện tại + số phút
    data["users"][key] = {  # lưu tài khoản mới vào danh sách
        "password_salt": salt_b64,  # muối
        "password_hash": digest_b64,  # mật khẩu đã băm
        "role": "admin" if key == ADMIN_USERNAME else "beta",  # tên trùng admin thì là admin, còn lại là beta
        "created_at": now.isoformat(),  # ngày tạo
        "approved_at": now.isoformat() if (approved or key == ADMIN_USERNAME) else None,  # ngày duyệt (chỉ có khi đã duyệt hoặc là admin)
        "approved": bool(approved or key == ADMIN_USERNAME),  # đã duyệt chưa (admin luôn được duyệt)
        "active": True,  # mặc định đang bật
        "expires_at": expires,  # ngày hết hạn
        "max_questions": int(max_questions),  # số lượt chat tối đa
        "questions_used": 0,  # chưa dùng lượt nào
        "last_seen": None,  # chưa hoạt động
        "display_name": key,  # tên hiển thị ban đầu = tên đăng nhập
        "avatar_data_url": None,  # chưa có ảnh đại diện
        "latest_emotion": {"label": "neutral", "level": "low", "at": None},  # cảm xúc mặc định: bình thường
    }
    return data["users"][key]  # trả về tài khoản vừa tạo

def _authenticate_token(token: str | None) -> tuple[str, dict[str, Any]] | None:  # xác thực token, trả về (tên, tài khoản) hoặc None | Lý do: kiểm 2 lớp (chữ ký rồi tài khoản thật) để admin khóa là có hiệu lực ngay, không phải chờ token hết hạn
    raw = (token or "").strip()  # làm sạch token, None thì thành chuỗi rỗng
    if not raw:  # không có token
        return None  # chưa đăng nhập
    # Bước 1: xác minh chữ ký + hạn dùng + không nằm trong danh sách thu hồi.
    # Đây là phần "stateless" — không cần RAM, sống sót qua restart/redeploy
    # miễn là JWT_SECRET không đổi.
    payload = _decode_auth_token(raw)  # kiểm tra chữ ký/hạn/sổ đen
    if not payload:  # token không hợp lệ
        return None  # từ chối
    username = payload.get("u")  # lấy tên người dùng trong token
    if not username:  # thiếu tên
        return None  # từ chối
    # Bước 2: LUÔN đọc lại tài khoản thật từ DATABASE (không phải RAM/file) để kiểm tra
    # approved/active/hết hạn/khóa. Chỉ đọc đúng 1 dòng của người này cho nhanh.
    with _AUTH_LOCK:  # khóa khi đọc và có thể ghi
        account = _get_user(str(username))  # đọc 1 tài khoản từ database (lỗi DB -> 503, không phải 401)
        if not isinstance(account, dict):  # tài khoản không còn tồn tại (vd bị xóa)
            return _reject("account_not_found")  # chữ ký đúng nhưng dữ liệu tài khoản không còn
        status = _auth_status(account)  # tính trạng thái tài khoản
        if not status["approved"] or not status["active"]:  # chưa duyệt hoặc đã bị khóa/hết hạn
            return None  # từ chối
        # Chỉ cập nhật last_seen nhiều nhất 1 lần/phút, đủ cho chỉ báo online 5 phút.
        now = datetime.now(timezone.utc)  # giờ hiện tại
        last_seen = account.get("last_seen")  # lần hoạt động gần nhất đã lưu
        try:  # tính xem có cần cập nhật không
            last_dt = datetime.fromisoformat(str(last_seen).replace("Z", "+00:00")) if last_seen else None  # đổi chuỗi thành ngày giờ; chưa có thì None
            needs_update = last_dt is None or (now - last_dt).total_seconds() >= 60  # chưa từng ghi hoặc đã quá 60 giây thì cần cập nhật
        except (TypeError, ValueError):  # ngày sai định dạng
            needs_update = True  # cứ cập nhật lại cho đúng
        if needs_update:  # cần cập nhật last_seen
            account["last_seen"] = now.isoformat()  # ghi giờ hoạt động mới
            try:  # ghi last_seen hỏng không được làm hỏng request đọc
                _put_user(str(username), account)  # lưu 1 dòng xuống database
            except HTTPException:  # database chập chờn
                logger.warning("[AUTH] Không cập nhật được last_seen cho %s.", username)  # chỉ cảnh báo
        return str(username), account  # xác thực thành công

def _require_account(http_request: Request, consume_question: bool = False) -> tuple[str, dict[str, Any]]:  # "cổng kiểm soát" mỗi API gọi để bắt buộc đăng nhập; consume_question=True thì trừ 1 lượt chat
    header = http_request.headers.get("Authorization", "")  # lấy header Authorization từ request
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""  # nếu bắt đầu bằng "Bearer " thì cắt 7 ký tự đầu lấy token | Lý do: theo chuẩn HTTP Bearer, token gửi qua header an toàn hơn đưa lên URL (URL bị lưu vào log)
    auth = _authenticate_token(token)  # xác thực token
    if not auth:  # không hợp lệ
        raise HTTPException(status_code=401, detail="Cậu cần đăng nhập tài khoản trước nha.")  # 401 = chưa đăng nhập
    username, account = auth  # tách tên và tài khoản

    if consume_question:  # request này tính là 1 lượt chat
        with _AUTH_LOCK:  # khóa để 2 request cùng lúc không vượt giới hạn lượt | Lý do: đọc-kiểm tra-ghi phải nằm trong 1 khóa, nếu tách ra thì 2 request đồng thời có thể cùng qua kiểm tra
            account = _get_user(username)  # đọc lại tài khoản mới nhất từ database
            if not isinstance(account, dict):  # tài khoản vừa bị xóa
                raise HTTPException(status_code=401, detail="Cậu cần đăng nhập tài khoản trước nha.")  # coi như chưa đăng nhập
            status = _auth_status(account)  # tính trạng thái
            if not status["approved"]:  # chưa được duyệt
                raise HTTPException(status_code=403, detail="Tài khoản chưa được quản trị viên duyệt.")  # 403 = không có quyền
            if not status["active"]:  # bị khóa/hết hạn
                raise HTTPException(status_code=403, detail="Tài khoản đã hết hạn hoặc đang bị khóa.")  # báo lỗi
            limit = int(account.get("max_questions", 0) or 0)  # giới hạn lượt chat (0 = không giới hạn)
            used = int(account.get("questions_used", 0) or 0)  # số lượt đã dùng
            if limit > 0 and used >= limit:  # có giới hạn và đã dùng hết
                raise HTTPException(status_code=429, detail="Tài khoản đã dùng hết số lượt chat được cấp.")  # 429 = dùng quá hạn mức
            account["questions_used"] = used + 1  # trừ 1 lượt (tăng số đã dùng)
            account["last_seen"] = datetime.now(timezone.utc).isoformat()  # cập nhật lần hoạt động
            _put_user(username, account)  # lưu 1 dòng xuống database
    return username, account  # cho phép đi tiếp

def _is_admin_account(username: str, account: dict[str, Any] | None = None) -> bool:  # kiểm tra có phải admin không
    key = _normalize_username(username)  # chuẩn hóa tên
    if key == ADMIN_USERNAME:  # trùng tên admin cấu hình
        return True  # là admin
    if isinstance(account, dict) and str(account.get("role", "")).lower() == "admin":  # hoặc vai trò lưu trong tài khoản là admin
        return True  # là admin
    return False  # còn lại không phải admin

auth_db.init()  # tạo bảng / kiểm tra kết nối database bền vững
try:  # lỗi lúc khởi động không được làm sập server
    _migrate_legacy_accounts_once()  # nếu database còn trống thì nhập tài khoản cũ (accounts.json / backup Supabase cũ)
    _read_auth()  # đảm bảo tài khoản admin tồn tại trong database
except Exception:  # lỗi database
    logger.warning("[AUTH][BOOT] Chưa chuẩn bị được dữ liệu tài khoản (sẽ thử lại ở request sau).", exc_info=True)  # chỉ cảnh báo
logger.warning(  # in cấu hình độ bền để kiểm tra trong Logs của Render (không in khóa)
    "[AUTH][BOOT] jwt_secret_fixed=%s db_mode=%s db_persistent=%s",
    bool(JWT_SECRET), auth_db.MODE, auth_db.is_persistent(),
)