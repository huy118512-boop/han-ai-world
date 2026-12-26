"""Đầu vào: lỗi SDK và callback gọi Groq; đầu ra: response hoặc lỗi đã giới hạn.
Dùng BoundedGroqManager thay đúng chỗ khởi tạo manager trong main, không sửa safety.
Không tự retry thao tác ghi dữ liệu; callback chỉ được dùng cho suy luận model.
"""

# ============================================================================
# SO DO LUONG HOAT DONG CUA FILE quan_ly_goi_ai.py
# ============================================================================
#
#  MAIN / LUONG CHAT
#       |
#       | 1. Bat dau mot luot chat
#       v
#  begin_request_budget(max_calls, seconds)
#       |  Tao bo dem so lan goi model va deadline rieng cho luot chat.
#       |
#       | 2. Main khoi tao BoundedGroqManager(api_keys, ...) mot lan
#       v
#  await manager.execute(callback)
#       |
#       |-- Chon toi da 5 key Groq dang san sang, xoay vong giua cac key.
#       |
#       |-- Moi key: tao proxy -> callback(proxy)
#       |       |
#       |       |-- callback goi proxy.chat.completions.create(...)
#       |       |       |
#       |       |       |-- Kiem tra cooldown cua tai khoan/model.
#       |       |       |-- Gioi han lich su va kich thuoc messages.
#       |       |       |-- Ghi metric an toan (khong ghi prompt/API key).
#       |       |       |-- Goi SDK Groq qua AI_GUARD / DIEU_HANH.
#       |       |       v
#       |       |   Thanh cong -> tra response, dung execute.
#       |       |
#       |       |   Neu loi -> error_kind() phan loai loi.
#       |       |       |
#       |       |       |-- 413 payload qua lon -> rut gon ban gui va thu lai 1 lan.
#       |       |       |-- 429/quota -> cooldown dung pham vi, chuyen key ke tiep.
#       |       |       |-- 401/403 -> cooldown key hoac cap key/model.
#       |       |       |-- timeout/mang/5xx -> cooldown ngan, thu key khac.
#       |       |       v
#       |       |   Het key / het thoi gian / loi khong retry -> nem loi ra ngoai.
#       |       v
#  MAIN / model chain hien co xu ly fallback (vi du provider du phong).
#
#  CAC HAM PHU
#   - bound_messages / thu_gon_tin_cuoi: chi sua BAN GUI model, khong sua lich su
#     da luu cua nguoi dung.
#   - get_status(): cung cap trang thai tai khoan cho giao dien quan tri.
#   - close(): dong cac client khi server dung.
#
#  LUU Y: So do mo ta luong ma file nay ho tro. Main.py van phai goi cac ham
#  dung vi tri; rieng file nay khong tu khoi tao chat hay tu chay fallback.
#  Callback chi nen chua thao tac suy luan model, khong dung de retry thao tac ghi.
# ============================================================================

# Cách dùng: main tạo BoundedGroqManager một lần rồi gọi await manager.execute(hàm_gọi_model).
# Callback là hàm được truyền vào để manager thực hiện; proxy là lớp trung gian kiểm tra ngân sách trước khi chuyển lời gọi.
# Cooldown nghĩa là thời gian tạm nghỉ; deadline là hạn cuối được chờ, ContextVar giữ ngân sách riêng cho từng lượt chat.
import asyncio  # Chờ mạng không chiếm CPU và cho phép giới hạn thời gian.
import logging  # Ghi số đo, tuyệt đối không ghi prompt hay key.
# Ghi chu kiem tra: random duoc import nhung khong thay duoc goi trong phan code hien tai;
# vi vay rieng file nay chua thuc hien jitter bang random.
import random  # Tạo độ lệch thời gian chờ để request không thử lại cùng lúc.
import re  # Chỉ lấy mã lỗi cho phép và con số hạn mức, không chép thông điệp lỗi vào log.
from contextvars import ContextVar  # Mỗi request có ngân sách riêng, không trộn nội dung giữa học sinh.
import time  # Đo thời gian đơn điệu, không bị đổi giờ hệ thống.
from types import SimpleNamespace  # Tạo proxy giữ nguyên đường client.chat.completions.create.
from toi_uu.han_perf.giu_on_dinh_ai import AI_GUARD, BoGiuOnDinhAI, LoiAIChuaSanSang, bat_dau_tra_loi, LA_TAC_VU_NEN  # Dùng chung giới hạn I/O, circuit và ưu tiên của callback học nền đã biết.
from toi_uu.han_perf.tiet_kiem_token import thu_gon_tin_cuoi  # MỚI: bộ làm gọn tin dài (chỉ bản gửi model).

from toi_uu.han_perf.dieu_hanh_ai import DIEU_HANH  # Metadata không chứa key, prompt hoặc nội dung reply.

# Logger chi danh cho thong tin van hanh/hieu nang. Cac ham ben duoi co gang chi ghi
# ma loi, so byte, so token va so thu tu tai khoan; khong ghi noi dung hoi thoai hay API key.
logger = logging.getLogger("han.performance")  # Tách log hiệu năng khỏi nội dung hội thoại.

# Cac hang so gioi han tai nguyen:
# - MAX_GROQ_KEYS: so key toi da manager chap nhan tu cau hinh.
# - MAX_KEYS_PER_TURN: so key toi da duoc thu trong mot lan execute.
# - REQUEST_BUDGET: bo dem theo tung context/task, de cac node model dung chung ngan sach.
MAX_GROQ_KEYS = 64  # Cho phép nạp tối đa 64 tài khoản Groq; key dư sẽ bị bỏ và chỉ ghi số lượng vào log.
MAX_KEYS_PER_TURN = 5  # Mỗi lượt execute chỉ thử tối đa 5 key khỏe để không đốt hết ngân sách 9 giây.
REQUEST_BUDGET = ContextVar("han_llm_budget", default=None)  # Chỉ chứa bộ đếm và deadline, không chứa dữ liệu chat.


# Ngoai le noi bo dung de danh dau: tai khoan nay da nghi cho dung model nay.
# Manager co the bo qua key nay ma khong can goi mang them mot lan nua.
class _AccountModelCooldown(RuntimeError):  # Tín hiệu nội bộ để bỏ qua một tài khoản đã cooldown đúng model hiện tại.
    def __init__(self, kind: str = "rate_limit") -> None:  # kind quyết định caller sẽ hiểu là quota hay quyền model khi key chính không dùng được.
        self.kind = kind  # Lưu loại cooldown mà không giữ prompt hoặc API key.
        self.status_code = 429 if kind == "rate_limit" else 403  # Giữ mã HTTP tương thích để outer model chain xử lý đúng loại lỗi.
        self.code = self.status_code  # Một số bộ phân loại SDK đọc trường code thay vì status_code.
        super().__init__("account_model_cooldown")  # Không đưa thông tin nhạy cảm vào exception.


# NHOM 1 - QUAN LY NGAN SACH MOT LUOT CHAT
# Main goi ham nay o dau luot chat. REQUEST_BUDGET chi luu so lan goi va deadline,
# khong luu prompt, lich su hay API key.
def begin_request_budget(max_calls=12, seconds=45):  # Main gọi đầu mỗi chat, không bọc/cancel thao tác SOS hoặc lưu dữ liệu.
    bat_dau_tra_loi()  # Mỗi lượt chat bắt đầu với nhãn fallback trống, không dùng lại trạng thái lượt trước.
    REQUEST_BUDGET.set({"calls": 0, "max_calls": max_calls, "deadline": time.monotonic() + seconds})  # Ngân sách dùng chung cho các node LLM trong đúng lượt này.


# Tra ve thoi gian con lai cua deadline tong. Stream co the dung gia tri nay de
# gioi han thoi gian cho phan phan hoi ma khong tao them mot lan goi model.
def llm_time_left(default=25.0):  # Stream cần deadline tổng mà không tiêu thêm một lần gọi model.
    budget = REQUEST_BUDGET.get()  # Chỉ đọc bộ đếm riêng của task hiện tại.
    return default if budget is None else max(0.0, min(default, budget["deadline"] - time.monotonic()))  # Hết hạn thì timeout ngay, không hủy thao tác an toàn khác.


# Dat truoc mot lan goi model. Moi lan thu that, ke ca lan that bai, deu tinh vao
# ngan sach. Tac vu nen duoc tach khoi bo dem cua chat nguoi dung.
def reserve_llm_call(cap=20.0):  # Tính retry vào ngân sách chat; tác vụ học nền không được lấy mất quota gọi của câu trả lời chính.
    if LA_TAC_VU_NEN.get():  # ContextVar của task nền có thể thừa hưởng dict ngân sách từ task cha.
        return max(0.1, float(cap))  # Giữ timeout riêng cho task nền nhưng không tăng bộ đếm của chat học sinh.
    budget = REQUEST_BUDGET.get()  # Tác vụ ngoài chat có thể không có ngân sách lượt.
    if budget is None:  # Khi test hoặc greeting chạy độc lập vẫn có timeout từng execute.
        return max(0.1, float(cap))  # Giữ timeout mặc định hiện hữu.
    remaining = budget["deadline"] - time.monotonic()  # Chỉ tính thời gian model còn được phép dùng.
    if budget["calls"] >= budget["max_calls"] or remaining <= 0:  # Ngăn nhiều node/retry nối tiếp kéo dài vô hạn.
        raise RuntimeError("request_llm_budget_exhausted")  # Grader/fallback hiện có xử lý fail-closed, không bỏ safety.
    budget["calls"] += 1  # Đánh dấu trước await để lỗi cũng tiêu một lần thử.
    return min(cap, remaining)  # Không cho một provider vượt deadline tổng của lượt.


# Hoan lai bo dem neu manager chi phat hien key dang cooldown va chua gui request
# toi SDK. Nhu vay viec bo qua key khong lam mat mot luot goi model that.
def hoan_luot_goi():  # Trả lại 1 lượt call khi key bị bỏ qua vì cooldown mà chưa hề gọi mạng.
    if LA_TAC_VU_NEN.get():  # Tác vụ nền không đụng vào bộ đếm của chat học sinh.
        return  # Không có gì để hoàn.
    budget = REQUEST_BUDGET.get()  # Lấy ngân sách riêng của lượt chat hiện tại.
    if budget is not None and budget["calls"] > 0:  # Chỉ hoàn khi có ngân sách và bộ đếm còn dương.
        budget["calls"] -= 1  # Key đang nghỉ không được tiêu mất một lượt gọi của 5 key thử.


# NHOM 2 - NHAN DIEN PHAM VI QUOTA
# Phan biet quota theo token/request, theo phut/ngay va theo to chuc. Pham vi nay
# quyet dinh cooldown can ap dung cho mot model hay rong hon.
def rate_scope(error):# Hàm xử lý hỗ trợ gọi AI.
    detail = (str(getattr(error, "body", "")) + " " + str(error)).lower()  # Chỉ phân tích trong RAM, không log nguyên văn.
    if "input tokens per minute" in detail or "itpm" in detail:  # ITPM là giới hạn token đầu vào cấp tổ chức.
        return "ITPM"  # Một model khác cũng có thể bị ảnh hưởng bởi quota này.
    if "output tokens per minute" in detail or "otpm" in detail:  # OTPM là giới hạn token đầu ra cấp tổ chức.
        return "OTPM"  # Không né bằng cách đổi model hoặc key.
    if "tokens per minute" in detail or "token per minute" in detail or re.search(r"\btpm\b", detail):  # TPM riêng theo model/project.
        return "TPM"  # Chỉ tạm ngắt model đã chạm ngưỡng khi tên model đã biết.
    if "requests per minute" in detail or re.search(r"\brpm\b", detail):  # RPM theo model/project.
        return "RPM"  # Quota theo model; không đổi key, chỉ tạm nghỉ rồi dùng đường dự phòng.
    if "tokens per day" in detail or re.search(r"\btpd\b", detail):  # TPD theo model/project.
        return "TPD"  # Đợi reset theo quota.
    if "requests per day" in detail or re.search(r"\brpd\b", detail):  # RPD theo model/project.
        return "RPD"  # Đợi reset theo quota.
    return "unknown"  # Thiếu scope thì chọn cách an toàn: tạm ngắt toàn tổ chức.


# Doc Retry-After tu response header. Gia tri duoc gioi han trong khoang an toan
# de khong nghi qua ngan (gay lap loi lien tuc) hoac qua dai vi header bat thuong.
def retry_wait(error):  # Đọc chỉ số Retry-After mà không giữ body provider.
    headers = getattr(getattr(error, "response", None), "headers", {})  # SDK thường gắn header vào response.
    try:  # Không tin dữ liệu header luôn là số hợp lệ.
        seconds = float(headers.get("retry-after", 10))  # Đơn vị giây theo header của Groq; thiếu header thì giả định 10 giây.
        return max(3.0, min(seconds + 0.5, 300.0)) if seconds < float("inf") else 10.0  # Nghỉ đúng chừng provider yêu cầu (3 đến 300 giây); trước đây ép tối thiểu 60 giây nên một lần 429 chặn cả phút.
    except (ValueError, TypeError):  # Header không có hoặc sai kiểu.
        return 10.0  # Cooldown ngắn hợp lý; vẫn không retry ngay lập tức.


# Tach hai con so limit va requested tu thong diep loi. Hai so nay giup phan biet
# request payload vuot kich thuoc voi mot loi quota theo phut.
def _doc_han_muc(detail):  # Đọc hai con số limit/requested từ chuỗi lỗi đã hạ chữ thường; dùng chung cho error_kind và safe_error.
    numbers = {}  # Hộp đựng hai con số tìm được.
    for label in ("limit", "requested"):  # Lặp tìm số hạn mức rồi số đã yêu cầu.
        match = re.search(r"\b" + label + r"\s*[:=]?\s*([0-9][0-9,]{0,14})(?=[\s,.;}]|$)", detail)  # Tìm cụm như limit 8000 hoặc requested 9262.
        number = int(match.group(1).replace(",", "")) if match else None  # Tìm thấy thì đổi sang số nguyên, không thì None.
        numbers[label] = number if number is not None and number <= 1_000_000_000 else None  # Bỏ số lớn bất thường.
    return numbers  # Trả dict {limit, requested}.


# NHOM 3 - CHUAN HOA LOAI LOI PROVIDER
# Chuyen nhieu dang loi SDK thanh mot nhan don gian: auth, rate_limit, request_size,
# timeout, connection, server... Manager dung nhan nay de quyet dinh retry hay fallback.
def error_kind(error):  # Phân loại lỗi trả về từ nhà cung cấp AI.
    if isinstance(error, LoiAIChuaSanSang):  # Bận/circuit do server kiểm soát không phải key sai hay lỗi mạng.
        return error.reason  # Caller chuyển dự phòng ngay, không retry vô ích hoặc khóa key.
    status = getattr(error, "status_code", None) or getattr(error, "code", None)  # Hỗ trợ SDK đặt status_code=None nhưng code vẫn có mã HTTP.
    body = getattr(error, "body", None)  # SDK thường giữ mã máy đọc được trong body.
    detail = (str(body) + " " + str(error)).lower()  # Chỉ kiểm tra trong RAM, không ghi dữ liệu này.
    if "organization_restricted" in detail or "model_permission_blocked_org" in detail:  # Quyền tổ chức không sửa được bằng retry.
        return "organization"  # Cho caller dừng toàn tổ chức ngay.
    if status == 401 or any(marker in detail for marker in ("api_key_invalid", "invalid api key", "incorrect api key")):  # Chỉ xác thực key thực sự mới cooldown key.
        return "auth"  # Không thử lại cùng key.
    if status == 403:  # 403 thường là quyền model/project; đổi key không tự cấp thêm quyền.
        return "model_permission"  # Dừng model hiện tại và để đúng nhánh fallback xử lý.
    if "context_length_exceeded" in detail or "maximum context length" in detail:  # Chỉ kết luận context khi lỗi nói rõ.
        return "context"  # Không gửi lại request y hệt.
    # Groq có thể trả HTTP 413 nhưng body vẫn ghi code=rate_limit_exceeded
    # cùng scope=TPM. Phải ưu tiên code/scope trước status, nếu không main sẽ
    # cắt lịch sử rồi gửi lại request dù đây là quota theo phút.
    so_lieu = _doc_han_muc(detail)  # Đọc hạn mức và số đã yêu cầu để phân biệt 413 do payload quá lớn.
    if status == 413 and so_lieu["limit"] is not None and so_lieu["requested"] is not None and so_lieu["requested"] > so_lieu["limit"]:  # 413 có requested > limit là payload quá lớn, không phải quota phút.
        return "request_size"  # Không khóa tài khoản; execute sẽ thu gọn payload rồi thử lại đúng 1 lần.
    if status == 429 or "rate_limit_exceeded" in detail or any(token in detail for token in ("tokens per minute", "token per minute", "requests per minute", "tpm", "rpm", "tpd", "rpd", "itpm", "otpm")):
        return "rate_limit"  # Quota không được xử lý như lỗi payload; cooldown theo model hoặc toàn tổ chức tùy scope.
    if status == 413:  # Chỉ HTTP 413 không mang dấu hiệu rate-limit mới là payload quá lớn.
        return "request_size"  # Lúc này mới được phép thử giảm phần lịch sử có thể bỏ.
    if isinstance(error, (TimeoutError, asyncio.TimeoutError)) or "timeout" in type(error).__name__.lower():  # Nhận timeout từ nhiều SDK.
        return "timeout"  # Có thể thử lại một lần nếu chưa có tác dụng phụ.
    if isinstance(error, ConnectionError) or "connection" in type(error).__name__.lower():  # Nhận lỗi mạng đã biết.
        return "connection"  # Cho phép backoff hữu hạn.
    if isinstance(status, int) and 500 <= status <= 599:  # Mã 5xx cho biết phía dịch vụ gặp lỗi.
        return "server"  # Có thể retry có giới hạn.
    return "configuration"  # Lỗi lạ hoặc 400 không được retry mù.


# Tao ban tom tat loi duoc phep ghi log. Khong ghi chuoi message goc vi co the
# chua thong tin rieng tu, prompt, hoac chi tiet nhay cam tu nha cung cap.
def safe_error(error):  # biến một lỗi thành bản tóm tắt an toàn để ghi log (không chứa câu chat hay API key)
    status = getattr(error, "status_code", None) or getattr(error, "code", None)  # lấy HTTP status; hỗ trợ SDK để status_code=None nhưng code còn mã.
    status = status if type(status) is int and 100 <= status <= 599 else None  # chỉ nhận số nguyên từ 100 đến 599 (đúng dải mã HTTP), cái khác bỏ
    body = getattr(error, "body", None)  # lấy phần nội dung chi tiết mà Groq gửi kèm lỗi
    detail = (str(body) + " " + str(error)).lower()  # ghép thành một chuỗi chữ thường để dễ tìm từ khóa, chỉ dùng trong bộ nhớ, không ghi ra log
    allowed = {"rate_limit_exceeded", "context_length_exceeded", "organization_restricted", "model_permission_blocked_org", "invalid_api_key", "request_too_large", "invalid_request_error"}  # danh sách mã lỗi được phép ghi ra log (ví dụ organization_restricted)
    payload = body.get("error", body) if isinstance(body, dict) else {}  # mở phần error trong nội dung chi tiết, nếu nó có dạng dict
    code = payload.get("code", payload.get("type")) if isinstance(payload, dict) else None  # lấy mã lỗi dạng chữ, không đọc phần message vì có thể chứa nội dung riêng tư
    code = code if isinstance(code, str) and code in allowed else "unknown"  # mã nằm trong danh sách được phép thì giữ, mã lạ thì ghi unknown
    numbers = _doc_han_muc(detail)  # lấy hai con số limit/requested bằng hàm dùng chung với error_kind
    kind = error_kind(error)  # (mới thêm) hỏi hàm phân loại cũ đây là loại lỗi nào (organization, timeout, request_size...)
    if kind == "configuration" and isinstance(error, RuntimeError) and str(error) in ("provider_unavailable", "provider_circuit_open"):  # (mới thêm) nếu bị gắn nhãn configuration nhưng thật ra là server tự tạm nghỉ Groq (provider_unavailable / provider_circuit_open)
        kind = "local_pause"  # (mới thêm) đổi nhãn thành local_pause (tạm nghỉ nội bộ) để khỏi hiểu nhầm là sai cấu hình
    return {"kind": kind, "type": type(error).__name__[:64], "limit": rate_scope(error), "status": status, "code": code, "quota_limit": numbers["limit"], "requested": numbers["requested"]}  # trả bản tóm tắt: loại lỗi, tên lớp lỗi, đơn vị hạn mức, mã HTTP, mã lỗi, hạn mức, số đã yêu cầu


# Phien ban mo rong: thu bo lich su cu truoc, sau do thu goi gon tin nhan cuoi neu
# bo tiet kiem token co the lam viec. Chi chap nhan ket qua neu tong byte thuc su giam.
def smaller_history_request(messages):  # Tạo phương án sửa HTTP 413 mà không cắt system/persona/câu hỏi hiện tại.
    if not messages or any(not isinstance(row.get("content"), str) or row.get("role") not in ("system", "developer", "user", "assistant") or "tool_calls" in row or "function_call" in row for row in messages):  # Không tự sửa ảnh/âm thanh/chuỗi gọi công cụ.
        return None  # Những dạng này cần chính sách riêng, không được làm hỏng payload.
    conversation = [row for row in messages if row.get("role") not in ("system", "developer")]  # Chọn tin hiện tại từ chuỗi hội thoại thay vì đoán bằng số dòng.
    if not conversation or conversation[-1].get("role") != "user":  # Không tự sửa request có assistant-prefill hoặc không có câu hỏi cuối.
        return None  # Giữ nguyên các dạng đặc biệt cho caller xử lý.
    history = conversation[:-1][-2:]  # Giữ cặp hội thoại gần nhất để câu hỏi nối tiếp vẫn có ngữ cảnh.
    while history and history[0].get("role") == "assistant":  # Không giữ một câu trả lời cũ mà thiếu câu hỏi đi kèm.
        history.pop(0)  # Bỏ phần lẻ, không sửa nội dung của tin nào.
    smaller = [dict(row) for row in messages if row.get("role") in ("system", "developer")] + [dict(row) for row in history] + [dict(conversation[-1])]  # Giữ system/persona, cặp gần nhất và câu mới; không áp thêm một trần byte khác với caller.
    return smaller if len(smaller) < len(messages) else None  # Không gọi lại nếu request thực tế không nhỏ hơn.


# Luu tham chieu ham cu truoc khi dinh nghia ban mo rong ben duoi.
# Ten smaller_history_request sau do se tro den phien ban moi, con bien nay giu ban goc.
_smaller_history_request_goc = smaller_history_request  # MỚI: giữ lại hàm gốc ở trên, không xóa gì.


# Dem byte UTF-8 cua noi dung de so sanh truoc/sau khi rut gon. Byte khong dong nghia
# voi token; day la phep do kich thuoc payload gan dung, khong phai tokenizer cua model.
def _tong_byte(messages):  # MỚI: tổng số byte chữ của một gói tin, để so sánh "nhỏ hơn thật" hay không.
    return sum(len(str(m.get("content", "")).encode("utf-8")) for m in messages)  # Cộng độ dài (byte) nội dung từng tin.


# Phien ban mo rong: thu bo lich su cu truoc, sau do thu goi gon tin nhan cuoi neu
# bo tiet kiem token co the lam viec. Chi chap nhan ket qua neu tong byte thuc su giam.
def smaller_history_request(messages):  # MỚI: bản mở rộng, ghi đè tên cũ; main.py và stream sẽ dùng bản này.
    ket_qua = _smaller_history_request_goc(messages)  # Bước 1: thử cách cũ trước, bỏ bớt lịch sử cũ.
    ung_vien = ket_qua if ket_qua is not None else messages  # Nếu bỏ được lịch sử thì làm tiếp trên bản đó, không thì dùng bản gốc.
    gon = thu_gon_tin_cuoi(ung_vien)  # Bước 2: tin cuối vẫn rất dài thì làm gọn (None nếu không cần hoặc không làm được).
    if gon is not None and _tong_byte(gon) < _tong_byte(ung_vien):  # Bước 3: chỉ nhận bản làm gọn nếu payload thực sự nhỏ hơn.
        return gon  # Trả bản đã bỏ lịch sử (nếu có) và làm gọn tin cuối.
    return ket_qua  # Không làm gọn được thì giữ hành vi cũ: chỉ bỏ lịch sử, hoặc None nếu không có gì để giảm.


# Rut gon system/developer prompt trong truong hop 413: giu phan dau va phan cuoi,
# cat mot phan o giua. Day chi la ban sao dung de gui model; khong sua prompt goc.
def nen_phan_giua_system(messages, ty_le=0.6):  # Chỉ dùng khi 413: lược PHẦN GIỮA của system prompt dài nhất, giữ đầu và đuôi; chỉ ảnh hưởng bản gửi.
    if not messages or any(not isinstance(row.get("content"), str) for row in messages):  # Không tự sửa ảnh/âm thanh/công cụ.
        return None  # Dạng đặc biệt để nguyên cho caller.
    ty_le = max(0.5, min(0.9, float(ty_le)))  # Luôn giữ ít nhất 50% và nén nhiều nhất 10% để không phá chỉ dẫn.
    items = [dict(row) for row in messages]  # Sao chép để không sửa danh sách gốc.
    he_thong = [i for i, row in enumerate(items) if row.get("role") in ("system", "developer")]  # Vị trí các tin chỉ dẫn.
    if not he_thong:  # Không có system thì không có gì để nén.
        return None  # Báo caller là không nén được.
    vi_tri = max(he_thong, key=lambda i: len(items[i]["content"]))  # Chỉ nén tin chỉ dẫn dài nhất.
    van_ban = items[vi_tri]["content"]  # Nội dung chỉ dẫn dài nhất.
    if len(van_ban) < 2000:  # Chỉ dẫn ngắn thì không đáng nén, tránh cắt mất quy tắc an toàn.
        return None  # Không nén.
    giu = int(len(van_ban) * ty_le)  # Số ký tự được giữ lại.
    dau = int(giu * 0.6)  # 60% phần giữ nằm ở đầu (persona/quy tắc thường ở đầu).
    duoi = giu - dau  # 40% còn lại giữ ở đuôi (nhắc nhở an toàn thường ở cuối).
    moi = van_ban[:dau] + "\n[...đã lược phần giữa để vừa giới hạn...]\n" + van_ban[len(van_ban) - duoi:]  # Ghép đầu + dấu lược + đuôi.
    if len(moi) >= len(van_ban):  # Phòng trường hợp dấu lược làm dài hơn.
        return None  # Không có lợi thì bỏ.
    items[vi_tri]["content"] = moi  # Thay nội dung ở bản sao.
    return items  # Trả danh sách đã nén.


# Ghi metric kich thuoc rieng cho system, lich su va cau hoi hien tai. Log chi co
# so lieu kich thuoc va ten model da loc, khong co van ban nguoi dung.
def log_request_metrics(target_logger, messages, model, max_tokens, correction=False):  # Ghi kích thước từng phần, không ghi văn bản của học sinh.
    safe_model = model if isinstance(model, str) and re.fullmatch(r"[A-Za-z0-9_./:-]{1,120}", model) else "unknown"  # Không đưa giá trị cấu hình bất thường vào log.
    system_bytes = 0  # Đếm byte của system/developer để nhận biết phần chỉ dẫn đang lớn.
    history_bytes = 0  # Đếm riêng lịch sử để biết liệu bỏ lịch sử có giúp giảm request.
    current_bytes = 0  # Đếm câu hỏi cuối nhưng không ghi nội dung của nó.
    history_messages = 0  # Đếm số tin nhắn cũ thật sự được gửi.
    conversation = [row for row in messages if row.get("role") not in ("system", "developer")]  # Xác định tin cuối giống chính sách bound_messages.
    last_row = conversation[-1] if conversation else None  # Không nhầm system-only của grader là câu hỏi của học sinh.
    for row in messages:  # Mỗi tin chỉ được đếm, không được chép vào log.
        size = len(row["content"].encode("utf-8")) if isinstance(row.get("content"), str) else 0  # Không giả vờ đo byte ảnh/âm thanh bằng số byte văn bản.
        if row.get("role") in ("system", "developer"):  # Persona và an toàn nằm trong nhóm này.
            system_bytes += size  # Giữ riêng tổng kích thước chỉ dẫn.
        elif row is last_row:  # Tin cuối là phần phải giữ nguyên khi sửa request.
            current_bytes += size  # Chỉ ghi số byte, không ghi câu hỏi.
        else:  # Các tin còn lại thuộc lịch sử cũ.
            history_bytes += size  # Ghi lượng lịch sử gửi lên provider.
            history_messages += 1  # Giúp đối chiếu chính sách giữ tối đa 12 tin.
    target_logger.info("[PROMPT_SIZE] model=%s system_bytes=%d history_bytes=%d current_bytes=%d history_messages=%d max_output_tokens=%d rebuilt=%s", safe_model, system_bytes, history_bytes, current_bytes, history_messages, int(max_tokens), correction)  # Byte không phải token; không dùng số này để khẳng định đã vừa TPM/context.


# NHOM 5 - GIOI HAN NGU CANH TRUOC KHI GOI MODEL
# Giu system/developer va tin nhan hien tai; uu tien bo cac tin cu nhat trong history.
# Neu van vuot ngan sach thi thu rut gon tin cuoi/system; neu khong the thi bao loi.
def bound_messages(messages, max_input_bytes=20000, max_history=6):  # Ngân sách byte hạ còn 20000 và giữ 6 tin (3 lượt hội thoại) để giảm token.
    max_history = DIEU_HANH.gioi_han_lich_su(max_history)  # Chỉ giảm bản gửi khi đã qua safety; giữ trần cũ cho SOS/tác vụ ngoài chat.
    items = [dict(item) for item in messages]  # Không sửa trực tiếp danh sách lịch sử đã lưu.
    if not all(isinstance(item.get("content"), str) for item in items):  # Ảnh/âm thanh phải có chính sách riêng.
        return items  # Giữ nguyên request đa phương thức; không làm hỏng payload.
    def size(rows):  # Tính cả chi phí role/message để tránh chỉ đếm nội dung.
        return sum(len(row["content"].encode("utf-8")) + 32 for row in rows)  # Byte thường lớn hơn token; chưa thay tokenizer thật.
    system = [item for item in items if item.get("role") in ("system", "developer")]  # Giữ nguyên safety và persona.
    conversation = [item for item in items if item.get("role") not in ("system", "developer")]  # Chỉ rút phần lịch sử.
    if not conversation:  # Grader có thể chỉ chứa system.
        if size(system) > max_input_bytes:  # Thử nén phần giữa system trước khi báo vượt ngân sách.
            for ty_le in (0.75, 0.6, 0.5):
                nen = nen_phan_giua_system(system, ty_le=ty_le)
                if nen is not None:
                    system = nen
                    if size(system) <= max_input_bytes:
                        break
        if size(system) > max_input_bytes:  # Không cắt safety để cố vừa ngân sách.
            raise ValueError("prompt_budget_exceeded")  # Caller đi fallback an toàn.
        return system  # Trả nguyên phần bắt buộc còn vừa.
    current = conversation[-1:]  # Luôn giữ câu hiện tại đầy đủ.
    history = conversation[:-1][-max_history:] if max_history > 0 else []  # Python hiểu [-0:] là toàn bộ list, nên phải xử lý riêng khi yêu cầu không gửi lịch sử.
    while history and history[0].get("role") == "assistant":  # Không mở lịch sử bằng câu đáp thiếu câu hỏi.
        history.pop(0)  # Bỏ phần lẻ cũ nhất.
    while history and size(system + history + current) > max_input_bytes:  # Cắt lịch sử theo tổng ngân sách.
        history.pop(0)  # Bỏ tin cũ trước, không cắt giữa nội dung của câu hỏi.
        while history and history[0].get("role") == "assistant":  # Bỏ luôn đáp án của câu hỏi vừa bỏ.
            history.pop(0)  # Giữ cặp user/assistant dễ hiểu.
    if size(system + current) > max_input_bytes:  # MỚI: bản gửi vẫn quá nặng dù đã bỏ hết lịch sử.
        gon = thu_gon_tin_cuoi(system + current)  # MỚI: thử làm gọn tin hiện tại (chỉ bản gửi, dữ liệu gốc giữ nguyên).
        if gon is not None:  # MỚI: làm gọn được thì dùng bản gọn.
            current = gon[len(system):]  # MỚI: phần cuối danh sách chính là tin hiện tại.
    if size(system + current) > max_input_bytes:  # Thử nén phần giữa system prompt trước khi văng prompt_budget_exceeded.
        for ty_le in (0.75, 0.6, 0.5):
            nen = nen_phan_giua_system(system + current, ty_le=ty_le)
            if nen is not None:
                system = [row for row in nen if row.get("role") in ("system", "developer")]
                current = [row for row in nen if row.get("role") not in ("system", "developer")]
                if size(system + current) <= max_input_bytes:
                    break
    if size(system + current) > max_input_bytes:  # Nếu phần bắt buộc quá dài thì không tự bỏ chỉ dẫn an toàn.
        raise ValueError("prompt_budget_exceeded")  # Không gọi API bằng request đã biết vượt ngân sách nội bộ.
    return system + history + current  # Trả bản gửi model, không thay lịch sử trong tài khoản.


# NHOM 6 - BO DIEU PHOI CAC TAI KHOAN GROQ
# Lop nay tao client, theo doi cooldown tung key/model, gioi han thoi gian va so lan thu.
# No cung cap giao dien execute(callback) de main co the dung thay vi goi SDK truc tiep.
class BoundedGroqManager:  # Giao diện tương thích các lời gọi đã quan sát trong main được gửi.
    def __init__(self, api_keys, timeout_seconds=9.0, client_factory=None, input_bytes=20000, guard=None, connect_timeout=3.0, read_timeout=8.0):  # Timeout tổng 9 giây; input_bytes mặc định hạ còn 20000.
        custom_factory = client_factory is not None  # Nhận biết client do test/adapter tự cấp trước khi gán SDK mặc định.
        self.guard = guard if guard is not None else BoGiuOnDinhAI() if custom_factory else AI_GUARD  # Production dùng chung bộ giới hạn với stream/Gemini, fixture mặc định có trạng thái riêng.
        unique_keys = list(dict.fromkeys(key for key in api_keys if key))  # Giữ thứ tự, bỏ key rỗng và key trùng.
        self.keys = unique_keys[:MAX_GROQ_KEYS]  # Giữ tối đa 64 key đầu tiên theo thứ tự cấu hình.
        self.rotate_on_429 = True  # Cờ tường minh: gặp 429/lỗi key thì xoay sang key khỏe kế tiếp trong cùng lượt.
        if len(unique_keys) > MAX_GROQ_KEYS:  # Phát hiện cấu hình có nhiều key hơn trần cho phép (64).
            logger.warning("[GROQ][MAX_KEYS] bo_qua_key_du=%d", len(unique_keys) - MAX_GROQ_KEYS)  # Chỉ ghi số key bị bỏ, tuyệt đối không ghi nội dung key.
        if client_factory is None and self.keys:  # Chỉ import SDK khi thật sự có key.
            from groq import AsyncGroq  # SDK thật vẫn ở server, không xuất key ra browser.
            client_factory = AsyncGroq  # Dùng cùng SDK hiện có, không thêm dependency.
        try:  # httpx đi kèm SDK Groq; nếu thiếu thì dùng timeout dạng số.
            import httpx  # Cho phép đặt connect timeout riêng, ngắn hơn read timeout.
            client_timeout = httpx.Timeout(float(read_timeout), connect=float(connect_timeout))  # Connect ~3 giây, đọc/ghi ~8 giây.
        except ImportError:  # Môi trường không có httpx (ví dụ test tối giản).
            client_timeout = float(read_timeout)  # Dùng một số duy nhất, vẫn nhỏ hơn timeout tổng.
        self.clients = [client_factory(api_key=key, timeout=client_timeout, max_retries=0) for key in self.keys]  # Tắt retry ẩn của SDK; mỗi key một client.
        self.cooldown = [0.0 for _ in self.keys]  # Cooldown xác thực/mạng của key chính.
        self.account_rate_until: dict[tuple[int, str, str], float] = {}  # Quota TPM/RPM/TPD/RPD theo (key, model, scope).
        self.account_wide_until: dict[int, float] = {}  # ITPM/OTPM/unknown: tạm khóa key chính.
        self.account_permission_until: dict[tuple[int, str], float] = {}  # 403 quyền model chỉ chặn cặp (key, model) bị từ chối.
        self.organization_until = 0.0  # Giữ field tương thích dashboard cũ.
        self.cursor = 0  # Con trỏ xoay vòng: mỗi lượt execute bắt đầu từ key khỏe kế tiếp.
        self.timeout = float(timeout_seconds)  # Ngân sách toàn lời gọi gồm cả retry/backoff (mặc định 9 giây).
        self.input_bytes = input_bytes  # Đặt theo context và quota đã kiểm tra của model thực tế.

    def _proxy(self, client, request_state=None):  # Trạng thái sửa request chỉ sống trong đúng một execute, không dùng chung giữa học sinh.
        state = request_state if request_state is not None else {"history_limit": 6, "can_reduce": False, "nen_system": None}  # Giữ tương thích các chỗ gọi _proxy(client) hiện có; mặc định giữ 6 tin.
        async def create(**kwargs):  # Giữ nguyên các tham số temperature/model/reasoning hiện có.
            model_name = str(kwargs.get("model") or "").strip()  # Lấy model thật của request để quota một model không khóa model khác.
            state["model"] = model_name  # Lưu nhãn model không nhạy cảm cho chẩn đoán cooldown.
            account_index = state.get("account_index")  # Lấy số thứ tự tài khoản đang dùng trong đúng execute hiện tại.
            active_model_cooldown = max(
                (until for (account, cooldown_model, _scope), until in self.account_rate_until.items()
                 if account == account_index and cooldown_model == model_name),
                default=0.0,
            ) if account_index is not None else 0.0  # Chỉ kiểm tra quota của tài khoản hiện tại cho model này.
            active_permission_cooldown = self.account_permission_until.get((account_index, model_name), 0.0) if account_index is not None and model_name else 0.0  # Đọc cooldown quyền theo cặp tài khoản/model.
            active_account_cooldown = max(self.cooldown[account_index], self.account_wide_until.get(account_index, 0.0)) if account_index is not None else 0.0  # Tài khoản có thể đang nghỉ vì key sai hoặc quota toàn tài khoản.
            if active_model_cooldown > time.monotonic():  # Quota của model đã biết trên key chính: không gọi lại SDK, báo ngay 429 để đi đường dự phòng.
                raise _AccountModelCooldown("rate_limit")  # Nếu mọi tài khoản đều cooldown, outer model chain nhận được nhãn 429.
            if active_permission_cooldown > time.monotonic():  # Model đã bị từ chối quyền trên đúng tài khoản này ở lượt trước.
                raise _AccountModelCooldown("model_permission")  # Bỏ qua account/model, nhưng không khóa model trên tài khoản khác.
            if active_account_cooldown > time.monotonic():  # Phòng vệ nếu cooldown account được cập nhật đồng thời sau khi danh sách ready đã tạo.
                raise _AccountModelCooldown("auth")  # Chỉ bỏ qua tài khoản hiện tại, không coi provider đang sập.
            if state.get("nen_system"):  # Chỉ sau 413 có requested > limit mới nén phần giữa system prompt.
                kwargs["messages"] = nen_phan_giua_system(kwargs.get("messages", []), state["nen_system"]) or kwargs.get("messages", [])  # Nén không được thì giữ nguyên bản cũ.
            kwargs["messages"] = bound_messages(kwargs.get("messages", []), self.input_bytes, max_history=state["history_limit"])  # Sau HTTP 413 chỉ sửa bản gửi, không xóa lịch sử đã lưu.
            if state.get("thu_gon"):  # MỚI: chỉ sau lỗi 413 mới làm gọn thêm.
                kwargs["messages"] = thu_gon_tin_cuoi(kwargs["messages"]) or kwargs["messages"]  # MỚI: thất bại thì giữ nguyên bản cũ.
            output = kwargs.get("max_tokens", kwargs.get("max_completion_tokens", 1000))  # Đọc cả hai cách đặt output.
            if not 1 <= int(output) <= 4096:  # Không âm thầm hạ output của bài học khó.
                raise ValueError("output_budget_exceeded")  # Cấu hình quá mức phải sửa rõ ràng.
            state["can_reduce"] = smaller_history_request(kwargs["messages"]) is not None or (not state.get("nen_system") and nen_phan_giua_system(kwargs["messages"]) is not None)  # Còn lịch sử để bỏ HOẶC còn system dài để nén thì mới cho sửa 413.
            log_request_metrics(logger, kwargs["messages"], kwargs.get("model"), output, state["history_limit"] == 2)  # Đo đúng payload sau khi giới hạn, không đo nhầm lịch sử đầy đủ đã lưu.
            with self.guard.giu_cho("groq", background=LA_TAC_VU_NEN.get() or REQUEST_BUDGET.get() is None) as ticket:  # Cờ nền vẫn đúng khi task con thừa hưởng budget của lượt chat.
                state["ticket"] = ticket  # Giữ vé của attempt để timeout ở ngoài có thể ghi lỗi đúng một lần.
                try:  # Không giữ khóa bộ đếm trong khi await mạng.
                    with DIEU_HANH.lan_goi("groq", kwargs.get("model"), kwargs.get("messages"), attempt=state.get("attempt", 0)) as luot_do:  # Đo mỗi attempt thật, không phải một probe tự sinh.
                        result = await client.chat.completions.create(**kwargs)  # Chỉ gọi suy luận, không retry thao tác ghi.
                        luot_do.nhan_usage(result)  # Token thật do SDK trả; không ước lượng thành số thực đo.
                except Exception as error:  # Timeout SDK/5xx/quota được phân loại mà không lưu exception trong guard.
                    kind = error_kind(error)  # Đọc loại lỗi đã chuẩn hóa để không mở circuit chung vì một tài khoản hết quota.
                    guard_kind = "rate_limit_model" if kind in ("rate_limit", "organization") else "auth" if kind in ("auth", "model_permission") else kind  # Quota/quyền riêng của tài khoản không được hiểu nhầm là Groq toàn hệ thống sập.
                    if kind in ("timeout", "connection", "server") and not (state.get("la_key_cuoi") and not state.get("co_loi_khac")):  # Lỗi hạ tầng của 1 key đơn lẻ không được làm sập mạch toàn pool.
                        guard_kind = "auth"  # Ghi như lỗi riêng của key (không góp vào circuit); chỉ báo hạ tầng khi key cuối cũng lỗi hạ tầng và mọi lỗi trước đều là hạ tầng.
                    self.guard.ghi_ket_qua(ticket, guard_kind, retry_wait(error))  # Chỉ lỗi mạng/server thật mới góp vào circuit chung của provider.
                    raise  # Manager bên ngoài sẽ cooldown đúng key này rồi thử key khỏe kế tiếp hoặc chuyển đường dự phòng (Gemini/local).
                self.guard.ghi_ket_qua(ticket)  # Chỉ kết quả thành công thật mới đóng circuit/phục hồi probe.
                return result  # Ra khỏi with sẽ trả chỗ ngay, không giữ trong lúc hậu kiểm hoặc lưu lịch sử.
        async def transcribe(**kwargs):  # Đo từng attempt STT thật, không giữ byte âm thanh hoặc bản phiên âm.
            with DIEU_HANH.lan_goi("groq", kwargs.get("model"), attempt=state.get("attempt", 0)) as luot_do:  # Chỉ đếm quanh lời gọi SDK, không tạo probe hoặc retry mới.
                result = await client.audio.transcriptions.create(**kwargs)  # Giữ nguyên file/model/language/format của caller cũ.
                luot_do.nhan_usage(result)  # Chỉ đọc usage nếu provider thực sự trả, không log transcript.
                return result  # Manager vẫn giữ timeout và phân loại lỗi hiện hữu.
        class TranscriptionsProxy:  # Chỉ thay điểm create để quan sát, các thuộc tính khác vẫn chuyển tiếp.
            create = staticmethod(transcribe)  # Không thêm self ngoài ý muốn vào SDK callback.
            def __getattr__(self, name):  # Các API transcription ngoài create không bị biến mất.
                return getattr(client.audio.transcriptions, name)  # Không đọc hoặc log giá trị được chuyển tiếp.
        class AudioProxy:  # Tạo khi caller thật sự cần audio, text-only fixture không cần có client.audio.
            transcriptions = TranscriptionsProxy()  # Giữ đường client.audio.transcriptions.create quen thuộc.
            def __getattr__(self, name):  # Các chức năng audio khác vẫn hoạt động như SDK cũ.
                return getattr(client.audio, name)  # Không đổi tham số hoặc kết quả.
        class Proxy:  # Bọc điểm chat/STT để đo, giữ các API SDK khác qua chuyển tiếp.
            chat = SimpleNamespace(completions=SimpleNamespace(create=create))  # Chặn ngân sách suy luận text.
            def __getattr__(self, name):  # Callback STT vẫn cần client.audio.transcriptions.
                return AudioProxy() if name == "audio" else getattr(client, name)  # Chỉ audio dùng điểm đo STT, API khác giữ đối tượng SDK cũ.
        return Proxy()  # Giữ giao diện cũ cho mọi caller đã thấy trong main.

    async def execute(self, callback):  # Xoay vòng tối đa 5 key khỏe trong trần self.timeout, không vượt deadline.
        request_state = {"history_limit": 6, "can_reduce": False, "ticket": None, "account_index": None, "nen_system": None, "la_key_cuoi": False, "co_loi_khac": False}  # Metadata riêng của execute: mặc định 6 tin, cờ key cuối và cờ đã có lỗi không phải hạ tầng.
        async def run():  # wait_for ở ngoài giới hạn tổng thời gian của mọi tài khoản và lần sửa payload.
            now = time.monotonic()  # Dùng đồng hồ đơn điệu để tính cooldown, không phụ thuộc giờ hệ thống.
            ready = [i for i in range(len(self.clients)) if self.cooldown[i] <= now and self.account_wide_until.get(i, 0.0) <= now]  # Chỉ lấy tài khoản chưa bị cooldown xác thực/quota toàn tài khoản.
            if not ready:  # Key chính đang cooldown nên không có gì để gọi.
                raise RuntimeError("provider_unavailable")  # Để fallback hiện có xử lý ngay, không chờ hết cooldown.
            start = self.cursor % len(ready)  # Điểm bắt đầu xoay vòng theo self.cursor để chia đều tải giữa các key khỏe.
            so_key_thu = MAX_KEYS_PER_TURN if self.rotate_on_429 else 1  # Tắt cờ xoay vòng thì quay về đúng 1 key.
            ordered = (ready[start:] + ready[:start])[:so_key_thu]  # Danh sách thử bắt đầu từ cursor và cắt còn tối đa 5 key khỏe.
            self.cursor += 1  # Lượt sau bắt đầu ở tài khoản tiếp theo.
            last_error = None  # Giữ lỗi cuối để caller biết vì sao toàn bộ tài khoản thử đều không thành công.
            reduced_once = False  # Chỉ thử thu gọn lịch sử một lần vì lỗi payload không phụ thuộc tài khoản.
            network_attempts = 0  # Đếm lỗi hạ tầng của key chính; không có tài khoản khác để quét khi Groq mất mạng.
            attempt = 0  # Đếm mọi request thực tế, gồm cả lần gửi lại sau khi rút gọn payload.
            for vi_tri, index in enumerate(ordered):  # Mỗi key được thử tối đa một lần, trừ một lần sửa payload 413 trên chính key đó.
                request_state["la_key_cuoi"] = vi_tri == len(ordered) - 1  # Cho _proxy biết đây có phải key cuối của lượt để quyết định báo AI_GUARD.
                request_state["account_index"] = index  # Đưa chỉ số tài khoản vào proxy để cooldown được cô lập đúng tài khoản.
                while True:  # Vòng lặp chỉ dùng để gửi lại một lần sau khi thu gọn payload trên cùng tài khoản.
                    request_state["attempt"] = attempt  # Gắn số attempt vào telemetry mà không ghi nội dung prompt.
                    started = time.perf_counter()  # Đo thời gian thực hiện request hiện tại.
                    try:  # Callback chỉ được dùng cho suy luận model, không dùng cho thao tác ghi dữ liệu.
                        remaining = reserve_llm_call(self.timeout)  # Mỗi request tiêu một phần ngân sách call; trần mỗi call bằng timeout manager (9 giây) thay vì 20 giây.
                        result = await asyncio.wait_for(callback(self._proxy(self.clients[index], request_state)), timeout=remaining)  # Deadline request không vượt phần ngân sách còn lại.
                        usage = getattr(result, "usage", None)  # Một số response không trả usage nên cần đọc an toàn.
                        logger.info("llm_ms=%.1f retry=%d account=%d tokens=%s", (time.perf_counter()-started)*1000, attempt, index + 1, getattr(usage, "total_tokens", None))  # Chỉ ghi số đo và thứ tự tài khoản, không ghi key/prompt.
                        return result  # Thành công thì dừng ngay, không gọi thêm tài khoản khác.
                    except Exception as error:  # Phân loại lỗi SDK mà không nuốt CancelledError do client ngắt.
                        attempt += 1  # Mỗi request lỗi đều được tính vào ngân sách retry/call.
                        if isinstance(error, _AccountModelCooldown):  # Tài khoản/model này đã cooldown từ lượt trước, nên không cần gọi SDK lần nữa.
                            last_error = error  # Giữ nhãn quota/quyền để caller chọn model/provider dự phòng.
                            hoan_luot_goi()  # Key này chưa gọi mạng nên trả lại lượt call đã đặt trước.
                            break  # Bỏ qua key đang cooldown; vòng for chuyển sang key khỏe kế tiếp.
                        kind = error_kind(error)  # Tách lỗi payload, quota, quyền, mạng và server.
                        diagnostic = safe_error(error)  # Lấy bản tóm tắt đã lọc, không log body lỗi nguyên văn.
                        logger.warning("llm_failure=%s status=%s code=%s scope=%s limit=%s requested=%s attempt=%d account=%d", kind, diagnostic["status"], diagnostic["code"], diagnostic["limit"], diagnostic["quota_limit"], diagnostic["requested"], attempt, index + 1)  # Thông tin log đủ chẩn đoán nhưng không chứa API key hay nội dung chat.
                        model_name = str(request_state.get("model") or "").strip()  # Model thực tế được lấy từ proxy đã nhận request.
                        now_error = time.monotonic()  # Dùng một mốc thời gian nhất quán để cập nhật cooldown.
                        if kind not in ("timeout", "connection", "server"):  # Mọi lỗi không phải hạ tầng đều đánh dấu lại.
                            request_state["co_loi_khac"] = True  # _proxy dùng cờ này để không báo hạ tầng lên AI_GUARD khi lỗi lẫn lộn.
                        if kind == "request_size":  # HTTP 413 thật mới được phép thử rút gọn phần lịch sử có thể bỏ.
                            if not reduced_once and request_state["can_reduce"]:  # Không thử rút gọn lặp lại nếu đã thu gọn hoặc không còn lịch sử.
                                request_state["history_limit"] = 2  # Rút lịch sử còn hai tin gần nhất; system/câu hỏi mới vẫn nguyên.
                                if diagnostic["quota_limit"] and diagnostic["requested"] and diagnostic["requested"] > diagnostic["quota_limit"]:  # 413 có quota_limit và requested > quota_limit.
                                    request_state["nen_system"] = max(0.5, min(0.9, diagnostic["quota_limit"] / diagnostic["requested"]))  # Nén phần giữa system theo tỷ lệ hạn mức/đã yêu cầu, giữ ít nhất 50%.
                                request_state["thu_gon"] = True  # Cho proxy làm gọn thêm tin cuối nếu bộ rút gọn hỗ trợ.
                                reduced_once = True  # Đánh dấu để không sửa payload nhiều lần.
                                logger.warning("[GROQ][PAYLOAD_REBUILT] kept_recent_history=2 account=%d", index + 1)  # Ghi tài khoản đã gửi payload rút gọn, không ghi nội dung.
                                continue  # Gửi lại đúng key đang dùng (không khóa tài khoản, không xoay key vì lỗi kích thước).
                            raise  # Payload bắt buộc vẫn vượt giới hạn thì chuyển fallback, không thử lại cùng lỗi.
                        if kind == "rate_limit":  # 429/TPM/RPM: chỉ cooldown riêng (index, model) hoặc index đó rồi sang key khỏe kế tiếp.
                            scope = rate_scope(error)  # Phân biệt quota theo model với quota toàn tài khoản.
                            until = now_error + retry_wait(error)  # Tôn trọng Retry-After hoặc mức nghỉ ngắn mặc định.
                            if scope in {"TPM", "RPM", "TPD", "RPD"} and model_name:  # Quota được gắn với model cụ thể trong tài khoản đang dùng.
                                marker = (index, model_name, scope)  # Khóa cooldown theo đúng tài khoản, model và loại quota.
                                self.account_rate_until[marker] = max(self.account_rate_until.get(marker, 0.0), until)  # Tài khoản khác vẫn được thử cùng model.
                            else:  # ITPM/OTPM/unknown khóa key chính tạm thời theo Retry-After.
                                self.account_wide_until[index] = max(self.account_wide_until.get(index, 0.0), until)  # Chỉ khóa key này; các key khác vẫn dùng được.
                            last_error = error  # Giữ lỗi để fallback/model chain quyết định nếu mọi tài khoản đều hết quota.
                            break  # Kết thúc vòng gọi, ném lỗi cho đường dự phòng.
                        if kind == "auth":  # 401 hoặc API key bị từ chối là lỗi riêng thông tin đăng nhập của tài khoản này.
                            self.cooldown[index] = max(self.cooldown[index], now_error + 600.0)  # Tạm bỏ qua đúng key hỏng trong 10 phút.
                            last_error = error  # Lưu lỗi xác thực cuối cùng để fallback sau khi thử tài khoản khác.
                            break  # Không thử lại chính key này.
                        if kind == "model_permission":  # 403 quyền model/project: đổi key không tự cấp thêm quyền.
                            if model_name:  # Khi biết model, chỉ tạm ngắt cặp tài khoản/model đó.
                                marker = (index, model_name)  # Khóa permission theo tài khoản cụ thể và model bị từ chối.
                                self.account_permission_until[marker] = max(self.account_permission_until.get(marker, 0.0), now_error + 600.0)  # Không chặn model khác hoặc tài khoản khác.
                            else:  # Thiếu tên model thì cooldown tài khoản hiện tại để tránh lặp 403.
                                self.cooldown[index] = max(self.cooldown[index], now_error + 600.0)  # Chỉ khóa đúng tài khoản phát sinh lỗi.
                            last_error = error  # Giữ lỗi quyền để caller quyết định fallback.
                            break  # Kết thúc vòng gọi, ném lỗi cho đường dự phòng.
                        if kind == "organization":  # Provider báo account/org này bị hạn chế quyền.
                            self.account_wide_until[index] = max(self.account_wide_until.get(index, 0.0), now_error + 600.0)  # Tạm khóa key chính vì bị hạn chế quyền.
                            last_error = error  # Lưu chẩn đoán để fallback nếu các tài khoản khác cũng không dùng được.
                            break  # Chuyển sang tài khoản tiếp theo.
                        if kind in ("timeout", "connection", "server"):  # Lỗi hạ tầng của 1 key: cooldown ngắn rồi thử key khỏe kế tiếp.
                            self.cooldown[index] = max(self.cooldown[index], now_error + 5.0)  # Nghỉ ngắn tài khoản vừa timeout để request sau không dội lại ngay.
                            network_attempts += 1  # Đếm lỗi hạ tầng của lượt này để chuyển dự phòng sớm.
                            last_error = error  # Giữ lỗi cuối cho fallback.
                            logger.warning("[GROQ][INFRA_FAIL] network_attempts=%d account=%d", network_attempts, index + 1)  # Chỉ ghi số lần và thứ tự key, không ghi nội dung.
                            break  # Chuyển sang key khỏe kế tiếp; hết key mà vẫn lỗi thì ném lỗi cuối cho đường dự phòng.
                        raise  # Lỗi payload/cấu hình không phân loại được không được retry mù.
            if last_error is not None:  # Tất cả tài khoản đã thử hoặc bị cooldown theo scope riêng.
                raise last_error  # Đưa lỗi gốc đã phân loại cho fallback Groq/Gemini hiện hữu.
            raise RuntimeError("provider_unavailable")  # Trường hợp không có request nào đủ điều kiện để chạy.
        try:  # Timeout ngoài giới hạn cả lượt gọi, gồm request chậm và backoff.
            return await asyncio.wait_for(run(), timeout=self.timeout)  # Tổng thời gian chờ của mọi key trong lượt đúng bằng self.timeout (9 giây).
        except TimeoutError:  # Hết ngân sách thời gian tổng của execute.
            self.guard.ghi_ket_qua(request_state["ticket"], "timeout")  # Ghi timeout nếu vé chưa được ghi kết quả trong proxy.
            raise  # Caller tiếp tục fallback, không tạo câu trả lời giả.

    async def get_status(self):  # Route admin chỉ được thấy trạng thái, không thấy key.
        # Cần đối chiếu cấu trúc trạng thái với UI admin thật khi có đủ repo; True ở đây là cho phép thử gọi theo thời gian nghỉ.
        return [  # Mỗi tài khoản có một trạng thái; không trả API key hoặc thông tin xác thực.
            {  # Dữ liệu tối thiểu cho một tài khoản trong giao diện Admin.
                "index": i + 1,  # Giao diện đếm từ 1, Python lưu vị trí từ 0.
                "available": until <= time.monotonic() and self.account_wide_until.get(i, 0.0) <= time.monotonic(),  # Chỉ xét cooldown tài khoản; model quota được quản lý riêng.
            }  # Kết thúc trạng thái của tài khoản hiện tại.
            for i, until in enumerate(self.cooldown)  # Duyệt từng tài khoản đã nạp mà không gọi API để probe.
        ]  # Trả danh sách trạng thái cho route Admin hiện có.

    async def close(self):  # Giải phóng kết nối khi server dừng.
        for client in self.clients:  # Mỗi client được đóng đúng một lần.
            try:  # Một socket đóng chậm không được giữ toàn bộ tiến trình shutdown.
                await asyncio.wait_for(client.close(), timeout=2.0)  # Giới hạn thời gian đóng từng client.
            except Exception:  # Best-effort cleanup; không che lỗi shutdown chính.
                logger.debug("Groq client close did not finish within the cleanup budget.")  # Không log key hoặc nội dung lỗi.