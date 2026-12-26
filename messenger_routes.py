"""Route cho Messenger. Chỉ server giữ SERVICE_ROLE_KEY và JWT_SECRET."""  # mô tả file: khoá bí mật không bao giờ xuống trình duyệt
import base64, functools, hashlib, hmac, json, logging, os, time, urllib.error, urllib.parse, urllib.request  # thư viện chuẩn: mã hoá, ký HMAC, gọi HTTP
from fastapi import HTTPException, Request  # HTTPException để trả lỗi, Request để lấy token đăng nhập
from pydantic import BaseModel  # khuôn kiểm tra dữ liệu gửi lên

log = logging.getLogger("messenger")  # ghi log để xem nguyên nhân thật trong tab Logs của Render

def _safe(fn):  # bọc route: lỗi bất ngờ -> trả JSON 500 có "detail" (đi qua CORS nên trình duyệt đọc được) thay vì 500 trần bị báo nhầm là lỗi CORS
    @functools.wraps(fn)
    def run(*a, **k):
        try:
            return fn(*a, **k)
        except HTTPException:
            raise  # lỗi đã có mã + thông báo rõ thì giữ nguyên
        except KeyError as e:  # gần như chắc chắn là thiếu biến môi trường trên Render
            log.exception("Messenger thiếu cấu hình")
            raise HTTPException(500, "Server thiếu biến môi trường: " + str(e).strip("'\"")) from e
        except Exception as e:  # mọi lỗi còn lại
            log.exception("Messenger lỗi không mong đợi")
            raise HTTPException(500, "Messenger lỗi: %s: %s" % (type(e).__name__, str(e)[:200])) from e
    return run

class NewChat(BaseModel):  # dữ liệu khi tạo cuộc trò chuyện
    kind: str  # loại: dm / group / admin
    title: str = ""  # tên nhóm (chỉ dùng cho group)
    members: list[str] = []  # danh sách username được mời

def _b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()  # base64url không dấu "=" theo chuẩn JWT

def _rest(path, body=None, prefer="return=representation"):  # gọi REST của Supabase bằng service key (bỏ qua RLS)
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]  # khoá quyền cao nhất, chỉ nằm trong biến môi trường trên Render
    req = urllib.request.Request(os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/" + path,  # ghép URL bảng cần gọi
        data=None if body is None else json.dumps(body).encode(),  # có body thì POST JSON, không thì GET
        headers={"apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json", "Prefer": prefer})  # header xác thực + kiểu trả về
    try:  # bắt lỗi mạng/Supabase để trả thông báo gọn thay vì lỗi 500 khó hiểu
        with urllib.request.urlopen(req, timeout=10) as r:  # gọi tối đa 10 giây
            return json.loads(r.read() or b"[]")  # trả JSON, rỗng thì trả danh sách rỗng
    except urllib.error.URLError as e:  # gồm cả HTTPError lẫn lỗi kết nối
        raise HTTPException(502, "Máy chủ tin nhắn đang bận, cậu thử lại nhé.") from e  # báo 502 cho client

def register_messenger(app, require_account, get_friends):  # gắn route vào app có sẵn, dùng lại hàm đăng nhập + bạn bè của main.py
    admins = {a.strip().lower() for a in os.getenv("MESSENGER_ADMIN_USERNAMES", "").split(",") if a.strip()}  # tập username Admin từ biến môi trường

    def who(request):  # lấy username đang đăng nhập
        try:  # hàm xác thực của app, không trừ lượt hỏi
            username, _ = require_account(request, consume_question=False)
        except TypeError:  # bản require_account không có tham số consume_question
            username, _ = require_account(request)
        return username.lower()  # chuẩn hoá chữ thường để so khớp

    @app.get("/api/messenger/session")  # cấp phiên Supabase cho trình duyệt
    @_safe  # lỗi bất ngờ trả JSON rõ ràng
    def session(request: Request):  # xử lý GET
        me, exp = who(request), int(time.time()) + 3600  # người dùng + hạn token 1 giờ
        part = lambda d: _b64(json.dumps(d).encode())  # mã hoá một phần JWT
        head = part({"alg": "HS256", "typ": "JWT"}) + "." + part({"role": "authenticated", "aud": "authenticated", "han_user": me, "exp": exp})  # header.payload, claim han_user dùng cho RLS
        sig = hmac.new(os.environ["SUPABASE_JWT_SECRET"].encode(), head.encode(), hashlib.sha256).digest()  # ký bằng JWT secret của Supabase
        return {"url": os.environ["SUPABASE_URL"], "anon_key": os.environ["SUPABASE_ANON_KEY"], "username": me,  # thông tin kết nối công khai + tên người dùng
                "token": head + "." + _b64(sig), "expires_at": exp, "friends": sorted(get_friends(me)), "is_admin": me in admins}  # token hoàn chỉnh + hạn + danh sách bạn bè + cờ cho giao diện biết người này có phải Admin không

    @app.post("/api/messenger/conversations")  # tạo/mở cuộc trò chuyện
    @_safe  # lỗi bất ngờ trả JSON rõ ràng
    def create(data: NewChat, request: Request):  # xử lý POST
        me = who(request)  # người đang gọi
        others = {m.strip().lower() for m in data.members} - {me, ""}  # thành viên khác, bỏ chính mình và chuỗi rỗng
        if data.kind == "admin":  # chat hỗ trợ Admin
            if me in admins:  # Admin không tự chat với mình
                return {"id": None}  # không có gì để mở
            if not admins:  # chưa cấu hình Admin
                raise HTTPException(503, "Chưa cấu hình tài khoản Admin.")  # báo lỗi rõ ràng
            others, key = set(admins), "admin:" + me  # thành viên = các Admin; khoá duy nhất cho mỗi người dùng
        else:  # dm hoặc group
            if data.kind not in ("dm", "group") or not others or len(others) > 30:  # kiểm tra loại và số người
                raise HTTPException(400, "Danh sách thành viên không hợp lệ.")  # sai thì từ chối
            if not others <= {f.lower() for f in get_friends(me)}:  # mọi người được mời phải là bạn bè
                raise HTTPException(403, "Chỉ nhắn hoặc mời được người đã là bạn bè.")  # không phải bạn thì chặn
            if data.kind == "dm" and len(others) != 1:  # chat riêng chỉ 2 người
                raise HTTPException(400, "Chat riêng chỉ có 2 người.")  # sai thì từ chối
            key = "dm:" + "|".join(sorted(others | {me})) if data.kind == "dm" else None  # dm có khoá duy nhất để không tạo trùng; nhóm thì không
        found = _rest("chat_conversations?select=id&dm_key=eq." + urllib.parse.quote(key)) if key else []  # tìm chat đã có theo khoá
        cid = found[0]["id"] if found else _rest("chat_conversations",  # có rồi thì dùng lại, chưa thì tạo mới
            {"kind": data.kind, "title": data.title[:60], "dm_key": key})[0]["id"]  # tên nhóm cắt tối đa 60 ký tự
        _rest("chat_members?on_conflict=conversation_id,username",  # thêm thành viên, trùng thì bỏ qua
              [{"conversation_id": cid, "username": u} for u in others | {me}], "resolution=ignore-duplicates")  # gồm cả mình
        return {"id": cid}  # trả id để giao diện mở chat