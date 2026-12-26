# ================================================================
# SƠ ĐỒ HOẠT ĐỘNG TỔNG QUÁT:
# Đầu vào: nội dung tin nhắn + kết quả đánh giá mức độ + thông tin người dùng.
#       ↓
# Chuẩn hóa tin nhắn → tạo fingerprint để nhận diện cảnh báo giống nhau.
#       ↓
# Khóa xử lý → kiểm tra cảnh báo gần đây → nếu trùng thì dùng lại cảnh báo cũ.
#       ↓
# Nếu chưa trùng: tạo mã + lưu một dòng JSON vào alerts.jsonl.
#       ↓
# Tạo nội dung thông báo → gửi qua các kênh đã cấu hình: Telegram / Slack / Email.
#       ↓
# Đầu ra: dữ liệu cảnh báo và trạng thái gửi của từng kênh.
#
# Lưu ý: file này nhận kết quả đánh giá từ nơi gọi;
# không tự phân tích tâm lý tin nhắn.
# ================================================================

"""Quản lý cảnh báo khẩn cấp đa kênh.

Không phụ thuộc main.py. Guest/client_id=None được hỗ trợ tự nhiên.
Có chống trùng theo fingerprint trong một khoảng thời gian để tránh RAG +
main hoặc double-submit tạo nhiều cảnh báo cho cùng một tin nhắn.
"""

# Lý do: dùng __future__ annotations để type hint có thể tham chiếu kiểu linh hoạt.
from __future__ import annotations

# Các thư viện chuẩn dùng để băm dữ liệu, lưu file, gửi thông báo và xử lý thời gian.
import hashlib  # Tạo mã băm SHA-256 để định danh và chống trùng cảnh báo.
import json  # Đọc/ghi dữ liệu cảnh báo theo định dạng JSON.
import logging  # Ghi lại lỗi khi một kênh gửi thông báo thất bại.
import os  # Đọc cấu hình từ biến môi trường.
import smtplib  # Gửi email qua máy chủ SMTP.
import ssl  # Tạo kết nối TLS bảo mật khi gửi email.
import threading  # Khóa luồng để hai yêu cầu đồng thời không ghi cảnh báo trùng cùng lúc.
import time  # Đo thời gian để giới hạn khoảng chống trùng.
import urllib.request  # Gửi yêu cầu HTTP tới Telegram và Slack.
from datetime import datetime, timezone  # Lấy thời gian hiện tại và chuẩn hóa theo múi giờ UTC.
from email.message import EmailMessage  # Tạo email theo chuẩn thư của Python.
from pathlib import Path  # Xử lý đường dẫn file và thư mục trên các hệ điều hành.
from typing import Any  # Any giúp mô tả dữ liệu linh hoạt trong các dictionary.

# Logger riêng để dễ lọc log liên quan đến chức năng cảnh báo.
logger = logging.getLogger("gia_han.canh_bao_khan_cap")  # Tạo logger có tên riêng cho module cảnh báo.

# Xác định thư mục đang chứa file Python này.
PROJECT_DIR = Path(__file__).resolve().parent  # Lấy đường dẫn tuyệt đối đến thư mục dự án.

# Cho phép đổi nơi lưu cảnh báo bằng ALERT_DIR; mặc định là thư mục alerts của dự án.
ALERT_DIR = Path(os.getenv("ALERT_DIR", str(PROJECT_DIR / "alerts"))).expanduser().resolve()  # Đọc đường dẫn từ môi trường, mở rộng ~ và chuẩn hóa thành đường dẫn tuyệt đối.

# File JSONL lưu trên ổ đĩa của máy chạy backend; đây không phải nơi lưu Supabase.
ALERT_FILE = ALERT_DIR / "alerts.jsonl"  # Xác định file lưu lịch sử, mỗi cảnh báo chiếm một dòng JSON.

# Tự tạo thư mục lưu nếu chưa có, tránh lỗi khi ghi cảnh báo lần đầu.
ALERT_DIR.mkdir(parents=True, exist_ok=True)  # Tạo cả thư mục cha nếu cần; không lỗi nếu thư mục đã tồn tại.

# RLock khóa bước kiểm tra-và-ghi trong cùng tiến trình; không khóa giữa nhiều máy chủ.
_ALERT_LOCK = threading.RLock()  # Tạo khóa để bảo vệ thao tác chống trùng và ghi file.

# Thời gian chống trùng lấy từ môi trường; tối thiểu 5 giây, mặc định 60 giây.
_DEDUP_SECONDS = max(5, int(os.getenv("SAFETY_ALERT_DEDUP_SECONDS", "60")))  # Đọc số giây chống trùng và đảm bảo không thấp hơn 5 giây.

# Token bot Telegram; strip() bỏ khoảng trắng thừa ở hai đầu.
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()  # Đọc token bot Telegram từ môi trường, không ghi cứng vào code.

# ID cuộc trò chuyện Telegram nhận cảnh báo.
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "").strip()  # Xác định chat/group nhận thông báo.

# Webhook dùng để đẩy cảnh báo sang Slack.
SLACK_WEBHOOK_URL = os.getenv("SLACK_WEBHOOK_URL", "").strip()  # Lấy địa chỉ webhook Slack từ biến môi trường.

# Địa chỉ email nhận cảnh báo.
ALERT_EMAIL_TO = os.getenv("ALERT_EMAIL_TO", "").strip()  # Địa chỉ đích của email khẩn cấp.

# Địa chỉ hiển thị người gửi; dùng giá trị mặc định nếu chưa cấu hình.
ALERT_EMAIL_FROM = os.getenv("ALERT_EMAIL_FROM", "").strip() or "alerts@gia-han.local"  # Địa chỉ gửi mặc định nếu chưa thiết lập.

# Tên máy chủ SMTP dùng để gửi email.
SMTP_HOST = os.getenv("SMTP_HOST", "").strip()  # Đọc tên máy chủ SMTP.

# Thử đọc cổng SMTP và chuyển sang số nguyên để thư viện SMTP sử dụng.
try:
    SMTP_PORT = int((os.getenv("SMTP_PORT", "587") or "587").strip() or "587")  # Đọc cổng SMTP; mặc định 587 thường dùng với STARTTLS.
# Nếu cấu hình cổng không phải số, dùng cổng mặc định 587 thay vì làm ứng dụng dừng.
except ValueError:
    SMTP_PORT = 587  # Dùng cổng mặc định khi cấu hình không hợp lệ.

# Tên đăng nhập SMTP; có thể để trống nếu máy chủ không yêu cầu đăng nhập.
SMTP_USER = os.getenv("SMTP_USER", "").strip()  # Lấy tài khoản SMTP từ môi trường.

# Mật khẩu SMTP; lấy từ biến môi trường, không ghi cứng trong mã nguồn.
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").strip()  # Lấy mật khẩu SMTP an toàn từ môi trường.

# Đánh dấu kênh nào đã đủ thông tin cấu hình để có thể gửi cảnh báo.
_DISPATCH_CHANNELS_CONFIGURED = {
    # Telegram chỉ sẵn sàng khi có cả token bot và chat ID.
    "telegram": bool(TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID),  # True khi có đủ hai thông tin Telegram.
    # Slack chỉ sẵn sàng khi đã có webhook URL.
    "slack": bool(SLACK_WEBHOOK_URL),  # True khi đã cấu hình webhook Slack.
    # Email cần có máy chủ SMTP và địa chỉ người nhận.
    "email": bool(SMTP_HOST and ALERT_EMAIL_TO),  # True khi có máy chủ SMTP và người nhận email.
}


# Tạo dấu vân tay ổn định cho một cảnh báo từ người dùng, mức độ và nội dung.
# [Vì sao dùng cách này: hash gọn để so sánh nhanh — không lưu nguyên nội dung làm khóa.]
# Lý do: dùng SHA-256 để tạo dấu vân tay cố định; không so sánh nội dung trực tiếp vì khó quản lý và tốn dữ liệu hơn.
def _fingerprint(text: str, assessment: dict[str, Any], client_id: str | None) -> str:  # Tạo mã nhận diện duy nhất tương đối cho một cảnh báo.
    # Đưa chữ về chữ thường và gom nhiều khoảng trắng thành một dấu cách.
    normalized = " ".join(str(text or "").lower().split())  # Chuẩn hóa nội dung để các câu chỉ khác khoảng trắng/chữ hoa được nhận diện giống nhau.
    # Ghép tài khoản (hoặc anonymous), mức độ và nội dung; khách None cùng dùng khóa anonymous.
    payload = "|".join((client_id or "anonymous", str(assessment.get("level", "none")), normalized))  # Kết hợp ID người dùng, mức độ và tin nhắn thành chuỗi đầu vào cho hash.
    # Băm SHA-256 lấy 24 ký tự; fingerprint chỉ xét client, level và nội dung, không xét score/tier.
    # Khách ẩn danh gửi cùng nội dung và mức độ gần nhau có thể bị gộp thành một cảnh báo.
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:24]  # Tạo hash SHA-256 và lấy 24 ký tự đầu làm fingerprint.


# Tìm cảnh báo có cùng fingerprint được tạo trong khoảng chống trùng.
# [Vì sao dùng cách này: đọc ngược các bản ghi mới — không quét toàn bộ file mỗi lần.]
# Lý do: chỉ kiểm tra 100 bản ghi mới nhất để giảm chi phí đọc file; không quét toàn bộ lịch sử vì file có thể lớn.
def _find_recent_duplicate(fingerprint: str) -> dict[str, Any] | None:  # Tìm cảnh báo giống nhau vừa xuất hiện gần đây.
    # Chưa có file lưu thì chắc chắn chưa có cảnh báo trùng.
    if not ALERT_FILE.exists():  # Kiểm tra file lịch sử có tồn tại hay không.
        return None  # Chưa có lịch sử thì chưa thể có cảnh báo trùng.

    # Mốc thời gian: chỉ cảnh báo mới hơn mốc này mới được xem là trùng gần đây.
    cutoff = time.time() - _DEDUP_SECONDS  # Tính giới hạn thời gian chống trùng từ thời điểm hiện tại.

    # Đọc file trong khối try để lỗi file không làm hỏng luồng cảnh báo.
    try:
        # Chỉ lấy 100 dòng cuối để giới hạn lượng dữ liệu cần kiểm tra.
        lines = ALERT_FILE.read_text(encoding="utf-8").splitlines()[-100:]  # Đọc file UTF-8, tách từng dòng rồi chỉ giữ 100 dòng cuối.
    # Nếu file lỗi hoặc không đọc được thì bỏ qua chống trùng ở lần này.
    except Exception:
        return None  # Không đọc được file thì trả None để luồng xử lý không bị dừng.

    # Duyệt từ dòng mới nhất về trước để ưu tiên cảnh báo gần nhất.
    for line in reversed(lines):  # Đảo thứ tự để kiểm tra bản ghi mới nhất trước.
        # Mỗi dòng được xử lý riêng để một dòng hỏng không chặn các dòng khác.
        try:
            # Chuyển chuỗi JSON của một dòng thành dictionary Python.
            item = json.loads(line)  # Phân tích dòng JSON thành object Python.
            # Nếu fingerprint khác thì chuyển sang dòng kế tiếp.
            if item.get("fingerprint") != fingerprint:  # So sánh dấu vân tay của bản ghi với cảnh báo hiện tại.
                # continue bỏ qua bản ghi không trùng.
                continue  # Chuyển sang kiểm tra dòng kế tiếp.
            # Đọc thời gian ISO; đổi hậu tố Z thành +00:00 để Python hiểu UTC.
            created = datetime.fromisoformat(str(item.get("created_at", "")).replace("Z", "+00:00"))  # Chuyển thời gian ISO thành datetime có múi giờ phù hợp.
            # So sánh thời gian tạo với mốc giới hạn chống trùng.
            if created.timestamp() >= cutoff:  # Kiểm tra cảnh báo có nằm trong khoảng chống trùng hay không.
                # Đánh dấu bản sao trả về là trùng; dòng cảnh báo cũ trong file không bị sửa.
                item["deduplicated"] = True  # Đánh dấu kết quả trả về là cảnh báo trùng.
                # Trả cảnh báo đã tồn tại, không tạo thêm bản ghi mới.
                return item  # Trả bản ghi cũ để tránh tạo thêm cảnh báo giống nhau.
        # Dòng JSON lỗi hoặc thời gian sai thì không làm dừng toàn bộ vòng lặp.
        except Exception:
            # Bỏ qua dòng lỗi và tiếp tục tìm trong lịch sử.
            continue  # Không để một dòng hỏng ngăn việc tìm các dòng hợp lệ khác.

    # Không tìm thấy bản ghi phù hợp trong khoảng thời gian quy định.
    return None  # Báo rằng cần tạo cảnh báo mới.


# Ghi cảnh báo mới hoặc trả lại cảnh báo cũ nếu phát hiện gửi lặp.
# [Vì sao dùng cách này: khóa cả bước kiểm tra và ghi — không chỉ khóa riêng thao tác ghi.]
# Lý do: khóa toàn bộ quy trình kiểm tra-trùng và ghi file; không chỉ khóa lúc ghi vì hai request có thể cùng kiểm tra thấy chưa tồn tại.
def write_alert(
    # text là nội dung tin nhắn làm căn cứ tạo cảnh báo.
    text: str,
    # assessment là kết quả đánh giá đã được module khác tính trước.
    assessment: dict[str, Any],
    # client_ip là IP phía người dùng nếu nơi gọi cung cấp.
    client_ip: str | None = None,
    # client_id có thể None nên tài khoản khách vẫn dùng được.
    client_id: str | None = None,
) -> dict[str, Any]:  # Trả dữ liệu cảnh báo vừa tạo hoặc cảnh báo cũ nếu bị trùng.
    # Tạo fingerprint trước khi kiểm tra lịch sử.
    fingerprint = _fingerprint(text, assessment, client_id)  # Tạo dấu vân tay từ nội dung, mức độ và client.
    # Bắt đầu vùng khóa để hai yêu cầu đồng thời không cùng vượt qua bước kiểm tra.
    with _ALERT_LOCK:  # Chỉ cho một luồng tại một thời điểm chạy bước kiểm tra và ghi.
        # Tìm cảnh báo cùng dấu vân tay trong khoảng chống trùng.
        duplicate = _find_recent_duplicate(fingerprint)  # Kiểm tra lịch sử cảnh báo gần nhất.
        # Nếu đã có cảnh báo tương tự thì không ghi thêm.
        if duplicate:  # Kiểm tra có tìm được bản ghi tương tự hay không.
            # Trả cảnh báo trước đó để nơi gọi biết đây là cùng một sự kiện.
            return duplicate  # Dùng lại kết quả cũ, không tạo bản ghi mới.

        # Ghi thời điểm tạo theo UTC để thống nhất giữa các máy chủ và múi giờ.
        created_at = datetime.now(timezone.utc).isoformat()  # Lấy thời gian hiện tại theo UTC và chuyển thành chuỗi ISO.
        # Tạo ID ngắn từ thời điểm và fingerprint để phân biệt từng bản ghi.
        alert_id = hashlib.sha256(f"{created_at}|{fingerprint}".encode("utf-8")).hexdigest()[:16]  # Tạo mã SHA-256 rút gọn 16 ký tự cho cảnh báo.
        # Gom các thông tin cần thiết của cảnh báo vào một dictionary.
        alert = {
            # Mã định danh riêng của cảnh báo.
            "id": alert_id,  # ID để truy xuất và phân biệt cảnh báo.
            # Thời điểm tạo cảnh báo theo UTC.
            "created_at": created_at,  # Thời gian cảnh báo phát sinh.
            # Mức độ do bước đánh giá bên ngoài cung cấp.
            "level": assessment.get("level", "none"),  # Lấy mức độ cảnh báo; mặc định none nếu thiếu.
            # Nhóm/mức phân loại bổ sung do bước đánh giá cung cấp.
            "tier": assessment.get("tier", "none"),  # Lấy cấp độ phân loại bổ sung.
            # Điểm đánh giá nếu có; mặc định 0.
            "score": assessment.get("score", 0),  # Lưu điểm đánh giá từ module bên ngoài.
            # Các dấu hiệu/đặc điểm đã khớp trong bước đánh giá.
            "matched": assessment.get("matched", []),  # Lưu danh sách dấu hiệu được module đánh giá xác định.
            # Lưu tối đa 500 ký tự đầu; phần trích này vẫn là nội dung gốc, không được mã hóa.
            "message_excerpt": str(text or "")[:500],  # Lấy tối đa 500 ký tự đầu của tin nhắn làm ngữ cảnh cảnh báo.
            # Lưu IP được cung cấp; nếu thiếu thì ghi unknown.
            "client_ip": client_ip or "unknown",  # Lưu địa chỉ IP hoặc unknown nếu nơi gọi không cung cấp.
            # Băm client_id trước khi lưu; không lưu ID tài khoản nguyên bản ở trường này.
            "client_id_hash": hashlib.sha256(client_id.encode("utf-8")).hexdigest()[:16] if client_id else None,  # Băm client_id thành mã rút gọn để hạn chế lưu ID nguyên bản.
            # Lưu dấu vân tay để những lần sau kiểm tra trùng.
            "fingerprint": fingerprint,  # Lưu khóa nhận diện cảnh báo.
            # Mới tạo nên trạng thái chưa được người phụ trách xác nhận.
            "acknowledged": False,  # False nghĩa là cảnh báo chưa được xác nhận đã xử lý.
            # Bản ghi mới chưa bị đánh dấu là trùng.
            "deduplicated": False,  # False vì đây là cảnh báo mới thực sự.
        }
        # Mở chế độ append: thêm dòng mới; module này không tự xóa hay xoay vòng file cũ.
        with ALERT_FILE.open("a", encoding="utf-8") as handle:  # Mở file theo chế độ nối thêm và mã hóa UTF-8.
            # Chuyển dictionary thành JSON; giữ tiếng Việt và thêm ký tự xuống dòng.
            handle.write(json.dumps(alert, ensure_ascii=False) + "\n")  # Ghi một cảnh báo thành một dòng JSONL.
        # Trả dữ liệu cảnh báo vừa lưu cho nơi gọi.
        return alert  # Trả object đã lưu để module khác tiếp tục gửi thông báo.


# Chuyển dữ liệu cảnh báo thành nội dung dễ đọc để gửi tới người nhận.
def _alert_summary_text(alert: dict[str, Any], mode: str | None) -> str:  # Tạo nội dung văn bản thống nhất cho Telegram, Slack và Email.
    # Bảng ánh xạ lựa chọn của người dùng thành câu mô tả dễ hiểu.
    mode_label = {
        # Người dùng muốn tiếp tục được AI trò chuyện hỗ trợ.
        "ai_chat": "Cần AI trò chuyện xoa dịu ngay",
        # Người dùng muốn được kết nối hỗ trợ thực tế/đường dây nóng.
        "hotline": "Cần kết nối khẩn cấp thực tế (chuyên gia/đường dây nóng)",
    # Nếu mode không khớp hai lựa chọn trên thì ghi rõ là chưa xác nhận.
    }.get(mode or "", "Không rõ (không xác nhận lựa chọn)")  # Tra nội dung hiển thị theo mode; mode lạ thì dùng thông báo mặc định.
    # Ghép các dòng thông tin thành một nội dung thông báo duy nhất.
    return (
        # Tiêu đề cảnh báo để người nhận dễ nhận ra thông báo khẩn.
        "🚨 CẢNH BÁO KHẨN CẤP — Trương Gia Hân\n"
        # Hiển thị mã để tra cứu đúng bản ghi.
        f"Mã cảnh báo: {alert.get('id')}\n"
        # Hiển thị thời gian phát sinh cảnh báo.
        f"Thời gian: {alert.get('created_at')}\n"
        # Hiển thị mức độ đánh giá.
        f"Mức độ: {alert.get('level')}\n"
        # Cho biết người dùng đã chọn kiểu hỗ trợ nào.
        f"Nhu cầu người dùng: {mode_label}\n"
        # Chỉ hiển thị mã client đã băm; nếu không có thì ghi ẩn danh.
        f"Client (hash): {alert.get('client_id_hash') or 'ẩn danh'}\n"
        # Hiển thị IP nếu đã được truyền vào lúc tạo cảnh báo.
        f"IP: {alert.get('client_ip')}\n"
        # Thêm phần trích nội dung tin nhắn để người nhận có ngữ cảnh.
        f"Ghi chú: {alert.get('message_excerpt')}"
    )


# Gửi nội dung cảnh báo tới Telegram; trả True nếu API phản hồi thành công.
# [Vì sao dùng HTTP POST: gửi dữ liệu JSON trực tiếp — không cần thêm thư viện Telegram riêng.]
def _send_telegram_alert(alert: dict[str, Any], mode: str | None) -> bool:  # Gửi cảnh báo lên Telegram và trả về trạng thái thành công/thất bại.
    # Nếu chưa cấu hình đủ token và chat ID thì không gửi.
    if not _DISPATCH_CHANNELS_CONFIGURED["telegram"]:  # Kiểm tra Telegram có đủ cấu hình không.
        # False nghĩa là kênh không đủ cấu hình hoặc gửi không thành công.
        return False  # Không gửi nếu thiếu token hoặc chat ID.

    # Endpoint Telegram; token nằm trong URL nên phải giữ bí mật biến môi trường.
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"  # Tạo URL API gửi tin nhắn của bot Telegram.
    # Đóng gói ID nơi nhận và nội dung thông báo thành JSON UTF-8.
    payload = json.dumps({"chat_id": TELEGRAM_CHAT_ID, "text": _alert_summary_text(alert, mode)}).encode("utf-8")  # Chuẩn bị body gồm nơi nhận và nội dung cảnh báo.

    # Bắt lỗi mạng/API để sự cố Telegram không làm dừng chương trình chính.
    try:
        # Tạo yêu cầu POST, khai báo nội dung gửi là JSON.
        request_obj = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")  # Đóng gói request HTTP POST gửi tới Telegram.
        # Gửi yêu cầu với timeout 5 giây để tránh chờ kết nối quá lâu.
        with urllib.request.urlopen(request_obj, timeout=5) as response:  # Mở kết nối và chờ phản hồi tối đa 5 giây.
            # Code chỉ xét HTTP 2xx; chưa kiểm tra trường ok trong JSON phản hồi Telegram.
            return 200 <= response.status < 300  # Chỉ coi thành công khi mã HTTP nằm trong khoảng 200–299.
    # Bắt mọi lỗi phát sinh trong lúc kết nối hoặc gửi dữ liệu.
    except Exception:
        # Ghi chi tiết lỗi vào log kèm mã cảnh báo để tiện kiểm tra.
        logger.exception("[ALERT][TELEGRAM_FAILED] alert_id=%s", alert.get("id"))  # Ghi traceback và ID cảnh báo để truy vết.
        # Báo gửi thất bại cho nơi gọi.
        return False  # Trả False để kênh điều phối biết Telegram gửi không thành công.


# Gửi cùng nội dung cảnh báo tới Slack qua webhook đã cấu hình.
# [Vì sao dùng webhook: Slack nhận thẳng JSON — không cần dựng bot Slack riêng.]
def _send_slack_alert(alert: dict[str, Any], mode: str | None) -> bool:  # Gửi một cảnh báo sang Slack.
    # Chưa có webhook thì bỏ qua kênh Slack.
    if not _DISPATCH_CHANNELS_CONFIGURED["slack"]:  # Kiểm tra webhook Slack đã được cấu hình chưa.
        # False báo rằng không thể gửi qua Slack ở cấu hình hiện tại.
        return False  # Bỏ qua Slack nếu chưa có webhook.

    # Slack nhận nội dung trong trường text; webhook URL cũng cần được giữ bí mật.
    payload = json.dumps({"text": _alert_summary_text(alert, mode)}).encode("utf-8")  # Tạo JSON gồm nội dung cảnh báo rồi mã hóa UTF-8.

    # Bắt lỗi riêng của Slack để không ảnh hưởng kênh khác.
    try:
        # Tạo yêu cầu POST gửi payload tới webhook Slack.
        request_obj = urllib.request.Request(SLACK_WEBHOOK_URL, data=payload, headers={"Content-Type": "application/json"}, method="POST")  # Chuẩn bị request POST tới webhook đã cấu hình.
        # Gửi với timeout 5 giây để tránh treo luồng xử lý.
        with urllib.request.urlopen(request_obj, timeout=5) as response:  # Gửi dữ liệu và chờ phản hồi tối đa 5 giây.
            # Mã phản hồi 2xx được xem là gửi thành công.
            return 200 <= response.status < 300  # Trả True nếu webhook phản hồi HTTP thành công.
    # Ghi nhận lỗi nhưng vẫn cho phép hệ thống tiếp tục.
    except Exception:
        # Log lỗi kèm ID để truy vết lần gửi thất bại.
        logger.exception("[ALERT][SLACK_FAILED] alert_id=%s", alert.get("id"))  # Ghi lỗi Slack và ID cảnh báo vào log.
        # Trả trạng thái thất bại về hàm điều phối.
        return False  # Báo gửi Slack thất bại.


# Tạo và gửi email cảnh báo qua máy chủ SMTP.
# [Vì sao dùng STARTTLS: mã hóa kết nối SMTP — không gửi thông tin đăng nhập dạng rõ.]
def _send_email_alert(alert: dict[str, Any], mode: str | None) -> bool:  # Gửi email cảnh báo đến người nhận đã cấu hình.
    # Chỉ gửi email khi đã có máy chủ SMTP và người nhận.
    if not _DISPATCH_CHANNELS_CONFIGURED["email"]:  # Kiểm tra email có đủ SMTP host và địa chỉ người nhận chưa.
        # False nghĩa là email chưa đủ cấu hình để gửi.
        return False  # Bỏ qua nếu thiếu thông tin cấu hình.

    # Tạo đối tượng email để thiết lập tiêu đề, người gửi và nội dung.
    message = EmailMessage()  # Tạo email theo chuẩn thư điện tử của Python.
    # Tiêu đề có mã cảnh báo để người nhận dễ tìm kiếm.
    message["Subject"] = f"[KHẨN CẤP] Cảnh báo Trương Gia Hân — {alert.get('id')}"  # Gắn mã cảnh báo vào tiêu đề để dễ tra cứu.
    # Địa chỉ hiển thị người gửi.
    message["From"] = ALERT_EMAIL_FROM  # Thiết lập địa chỉ người gửi.
    # Địa chỉ email nhận cảnh báo.
    message["To"] = ALERT_EMAIL_TO  # Thiết lập địa chỉ người nhận.
    # Phần thân email dùng chung nội dung với các kênh khác.
    message.set_content(_alert_summary_text(alert, mode))  # Đưa nội dung cảnh báo thống nhất vào thân email.

    # Bắt lỗi SMTP riêng để lỗi email không làm dừng toàn bộ chức năng.
    try:
        # Tạo cấu hình chứng chỉ TLS mặc định của hệ điều hành/Python.
        context = ssl.create_default_context()  # Tạo SSL context có kiểm tra chứng chỉ máy chủ.
        # Mở kết nối SMTP có timeout 6 giây.
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=6) as client:  # Kết nối tới máy chủ SMTP và tự đóng khi ra khỏi with.
            # Nâng kết nối SMTP lên TLS trước khi gửi dữ liệu.
            client.starttls(context=context)  # Mã hóa kết nối SMTP bằng TLS trước khi truyền thông tin.
            # Chỉ đăng nhập khi cả tên tài khoản và mật khẩu đều có.
            if SMTP_USER and SMTP_PASSWORD:  # Kiểm tra có đủ hai thông tin xác thực SMTP không.
                # Xác thực với máy chủ SMTP.
                client.login(SMTP_USER, SMTP_PASSWORD)  # Đăng nhập vào máy chủ SMTP bằng tài khoản đã cấu hình.
            # Gửi email đã tạo ở trên.
            client.send_message(message)  # Truyền email đến máy chủ SMTP để gửi.
        # Gửi xong không phát sinh lỗi thì trả True.
        return True  # Xác nhận gửi email thành công.
    # Xử lý lỗi kết nối, xác thực hoặc gửi email.
    except Exception:
        # Ghi lỗi kèm mã cảnh báo để dễ tìm nguyên nhân.
        logger.exception("[ALERT][EMAIL_FAILED] alert_id=%s", alert.get("id"))  # Ghi traceback và ID cảnh báo nếu SMTP gặp lỗi.
        # Báo gửi thất bại cho hàm điều phối.
        return False  # Trả trạng thái gửi email thất bại.


# Điều phối việc gửi một cảnh báo tới tất cả kênh đã cấu hình.
# [Vì sao tách hàm điều phối: quản lý nhiều kênh ở một nơi — không trộn logic Telegram/Slack/email.]
def dispatch_multichannel_alert(alert: dict[str, Any], mode: str | None) -> dict[str, bool | None]:  # Gửi cảnh báo tới các kênh đã sẵn sàng và tổng hợp kết quả.
    # Cảnh báo đã bị chống trùng thì không gửi thông báo lần nữa.
    if alert.get("deduplicated"):  # Kiểm tra bản ghi được trả về có phải cảnh báo trùng không.
        # None nghĩa là không thực hiện gửi ở cả ba kênh do cảnh báo trùng.
        return {"telegram": None, "slack": None, "email": None}  # Trả None cho cả ba kênh vì không thực hiện gửi lại.

    # True = gửi được, False = gửi lỗi, None = kênh chưa cấu hình/chưa thử gửi.
    results: dict[str, bool | None] = {"telegram": None, "slack": None, "email": None}  # Khởi tạo trạng thái từng kênh; None nghĩa là chưa thực hiện.

    # Gửi lần lượt, không chạy song song; chỉ gọi Telegram khi đã đủ cấu hình.
    if _DISPATCH_CHANNELS_CONFIGURED["telegram"]:  # Chỉ xử lý Telegram nếu đã có token và chat ID.
        # Lưu kết quả gửi Telegram vào dictionary kết quả.
        results["telegram"] = _send_telegram_alert(alert, mode)  # Gọi hàm gửi Telegram và lưu True/False.

    # Chỉ gọi Slack khi có webhook.
    if _DISPATCH_CHANNELS_CONFIGURED["slack"]:  # Kiểm tra Slack đã được cấu hình chưa.
        # Lưu kết quả gửi Slack.
        results["slack"] = _send_slack_alert(alert, mode)  # Gọi hàm gửi Slack và lưu kết quả.

    # Chỉ gọi email khi có SMTP host và người nhận.
    if _DISPATCH_CHANNELS_CONFIGURED["email"]:  # Kiểm tra email đã sẵn sàng chưa.
        # Lưu kết quả gửi email.
        results["email"] = _send_email_alert(alert, mode)  # Gọi hàm gửi email và lưu trạng thái.

    # Trả trạng thái từng kênh để nơi gọi biết kênh nào thành công/thất bại/bị bỏ qua.
    return results  # Trả dictionary kết quả của Telegram, Slack và Email.