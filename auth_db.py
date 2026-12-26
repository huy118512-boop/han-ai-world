# =====================================================================
# SƠ ĐỒ HOẠT ĐỘNG - auth_db.py (Kho lưu trữ BỀN VỮNG cho tài khoản của Hân AI)
# =====================================================================
#
#  ĐẦU VÀO (biến môi trường)           CHỌN KHO LƯU TRỮ                 ĐẦU RA
#  -------------------------           ----------------                 ------
#  DATABASE_URL            ------>  1. Postgres (Supabase) qua psycopg  --> bảng users,
#  SUPABASE_URL + SERVICE_ROLE ->   2. Supabase REST (PostgREST)            revoked_tokens,
#  (không có gì, chạy local) --->   3. File JSON (CHỈ để dev trên máy)      user_data
#  (không có gì, chạy trên Render)  --> DỪNG NGAY (RuntimeError)
#
#  NGUYÊN TẮC:
#   - Tài khoản KHÔNG BAO GIỜ nằm trên ổ đĩa/RAM của Render: redeploy là mất sạch.
#   - email và google_sub có ràng buộc UNIQUE ở tầng database -> không thể đẻ trùng nick.
#   - Lỗi database -> ném lỗi lên (fail-closed), không trả "danh sách rỗng".
# =====================================================================

from __future__ import annotations  # cho phép viết type hint linh hoạt

import json  # đọc/ghi JSON
import logging  # ghi nhật ký
import os  # đọc biến môi trường
import threading  # khóa cho kho file khi chạy local
import time  # lấy giờ hiện tại dạng số giây
import urllib.error  # bắt lỗi HTTP khi gọi Supabase REST
import urllib.parse  # mã hóa tham số trên URL
import urllib.request  # gọi Supabase REST bằng thư viện chuẩn
from datetime import datetime, timezone  # lấy giờ UTC để ghi updated_at
from pathlib import Path  # đường dẫn cho kho file dev
from typing import Any  # kiểu "bất kỳ" cho type hint

logger = logging.getLogger("gia_han.auth_db")  # bộ ghi log riêng của file này

DATABASE_URL = (os.getenv("DATABASE_URL", "") or os.getenv("SUPABASE_DB_URL", "")).strip()  # chuỗi kết nối Postgres (ưu tiên số 1)
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")  # địa chỉ project Supabase, bỏ dấu "/" cuối
SUPABASE_SERVICE_ROLE_KEY = (os.getenv("SUPABASE_SERVICE_ROLE_KEY", "") or os.getenv("SUPABASE_SERVICE_KEY", "")).strip()  # khóa service_role (bí mật, chỉ để ở server)
ON_RENDER = bool(os.getenv("RENDER"))  # Render tự đặt biến RENDER=true khi chạy trên server của họ


class AuthDbConflict(Exception):  # lỗi riêng: trùng khóa duy nhất (username / email / google_sub)
    pass  # không cần thêm gì


SCHEMA_SQL = [  # các lệnh tạo bảng (chạy lại nhiều lần vẫn an toàn nhờ "if not exists")
    "create table if not exists public.users (username text primary key, email text unique, google_sub text unique, data jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), updated_at timestamptz not null default now())",  # bảng tài khoản: email và google_sub là UNIQUE
    "create table if not exists public.revoked_tokens (jti text primary key, exp bigint not null)",  # sổ đen token đã đăng xuất
    "create index if not exists revoked_tokens_exp_idx on public.revoked_tokens (exp)",  # chỉ mục để dọn token hết hạn nhanh
    "create table if not exists public.user_data (username text not null references public.users(username) on delete cascade, kind text not null, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now(), primary key (username, kind))",  # bảng dữ liệu riêng từng người: skins, garden...
    "alter table public.users enable row level security",  # bật RLS: khóa anon/public không đọc được mật khẩu băm
    "alter table public.revoked_tokens enable row level security",  # bật RLS cho sổ đen
    "alter table public.user_data enable row level security",  # bật RLS cho dữ liệu người dùng
]


def _cols(account: dict[str, Any]) -> tuple[str | None, str | None]:  # rút email + google_sub ra cột riêng để database ép UNIQUE
    email = str(account.get("email") or "").strip().lower() or None  # email viết thường, rỗng thì None (NULL không bị tính trùng)
    sub = str(account.get("google_sub") or "").strip() or None  # mã Google cố định, rỗng thì None
    return email, sub  # trả về cặp (email, sub)


def _now_iso() -> str:  # giờ UTC dạng chuỗi
    return datetime.now(timezone.utc).isoformat()  # ví dụ 2026-12-11T10:00:00+00:00


# ---------------------------------------------------------------------
# KHO 1: POSTGRES TRỰC TIẾP (DATABASE_URL)
# ---------------------------------------------------------------------
class _PgStore:  # lưu bằng kết nối Postgres, có pool để tái sử dụng kết nối
    def __init__(self, url: str) -> None:  # khởi tạo pool kết nối
        try:  # thiếu thư viện thì báo rõ
            import psycopg  # driver Postgres
            from psycopg.rows import dict_row  # trả mỗi dòng dạng dict cho dễ dùng
            from psycopg.types.json import Jsonb  # bọc dict thành kiểu jsonb
            from psycopg_pool import ConnectionPool  # pool kết nối
        except ImportError as exc:  # chưa cài
            raise RuntimeError('Thiếu thư viện: thêm "psycopg[binary]" và "psycopg_pool" vào requirements.txt') from exc  # báo cách sửa
        if "sslmode=" not in url and "localhost" not in url and "127.0.0.1" not in url:  # server thật bắt buộc SSL
            url += ("&" if "?" in url else "?") + "sslmode=require"  # thêm sslmode=require vào URL
        self._psycopg = psycopg  # nhớ module để bắt lỗi ở các hàm dưới
        self._jsonb = Jsonb  # nhớ kiểu Jsonb
        extra = {"check": ConnectionPool.check_connection} if hasattr(ConnectionPool, "check_connection") else {}  # kiểm tra kết nối chết trước khi dùng (Supabase hay cắt kết nối rảnh)
        self._pool = ConnectionPool(conninfo=url, min_size=1, max_size=5, open=False, timeout=10, max_idle=240,  # tối đa 5 kết nối, rảnh 4 phút thì đóng
                                    kwargs={"autocommit": True, "prepare_threshold": None, "row_factory": dict_row, "connect_timeout": 10, "client_encoding": "UTF8"}, **extra)  # prepare_threshold=None để chạy được với pgbouncer (cổng 6543); client_encoding=UTF8 để chữ tiếng Việt luôn ra str
        self._pool.open(wait=False)  # mở pool ở nền, không chặn lúc khởi động

    def _with_conn(self, fn):  # chạy fn(conn), thử lại 1 lần nếu kết nối vừa bị cắt
        for attempt in (1, 2):  # tối đa 2 lần
            try:  # thử chạy
                with self._pool.connection() as conn:  # mượn 1 kết nối từ pool
                    return fn(conn)  # chạy thao tác và trả kết quả
            except self._psycopg.errors.UniqueViolation as exc:  # trùng email/google_sub/username
                raise AuthDbConflict(str(exc)) from None  # đổi sang lỗi riêng
            except self._psycopg.OperationalError:  # kết nối hỏng/mạng chập chờn
                if attempt == 2:  # đã thử lần 2
                    raise  # ném lỗi ra ngoài
                time.sleep(0.5)  # chờ nửa giây rồi thử lại

    def ensure_schema(self) -> None:  # tạo bảng nếu chưa có
        def run(conn):  # thao tác thật
            for stmt in SCHEMA_SQL:  # từng lệnh DDL
                conn.execute(stmt)  # chạy lệnh
        self._with_conn(run)  # chạy qua pool

    def load_users(self) -> dict[str, dict]:  # đọc toàn bộ tài khoản
        rows = self._with_conn(lambda c: c.execute("select username, data from public.users order by username").fetchall())  # lấy mọi dòng
        return {r["username"]: r["data"] for r in rows if isinstance(r["data"], dict)}  # {tên: tài khoản}

    def get_user(self, username: str) -> dict | None:  # đọc 1 tài khoản theo tên
        row = self._with_conn(lambda c: c.execute("select data from public.users where username = %s", (username,)).fetchone())  # tra theo khóa chính
        return row["data"] if row and isinstance(row["data"], dict) else None  # không có thì None

    def find_google_user(self, sub: str, email: str) -> tuple[str, dict] | None:  # tìm theo google_sub trước, rồi tới email
        def run(conn):  # thao tác thật
            row = conn.execute("select username, data from public.users where google_sub = %s", (sub,)).fetchone() if sub else None  # tìm theo mã Google
            if row is None and email:  # chưa thấy thì thử theo email
                row = conn.execute("select username, data from public.users where email = %s", (email,)).fetchone()  # tìm theo email
            return row  # trả dòng tìm được (hoặc None)
        row = self._with_conn(run)  # chạy
        return (row["username"], row["data"]) if row and isinstance(row["data"], dict) else None  # đóng gói kết quả

    def count_users(self) -> int:  # đếm số tài khoản
        return int(self._with_conn(lambda c: c.execute("select count(*) as n from public.users").fetchone())["n"])  # trả số dòng

    def upsert_users(self, items: dict[str, dict]) -> None:  # thêm mới hoặc cập nhật nhiều tài khoản trong 1 giao dịch
        def run(conn):  # thao tác thật
            with conn.transaction():  # tất cả cùng thành công hoặc cùng hủy
                for name, acc in items.items():  # từng tài khoản
                    email, sub = _cols(acc)  # rút email + sub
                    conn.execute(  # lệnh upsert
                        "insert into public.users (username, email, google_sub, data, updated_at) values (%s, %s, %s, %s, now()) "  # thêm mới
                        "on conflict (username) do update set email = excluded.email, google_sub = excluded.google_sub, data = excluded.data, updated_at = now()",  # nếu trùng tên thì cập nhật
                        (name, email, sub, self._jsonb(acc)),  # tham số (chống SQL injection)
                    )
        self._with_conn(run)  # chạy

    def delete_users(self, names: list[str]) -> None:  # xóa tài khoản theo danh sách tên
        self._with_conn(lambda c: c.execute("delete from public.users where username = any(%s)", (list(names),)))  # xóa hàng loạt

    def load_revoked(self) -> dict[str, int]:  # đọc sổ đen còn hiệu lực
        rows = self._with_conn(lambda c: c.execute("select jti, exp from public.revoked_tokens where exp > %s", (int(time.time()),)).fetchall())  # chỉ lấy mục chưa hết hạn
        return {r["jti"]: int(r["exp"]) for r in rows}  # {jti: hạn}

    def add_revoked(self, jti: str, exp: int) -> None:  # thêm 1 token vào sổ đen
        self._with_conn(lambda c: c.execute("insert into public.revoked_tokens (jti, exp) values (%s, %s) on conflict (jti) do update set exp = excluded.exp", (jti, int(exp))))  # upsert

    def is_revoked(self, jti: str) -> bool:  # jti này đã đăng xuất chưa
        return self._with_conn(lambda c: c.execute("select 1 from public.revoked_tokens where jti = %s", (jti,)).fetchone()) is not None

    def purge_revoked(self) -> None:  # dọn mục đã hết hạn
        self._with_conn(lambda c: c.execute("delete from public.revoked_tokens where exp <= %s", (int(time.time()),)))  # xóa mục quá hạn

    def get_user_data(self, username: str, kind: str) -> dict | None:  # đọc dữ liệu riêng (skins/garden...)
        row = self._with_conn(lambda c: c.execute("select data from public.user_data where username = %s and kind = %s", (username, kind)).fetchone())  # tra theo (tên, loại)
        return row["data"] if row else None  # không có thì None

    def set_user_data(self, username: str, kind: str, data: dict) -> None:  # ghi dữ liệu riêng
        self._with_conn(lambda c: c.execute(  # upsert
            "insert into public.user_data (username, kind, data, updated_at) values (%s, %s, %s, now()) "  # thêm mới
            "on conflict (username, kind) do update set data = excluded.data, updated_at = now()",  # có rồi thì ghi đè
            (username, kind, self._jsonb(data))))  # tham số


# ---------------------------------------------------------------------
# KHO 2: SUPABASE REST (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
# ---------------------------------------------------------------------
class _RestStore:  # lưu qua API REST của Supabase (không cần driver Postgres)
    def __init__(self, base: str, key: str) -> None:  # nhận địa chỉ + khóa service_role
        self._base = base  # địa chỉ project
        self._key = key  # khóa bí mật

    def _req(self, method: str, table: str, query: dict | None = None, body: Any = None, prefer: str | None = None) -> Any:  # gọi 1 request REST
        url = f"{self._base}/rest/v1/{table}"  # đường dẫn bảng
        if query:  # có tham số lọc
            url += "?" + urllib.parse.urlencode(query)  # ghép tham số (đã mã hóa an toàn)
        headers = {"apikey": self._key, "Authorization": "Bearer " + self._key, "Content-Type": "application/json", "Accept": "application/json"}  # tiêu đề xác thực
        if prefer:  # cần chế độ đặc biệt (upsert...)
            headers["Prefer"] = prefer  # thêm vào tiêu đề
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None  # đổi body sang bytes JSON
        req = urllib.request.Request(url, data=payload, method=method, headers=headers)  # dựng request
        try:  # gọi mạng
            with urllib.request.urlopen(req, timeout=15) as resp:  # chờ tối đa 15 giây
                raw = resp.read().decode("utf-8")  # đọc câu trả lời
        except urllib.error.HTTPError as exc:  # Supabase trả lỗi
            detail = exc.read().decode("utf-8", "replace")[:300]  # lấy 300 ký tự đầu của lý do
            if exc.code == 409 or "23505" in detail:  # 23505 = vi phạm UNIQUE
                raise AuthDbConflict(detail) from None  # đổi sang lỗi riêng
            raise RuntimeError(f"Supabase REST {exc.code}: {detail}") from None  # lỗi khác: báo kèm mã
        return json.loads(raw) if raw.strip() else None  # có nội dung thì giải mã JSON

    def ensure_schema(self) -> None:  # REST không chạy được DDL -> chỉ kiểm tra bảng đã tạo chưa
        try:  # thử đọc 1 dòng
            self._req("GET", "users", {"select": "username", "limit": "1"})  # nếu bảng chưa có sẽ lỗi
        except AuthDbConflict:  # không xảy ra với GET
            pass  # bỏ qua
        except Exception as exc:  # bảng chưa tạo hoặc sai khóa
            raise RuntimeError("Chưa có bảng public.users trên Supabase: hãy chạy file supabase_schema.sql trong SQL Editor.") from exc  # hướng dẫn cách sửa

    def load_users(self) -> dict[str, dict]:  # đọc toàn bộ tài khoản (phân trang 1000 dòng/lần)
        out: dict[str, dict] = {}  # kết quả
        offset = 0  # vị trí bắt đầu
        while True:  # lặp tới khi hết dữ liệu
            rows = self._req("GET", "users", {"select": "username,data", "order": "username.asc", "limit": "1000", "offset": str(offset)}) or []  # lấy 1 trang
            for r in rows:  # từng dòng
                if isinstance(r.get("data"), dict):  # chỉ nhận dữ liệu đúng dạng
                    out[r["username"]] = r["data"]  # thêm vào kết quả
            if len(rows) < 1000:  # trang cuối
                return out  # xong
            offset += 1000  # sang trang kế

    def get_user(self, username: str) -> dict | None:  # đọc 1 tài khoản
        rows = self._req("GET", "users", {"select": "data", "username": "eq." + username, "limit": "1"}) or []  # lọc theo tên
        return rows[0]["data"] if rows and isinstance(rows[0].get("data"), dict) else None  # không có thì None

    def find_google_user(self, sub: str, email: str) -> tuple[str, dict] | None:  # tìm theo google_sub rồi email
        for column, value in (("google_sub", sub), ("email", email)):  # hai cách tìm, theo thứ tự ưu tiên
            if not value:  # không có giá trị thì bỏ qua
                continue  # sang cách kế
            rows = self._req("GET", "users", {"select": "username,data", column: "eq." + value, "limit": "1"}) or []  # lọc theo cột
            if rows and isinstance(rows[0].get("data"), dict):  # tìm thấy
                return rows[0]["username"], rows[0]["data"]  # trả (tên, tài khoản)
        return None  # không thấy

    def count_users(self) -> int:  # đếm số tài khoản
        return len(self._req("GET", "users", {"select": "username", "limit": "1"}) or [])  # chỉ cần biết có hay chưa (0 hoặc 1)

    def upsert_users(self, items: dict[str, dict]) -> None:  # thêm/cập nhật nhiều tài khoản
        rows = []  # danh sách dòng cần ghi
        for name, acc in items.items():  # từng tài khoản
            email, sub = _cols(acc)  # rút email + sub
            rows.append({"username": name, "email": email, "google_sub": sub, "data": acc, "updated_at": _now_iso()})  # dựng dòng
        if rows:  # có gì để ghi
            self._req("POST", "users", {"on_conflict": "username"}, rows, "resolution=merge-duplicates,return=minimal")  # upsert theo username

    def delete_users(self, names: list[str]) -> None:  # xóa tài khoản
        for name in names:  # từng tên
            self._req("DELETE", "users", {"username": "eq." + name})  # xóa theo tên

    def load_revoked(self) -> dict[str, int]:  # đọc sổ đen còn hiệu lực
        rows = self._req("GET", "revoked_tokens", {"select": "jti,exp", "exp": "gt." + str(int(time.time())), "limit": "100000"}) or []  # chỉ mục chưa hết hạn
        return {r["jti"]: int(r["exp"]) for r in rows}  # {jti: hạn}

    def add_revoked(self, jti: str, exp: int) -> None:  # thêm token vào sổ đen
        self._req("POST", "revoked_tokens", {"on_conflict": "jti"}, [{"jti": jti, "exp": int(exp)}], "resolution=merge-duplicates,return=minimal")  # upsert

    def is_revoked(self, jti: str) -> bool:  # jti này đã đăng xuất chưa
        return bool(self._req("GET", "revoked_tokens", {"select": "jti", "jti": "eq." + jti, "limit": "1"}))

    def purge_revoked(self) -> None:  # dọn mục hết hạn
        self._req("DELETE", "revoked_tokens", {"exp": "lte." + str(int(time.time()))})  # xóa mục quá hạn

    def get_user_data(self, username: str, kind: str) -> dict | None:  # đọc dữ liệu riêng
        rows = self._req("GET", "user_data", {"select": "data", "username": "eq." + username, "kind": "eq." + kind, "limit": "1"}) or []  # lọc theo (tên, loại)
        return rows[0]["data"] if rows else None  # không có thì None

    def set_user_data(self, username: str, kind: str, data: dict) -> None:  # ghi dữ liệu riêng
        self._req("POST", "user_data", {"on_conflict": "username,kind"}, [{"username": username, "kind": kind, "data": data, "updated_at": _now_iso()}], "resolution=merge-duplicates,return=minimal")  # upsert


# ---------------------------------------------------------------------
# KHO 3: FILE JSON - CHỈ DÙNG KHI CHẠY TRÊN MÁY CÁ NHÂN (Render sẽ bị chặn)
# ---------------------------------------------------------------------
class _FileStore:  # kho đơn giản cho dev, mô phỏng đúng ràng buộc UNIQUE
    def __init__(self, path: Path) -> None:  # nhận đường dẫn file
        self._path = path  # file lưu
        self._lock = threading.RLock()  # khóa chống ghi chồng

    def _load(self) -> dict[str, Any]:  # đọc toàn bộ file
        if not self._path.exists():  # chưa có file
            return {"users": {}, "revoked": {}, "user_data": {}}  # trạng thái rỗng
        return json.loads(self._path.read_text(encoding="utf-8"))  # đọc JSON

    def _save(self, state: dict[str, Any]) -> None:  # ghi toàn bộ file
        self._path.parent.mkdir(parents=True, exist_ok=True)  # đảm bảo thư mục có
        tmp = self._path.with_suffix(".tmp")  # file tạm
        tmp.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")  # ghi file tạm
        tmp.replace(self._path)  # đổi tên nguyên tử

    def ensure_schema(self) -> None:  # không cần tạo gì
        return None  # bỏ qua

    def load_users(self) -> dict[str, dict]:  # đọc mọi tài khoản
        with self._lock:  # khóa
            return dict(self._load()["users"])  # trả bản sao

    def get_user(self, username: str) -> dict | None:  # đọc 1 tài khoản
        with self._lock:  # khóa
            return self._load()["users"].get(username)  # None nếu không có

    def find_google_user(self, sub: str, email: str) -> tuple[str, dict] | None:  # tìm theo sub rồi email
        with self._lock:  # khóa
            users = self._load()["users"]  # mọi tài khoản
            for column, value in (("google_sub", sub), ("email", email)):  # thứ tự ưu tiên
                if not value:  # trống thì bỏ qua
                    continue  # sang cách kế
                for name, acc in users.items():  # duyệt
                    if str(acc.get(column) or "").strip().lower() == value.lower():  # khớp
                        return name, acc  # trả về
            return None  # không thấy

    def count_users(self) -> int:  # đếm tài khoản
        with self._lock:  # khóa
            return len(self._load()["users"])  # số lượng

    def upsert_users(self, items: dict[str, dict]) -> None:  # thêm/cập nhật
        with self._lock:  # khóa
            state = self._load()  # đọc trạng thái
            for name, acc in items.items():  # từng tài khoản
                email, sub = _cols(acc)  # rút email + sub
                for other, o_acc in state["users"].items():  # kiểm tra UNIQUE giống database thật
                    if other != name and ((email and _cols(o_acc)[0] == email) or (sub and _cols(o_acc)[1] == sub)):  # trùng người khác
                        raise AuthDbConflict("trùng email/google_sub")  # từ chối
                state["users"][name] = acc  # ghi vào
            self._save(state)  # lưu file

    def delete_users(self, names: list[str]) -> None:  # xóa
        with self._lock:  # khóa
            state = self._load()  # đọc
            for name in names:  # từng tên
                state["users"].pop(name, None)  # xóa nếu có
                state["user_data"].pop(name, None)  # xóa luôn dữ liệu riêng (giống ON DELETE CASCADE)
            self._save(state)  # lưu

    def load_revoked(self) -> dict[str, int]:  # đọc sổ đen
        with self._lock:  # khóa
            now = int(time.time())  # hiện tại
            return {k: int(v) for k, v in self._load()["revoked"].items() if int(v) > now}  # chỉ mục chưa hết hạn

    def add_revoked(self, jti: str, exp: int) -> None:  # thêm vào sổ đen
        with self._lock:  # khóa
            state = self._load()  # đọc
            state["revoked"][jti] = int(exp)  # ghi
            self._save(state)  # lưu

    def is_revoked(self, jti: str) -> bool:  # dùng khi dev trên máy
        with self._lock:
            return jti in self._load()["revoked"]

    def purge_revoked(self) -> None:  # dọn mục hết hạn
        with self._lock:  # khóa
            state = self._load()  # đọc
            now = int(time.time())  # hiện tại
            state["revoked"] = {k: v for k, v in state["revoked"].items() if int(v) > now}  # giữ mục còn hạn
            self._save(state)  # lưu

    def get_user_data(self, username: str, kind: str) -> dict | None:  # đọc dữ liệu riêng
        with self._lock:  # khóa
            return self._load()["user_data"].get(username, {}).get(kind)  # None nếu không có

    def set_user_data(self, username: str, kind: str, data: dict) -> None:  # ghi dữ liệu riêng
        with self._lock:  # khóa
            state = self._load()  # đọc
            state["user_data"].setdefault(username, {})[kind] = data  # ghi
            self._save(state)  # lưu


# ---------------------------------------------------------------------
# CHỌN KHO + HÀM DÙNG CHUNG CHO PHẦN CÒN LẠI CỦA ỨNG DỤNG
# ---------------------------------------------------------------------
def _make_store():  # chọn kho theo biến môi trường
    if DATABASE_URL:  # có chuỗi kết nối Postgres
        return "postgres", _PgStore(DATABASE_URL)  # dùng Postgres
    if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY:  # có URL + khóa service_role
        return "rest", _RestStore(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)  # dùng REST
    if ON_RENDER:  # trên Render mà không cấu hình database
        raise RuntimeError("Thiếu DATABASE_URL (hoặc SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY) trên Render. Không dùng file cục bộ vì redeploy sẽ mất sạch tài khoản.")  # dừng ngay, không cho chạy sai
    logger.warning("[AUTH_DB] Không có DATABASE_URL/SUPABASE: dùng file JSON cục bộ (CHỈ để dev trên máy cá nhân).")  # cảnh báo dev
    base = Path(os.getenv("DEV_DATA_DIR", "").strip() or Path(__file__).resolve().parent / "data")  # thư mục dev
    return "file", _FileStore(base / "accounts_dev.json")  # dùng file


MODE, _STORE = _make_store()  # chạy ngay lúc import: sai cấu hình trên Render là dừng luôn


def init() -> None:  # gọi 1 lần lúc khởi động: tạo bảng / kiểm tra kết nối
    try:  # lỗi DB lúc khởi động không được làm sập server (request sau sẽ báo 503)
        _STORE.ensure_schema()  # tạo/kiểm tra bảng
        logger.warning("[AUTH_DB] mode=%s sẵn sàng.", MODE)  # báo chế độ đang dùng
    except Exception:  # lỗi kết nối/quyền
        logger.error("[AUTH_DB] Không khởi tạo được database (mode=%s).", MODE, exc_info=True)  # ghi log đầy đủ


def is_persistent() -> bool:  # có đang dùng kho bền vững không
    return MODE in ("postgres", "rest")  # file dev thì KHÔNG bền


def load_users() -> dict[str, dict]:  # đọc mọi tài khoản
    return _STORE.load_users()  # chuyển cho kho


def get_user(username: str) -> dict | None:  # đọc 1 tài khoản
    return _STORE.get_user(username)  # chuyển cho kho


def find_google_user(sub: str, email: str) -> tuple[str, dict] | None:  # tìm tài khoản theo google_sub / email
    return _STORE.find_google_user(sub, email)  # chuyển cho kho


def count_users() -> int:  # đếm tài khoản
    return _STORE.count_users()  # chuyển cho kho


def upsert_users(items: dict[str, dict]) -> None:  # thêm/cập nhật tài khoản
    _STORE.upsert_users(items)  # chuyển cho kho


def delete_users(names: list[str]) -> None:  # xóa tài khoản
    _STORE.delete_users(names)  # chuyển cho kho


def load_revoked() -> dict[str, int]:  # đọc sổ đen
    return _STORE.load_revoked()  # chuyển cho kho


def add_revoked(jti: str, exp: int) -> None:  # thêm token vào sổ đen
    _STORE.add_revoked(jti, exp)  # chuyển cho kho


def is_revoked(jti: str) -> bool:  # kiểm tra 1 token đã đăng xuất chưa
    return _STORE.is_revoked(jti)


def purge_revoked() -> None:  # dọn sổ đen
    _STORE.purge_revoked()  # chuyển cho kho


def get_user_data(username: str, kind: str) -> dict | None:  # đọc dữ liệu riêng (kind = "skins", "garden"...)
    return _STORE.get_user_data(username, kind)  # chuyển cho kho


def set_user_data(username: str, kind: str, data: dict) -> None:  # ghi dữ liệu riêng
    _STORE.set_user_data(username, kind, data)  # chuyển cho kho