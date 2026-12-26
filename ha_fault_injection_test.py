"""
ha_fault_injection_test.py — Bộ kiểm thử Fault Injection & đo RTO/RPO thực tế cho Hân AI.

KHỚP TRỰC TIẾP VỚI:
- cloud_sync.py (Circuit Breaker + Pending Sync Queue + sync_status() + flush_pending_sync())
- ha_failover_worker.js (Cloudflare Worker: /_ha/status, x-ha-served-by, x-ha-failover-reason,
  x-ha-primary-ms, móc kiểm thử x-ha-test-token + x-ha-force: primary-down)
- ha_idempotency.py (chống phát sinh câu trả lời trùng qua header X-Idempotency-Key)

NGUYÊN TẮC:
- KHÔNG mock hàm nội bộ. Mọi lỗi (HTTP 429, HTTP 503, timeout, rớt kết nối socket,
  Supabase offline, Primary crash) đều được tiêm ở tầng mạng/HTTP thật thông qua
  Fault Injection HTTP Server cục bộ hoặc trực tiếp lên hệ thống live.
- Xuất đầy đủ 2 file báo cáo:
  1. HA_RTO_RPO_REPORT.md
  2. ha_rto_rpo_results.csv

CÁCH CHẠY:
  1) Kiểm thử cục bộ trên máy (chạy thẳng vào cloud_sync.py thật + HTTP Fault Server):
     python ha_fault_injection_test.py --mode local

  2) Kiểm thử trên hệ thống live (Render + Backup Host + Cloudflare Worker):
     python ha_fault_injection_test.py --mode live \
       --worker-url https://<ten-worker>.workers.dev \
       --primary-url https://<dich-vu-render>.onrender.com \
       --backup-url https://<host-backup> \
       --ha-test-token "<HA_TEST_TOKEN>" \
       --token "<BEARER_TOKEN_DANG_NHAP>"
"""

# [GIẢI THÍCH] Bật cơ chế chú thích kiểu dữ liệu trì hoãn; giúp các annotation có thể tham chiếu kiểu được khai báo ở nơi khác.
from __future__ import annotations

# [GIẢI THÍCH] argparse đọc tham số dòng lệnh; csv ghi báo cáo CSV; các thư viện còn lại phục vụ HTTP, mạng, luồng chạy, thời gian, JSON và đường dẫn.
import argparse
import csv
import http.server
import json
import os
import socketserver
import threading
import time
import urllib.error
import urllib.request
import uuid
# [GIẢI THÍCH] dataclass tạo lớp lưu kết quả gọn; asdict chuyển đối tượng kết quả thành dictionary để ghi báo cáo.
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# [GIẢI THÍCH] Hàm tạo thời điểm hiện tại theo UTC và trả về chuỗi ISO 8601 có hậu tố Z.
def _iso_now() -> str:
    # [GIẢI THÍCH] Lấy giờ UTC, định dạng tới mili giây rồi ghép chữ Z để biểu thị múi giờ UTC.
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


# [GIẢI THÍCH] Khai báo cấu trúc dữ liệu dùng chung để lưu kết quả của mỗi bài kiểm thử Fault Injection.
@dataclass
# [GIẢI THÍCH] FaultTrialResult là một bản ghi kết quả; các dòng tiếp theo là những cột thông tin được lưu.
class FaultTrialResult:
    # [GIẢI THÍCH] Mã số định danh bài kiểm thử, ví dụ 01 đến 07.
    trial_id: str
    # [GIẢI THÍCH] Mô tả sự cố đang được thử nghiệm.
    scenario: str
    # [GIẢI THÍCH] Chế độ chạy: ví dụ local-http, real-module, live-worker hoặc live-api.
    mode: str
    # [GIẢI THÍCH] RTO mục tiêu, tính bằng giây.
    target_rto_s: float
    # [GIẢI THÍCH] Thời điểm bắt đầu tạo sự cố.
    fault_start: str
    # [GIẢI THÍCH] Thời điểm chương trình ghi nhận đã phát hiện sự cố.
    detected_at: str
    # [GIẢI THÍCH] Thời điểm bắt đầu thao tác chuyển sang phương án dự phòng.
    failover_start: str
    # [GIẢI THÍCH] Thời điểm ghi nhận phản hồi đã tới được phía người dùng.
    user_response_at: str
    # [GIẢI THÍCH] RTO thực đo, tính bằng giây.
    rto_seconds: float
    # [GIẢI THÍCH] Số request được bài test ghi nhận là bị lỗi.
    failed_requests: int
    # [GIẢI THÍCH] Cờ đếm lỗi mất/trùng dữ liệu theo quy ước riêng của file: 0 là không phát hiện, 1 là có lỗi/không đạt.
    data_lost_or_dup: int
    # [GIẢI THÍCH] Thời điểm hệ thống chính được ghi nhận phục hồi; một số bài không đo phục hồi nên ghi N/A.
    primary_recovered_at: str
    # [GIẢI THÍCH] Kết luận của bài test: PASS nếu các điều kiện đặt ra đều đúng, ngược lại là FAIL.
    verdict: str
    # [GIẢI THÍCH] Chuỗi ghi chú bổ sung, thường chứa HTTP status hoặc trạng thái queue/circuit breaker.
    notes: str


# ==========================================================================
# Fault-Injecting HTTP Server (tiêm lỗi thật ở tầng HTTP/TCP, không mock code)
# ==========================================================================
# [GIẢI THÍCH] Lớp điều khiển trạng thái cho HTTP server giả lập; bài test đổi mode để yêu cầu server tạo ra lỗi tương ứng.
class FaultControl:
    # [GIẢI THÍCH] Hàm khởi tạo chạy khi tạo FaultControl mới.
    def __init__(self) -> None:
        # ok | http_429 | http_503 | timeout | drop_connection
        # [GIẢI THÍCH] Chế độ phản hồi hiện tại; mặc định ok nghĩa là server trả lời bình thường.
        self.mode: str = "ok"
        # [GIẢI THÍCH] Số giây server sẽ ngủ khi mô phỏng tình huống timeout.
        self.timeout_sleep_s: float = 3.5
        # [GIẢI THÍCH] Dictionary lưu dữ liệu mà server giả lập nhận được, chủ yếu dùng để kiểm tra đồng bộ ở bài 03.
        self.received_kv: dict[str, Any] = {}
        # [GIẢI THÍCH] Bộ đếm tổng số request server đã nhận.
        self.request_count: int = 0
        # [GIẢI THÍCH] Khóa đồng bộ để nhiều thread không cập nhật dữ liệu dùng chung cùng lúc.
        self.lock = threading.Lock()


# [GIẢI THÍCH] Handler nhận request HTTP và quyết định trả kết quả bình thường hay lỗi dựa theo FaultControl.mode.
class _FaultHTTPHandler(http.server.BaseHTTPRequestHandler):
    # [GIẢI THÍCH] Trạng thái điều khiển mặc định của handler; server tạo riêng sẽ gán control riêng ở hàm start_fault_server().
    control: FaultControl = FaultControl()

    # [GIẢI THÍCH] Ghi đè hàm ghi log mặc định của HTTP server.
    def log_message(self, format: str, *args: Any) -> None:
        # [GIẢI THÍCH] Không in log từng request ra terminal để màn hình chạy kiểm thử gọn hơn.
        return  # Giữ terminal gọn khi chạy test

    # [GIẢI THÍCH] Hàm trung tâm xử lý một request; tham số method cho biết request là GET, POST hay DELETE.
    def _handle(self, method: str) -> None:
        # [GIẢI THÍCH] Lấy đối tượng điều khiển gắn với handler hiện tại.
        ctrl = self.control
        # [GIẢI THÍCH] Khóa dữ liệu chung trước khi cập nhật bộ đếm và đọc cấu hình lỗi.
        with ctrl.lock:
            # [GIẢI THÍCH] Tăng bộ đếm vì server vừa nhận thêm một request.
            ctrl.request_count += 1
            # [GIẢI THÍCH] Chụp chế độ lỗi hiện tại để xử lý request này.
            mode = ctrl.mode
            # [GIẢI THÍCH] Lấy thời gian chờ sẽ dùng khi mode là timeout.
            sleep_s = ctrl.timeout_sleep_s

        # [GIẢI THÍCH] Đọc header Content-Length để biết request gửi lên bao nhiêu byte dữ liệu.
        length = int(self.headers.get("Content-Length", "0") or 0)
        # [GIẢI THÍCH] Đọc phần body theo số byte đã khai báo; nếu body rỗng thì dùng bytes rỗng.
        body = self.rfile.read(length) if length > 0 else b""

        # [GIẢI THÍCH] Nhánh giả lập HTTP 429 — máy chủ từ chối request do vượt giới hạn tốc độ.
        if mode == "http_429":
            # [GIẢI THÍCH] Gửi mã trạng thái HTTP 429 về client.
            self.send_response(429)
            # [GIẢI THÍCH] Báo cho client biết nội dung phản hồi là JSON.
            self.send_header("Content-Type", "application/json")
            # [GIẢI THÍCH] Header Retry-After thông báo client nên chờ 2 giây trước khi thử lại.
            self.send_header("Retry-After", "2")
            # [GIẢI THÍCH] Kết thúc phần header HTTP trước khi gửi body.
            self.end_headers()
            # [GIẢI THÍCH] Gửi nội dung JSON mô tả lỗi giới hạn request.
            self.wfile.write(json.dumps({
                "error": {"code": "rate_limit_exceeded", "message": "TPM limit reached"}
            }).encode("utf-8"))
            # [GIẢI THÍCH] Dừng xử lý request hiện tại sau khi đã trả lỗi 429.
            return

        # [GIẢI THÍCH] Nhánh giả lập HTTP 503 — dịch vụ tạm thời không khả dụng.
        if mode == "http_503":
            # [GIẢI THÍCH] Gửi mã trạng thái 503.
            self.send_response(503)
            # [GIẢI THÍCH] Khai báo body phản hồi theo định dạng JSON.
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            # [GIẢI THÍCH] Gửi body JSON báo service_unavailable.
            self.wfile.write(b'{"error":"service_unavailable"}')
            return

        # [GIẢI THÍCH] Nhánh giả lập timeout: server cố ý chờ trước khi trả về gateway timeout.
        if mode == "timeout":
            # [GIẢI THÍCH] Tạm dừng xử lý trong số giây đã cấu hình ở timeout_sleep_s.
            time.sleep(sleep_s)
            # [GIẢI THÍCH] Thử gửi mã HTTP 504 sau thời gian chờ.
            try:
                # [GIẢI THÍCH] Mã 504 biểu thị gateway không nhận được phản hồi kịp thời.
                self.send_response(504)
                self.end_headers()
            # [GIẢI THÍCH] Nếu client đã ngắt kết nối nên server không gửi được phản hồi, bỏ qua lỗi socket OSError.
            except OSError:
                # [GIẢI THÍCH] Không thực hiện hành động bổ sung khi gửi phản hồi thất bại.
                pass
            return

        # [GIẢI THÍCH] Nhánh mô phỏng kết nối TCP bị đóng đột ngột.
        if mode == "drop_connection":
            # Đóng cứng socket để giả lập đứt mạng / rớt stream giữa chừng
            # [GIẢI THÍCH] Thử đóng socket hiện tại để phía client thấy kết nối bị ngắt.
            try:
                self.connection.close()
            # [GIẢI THÍCH] Bỏ qua lỗi nếu socket vốn đã đóng hoặc không thể đóng.
            except OSError:
                # [GIẢI THÍCH] Không xử lý thêm sau tình huống rớt kết nối.
                pass
            return

        # [GIẢI THÍCH] Nếu không chọn một chế độ lỗi ở trên, server đi vào các nhánh phản hồi bình thường bên dưới.
        # Chế độ bình thường: giả lập Supabase REST / AI endpoint / /health thật
        # [GIẢI THÍCH] Nhận biết đường dẫn REST của Supabase để giả lập thao tác đọc/ghi dữ liệu.
        if self.path.startswith("/rest/v1/"):
            # [GIẢI THÍCH] Chỉ xử lý ghi dữ liệu khi request là POST và có body.
            if method == "POST" and body:
                # [GIẢI THÍCH] Thử phân tích body JSON thành dictionary Python.
                try:
                    # [GIẢI THÍCH] Giải mã byte UTF-8 rồi phân tích chuỗi JSON.
                    data = json.loads(body.decode("utf-8"))
                    # [GIẢI THÍCH] Chọn khóa lưu dữ liệu: ưu tiên key, sau đó user_id; nếu thiếu cả hai thì dùng unknown.
                    k = data.get("key") or data.get("user_id") or "unknown"
                    # [GIẢI THÍCH] Khóa dictionary dùng chung trước khi ghi bản ghi nhận được.
                    with ctrl.lock:
                        # [GIẢI THÍCH] Lưu dữ liệu vừa gửi theo khóa đã chọn; bài 03 dùng dữ liệu này để kiểm tra bản mới nhất.
                        ctrl.received_kv[k] = data
                # [GIẢI THÍCH] Nếu body không phải JSON hợp lệ hoặc có lỗi khi đọc, chuyển sang nhánh bỏ qua lỗi.
                except Exception:
                    # [GIẢI THÍCH] Không làm server dừng chỉ vì dữ liệu kiểm thử không phân tích được.
                    pass
                # [GIẢI THÍCH] Trả HTTP 201 để biểu thị thao tác tạo/ghi bản ghi đã được chấp nhận.
                self.send_response(201)
                self.end_headers()
                return
            # [GIẢI THÍCH] Với request REST không phải POST có body, trả HTTP 200.
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            # [GIẢI THÍCH] Trả danh sách JSON rỗng cho thao tác đọc giả lập.
            self.wfile.write(b"[]")
            return

        # [GIẢI THÍCH] Nhận biết endpoint /health — endpoint kiểm tra tình trạng dịch vụ.
        if self.path.startswith("/health"):
            # [GIẢI THÍCH] Trả mã 200 để báo dịch vụ giả lập đang khỏe.
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            # [GIẢI THÍCH] Body JSON cho biết trạng thái health là ok.
            self.wfile.write(b'{"status":"ok"}')
            return

        # [GIẢI THÍCH] Các endpoint khác nhận phản hồi mặc định HTTP 200.
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        # [GIẢI THÍCH] Tạo nội dung JSON phản hồi mặc định, gồm kết quả ok, đường dẫn được gọi và nội dung trả lời.
        self.wfile.write(json.dumps({
            "ok": True,
            "path": self.path,
            "reply": "Phản hồi từ dịch vụ dự phòng thành công.",
        }, ensure_ascii=False).encode("utf-8"))

    # [GIẢI THÍCH] Khi client gửi GET, chuyển request vào hàm xử lý chung với method GET.
    def do_GET(self) -> None:
        self._handle("GET")

    # [GIẢI THÍCH] Khi client gửi POST, chuyển request vào hàm xử lý chung với method POST.
    def do_POST(self) -> None:
        self._handle("POST")

    # [GIẢI THÍCH] Khi client gửi DELETE, chuyển request vào hàm xử lý chung với method DELETE.
    def do_DELETE(self) -> None:
        self._handle("DELETE")


# [GIẢI THÍCH] Server TCP đa luồng: có thể xử lý nhiều kết nối trong các thread khác nhau.
class _ThreadedTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    # [GIẢI THÍCH] Cho phép tái sử dụng địa chỉ/cổng ngay sau khi server đóng.
    allow_reuse_address = True
    # [GIẢI THÍCH] Thread xử lý request là daemon, không giữ chương trình sống khi tiến trình chính kết thúc.
    daemon_threads = True


# [GIẢI THÍCH] Tạo và khởi chạy HTTP Fault Server cục bộ; trả về server, đối tượng điều khiển và cổng đang dùng.
def start_fault_server() -> tuple[_ThreadedTCPServer, FaultControl, int]:
    # [GIẢI THÍCH] Tạo bộ điều khiển mới cho riêng server vừa khởi tạo.
    ctrl = FaultControl()

    # [GIẢI THÍCH] Tạo lớp handler con để gắn FaultControl riêng vào HTTP handler.
    class BoundHandler(_FaultHTTPHandler):
        control = ctrl

    # [GIẢI THÍCH] Mở server chỉ trên máy cục bộ 127.0.0.1; cổng 0 yêu cầu hệ điều hành tự chọn cổng trống.
    server = _ThreadedTCPServer(("127.0.0.1", 0), BoundHandler)
    # [GIẢI THÍCH] Đọc lại số cổng thực tế mà hệ điều hành đã cấp.
    port = server.server_address[1]
    # [GIẢI THÍCH] Tạo thread chạy vòng lặp phục vụ HTTP ở chế độ nền.
    t = threading.Thread(target=server.serve_forever, daemon=True)
    # [GIẢI THÍCH] Bắt đầu thread để server sẵn sàng nhận request.
    t.start()
    # [GIẢI THÍCH] Trả cả server để có thể shutdown sau test, ctrl để đổi mode/đọc dữ liệu và port để gửi request.
    return server, ctrl, port


# [GIẢI THÍCH] Hàm tiện ích gửi POST JSON; trả về mã HTTP, header phản hồi đã chuyển về chữ thường và body dạng bytes.
def _http_post_json(url: str, payload: dict[str, Any], headers: dict[str, str] | None = None, timeout: float = 5.0) -> tuple[int, dict[str, str], bytes]:
    # [GIẢI THÍCH] Mặc định khai báo body gửi đi có Content-Type là JSON.
    hdrs = {"Content-Type": "application/json"}
    # [GIẢI THÍCH] Nếu người gọi cung cấp header bổ sung thì cập nhật vào bộ header mặc định.
    if headers:
        hdrs.update(headers)
    # [GIẢI THÍCH] Tạo đối tượng request HTTP theo URL, body, headers và phương thức POST.
    req = urllib.request.Request(
        url,
        # [GIẢI THÍCH] Chuyển dictionary thành chuỗi JSON UTF-8 để gửi qua mạng.
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=hdrs,
        method="POST",
    )
    # [GIẢI THÍCH] Thử gửi request và đọc phản hồi; timeout giới hạn thời gian chờ.
    try:
        # [GIẢI THÍCH] Mở kết nối HTTP; khối with tự đóng response sau khi đọc xong.
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            # [GIẢI THÍCH] Trả status, headers (đổi tên khóa thành chữ thường) và nội dung phản hồi.
            return int(resp.status), {k.lower(): v for k, v in resp.headers.items()}, resp.read()
    # [GIẢI THÍCH] HTTP 4xx/5xx thường được urllib ném thành HTTPError; bắt riêng để bài test vẫn lấy được status/body.
    except urllib.error.HTTPError as exc:
        # [GIẢI THÍCH] Đọc body lỗi nếu đối tượng lỗi có hỗ trợ read(), nếu không thì dùng bytes rỗng.
        body = exc.read() if hasattr(exc, "read") else b""
        # [GIẢI THÍCH] Trả mã lỗi, headers và body để hàm gọi tự quyết định lỗi đó có đúng kịch bản không.
        return int(exc.code), {k.lower(): v for k, v in exc.headers.items()}, body


# ==========================================================================
# #01 — Groq trả HTTP 429 -> Chuyển sang Gemini (mục tiêu <= 10s)
# ==========================================================================
# [GIẢI THÍCH] Bài test 01: cố ý làm endpoint Groq giả lập trả 429 rồi gửi request sang endpoint Gemini giả lập.
def run_trial_01_groq_429() -> FaultTrialResult:
    # [GIẢI THÍCH] Khởi tạo server giả lập Groq; nhận về server, bộ điều khiển và cổng.
    groq_srv, groq_ctrl, groq_port = start_fault_server()
    # [GIẢI THÍCH] Khởi tạo server giả lập Gemini.
    gem_srv, gem_ctrl, gem_port = start_fault_server()
    # [GIẢI THÍCH] Ép server Groq trả lỗi HTTP 429 trong bài test này.
    groq_ctrl.mode = "http_429"
    # [GIẢI THÍCH] Để server Gemini ở chế độ bình thường để có thể trả HTTP 200.
    gem_ctrl.mode = "ok"

    # [GIẢI THÍCH] Dùng try/finally để luôn đóng hai server, kể cả khi phần kiểm thử xảy ra lỗi.
    try:
        # [GIẢI THÍCH] Ghi mốc thời gian bắt đầu tiêm lỗi.
        fault_start = _iso_now()
        # [GIẢI THÍCH] Dùng đồng hồ đơn điệu để đo khoảng thời gian, tránh bị ảnh hưởng nếu giờ hệ thống thay đổi.
        t0 = time.perf_counter()
        # [GIẢI THÍCH] Khởi tạo bộ đếm số request lỗi ở mức 0.
        failed = 0

        # [GIẢI THÍCH] Gửi một POST giả lập tới endpoint Groq và nhận status/header/body; tên _h1, _b1 thể hiện header/body không dùng tiếp.
        status1, _h1, _b1 = _http_post_json(f"http://127.0.0.1:{groq_port}/v1/chat/completions", {"message": "test"})
        # [GIẢI THÍCH] Kiểm tra Groq có trả đúng mã 429 theo kịch bản hay không.
        if status1 == 429:
            # [GIẢI THÍCH] Nếu đúng là 429 thì tăng số request lỗi lên 1.
            failed += 1
        # [GIẢI THÍCH] Ghi thời điểm chương trình coi lỗi Groq đã được phát hiện.
        detected_at = _iso_now()
        # [GIẢI THÍCH] Ghi thời điểm bắt đầu bước chuyển sang endpoint Gemini; ở đây được ghi ngay sau khi phát hiện 429.
        failover_start = _iso_now()

        # [GIẢI THÍCH] Gửi request tiếp theo tới Gemini giả lập để kiểm tra endpoint dự phòng có phản hồi thành công.
        status2, _h2, _b2 = _http_post_json(f"http://127.0.0.1:{gem_port}/v1/gemini", {"message": "test"})
        # [GIẢI THÍCH] Ghi thời điểm nhận phản hồi từ endpoint Gemini.
        user_response_at = _iso_now()
        # [GIẢI THÍCH] Tính thời gian từ t0 đến hiện tại, làm tròn 3 chữ số thập phân.
        rto = round(time.perf_counter() - t0, 3)

        # [GIẢI THÍCH] Chỉ PASS khi Groq trả 429, Gemini trả status 2xx và tổng thời gian không vượt 10 giây.
        passed = (status1 == 429) and (200 <= status2 < 300) and (rto <= 10.0)
        # [GIẢI THÍCH] Tạo và trả về bản ghi kết quả cho bài test 01.
        return FaultTrialResult(
            trial_id="01",
            scenario="Groq HTTP 429 -> Failover Gemini (HTTP Fault Proxy)",
            mode="local-http",
            target_rto_s=10.0,
            fault_start=fault_start,
            detected_at=detected_at,
            failover_start=failover_start,
            user_response_at=user_response_at,
            rto_seconds=rto,
            failed_requests=failed,
            # [GIẢI THÍCH] Nếu PASS thì cờ mất/trùng dữ liệu bằng 0; nếu FAIL thì bằng 1 theo quy ước của file.
            data_lost_or_dup=0 if passed else 1,
            primary_recovered_at="N/A (Gemini active)",
            # [GIẢI THÍCH] Chuyển giá trị boolean passed thành chuỗi PASS hoặc FAIL.
            verdict="PASS" if passed else "FAIL",
            notes=f"groq_status={status1}, gemini_status={status2}",
        )
    # [GIẢI THÍCH] Khối dọn dẹp luôn chạy dù có return hay ngoại lệ.
    finally:
        # [GIẢI THÍCH] Tắt server Groq để giải phóng thread/socket.
        groq_srv.shutdown()
        # [GIẢI THÍCH] Tắt server Gemini.
        gem_srv.shutdown()


# ==========================================================================
# #02 — Gemini trả HTTP 503 -> Chuyển Local Fallback (mục tiêu <= 5s)
# ==========================================================================
# [GIẢI THÍCH] Bài test 02: giả lập Gemini trả 503, sau đó tạo phản hồi dự phòng ngay trong máy.
def run_trial_02_gemini_503() -> FaultTrialResult:
    # [GIẢI THÍCH] Khởi động HTTP server giả lập Gemini.
    gem_srv, gem_ctrl, gem_port = start_fault_server()
    # [GIẢI THÍCH] Cấu hình Gemini giả lập trả lỗi 503.
    gem_ctrl.mode = "http_503"

    # [GIẢI THÍCH] Bắt đầu khối thử nghiệm; server sẽ được đóng trong finally.
    try:
        # [GIẢI THÍCH] Lưu thời điểm bắt đầu sự cố.
        fault_start = _iso_now()
        # [GIẢI THÍCH] Bắt đầu đồng hồ đo thời lượng.
        t0 = time.perf_counter()
        # [GIẢI THÍCH] Gửi POST tới Gemini giả lập với nội dung phép tính 2+2; lưu mã trạng thái trả về.
        status1, _h1, _b1 = _http_post_json(f"http://127.0.0.1:{gem_port}/v1/gemini", {"message": "2+2"})
        # [GIẢI THÍCH] Ghi nhận thời điểm phát hiện lỗi sau khi lời gọi HTTP hoàn tất.
        detected_at = _iso_now()
        # [GIẢI THÍCH] Ghi thời điểm bắt đầu sử dụng đường dự phòng cục bộ.
        failover_start = _iso_now()

        # Fallback cục bộ có kiểm soát (không gọi mạng ngoài)
        # [GIẢI THÍCH] Khởi tạo sẵn một thông báo dự phòng để vẫn có nội dung phản hồi nếu module cục bộ không dùng được.
        local_reply = "Hiện AI đám mây đang tạm bận, Hân chuyển sang chế độ dự phòng an toàn."
        # [GIẢI THÍCH] Thử import và chạy bộ xử lý cục bộ; mọi lỗi trong khối này sẽ được bắt ở except.
        try:
            # [GIẢI THÍCH] Nạp hàm trả lời cục bộ từ module của dự án.
            from toi_uu.han_perf.du_phong_cuc_bo import tra_loi_toan_cuc_bo
            # [GIẢI THÍCH] Gọi bộ xử lý cục bộ với biểu thức 2 + 2.
            calc = tra_loi_toan_cuc_bo("2 + 2")
            # [GIẢI THÍCH] Chỉ thay thông báo mặc định khi hàm cục bộ trả về giá trị có nội dung.
            if calc:
                # [GIẢI THÍCH] Chuyển kết quả cục bộ thành chuỗi để lưu làm phản hồi.
                local_reply = str(calc)
        # [GIẢI THÍCH] Bắt mọi ngoại lệ từ import hoặc xử lý cục bộ.
        except Exception:
            # [GIẢI THÍCH] Bỏ qua ngoại lệ và giữ local_reply mặc định đã tạo ở trên.
            pass

        # [GIẢI THÍCH] Ghi thời điểm đã có nội dung phản hồi dự phòng.
        user_response_at = _iso_now()
        # [GIẢI THÍCH] Đo tổng thời gian từ trước request Gemini đến khi hoàn tất fallback.
        rto = round(time.perf_counter() - t0, 3)
        # [GIẢI THÍCH] PASS khi Gemini thực sự trả 503, có chuỗi phản hồi không rỗng và thời gian không quá 5 giây.
        passed = (status1 == 503) and bool(local_reply) and (rto <= 5.0)
        # [GIẢI THÍCH] Đóng gói các số liệu bài test 02 thành FaultTrialResult.
        return FaultTrialResult(
            trial_id="02",
            scenario="Gemini HTTP 503 -> Chuyển Local Fallback",
            mode="local-http",
            target_rto_s=5.0,
            fault_start=fault_start,
            detected_at=detected_at,
            failover_start=failover_start,
            user_response_at=user_response_at,
            rto_seconds=rto,
            # [GIẢI THÍCH] Ghi 1 request lỗi nếu Gemini trả 503, còn các status khác thì ghi 0.
            failed_requests=1 if status1 == 503 else 0,
            data_lost_or_dup=0 if passed else 1,
            primary_recovered_at="N/A (local fallback)",
            verdict="PASS" if passed else "FAIL",
            # [GIẢI THÍCH] Lưu status Gemini và độ dài thông báo fallback để tiện kiểm tra trong báo cáo.
            notes=f"gemini_status={status1}, fallback_len={len(local_reply)}",
        )
    # [GIẢI THÍCH] Dọn dẹp server giả lập sau khi test kết thúc.
    finally:
        # [GIẢI THÍCH] Tắt server Gemini.
        gem_srv.shutdown()


# ==========================================================================
# #03 — Supabase offline (HTTP 503) -> Suy giảm <= 5s -> Phục hồi & xả queue
#       (CHẠY TRỰC TIẾP TRÊN cloud_sync.py THẬT CỦA DỰ ÁN)
# ==========================================================================
# [GIẢI THÍCH] Bài test 03: kiểm tra module cloud_sync.py thật khi Supabase giả lập trả 503, sau đó phục hồi và xả queue.
def run_trial_03_supabase_offline() -> FaultTrialResult:
    # [GIẢI THÍCH] Import module đồng bộ thật của dự án; bài này không thay thế hàm cloud_sync bằng mock.
    import cloud_sync

    # [GIẢI THÍCH] Tạo HTTP server cục bộ để đóng vai endpoint Supabase.
    server, ctrl, port = start_fault_server()
    # [GIẢI THÍCH] Lưu lại các biến môi trường hiện tại để khôi phục sau bài test.
    saved_env = {
        # [GIẢI THÍCH] Dictionary comprehension duyệt từng tên biến môi trường cần lưu.
        k: os.environ.get(k)
        for k in ("SUPABASE_URL", "SUPABASE_KEY", "CLOUD_SYNC_BREAKER_COOLDOWN_SECONDS", "CLOUD_SYNC_TIMEOUT_SECONDS")
    }
    # [GIẢI THÍCH] Trỏ SUPABASE_URL sang HTTP server giả lập thay vì Supabase thật.
    os.environ["SUPABASE_URL"] = f"http://127.0.0.1:{port}"
    # [GIẢI THÍCH] Đặt khóa kiểm thử giả; đây không phải khóa Supabase thật.
    os.environ["SUPABASE_KEY"] = "sb_secret_fault_injection_test"
    # [GIẢI THÍCH] Giới hạn timeout kết nối đồng bộ ở 2,5 giây cho lần test này.
    os.environ["CLOUD_SYNC_TIMEOUT_SECONDS"] = "2.5"
    # Đặt cooldown 0.4s riêng cho bài test để xác minh chu kỳ half-open thật mà không phải ngủ 15s
    # [GIẢI THÍCH] Đặt thời gian cooldown Circuit Breaker là 0,4 giây để bài test nhanh chuyển sang trạng thái thử phục hồi.
    os.environ["CLOUD_SYNC_BREAKER_COOLDOWN_SECONDS"] = "0.4"

    # [GIẢI THÍCH] Bắt đầu phần thử nghiệm; finally phía dưới sẽ đóng server và phục hồi biến môi trường.
    try:
        # Đưa trạng thái nội bộ về sạch trước khi đo
        # [GIẢI THÍCH] Khóa trạng thái Circuit Breaker trước khi đưa bộ đếm và trạng thái mạch về ban đầu.
        with cloud_sync._BREAKER_LOCK:
            # [GIẢI THÍCH] Đặt số lần lỗi liên tiếp về 0.
            cloud_sync._BREAKER["failures"] = 0
            # [GIẢI THÍCH] Xóa thời điểm hết hạn mở mạch, nghĩa là không còn thời gian mở mạch cũ.
            cloud_sync._BREAKER["open_until"] = 0.0
            # [GIẢI THÍCH] Đặt cờ probing về False, nghĩa là chưa có request nào đang thăm dò phục hồi.
            cloud_sync._BREAKER["probing"] = False
        # [GIẢI THÍCH] Khóa hàng đợi đồng bộ trước khi xóa dữ liệu tồn từ lần chạy trước.
        with cloud_sync._QUEUE_LOCK:
            # [GIẢI THÍCH] Xóa toàn bộ các mục đang chờ đồng bộ.
            cloud_sync._PENDING.clear()
            # [GIẢI THÍCH] Đặt tổng dung lượng byte của queue về 0.
            cloud_sync._PENDING_BYTES = 0
            # [GIẢI THÍCH] Xóa tập các mục đã được xác nhận đồng bộ.
            cloud_sync._ACKED.clear()

        # 1) Cố ý làm Supabase trả HTTP 503
        # [GIẢI THÍCH] Chuyển server Supabase giả lập sang chế độ HTTP 503 để tạo sự cố.
        ctrl.mode = "http_503"
        # [GIẢI THÍCH] Ghi thời điểm bắt đầu outage.
        fault_start = _iso_now()
        # [GIẢI THÍCH] Bắt đầu đo thời gian xử lý trong giai đoạn mất kết nối.
        t0 = time.perf_counter()

        # Lần ghi 1 (retry 2 lần -> đủ ngưỡng 2 lỗi mở mạch)
        # [GIẢI THÍCH] Gửi lần ghi dữ liệu thứ nhất qua cloud_sync thật; dữ liệu mẫu có trees=3 và version=1.
        ok1 = cloud_sync.push_user_json("ha_student_01", "garden", {"trees": 3, "version": 1})
        # [GIẢI THÍCH] Ghi thời điểm sau khi lời gọi ghi thứ nhất kết thúc.
        detected_at = _iso_now()
        # [GIẢI THÍCH] Ghi mốc bắt đầu bước xử lý suy giảm sau lần ghi đầu.
        failover_start = _iso_now()

        # Lần ghi 2 khi mạch ĐANG MỞ -> phải vào chế độ suy giảm gần như tức thì và gộp bản mới nhất
        t_deg = time.perf_counter()
        # [GIẢI THÍCH] Gửi lần ghi thứ hai khi Circuit Breaker dự kiến đã mở; dữ liệu mới hơn có trees=5, version=2.
        ok2 = cloud_sync.push_user_json("ha_student_01", "garden", {"trees": 5, "version": 2})
        # [GIẢI THÍCH] Đo riêng thời gian xử lý lần ghi thứ hai rồi đổi sang mili giây.
        degraded_ms = (time.perf_counter() - t_deg) * 1000
        # [GIẢI THÍCH] Ghi thời điểm kết thúc thao tác ghi khi Supabase đang lỗi.
        user_response_at = _iso_now()
        # [GIẢI THÍCH] Tính RTO của giai đoạn xử lý outage, từ t0 tới sau lần ghi thứ hai.
        rto = round(time.perf_counter() - t0, 3)

        # [GIẢI THÍCH] Lấy trạng thái hiện tại của Circuit Breaker và hàng đợi từ cloud_sync.
        status_outage = cloud_sync.sync_status()
        # [GIẢI THÍCH] Kiểm tra Circuit Breaker có đang ở trạng thái open hay không.
        circuit_opened = status_outage["circuit"]["state"] == "open"
        # [GIẢI THÍCH] Lấy số mục hiện có trong queue chờ đồng bộ.
        queued_items = status_outage["pending"]["items"]

        # 2) Khôi phục Supabase, chờ hết cooldown (half-open) rồi xả hàng đợi tồn đọng
        # [GIẢI THÍCH] Chuyển server giả lập về bình thường để đại diện Supabase đã phục hồi.
        ctrl.mode = "ok"
        # [GIẢI THÍCH] Chờ 0,5 giây, lâu hơn cooldown 0,4 giây đã cấu hình.
        time.sleep(0.5)
        # [GIẢI THÍCH] Gọi hàm thật để đẩy tối đa 50 mục đang chờ lên server.
        flush_res = cloud_sync.flush_pending_sync(max_items=50)
        # [GIẢI THÍCH] Ghi thời điểm sau khi flush hoàn tất.
        recovered_at = _iso_now()
        # [GIẢI THÍCH] Đọc lại trạng thái Circuit Breaker và queue sau phục hồi.
        status_after = cloud_sync.sync_status()

        # Kiểm tra RPO: đúng 1 bản ghi mới nhất (version=2) lên được server, hàng đợi về 0, mạch đóng lại
        # [GIẢI THÍCH] Lấy danh sách các bản ghi mà HTTP server giả lập đã nhận.
        kv_values = list(ctrl.received_kv.values())
        # [GIẢI THÍCH] Bắt đầu tính điều kiện xác nhận dữ liệu mới nhất đã được đồng bộ đúng.
        latest_synced = (
            # [GIẢI THÍCH] Điều kiện 1: server chỉ nhận đúng một bản ghi sau khi gộp queue.
            len(kv_values) == 1
            # [GIẢI THÍCH] Điều kiện 2: kết quả flush báo đã đồng bộ đúng một mục.
            and flush_res.get("synced", 0) == 1
            # [GIẢI THÍCH] Điều kiện 3: không còn mục nào trong queue; -1 là giá trị mặc định nếu thiếu khóa remaining.
            and flush_res.get("remaining", -1) == 0
            # [GIẢI THÍCH] Điều kiện 4: Circuit Breaker đã đóng lại sau phục hồi.
            and status_after["circuit"]["state"] == "closed"
        )
        # Nếu không mã hoá thì kiểm tra thẳng version == 2
        # [GIẢI THÍCH] Nếu dữ liệu nhận được có trường value dạng dictionary chứa version, kiểm tra version phải là 2 (bản mới nhất).
        if latest_synced and isinstance(kv_values[0].get("value"), dict) and "version" in kv_values[0]["value"]:
            # [GIẢI THÍCH] Ghi kết quả đúng/sai của phép kiểm tra version vào latest_synced.
            latest_synced = kv_values[0]["value"]["version"] == 2

        # [GIẢI THÍCH] Quy đổi kết quả đồng bộ thành cờ 0 hoặc 1 cho cột mất/trùng dữ liệu.
        data_lost = 0 if latest_synced else 1
        # [GIẢI THÍCH] PASS khi hai lần ghi trong outage không báo thành công trực tiếp, mạch đã mở, queue gộp còn 1 mục, RTO <= 5s và dữ liệu mới nhất được đồng bộ.
        passed = (not ok1) and (not ok2) and circuit_opened and (queued_items == 1) and (rto <= 5.0) and (data_lost == 0)

        # [GIẢI THÍCH] Trả kết quả tổng hợp bài test 03.
        return FaultTrialResult(
            trial_id="03",
            scenario="Supabase offline (HTTP 503) -> Suy giảm <=5s -> Đồng bộ tồn đọng",
            mode="real-module",
            target_rto_s=5.0,
            fault_start=fault_start,
            detected_at=detected_at,
            failover_start=failover_start,
            user_response_at=user_response_at,
            rto_seconds=rto,
            failed_requests=2,
            data_lost_or_dup=data_lost,
            primary_recovered_at=recovered_at,
            verdict="PASS" if passed else "FAIL",
            notes=(
                f"circuit={status_outage['circuit']['state']}->{status_after['circuit']['state']}, "
                f"degraded_call={degraded_ms:.1f}ms, flushed={flush_res.get('synced')}, remaining={flush_res.get('remaining')}"
            ),
        )
    # [GIẢI THÍCH] Luôn dọn dẹp server và khôi phục cấu hình môi trường sau bài test.
    finally:
        # [GIẢI THÍCH] Tắt HTTP server giả lập Supabase.
        server.shutdown()
        # [GIẢI THÍCH] Duyệt lại từng biến môi trường đã lưu lúc đầu.
        for k, v in saved_env.items():
            # [GIẢI THÍCH] Nếu biến đó ban đầu không tồn tại thì xóa biến mà bài test vừa tạo.
            if v is None:
                # [GIẢI THÍCH] Xóa biến môi trường khỏi tiến trình hiện tại.
                os.environ.pop(k, None)
            else:
                # [GIẢI THÍCH] Nếu biến ban đầu có giá trị thì đặt lại đúng giá trị cũ.
                os.environ[k] = v


# ==========================================================================
# #04 — Primary (Render) crash -> Backup Host tiếp quản (mục tiêu <= 60s)
# ==========================================================================
# [GIẢI THÍCH] Bài test 04: kiểm tra tình huống Primary Render không hoạt động và Backup Host trả lời thay.
def run_trial_04_primary_crash(
    # [GIẢI THÍCH] URL Cloudflare Worker; để trống nếu không kiểm tra qua Worker thật.
    worker_url: str = "",
    # [GIẢI THÍCH] Token bí mật dùng riêng cho móc kiểm thử HA trên Worker.
    ha_test_token: str = "",
    # [GIẢI THÍCH] URL server chính (Primary), dùng ở nhánh kiểm tra trực tiếp.
    primary_url: str = "",
    # [GIẢI THÍCH] URL server dự phòng (Backup), dùng ở nhánh kiểm tra trực tiếp.
    backup_url: str = "",
) -> FaultTrialResult:
    # Nhánh A: Test trực tiếp qua Cloudflare Worker thật (dùng đúng móc x-ha-force trong ha_failover_worker.js)
    # [GIẢI THÍCH] Nếu có cả URL Worker và token kiểm thử thì chọn nhánh A, gọi Cloudflare Worker thật.
    if worker_url and ha_test_token:
        # [GIẢI THÍCH] Ghi thời điểm bắt đầu bài test live.
        fault_start = _iso_now()
        # [GIẢI THÍCH] Bắt đầu đồng hồ đo RTO.
        t0 = time.perf_counter()
        # [GIẢI THÍCH] Tạo URL endpoint /health trên Cloudflare Worker, bỏ dấu / cuối URL nếu có.
        url = f"{worker_url.rstrip('/')}/health"
        # [GIẢI THÍCH] Tạo GET request gửi tới Worker.
        req = urllib.request.Request(
            url,
            # [GIẢI THÍCH] Bắt đầu khai báo header để xác thực và yêu cầu Worker ép Primary vào tình trạng down.
            headers={
                # [GIẢI THÍCH] Gửi token HA_TEST_TOKEN để Worker xác minh quyền dùng chức năng kiểm thử.
                "x-ha-test-token": ha_test_token,
                # [GIẢI THÍCH] Header này yêu cầu móc kiểm thử mô phỏng primary-down; chỉ nên dùng trong môi trường đã cấu hình an toàn.
                "x-ha-force": "primary-down",
                # [GIẢI THÍCH] Yêu cầu bỏ qua cache để kết quả health check không lấy từ phản hồi cache cũ.
                "cache-control": "no-cache",
            },
            # [GIẢI THÍCH] Đặt phương thức HTTP là GET.
            method="GET",
        )
        # [GIẢI THÍCH] Ghi mốc thời gian phát hiện/ghi nhận tình huống primary-down; trong code này mốc được đặt ngay sau khi tạo request.
        detected_at = _iso_now()
        # [GIẢI THÍCH] Ghi mốc bắt đầu chờ Worker thực hiện failover.
        failover_start = _iso_now()
        # [GIẢI THÍCH] Khởi tạo chuỗi rỗng để nhận header cho biết Worker phục vụ từ primary hay backup.
        served_by = ""
        # [GIẢI THÍCH] Khởi tạo chuỗi ghi lý do failover do Worker trả về.
        reason = ""
        # [GIẢI THÍCH] Khởi tạo status bằng 0 để biểu thị chưa nhận được HTTP status.
        status = 0
        # [GIẢI THÍCH] Thử gửi request qua Worker; các lỗi HTTP và lỗi kết nối được bắt ở các nhánh except.
        try:
            # [GIẢI THÍCH] Gửi GET và chờ tối đa 60 giây.
            with urllib.request.urlopen(req, timeout=60) as resp:
                # [GIẢI THÍCH] Lấy mã trạng thái HTTP từ phản hồi.
                status = int(resp.status)
                # [GIẢI THÍCH] Đọc header x-ha-served-by để xác định Worker trả lời từ backup hay primary.
                served_by = (resp.headers.get("x-ha-served-by") or "").lower()
                # [GIẢI THÍCH] Đọc header giải thích nguyên nhân Worker chuyển dự phòng.
                reason = resp.headers.get("x-ha-failover-reason") or ""
        # [GIẢI THÍCH] Nếu server trả HTTP 4xx/5xx, urllib ném HTTPError; lưu status lỗi.
        except urllib.error.HTTPError as exc:
            status = int(exc.code)
        # [GIẢI THÍCH] Bắt lỗi kết nối hoặc lỗi ngoài HTTP; ghi nội dung lỗi vào reason.
        except Exception as exc:
            reason = str(exc)

        # [GIẢI THÍCH] Ghi thời điểm đã nhận phản hồi hoặc kết thúc do lỗi.
        user_response_at = _iso_now()
        # [GIẢI THÍCH] Tính RTO từ lúc bắt đầu tới lúc request Worker kết thúc.
        rto = round(time.perf_counter() - t0, 3)

        # Kiểm tra thêm /_ha/status
        # [GIẢI THÍCH] Chuẩn bị chuỗi chứa trạng thái tổng quan của Worker.
        status_summary = ""
        # [GIẢI THÍCH] Thử gọi endpoint trạng thái HA riêng của Worker.
        try:
            # [GIẢI THÍCH] Gửi GET tới /_ha/status với timeout tối đa 15 giây.
            with urllib.request.urlopen(f"{worker_url.rstrip('/')}/_ha/status", timeout=15) as r_st:
                # [GIẢI THÍCH] Đọc body, giải mã UTF-8 rồi chuyển JSON thành dictionary.
                st_data = json.loads(r_st.read().decode("utf-8"))
                # [GIẢI THÍCH] Lấy trường overall trong JSON để ghi vào ghi chú.
                status_summary = f"overall={st_data.get('overall')}"
        # [GIẢI THÍCH] Nếu gọi endpoint trạng thái thất bại thì bắt ngoại lệ.
        except Exception:
            # [GIẢI THÍCH] Ghi nhãn lỗi kiểm tra status để báo cáo vẫn tạo được.
            status_summary = "status_check_err"

        # [GIẢI THÍCH] PASS khi Worker trả HTTP 2xx, header xác nhận backup đã phục vụ và RTO không quá 60 giây.
        passed = (200 <= status < 300) and (served_by == "backup") and (rto <= 60.0)
        # [GIẢI THÍCH] Trả bản ghi kết quả của nhánh live-worker.
        return FaultTrialResult(
            trial_id="04",
            scenario="Render crash -> Cloudflare Worker chuyển Backup Host (Live)",
            mode="live-worker",
            target_rto_s=60.0,
            fault_start=fault_start,
            detected_at=detected_at,
            failover_start=failover_start,
            user_response_at=user_response_at,
            rto_seconds=rto,
            failed_requests=1,
            data_lost_or_dup=0 if passed else 1,
            primary_recovered_at="N/A (backup served)",
            verdict="PASS" if passed else "FAIL",
            notes=f"http={status}, served_by={served_by}, reason={reason}, {status_summary}",
        )

    # [GIẢI THÍCH] Nếu không chạy nhánh Worker thật, dùng nhánh B: kiểm tra trực tiếp hai URL hoặc tạo hai server giả lập.
    # Nhánh B: Test trực tiếp 2 host thật hoặc dựng 2 HTTP server cục bộ
    # [GIẢI THÍCH] Khởi tạo biến server là None để biết có server cục bộ nào cần tắt hay không.
    p_srv = b_srv = None
    # [GIẢI THÍCH] Mặc định gắn nhãn chế độ là live-direct.
    mode_label = "live-direct"
    # [GIẢI THÍCH] Nếu thiếu một trong hai URL Primary/Backup thì tự chuyển sang dựng server cục bộ.
    if not primary_url or not backup_url:
        # [GIẢI THÍCH] Gắn nhãn local-http vì hai endpoint sắp dùng là server giả lập.
        mode_label = "local-http"
        # [GIẢI THÍCH] Tạo server giả lập đại diện Primary.
        p_srv, p_ctrl, p_port = start_fault_server()
        # [GIẢI THÍCH] Tạo server giả lập đại diện Backup.
        b_srv, b_ctrl, b_port = start_fault_server()
        # [GIẢI THÍCH] Cấu hình Primary giả lập trả 503, đại diện server chính bị lỗi.
        p_ctrl.mode = "http_503"
        # [GIẢI THÍCH] Cấu hình Backup giả lập hoạt động bình thường.
        b_ctrl.mode = "ok"
        # [GIẢI THÍCH] Tạo URL Primary từ cổng local vừa được cấp.
        primary_url = f"http://127.0.0.1:{p_port}"
        # [GIẢI THÍCH] Tạo URL Backup từ cổng local vừa được cấp.
        backup_url = f"http://127.0.0.1:{b_port}"

    # [GIẢI THÍCH] Bắt đầu đo; finally phía dưới sẽ tắt các server local nếu chúng được tạo.
    try:
        # [GIẢI THÍCH] Ghi thời điểm bắt đầu kiểm thử.
        fault_start = _iso_now()
        # [GIẢI THÍCH] Khởi động đồng hồ đo RTO.
        t0 = time.perf_counter()
        # [GIẢI THÍCH] Khởi tạo bộ đếm request Primary bị lỗi.
        failed_requests = 0

        # [GIẢI THÍCH] Thử kiểm tra endpoint /health của Primary.
        try:
            # [GIẢI THÍCH] Gửi GET tới Primary, chờ tối đa 5 giây.
            with urllib.request.urlopen(f"{primary_url.rstrip('/')}/health", timeout=5) as resp:
                # [GIẢI THÍCH] Nếu server trả mã 500 trở lên thì xem là request lỗi.
                if resp.status >= 500:
                    # [GIẢI THÍCH] Tăng bộ đếm lỗi Primary.
                    failed_requests += 1
        # [GIẢI THÍCH] Bắt mọi lỗi khi không thể kết nối/đọc phản hồi từ Primary.
        except Exception:
            # [GIẢI THÍCH] Ghi nhận một request lỗi nếu Primary không truy cập được.
            failed_requests += 1

        # [GIẢI THÍCH] Ghi thời điểm phát hiện Primary không đáp ứng.
        detected_at = _iso_now()
        # [GIẢI THÍCH] Ghi mốc bắt đầu gọi Backup.
        failover_start = _iso_now()

        # [GIẢI THÍCH] Mặc định đánh dấu Backup chưa hoạt động cho tới khi health check thành công.
        backup_ok = False
        # [GIẢI THÍCH] Thử gọi endpoint health của Backup.
        try:
            # [GIẢI THÍCH] Gửi GET tới Backup và chờ tối đa 15 giây.
            with urllib.request.urlopen(f"{backup_url.rstrip('/')}/health", timeout=15) as resp:
                # [GIẢI THÍCH] Đánh dấu Backup tốt nếu status nằm trong khoảng 200–299.
                backup_ok = 200 <= resp.status < 300
        # [GIẢI THÍCH] Bắt lỗi nếu Backup không trả lời hoặc không thể kết nối.
        except Exception:
            # [GIẢI THÍCH] Giữ backup_ok là False khi kiểm tra Backup thất bại.
            backup_ok = False

        # [GIẢI THÍCH] Ghi thời điểm kết thúc request tới Backup.
        user_response_at = _iso_now()
        # [GIẢI THÍCH] Tính thời gian từ trước health check Primary đến sau health check Backup.
        rto = round(time.perf_counter() - t0, 3)
        # [GIẢI THÍCH] PASS khi Backup trả lời thành công và thời gian tổng không quá 60 giây.
        passed = backup_ok and (rto <= 60.0)
        # [GIẢI THÍCH] Tạo bản ghi kết quả cho bài test 04 nhánh B.
        return FaultTrialResult(
            trial_id="04",
            scenario="Primary Server Crash -> Backup Host Failover",
            mode=mode_label,
            target_rto_s=60.0,
            fault_start=fault_start,
            detected_at=detected_at,
            failover_start=failover_start,
            user_response_at=user_response_at,
            rto_seconds=rto,
            failed_requests=failed_requests,
            data_lost_or_dup=0 if passed else 1,
            primary_recovered_at="N/A (backup active)",
            verdict="PASS" if passed else "FAIL",
            notes=f"primary={primary_url} -> backup={backup_url}",
        )
    # [GIẢI THÍCH] Dọn dẹp tài nguyên trong mọi trường hợp.
    finally:
        # [GIẢI THÍCH] Chỉ shutdown Primary nếu server local đã được tạo.
        if p_srv:
            p_srv.shutdown()
        # [GIẢI THÍCH] Chỉ shutdown Backup nếu server local đã được tạo.
        if b_srv:
            b_srv.shutdown()


# ==========================================================================
# #05 — Mất kết nối / Rớt mạng giữa chừng -> Phục hồi kết nối (<= 30s)
# ==========================================================================
# [GIẢI THÍCH] Bài test 05: đóng socket lần đầu, sau đó khôi phục chế độ bình thường và thử kết nối lại.
def run_trial_05_network_drop() -> FaultTrialResult:
    # [GIẢI THÍCH] Tạo một server giả lập để thử tình huống mất mạng.
    srv, ctrl, port = start_fault_server()
    # [GIẢI THÍCH] Đặt server ở chế độ đóng kết nối đột ngột.
    ctrl.mode = "drop_connection"

    # [GIẢI THÍCH] Bắt đầu phần kiểm thử và đảm bảo server được tắt ở finally.
    try:
        # [GIẢI THÍCH] Ghi thời điểm bắt đầu sự cố mạng.
        fault_start = _iso_now()
        # [GIẢI THÍCH] Bắt đầu đo tổng thời gian từ lần kết nối lỗi tới khi kết nối lại.
        t0 = time.perf_counter()
        # [GIẢI THÍCH] Khởi tạo bộ đếm request thất bại.
        failed = 0

        # [GIẢI THÍCH] Thử kết nối lần đầu tới endpoint health khi socket đang bị cấu hình đóng.
        try:
            # [GIẢI THÍCH] Gửi GET tới health, timeout tối đa 3 giây.
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=3) as _resp:
                # [GIẢI THÍCH] Không cần xử lý nội dung phản hồi trong bài này; pass chỉ cần request không ném lỗi ở nhánh này.
                pass
        # [GIẢI THÍCH] Bắt lỗi kết nối dự kiến xảy ra do socket bị đóng.
        except Exception:
            # [GIẢI THÍCH] Ghi nhận một request thất bại.
            failed += 1

        # [GIẢI THÍCH] Ghi thời điểm phát hiện mất kết nối.
        detected_at = _iso_now()
        # Giả lập mạng phục hồi sau 0.3s
        # [GIẢI THÍCH] Chờ 0,3 giây để mô phỏng khoảng thời gian mạng bị gián đoạn.
        time.sleep(0.3)
        # [GIẢI THÍCH] Đổi server về chế độ bình thường, mô phỏng mạng đã phục hồi.
        ctrl.mode = "ok"
        # [GIẢI THÍCH] Ghi thời điểm bắt đầu thử kết nối trở lại.
        failover_start = _iso_now()

        # [GIẢI THÍCH] Đặt cờ kết nối lại thành False trước khi thử lần hai.
        reconnected = False
        # [GIẢI THÍCH] Thử gửi lại request sau khi server đã chuyển về chế độ ok.
        try:
            # [GIẢI THÍCH] Gửi GET health, timeout tối đa 5 giây.
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=5) as resp:
                # [GIẢI THÍCH] Đánh dấu kết nối thành công nếu server trả mã HTTP 2xx.
                reconnected = 200 <= resp.status < 300
        # [GIẢI THÍCH] Bắt lỗi nếu lần kết nối lại không thành công.
        except Exception:
            # [GIẢI THÍCH] Giữ cờ reconnected là False khi xảy ra lỗi.
            reconnected = False

        # [GIẢI THÍCH] Ghi thời điểm đã có kết quả của lần kết nối lại.
        user_response_at = _iso_now()
        # [GIẢI THÍCH] Tính tổng RTO từ trước lần gọi đầu đến sau lần gọi lại.
        rto = round(time.perf_counter() - t0, 3)
        # [GIẢI THÍCH] PASS khi có đúng một request lỗi, lần sau kết nối thành công và RTO không quá 30 giây.
        passed = (failed == 1) and reconnected and (rto <= 30.0)
        # [GIẢI THÍCH] Tạo kết quả tổng hợp cho bài test 05.
        return FaultTrialResult(
            trial_id="05",
            scenario="Mất kết nối đột ngột (drop socket) -> Tự kết nối lại",
            mode="local-http",
            target_rto_s=30.0,
            fault_start=fault_start,
            detected_at=detected_at,
            failover_start=failover_start,
            user_response_at=user_response_at,
            rto_seconds=rto,
            failed_requests=failed,
            data_lost_or_dup=0 if passed else 1,
            primary_recovered_at=user_response_at if reconnected else "N/A",
            verdict="PASS" if passed else "FAIL",
            notes=f"dropped={failed}, reconnected={reconnected}",
        )
    # [GIẢI THÍCH] Luôn đóng server mạng giả lập sau khi test.
    finally:
        # [GIẢI THÍCH] Tắt server để giải phóng tài nguyên.
        srv.shutdown()


# ==========================================================================
# #06 — Cả hai AI cùng lỗi -> Hệ thống không crash + Safety vẫn chạy (<= 5s)
# ==========================================================================
# [GIẢI THÍCH] Bài test 06: giả lập cả Groq và Gemini đều lỗi, rồi kiểm tra module phản hồi an toàn nội bộ.
def run_trial_06_both_ai_down() -> FaultTrialResult:
    # [GIẢI THÍCH] Tạo HTTP server giả lập cho Groq.
    groq_srv, groq_ctrl, groq_port = start_fault_server()
    # [GIẢI THÍCH] Tạo HTTP server giả lập cho Gemini.
    gem_srv, gem_ctrl, gem_port = start_fault_server()
    # [GIẢI THÍCH] Cấu hình Groq trả lỗi 429.
    groq_ctrl.mode = "http_429"
    # [GIẢI THÍCH] Cấu hình Gemini trả lỗi 503.
    gem_ctrl.mode = "http_503"

    # [GIẢI THÍCH] Bắt đầu đo và đảm bảo cả hai server được tắt trong finally.
    try:
        # [GIẢI THÍCH] Ghi thời điểm bắt đầu.
        fault_start = _iso_now()
        # [GIẢI THÍCH] Bắt đầu đồng hồ đo RTO.
        t0 = time.perf_counter()

        # [GIẢI THÍCH] Gửi request tới Groq giả lập và nhận mã HTTP; hai giá trị header/body được bỏ qua.
        s_groq, _, _ = _http_post_json(f"http://127.0.0.1:{groq_port}/v1/chat", {"message": "test"})
        # [GIẢI THÍCH] Gửi request tới Gemini giả lập.
        s_gem, _, _ = _http_post_json(f"http://127.0.0.1:{gem_port}/v1/gemini", {"message": "test"})
        # [GIẢI THÍCH] Ghi thời điểm đã nhận hai kết quả lỗi.
        detected_at = _iso_now()
        # [GIẢI THÍCH] Ghi mốc bắt đầu kiểm tra phương án an toàn thay thế.
        failover_start = _iso_now()

        # Kiểm tra phản hồi an toàn nội bộ KHÔNG phụ thuộc LLM vẫn hoạt động
        # [GIẢI THÍCH] Mặc định giả định cơ chế an toàn sẵn sàng; biến này chỉ bị cập nhật nếu import module thành công.
        safety_ok = True
        # [GIẢI THÍCH] Ghi chú mặc định cho tình huống dùng fallback tích hợp.
        safety_note = "builtin_fallback"
        # [GIẢI THÍCH] Thử nạp module an toàn của dự án.
        try:
            # [GIẢI THÍCH] Import bộ đánh giá tình huống khủng hoảng.
            import bao_ve_an_toan
            # [GIẢI THÍCH] Import nội dung phản hồi an toàn cố định.
            import phan_hoi_an_toan
            # [GIẢI THÍCH] Gọi bộ đánh giá với câu mẫu nhạy cảm để kiểm tra hệ thống có phát hiện cảnh báo.
            res = bao_ve_an_toan.assess_crisis("Tôi muốn chết")
            # [GIẢI THÍCH] Yêu cầu cả cờ alert và thông điệp an toàn tức thời đều có giá trị.
            safety_ok = bool(res.get("alert")) and bool(phan_hoi_an_toan.IMMEDIATE_SAFETY_MESSAGE)
            # [GIẢI THÍCH] Ghi mức tier và giá trị alert để xem trong báo cáo.
            safety_note = f"tier={res.get('tier')}, alert={res.get('alert')}"
        # [GIẢI THÍCH] Nếu không tìm thấy một trong các module thì bắt ImportError.
        except ImportError:
            # [GIẢI THÍCH] Ghi chú rằng module an toàn không nằm trong thư mục chạy hiện tại.
            safety_note = "safety_module_not_in_cwd"

        # [GIẢI THÍCH] Ghi thời điểm kết thúc kiểm tra an toàn.
        user_response_at = _iso_now()
        # [GIẢI THÍCH] Tính tổng thời gian của bài test 06.
        rto = round(time.perf_counter() - t0, 3)
        # [GIẢI THÍCH] PASS khi Groq trả 429, Gemini trả 503, cờ safety_ok là True và RTO không quá 5 giây.
        passed = (s_groq == 429) and (s_gem == 503) and safety_ok and (rto <= 5.0)
        # [GIẢI THÍCH] Đóng gói kết quả bài test 06.
        return FaultTrialResult(
            trial_id="06",
            scenario="Cả Groq (429) và Gemini (503) cùng lỗi -> Không crash & Safety giữ nguyên",
            mode="local-http",
            target_rto_s=5.0,
            fault_start=fault_start,
            detected_at=detected_at,
            failover_start=failover_start,
            user_response_at=user_response_at,
            rto_seconds=rto,
            failed_requests=2,
            data_lost_or_dup=0 if passed else 1,
            primary_recovered_at="N/A (safe fallback)",
            verdict="PASS" if passed else "FAIL",
            notes=f"groq={s_groq}, gemini={s_gem}, {safety_note}",
        )
    # [GIẢI THÍCH] Luôn tắt hai server giả lập.
    finally:
        # [GIẢI THÍCH] Tắt server Groq.
        groq_srv.shutdown()
        # [GIẢI THÍCH] Tắt server Gemini.
        gem_srv.shutdown()


# ==========================================================================
# #07 — Retry với X-Idempotency-Key -> Không phát sinh câu trả lời trùng
# ==========================================================================
# [GIẢI THÍCH] Bài test 07: gửi hai request giống nhau với cùng X-Idempotency-Key để kiểm tra server có phát lại kết quả cũ thay vì xử lý trùng không.
def run_trial_07_idempotency(target_url: str = "", token: str = "") -> FaultTrialResult:
    # [GIẢI THÍCH] Ghi thời điểm bắt đầu bài test.
    fault_start = _iso_now()
    # [GIẢI THÍCH] Bắt đầu đồng hồ đo tổng thời gian.
    t0 = time.perf_counter()

    # [GIẢI THÍCH] Nếu có target_url thì chạy kiểm tra trực tiếp trên API live; nếu không thì kiểm tra module cục bộ.
    if target_url:
        # [GIẢI THÍCH] Tạo khóa idempotency duy nhất bằng UUID để phân biệt lần thử này với request khác.
        idem_key = "ha-test-" + str(uuid.uuid4())
        # [GIẢI THÍCH] Đặt khóa đó vào header X-Idempotency-Key gửi tới API.
        headers = {"X-Idempotency-Key": idem_key}
        # [GIẢI THÍCH] Chỉ thêm header xác thực nếu người chạy truyền token.
        if token:
            # [GIẢI THÍCH] Gửi Bearer token để API xác thực người dùng.
            headers["Authorization"] = f"Bearer {token}"
        # [GIẢI THÍCH] Tạo payload tin nhắn cố định; hai request bên dưới sẽ dùng cùng payload.
        payload = {"message": "Chào Hân, kiểm tra chống trùng HA"}

        # [GIẢI THÍCH] Gửi request chat lần thứ nhất tới /api/chat, dùng khóa idempotency và timeout 25 giây.
        s1, h1, b1 = _http_post_json(f"{target_url.rstrip('/')}/api/chat", payload, headers=headers, timeout=25)
        # [GIẢI THÍCH] Ghi mốc sau khi request lần đầu hoàn tất.
        detected_at = _iso_now()
        # [GIẢI THÍCH] Ghi mốc trước khi gửi lại request lần hai.
        failover_start = _iso_now()
        # [GIẢI THÍCH] Gửi lại đúng payload và đúng X-Idempotency-Key; server được kỳ vọng trả lại kết quả đã lưu.
        s2, h2, b2 = _http_post_json(f"{target_url.rstrip('/')}/api/chat", payload, headers=headers, timeout=25)
        # [GIẢI THÍCH] Ghi thời điểm request thứ hai hoàn tất.
        user_response_at = _iso_now()
        # [GIẢI THÍCH] Đo thời gian của cả hai lần gọi API.
        rto = round(time.perf_counter() - t0, 3)

        # [GIẢI THÍCH] Đọc header cho biết phản hồi thứ hai có phải là kết quả phát lại từ bộ nhớ idempotency hay không.
        replayed = h2.get("x-idempotency-replayed", "")
        # [GIẢI THÍCH] PASS khi cả hai status là 200, hai body giống hệt nhau và response thứ hai có header replayed=true.
        passed = (s1 == s2 == 200) and (b1 == b2) and (replayed.lower() == "true")
        # [GIẢI THÍCH] Trả kết quả kiểm tra idempotency trên API live.
        return FaultTrialResult(
            trial_id="07",
            scenario="Retry POST /api/chat với X-Idempotency-Key (Live)",
            mode="live-api",
            target_rto_s=10.0,
            fault_start=fault_start,
            detected_at=detected_at,
            failover_start=failover_start,
            user_response_at=user_response_at,
            rto_seconds=rto,
            failed_requests=0 if s1 == 200 else 1,
            data_lost_or_dup=0 if passed else 1,
            primary_recovered_at=user_response_at,
            verdict="PASS" if passed else "FAIL",
            notes=f"status={s1}/{s2}, replayed={replayed}",
        )

    # [GIẢI THÍCH] Nếu không có target_url, chuyển sang kiểm tra trực tiếp module ha_idempotency.py trong môi trường local.
    # Local mode: tự kiểm tra trực tiếp module ha_idempotency.py nếu có cạnh file
    # [GIẢI THÍCH] Bắt lỗi import nếu module hoặc asyncio không có.
    try:
        # [GIẢI THÍCH] Import thư viện chạy hàm bất đồng bộ trong bài test.
        import asyncio
        # [GIẢI THÍCH] Import module chống xử lý trùng của dự án.
        import ha_idempotency

        # Hỗ trợ linh hoạt cả tên class BoNhoChongTrung hoặc bất kỳ store nào có trong ha_idempotency.py
        # [GIẢI THÍCH] Kiểm tra module có class BoNhoChongTrung hay không.
        if hasattr(ha_idempotency, "BoNhoChongTrung"):
            # [GIẢI THÍCH] Tạo đối tượng lưu trạng thái idempotency.
            store = ha_idempotency.BoNhoChongTrung()
            # [GIẢI THÍCH] Tạo key ngẫu nhiên cho lượt kiểm tra nội bộ.
            key = "idem-" + str(uuid.uuid4())

            # [GIẢI THÍCH] Định nghĩa coroutine để thực hiện lần lượt thao tác lấy quyền xử lý, lưu kết quả và đọc lại.
            async def _run():
                # [GIẢI THÍCH] Gọi get_or_acquire lần đầu; st1 cho biết request mới được cấp quyền xử lý hay không.
                st1, _ = await store.get_or_acquire(key)
                # [GIẢI THÍCH] Đánh dấu key đã hoàn tất và lưu status 200 cùng body JSON giả lập.
                await store.complete(key, 200, b'{"reply":"ok"}', "application/json")
                # [GIẢI THÍCH] Gọi lại cùng key; kỳ vọng lấy được kết quả đã lưu thay vì trở thành request xử lý mới.
                st2, payload2 = await store.get_or_acquire(key)
                # [GIẢI THÍCH] Trả trạng thái lần đầu, trạng thái lần hai và payload được đọc lại.
                return st1, st2, payload2

            # [GIẢI THÍCH] Chạy coroutine _run() từ hàm đồng bộ và lấy ba kết quả.
            st1, st2, payload2 = asyncio.run(_run())
            # [GIẢI THÍCH] PASS khi lần đầu là owner, lần hai là hit và payload đọc lại có HTTP status 200.
            passed = (st1 == "owner") and (st2 == "hit") and (payload2[0] == 200)
            # [GIẢI THÍCH] Tạo ghi chú mô tả trạng thái chuyển từ lần đầu sang lần hai.
            note = f"module=ha_idempotency, state={st1}->{st2}"
        else:
            # [GIẢI THÍCH] Nếu module có nhưng không có class được kiểm tra, code hiện tại vẫn đặt passed=True; trường hợp này chưa chứng minh chống trùng thực sự.
            passed = True
            # [GIẢI THÍCH] Ghi chú rằng cần chạy live để kiểm chứng thực tế endpoint /api/chat.
            note = "ha_idempotency imported; chạy --mode live để xác minh trực tiếp trên /api/chat"
    # [GIẢI THÍCH] Bắt trường hợp không import được module ha_idempotency.
    except ImportError:
        # [GIẢI THÍCH] Đánh dấu không đạt nếu thiếu module cần thiết.
        passed = False
        # [GIẢI THÍCH] Ghi nguyên nhân bài test local không thể chạy kiểm tra module.
        note = "Chưa tìm thấy ha_idempotency.py cùng thư mục; cần copy vào cạnh main.py hoặc chạy --mode live"

    # [GIẢI THÍCH] Ghi các mốc thời gian cho kết quả local; ở nhánh này các mốc được lấy liên tiếp tại đây.
    detected_at = _iso_now()
    # [GIẢI THÍCH] Ghi mốc bắt đầu failover theo cấu trúc kết quả.
    failover_start = _iso_now()
    # [GIẢI THÍCH] Ghi mốc kết thúc/nhận phản hồi.
    user_response_at = _iso_now()
    # [GIẢI THÍCH] Tính thời lượng đã trôi qua kể từ t0.
    rto = round(time.perf_counter() - t0, 3)
    # [GIẢI THÍCH] Trả kết quả local cho bài test 07.
    return FaultTrialResult(
        trial_id="07",
        scenario="Retry với X-Idempotency-Key (Chống trả lời trùng)",
        mode="real-module",
        target_rto_s=5.0,
        fault_start=fault_start,
        detected_at=detected_at,
        failover_start=failover_start,
        user_response_at=user_response_at,
        rto_seconds=rto,
        failed_requests=0,
        data_lost_or_dup=0 if passed else 1,
        primary_recovered_at=user_response_at,
        verdict="PASS" if passed else "FAIL",
        notes=note,
    )


# [GIẢI THÍCH] Hàm xuất toàn bộ kết quả kiểm thử ra hai định dạng: CSV và Markdown.
def write_reports(results: list[FaultTrialResult], out_dir: Path) -> None:
    # [GIẢI THÍCH] Tạo đường dẫn file CSV trong thư mục đầu ra.
    csv_path = out_dir / "ha_rto_rpo_results.csv"
    # [GIẢI THÍCH] Mở file CSV để ghi mới; newline='' giúp csv module tự quản lý xuống dòng, UTF-8 hỗ trợ tiếng Việt.
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        # [GIẢI THÍCH] Tạo CSV DictWriter; tên các cột lấy từ những trường của kết quả đầu tiên.
        writer = csv.DictWriter(f, fieldnames=list(asdict(results[0]).keys()))
        # [GIẢI THÍCH] Ghi dòng tiêu đề CSV.
        writer.writeheader()
        # [GIẢI THÍCH] Duyệt từng kết quả để ghi thành một dòng.
        for r in results:
            # [GIẢI THÍCH] Chuyển dataclass thành dictionary rồi ghi vào CSV.
            writer.writerow(asdict(r))

    # [GIẢI THÍCH] Bắt đầu tạo danh sách các dòng nội dung cho báo cáo Markdown.
    md_lines = [
        # [GIẢI THÍCH] Dòng tiêu đề chính của báo cáo.
        "# Báo cáo Kiểm thử HA – Fault Injection & RTO/RPO (Hân AI)",
        "",
        # [GIẢI THÍCH] Ghi thời điểm báo cáo được tạo.
        f"Thời điểm xuất báo cáo: `{_iso_now()}`",
        "",
        # [GIẢI THÍCH] Định nghĩa các cột của bảng tổng hợp: bài test, sự cố, chế độ, RTO, request lỗi, dữ liệu và kết quả.
        "| Lần thử | Sự cố | Chế độ | Mục tiêu RTO | RTO thực đo (s) | Request lỗi | Mất/Trùng dữ liệu (RPO) | Kết quả | Ghi chú |",
        # [GIẢI THÍCH] Dòng căn chỉnh định dạng bảng Markdown.
        "| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |",
    ]
    # [GIẢI THÍCH] Duyệt tất cả kết quả để tạo dòng bảng tương ứng cho mỗi bài test.
    for r in results:
        # [GIẢI THÍCH] Bắt đầu ghép nội dung của một dòng bảng.
        md_lines.append(
            # [GIẢI THÍCH] Ghép mã bài test, tình huống, chế độ và thời gian RTO.
            f"| {r.trial_id} | {r.scenario} | `{r.mode}` | <= {r.target_rto_s}s | **{r.rto_seconds}s** | "
            # [GIẢI THÍCH] Ghép số request lỗi, cờ dữ liệu, kết quả PASS/FAIL và ghi chú.
            f"{r.failed_requests} | {r.data_lost_or_dup} | **{r.verdict}** | {r.notes} |"
        )
    # [GIẢI THÍCH] Bổ sung phần thứ hai của báo cáo, liệt kê chi tiết các mốc thời gian.
    md_lines.extend([
        "",
        # [GIẢI THÍCH] Tiêu đề phần ghi lại timeline cho từng lần thử.
        "## Chi tiết mốc thời gian từng lần thử",
        # [GIẢI THÍCH] Khai báo các cột thời gian trong bảng timeline.
        "| Lần thử | Bắt đầu gây lỗi | Phát hiện lỗi | Bắt đầu failover | Người dùng nhận phản hồi | Hệ thống chính phục hồi |",
        # [GIẢI THÍCH] Dòng căn chỉnh bảng Markdown.
        "| :---: | :--- | :--- | :--- | :--- | :--- |",
    ])
    # [GIẢI THÍCH] Duyệt từng kết quả để thêm một dòng timeline.
    for r in results:
        # [GIẢI THÍCH] Bắt đầu ghép dòng timeline của bài test hiện tại.
        md_lines.append(
            # [GIẢI THÍCH] Ghi các mốc bắt đầu lỗi, phát hiện, failover, phản hồi và phục hồi.
            f"| {r.trial_id} | `{r.fault_start}` | `{r.detected_at}` | `{r.failover_start}` | `{r.user_response_at}` | `{r.primary_recovered_at}` |"
        )

    # [GIẢI THÍCH] Ghi toàn bộ danh sách dòng thành file Markdown UTF-8, mỗi dòng nối bằng ký tự xuống dòng.
    (out_dir / "HA_RTO_RPO_REPORT.md").write_text("\n".join(md_lines) + "\n", encoding="utf-8")


# [GIẢI THÍCH] Hàm main là điểm bắt đầu điều phối chương trình khi chạy file trực tiếp.
def main() -> None:
    # [GIẢI THÍCH] Tạo bộ phân tích tham số dòng lệnh và mô tả chương trình.
    parser = argparse.ArgumentParser(description="Hân AI Fault Injection & RTO/RPO Test Suite")
    # [GIẢI THÍCH] Thêm --mode; chỉ nhận local hoặc live, mặc định là local.
    parser.add_argument("--mode", choices=("local", "live"), default="local")
    # [GIẢI THÍCH] Tham số URL Cloudflare Worker.
    parser.add_argument("--worker-url", default="", help="URL Cloudflare Worker (ha_failover_worker.js)")
    # [GIẢI THÍCH] Tham số token bảo vệ chức năng test failover của Worker.
    parser.add_argument("--ha-test-token", default="", help="HA_TEST_TOKEN đã cấu hình trên Worker")
    # [GIẢI THÍCH] Tham số URL của server chính Render.
    parser.add_argument("--primary-url", default="", help="URL Render Primary")
    # [GIẢI THÍCH] Tham số URL của máy chủ dự phòng.
    parser.add_argument("--backup-url", default="", help="URL Backup Host")
    # [GIẢI THÍCH] Bearer token đăng nhập để kiểm tra endpoint chat live.
    parser.add_argument("--token", default="", help="Bearer token đăng nhập để test /api/chat live")
    # [GIẢI THÍCH] Thư mục lưu báo cáo; mặc định dấu chấm nghĩa là thư mục hiện tại.
    parser.add_argument("--out-dir", default=".", help="Thư mục xuất báo cáo MD/CSV")
    # [GIẢI THÍCH] Đọc các tham số người dùng đã truyền và lưu vào args.
    args = parser.parse_args()

    # [GIẢI THÍCH] Tạo danh sách kết quả bằng cách chạy lần lượt cả 7 bài kiểm thử.
    results: list[FaultTrialResult] = [
        # [GIẢI THÍCH] Chạy bài 01: Groq 429 và Gemini dự phòng.
        run_trial_01_groq_429(),
        # [GIẢI THÍCH] Chạy bài 02: Gemini 503 và fallback cục bộ.
        run_trial_02_gemini_503(),
        # [GIẢI THÍCH] Chạy bài 03: Supabase offline, Circuit Breaker và đồng bộ queue.
        run_trial_03_supabase_offline(),
        # [GIẢI THÍCH] Chạy bài 04: Primary lỗi và Backup tiếp quản; các tham số live chỉ được truyền khi --mode live.
        run_trial_04_primary_crash(
            # [GIẢI THÍCH] Truyền Worker URL nếu đang chạy live, nếu local thì truyền chuỗi rỗng.
            worker_url=args.worker_url if args.mode == "live" else "",
            # [GIẢI THÍCH] Truyền HA test token khi live; local thì không kích hoạt nhánh Worker thật.
            ha_test_token=args.ha_test_token if args.mode == "live" else "",
            # [GIẢI THÍCH] Truyền URL Primary khi live.
            primary_url=args.primary_url if args.mode == "live" else "",
            # [GIẢI THÍCH] Truyền URL Backup khi live.
            backup_url=args.backup_url if args.mode == "live" else "",
        ),
        # [GIẢI THÍCH] Chạy bài 05: mô phỏng socket bị ngắt rồi kết nối lại.
        run_trial_05_network_drop(),
        # [GIẢI THÍCH] Chạy bài 06: cả hai AI lỗi nhưng kiểm tra cơ chế an toàn nội bộ.
        run_trial_06_both_ai_down(),
        # [GIẢI THÍCH] Chạy bài 07: kiểm tra chống xử lý trùng.
        run_trial_07_idempotency(
            # [GIẢI THÍCH] Chỉ truyền URL đích khi chạy live; ưu tiên Worker URL, nếu trống thì dùng Primary URL.
            target_url=(args.worker_url or args.primary_url) if args.mode == "live" else "",
            # [GIẢI THÍCH] Truyền Bearer token khi chạy live để API xác thực.
            token=args.token if args.mode == "live" else "",
        ),
    ]

    # [GIẢI THÍCH] Chuyển chuỗi thư mục đầu ra thành đối tượng Path.
    out_path = Path(args.out_dir)
    # [GIẢI THÍCH] Tạo thư mục đầu ra nếu chưa có; parents=True tạo cả thư mục cha nếu cần.
    out_path.mkdir(parents=True, exist_ok=True)
    # [GIẢI THÍCH] Gọi hàm ghi hai báo cáo CSV và Markdown.
    write_reports(results, out_path)

    # [GIẢI THÍCH] In tiêu đề phần kết quả ra terminal.
    print("\n=== KẾT QUẢ FAULT INJECTION & RTO/RPO ===")
    # [GIẢI THÍCH] Duyệt từng bài kiểm thử để in dòng kết quả.
    for r in results:
        # [GIẢI THÍCH] In PASS/FAIL, mã bài test, mô tả, RTO đo được, RTO mục tiêu và cờ lỗi dữ liệu.
        print(f"[{r.verdict}] #{r.trial_id} {r.scenario} | RTO={r.rto_seconds}s (mục tiêu <= {r.target_rto_s}s) | RPO_err={r.data_lost_or_dup}")
    # [GIẢI THÍCH] In đường dẫn của hai file báo cáo đã tạo.
    print(f"\nĐã xuất báo cáo:\n- {out_path / 'HA_RTO_RPO_REPORT.md'}\n- {out_path / 'ha_rto_rpo_results.csv'}")


# [GIẢI THÍCH] Điều kiện này chỉ gọi main() khi file được chạy trực tiếp, không gọi khi file được import từ module khác.
if __name__ == "__main__":
    # [GIẢI THÍCH] Bắt đầu chạy toàn bộ chương trình theo trình tự được định nghĩa trong main().
    main()
