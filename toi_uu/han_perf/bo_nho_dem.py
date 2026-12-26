"""Đầu vào: khóa truy xuất và kết quả public corpus; đầu ra: bản sao hoặc None.
Cache LRU có TTL, giới hạn tổng byte serialized; không lưu đáp án hay lịch sử học sinh.
Caller giữ khóa đồng bộ dataset để cache và index dùng cùng phiên bản.
"""
# Cách dùng: tạo RetrievalCache một lần, gọi get(khóa) trước khi tìm; nếu trả None thì tìm thật rồi put(khóa, kết_quả).
# TTL là thời gian một mục còn được dùng; LRU bỏ mục lâu không được truy cập nhất khi cache đầy.
# Cache ở đây nhớ đoạn tài liệu dùng chung, không nhớ câu trả lời cá nhân để đưa cho tài khoản khác.
import copy  # Tránh caller sửa kết quả nằm trong cache.
import json  # Ước lượng dung lượng payload, không ghi nội dung ra log/đĩa.
import time  # TTL cần đồng hồ không bị đổi giờ.
from collections import OrderedDict  # Giữ thứ tự truy cập cho LRU.


class RetrievalCache:  # Chỉ dùng bên trong khóa RLock của snapshot RAG.
    def __init__(self, max_bytes=2_000_000, ttl=300, clock=time.monotonic, max_entries=512):  # Clock giả giúp test TTL ngay, không cần ngủ.
        self.rows = OrderedDict()  # Khóa chỉ chứa digest câu hỏi và phiên bản dataset.
        self.bytes = 0  # Đây là byte JSON payload, chưa phải RSS chính xác.
        self.max_bytes = max_bytes  # Giới hạn cache theo dung lượng thay vì chỉ số entry.
        self.ttl = ttl  # Hết TTL thì kết quả phải truy xuất lại.
        self.max_entries = max(1, max_entries)  # Chặn cả số object Python khi nhiều entry rất nhỏ.
        self.clock = clock  # Dùng cùng nguồn thời gian cho get/put.

    def clear(self):  # Gọi sau khi thay snapshot kiến thức thành công.
        self.rows.clear()  # Bỏ tất cả kết quả thuộc corpus trước.
        self.bytes = 0  # Đặt lại bộ đếm tương ứng.

    def _remove(self, key):  # Giữ bộ đếm đúng khi bỏ entry.
        _, _, amount = self.rows.pop(key)  # Mỗi entry giữ thời điểm, kết quả và số byte.
        self.bytes -= amount  # Không để ngân sách tăng mãi sau eviction.

    def get(self, key):  # Cache miss được biểu diễn bằng None, list rỗng vẫn là hit.
        if key not in self.rows:  # Chưa từng lưu khóa này.
            return None  # Caller thực hiện hybrid retrieval.
        stored, value, _ = self.rows[key]  # Đọc entry mà chưa sửa bản gốc.
        if self.clock() - stored >= self.ttl:  # Dùng tuổi từ lúc put, không kéo dài TTL khi hit.
            self._remove(key)  # Giải phóng payload đã hết hạn.
            return None  # Hết TTL được xem như miss.
        self.rows.move_to_end(key)  # Entry vừa dùng ở cuối hàng LRU.
        return copy.deepcopy(value)  # Không chia sẻ object có thể bị thay đổi.

    def put(self, key, value):  # Chỉ cache kết quả retrieval, tuyệt đối không cache answer.
        for old in list(self.rows):  # Dọn entry hết hạn ngay cả khi ít query trùng nhau.
            if self.clock() - self.rows[old][0] >= self.ttl:  # So tuổi bằng cùng đồng hồ.
                self._remove(old)  # Hạn chế lưu dữ liệu truy vấn quá lâu.
        if key in self.rows:  # Ghi đè phải trừ dung lượng cũ.
            self._remove(key)  # Không đếm entry hai lần.
        amount = len(json.dumps(value, ensure_ascii=False).encode("utf-8")) + len(key)  # Tính payload và chuỗi khóa.
        if amount > self.max_bytes:  # Entry quá to không được đẩy hết cache nhỏ.
            return  # Trả kết quả cho caller nhưng không giữ lâu trong RAM.
        while self.rows and (self.bytes + amount > self.max_bytes or len(self.rows) >= self.max_entries):  # Thu hồi entry ít dùng nhất tới khi đủ chỗ.
            self._remove(next(iter(self.rows)))  # OrderedDict bắt đầu bằng entry cũ nhất.
        self.rows[key] = (self.clock(), copy.deepcopy(value), amount)  # Giữ bản sao độc lập.
        self.bytes += amount  # Cập nhật ngân sách sau khi thêm thành công.