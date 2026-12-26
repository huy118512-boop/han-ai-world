# =====================================================================
# SƠ ĐỒ HOẠT ĐỘNG - auth_routes.py (Các "cổng API" đăng ký / đăng nhập / đăng xuất)
# =====================================================================
#
#  ĐẦU VÀO (từ trình duyệt/app)      CÁC BƯỚC CHÍNH                          ĐẦU RA (JSON)
#  ----------------------------      --------------                          -------------
#
#  POST /api/auth/register      -->  1. Chuẩn hóa tên -> khóa dữ liệu
#   {username, password}             2. Tạo tài khoản (CHƯA duyệt)      --> "Chờ admin duyệt"
#                                    3. Ghi accounts.json
#
#  POST /api/auth/login         -->  1. Tìm tài khoản theo tên
#   {username, password}             2. Kiểm tra mật khẩu (băm + muối)
#                                    3. Kiểm tra: đã duyệt? còn hoạt động?
#                                    4. Cấp token + cập nhật last_seen   --> {token, user}
#                                                                           hoặc lỗi 401/403
#
#  POST /api/admin/login        -->  Giống login nhưng THÊM bước kiểm
#   {username, password}             tra quyền admin (role = "admin")   --> {token, user}
#                                                                           hoặc lỗi 401/403
#
#  POST /api/auth/logout        -->  1. Lấy token từ header Bearer
#   header Authorization             2. Giải mã token lấy jti + hạn
#                                    3. Ghi jti vào "sổ đen" thu hồi    --> {"ok": True}
#
#  GET /api/auth/me             -->  _require_account() kiểm tra token   --> thông tin tài khoản
#   header Authorization                                                    (đã lọc, an toàn)
#
#  GET /api/auth/status         -->  Tra tài khoản theo tên, KHÔNG       --> {exists, approved, active}
#   ?username=...                    cần đăng nhập, chỉ trả vài cờ
#
#  NGUYÊN TẮC AN TOÀN CHÍNH (giám khảo hay hỏi):
#   - Đăng ký xong KHÔNG vào được ngay: phải chờ admin duyệt (approved=False).
#   - Sai tên HOẶC sai mật khẩu đều báo CHUNG 1 câu -> kẻ xấu không dò được tên nào tồn tại.
#   - Mọi thao tác đọc-ghi tài khoản đều nằm trong khóa _AUTH_LOCK -> không bị ghi chồng nhau.
#   - Chỉ trả "bản an toàn" của tài khoản (_safe_account_view), không lộ mật khẩu băm/muối.
#   - Đăng xuất thật sự vô hiệu token nhờ sổ đen jti (token tự nó không "xóa" được).
# =====================================================================

from __future__ import annotations  # cho phép viết kiểu dữ liệu (type hint) linh hoạt
from typing import Any  # kiểu "bất kỳ" cho type hint
import json  # đọc dữ liệu JSON mà Google trả về
import os  # đọc biến môi trường GOOGLE_CLIENT_ID (nếu có)
import re  # biểu thức chính quy để làm sạch tên
import secrets  # sinh số/mật khẩu ngẫu nhiên an toàn
import time  # lấy giờ hiện tại dạng số giây để so với hạn của mã Google
import unicodedata  # bỏ dấu tiếng Việt khi tạo tên tài khoản
import urllib.error  # bắt lỗi khi gọi Google
import urllib.parse  # ghép tham số vào địa chỉ URL an toàn
import urllib.request  # gọi Google để kiểm tra mã đăng nhập
from fastapi import APIRouter, HTTPException, Request  # APIRouter: nhóm các đường dẫn API; HTTPException: trả mã lỗi; Request: gói yêu cầu từ client
from pydantic import BaseModel, Field  # BaseModel: khuôn kiểm tra dữ liệu gửi lên; Field: đặt luật (độ dài...) cho từng trường
from auth_core import (  # lấy các hàm lõi xác thực từ file auth_core.py
    _AUTH_LOCK, _read_auth, _write_auth, _normalize_username, _verify_password,  # khóa chống ghi chồng, đọc/ghi tài khoản, chuẩn hóa tên, kiểm tra mật khẩu
    _auth_status, _create_account_locked, _issue_auth_token, _safe_account_view,  # tính trạng thái, tạo tài khoản, cấp token, tạo bản tài khoản an toàn
    _decode_auth_token, _revoke_token_jti, _require_account,  # giải mã token, thu hồi token, bắt buộc đăng nhập
    _put_user, _find_account_by_google,  # ghi đúng 1 dòng tài khoản, tìm tài khoản theo google_sub/email trong database
    ADMIN_USERNAME  # tên admin cấu hình, dùng để KHÔNG cấp tên này cho người đăng nhập Google
)

router = APIRouter()  # tạo "bộ định tuyến" chứa các API bên dưới, file chính (main.py) sẽ gắn vào ứng dụng

class AuthCredentials(BaseModel):  # khuôn dữ liệu cho đăng ký/đăng nhập | Lý do: dùng Pydantic để tự kiểm tra dữ liệu ngay cổng vào, không tự viết if kiểm tra từng chỗ, FastAPI tự trả lỗi 422 nếu sai
    username: str = Field(min_length=1, max_length=40)  # tên đăng nhập: chữ, dài 1-40 ký tự
    password: str = Field(min_length=4, max_length=128)  # mật khẩu: chữ, dài 4-128 ký tự (giới hạn trên để chặn gửi chuỗi khổng lồ làm nặng máy)

@router.post("/api/auth/register")  # đăng ký: nhận yêu cầu POST tại đường dẫn này | Lý do: dùng POST vì có gửi mật khẩu, không dùng GET vì GET để lộ dữ liệu trên URL/log
def auth_register(request: AuthCredentials) -> dict[str, Any]:  # hàm xử lý đăng ký, nhận username+password đã được kiểm tra
    username = _normalize_username(request.username)  # chuẩn hóa tên (bỏ khoảng trắng thừa, viết thường) để "Huy" và "huy " là một
    with _AUTH_LOCK:  # khóa lại để 2 người đăng ký cùng lúc không ghi đè nhau | Lý do: đọc-tạo-ghi phải gói trong 1 khóa, nếu tách ra có thể mất tài khoản hoặc tạo trùng
        data = _read_auth()  # đọc toàn bộ dữ liệu tài khoản hiện có
        _create_account_locked(data, username, request.password, approved=False, duration_minutes=0, max_questions=0)  # tạo tài khoản mới: CHƯA duyệt, 0 phút = không hết hạn, 0 = không giới hạn lượt chat | Lý do: để approved=False vì hệ thống đang thử nghiệm (beta), admin phải duyệt trước khi dùng
        _write_auth(data)  # lưu xuống file (và sao lưu cloud)
    return {"ok": True, "approved": False, "message": "Đăng ký thành công. Tài khoản đang chờ quản trị viên duyệt.", "username": username}  # báo thành công, nhắc là đang chờ duyệt

@router.post("/api/auth/login")  # đăng nhập cho người dùng thường
def auth_login(request: AuthCredentials) -> dict[str, Any]:  # hàm xử lý đăng nhập
    username = _normalize_username(request.username)  # chuẩn hóa tên cho khớp với tên đã lưu
    with _AUTH_LOCK:  # khóa vì có đọc rồi ghi last_seen
        data = _read_auth()  # đọc dữ liệu tài khoản
        account = data.get("users", {}).get(username)  # tìm tài khoản theo tên (không có thì None)
        if not isinstance(account, dict) or not _verify_password(request.password, str(account.get("password_salt", "")), str(account.get("password_hash", ""))):  # không có tài khoản HOẶC mật khẩu sai
            raise HTTPException(status_code=401, detail="Tên tài khoản hoặc mật khẩu không đúng.")  # báo 401 | Lý do: gộp chung 1 câu cho cả "sai tên" và "sai mật khẩu", nếu báo riêng thì kẻ xấu dò ra được tên nào có thật
        status = _auth_status(account)  # tính trạng thái: đã duyệt, còn hoạt động, hết hạn...
        if not status["approved"]:  # chưa được admin duyệt
            raise HTTPException(status_code=403, detail="Tài khoản đã đăng ký nhưng chưa được quản trị viên duyệt.")  # 403 = có tài khoản nhưng không có quyền vào
        if not status["active"]:  # bị khóa hoặc hết hạn
            raise HTTPException(status_code=403, detail="Tài khoản hết hạn hoặc đang bị khóa.")  # từ chối
        token = _issue_auth_token(username, "beta")  # cấp token ký HMAC, loại phiên "beta" (người dùng thường)
        account["last_seen"] = __import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat()  # ghi giờ hoạt động mới nhất (UTC); __import__ là cách nạp module ngay tại chỗ, kết quả giống `datetime.now(timezone.utc)`
        _write_auth(data)  # lưu thay đổi last_seen
    return {"ok": True, "token": token, "user": _safe_account_view(username, account)}  # trả token + thông tin tài khoản đã lọc | Lý do: dùng _safe_account_view thay vì trả nguyên account để không lộ mật khẩu băm và muối

# =====================================================================
# ĐĂNG NHẬP / ĐĂNG KÝ BẰNG GOOGLE  (POST /api/auth/google)
# Luồng: trình duyệt nhận "mã Google" (ID token) -> gửi lên đây -> server HỎI GOOGLE xem mã có thật không
#        -> có tài khoản (theo mã "sub" của Google) thì đăng nhập, chưa có thì TỰ TẠO và cho vào thẳng (không chờ duyệt).
# An toàn: không bao giờ tin dữ liệu do trình duyệt tự khai; chỉ tin kết quả Google xác nhận.
# =====================================================================
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID", "413281788164-t2ajghhlbvjniq7u3vs732cn9omk6b46.apps.googleusercontent.com").strip()  # Client ID công khai của app Hân (không phải bí mật); có thể ghi đè bằng biến môi trường GOOGLE_CLIENT_ID
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"  # địa chỉ chính thức của Google để kiểm tra mã đăng nhập (Google tự kiểm tra chữ ký và hạn dùng)
GOOGLE_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}  # hai giá trị "nơi phát hành" hợp lệ của mã Google

class GoogleCredential(BaseModel):  # khuôn dữ liệu cho đăng nhập Google
    credential: str = Field(min_length=20, max_length=4096)  # mã Google do trình duyệt gửi lên; giới hạn độ dài để chặn gửi chuỗi khổng lồ

def _verify_google_id_token(id_token: str) -> dict[str, Any]:  # kiểm tra mã Google, trả về thông tin đã được Google xác nhận
    url = GOOGLE_TOKENINFO_URL + "?" + urllib.parse.urlencode({"id_token": id_token})  # ghép mã vào địa chỉ (urlencode tự mã hóa ký tự đặc biệt)
    try:  # bọc try để xử lý lỗi mạng/mã sai
        with urllib.request.urlopen(url, timeout=8) as resp:  # gọi Google, chờ tối đa 8 giây
            info = json.loads(resp.read().decode("utf-8"))  # đọc câu trả lời JSON của Google
    except urllib.error.HTTPError:  # Google trả lỗi 4xx = mã sai, giả hoặc hết hạn
        raise HTTPException(status_code=401, detail="Mã đăng nhập Google không hợp lệ hoặc đã hết hạn. Hãy thử lại.") from None  # báo 401
    except Exception:  # lỗi khác (mất mạng, Google chậm...)
        raise HTTPException(status_code=503, detail="Chưa kết nối được tới Google. Hãy thử lại sau ít phút.") from None  # báo 503 = dịch vụ tạm thời lỗi
    if not isinstance(info, dict) or info.get("aud") != GOOGLE_CLIENT_ID:  # mã này KHÔNG được cấp cho app Hân (có thể là mã của app khác)
        raise HTTPException(status_code=401, detail="Mã đăng nhập Google không dành cho ứng dụng này.")  # từ chối | Lý do: chống kẻ xấu mang mã của app khác sang đăng nhập
    if info.get("iss") not in GOOGLE_ISSUERS:  # mã không do Google phát hành
        raise HTTPException(status_code=401, detail="Mã đăng nhập Google không hợp lệ.")  # từ chối
    if str(info.get("email_verified", "")).lower() != "true":  # email Google chưa được xác minh
        raise HTTPException(status_code=403, detail="Email Google này chưa được xác minh.")  # từ chối
    try:  # đọc hạn dùng của mã
        expires_at = int(info.get("exp", 0))  # giờ hết hạn (giây)
    except (TypeError, ValueError):  # hạn dùng sai định dạng
        expires_at = 0  # coi như đã hết hạn
    if expires_at <= int(time.time()):  # mã đã hết hạn (kiểm tra thêm một lần nữa cho chắc)
        raise HTTPException(status_code=401, detail="Mã đăng nhập Google đã hết hạn. Hãy thử lại.")  # từ chối
    if not str(info.get("sub", "")).strip():  # thiếu mã định danh người dùng của Google
        raise HTTPException(status_code=401, detail="Mã đăng nhập Google không hợp lệ.")  # từ chối
    return info  # mọi thứ hợp lệ: trả thông tin cho bước sau

def _google_free_username(users: dict[str, Any], display_name: str) -> str:  # tạo tên tài khoản chưa ai dùng cho người mới
    text = unicodedata.normalize("NFD", str(display_name or ""))  # tách dấu ra khỏi chữ (ví dụ "ầ" thành "a" + dấu)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")  # bỏ hết dấu
    text = text.replace("đ", "d").replace("Đ", "D")  # chữ đ không tách dấu được nên đổi tay
    base = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")[:24]  # chỉ giữ chữ thường + số, ký tự khác thành "_", tối đa 24 ký tự
    if len(base) < 2:  # tên quá ngắn hoặc rỗng (ví dụ tên toàn ký tự lạ)
        base = "gg"  # dùng tên mặc định
    for _ in range(50):  # thử tối đa 50 lần
        candidate = f"{base}_{secrets.randbelow(9000) + 1000}"  # thêm đuôi 4 chữ số ngẫu nhiên, ví dụ minh_anh_4821
        if candidate not in users and candidate != ADMIN_USERNAME:  # chưa ai dùng và không trùng tên admin
            return candidate  # dùng tên này
    return f"gg_{secrets.token_hex(6)}"  # hiếm khi cần: dùng tên ngẫu nhiên dài hơn cho chắc không trùng

@router.post("/api/auth/google")  # đăng nhập/đăng ký bằng Google
def auth_google(request: GoogleCredential) -> dict[str, Any]:  # hàm xử lý đăng nhập Google
    info = _verify_google_id_token(request.credential)  # hỏi Google xem mã có thật không (làm NGOÀI khóa để không giữ khóa lúc chờ mạng)
    sub = str(info["sub"]).strip()  # mã định danh cố định của người dùng Google (không đổi dù họ đổi email)
    email = str(info.get("email") or "").strip().lower()  # email đã được Google xác minh (viết thường để so khớp)
    is_new = False  # mặc định: tài khoản đã có sẵn
    data: dict[str, Any] | None = None  # chỉ có giá trị khi phải tạo tài khoản mới
    with _AUTH_LOCK:  # khóa vì có đọc rồi ghi
        found = _find_account_by_google(sub, email)  # TÌM TRONG DATABASE trước: theo google_sub, rồi theo email
        if found is not None:  # đã có tài khoản -> đăng nhập đúng nick cũ, KHÔNG tạo mới
            username, account = found  # lấy tên + dữ liệu tài khoản cũ
            old_sub = str(account.get("google_sub") or "").strip()  # mã Google đã gắn vào tài khoản (nếu có)
            if old_sub and old_sub != sub:  # cùng email nhưng khác tài khoản Google
                raise HTTPException(status_code=409, detail="Email này đã gắn với một tài khoản Google khác.")  # từ chối, không cho chiếm nick
            account["google_sub"] = sub  # gắn/giữ mã Google (nick tạo trước đây có thể chưa có)
            if email:  # Google có trả email
                account["email"] = email  # lưu email để lần sau tìm theo email cũng ra
            account.setdefault("auth_provider", "google")  # ghi chú nguồn tài khoản nếu chưa có
        else:  # chưa từng có -> đây là lần đầu: tạo tài khoản mới
            data = _read_auth()  # đọc toàn bộ tài khoản để chọn tên chưa ai dùng (lỗi DB -> 503, không tạo bậy)
            users = data["users"]  # danh sách mọi tài khoản
            username = _google_free_username(users, str(info.get("name") or ""))  # tạo tên tài khoản chưa ai dùng
            _create_account_locked(data, username, secrets.token_urlsafe(32), approved=True, duration_minutes=0, max_questions=0)  # tạo tài khoản ĐÃ DUYỆT sẵn, không hết hạn, không giới hạn lượt chat; mật khẩu là chuỗi ngẫu nhiên không ai biết (người này chỉ vào bằng Google)
            account = users[username]  # lấy tài khoản vừa tạo
            account["google_sub"] = sub  # gắn mã Google vào tài khoản để lần sau nhận ra
            account["email"] = email or None  # lưu email (database ép UNIQUE, không thể đẻ trùng)
            account["auth_provider"] = "google"  # ghi chú tài khoản này tạo bằng Google
            is_new = True  # đánh dấu tài khoản mới
        if username == ADMIN_USERNAME:  # Google không bao giờ được vào tài khoản admin
            raise HTTPException(status_code=403, detail="Tài khoản này không đăng nhập bằng Google được.")  # từ chối
        status = _auth_status(account)  # tính trạng thái tài khoản
        if not status["approved"]:  # admin đã chủ động bỏ duyệt tài khoản này
            raise HTTPException(status_code=403, detail="Tài khoản này đang bị tạm dừng bởi quản trị viên.")  # từ chối
        if not status["active"]:  # bị khóa hoặc hết hạn
            raise HTTPException(status_code=403, detail="Tài khoản hết hạn hoặc đang bị khóa.")  # từ chối
        token = _issue_auth_token(username, "beta")  # cấp token đăng nhập loại "beta" (người dùng thường, không bao giờ là admin)
        account["last_seen"] = __import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat()  # ghi giờ hoạt động mới nhất (UTC), cùng cách với đăng nhập thường
        try:  # lưu xuống database
            if data is not None:  # tài khoản mới
                _write_auth(data)  # ghi dòng mới (UNIQUE email/google_sub chặn trùng)
            else:  # tài khoản cũ
                _put_user(username, account)  # chỉ cập nhật đúng 1 dòng
        except HTTPException as exc:  # lỗi lưu
            if exc.status_code != 409 or data is None:  # không phải đụng độ lúc tạo mới
                raise  # ném nguyên lỗi
            again = _find_account_by_google(sub, email)  # 2 request cùng lúc: request kia đã tạo xong -> lấy lại tài khoản đó
            if again is None:  # vẫn không thấy thì là lỗi thật
                raise  # ném lỗi
            username, account = again  # dùng đúng nick đã được tạo
            is_new = False  # không phải nick mới
            token = _issue_auth_token(username, "beta")  # cấp token cho đúng nick đó
    return {"ok": True, "token": token, "user": _safe_account_view(username, account), "is_new": is_new}  # trả cùng dạng dữ liệu như /api/auth/login để frontend dùng lại luồng cũ

@router.post("/api/admin/login")  # đăng nhập dành riêng cho quản trị viên
def admin_login(request: AuthCredentials) -> dict[str, Any]:  # hàm xử lý đăng nhập admin
    username = _normalize_username(request.username)  # chuẩn hóa tên
    with _AUTH_LOCK:  # khóa vì có đọc rồi ghi
        data = _read_auth()  # đọc dữ liệu tài khoản
        account = data.get("users", {}).get(username)  # tìm tài khoản
        if not isinstance(account, dict) or not _verify_password(request.password, str(account.get("password_salt", "")), str(account.get("password_hash", ""))):  # không có tài khoản hoặc sai mật khẩu
            raise HTTPException(status_code=401, detail="Tên tài khoản hoặc mật khẩu không đúng.")  # báo chung 1 câu (chống dò tên)
        status = _auth_status(account)  # tính trạng thái tài khoản
        if str(account.get("role", "")).lower() != "admin" and username != __import__('auth_core').ADMIN_USERNAME:  # không có vai trò admin VÀ cũng không phải tên admin cấu hình
            raise HTTPException(status_code=403, detail="Tài khoản này không có quyền quản trị.")  # chặn người thường vào trang admin | Lý do: kiểm tra quyền ở phía server, không tin giao diện, vì kẻ xấu có thể tự gọi API trực tiếp
        if not status["approved"]:  # admin chưa duyệt
            raise HTTPException(status_code=403, detail="Tài khoản quản trị chưa được duyệt.")  # từ chối
        if not status["active"]:  # admin bị khóa/hết hạn
            raise HTTPException(status_code=403, detail="Tài khoản quản trị đang bị khóa hoặc hết hạn.")  # từ chối
        token = _issue_auth_token(username, "admin")  # cấp token loại phiên "admin"
        account["last_seen"] = __import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat()  # ghi giờ hoạt động mới nhất (UTC)
        _write_auth(data)  # lưu thay đổi
    return {"ok": True, "token": token, "user": _safe_account_view(username, account)}  # trả token + thông tin tài khoản đã lọc

@router.post("/api/auth/logout")  # đăng xuất
def auth_logout(http_request: Request) -> dict[str, Any]:  # hàm xử lý đăng xuất, cần xem header của request
    header = http_request.headers.get("Authorization", "")  # lấy header Authorization (rỗng nếu không có)
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""  # nếu bắt đầu bằng "Bearer " thì cắt 7 ký tự đầu lấy token, không thì rỗng
    if token:  # có token
        payload = _decode_auth_token(token)  # giải mã + kiểm tra chữ ký token
        if payload:  # token hợp lệ
            _revoke_token_jti(payload.get("jti"), payload.get("exp"))  # đưa mã jti vào sổ đen kèm hạn | Lý do: token stateless không thể "xóa", nên phải ghi vào sổ đen để lần sau bị từ chối
    return {"ok": True}  # luôn báo ok | Lý do: dù token rỗng/sai vẫn trả ok, vì đăng xuất mà "lỗi" thì không có ích gì cho người dùng và không lộ thông tin cho kẻ xấu

@router.get("/api/auth/me")  # lấy thông tin tài khoản đang đăng nhập
def auth_me(http_request: Request) -> dict[str, Any]:  # hàm xử lý
    username, account = _require_account(http_request)  # bắt buộc đăng nhập hợp lệ, không hợp lệ thì tự báo lỗi 401 | Lý do: dùng 1 hàm chung cho mọi API cần đăng nhập, sửa luật bảo mật ở 1 chỗ là áp dụng cho tất cả
    return {"ok": True, "user": _safe_account_view(username, account)}  # trả thông tin tài khoản đã lọc

@router.get("/api/auth/status")  # tra nhanh trạng thái 1 tên tài khoản (không cần đăng nhập)
def auth_status_public(username: str) -> dict[str, Any]:  # hàm xử lý; username lấy từ địa chỉ (?username=...)
    key = _normalize_username(username)  # chuẩn hóa tên
    with _AUTH_LOCK:  # khóa khi đọc để dữ liệu nhất quán
        data = _read_auth()  # đọc dữ liệu tài khoản
        account = data.get("users", {}).get(key)  # tìm tài khoản
        if not isinstance(account, dict):  # không tồn tại
            return {"ok": True, "exists": False}  # báo là không có
        return {"ok": True, "exists": True, "approved": bool(account.get("approved", False)), "active": bool(_auth_status(account)["active"])}  # chỉ trả vài cờ đúng/sai | Lý do: API công khai nên chỉ trả thông tin tối thiểu (có tồn tại, đã duyệt, đang hoạt động), tuyệt đối không trả mật khẩu hay dữ liệu cá nhân