"""Bộ điều hành nhỏ cho Hân: đo số liệu, giữ cấu hình và đánh dấu ngữ cảnh mới.
Đầu vào: nhãn bước, tên model đã cấu hình và số đo; không nhận nhật ký chat để lưu.
Đầu ra: bản chụp metadata cho admin; chưa đo được thì trả None, không tự vẽ số đẹp.
Cách dùng: import DIEU_HANH; các router vẫn phải xác thực bằng quyền server hiện hữu.
Chỉ dùng thư viện Python sẵn có. Không gọi API để thăm dò và không đọc key môi trường.
"""
from __future__ import annotations  # Cho phép ghi kiểu trả về mà không tạo phụ thuộc vòng.
import asyncio  # Phân biệt tác vụ bị hủy với lỗi HTTP của nhà cung cấp.
import copy  # Trả bản sao để API hoặc tab admin không sửa dữ liệu đang đo.
import functools  # Giữ tên, chú thích kiểu và chữ ký của hàm được bọc.
import inspect  # Phân biệt hàm thường/hàm async và giữ chữ ký FastAPI chính xác.
import json  # Lưu riêng cấu hình vận hành, không lưu telemetry hoặc nội dung chat xuống đĩa.
import math  # Tính phân vị và ước lượng thô, không coi byte là token thực.
import os  # Chỉ dùng PID và quyền tạo file cấu hình riêng của tiến trình.
import re  # Chặn tên model hoặc nhãn không thuộc định dạng kỹ thuật được phép.
import threading  # Khóa ngắn bảo vệ bộ đếm dùng chung giữa asyncio và to_thread.
import time  # Đo độ trễ bằng đồng hồ đơn điệu và đánh dấu thời điểm quan sát.
import uuid  # Tạo mã lượt ngẫu nhiên không chứa tên học sinh hoặc câu hỏi.
from collections import OrderedDict, deque  # Giới hạn rõ số lượt và số mẫu giữ trong RAM.
from contextlib import contextmanager  # Trả tài nguyên đo trong cả trường hợp lỗi hoặc hủy.
from contextvars import ContextVar  # Mỗi lượt chat có ngăn số liệu riêng, không lẫn tài khoản.
from pathlib import Path  # Ghi cấu hình bằng file tạm rồi thay thế nguyên tử.

CAC_BUOC = ("safety", "routing", "retrieval", "generation", "verification", "delivery")  # Đây là bước xử lý, không phải sáu model khác nhau.
CAC_LOI = {"organization", "auth", "context", "request_size", "rate_limit", "timeout", "connection", "server", "configuration", "busy", "circuit", "cancelled"}  # Chỉ giữ mã cố định, không giữ thông điệp SDK.
CAU_HINH_GOC = {"recent_turns": None, "rag_top_k": None, "rag_chars": None, "conversation_mode": "auto"}  # None nghĩa giữ đúng chính sách hiện hữu cho tới khi admin chủ động lưu.


class XungDotCauHinh(ValueError):  # Hai tab cùng sửa phải tải lại thay vì ghi đè lẫn nhau.
    pass  # Router chuyển loại lỗi này thành HTTP 409.


def so_nguyen(value, maximum=1_000_000_000):  # Chỉ nhận số đo hợp lệ, không ép chuỗi tùy ý thành dữ liệu dashboard.
    return value if type(value) is int and 0 <= value <= maximum else None  # Boolean không được tính như một token.


def nhan_model(value):  # Chỉ xuất tên model kỹ thuật, không xuất giá trị giống API key.
    text = value if isinstance(value, str) else ""  # Không dùng str(obj) vì có thể chứa dữ liệu nhạy cảm.
    if not re.fullmatch(r"[A-Za-z0-9_./:-]{1,120}", text) or text.startswith(("gsk_", "sk-", "AIza")):  # Bỏ cấu hình bất thường khỏi màn hình.
        return "unresolved"  # Không biến việc có cấu hình thành lời khẳng định model đang online.
    return text  # Giữ chính xác ID model đã được code cấu hình.


def loai_loi(error):  # Rút mã lỗi từ thuộc tính, không ghi nguyên exception hoặc body vào RAM lâu dài.
    status = getattr(error, "status_code", getattr(error, "code", None))  # Một số SDK Gemini dùng code thay status_code.
    status = status if type(status) is int and 100 <= status <= 599 else None  # Timeout Python không tự trở thành HTTP 504.
    reason = getattr(error, "reason", None)  # Nhận busy/circuit từ bộ giới hạn cục bộ đã có.
    reason = reason if isinstance(reason, str) else None  # Thuộc tính lạ không được gây TypeError khi lớp đo đang dọn lỗi SDK.
    body = getattr(error, "body", None)  # Chỉ xem mã máy đọc được, không xem message.
    payload = body.get("error", body) if isinstance(body, dict) else {}  # Hỗ trợ hai cách bọc lỗi SDK.
    code = payload.get("code", payload.get("type")) if isinstance(payload, dict) else None  # Không lưu đoạn trích prompt mà provider có thể trả lại.
    code = code if isinstance(code, str) else None  # Mã lỗi dạng list/dict không được làm hỏng fallback trong finally.
    if code in {"organization_restricted", "model_permission_blocked_org"}:  # Quyền tổ chức không được gọi là lỗi đường truyền.
        return "organization", status  # Admin thấy đúng nhóm cần sửa cấu hình.
    if reason in CAC_LOI:  # Lỗi chặn tại server có nhãn riêng, không làm provider bị đánh đỏ.
        return reason, status  # Không suy diễn HTTP status nếu chưa có.
    if isinstance(error, asyncio.CancelledError):  # Đóng tab hoặc deadline ngoài có thể hủy tác vụ.
        return "cancelled", status  # Chưa đủ căn cứ để gọi đó là provider timeout.
    if isinstance(error, TimeoutError) or "timeout" in type(error).__name__.lower():  # Nhận timeout SDK phổ biến.
        return "timeout", status  # Vẫn giữ status None nếu SDK không trả HTTP.
    if isinstance(error, ConnectionError) or "connection" in type(error).__name__.lower():  # Nhận lỗi kết nối rõ ràng.
        return "connection", status  # Không lộ host hoặc URL chứa key.
    mapping = {401: "auth", 403: "auth", 413: "request_size", 429: "rate_limit"}  # Không nhầm 413 với context hoặc quota TPM.
    if code == "context_length_exceeded":  # Chỉ xác định context khi có mã rõ ràng.
        return "context", status  # Trần byte nội bộ không thay thế context window của model.
    return mapping.get(status, "server" if status and status >= 500 else "configuration"), status  # Lỗi không biết được ghi trung thực, không retry ở module đo.


class LuotDo:  # Một lần gọi SDK thực sự, bao gồm thời gian đọc hết stream nếu caller đặt with đúng chỗ.
    def __init__(self, owner, provider, model, messages, scope="sdk_call", attempt=0):  # Chỉ giữ nhãn và số byte sau khi đếm xong.
        self.owner, self.provider, self.model = owner, provider, nhan_model(model)  # Không giữ client hoặc API key.
        self.started = time.perf_counter()  # Độ trễ này đo nhà cung cấp, không gộp thời gian truy xuất RAG.
        self.usage = None  # Không có usage thì dashboard hiện chưa đo, tuyệt đối không hiện 0 giả.
        self.scope = scope  # Phân biệt wire-call Groq với wrapper Gemini chưa thấy retry/AFC bên trong.
        self.retry = bool(attempt) if scope == "sdk_call" else None  # Chỉ đếm retry ở đường SDK có vòng attempt đã quan sát.
        self.event = None  # Event chỉ metadata, sẽ được tạo trước await để thấy model đang xử lý.
        self.parts = {key: 0 if isinstance(messages, list) else None for key in ("system_bytes", "history_bytes", "current_bytes")}  # Wrapper không cung cấp payload phải để chưa đo, không hiện 0 byte giả.
        rows = messages if isinstance(messages, list) else []  # Các đường audio có thể không có messages.
        conversation = [row for row in rows if isinstance(row, dict) and row.get("role") not in ("system", "developer")]  # Xác định tin cuối mà không sao chép nội dung.
        last = conversation[-1] if conversation else None  # Grader system-only không bị tính nhầm là câu hỏi học sinh.
        for row in rows:  # Đếm một lần trên payload thực tế, không trên toàn lịch sử đã lưu.
            if not isinstance(row, dict):  # Không suy ra kích thước từ message sai cấu trúc.
                self.parts = {key: None for key in self.parts}  # Không tô số 0 khi chưa hiểu đủ payload.
                continue  # Không để quan trắc làm lỗi call gốc.
            key = "system_bytes" if row.get("role") in ("system", "developer") else "current_bytes" if row is last else "history_bytes"  # Phân biệt phần gây phình request.
            if not isinstance(row.get("content"), str):  # Nội dung ảnh/audio hoặc multipart chưa được đếm ở đây.
                self.parts[key] = None  # UI hiện chưa đo phần này, không biến thành 0 byte hoặc token giả.
            elif self.parts[key] is not None:  # Phần đã có dữ liệu không hiểu đủ vẫn giữ chưa đo.
                self.parts[key] += len(row["content"].encode("utf-8"))  # Chỉ giữ con số, không giữ văn bản.

    def nhan_usage(self, result):  # Có thể gọi nhiều lần khi SDK gửi usage ở chunk cuối.
        usage = getattr(result, "usage", None) or getattr(result, "usage_metadata", None) or getattr(getattr(result, "x_groq", None), "usage", None)  # Chỉ đọc usage nếu SDK thực sự cung cấp, kể cả chunk cuối Groq.
        if usage is None:  # Thiếu số liệu là tình trạng bình thường ở một số stream.
            return  # Không thay số chưa biết thành số 0.
        read = usage.get if isinstance(usage, dict) else lambda name, default=None: getattr(usage, name, default)  # Chỉ đọc trường được cho phép.
        incoming = so_nguyen(read("prompt_tokens", read("prompt_token_count")))  # Token đầu vào thực do provider báo.
        outgoing = so_nguyen(read("completion_tokens", read("candidates_token_count")))  # Không đoán output từ độ dài câu trả lời.
        total = so_nguyen(read("total_tokens", read("total_token_count")))  # Total có thể bao gồm reasoning token nên giữ riêng.
        if incoming is not None or outgoing is not None or total is not None:  # Chỉ đánh dấu có usage khi có ít nhất một số thật.
            self.usage = {"input": incoming, "output": outgoing, "total": total}  # Không giữ nguyên object response.


class BoDieuHanhAI:  # Bộ nhớ vận hành có giới hạn; các kiểm soát SOS vẫn nằm ở module an toàn hiện hữu.
    def __init__(self, max_sessions=200, ttl_seconds=1800):  # 200 lượt/30 phút là trần vận hành ban đầu, không phải cache câu trả lời.
        self.lock = threading.RLock()  # Khóa chỉ bảo vệ phép đọc/ghi ngắn, không nằm quanh await hoặc gửi mạng.
        self.current = ContextVar("han_admin_session_" + uuid.uuid4().hex, default=None)  # Các instance test không dùng lẫn ngăn context.
        self.stage = ContextVar("han_admin_stage_" + uuid.uuid4().hex, default=None)  # Biết wire-call thuộc bước nào mà không xem câu hỏi.
        self.sessions = OrderedDict()  # Lượt cũ nhất được loại trước khi vượt ngân sách.
        self.max_sessions, self.ttl = max_sessions, ttl_seconds  # Giới hạn cả số lượng lẫn thời gian lưu metadata.
        self.models = OrderedDict()  # Tối đa 32 model đã cấu hình, không phình theo chuỗi do client gửi.
        self.config, self.revision, self.epochs = dict(CAU_HINH_GOC), 0, {}  # Chỉ cấu hình và số phiên ngữ cảnh, không chứa lịch sử.
        self.path, self.warning = None, None  # Chưa cấu hình đường dẫn thì không ghi file khi import.
        self.defaults = {"recent_turns": 4, "rag_top_k": 3, "rag_chars": None}  # Main thay bằng mặc định thật của ứng dụng lúc ghép.
        self.boot = time.monotonic()  # Nhận biết tiến trình khởi động lại khi so số liệu RAM.
        self.cpu_sample = None  # Mẫu đầu chưa có khoảng thời gian để tính CPU phần trăm.
        self.key_so = ContextVar("han_key_so_" + uuid.uuid4().hex, default=None)  # Số thứ tự key Groq vừa dùng cho lượt gọi hiện tại (key_manager ghi vào).
        self.telemetry_sink = None  # Hàm do main.py gắn vào để lưu nhật ký từng lượt gọi mô hình xuống đĩa.

    def cau_hinh(self, path, defaults=None):  # Main gọi một lần sau khi DATA_DIR và giá trị môi trường đã được xác định.
        with self.lock:  # Không để admin đọc cấu hình nửa cũ nửa mới.
            self.path = Path(path)  # Đây là đường dẫn server tự chọn, không lấy từ request.
            self.defaults.update(defaults or {})  # Không sửa cấu hình chat đang chạy chỉ vì vừa cài dashboard.
            if not self.path.exists():  # Cài lần đầu giữ nguyên chính sách cũ.
                return  # Không tự ghi cấu hình mới xuống production.
            try:  # File sai định dạng không được làm ứng dụng chết lúc import.
                if self.path.stat().st_size > 1_000_000:  # Không đọc file cấu hình bị phình không giới hạn.
                    raise ValueError("config_too_large")  # Chỉ hiện nhãn lỗi, không hiện nội dung file.
                data = json.loads(self.path.read_text(encoding="utf-8"))  # Không có API key hoặc câu chat trong schema này.
                self.config = self.kiem_tra_cau_hinh(data["config"])  # Kiểm tra cả cấu hình nạp lại sau restart.
                self.revision = so_nguyen(data["revision"])  # Không nhận phiên bản âm hoặc Boolean.
                epochs = data.get("epochs", {})  # Chỉ lưu số phiên mới của từng tài khoản.
                if self.revision is None or not isinstance(epochs, dict) or len(epochs) > 5000:  # Giữ ngân sách và cấu trúc đơn giản.
                    raise ValueError("config_invalid")  # Không âm thầm bỏ mất dấu đặt lại ngữ cảnh.
                if any(not isinstance(k, str) or len(k) > 120 or so_nguyen(v) is None for k, v in epochs.items()):  # Không dùng dữ liệu tùy ý làm metadata tài khoản.
                    raise ValueError("epochs_invalid")  # Không log tên hoặc giá trị sai.
                self.epochs = epochs  # Chỉ nhận sau khi toàn bộ bản lưu hợp lệ.
            except (OSError, ValueError, KeyError, TypeError):  # Cấu hình hỏng phải được thấy rõ trong dashboard.
                self.config, self.revision, self.epochs = dict(CAU_HINH_GOC), 0, {}  # Giữ app chạy bằng chính sách gốc, không tự sửa file hỏng.
                self.warning = "config_unreadable"  # API sẽ chặn ghi cho đến khi người duy trì xem xét file cũ.

    @staticmethod  # Kiểm tra độc lập để unit test không cần app hoặc SDK.
    def kiem_tra_cau_hinh(data):  # Danh sách cho phép không có trường sửa safety, key hay quyền admin.
        if not isinstance(data, dict) or set(data) != set(CAU_HINH_GOC):  # Không chấp nhận trường lạ do client cài thêm.
            raise ValueError("invalid_config_fields")  # Router trả HTTP 422 với mã cố định.
        limits = {"recent_turns": (1, 6), "rag_top_k": (1, 5), "rag_chars": (1000, 12000)}  # Không vượt trần RAG hiện có hoặc cho prompt vô hạn.
        for key, (minimum, maximum) in limits.items():  # Kiểm tra từng thanh điều chỉnh riêng.
            value = data[key]  # None có nghĩa khôi phục giá trị kế thừa của ứng dụng.
            if value is not None and (type(value) is not int or not minimum <= value <= maximum):  # Không nhận NaN, float, bool hoặc chuỗi.
                raise ValueError("invalid_config_value")  # Không phản chiếu giá trị sai ra log.
        if data["conversation_mode"] not in ("auto", "small", "main"):  # Chỉ chọn giữa các model mà Hân đã có.
            raise ValueError("invalid_conversation_mode")  # Không cho admin UI tiêm ID model chưa được kiểm thử.
        return dict(data)  # Tạo bản sao, không giữ object request có thể bị sửa tiếp.

    def _luu(self, config, revision, epochs):  # Ghi bản mới thành công rồi mới đổi cấu hình RAM.
        if self.warning or self.path is None:  # Không đè file đang hỏng hoặc ghi vào nơi chưa cấu hình.
            raise ValueError("config_storage_unavailable")  # Giữ bản cũ và báo lỗi rõ cho admin.
        self.path.parent.mkdir(parents=True, exist_ok=True)  # Chỉ tạo thư mục dữ liệu mà server đã lựa chọn.
        temporary = self.path.with_name(self.path.name + "." + uuid.uuid4().hex + ".tmp")  # Hai lần ghi không dùng chung file tạm.
        try:  # Lỗi đĩa không được làm RAM hiển thị cấu hình chưa lưu được.
            with temporary.open("x", encoding="utf-8") as handle:  # Không mở file cũ theo chế độ xóa nội dung.
                json.dump({"version": 1, "config": config, "revision": revision, "epochs": epochs}, handle, ensure_ascii=False)  # Schema không chứa chat, key hoặc token đăng nhập.
                handle.flush()  # Đẩy dữ liệu từ bộ đệm Python trước khi đổi tên.
                os.fsync(handle.fileno())  # Giảm nguy cơ file mới chưa được ghi đủ khi tiến trình dừng.
            temporary.replace(self.path)  # Bản cũ chỉ được thay khi bản mới đã ghi xong.
        finally:  # Không để file tạm tích lũy sau khi lỗi.
            temporary.unlink(missing_ok=True)  # Không đụng file cấu hình chính nếu chưa replace thành công.

    def luu_cau_hinh(self, data, expected_revision):  # Chỉ router admin đã xác thực được phép gọi hàm này.
        checked = self.kiem_tra_cau_hinh(data)  # Kiểm tra toàn bộ trước khi bắt đầu ghi.
        with self.lock:  # So phiên bản và ghi là cùng một thao tác trong một worker.
            if type(expected_revision) is not int or expected_revision != self.revision:  # Không cho tab cũ ghi đè tab mới.
                raise XungDotCauHinh("config_revision_conflict")  # UI phải tải lại và để người dùng xem thay đổi.
            if checked != self.config:  # Không ghi đĩa nếu dữ liệu thực sự không thay đổi.
                revision = self.revision + 1  # Tăng sau mỗi lần đổi cấu hình có hiệu lực.
                self._luu(checked, revision, self.epochs)  # Ghi thành công mới áp dụng cho lượt chat mới.
                self.config, self.revision = checked, revision  # Các lượt đang xử lý vẫn dùng snapshot đã chụp.
            return self.doc_cau_hinh()  # Trả cấu hình thật để UI cập nhật phiên bản mới.

    def doc_cau_hinh(self):  # Có thể được gọi từ snapshot khi lock đã giữ, nên dùng RLock.
        with self.lock:  # Trả cùng một phiên bản ở mọi trường.
            effective = dict(self.defaults)  # Bắt đầu từ mặc định thật của app.
            effective.update({k: v for k, v in self.config.items() if v is not None})  # Chỉ đè các lựa chọn admin đã lưu.
            return {"revision": self.revision, "values": dict(self.config), "effective": effective, "warning": self.warning}  # Không trả đường dẫn dữ liệu hoặc biến môi trường.

    def phien_ngu_canh(self, username):  # Người dùng chỉ được đọc số phiên của chính mình qua router đã xác thực.
        with self.lock:  # Tránh đọc giữa lúc admin đang cập nhật.
            return self.epochs.get(username, 0)  # Tài khoản chưa đặt lại luôn bắt đầu ở 0.

    def dat_lai_ngu_canh(self, username, expected_epoch):  # Không đọc hoặc xóa lịch sử; chỉ yêu cầu app mở ngữ cảnh mới.
        with self.lock:  # Hai lần bấm cùng số phiên chỉ một lần có hiệu lực.
            current = self.epochs.get(username, 0)  # Không lấy username từ dữ liệu học sinh chưa được xác thực.
            if type(expected_epoch) is not int or current != expected_epoch:  # Chống lặp thao tác khi response bị mất.
                raise XungDotCauHinh("context_revision_conflict")  # Không tự retry POST theo kiểu tạo tác dụng phụ lần nữa.
            if username not in self.epochs and len(self.epochs) >= 5000:  # Không để cấu hình tăng mãi theo tài khoản giả.
                raise ValueError("context_registry_full")  # Người duy trì cần xem xét thay vì tự xóa dấu cũ.
            epochs = dict(self.epochs)  # Bản đang dùng vẫn nguyên vẹn nếu ghi đĩa lỗi.
            epochs[username] = current + 1  # Không thay cây, ký ức hoặc nội dung lịch sử.
            self._luu(self.config, self.revision, epochs)  # Lưu để restart không tự phục hồi ngữ cảnh đã yêu cầu bỏ.
            self.epochs = epochs  # Chỉ công bố số phiên sau khi ghi thành công.
            return epochs[username]  # UI gửi lại số mới để người dùng biết thao tác đã được ghi nhận.

    def dang_ky_model(self, provider, model, role, configured):  # Main đăng ký từ cấu hình server, không nhận registry do browser gửi.
        key = provider + ":" + nhan_model(model)  # Một model dùng hai vai trò vẫn chỉ một thẻ.
        with self.lock:  # Registry có thể được đọc trong lúc worker khởi tạo.
            if key not in self.models and len(self.models) >= 32:  # Giữ trần ngay cả nếu module khác cấu hình quá nhiều tên.
                return  # Không tăng bộ nhớ theo giá trị ngoài danh sách ban đầu.
            row = self.models.setdefault(key, {"key": key, "provider": provider, "model": nhan_model(model), "roles": [], "configured": bool(configured), "last_observed_at": None, "last_result": "unknown", "last_error": None, "last_http_status": None, "latencies": deque(maxlen=50), "calls": 0, "failures": 0, "active_calls": 0})  # Chỉ metadata, không có key hoặc response text.
            if role not in row["roles"]:  # Router và vision có thể dùng chung một Qwen.
                row["roles"].append(role)  # Hiển thị đầy đủ vai trò thay vì đếm trùng model.

    def _purge(self):  # Chỉ gọi khi đã giữ lock để snapshot không thấy dữ liệu nửa bị xóa.
        cutoff = time.time() - self.ttl  # Metadata hết hạn được loại ngay ở lần đọc/ghi kế tiếp.
        for key, row in list(self.sessions.items()):  # Tối đa max_sessions nên lượt quét luôn có giới hạn.
            if row["created_at"] < cutoff and row["ended"]:  # Không xóa lượt còn đang chạy chỉ vì model đang chờ lâu.
                self.sessions.pop(key, None)  # Không có dữ liệu chat để phải lưu lịch sử vận hành lâu dài.
        while len(self.sessions) > self.max_sessions:  # Bảo đảm trần cả khi tất cả lượt chưa kết thúc.
            self.sessions.popitem(last=False)  # Bỏ telemetry cũ không hủy công việc chat thật.

    def gan_tai_khoan(self, username, client_epoch=0):  # Main chỉ gọi sau khi _require_account đã xác thực xong.
        row = self.current.get()  # Lấy đúng ngăn metadata của lượt chat hiện tại.
        if row is None:  # Hàm gọi độc lập trong test/greeting không trở thành phiên học sinh giả.
            return  # Không tự tạo actor từ nội dung request.
        with self.lock:  # Chỉ đặt tài khoản một lần trong cùng lượt.
            row["username"] = username  # Tên tài khoản là metadata admin đã được phép quản lý, không phải câu chat.
            row["recent_safety"] = any(other["username"] == username and other["safety_sensitive"] is True for other in self.sessions.values() if time.time() - other["created_at"] <= self.ttl)  # Hoãn tối ưu/reset khi cửa sổ trước vừa có tín hiệu nguy cơ.
            row["server_epoch"] = self.epochs.get(username, 0)  # Số phiên chính thức luôn do server quyết định.
            row["client_epoch"] = client_epoch if type(client_epoch) is int and client_epoch == row["server_epoch"] else 0  # Số phiên client tự đặt cao hơn không được coi là đã đồng bộ.
            self.sessions[row["id"]] = row  # Lượt chưa xác thực không bao giờ vào bảng hoạt động.
            self._purge()  # Không giữ metadata vô hạn theo số request.

    def theo_doi_chat(self, fn):  # Decorator đặt ngay dưới @app.post, không thay xác thực hoặc logic nghiệp vụ.
        @functools.wraps(fn)  # FastAPI và người đọc vẫn thấy chữ ký hàm chat gốc.
        async def wrapped(*args, **kwargs):  # Một context mới cho đúng một lời gọi chat, kể cả được stream gọi nội bộ.
            now = time.time()  # Thời điểm thật để API hiển thị mới/cũ.
            row = {"id": uuid.uuid4().hex[:16], "username": None, "created_at": now, "started": time.perf_counter(), "ended": False, "status": "running", "elapsed_ms": None, "settings": self.doc_cau_hinh()["values"], "safety_sensitive": None, "client_epoch": 0, "server_epoch": 0, "context_reset_applied": False, "fallback_used": None, "calls": 0, "retry_calls_observed": 0, "usage_calls": 0, "input_tokens": 0, "output_tokens": 0, "total_tokens": 0, "token_fields": {"input": 0, "output": 0, "total": 0}, "rag": None, "events": deque(maxlen=32), "stages": {key: {"status": "not_observed", "ms": None, "visits": 0, "active": 0} for key in CAC_BUOC}}  # Không có prompt, response, IP, assessment text hoặc reasoning.
            token = self.current.set(row)  # Task con/to_thread nhận đúng context của lượt này.
            try:  # Luôn dọn context kể cả khi auth, SDK hoặc người dùng đóng tab gây lỗi.
                result = await fn(*args, **kwargs)  # Chỉ thực thi chat một lần, không retry tác dụng phụ.
                row["fallback_used"] = bool(getattr(result, "fallback_used", False))  # Phân biệt HTTP thành công với đáp án dự phòng.
                row["status"] = "fallback" if row["fallback_used"] else "completed"  # Không gọi local fallback là model thành công.
                row["stages"]["delivery"] = {"status": "done", "ms": None, "visits": 1, "active": 0}  # Mốc hàm chat trả kết quả, chưa phải browser đã đọc hoặc phát âm thanh xong.
                return result  # Không sửa ChatResponse hoặc quyền đọc lịch sử.
            except BaseException as error:  # CancelledError cũng cần đóng metadata, rồi ném tiếp.
                row["status"] = "cancelled" if isinstance(error, asyncio.CancelledError) else "error"  # Không giữ exception có thể chứa chat.
                raise  # Giữ nguyên xử lý lỗi của app.
            finally:  # Không để lượt đã hoàn tất trông như vẫn đang chạy mãi.
                with self.lock:  # Chốt số liệu ngắn, không làm I/O trong khóa này.
                    row["ended"] = True  # Task nền đến muộn sẽ không sửa lại phiên đã đóng.
                    row["elapsed_ms"] = round((time.perf_counter() - row["started"]) * 1000, 2)  # Đây là thời gian hàm chat, chưa phải toàn thời gian browser phát âm thanh.
                    for stage in row["stages"].values():  # Bước không được đi qua phải khác bước đã thành công.
                        if stage["status"] == "not_observed":  # Không tạo phần trăm hoàn thành giả.
                            stage["status"] = "not_observed"  # UI ghi “không ghi nhận”, không tự suy đoán đã chạy.
                self.current.reset(token)  # Không để lượt chat tiếp theo nhận nhầm actor/config.
        wrapped.__signature__ = inspect.signature(fn, eval_str=True)  # Resolve annotation bằng globals của hàm gốc để FastAPI không thiếu ChatRequest.
        return wrapped  # Dùng lại code chat gốc qua một lớp đo nhỏ.

    def _buoc_bat_dau(self, name):  # Ghi sáng đèn khi bước thật sự bắt đầu.
        row = self.current.get()  # Không gắn các lời gọi nền độc lập vào tài khoản trước đó.
        if row is None or row["ended"] or name not in CAC_BUOC:  # Chỉ nhận tên bước trong schema cố định.
            return None  # Quan trắc không quyết định có chạy nghiệp vụ hay không.
        with self.lock:  # Cập nhật số lần vào bước, hỗ trợ truy xuất bổ sung có giới hạn.
            item = row["stages"][name]  # Đèn của đúng bước đang được thực thi.
            item["visits"] += 1  # Không nhầm nhiều lần dùng cùng model thành nhiều model độc lập.
            item["active"] += 1  # Nhiều tác vụ song song vẫn có bộ đếm chính xác.
            item["status"] = "running"  # Browser chỉ sáng từ dữ liệu server, không dùng animation giả.
        return row  # Chỉ giữ tham chiếu metadata, không có câu hỏi.

    def _buoc_ket_thuc(self, row, name, started, result=None, error=None):  # Chốt bước và chỉ lấy vài giá trị cho phép.
        if row is None or row["ended"]:  # Bỏ cập nhật task nền đã tách khỏi chat.
            return  # Không hồi sinh trace đã hết hạn.
        with self.lock:  # Đóng từng nhịp đo, không giữ khóa trong model call.
            item = row["stages"][name]  # Tên đã được kiểm tra lúc bắt đầu.
            item["active"] = max(0, item["active"] - 1)  # Không để số âm khi cleanup chạy.
            item["ms"] = round((item["ms"] or 0) + (time.perf_counter() - started) * 1000, 2)  # Tổng thời gian quan sát của các lần vào bước.
            item["status"] = "running" if item["active"] else "error" if error is not None else "done"  # “done” nghĩa bước trả về, không bảo đảm grader chấm đạt.
            if name == "safety" and isinstance(result, dict):  # Không lưu nhãn nguy cơ chi tiết vào bảng hiệu năng.
                self.nhan_an_toan(result)  # Lớp đánh giá sau có thể nâng mức bảo vệ, không tự hạ nó trong cùng lượt.

    def nhan_an_toan(self, result):  # Nhận kết quả bộ lọc có sẵn, không tự phân loại tâm lý bằng module hiệu năng.
        row = self.current.get()  # Chỉ áp cho đúng lượt đang được theo dõi.
        if row is None or row["ended"] or not isinstance(result, dict):  # Thiếu dữ liệu thì giữ trạng thái chưa biết hoặc nhạy cảm.
            return  # Không tự cho phép cắt context từ kết quả lạ.
        assessment = result.get("crisis", result)  # Agent trả state, assess_crisis trả dict trực tiếp.
        assessment = assessment if isinstance(assessment, dict) else {}  # Chặn lỗi schema làm hỏng request chat.
        tier = result.get("safety_tier", assessment.get("safety_tier", assessment.get("tier", "none")))  # Tôn trọng phân tầng bổ sung của agent.
        known_safe = assessment.get("level") == "none" and tier == "none" and result.get("safety_passed") is not False and not assessment.get("alert") and not assessment.get("blocked")  # Dict rỗng hoặc hard gate đều không được coi là an toàn.
        with self.lock:  # Chỉ cập nhật cờ nội bộ, không xuất assessment hoặc nội dung vào dashboard.
            row["safety_sensitive"] = row["safety_sensitive"] is True or not known_safe  # Một kết quả none đến muộn không xóa tín hiệu nguy cơ đã có.

    def do_buoc(self, name):  # Decorator dùng cho các hàm an toàn/RAG/model/finalize thực đang tồn tại.
        def decorate(fn):  # Chỉ thêm phép đo quanh thân hàm, không sửa thuật toán của node.
            if inspect.iscoroutinefunction(fn):  # Hàm async phải được await và trả exception nguyên vẹn.
                @functools.wraps(fn)  # Giữ introspection cho graph và unit test.
                async def async_wrapped(*args, **kwargs):  # Không tạo task nền bổ sung chỉ để vẽ pipeline.
                    row, started = self._buoc_bat_dau(name), time.perf_counter()  # Cùng một đồng hồ để đo bước thật.
                    token = self.stage.set(name)  # Wire-call biết đang ở bước nào, không đọc prompt.
                    try:  # Không để lỗi quan sát biến thành retry nghiệp vụ.
                        result = await fn(*args, **kwargs)  # Thực hiện đúng node gốc một lần.
                    except BaseException as error:  # Phải kết thúc đèn khi bị hủy/lỗi.
                        self._buoc_ket_thuc(row, name, started, error=error)  # Chỉ ghi lỗi theo trạng thái, không lưu exception.
                        raise  # Fallback/SOS hiện hữu vẫn quyết định câu trả lời.
                    else:  # Chỉ lấy số đo sau khi node đã trả về.
                        self._buoc_ket_thuc(row, name, started, result=result)  # Không sao chép state chứa câu chat vào telemetry.
                        return result  # Không thay kết quả grade hoặc safety.
                    finally:  # Context bước lồng nhau được phục hồi chính xác.
                        self.stage.reset(token)  # Task kế tiếp không bị gắn nhầm tên bước.
                return async_wrapped  # Graph vẫn nhận coroutine như trước.
            @functools.wraps(fn)  # Hàm sync vẫn được chạy trong to_thread nếu caller đang dùng nó.
            def sync_wrapped(*args, **kwargs):  # Không đưa xử lý nặng vào event loop.
                row, started = self._buoc_bat_dau(name), time.perf_counter()  # Metadata theo context đã được to_thread sao chép.
                token = self.stage.set(name)  # Không dùng một biến toàn cục cho mọi học sinh.
                try:  # Bao đúng hàm gốc để đo, không nuốt lỗi.
                    result = fn(*args, **kwargs)  # Không gọi lại khi lỗi.
                except BaseException as error:  # Bước sync lỗi cũng tắt đèn đúng.
                    self._buoc_ket_thuc(row, name, started, error=error)  # Không ghi traceback hay nội dung đầu vào.
                    raise  # Giữ nhánh lỗi của caller.
                else:  # Thành công chỉ có nghĩa đã thực thi xong bước.
                    self._buoc_ket_thuc(row, name, started, result=result)  # Không tự nhận chất lượng RAG đạt.
                    return result  # Trả đúng dữ liệu cũ.
                finally:  # Phục hồi tên bước sau lời gọi lồng nhau.
                    self.stage.reset(token)  # Ngữ cảnh không lẫn giữa các thread.
            return sync_wrapped  # Không đổi hàm thường thành coroutine.
        return decorate  # Caller chọn tên bước tường minh tại chỗ gọi thật.

    @contextmanager  # Đo đến hết khối with, phù hợp cả stream có nhiều chunk.
    def lan_goi(self, provider, model, messages=None, scope="sdk_call", attempt=0):  # Caller chỉ đặt khối này sau khi đã nhận vé gọi AI.
        measurement = LuotDo(self, provider, model, messages, scope, attempt)  # Đếm byte rồi bỏ tham chiếu văn bản.
        self._bat_dau_lan_goi(measurement)  # Có metadata đang chạy ngay trước await, không phải chờ model trả xong mới thấy tên.
        error = None  # Chưa có lỗi khi mới chuẩn bị gửi.
        try:  # Không retry hoặc sửa tham số SDK tại lớp đo.
            yield measurement  # Caller có thể đưa usage thực vào sau khi nhận response/chunk cuối.
        except BaseException as caught:  # Ghi nhận cả lần hủy mà không nuốt nó.
            error = caught  # Chỉ giữ tạm trong stack đang xử lý, không đưa vào bảng hoạt động.
            raise  # Tầng fallback/circuit hiện hữu tiếp tục xử lý.
        finally:  # Kết thúc đúng cả khi caller return bên trong with.
            self._ghi_lan_goi(measurement, error)  # Chỉ trích các số và nhãn cho phép.

    def _bat_dau_lan_goi(self, measurement):  # Ghi nhận một attempt thực được caller chuẩn bị gọi qua SDK/wrapper.
        self.key_so.set(None)  # Xóa số key của lượt trước để không gán nhầm (Gemini không có số key).
        row = self.current.get()  # Actor đã được main gắn sau xác thực.
        key = measurement.provider + ":" + measurement.model  # Không chứa key hoặc URL request.
        with self.lock:  # Không giữ lock trong khi model đang trả lời.
            model = self.models.get(key)  # Không tạo thêm model từ chuỗi do browser gửi.
            if model is not None:  # Chỉ model trong registry mới có thẻ sức khỏe.
                model["calls"] += 1  # Lượt đang xử lý cũng được tính là call đã bắt đầu.
                model["active_calls"] += 1  # UI thấy model đang phục vụ, khác với đã hoàn tất.
            if row is None or row["ended"]:  # Call nền độc lập chỉ góp số đo model chung.
                return  # Không gán sai vào tài khoản vừa kết thúc.
            row["calls"] += 1  # Số call đã bắt đầu, có cả retry quan sát được.
            row["retry_calls_observed"] += int(measurement.retry is True)  # Không đoán retry ẩn của Gemini service.
            event = {"model": measurement.model, "provider": measurement.provider, "stage": self.stage.get(), "scope": measurement.scope, "retry": measurement.retry, "state": "running", "started_at": time.time(), "ms": None, "error": None, "http_status": None, **measurement.parts}  # Không có nội dung chat hoặc reasoning.
            measurement.event = event  # Chỉ tham chiếu metadata để cập nhật tại thời điểm kết thúc.
            row["events"].append(event)  # Deque giới hạn 32 event/lượt.

    def _ghi_lan_goi(self, measurement, error):  # Bản bọc: chạy ghi nhận gốc rồi lưu thêm nhật ký bền cho Admin.
        self._ghi_lan_goi_goc(measurement, error)  # Giữ nguyên toàn bộ logic đo cũ.
        sink = self.telemetry_sink  # Hàm lưu nhật ký (None nếu main.py chưa gắn).
        if sink is None:  # Chưa gắn thì thôi.
            return  # Không làm gì thêm.
        try:  # Lưu nhật ký lỗi không được làm hỏng cuộc chat.
            row = self.current.get()  # Lượt chat đang chạy (có thể None với tác vụ nền).
            usage = measurement.usage or {}  # Usage thật do nhà cung cấp báo (có thể trống).
            kind, status = loai_loi(error) if error is not None else (None, None)  # Loại lỗi và mã HTTP nếu có.
            sink({  # Gửi một bản ghi chỉ có số liệu kỹ thuật, không có nội dung chat.
                "at": time.time(),  # Thời điểm kết thúc lượt gọi.
                "username": row["username"] if row else None,  # Tên tài khoản (main.py sẽ đổi thành mã HS-).
                "provider": measurement.provider,  # Nhà cung cấp: groq hoặc gemini.
                "model": measurement.model,  # Tên mô hình đã xử lý.
                "key_so": self.key_so.get(),  # Key số mấy (chỉ có với Groq).
                "ms": round((time.perf_counter() - measurement.started) * 1000, 2),  # Thời gian phản hồi thực tế (ms).
                "tokens": usage.get("total"),  # Số token tiêu thụ (None nếu nhà cung cấp không báo).
                "retry": measurement.retry is True,  # True nếu đây là lần thử lại sang key/lần khác (chuyển tuyến).
                "error": kind,  # Loại lỗi (None nếu thành công).
                "http": status,  # Mã HTTP nếu SDK báo.
            })  # Hết bản ghi.
        except Exception:  # Mọi lỗi ghi nhật ký.
            pass  # Bỏ qua để chat vẫn chạy.

    def _ghi_lan_goi_goc(self, measurement, error):  # Một wire-call chỉ ghi một lần; retry là wire-call mới.
        elapsed = round((time.perf_counter() - measurement.started) * 1000, 2)  # Không cộng thời gian backoff vào thời gian model.
        kind, status = loai_loi(error) if error is not None else (None, None)  # Thành công không tự điền HTTP 200 nếu SDK không trả nó.
        row = self.current.get()  # Các call nền vẫn góp sức khỏe model nhưng không gán sai học sinh.
        key = measurement.provider + ":" + measurement.model  # Chỉ model đã đăng ký mới được giữ bộ đếm dài hơn lượt này.
        with self.lock:  # Mọi phép cộng chỉ là metadata nhỏ.
            model = self.models.get(key)  # Không tự thêm tên từ request.
            if model is not None:  # Registry main có thể chưa biết tên Gemini Live, khi đó không đoán ID.
                model["active_calls"] = max(0, model["active_calls"] - 1)  # Dọn đếm đang chạy cả khi stream bị hủy.
                model["failures"] += int(error is not None)  # Phân biệt provider có lỗi với HTTP request ứng dụng thành công.
                model["latencies"].append(elapsed)  # Tối đa 50 mẫu mỗi model.
                model.update(last_observed_at=time.time(), last_result="error" if error is not None else "success", last_error=kind, last_http_status=status)  # Không lưu thông điệp lỗi.
            if row is None or row["ended"]:  # Không cập nhật phiên đã chốt bằng tác vụ học nền.
                return  # Chỉ còn thống kê sức khỏe model phía trên.
            event = measurement.event  # Cập nhật event đã hiện lúc bắt đầu, không đếm đôi.
            if event is None:  # Không có actor hợp lệ lúc bắt đầu thì không tự gán tài khoản sau đó.
                return  # Chỉ thống kê model chung đã được đóng phía trên.
            event.update(ms=elapsed, error=kind, http_status=status, state="error" if error is not None else "done")  # Timeout vẫn giữ status None nếu SDK không báo HTTP.
            usage = measurement.usage  # Usage đã được rút chỉ còn số nguyên ở LuotDo.
            if usage is not None:  # Giữ riêng trường đã quan sát, không cộng số chưa biết.
                row["usage_calls"] += 1  # UI hiện độ phủ usage thay vì coi tổng chưa đủ là tổng đầy đủ.
                for source, target in (("input", "input_tokens"), ("output", "output_tokens"), ("total", "total_tokens")):  # Không nhầm token output với tổng có reasoning.
                    if usage[source] is not None:  # Giá trị 0 thật vẫn được giữ.
                        row[target] += usage[source]  # Cộng các call sinh/chấm/retry đã có usage.
                        row["token_fields"][source] += 1  # Biết trường nào còn thiếu.
                event["usage"] = dict(usage)  # Không dùng object SDK gốc.

    def _settings(self):  # Lượt đang chạy dùng snapshot, không bị admin đổi chính sách giữa chừng.
        row = self.current.get()  # Chỉ các request chat đã được bọc mới dùng điều chỉnh.
        return row["settings"] if row is not None and not row["ended"] else CAU_HINH_GOC  # Tác vụ khác giữ chính sách cũ.

    def cho_phep_cat(self):  # Không để nút tối ưu của admin cắt ngữ cảnh khi chưa đánh giá an toàn.
        row = self.current.get()  # Cờ này chỉ nằm trong context, không đưa vào telemetry công khai.
        return row is not None and row["safety_sensitive"] is False and not row.get("recent_safety", False)  # Mọi mức nguy cơ, lịch sử nguy cơ gần và trạng thái chưa biết đều giữ nguyên luồng cũ.

    def gioi_han_lich_su(self, original):  # Chỉ cắt bản gửi model, không xóa lịch sử tài khoản.
        value = self._settings()["recent_turns"]  # None là kế thừa chính sách trước bản vá.
        return min(original, value * 2) if value is not None and self.cho_phep_cat() else original  # Giữ đủ cặp user/assistant và không nới trần cũ.

    def gioi_han_top_k(self, original):  # Đây là trần, không ép mọi request phải truy xuất RAG.
        value = self._settings()["rag_top_k"]  # Client hiện gửi top_k=1 vẫn được giữ 1.
        return min(original, value) if value is not None and self.cho_phep_cat() else original  # Không giảm ngữ cảnh SOS khi chưa xác minh an toàn.

    def cat_context(self, contexts):  # Chạy sau retrieve, trước khi đưa tài liệu vào model.
        value = self._settings()["rag_chars"] if self.cho_phep_cat() else None  # Admin chủ động chọn giới hạn mới thì mới cắt.
        remaining, selected, truncated = value, [], False  # Không sửa các record đang nằm trong cache retrieval.
        limit = self.gioi_han_top_k(len(contexts))  # Legacy có thể retrieve song song safety; vẫn áp trần trước khi gửi sang model.
        for original in contexts[:limit]:  # Giữ đúng thứ tự nguồn mà hybrid retrieval đã chọn.
            text = str(original.get("text", ""))  # Chỉ dùng tạm trong hàm, không đưa vào bảng số liệu.
            if remaining is not None and remaining <= 0:  # Đã hết ngân sách thì không thêm tài liệu tiếp.
                truncated = True  # UI phải thấy đã cắt context khi admin hạ giới hạn.
                break  # Không tự gọi query mở rộng để bù rồi vượt ngân sách.
            item = dict(original)  # Tách bản gửi để cache và dữ liệu nguồn không bị sửa.
            if remaining is not None and len(text) > remaining:  # Chỉ rút đoạn thật sự vượt mức được admin chọn.
                item["text"] = text[:remaining]  # Không thay nguồn/trang/citation bằng thông tin bịa.
                item["metadata"] = {**(item.get("metadata") or {}), "admin_context_truncated": True}  # Ghi rõ bằng chứng bị rút để kiểm tra chất lượng.
                truncated = True  # Không âm thầm gọi đây là cùng một context đầy đủ.
            selected.append(item)  # Metadata nguồn và ưu tiên vẫn đi cùng đoạn đã chọn.
            if remaining is not None:  # None nghĩa giữ hoàn toàn độ dài cũ.
                remaining -= len(item.get("text", ""))  # Ngân sách ký tự, không giả vờ là token của model.
        row = self.current.get()  # Ghi số liệu chỉ vào đúng lượt đã truy xuất.
        if row is not None and not row["ended"]:  # Không giữ dữ liệu từ call nền đã hết lượt.
            size = sum(len(str(item.get("text", "")).encode("utf-8")) for item in selected)  # Byte UTF-8 đo được, khác ký tự và token.
            with self.lock:  # Không lưu selected vào telemetry vì nó có nội dung nguồn.
                row["rag"] = {"documents": len(selected), "characters": sum(len(str(item.get("text", ""))) for item in selected), "utf8_bytes": size, "estimated_tokens": math.ceil(size / 4), "estimation": "utf8_bytes_div_4_rough", "truncated": truncated or limit < len(contexts)}  # Ước lượng thô phải gắn nhãn; cắt cả số đoạn cũng được ghi nhận.
        return selected  # Caller tiếp tục grade/citation như trước.

    def chon_model_hoi_thoai(self, selected, main_model, small_model, eligible=True):  # Chỉ hỗ trợ chuyển làn chat thường, không hạ model chấm RAG hoặc safety.
        mode = self._settings()["conversation_mode"]  # Bản cấu hình được chụp đầu lượt.
        if not eligible or not self.cho_phep_cat() or mode == "auto":  # Giữ quyết định router khi có nguy cơ/chưa biết an toàn.
            return selected  # Không giả vờ Gemini Pro/Flash là hai model đã cấu hình nếu source không có.
        return (small_model or main_model) if mode == "small" else main_model  # Chỉ dùng hai ID có sẵn phía server.

    def loc_ngu_canh(self, memory):  # Chặn client còn dùng phiên cũ sau khi admin yêu cầu ngữ cảnh mới.
        row = self.current.get()  # Không đọc lịch sử hoặc mã hóa của tài khoản từ module này.
        if row is None or row["client_epoch"] >= row["server_epoch"] or not self.cho_phep_cat():  # Safety và client đã mở phiên mới giữ luồng cũ.
            return memory  # Không sửa memory gốc chỉ vì mở dashboard.
        result = dict(memory)  # Chỉ thay bản ngữ cảnh đưa vào model, không ghi xóa dữ liệu.
        for key in ("recent", "memory_search"):  # Loại cửa sổ hội thoại cũ ở lượt từ client chưa cập nhật.
            result[key] = []  # Facts/preferences và quy trình bảo vệ học sinh vẫn được giữ.
        for key in ("conversation_summary", "conversation_facts"):  # Không để summary đưa lại hội thoại vừa yêu cầu bỏ.
            result[key] = ""  # Không đọc/hiển thị nội dung này cho admin.
        row["context_reset_applied"] = True  # Dashboard chỉ thấy đã áp cơ chế, không thấy nội dung đã bỏ.
        return result  # Client mới sẽ mở conversation mới và gửi đúng context_epoch.

    def _public_session(self, row):  # Danh sách cho phép là ranh giới riêng tư của API vận hành.
        elapsed = row["elapsed_ms"] if row["ended"] else round((time.perf_counter() - row["started"]) * 1000, 2)  # Lượt đang chạy vẫn có số giây thực.
        output = {key: copy.deepcopy(row[key]) for key in ("id", "username", "created_at", "ended", "status", "fallback_used", "calls", "retry_calls_observed", "usage_calls", "rag", "context_reset_applied")}  # Không xuất settings/assessment hoặc object bộ nhớ.
        output["elapsed_ms"] = elapsed  # Đây là tổng hàm chat, không phải tốc độ token đầu của browser.
        output["stages"] = {key: {field: value[field] for field in ("status", "ms", "visits")} for key, value in row["stages"].items()}  # Không xuất active counter nội bộ.
        output["events"] = list(copy.deepcopy(row["events"]))  # Chỉ các trường wire-call đã lọc từ đầu.
        output["tokens"] = {field: row[target] if row["token_fields"][field] else None for field, target in (("input", "input_tokens"), ("output", "output_tokens"), ("total", "total_tokens"))}  # Null nghĩa chưa đo; không biến thành 0.
        output["token_coverage"] = dict(row["token_fields"])  # UI biết số call có số liệu input/output/total.
        return output  # Không có endpoint để đọc prompt hoặc reply trong bảng này.

    def hoat_dong_tai_khoan(self, username):  # Router phải xác nhận admin và tài khoản tồn tại trước khi gọi.
        with self.lock:  # Snapshot cùng lúc để không trộn số liệu hai trạng thái.
            self._purge()  # Loại metadata đã hết TTL.
            rows = [self._public_session(row) for row in reversed(self.sessions.values()) if row["username"] == username][:20]  # Mỗi tài khoản tối đa 20 lượt được trả.
            return {"username": username, "context_epoch": self.epochs.get(username, 0), "sessions": rows}  # Không gọi API lịch sử để điền dữ liệu thiếu.

    def co_ngu_canh_nhay_cam(self, username):  # Chỉ dùng nội bộ để hoãn reset trong cửa sổ đang có tín hiệu an toàn.
        with self.lock:  # Không xuất cờ chi tiết vào API hiệu năng.
            self._purge()  # Cửa sổ metadata an toàn là cùng TTL vận hành đã công bố.
            return any(row["username"] == username and row["safety_sensitive"] is True for row in self.sessions.values())  # Không để một câu xác nhận ngắn làm mất ngữ cảnh nguy cơ vừa được ghi nhận.

    def tai_nguyen(self):  # Đo tiến trình hiện tại, không suy ra tổng RAM của dịch vụ Render.
        result = {"rss_mib": None, "peak_mib": None, "cpu_one_core_percent": None}  # Thiếu phép đo trên hệ điều hành khác phải hiện chưa có dữ liệu.
        try:  # Linux/Render cung cấp số RSS/HWM trực tiếp từ kernel.
            status = Path("/proc/self/status").read_text(encoding="utf-8")  # Chỉ đọc trạng thái chính tiến trình, không đọc môi trường hoặc file học sinh.
            for field, label in (("rss_mib", "VmRSS"), ("peak_mib", "VmHWM")):  # Phân biệt RAM hiện tại và đỉnh từ lúc PID khởi chạy.
                match = re.search(r"^" + label + r":\s+(\d+)\s+kB", status, re.MULTILINE)  # Không suy đoán đơn vị byte/token.
                if match:  # Windows hoặc file thiếu trường này sẽ giữ None.
                    result[field] = round(int(match.group(1)) / 1024, 2)  # Đổi kB của /proc sang MiB.
        except OSError:  # Phép đo RAM lỗi không được chặn bảng điều hành hoặc chat.
            pass  # Không ghi thông tin đường dẫn môi trường vào API.
        now, cpu = time.monotonic(), time.process_time()  # CPU là thời gian tiến trình, không phải thời gian chờ model.
        with self.lock:  # Hai tab polling không cập nhật mốc CPU chồng nhau.
            previous = self.cpu_sample  # Lấy mốc quan sát ngay trước đó.
            if previous is not None and now - previous[0] >= .2:  # Khoảng quá ngắn không cho số CPU ổn định.
                result["cpu_one_core_percent"] = round(max(0, (cpu - previous[1]) / (now - previous[0]) * 100), 2)  # Có thể trên 100 nếu nhiều thread CPU, không cắt để làm số đẹp.
            if previous is None or now - previous[0] >= .2:  # Không cho polling rất sát nhau phá mốc tính CPU.
                self.cpu_sample = (now, cpu)  # Không giữ chuỗi mẫu vô hạn trong RAM.
        return result  # Chỉ một góc nhìn tài nguyên tiến trình hiện tại.

    def snapshot(self):  # Chỉ được công khai qua route admin, không ghép vào /health công cộng.
        with self.lock:  # Giữ một góc nhìn nhất quán, thao tác luôn trên tập nhỏ đã giới hạn.
            self._purge()  # Dữ liệu hết hạn không được lưu chỉ vì không có chat mới.
            rows = list(self.sessions.values())  # Tối đa 200 lượt trong một worker.
            completed = [row for row in rows if row["ended"]]  # Lượt đang chạy không bị tính là latency đã hoàn tất.
            latencies = sorted(row["elapsed_ms"] for row in completed)  # Tính p95 trên cửa sổ hiện có, không gọi đó là load test.
            models = []  # Các thẻ model có nhãn cũ/mới rõ ràng.
            for row in self.models.values():  # Không đếm trùng ID được dùng ở nhiều vai trò.
                public = {key: copy.deepcopy(value) for key, value in row.items() if key != "latencies"}  # Không trả deque nội bộ.
                public["last_latency_ms"] = row["latencies"][-1] if row["latencies"] else None  # Chưa gọi thì chưa có độ trễ.
                public["stale"] = row["last_observed_at"] is None or time.time() - row["last_observed_at"] > 90  # Thành công cũ không chứng minh model đang online hiện tại.
                models.append(public)  # Thẻ chỉ dựa trên call thật đã quan sát.
            latest = [self._public_session(row) for row in reversed(rows)][:20]  # Danh sách toàn hệ thống vẫn có trần nhỏ.
            metrics = {"active": sum(not row["ended"] for row in rows), "retained": len(rows), "completed": len(completed), "p50_ms": latencies[max(0, math.ceil(len(latencies) * .5) - 1)] if latencies else None, "p95_ms": latencies[max(0, math.ceil(len(latencies) * .95) - 1)] if latencies else None, "fallbacks": sum(row["fallback_used"] is True for row in completed), "calls": sum(row["calls"] for row in rows)}  # Phải đọc tỷ lệ fallback cùng độ trễ.
        return {"ok": True, "observed_at": time.time(), "pid": os.getpid(), "uptime_seconds": round(time.monotonic() - self.boot, 1), "window_seconds": self.ttl, "max_sessions": self.max_sessions, "scope": "one_process", "models": models, "metrics": metrics, "sessions": latest, "resources": self.tai_nguyen(), "config": self.doc_cau_hinh(), "privacy": "metadata_only_no_prompts_or_replies"}  # Không tự khẳng định đủ 80 người hoặc tất cả model đều khỏe.


DIEU_HANH = BoDieuHanhAI()  # Singleton không đọc/ghi đĩa hoặc gọi mạng lúc import.