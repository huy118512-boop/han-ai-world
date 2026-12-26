# -*- coding: utf-8 -*-
"""
goi_cuoc_pro.py — Hệ thống gói Free/Pro (10.000đ/tháng) cho Trương Gia Hân.

SƠ ĐỒ:
  Trình duyệt --POST /api/chat(/stream)--> ChatQuotaMiddleware
        |  (đọc Bearer token -> user_id -> get_user_subscription -> kiểm tra/cộng daily_used)
        |-- hết lượt  --> HTTP 402 {"detail": "...", "code": "QUOTA_EXCEEDED"}
        '-- còn lượt  --> chuyển tiếp vào route chat cũ (không đụng code route)

  Người dùng: GET /api/subscription/status , POST /api/orders/create
  Admin     : GET /api/admin/orders       , POST /api/admin/orders/{order_code}/approve

Dữ liệu nằm ở 2 bảng Supabase: `subscriptions` và `orders` (xem supabase_goi_cuoc.sql).
Truy cập qua PostgREST (REST của Supabase) bằng urllib chuẩn, KHÔNG đụng cloud_sync.py.
"""
from __future__ import annotations  # Hoãn đánh giá type annotation cho gọn và tương thích Python cũ.

import asyncio  # Chạy hàm chặn (urllib) trong thread để không làm đứng event loop.
import inspect  # Kiểm tra kết quả có phải awaitable không khi gọi hàm xác thực của dự án.
import json  # Đọc/ghi JSON khi nói chuyện với Supabase.
import logging  # Ghi log lỗi/cảnh báo của hệ thống gói cước.
import os  # Đọc biến môi trường (SUPABASE_URL, ADMIN_EMAILS...).
import re  # Biểu thức chính quy: chuẩn hóa tên, kiểm tra mã đơn, đọc thời gian.
import secrets  # Sinh số ngẫu nhiên an toàn cho mã đơn.
import urllib.error  # Bắt lỗi HTTP khi gọi Supabase.
import urllib.request  # Gửi request HTTP tới Supabase.
from datetime import datetime, timedelta, timezone  # Tính ngày giờ, hạn Pro, ngày reset lượt chat.
from urllib.parse import quote  # Mã hóa giá trị trên URL (user_id, order_code...).

from fastapi import APIRouter, HTTPException, Request  # Router, lỗi HTTP và Request của FastAPI.
from fastapi.responses import JSONResponse  # Trả JSON kèm mã trạng thái tùy ý (402...).

logger = logging.getLogger("goi_cuoc_pro")  # Logger riêng để dễ lọc log gói cước.

# ===================== HẰNG SỐ CẤU HÌNH =====================
FREE_DAILY_LIMIT = 20  # Gói Free: tối đa 20 tin chat mỗi ngày.
PRO_DAILY_LIMIT = 100  # Gói Pro: tối đa 100 tin chat mỗi ngày.
PRO_PRICE_VND = 10000  # Giá gói Pro: 10.000đ cho mỗi tháng.
PRO_DAYS = 30  # Mỗi lần duyệt đơn cộng thêm 30 ngày.
MAX_PENDING_ORDERS = 5  # Mỗi người tối đa 5 đơn đang chờ, chống spam tạo đơn.
SUPABASE_TIMEOUT = 8  # Giây chờ tối đa mỗi request Supabase.
QUOTA_MESSAGE = "Hôm nay Hân đã hết lượt miễn phí rồi, ủng hộ Hân 10k/tháng để mở khóa 100 tin/ngày nhé!"  # Câu báo hết lượt đúng theo yêu cầu.
CHAT_PATHS = {"/api/chat", "/api/chat/stream"}  # Hai đường dẫn chat được tính lượt.
TZ_VN = timezone(timedelta(hours=7))  # Múi giờ Việt Nam: "ngày mới" bắt đầu lúc 0h giờ VN.
_MA_DON_HOP_LE = re.compile(r"^[A-Za-z0-9_-]{3,40}$")  # Mã đơn chỉ gồm chữ, số, gạch; chặn ký tự lạ trên URL.

_HAM_XAC_THUC: list = []  # Danh sách hàm xác thực token của dự án (do main.py truyền vào).


class LoiSupabase(Exception):  # Lỗi riêng khi gọi Supabase thất bại.
    def __init__(self, thong_bao: str, ma: int = 0):  # Nhận nội dung lỗi và mã HTTP (0 nếu lỗi mạng/cấu hình).
        super().__init__(thong_bao)  # Gọi hàm khởi tạo của Exception.
        self.ma = ma  # Lưu mã HTTP để nơi gọi phân biệt (ví dụ 409 trùng khóa).


# ===================== LỚP GỌI SUPABASE (PostgREST) =====================
def _cau_hinh() -> tuple[str, str]:  # Đọc URL và khóa Supabase từ biến môi trường.
    url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")  # Địa chỉ project Supabase, bỏ dấu "/" cuối.
    khoa = ""  # Khóa service-role (bỏ qua RLS) dùng ở backend.
    for ten in ("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_KEY", "SUPABASE_KEY"):  # Thử lần lượt các tên biến phổ biến.
        khoa = (os.getenv(ten) or "").strip()  # Đọc giá trị biến.
        if khoa:  # Có khóa thì dừng tìm.
            break  # Thoát vòng lặp.
    if not url or not khoa:  # Thiếu cấu hình thì không thể gọi Supabase.
        raise LoiSupabase("Chưa cấu hình SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY")  # Báo lỗi rõ để dễ sửa .env.
    return url, khoa  # Trả cặp (url, khóa).


def _sb(method: str, bang: str, params: dict | None = None, body=None, prefer: str | None = None):  # Hàm gọi REST chung cho mọi bảng.
    url_goc, khoa = _cau_hinh()  # Lấy cấu hình Supabase.
    url = f"{url_goc}/rest/v1/{bang}"  # Ghép đường dẫn REST tới bảng.
    if params:  # Có tham số lọc/sắp xếp thì nối vào query string.
        url += "?" + "&".join(f"{k}={quote(str(v), safe='')}" for k, v in params.items())  # Mã hóa từng giá trị để an toàn.
    du_lieu = json.dumps(body).encode("utf-8") if body is not None else None  # Đổi body Python thành JSON bytes.
    tieu_de = {"apikey": khoa, "Authorization": f"Bearer {khoa}", "Content-Type": "application/json"}  # Header xác thực Supabase.
    if prefer:  # Có yêu cầu Prefer (return=representation...) thì thêm header.
        tieu_de["Prefer"] = prefer  # Gắn header Prefer.
    yeu_cau = urllib.request.Request(url, data=du_lieu, headers=tieu_de, method=method)  # Tạo request HTTP.
    try:  # Gửi request và đọc kết quả.
        with urllib.request.urlopen(yeu_cau, timeout=SUPABASE_TIMEOUT) as ph:  # Mở kết nối có giới hạn thời gian.
            tho = ph.read()  # Đọc toàn bộ nội dung phản hồi.
    except urllib.error.HTTPError as e:  # Supabase trả mã lỗi HTTP.
        noi_dung = e.read().decode("utf-8", "replace")[:300] if hasattr(e, "read") else ""  # Lấy tối đa 300 ký tự nội dung lỗi.
        raise LoiSupabase(f"Supabase {method} {bang} -> HTTP {e.code}: {noi_dung}", e.code) from e  # Đổi sang lỗi riêng kèm mã.
    except Exception as e:  # Lỗi mạng, timeout...
        raise LoiSupabase(f"Supabase {method} {bang} lỗi mạng: {e}") from e  # Đổi sang lỗi riêng.
    return json.loads(tho.decode("utf-8")) if tho else None  # Phản hồi rỗng thì trả None, ngược lại parse JSON.


def _eq(gia_tri) -> str:  # Tạo giá trị lọc dạng eq.<giá trị> của PostgREST.
    return f"eq.{gia_tri}"  # Việc mã hóa URL do _sb đảm nhiệm.


# ===================== TIỆN ÍCH THỜI GIAN / TÀI KHOẢN =====================
def _parse_time(gia_tri) -> datetime | None:  # Đọc chuỗi thời gian ISO của Supabase thành datetime có múi giờ.
    if not gia_tri:  # Rỗng/None thì không có thời gian.
        return None  # Trả None.
    s = str(gia_tri).strip().replace("Z", "+00:00").replace(" ", "T", 1)  # Chuẩn hóa "Z" và dấu cách thành dạng ISO.
    s = re.sub(r"\.(\d+)", lambda m: "." + (m.group(1) + "000000")[:6], s, count=1)  # Ép phần giây lẻ về đúng 6 chữ số cho Python cũ.
    try:  # Thử parse.
        d = datetime.fromisoformat(s)  # Parse chuỗi ISO.
    except ValueError:  # Chuỗi lạ.
        return None  # Coi như không đọc được.
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)  # Không có múi giờ thì coi là UTC.


def _chuan_hoa_user_id(ten) -> str:  # Chuẩn hóa tên tài khoản giống frontend: trim, hạ chữ thường, gộp khoảng trắng.
    return re.sub(r"\s+", " ", str(ten or "").strip().lower())  # Trả chuỗi đã chuẩn hóa.


def _admin_emails() -> set[str]:  # Đọc danh sách email admin từ ADMIN_EMAILS.
    tho = os.getenv("ADMIN_EMAILS") or ""  # Chuỗi thô trong biến môi trường.
    return {e.strip().lower() for e in re.split(r"[,;\s]+", tho) if e.strip()}  # Tách theo dấu phẩy/chấm phẩy/khoảng trắng.


def _la_admin(email: str) -> bool:  # Kiểm tra email có nằm trong ADMIN_EMAILS không.
    return bool(email) and email.strip().lower() in _admin_emails()  # Email rỗng thì chắc chắn không phải admin.


def _rut_tai_khoan(doi_tuong) -> dict | None:  # Chuẩn hóa kết quả của hàm xác thực thành {"user_id","email"}.
    if isinstance(doi_tuong, (tuple, list)):  # Một số hàm trả (tài khoản, thông tin phụ).
        doi_tuong = next((x for x in doi_tuong if isinstance(x, (dict, str))), None)  # Lấy phần tử dict/str đầu tiên.
    if isinstance(doi_tuong, str):  # Hàm chỉ trả về tên tài khoản.
        ten, email = doi_tuong, ""  # Không có email.
    elif isinstance(doi_tuong, dict):  # Hàm trả về dict tài khoản.
        goc = doi_tuong.get("user") if isinstance(doi_tuong.get("user"), dict) else doi_tuong  # Có thể lồng trong khóa "user".
        ten = goc.get("username") or goc.get("user_id") or goc.get("name") or goc.get("id") or ""  # Tên tài khoản.
        email = goc.get("email") or goc.get("mail") or goc.get("google_email") or ""  # Email nếu có.
    else:  # Kiểu không hiểu được.
        return None  # Không xác định được tài khoản.
    user_id = _chuan_hoa_user_id(ten)  # Chuẩn hóa tên làm user_id.
    if not user_id:  # Không có tên thì bỏ.
        return None  # Không xác định được tài khoản.
    if not email and "@" in user_id:  # Tài khoản đặt tên bằng email thì dùng luôn làm email.
        email = user_id  # Gán email từ tên.
    return {"user_id": user_id, "email": str(email).strip().lower()}  # Kết quả chuẩn.


async def _tim_tai_khoan(authorization: str) -> dict | None:  # Từ header Authorization tìm tài khoản qua hàm xác thực của dự án.
    auth = (authorization or "").strip()  # Header thô.
    token = auth[7:].strip() if auth[:7].lower() == "bearer " else ""  # Lấy phần token sau "Bearer ".
    if not token:  # Không có token = chưa đăng nhập.
        return None  # Để route chat cũ tự xử lý 401.
    for ham in _HAM_XAC_THUC:  # Thử từng hàm xác thực được đăng ký.
        for doi_so in (token, auth):  # Hàm có thể nhận token trần hoặc cả header.
            try:  # Gọi hàm xác thực.
                kq = ham(doi_so)  # Gọi hàm (đồng bộ hoặc bất đồng bộ).
                if inspect.isawaitable(kq):  # Hàm bất đồng bộ thì chờ kết quả.
                    kq = await kq  # Chờ kết quả.
            except Exception:  # Token sai, hết hạn, sai kiểu tham số...
                continue  # Thử tổ hợp tiếp theo.
            tk = _rut_tai_khoan(kq)  # Chuẩn hóa kết quả.
            if tk:  # Có tài khoản hợp lệ.
                return tk  # Trả luôn.
    return None  # Không hàm nào nhận ra token.


# ===================== LOGIC GÓI CƯỚC =====================
def _doc_dong_subscription(user_id: str) -> dict | None:  # Đọc 1 dòng subscriptions theo user_id.
    rows = _sb("GET", "subscriptions", {"user_id": _eq(user_id), "select": "*", "limit": 1})  # Truy vấn bảng.
    return rows[0] if rows else None  # Có dòng thì trả dòng đầu, không thì None.


def get_user_subscription(user_id: str) -> dict:  # Hàm chính: lấy gói của user, tự tạo/hạ gói/reset lượt khi cần.
    bay_gio = datetime.now(timezone.utc)  # Thời điểm hiện tại (UTC) để so hạn Pro.
    hom_nay = datetime.now(TZ_VN).date().isoformat()  # Ngày hiện tại theo giờ Việt Nam, dạng YYYY-MM-DD.
    dong = _doc_dong_subscription(user_id)  # Đọc dòng hiện có.
    if dong is None:  # Chưa có dòng thì tự tạo gói free.
        _sb("POST", "subscriptions", {"on_conflict": "user_id"},  # Upsert theo user_id để 2 request song song không lỗi.
            {"user_id": user_id, "plan": "free", "daily_used": 0, "last_reset_date": hom_nay},  # Dòng mặc định: free, 0 lượt, hôm nay.
            "resolution=ignore-duplicates,return=minimal")  # Trùng thì bỏ qua, không cần trả dữ liệu.
        dong = _doc_dong_subscription(user_id)  # Đọc lại dòng vừa tạo (hoặc dòng do request khác tạo).
        if dong is None:  # Vẫn không có thì có sự cố.
            raise LoiSupabase("Không tạo được dòng subscriptions")  # Báo lỗi.
    thay_doi: dict = {}  # Gom các cột cần cập nhật để gửi 1 lần.
    if dong.get("plan") == "pro":  # Đang là Pro thì kiểm tra hạn.
        han = _parse_time(dong.get("pro_expires_at"))  # Đọc hạn Pro.
        if han is not None and han <= bay_gio:  # Có hạn và đã quá hạn.
            thay_doi["plan"] = "free"  # Hạ về free.
    if str(dong.get("last_reset_date") or "")[:10] < hom_nay:  # Ngày reset cũ hơn hôm nay (hoặc chưa có).
        thay_doi["daily_used"] = 0  # Reset lượt đã dùng.
        thay_doi["last_reset_date"] = hom_nay  # Ghi nhận đã reset hôm nay.
    if thay_doi:  # Có gì thay đổi thì ghi xuống DB.
        _sb("PATCH", "subscriptions", {"user_id": _eq(user_id)}, thay_doi, "return=minimal")  # Cập nhật dòng.
        dong.update(thay_doi)  # Cập nhật luôn bản đang giữ trong bộ nhớ.
    plan = "pro" if dong.get("plan") == "pro" else "free"  # Chỉ có 2 giá trị hợp lệ.
    return {  # Trả dữ liệu đã chuẩn hóa cho nơi gọi.
        "user_id": user_id,  # Mã người dùng.
        "plan": plan,  # Tên gói hiện tại.
        "is_pro": plan == "pro",  # Cờ Pro.
        "pro_expires_at": dong.get("pro_expires_at"),  # Hạn Pro (có thể None).
        "daily_used": int(dong.get("daily_used") or 0),  # Số tin đã dùng hôm nay.
        "daily_limit": PRO_DAILY_LIMIT if plan == "pro" else FREE_DAILY_LIMIT,  # Hạn mức theo gói.
        "last_reset_date": hom_nay,  # Ngày áp dụng cho daily_used.
    }  # Kết thúc dict.


def consume_chat_quota(user_id: str) -> tuple[bool, dict]:  # Kiểm tra và cộng 1 lượt chat; trả (được phép?, thông tin gói).
    sub = get_user_subscription(user_id)  # Lấy gói mới nhất (đã reset/hạ gói nếu cần).
    for _ in range(4):  # Thử tối đa 4 lần nếu có request song song cùng user.
        if sub["daily_used"] >= sub["daily_limit"]:  # Đã hết lượt.
            return False, sub  # Từ chối.
        cu = sub["daily_used"]  # Giá trị đang đọc được.
        rows = _sb("PATCH", "subscriptions",  # Cộng lượt có điều kiện (khóa lạc quan).
                   {"user_id": _eq(user_id), "daily_used": _eq(cu), "last_reset_date": _eq(sub["last_reset_date"])},  # Chỉ ghi nếu chưa ai đổi.
                   {"daily_used": cu + 1}, "return=representation")  # Tăng đúng 1 và lấy dòng đã ghi.
        if rows:  # Ghi thành công.
            sub["daily_used"] = cu + 1  # Cập nhật bản trong bộ nhớ.
            return True, sub  # Cho phép chat.
        sub = get_user_subscription(user_id)  # Có người ghi trước: đọc lại rồi thử tiếp.
    logger.warning("consume_chat_quota: tranh chấp liên tục với user %s, cho qua", user_id)  # Hiếm khi xảy ra; ghi log.
    return True, sub  # Quá nhiều tranh chấp thì cho qua để không chặn nhầm người dùng.


# ===================== MIDDLEWARE KIỂM TRA LƯỢT CHAT =====================
class ChatQuotaMiddleware:  # Middleware ASGI thuần: không đọc body nên không ảnh hưởng stream.
    def __init__(self, app):  # Nhận ứng dụng bên trong.
        self.app = app  # Lưu lại để chuyển tiếp request.

    async def __call__(self, scope, receive, send):  # Điểm vào của mọi request.
        if scope.get("type") != "http" or scope.get("method") != "POST" or str(scope.get("path", "")).rstrip("/") not in CHAT_PATHS:  # Chỉ quan tâm POST vào route chat.
            await self.app(scope, receive, send)  # Request khác: đi thẳng.
            return  # Kết thúc.
        cho_phep, sub = True, None  # Mặc định cho qua (mở cửa khi có sự cố hệ thống gói).
        try:  # Mọi lỗi của hệ thống gói không được làm sập chat.
            auth = Request(scope).headers.get("authorization", "")  # Đọc header Authorization.
            tk = await _tim_tai_khoan(auth)  # Tìm tài khoản.
            if tk:  # Có tài khoản hợp lệ mới tính lượt.
                cho_phep, sub = await asyncio.to_thread(consume_chat_quota, tk["user_id"])  # Kiểm tra và cộng lượt trong thread.
        except Exception as e:  # Supabase lỗi, chưa cấu hình...
            logger.warning("ChatQuotaMiddleware bỏ qua kiểm tra lượt: %s", e)  # Ghi log cảnh báo.
            cho_phep = True  # Cho phép chat bình thường.
        if not cho_phep:  # Hết lượt hôm nay.
            phan_hoi = JSONResponse({"detail": QUOTA_MESSAGE, "code": "QUOTA_EXCEEDED"}, status_code=402)  # Trả 402 đúng định dạng yêu cầu.
            await phan_hoi(scope, receive, send)  # Gửi phản hồi, không gọi AI.
            return  # Kết thúc.
        await self.app(scope, receive, send)  # Còn lượt: chuyển vào route chat cũ.


# ===================== API NGƯỜI DÙNG + ADMIN =====================
router = APIRouter()  # Router chứa 4 endpoint của gói cước.


async def _bat_buoc_tai_khoan(request: Request) -> dict:  # Bắt buộc đăng nhập, trả {"user_id","email"}.
    tk = await _tim_tai_khoan(request.headers.get("authorization", ""))  # Xác thực qua token.
    if not tk:  # Không hợp lệ.
        raise HTTPException(status_code=401, detail="Cậu cần đăng nhập trước nha")  # Báo 401.
    return tk  # Trả tài khoản.


async def _bat_buoc_admin(request: Request) -> dict:  # Bắt buộc là admin, ngược lại 403.
    tk = await _bat_buoc_tai_khoan(request)  # Phải đăng nhập trước.
    if not _la_admin(tk["email"]):  # Email không nằm trong ADMIN_EMAILS.
        raise HTTPException(status_code=403, detail="Chỉ Admin mới dùng được chức năng này")  # Báo 403.
    return tk  # Trả tài khoản admin.


async def _chay_db(ham, *args):  # Chạy hàm DB trong thread và đổi lỗi Supabase thành HTTP 503.
    try:  # Bắt lỗi DB.
        return await asyncio.to_thread(ham, *args)  # Chạy ngoài event loop.
    except LoiSupabase as e:  # Lỗi Supabase.
        logger.error("Lỗi gói cước: %s", e)  # Ghi log chi tiết cho dev.
        raise HTTPException(status_code=503, detail="Hệ thống gói cước đang bận, thử lại sau ít phút nhé") from e  # Báo gọn cho người dùng.


@router.get("/api/subscription/status")  # Endpoint trạng thái gói của người dùng hiện tại.
async def subscription_status(request: Request):  # Hàm xử lý.
    tk = await _bat_buoc_tai_khoan(request)  # Cần đăng nhập.
    sub = await _chay_db(get_user_subscription, tk["user_id"])  # Lấy gói (tự tạo/hạ gói/reset).
    return {  # Trả đúng 6 trường theo yêu cầu.
        "plan": sub["plan"],  # "free" hoặc "pro".
        "is_pro": sub["is_pro"],  # True nếu đang Pro.
        "pro_expires_at": sub["pro_expires_at"],  # Hạn Pro.
        "daily_used": sub["daily_used"],  # Số tin đã dùng hôm nay.
        "daily_limit": sub["daily_limit"],  # Hạn mức theo gói.
        "is_admin": _la_admin(tk["email"]),  # Admin nếu email nằm trong ADMIN_EMAILS.
    }  # Kết thúc dict.


def _tao_don_dong_bo(user_id: str) -> dict:  # Tạo đơn mới trong bảng orders (chạy trong thread).
    cho = _sb("GET", "orders", {"user_id": _eq(user_id), "status": _eq("pending"), "select": "order_code", "limit": MAX_PENDING_ORDERS + 1})  # Đếm đơn đang chờ của user.
    if len(cho or []) >= MAX_PENDING_ORDERS:  # Quá nhiều đơn chờ.
        raise HTTPException(status_code=429, detail="Cậu đang có nhiều đơn chờ duyệt rồi, đợi Admin duyệt trước nhé")  # Chặn spam.
    for _ in range(6):  # Thử vài lần nếu mã đơn bị trùng.
        ma = "HANAI" + f"{secrets.randbelow(100000):05d}"  # HANAI + 5 chữ số ngẫu nhiên.
        try:  # Thử chèn đơn.
            _sb("POST", "orders", None,  # Thêm 1 dòng vào bảng orders.
                {"order_code": ma, "user_id": user_id, "amount": PRO_PRICE_VND, "status": "pending"},  # Đơn 10.000đ, đang chờ.
                "return=minimal")  # Không cần trả dữ liệu.
            return {"order_code": ma, "amount": PRO_PRICE_VND}  # Trả mã đơn và số tiền.
        except LoiSupabase as e:  # Chèn lỗi.
            if e.ma == 409:  # Trùng order_code (unique) thì sinh mã khác.
                continue  # Thử lại.
            raise  # Lỗi khác thì báo ra ngoài.
    raise LoiSupabase("Không sinh được order_code duy nhất")  # Hết số lần thử.


@router.post("/api/orders/create")  # Endpoint tạo đơn thanh toán Pro.
async def orders_create(request: Request):  # Hàm xử lý.
    tk = await _bat_buoc_tai_khoan(request)  # Cần đăng nhập.
    return await _chay_db(_tao_don_dong_bo, tk["user_id"])  # Tạo đơn và trả {order_code, amount}.


def _lay_don_cho_duyet(gioi_han: int = 100) -> list:  # Lấy các đơn pending mới nhất.
    return _sb("GET", "orders", {"status": _eq("pending"), "select": "order_code,user_id,amount,status,created_at", "order": "created_at.desc", "limit": gioi_han}) or []  # Mới nhất lên đầu.


@router.get("/api/admin/orders")  # Endpoint admin xem đơn chờ duyệt.
async def admin_orders(request: Request):  # Hàm xử lý.
    await _bat_buoc_admin(request)  # Chỉ admin (không phải thì 403).
    don = await _chay_db(_lay_don_cho_duyet)  # Đọc danh sách đơn pending.
    return {"orders": don}  # Frontend đọc khóa "orders".


def _duyet_don_dong_bo(ma_don: str) -> dict:  # Duyệt đơn và cộng 30 ngày Pro (chạy trong thread).
    bay_gio = datetime.now(timezone.utc)  # Thời điểm duyệt.
    da_nhan = _sb("PATCH", "orders", {"order_code": _eq(ma_don), "status": _eq("pending")},  # Chỉ đổi nếu đơn còn pending (chống duyệt 2 lần).
                  {"status": "approved", "approved_at": bay_gio.isoformat()}, "return=representation")  # Đặt approved + approved_at = bây giờ.
    if not da_nhan:  # Không đơn nào được cập nhật.
        ton_tai = _sb("GET", "orders", {"order_code": _eq(ma_don), "select": "status", "limit": 1})  # Kiểm tra đơn có tồn tại không.
        if not ton_tai:  # Không có đơn này.
            raise HTTPException(status_code=404, detail="Không tìm thấy đơn này")  # Báo 404.
        raise HTTPException(status_code=409, detail="Đơn này đã được xử lý rồi")  # Có nhưng không còn pending.
    user_id = da_nhan[0].get("user_id") or ""  # Lấy chủ đơn.
    try:  # Cập nhật gói; lỗi thì hoàn tác đơn.
        sub = get_user_subscription(user_id)  # Lấy gói (tự tạo nếu chưa có, tự hạ nếu hết hạn).
        han_cu = _parse_time(sub["pro_expires_at"]) if sub["is_pro"] else None  # Hạn hiện tại nếu còn Pro.
        goc = han_cu if (han_cu is not None and han_cu > bay_gio) else bay_gio  # Còn hạn thì cộng nối tiếp, không thì tính từ bây giờ.
        han_moi = goc + timedelta(days=PRO_DAYS)  # Cộng thêm 30 ngày.
        _sb("PATCH", "subscriptions", {"user_id": _eq(user_id)},  # Cập nhật gói của user.
            {"plan": "pro", "pro_expires_at": han_moi.isoformat()}, "return=minimal")  # Đặt Pro và hạn mới.
    except Exception:  # Cập nhật gói thất bại.
        try:  # Cố trả đơn về pending để Admin duyệt lại được.
            _sb("PATCH", "orders", {"order_code": _eq(ma_don)}, {"status": "pending", "approved_at": None}, "return=minimal")  # Hoàn tác.
        except Exception:  # Hoàn tác cũng lỗi.
            logger.error("Không hoàn tác được đơn %s sau khi lỗi cập nhật gói", ma_don)  # Ghi log để xử lý tay.
        raise  # Ném lỗi gốc ra ngoài.
    return {"ok": True, "order_code": ma_don, "user_id": user_id, "plan": "pro", "pro_expires_at": han_moi.isoformat()}  # Kết quả thành công.


@router.post("/api/admin/orders/{order_code}/approve")  # Endpoint admin duyệt đơn.
async def admin_approve(order_code: str, request: Request):  # Hàm xử lý.
    await _bat_buoc_admin(request)  # Chỉ admin (không phải thì 403).
    if not _MA_DON_HOP_LE.match(order_code or ""):  # Mã đơn sai định dạng.
        raise HTTPException(status_code=400, detail="Mã đơn không hợp lệ")  # Báo 400.
    return await _chay_db(_duyet_don_dong_bo, order_code)  # Duyệt đơn và trả kết quả.


# ===================== HÀM CÀI ĐẶT (main.py GỌI 1 LẦN) =====================
def cai_dat_goi_pro(app, ham_xac_thuc=()) -> None:  # Gắn router và middleware vào app.
    global _HAM_XAC_THUC  # Ghi vào biến toàn cục của module.
    _HAM_XAC_THUC = [f for f in ham_xac_thuc if callable(f)]  # Lưu các hàm xác thực hợp lệ.
    app.include_router(router)  # Đăng ký 4 endpoint gói cước.
    app.add_middleware(ChatQuotaMiddleware)  # Đăng ký middleware kiểm tra lượt chat.
    logger.info("Đã cài hệ thống gói Free/Pro (Free %d, Pro %d tin/ngày)", FREE_DAILY_LIMIT, PRO_DAILY_LIMIT)  # Báo đã cài xong.
