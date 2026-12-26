"""Nhiệm vụ: giới hạn số lời gọi AI và tạm ngắt provider đang lỗi liên tiếp.
Đầu vào: tên provider, kết quả/lỗi kỹ thuật; đầu ra: vé gọi hoặc lỗi bận có kiểm soát.
Cách dùng: with AI_GUARD.giu_cho('groq') as ve, rồi ghi_thanh_cong/ghi_that_bai.
Không giữ prompt, tài khoản, API key hoặc câu trả lời. Phạm vi bảo vệ là một tiến trình.
"""
import os  # Đọc giới hạn nhỏ do người vận hành đặt trên Render, không đọc hoặc log API key.
import asyncio  # Giới hạn thời gian dọn stream để socket lỗi không giữ tài nguyên mãi.
import inspect  # Hỗ trợ close() của adapter trả coroutine hoặc hoàn tất ngay, không quên await.
import logging  # Chỉ ghi nhãn dọn tài nguyên/cấu hình, không ghi key hoặc nội dung lỗi gốc.
import threading  # Đồng bộ vài bộ đếm ngắn; không giữ khóa trong lúc chờ mạng.
import time  # Tính thời gian nghỉ bằng đồng hồ đơn điệu, không bị đổi giờ hệ thống.
from contextlib import contextmanager  # Bảo đảm trả chỗ kể cả lỗi hoặc người dùng ngắt stream.
from contextvars import ContextVar  # Mỗi lượt chat có cờ dự phòng riêng, không trộn thông tin giữa tài khoản.
from functools import wraps  # Giữ tên/chữ ký khi đánh dấu callback học nền hiện có.
from collections import deque  # Hàng chờ vào trước ra trước (FIFO): thêm ở cuối và lấy ở đầu đều nhanh.
from contextlib import asynccontextmanager  # Cho phép viết `async with` để tự trả chỗ khi lượt chat kết thúc, kể cả khi lỗi.

TRANG_THAI_DU_PHONG = ContextVar("han_degraded_reply", default=None)  # Chỉ lưu nhãn kỹ thuật, không lưu nội dung riêng tư.
LA_TAC_VU_NEN = ContextVar("han_background_ai", default=False)  # Task con có thể thừa hưởng budget chat nên cần cờ ưu tiên riêng.


def tac_vu_ai_nen(function):  # Đánh dấu callback học dài hạn mà không đổi dữ liệu hay tạo thread mới.
    @wraps(function)  # Giữ tên callback để engine hiện hữu vẫn nhìn thấy đúng hàm.
    async def wrapped(*args, **kwargs):  # Giữ nguyên tham số của module học nền.
        token = LA_TAC_VU_NEN.set(True)  # Mỗi asyncio task có cờ riêng, không đổi ưu tiên của chat học sinh khác.
        try:  # Cần trả lại cờ kể cả provider lỗi hoặc task bị cancel.
            return await function(*args, **kwargs)  # Tác vụ nền vẫn chạy khi có chỗ, không bị loại bỏ vĩnh viễn.
        finally:  # Không để code gọi tiếp trong cùng task bị nhận nhầm là background.
            LA_TAC_VU_NEN.reset(token)  # Phục hồi đúng giá trị trước khi gọi callback.
    return wrapped  # Decorator chỉ thêm cờ, không cache kết quả hoặc nội dung người dùng.


def bat_dau_tra_loi():  # Gọi khi bắt đầu một request chat mới.
    TRANG_THAI_DU_PHONG.set(None)  # Không để lượt sau nhận nhầm nhãn fallback của lượt trước.


def ghi_nhan_du_phong(model, reason):  # Đánh dấu khi thật sự chọn một câu trả lời dự phòng.
    allowed_models = {"local-arithmetic", "local-reference", "local-fallback", "gemini-unverified"}  # Chỉ chấp nhận nhãn cố định không chứa key/model tùy ý.
    allowed_reasons = {"providers_unavailable", "provider_fallback"}  # Không đưa chuỗi lỗi SDK vào metadata trả về học sinh.
    safe_model = model if model in allowed_models else "local-fallback"  # Giá trị chưa biết không được phản chiếu ra client.
    safe_reason = reason if reason in allowed_reasons else "providers_unavailable"  # Cố định thông tin đủ hiểu mà không lộ cấu hình.
    TRANG_THAI_DU_PHONG.set({"model": safe_model, "reason": safe_reason, "fallback_used": True, "grounded": False})  # Không tự nhận câu dự phòng đã được RAG hậu kiểm.


def lay_trang_thai_du_phong():  # Dùng khi tạo ChatResponse/done event.
    state = TRANG_THAI_DU_PHONG.get()  # Đọc đúng context của tác vụ chat hiện tại.
    return dict(state) if state is not None else None  # Trả bản sao để caller không sửa lây trạng thái trong context.


class LoiAIChuaSanSang(RuntimeError):  # Lỗi kiểm soát tải không đồng nghĩa server đã sập.
    def __init__(self, reason):  # Chỉ nhận nhãn nội bộ do bộ giới hạn tạo.
        self.reason = reason  # Caller phân biệt quá tải cục bộ với provider đang tạm nghỉ.
        super().__init__("ai_capacity_busy" if reason == "busy" else "ai_circuit_open")  # Không đưa prompt hoặc key vào exception.


class BoGiuOnDinhAI:  # Chia chỗ gọi AI và giữ trạng thái ngắt mạch của hai provider.
    def __init__(self, max_in_flight=4, failure_threshold=5, cooldown_seconds=15.0, clock=time.monotonic):  # Ngưỡng 5 lỗi liên tiếp để vài lỗi mạng thoáng qua không đóng mạch cả pool 19 key; bốn chỗ là mặc định hàm, mặc định chạy thật do doc_gioi_han_ai quyết định.
        if not 1 <= int(max_in_flight) <= 32 or int(failure_threshold) < 1 or float(cooldown_seconds) <= 0:  # Trần nâng lên 32 cho khớp doc_gioi_han_ai, nếu không đặt 17..32 sẽ nổ ValueError ngay lúc import.
            raise ValueError("invalid_ai_guard_settings")  # Không tự bỏ giới hạn chỉ vì biến môi trường sai.
        self.max_in_flight = int(max_in_flight)  # Tổng số I/O AI có thể đang chờ cùng lúc.
        self.failure_threshold = int(failure_threshold)  # Số lỗi tạm thời liên tiếp trước khi cho provider nghỉ.
        self.cooldown_seconds = float(cooldown_seconds)  # Thời gian nghỉ ngắn cho timeout/kết nối/5xx.
        self.clock = clock  # Clock giả giúp test cooldown nhanh, không cần sleep dài.
        self.lock = threading.RLock()  # Chỉ bảo vệ bộ đếm và cờ, không khóa toàn request chat.
        self.active = 0  # Số vé chưa trả, không phải số tài khoản học sinh.
        self.background_active = 0  # Tác vụ nền không được chiếm hết chỗ của chat đang mở.
        self.peak_active = 0  # Chỉ số đối chiếu giới hạn khi chạy mock.
        self.rejected = 0  # Đếm lượt bị chuyển dự phòng trước khi gọi API.
        self.providers = {name: {"failures": 0, "until": 0.0, "probe": False, "generation": 0} for name in ("groq", "gemini")}  # Không tạo dict theo account hoặc prompt gây tăng bộ nhớ.

    def nhan_cho(self, provider, background=False):  # Không tạo hàng chờ vô hạn: bận thì caller đi dự phòng ngay.
        with self.lock:  # Cập nhật kiểm tra và tăng bộ đếm trong cùng một khóa.
            if provider not in self.providers:  # Chỉ hai provider đã được tích hợp được cấp vé.
                raise ValueError("unknown_provider")  # Lỗi lập trình không được biến thành gọi mạng tùy ý.
            state = self.providers[provider]  # Trạng thái riêng của Groq hoặc Gemini.
            now = self.clock()  # Dùng cùng một mốc khi xét hạn nghỉ và half-open probe.
            if state["until"] > now or state["probe"]:  # Provider đang nghỉ hoặc đã có một lượt thử phục hồi.
                self.rejected += 1  # Ghi số lượt được bảo vệ khỏi chờ provider lỗi.
                raise LoiAIChuaSanSang("circuit")  # Không xoay key để né quota hoặc gửi thêm probe song song.
            reserved = min(2, max(1, self.max_in_flight - 1))  # Giữ ít nhất một chỗ chat; cấu hình hai chỗ vẫn cho một tác vụ nền khi đang rảnh.
            background_full = background and (self.background_active >= 1 or self.active >= self.max_in_flight - reserved)  # Tối đa một tác vụ nền và không chiếm chỗ dành riêng cho chat.
            if self.active >= self.max_in_flight or background_full:  # Không cho vô hạn coroutine cùng chờ LLM.
                self.rejected += 1  # Không lưu câu hỏi của lượt bị từ chối.
                raise LoiAIChuaSanSang("busy")  # Đây là lỗi tải cục bộ, không phải lỗi quota provider.
            probe = state["until"] > 0  # Sau khi hết cooldown chỉ cho một lượt kiểm tra phục hồi.
            state["probe"] = probe  # Các request tiếp theo sẽ đi dự phòng cho tới khi probe kết thúc.
            self.active += 1  # Chỉ tăng khi đã chắc chắn có thể cấp vé.
            self.background_active += int(bool(background))  # Theo dõi riêng số tác vụ nền đang có vé.
            self.peak_active = max(self.peak_active, self.active)  # Kiểm tra được liệu code có vượt giới hạn đã đặt.
            return {"provider": provider, "generation": state["generation"], "probe": probe, "background": bool(background), "released": False, "outcome": None}  # Vé không chứa key, tài khoản hay nội dung chat.

    def tra_cho(self, ticket):  # Có thể được gọi từ finally kể cả sau lỗi hoặc cancel.
        if ticket is None:  # Request chưa nhận được vé thì không có gì cần trả.
            return  # Tránh giảm nhầm bộ đếm của người khác.
        with self.lock:  # Không trả cùng vé hai lần khi có nhiều nhánh dọn tài nguyên.
            if ticket["released"]:  # finally và nhánh lỗi có thể cùng gọi dọn.
                return  # Bộ đếm không được giảm xuống âm.
            ticket["released"] = True  # Đánh dấu trước khi giảm để chống gọi lặp.
            self.active -= 1  # Trả một chỗ I/O AI cho request tiếp theo.
            self.background_active -= int(ticket["background"])  # Trả riêng chỗ nền nếu vé đó là background.
            state = self.providers[ticket["provider"]]  # Chỉ sửa cờ probe thuộc provider của vé.
            if ticket["probe"] and ticket["generation"] == state["generation"]:  # Vé cũ không được dọn probe của thế hệ ngắt mạch mới.
                state["probe"] = False  # Cancel cũng không được để probe bị kẹt vĩnh viễn.

    def ghi_ket_qua(self, ticket, kind=None, wait_seconds=60.0):  # Ghi đúng một kết quả cho mỗi vé thật sự đã gọi provider.
        if ticket is None:  # Bận/circuit trước khi nhận vé không phải một lần provider hỏng.
            return  # Không tự ngắt mạch vì chính giới hạn tải của server.
        with self.lock:  # Kết quả và việc tăng thế hệ phải nhìn thấy cùng lúc.
            if ticket["outcome"] is not None:  # SDK timeout và timeout ngoài có thể báo cùng một lần gọi.
                return  # Không đếm hai lỗi hoặc hai lần thành công cho cùng vé.
            ticket["outcome"] = kind or "success"  # Chỉ lưu nhãn, không giữ exception có thể chứa request.
            state = self.providers[ticket["provider"]]  # Mỗi provider có chuỗi lỗi và cooldown độc lập.
            if ticket["generation"] != state["generation"]:  # Lượt cũ hoàn tất sau khi provider đã bị ngắt mạch.
                return  # Không để thành công cũ đóng circuit mới một cách sai lệch.
            if kind is None:  # Provider đã trả kết quả tốt hoặc probe phục hồi thành công.
                state.update(failures=0, until=0.0, probe=False)  # Mở lại cho các lượt gọi bình thường.
                return  # Không chạy tiếp phần xử lý lỗi.
            if kind in ("request_size", "context", "configuration", "auth", "busy", "circuit", "rate_limit_model"):  # Provider đã phản hồi; lỗi payload/quyền/model không phải mất kết nối toàn provider.
                state.update(failures=0, until=0.0, probe=False)  # Xóa chuỗi lỗi mạng và trạng thái half-open cũ; key/model cụ thể do caller tự cooldown.
                return  # Không mở circuit cho lỗi không chứng minh provider đang mất kết nối.
            if kind not in ("timeout", "connection", "server", "rate_limit", "organization"):  # Không đoán loại lỗi chưa biết.
                return  # Giữ trạng thái hiện có để cần chẩn đoán rõ hơn.
            state["failures"] += 1  # Chỉ đếm lỗi kỹ thuật đã được phân loại.
            permanent_wait = kind in ("rate_limit", "organization")  # Quota/quyền tổ chức cần dừng ngay, không chờ đủ ngưỡng lỗi liên tiếp.
            if not permanent_wait and not ticket["probe"] and state["failures"] < self.failure_threshold:  # Một lỗi mạng đơn lẻ vẫn có thể thử lại hữu hạn.
                return  # Không đóng cả provider vì một lỗi chập chờn thoáng qua.
            seconds = 600.0 if kind == "organization" else max(3.0, float(wait_seconds)) if kind == "rate_limit" else self.cooldown_seconds  # Tôn trọng Retry-After và không xoay key né quota tổ chức.
            state.update(until=self.clock() + seconds, probe=False, generation=state["generation"] + 1)  # Ngắt mạch và vô hiệu quyền đóng circuit của các vé cũ.

    @contextmanager  # Dọn chỗ bằng finally mà không chặn event loop trong lúc chờ mạng.
    def giu_cho(self, provider, background=False):  # Cùng một cơ chế dùng cho stream, non-stream và Gemini.
        ticket = self.nhan_cho(provider, background)  # Bận thì ném lỗi trước khi phát sinh request API.
        try:  # Vé phải được trả trong mọi đường kết thúc.
            yield ticket  # Caller mới thực hiện await SDK, ngoài khóa bộ đếm.
        finally:  # Chạy cả khi provider lỗi, deadline hết hoặc người dùng đóng tab.
            self.tra_cho(ticket)  # Chỉ dọn tài nguyên; caller ghi loại lỗi đúng tại nơi biết nguyên nhân.

    def thong_ke(self):  # Chỉ dùng trong test/log quản trị, không trả dữ liệu tài khoản.
        with self.lock:  # Lấy snapshot nhất quán của các bộ đếm.
            return {"active": self.active, "background_active": self.background_active, "peak_active": self.peak_active, "max_in_flight": self.max_in_flight, "rejected": self.rejected}  # Không giả vờ đây là RAM/CPU hay năng lực 80 người trên Render.


async def dong_stream_an_toan(stream):  # Dọn response khi xong, đứt mạng hoặc client ngắt giữa chừng.
    close = getattr(stream, "close", None)  # Adapter giả/cũ có thể không cung cấp close, không đoán API không tồn tại.
    if not callable(close):  # Không gọi một thuộc tính không phải hàm.
        return  # Không có tài nguyên hỗ trợ đóng qua giao thức này.
    try:  # Dọn lỗi không được ghi đè lỗi provider hoặc đáp án vừa nhận.
        result = close()  # Gọi đúng close của response/SDK hiện tại, không đóng toàn client dùng chung.
        if inspect.isawaitable(result):  # Async SDK cần await thì mới thật sự giải phóng HTTP connection.
            await asyncio.wait_for(result, timeout=1.0)  # Dọn tối đa một giây, không nhân timeout của lượt chat.
    except Exception:  # Timeout/lỗi đóng socket được ghi nhãn an toàn rồi dừng.
        logging.getLogger("han.performance").warning("stream_close_failed")  # Không log exception vì có thể kèm request hoặc header.


def doc_gioi_han_ai():  # Cấu hình sai không được làm app chết ngay khi import module.
    try:  # Biến môi trường có thể để trống, gõ chữ hoặc vượt miền an toàn.
        value = int(os.getenv("HAN_AI_MAX_IN_FLIGHT", "8"))  # Đây là số I/O model đồng thời (mặc định 8), không phải số tài khoản được tạo.
        if not 1 <= value <= 32:  # Cho điều chỉnh trong 1..32 để chịu được 80 người mà vẫn có trần hữu hạn.
            raise ValueError("invalid_limit")  # Không lấy 80 lượt gọi model cùng lúc chỉ vì có 80 người tham gia.
        return value  # Người vận hành có thể tăng/giảm qua biến môi trường rồi đo lại.
    except (ValueError, TypeError):  # Sai cấu hình thì dùng mức mặc định hữu hạn thay vì bỏ giới hạn.
        logging.getLogger("han.performance").warning("invalid_ai_capacity_setting_using_default")  # Không in nguyên giá trị biến môi trường có thể bị đặt nhầm bí mật.
        return 8  # Giữ app khởi động được và vẫn có bảo vệ tải, khớp mặc định mới.


AI_GUARD = BoGiuOnDinhAI(max_in_flight=doc_gioi_han_ai())  # Dùng chung trong một worker; nhiều worker cần bộ giới hạn chung bên ngoài.


# --------------------------------------------------------------------------
# HÀNG CHỜ CHAT: khi quá số lượt chạy cùng lúc thì XẾP HÀNG (chờ tối đa vài giây) thay vì bị từ chối ngay.
# Chỉ dùng bộ nhớ của một tiến trình (server chạy một worker). Nhiều worker thì cần hàng chờ dùng chung bên ngoài.
# --------------------------------------------------------------------------
class HangChoDay(RuntimeError):  # Lỗi báo hàng chờ đã đầy hoặc người này đã có một lượt đang chờ.
    """Hàng chờ đã đầy; nơi gọi nên báo người dùng thử lại sau."""  # Mô tả ngắn cho người đọc code.


class HetGioCho(RuntimeError):  # Lỗi báo đã chờ quá lâu mà vẫn chưa tới lượt.
    """Chờ quá thời gian tối đa; nơi gọi nên báo người dùng thử lại sau."""  # Mô tả ngắn cho người đọc code.


class _NguoiCho:  # Gói thông tin của một lượt chat đang đứng chờ trong hàng.
    __slots__ = ("key", "future", "since")  # Chỉ có ba trường nên giữ gọn bộ nhớ khi có nhiều người chờ.

    def __init__(self, key, future, since):  # Hàm tạo nhận khóa người dùng, "cờ" báo tới lượt và thời điểm bắt đầu chờ.
        self.key = key  # Khóa người dùng (không chứa nội dung chat) để mỗi người chỉ giữ một chỗ chờ.
        self.future = future  # Future được đặt kết quả khi tới lượt, hoặc bị hủy khi hết giờ chờ.
        self.since = since  # Thời điểm vào hàng theo đồng hồ đơn điệu để tính thời gian đã chờ.


class HangChoChat:  # Hàng chờ có giới hạn đặt trước khi xử lý một lượt chat.
    def __init__(self, max_concurrent=3, max_waiting=30, max_wait_seconds=15.0, clock=time.monotonic):  # Nhận số lượt chạy cùng lúc, số chỗ chờ, giây chờ tối đa và đồng hồ.
        if int(max_concurrent) < 1 or int(max_waiting) < 0 or float(max_wait_seconds) <= 0:  # Chặn cấu hình vô lý trước khi chạy server.
            raise ValueError("invalid_queue_limits")  # Báo lỗi cấu hình thay vì chạy với giá trị sai.
        self.max_concurrent = int(max_concurrent)  # Số lượt chat được xử lý cùng lúc.
        self.max_waiting = int(max_waiting)  # Số lượt tối đa được đứng chờ trong hàng.
        self.max_wait_seconds = float(max_wait_seconds)  # Mỗi lượt chờ tối đa bấy nhiêu giây.
        self.clock = clock  # Đồng hồ có thể thay bằng đồng hồ giả khi kiểm thử.
        self.active = 0  # Số lượt đang được xử lý.
        self.waiters = deque()  # Danh sách người đang chờ, người vào trước đứng đầu.
        self.peak_waiting = 0  # Số người chờ nhiều nhất từng thấy, để biết giờ cao điểm.
        self.rejected_full = 0  # Đếm số lượt bị từ chối vì hàng đầy hoặc người này đã có chỗ chờ.
        self.timed_out = 0  # Đếm số lượt chờ quá lâu.
        self.served_after_wait = 0  # Đếm số lượt phải chờ rồi mới được xử lý.

    def so_dang_cho(self):  # Đếm số người thật sự còn đang chờ.
        return sum(1 for item in self.waiters if not item.future.done())  # Không đếm người đã hết giờ hoặc đã được gọi.

    def _vi_tri(self, waiter):  # Tính vị trí hiện tại của một người trong hàng (1 là người kế tiếp).
        position = 0  # Bắt đầu đếm từ 0.
        for item in self.waiters:  # Duyệt hàng từ đầu hàng.
            if not item.future.done():  # Chỉ tính người vẫn còn đang chờ.
                position += 1  # Mỗi người còn chờ làm vị trí tăng một.
            if item is waiter:  # Gặp đúng người cần tìm.
                return position  # Trả vị trí hiện tại.
        return 0  # Không còn trong hàng nghĩa là đã tới lượt hoặc đã rời đi.

    def _bo_khoi_hang(self, waiter):  # Gỡ một người khỏi hàng (khi hết giờ hoặc bị hủy).
        try:  # Người đó có thể đã bị lấy ra khỏi hàng trước đó.
            self.waiters.remove(waiter)  # Gỡ khỏi hàng.
        except ValueError:  # Không còn trong hàng thì không cần làm gì thêm.
            pass  # Bỏ qua lỗi vì mục tiêu (không còn trong hàng) đã đạt.

    def _tra(self):  # Trả một chỗ xử lý: nhường cho người chờ đầu hàng, nếu không ai chờ thì giảm số lượt đang chạy.
        if self.active > self.max_concurrent:  # Đang vượt giới hạn vì có tin khẩn cấp vào thẳng.
            self.active -= 1  # Chỉ thu hẹp lại, chưa nhường chỗ cho ai để đưa số lượt về đúng giới hạn.
            return  # Kết thúc việc trả chỗ.
        while self.waiters:  # Còn người trong hàng thì thử nhường chỗ.
            waiter = self.waiters.popleft()  # Lấy người đứng đầu hàng ra khỏi hàng.
            if not waiter.future.done():  # Người này vẫn đang chờ (chưa hết giờ, chưa bị hủy).
                waiter.future.set_result(True)  # Báo cho họ biết đã tới lượt; chỗ được chuyển thẳng nên `active` giữ nguyên.
                return  # Xong việc nhường chỗ.
        self.active = max(0, self.active - 1)  # Không còn ai chờ thì giải phóng chỗ.

    async def _bao_vi_tri(self, waiter, on_wait):  # Tác vụ nền: báo vị trí trong hàng mỗi khi thay đổi.
        last = -1  # Vị trí đã báo gần nhất; -1 nghĩa là chưa báo lần nào.
        try:  # Lỗi khi báo vị trí không được làm hỏng lượt chat.
            while not waiter.future.done():  # Tiếp tục khi người này còn đang chờ.
                position = self._vi_tri(waiter)  # Tính vị trí hiện tại.
                if position != last:  # Chỉ báo khi vị trí thay đổi để khỏi gửi thừa.
                    last = position  # Ghi nhớ vị trí vừa báo.
                    await on_wait(position, self.clock() - waiter.since)  # Gọi hàm báo (vị trí, số giây đã chờ) của nơi gọi.
                await asyncio.sleep(1.0)  # Nghỉ một giây rồi kiểm tra lại.
        except asyncio.CancelledError:  # Bị hủy khi người này đã vào xử lý hoặc rời đi.
            raise  # Phát lại tín hiệu hủy để tác vụ kết thúc đúng cách.
        except Exception:  # Lỗi bất kỳ của hàm báo vị trí.
            logging.getLogger("han.performance").warning("queue_notify_failed")  # Chỉ ghi tên sự kiện, không ghi nội dung chat.

    async def _vao(self, key, on_wait, uu_tien):  # Xin một chỗ xử lý; có thể phải chờ trong hàng.
        if uu_tien:  # Tin nhắn khẩn cấp về an toàn không bao giờ phải xếp hàng.
            self.active += 1  # Cho chạy ngay, chấp nhận vượt giới hạn một chút để không làm chậm người đang gặp nguy.
            return  # Vào luôn.
        if self.active < self.max_concurrent and not self.waiters:  # Còn chỗ trống và không ai đang chờ trước mình.
            self.active += 1  # Chiếm một chỗ.
            return  # Vào luôn, không phải chờ.
        if len(self.waiters) >= self.max_waiting or (key and any(item.key == key for item in self.waiters)):  # Hàng đầy, hoặc người này đã có một lượt đang chờ.
            self.rejected_full += 1  # Ghi nhận một lượt bị từ chối.
            raise HangChoDay("queue_full")  # Báo hàng đầy để nơi gọi trả câu "đang bận".
        waiter = _NguoiCho(key, asyncio.get_running_loop().create_future(), self.clock())  # Tạo phiếu chờ gồm khóa, cờ báo tới lượt và giờ vào hàng.
        self.waiters.append(waiter)  # Đứng vào cuối hàng.
        self.peak_waiting = max(self.peak_waiting, self.so_dang_cho())  # Cập nhật mức người chờ cao nhất.
        notifier = asyncio.create_task(self._bao_vi_tri(waiter, on_wait)) if on_wait is not None else None  # Chạy nền việc báo vị trí nếu nơi gọi có yêu cầu.
        try:  # Chờ tới lượt, có giới hạn thời gian.
            await asyncio.wait_for(waiter.future, timeout=self.max_wait_seconds)  # Đợi cờ được bật; quá giờ thì hủy cờ và ném TimeoutError.
        except asyncio.TimeoutError:  # Chờ quá lâu mà chưa tới lượt.
            self.timed_out += 1  # Ghi nhận một lượt hết giờ chờ.
            self._bo_khoi_hang(waiter)  # Gỡ khỏi hàng để không chiếm chỗ.
            raise HetGioCho("queue_timeout") from None  # Báo hết giờ chờ, không kèm chi tiết nội bộ.
        except BaseException:  # Bị hủy giữa chừng, ví dụ người dùng đóng trang.
            if waiter.future.done() and not waiter.future.cancelled():  # Chỗ đã được nhường cho mình nhưng chưa kịp dùng.
                self._tra()  # Trả chỗ lại cho người kế tiếp, tránh làm rò rỉ chỗ.
            else:  # Chưa được nhường chỗ.
                self._bo_khoi_hang(waiter)  # Chỉ cần rời khỏi hàng.
            raise  # Phát lại tín hiệu hủy hoặc lỗi gốc.
        finally:  # Luôn chạy dù thành công hay lỗi.
            if notifier is not None:  # Có tác vụ báo vị trí đang chạy nền.
                notifier.cancel()  # Dừng việc báo vị trí vì không còn đứng chờ.
        self.served_after_wait += 1  # Ghi nhận một lượt đã chờ rồi được xử lý.
        if on_wait is not None:  # Nơi gọi muốn biết khi tới lượt.
            try:  # Lỗi khi báo không được làm hỏng lượt chat.
                await on_wait(0, self.clock() - waiter.since)  # Báo vị trí 0 nghĩa là đã tới lượt, kèm số giây đã chờ.
            except Exception:  # Lỗi bất kỳ của hàm báo.
                pass  # Bỏ qua vì chỉ là thông tin hiển thị.

    @asynccontextmanager  # Biến hàm thành khối `async with` để chỗ luôn được trả lại.
    async def luot(self, key="", on_wait=None, uu_tien=False):  # Cách dùng: `async with HANG_CHO_CHAT.luot(key, on_wait, uu_tien): ...`.
        await self._vao(str(key or ""), on_wait, bool(uu_tien))  # Xin chỗ (có thể phải chờ hoặc bị từ chối bằng ngoại lệ).
        try:  # Bảo đảm trả chỗ dù lượt chat lỗi hay bị hủy.
            yield  # Trả quyền điều khiển cho khối `async with` để xử lý lượt chat.
        finally:  # Luôn chạy khi khối xử lý kết thúc.
            self._tra()  # Trả chỗ cho người kế tiếp.

    def thong_ke(self):  # Số liệu cho log và trang quản trị; không chứa nội dung hay tài khoản.
        return {"active": self.active, "waiting": self.so_dang_cho(), "peak_waiting": self.peak_waiting, "max_concurrent": self.max_concurrent, "max_waiting": self.max_waiting, "max_wait_seconds": self.max_wait_seconds, "rejected_full": self.rejected_full, "timed_out": self.timed_out, "served_after_wait": self.served_after_wait}  # Gom các bộ đếm vào một từ điển.


def doc_cau_hinh_hang_cho(so_luot_mac_dinh):  # Đọc cấu hình hàng chờ từ biến môi trường; sai thì dùng mặc định.
    def doc_so(ten, mac_dinh, thap, cao):  # Hàm phụ đọc một số trong khoảng cho phép.
        try:  # Biến môi trường có thể trống, gõ chữ hoặc vượt khoảng an toàn.
            value = float(os.getenv(ten, str(mac_dinh)))  # Đọc biến và đổi sang số.
            if not thap <= value <= cao:  # Giá trị nằm ngoài khoảng cho phép.
                raise ValueError("out_of_range")  # Coi như cấu hình sai.
            return value  # Trả giá trị hợp lệ.
        except (ValueError, TypeError):  # Cấu hình sai.
            logging.getLogger("han.performance").warning("invalid_queue_setting_using_default")  # Không in giá trị biến vì có thể bị gõ nhầm bí mật.
            return mac_dinh  # Dùng giá trị mặc định thay vì làm app dừng.
    return (  # Trả bộ ba cấu hình cho nơi gọi.
        int(doc_so("HAN_CHAT_MAX_CONCURRENT", so_luot_mac_dinh, 1, 32)),  # Số lượt chat xử lý cùng lúc.
        int(doc_so("HAN_CHAT_MAX_WAITING", 80, 0, 200)),  # Mặc định 80 chỗ chờ, đủ cho 80 người cùng lúc; vẫn chỉnh được qua biến môi trường.
        float(doc_so("HAN_CHAT_MAX_WAIT_SECONDS", 45.0, 1.0, 60.0)),  # Mặc định chờ tối đa 45 giây mỗi lượt; vẫn chỉnh được qua biến môi trường.
    )  # Đóng bộ ba cấu hình.


_SO_LUOT_CHAT, _SO_CHO_TOI_DA, _GIAY_CHO_TOI_DA = doc_cau_hinh_hang_cho(max(1, AI_GUARD.max_in_flight - 2))  # Mặc định chừa hai chỗ AI cho tác vụ phụ (bộ lọc an toàn, trí nhớ) nên số lượt chat = số chỗ AI trừ 2, tối thiểu 1.
HANG_CHO_CHAT = HangChoChat(_SO_LUOT_CHAT, _SO_CHO_TOI_DA, _GIAY_CHO_TOI_DA)  # Một hàng chờ dùng chung trong một worker.