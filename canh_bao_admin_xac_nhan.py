"""Trạng thái "Đã tiếp nhận & Xử lý" của cảnh báo an toàn — bản nhẹ RAM.

Chỉ đọc ĐUÔI file (vài trăm KB cuối) thay vì cả file, và cache kết quả theo (mtime, size):
poll liên tục mà file không đổi thì chỉ tốn hai lần os.stat, không đọc/parse lại gì.
Không đổi định dạng ALERT_FILE do canh_bao_khan_cap.write_alert quản lý.
"""

# ==========================================================================
# SƠ ĐỒ HOẠT ĐỘNG
#
# ĐẦU VÀO:
#   File cảnh báo ALERT_FILE + file xác nhận alert_acks.jsonl
#                       |
#                       v
#                Kiểm tra chữ ký file
#                (thời gian sửa + kích thước)
#                       |
#              +--------+--------+
#              |                 |
#          File không đổi     File thay đổi
#              |                 |
#              v                 v
#         Dùng CACHE       Đọc phần cuối file
#                               |
#                               v
#                       Phân tích JSON hợp lệ
#                               |
#                               v
#                       Tạo alert_key cho từng tin
#                               |
#                               v
#                       Kiểm tra mức độ khẩn cấp
#                               |
#                               v
#                       Kiểm tra đã xác nhận chưa
#                               |
#                               v
#                       Lọc cảnh báo đang chờ
#                               |
#                 +-------------+-------------+
#                 |                           |
#            Admin xác nhận               Chưa xác nhận
#                 |                           |
#                 v                           v
#         Ghi vào alert_acks.jsonl      Tiếp tục hiển thị
#                 |
#                 v
#         Cập nhật cache xác nhận
#
# ĐẦU RA:
#   - Danh sách cảnh báo gần nhất.
#   - Số cảnh báo khẩn chưa tiếp nhận.
#   - Danh sách cảnh báo đang chờ xử lý.
#   - Số cảnh báo đã được admin xác nhận.
#
# NGUYÊN TẮC TỐI ƯU:
#   Không đọc toàn bộ file mỗi lần kiểm tra.
#   File không thay đổi thì sử dụng cache.
#   Không thay đổi định dạng file cảnh báo gốc.
# ==========================================================================

from __future__ import annotations  # Cho phép trì hoãn đánh giá kiểu dữ liệu, giúp khai báo type linh hoạt.

import hashlib  # Dùng SHA-256 để tạo mã nhận diện ổn định cho cảnh báo.
import json  # Đọc và ghi dữ liệu cảnh báo theo định dạng JSON.
import os  # Dùng os.stat để kiểm tra thông tin file mà không phải đọc toàn bộ nội dung.
import threading  # Dùng khóa luồng để bảo vệ cache và thao tác đọc/ghi.
from datetime import datetime, timezone  # Lấy thời gian hiện tại theo UTC để ghi nhận lúc admin xác nhận.
from pathlib import Path  # Xử lý đường dẫn file an toàn và dễ đọc trên nhiều hệ điều hành.
from typing import Any, Iterable  # Khai báo kiểu dữ liệu linh hoạt cho cảnh báo và danh sách mã xác nhận.

_LOCK = threading.RLock()  # Khóa có thể được dùng lại trong cùng một luồng | Lý do: recent_alerts và acknowledge có thể gọi lồng nhau, RLock tránh tự khóa chính mình.

_NON_URGENT = {"none", "safe", "normal", "low", "mild", "distress", "watch", "yellow", "elevated", "orange"}  # Các mức không được xem là cảnh báo khẩn cấp.

_TAIL_BYTES = 256 * 1024   # tối đa đọc từ cuối mỗi file

_MAX_ALERTS = 100          # chỉ xét 100 cảnh báo gần nhất (giống endpoint cũ)

_cache: dict[str, Any] = {"sig": None, "alerts": []}  # Cache danh sách cảnh báo đã xử lý, kèm chữ ký file để biết lúc nào cần cập nhật.

_ack_cache: dict[str, Any] = {"sig": None, "keys": set()}  # Cache các mã cảnh báo đã được xác nhận để không đọc lại file xác nhận liên tục.


def acks_path(alert_file: Path) -> Path:  # Tạo đường dẫn file lưu trạng thái xác nhận admin.
    return Path(alert_file).with_name("alert_acks.jsonl")  # Đặt file xác nhận cùng thư mục với file cảnh báo, không làm thay đổi file gốc.


def _sig(path: Path) -> tuple[int, int] | None:  # Lấy chữ ký file gồm thời gian chỉnh sửa và dung lượng | Lý do: dùng hai thông tin này để phát hiện thay đổi nhanh mà không cần đọc nội dung file.
    try:  # Bắt lỗi nếu file không tồn tại hoặc hệ thống không cho phép truy cập.
        st = os.stat(path)  # Lấy thông tin metadata của file.
        return (st.st_mtime_ns, st.st_size)  # Trả thời gian sửa đổi độ chính xác nanosecond và kích thước file.
    except OSError:  # Xử lý trường hợp file không truy cập được.
        return None  # Không có chữ ký file thì trả None để hệ thống biết không thể kiểm tra.


def _tail_json(path: Path, max_lines: int) -> list[dict[str, Any]]:  # Chỉ đọc phần cuối file để tiết kiệm RAM và thời gian | Lý do: file cảnh báo có thể tăng dần; đọc đuôi file thay vì toàn bộ sẽ giảm lượng dữ liệu phải xử lý.
    """Đọc tối đa _TAIL_BYTES cuối file, trả về tối đa max_lines dòng JSON hợp lệ (cũ -> mới)."""
    try:  # Bắt lỗi khi mở hoặc đọc file.
        with open(path, "rb") as fh:  # Mở file dạng nhị phân để có thể di chuyển chính xác theo byte.
            fh.seek(0, os.SEEK_END)  # Di chuyển con trỏ tới cuối file.
            size = fh.tell()  # Lấy tổng số byte hiện có trong file.
            start = max(0, size - _TAIL_BYTES)  # Tính vị trí bắt đầu đọc, không vượt quá dung lượng tối đa.
            fh.seek(start)  # Chuyển con trỏ tới vị trí cuối file cần đọc.
            data = fh.read()  # Đọc phần đuôi file từ vị trí đã chọn.
    except OSError:  # Xử lý lỗi không thể mở hoặc đọc file.
        return []  # Không đọc được thì trả danh sách rỗng để chương trình tiếp tục an toàn.
    lines = data.split(b"\n")  # Chia dữ liệu đọc được thành từng dòng theo ký tự xuống dòng.
    if start > 0:  # Nếu chỉ đọc một phần file thì dòng đầu có thể không đầy đủ.
        lines = lines[1:]  # dòng đầu có thể bị cắt dở giữa chừng
    rows = [ln for ln in lines if ln.strip()][-max_lines:]  # Bỏ dòng rỗng và chỉ giữ tối đa số dòng được yêu cầu.
    out: list[dict[str, Any]] = []  # Danh sách chứa những dòng JSON đọc được hợp lệ.
    for raw in rows:  # Duyệt lần lượt từng dòng dữ liệu.
        try:  # Bắt lỗi nếu một dòng JSON bị sai định dạng.
            obj = json.loads(raw.decode("utf-8"))  # Giải mã UTF-8 rồi chuyển nội dung JSON thành dictionary hoặc kiểu dữ liệu tương ứng.
        except Exception:  # Bỏ qua dòng lỗi thay vì để một dòng hỏng làm dừng toàn bộ chức năng.
            continue  # Chuyển sang dòng tiếp theo.
        if isinstance(obj, dict):  # Chỉ chấp nhận dữ liệu JSON có dạng dictionary.
            out.append(obj)  # Thêm cảnh báo hợp lệ vào danh sách kết quả.
    return out  # Trả danh sách JSON hợp lệ theo thứ tự cũ đến mới.


def alert_key(alert: dict[str, Any]) -> str:  # Tạo mã nhận diện duy nhất tương đối cho từng cảnh báo | Lý do: ưu tiên ID có sẵn; nếu không có thì dùng SHA-256 từ các trường dữ liệu để vẫn nhận diện được cảnh báo.
    raw = alert.get("id")  # Lấy ID gốc nếu cảnh báo đã có mã định danh.
    if raw:  # Kiểm tra xem cảnh báo có ID hợp lệ hay không.
        return str(raw)[:80]  # Dùng ID có sẵn và giới hạn tối đa 80 ký tự.
    basis = "|".join(str(alert.get(k) or "") for k in ("created_at", "level", "message_excerpt", "client_id_hash", "username"))  # Ghép các thông tin quan trọng để làm dữ liệu đầu vào cho hàm băm.
    return "h-" + hashlib.sha256(basis.encode("utf-8")).hexdigest()[:20]  # Tạo mã dự phòng có tiền tố h- và 20 ký tự SHA-256.


def is_urgent(alert: dict[str, Any]) -> bool:  # Xác định một cảnh báo có cần admin ưu tiên xử lý không.
    level = str(alert.get("level") or "").strip().lower()  # Lấy mức độ cảnh báo, chuyển về chữ thường và bỏ khoảng trắng.
    if not level:  # Nếu cảnh báo không có trường level thì xử lý theo quy tắc dự phòng.
        return True  # write_alert chỉ được gọi khi alert=True
    return level not in _NON_URGENT  # Mức độ không nằm trong nhóm bình thường/không khẩn thì được xem là khẩn.


def _acked(alert_file: Path) -> set[str]:  # Lấy tập hợp mã cảnh báo đã được admin xác nhận | Lý do: cache riêng file xác nhận để không phải đọc JSONL lại trong mỗi lần polling.
    path = acks_path(alert_file)  # Xác định đường dẫn file xác nhận.
    sig = _sig(path)  # Lấy chữ ký file xác nhận để kiểm tra dữ liệu có thay đổi không.
    if sig == _ack_cache["sig"]:  # Nếu file vẫn giống lần đọc trước thì dùng dữ liệu cache.
        return _ack_cache["keys"]  # Trả danh sách mã đã xác nhận đang được lưu trong RAM.
    keys = {str(o["key"]) for o in _tail_json(path, 5000) if o.get("key")}  # Đọc tối đa 5000 dòng xác nhận và tạo tập hợp các mã hợp lệ.
    _ack_cache.update(sig=sig, keys=keys)  # Cập nhật chữ ký và danh sách mã xác nhận vào cache.
    return keys  # Trả tập hợp các mã cảnh báo đã được xác nhận.


def recent_alerts(alert_file: Path) -> list[dict[str, Any]]:  # Lấy 100 cảnh báo gần nhất cùng thông tin đã xác nhận và mức khẩn cấp | Lý do: cache theo chữ ký của cả hai file để tránh đọc lại khi không có thay đổi.
    """100 cảnh báo gần nhất (mới -> cũ), đã gắn alert_key / acknowledged / urgent. Có cache."""
    with _LOCK:  # Giữ khóa trong khi đọc và cập nhật cache.
        sig = (_sig(Path(alert_file)), _sig(acks_path(alert_file)))  # Kiểm tra đồng thời file cảnh báo và file xác nhận có thay đổi không.
        if sig == _cache["sig"]:  # Nếu cả hai file không thay đổi thì không cần đọc hoặc phân tích lại.
            return list(_cache["alerts"])  # Trả bản sao danh sách ngoài cùng để tránh bên gọi thay đổi trực tiếp danh sách cache.
        acked = _acked(Path(alert_file))  # Lấy tập mã cảnh báo đã được xác nhận từ cache hoặc file xác nhận.
        items = []  # Tạo danh sách cảnh báo mới sau khi xử lý.
        for a in reversed(_tail_json(Path(alert_file), _MAX_ALERTS)):  # Đọc tối đa 100 cảnh báo rồi đảo thứ tự để cảnh báo mới nhất đứng trước.
            key = alert_key(a)  # Tạo mã định danh cho cảnh báo đang xét.
            items.append({**a, "alert_key": key, "acknowledged": key in acked, "urgent": is_urgent(a)})  # Giữ dữ liệu gốc và bổ sung mã, trạng thái xác nhận, mức khẩn.
        _cache.update(sig=sig, alerts=items)  # Cập nhật cache bằng chữ ký mới và danh sách đã xử lý.
        return list(items)  # Trả bản sao danh sách cảnh báo mới nhất.


def pending(alert_file: Path, limit: int = 20) -> tuple[int, list[dict[str, Any]]]:  # Lấy số lượng và danh sách cảnh báo khẩn chưa được admin xác nhận.
    """(tổng số cảnh báo khẩn chưa tiếp nhận, tối đa `limit` cái mới nhất)."""
    todo = [a for a in recent_alerts(alert_file) if a["urgent"] and not a["acknowledged"]]  # Chỉ giữ cảnh báo khẩn và chưa có trạng thái xác nhận.
    return len(todo), todo[:limit]  # Trả tổng số đang chờ và tối đa số cảnh báo mới nhất theo giới hạn.


def acknowledge(alert_file: Path, keys: Iterable[str] = (), ack_all: bool = False, admin: str = "admin") -> int:  # Ghi nhận admin đã tiếp nhận cảnh báo | Lý do: ghi nối tiếp vào JSONL để không sửa file cảnh báo gốc và có thể lưu lịch sử xác nhận.
    with _LOCK:  # Khóa thao tác để tránh hai luồng xác nhận cùng lúc gây ghi trùng.
        if ack_all:  # Nếu admin chọn xác nhận tất cả thì tự lấy những cảnh báo khẩn còn đang chờ.
            clean = [a["alert_key"] for a in recent_alerts(alert_file) if a["urgent"] and not a["acknowledged"]]  # Lấy mã của các cảnh báo khẩn chưa được xác nhận.
        else:  # Nếu không xác nhận tất cả thì xử lý các mã được truyền vào.
            clean = [str(k)[:80] for k in keys if k]  # Chuyển từng mã thành chuỗi, bỏ mã rỗng và giới hạn 80 ký tự.
        already = _acked(Path(alert_file))  # Lấy danh sách mã đã xác nhận để tránh ghi lại lần nữa.
        new = [k for k in dict.fromkeys(clean) if k not in already]  # Loại mã trùng nhưng vẫn giữ thứ tự ban đầu, sau đó bỏ những mã đã xác nhận.
        if not new:  # Nếu không có mã mới thì không cần mở file hoặc ghi dữ liệu.
            return 0  # Trả về 0 để báo không có cảnh báo nào được xác nhận mới.
        stamp = datetime.now(timezone.utc).isoformat()  # Lấy thời điểm xác nhận theo UTC để lưu lịch sử nhất quán.
        path = acks_path(alert_file)  # Xác định file riêng dùng để lưu trạng thái xác nhận.
        path.parent.mkdir(parents=True, exist_ok=True)  # Tạo thư mục cha nếu chưa có, tránh lỗi khi mở file.
        with path.open("a", encoding="utf-8") as fh:  # Mở file ở chế độ nối thêm, giữ nguyên các lần xác nhận trước.
            for k in new:  # Duyệt từng mã cảnh báo mới cần xác nhận.
                fh.write(json.dumps({"key": k, "acked_at": stamp, "by": admin}, ensure_ascii=False) + "\n")  # Ghi từng lần xác nhận thành một dòng JSONL gồm mã cảnh báo, thời điểm và admin.
        return len(new)  # Trả số lượng cảnh báo mới được ghi nhận đã tiếp nhận.