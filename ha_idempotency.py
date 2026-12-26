"""ha_idempotency.py — chống trả lời trùng / chống trừ 2 lần lượt hỏi khi retry.

Middleware ASGI thuần (không dùng BaseHTTPMiddleware nên không đụng tới body
request và không làm hỏng stream) cho ``POST /api/chat``.

Cách hoạt động
--------------
* Đọc header ``X-Idempotency-Key``. Không có header / key sai định dạng /
  request không có Authorization lẫn Cookie  ->  đi thẳng vào route như cũ.
* Khóa cache cô lập theo ``(method, path, sha256(Authorization + Cookie), key)``
  nên hai tài khoản dùng trùng key cũng không bao giờ thấy response của nhau.
* Coalescing: request trùng đến khi request đầu còn đang chạy sẽ ĐỢI request
  đầu xong rồi nhận cùng kết quả — route ``chat`` (gọi AI,
  ``_require_account(..., consume_question=True)``) chỉ chạy một lần.
* Chỉ cache response 2xx, TTL 300 giây. Replay có header
  ``X-Idempotency-Replayed: true``. Lỗi 4xx/5xx, timeout, exception: KHÔNG
  cache; request đang đợi sẽ tự chạy lại bình thường (một request thành
  "leader" mới, các request còn lại đợi tiếp).

Gắn vào ứng dụng (một dòng, KHÔNG sửa route/lane/model)::

    from ha_idempotency import install_idempotency
    install_idempotency(app)   # gọi TRƯỚC app.add_middleware(CORSMiddleware, ...)

Starlette: middleware add sau cùng là lớp ngoài cùng. Cần để idempotency nằm
BÊN TRONG CORS để response replay vẫn được CORS gắn header như response thường.

Giới hạn: cache nằm trong bộ nhớ của một process. Nếu chạy nhiều worker/instance
thì chỉ chống trùng trong cùng process (Render 1 instance thì đủ).
"""
from __future__ import annotations  # Cho phép dùng type hint tham chiếu kiểu được định nghĩa ở phần sau.

import asyncio  # Dùng Event và wait_for để các request trùng có thể đợi request đầu.
import hashlib  # Băm thông tin đăng nhập để tạo định danh cache mà không lưu token thô.
import json  # Mã hóa payload JSON cho phản hồi 409 khi request phải chờ quá lâu.
import re  # Kiểm tra định dạng của X-Idempotency-Key.
import time  # Dùng đồng hồ monotonic để tính TTL và thời gian chờ ổn định.
from dataclasses import dataclass  # Tạo cấu trúc dữ liệu gọn để lưu response đã cache.
from typing import Any, Awaitable, Callable, Iterable  # Các kiểu gợi ý cho ASGI và cấu hình.

# Scope là ASGI scope; Message là một thông điệp ASGI gửi/nhận; Receive và Send là hai hàm ASGI bất đồng bộ.
Scope = dict[str, Any]  # Kiểu dữ liệu đại diện cho ASGI scope.
Message = dict[str, Any]  # Kiểu dữ liệu đại diện cho một ASGI message.
Receive = Callable[[], Awaitable[Message]]  # Kiểu hàm nhận message từ server/client.
Send = Callable[[Message], Awaitable[None]]  # Kiểu hàm gửi message response.

# Tên header được ASGI chuyển về dạng bytes; khi so sánh header, dùng chữ thường.
IDEMPOTENCY_HEADER = b"x-idempotency-key"
AUTH_HEADER = b"authorization"  # Header xác thực dạng Bearer/token.
COOKIE_HEADER = b"cookie"  # Header cookie, dùng khi app xác thực bằng session cookie.

# Header đánh dấu response được phát lại từ cache thay vì chạy route lần nữa.
REPLAYED_HEADER = (b"x-idempotency-replayed", b"true")

# Chỉ chấp nhận key dài 8–128 ký tự, gồm chữ, số và các dấu ., _, :, -.
_KEY_RE = re.compile(r"^[A-Za-z0-9._:\-]{8,128}$")

# Không phát lại cookie của request cũ; CORS header cũng để middleware CORS tự thêm lại.
_SKIP_REPLAY_HEADERS = {b"set-cookie", b"x-idempotency-replayed"}
_SKIP_REPLAY_PREFIXES = (b"access-control-",)  # Không copy header CORS cũ sang response replay.


@dataclass(slots=True)  # Tạo class chỉ chứa các trường dữ liệu và tối ưu bộ nhớ bằng slots.
class _Stored:  # Đại diện cho một response 2xx đã được lưu vào cache.
    status: int  # Mã trạng thái HTTP, ví dụ 200 hoặc 201.
    headers: list[tuple[bytes, bytes]]  # Các response header được phép lưu và phát lại.
    body: bytes  # Toàn bộ body response đã ghép thành một chuỗi bytes.
    expires_at: float  # Thời điểm cache hết hạn theo time.monotonic().


class IdempotencyMiddleware:  # Middleware chính; mỗi instance giữ cache và danh sách request đang chạy.
    """Middleware ASGI chặn việc chạy lặp cùng một POST /api/chat trong thời gian ngắn."""

    def __init__(  # Khởi tạo middleware và nhận các giới hạn cache/thời gian chờ.
        self,
        app: Callable[[Scope, Receive, Send], Awaitable[None]],  # Ứng dụng ASGI tiếp theo trong chuỗi middleware.
        *,
        paths: Iterable[str] = ("/api/chat",),  # Chỉ áp dụng cho các đường dẫn được liệt kê.
        ttl_seconds: float = 300.0,  # Thời gian lưu kết quả thành công: mặc định 300 giây.
        wait_timeout_seconds: float = 90.0,  # Thời gian request trùng tối đa được phép đợi leader.
        max_entries: int = 512,  # Giới hạn số response được giữ trong cache.
        max_body_bytes: int = 256 * 1024,  # Không cache response có body vượt 256 KiB.
    ) -> None:
        self.app = app  # Lưu ứng dụng ASGI gốc để gọi khi cần chuyển tiếp request.
        self.paths = frozenset(paths)  # Đổi danh sách path thành tập hợp để kiểm tra nhanh.
        self.ttl = float(ttl_seconds)  # Chuẩn hóa TTL thành số thực.
        self.wait_timeout = float(wait_timeout_seconds)  # Chuẩn hóa thời gian chờ thành số thực.
        self.max_entries = int(max_entries)  # Chuẩn hóa giới hạn số entry thành số nguyên.
        self.max_body_bytes = int(max_body_bytes)  # Chuẩn hóa giới hạn kích thước body thành số nguyên.
        # Cache kết quả đã hoàn tất; khóa gồm method, path, định danh tài khoản và idempotency key.
        self._cache: dict[tuple[str, str, str, str], _Stored] = {}
        # Bảng theo dõi request đang xử lý; Event giúp các request trùng chờ leader hoàn tất.
        self._inflight: dict[tuple[str, str, str, str], asyncio.Event] = {}

    # ------------------------------------------------------------------ helpers
    @staticmethod  # Hàm độc lập, không cần truy cập self.
    def _first_header(scope: Scope, name: bytes) -> bytes:  # Đọc một header theo tên.
        """Lấy giá trị đầu tiên của header có tên tương ứng; không có thì trả bytes rỗng."""
        for k, v in scope.get("headers") or ():  # Duyệt danh sách header trong ASGI scope.
            if k.lower() == name:  # Header không phân biệt chữ hoa/chữ thường.
                return v  # Trả giá trị header đầu tiên tìm được.
        return b""  # Không có header thì trả giá trị rỗng.

    def _cache_key(self, scope: Scope) -> tuple[str, str, str, str] | None:  # Xác định request có cần chống trùng không.
        """Tạo khóa cache; trả None nếu request không thuộc phạm vi idempotency."""
        if scope.get("type") != "http" or scope.get("method") != "POST":  # Bỏ qua WebSocket và các method khác POST.
            return None  # Request sẽ được chuyển thẳng tới ứng dụng gốc.
        path = scope.get("path", "")  # Lấy URL path từ ASGI scope.
        if path not in self.paths:  # Chỉ xử lý path đã được cấu hình.
            return None  # Path khác giữ nguyên hành vi ban đầu.
        # Đọc key, giải mã an toàn theo latin-1 rồi bỏ khoảng trắng hai đầu.
        raw_key = self._first_header(scope, IDEMPOTENCY_HEADER).decode("latin-1").strip()
        if not _KEY_RE.match(raw_key):  # Thiếu key hoặc key sai định dạng thì không cache.
            return None  # Chuyển tiếp request như bình thường.
        auth = self._first_header(scope, AUTH_HEADER)  # Lấy Authorization để phân biệt tài khoản.
        cookie = self._first_header(scope, COOKIE_HEADER)  # Lấy Cookie nếu ứng dụng xác thực bằng cookie.
        if not auth and not cookie:  # Không có thông tin nhận diện thì không thể cô lập cache theo user.
            return None  # Tránh để các request vô danh dùng chung kết quả.
        # Ghép cả hai thông tin đăng nhập, có byte phân cách, rồi băm SHA-256 thành định danh.
        identity = hashlib.sha256(auth + b"\x00" + cookie).hexdigest()
        return ("POST", path, identity, raw_key)  # Trả khóa đầy đủ; tài khoản khác sẽ có khóa khác.

    def _purge(self, now: float) -> None:  # Dọn các mục cache hết hạn hoặc dư số lượng.
        """Xóa cache hết hạn và loại bớt entry cũ khi vượt giới hạn."""
        # Vì các entry thường được chèn theo thời gian, kiểm tra entry đầu tiên để dọn dần.
        while self._cache:  # Lặp đến khi cache rỗng hoặc entry đầu vẫn còn hạn và chưa vượt giới hạn.
            first = next(iter(self._cache))  # Lấy khóa được đưa vào dict sớm nhất.
            if self._cache[first].expires_at <= now or len(self._cache) > self.max_entries:  # Hết hạn hoặc cache quá lớn.
                del self._cache[first]  # Xóa entry cũ nhất.
            else:
                break  # Entry đầu còn hạn và cache đủ nhỏ thì dừng dọn.

    @staticmethod  # Hàm tạo danh sách header replay, không cần trạng thái của middleware.
    def _replay_headers(stored: _Stored) -> list[tuple[bytes, bytes]]:  # Thêm header đánh dấu replay.
        return [*stored.headers, REPLAYED_HEADER]  # Giữ header đã lưu và thêm dấu hiệu response được phát lại.

    async def _replay(self, stored: _Stored, send: Send) -> None:  # Phát response đã cache cho request trùng.
        """Gửi lại response đã cache theo định dạng thông điệp ASGI."""
        await send({  # Gửi phần mở đầu response gồm status và headers.
            "type": "http.response.start",
            "status": stored.status,
            "headers": self._replay_headers(stored),
        })
        # Gửi toàn bộ body trong một frame; more_body=False báo response đã kết thúc.
        await send({"type": "http.response.body", "body": stored.body, "more_body": False})

    @staticmethod  # Hàm tiện ích không cần self, dùng để trả lỗi JSON cho request đang chờ quá lâu.
    async def _send_json(send: Send, status: int, payload: dict[str, Any], extra: list[tuple[bytes, bytes]] | None = None) -> None:  # Gửi JSON response thủ công.
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")  # Chuyển dict thành JSON UTF-8, giữ nguyên tiếng Việt.
        headers = [  # Tạo response header cơ bản.
            (b"content-type", b"application/json; charset=utf-8"),  # Báo body là JSON UTF-8.
            (b"content-length", str(len(body)).encode("ascii")),  # Ghi số byte của body.
            *(extra or []),  # Ghép thêm header tùy chọn, ví dụ Retry-After.
        ]
        await send({"type": "http.response.start", "status": status, "headers": headers})  # Gửi status và headers.
        await send({"type": "http.response.body", "body": body, "more_body": False})  # Gửi JSON rồi kết thúc response.

    # -------------------------------------------------------------------- ASGI
    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:  # ASGI entry point nhận mọi request đi qua middleware.
        """Điểm vào của middleware theo giao thức ASGI."""
        ckey = self._cache_key(scope)  # Kiểm tra request và tạo cache key nếu request đủ điều kiện.
        if ckey is None:  # Request không có key hợp lệ hoặc không thuộc POST path mục tiêu.
            await self.app(scope, receive, send)  # Chuyển tiếp nguyên trạng, không đọc hay thay đổi request body.
            return  # Kết thúc middleware cho request này.

        deadline = time.monotonic() + self.wait_timeout  # Tính hạn chờ tuyệt đối để không chờ vô hạn.
        while True:  # Lặp lại sau khi leader hoàn tất để kiểm tra cache hoặc giành quyền chạy.
            now = time.monotonic()  # Lấy thời gian monotonic hiện tại.
            self._purge(now)  # Dọn cache hết hạn trước khi tra cứu.
            stored = self._cache.get(ckey)  # Tìm response đã lưu đúng khóa của tài khoản/request này.
            if stored is not None and stored.expires_at > now:  # Có kết quả và kết quả vẫn còn hạn.
                await self._replay(stored, send)  # Phát lại response, không gọi route/AI lần nữa.
                return  # Kết thúc request replay.
            event = self._inflight.get(ckey)  # Kiểm tra có request cùng khóa đang xử lý không.
            if event is None:  # Không có leader hiện tại.
                break  # Request hiện tại thoát vòng lặp để trở thành leader.
            remaining = deadline - now  # Tính thời gian chờ còn lại.
            if remaining <= 0:  # Đã dùng hết thời gian chờ cho phép.
                await self._busy(send)  # Trả 409 để client biết request trước vẫn đang xử lý.
                return  # Không chạy route lần thứ hai trong tình huống này.
            try:
                await asyncio.wait_for(event.wait(), timeout=remaining)  # Chờ leader báo hoàn tất, có giới hạn thời gian.
            except asyncio.TimeoutError:  # Leader chưa xong trước hạn chờ.
                await self._busy(send)  # Trả phản hồi 409 kèm Retry-After.
                return  # Kết thúc request đang chờ.
            # Leader xong: quay lại đầu vòng lặp để lấy cache; nếu leader lỗi, một waiter sẽ thành leader kế tiếp.

        event = asyncio.Event()  # Tạo tín hiệu hoàn tất riêng cho lượt xử lý mới.
        self._inflight[ckey] = event  # Đăng ký leader trước khi gọi app để request trùng khác có thể nhìn thấy.
        try:
            await self._run_and_capture(ckey, scope, receive, send)  # Chạy route đúng một lần và ghi nhận response nếu hợp lệ.
        finally:
            self._inflight.pop(ckey, None)  # Dọn trạng thái đang chạy kể cả khi route phát sinh exception.
            event.set()  # Đánh thức toàn bộ waiter để chúng kiểm tra cache hoặc lần lượt thử làm leader.

    async def _busy(self, send: Send) -> None:  # Phản hồi 409 khi thời gian chờ đã hết.
        """Trả 409 khi request trùng đã chờ quá lâu mà leader vẫn chưa hoàn tất."""
        await self._send_json(  # Gửi lỗi JSON theo giao thức ASGI.
            send,
            409,  # HTTP 409 Conflict: request trùng đang được xử lý.
            {"detail": "Yêu cầu trước đó vẫn đang được xử lý, hãy thử lại sau ít giây.", "error": "IDEMPOTENCY_IN_PROGRESS"},  # Nội dung lỗi để client nhận biết.
            [(b"retry-after", b"2")],  # Gợi ý client chờ ít nhất 2 giây rồi thử lại.
        )

    async def _run_and_capture(self, ckey: tuple[str, str, str, str], scope: Scope, receive: Receive, send: Send) -> None:  # Chạy app và thu response để cache.
        """Chạy app gốc, chuyển response đến client và đồng thời gom body để cache."""
        start: Message | None = None  # Lưu thông điệp http.response.start khi app phát ra.
        chunks: list[bytes] = []  # Chứa các mảnh body response theo thứ tự.
        size = 0  # Tổng kích thước body đã nhận.
        overflow = False  # Đánh dấu body vượt giới hạn cache.
        complete = False  # Đánh dấu app đã gửi mảnh body cuối cùng.
        client_gone = False  # Đánh dấu client ngắt kết nối hoặc send gặp lỗi.

        async def capture_send(message: Message) -> None:  # Hàm send bọc để chuyển tiếp và ghi lại response.
            """Hàm send trung gian: vừa gửi cho client, vừa thu thập response để cache."""
            nonlocal start, size, overflow, complete, client_gone  # Cho phép cập nhật biến ở scope ngoài.
            mtype = message.get("type")  # Lấy loại ASGI message.
            if mtype == "http.response.start":  # Đây là message mở đầu response.
                start = message  # Lưu status và headers để xét điều kiện cache sau cùng.
            elif mtype == "http.response.body":  # Đây là một phần body response.
                body = message.get("body", b"") or b""  # Lấy body; coi None hoặc thiếu body là bytes rỗng.
                if body and not overflow:  # Chỉ gom dữ liệu nếu có body và chưa vượt giới hạn.
                    size += len(body)  # Cộng số byte vừa nhận vào tổng kích thước.
                    if size > self.max_body_bytes:  # Nếu vượt dung lượng cache cho phép.
                        overflow = True  # Đánh dấu response không được cache.
                        chunks.clear()  # Xóa các phần body đã gom để không giữ dữ liệu thừa.
                    else:
                        chunks.append(body)  # Lưu mảnh body hiện tại theo đúng thứ tự.
                if not message.get("more_body", False):  # more_body=False nghĩa là đây là mảnh cuối.
                    complete = True  # Đánh dấu response đã gửi xong body.
            if client_gone:  # Client đã rớt thì không thử gửi thêm dữ liệu cho send nữa.
                return  # App vẫn tiếp tục chạy để có thể hoàn tất và lưu kết quả.
            try:
                await send(message)  # Chuyển tiếp message tới send gốc để client nhận response như bình thường.
            except Exception:
                # Nếu client rớt giữa chừng, tiếp tục chạy app và vẫn có thể cache kết quả hoàn chỉnh cho lần retry.
                client_gone = True  # Đánh dấu không gửi thêm message cho kết nối đã lỗi.

        await self.app(scope, receive, capture_send)  # Chạy app gốc; exception sẽ truyền ra và không lưu cache.

        if start is None or not complete or overflow:  # Không đủ response hoàn chỉnh hoặc body quá lớn.
            return  # Bỏ qua cache; lần request sau sẽ chạy route theo quy trình bình thường.
        status = int(start.get("status", 0))  # Lấy mã HTTP từ response start.
        if not 200 <= status < 300:  # Chỉ lưu response thành công 2xx, không lưu lỗi 4xx/5xx.
            return  # Không cache lỗi để request retry có thể chạy lại.
        headers: list[tuple[bytes, bytes]] = []  # Chuẩn bị danh sách header an toàn để phát lại.
        for k, v in start.get("headers") or ():  # Duyệt toàn bộ header của response gốc.
            lk = k.lower()  # Chuẩn hóa tên header để lọc không phân biệt hoa/thường.
            if lk in _SKIP_REPLAY_HEADERS or lk.startswith(_SKIP_REPLAY_PREFIXES):  # Bỏ cookie, header replay cũ và CORS header.
                continue  # Không đưa header bị loại vào cache.
            headers.append((k, v))  # Giữ lại các header còn lại.
        now = time.monotonic()  # Lấy thời điểm hiện tại để tính hạn dùng cache.
        self._purge(now)  # Dọn cache trước khi thêm entry mới.
        # Lưu response thành công; body được ghép để lần replay chỉ cần gửi một body hoàn chỉnh.
        self._cache[ckey] = _Stored(status=status, headers=headers, body=b"".join(chunks), expires_at=now + self.ttl)
        self._purge(now)  # Dọn thêm nếu số entry vừa vượt max_entries.


def install_idempotency(app: Any, **options: Any) -> None:  # Hàm tiện ích để đăng ký middleware vào app.
    """Gắn middleware vào FastAPI/Starlette app (gọi trước khi thêm CORSMiddleware)."""
    app.add_middleware(IdempotencyMiddleware, **options)  # Đăng ký middleware với các tùy chọn do ứng dụng truyền vào.
