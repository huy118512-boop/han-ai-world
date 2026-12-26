"""Đo metadata bộ nhớ RAG theo yêu cầu admin; không trả nội dung câu hỏi/tài liệu.
Đầu vào: globals của main; đầu ra: kích thước object Python ước lượng và bộ đếm cache.
Không đo native allocations của Chroma/SQLite hay toàn bộ memory allocator Python.
"""
# Cách dùng: route admin đã xác thực gọi rag_memory_snapshot(globals()) để lấy số đo, không trả nguyên văn dữ liệu.
# Native allocations là bộ nhớ do thư viện ngoài Python tự cấp phát; số đo getsizeof không thay cho RSS của tiến trình.
import os  # Gắn PID để phân biệt restart với xu hướng RAM cùng tiến trình.
import sys  # getsizeof cho object Python, không thay thế RSS.
import time  # Đánh dấu uptime theo module được nạp.

STARTED = time.monotonic()  # Mốc thời gian này không cần biết giờ của học sinh.


def deep_size(value, seen=None, limit=100000):  # Duyệt hữu hạn để admin request không giữ CPU vô hạn.
    seen = set() if seen is None else seen  # Deduplicate tham chiếu trong cùng phép đo.
    stack = [value]  # Dùng vòng lặp thay recursion để tránh tràn stack.
    total = 0  # Tổng byte getsizeof đã thấy.
    while stack and len(seen) < limit:  # Giới hạn số object kiểm tra.
        item = stack.pop()  # Xử lý từng phần tử còn chờ.
        if id(item) in seen:  # String/list dùng chung không được tính hai lần.
            continue  # Bỏ qua tham chiếu đã tính.
        seen.add(id(item))  # Ghi trước khi duyệt con để không lặp vòng tham chiếu.
        total += sys.getsizeof(item)  # Chỉ kích thước do Python báo, không gồm native DB.
        if isinstance(item, dict):  # Dict cần tính cả key lẫn value.
            stack.extend(item.keys())  # Khóa cũng chiếm RAM.
            stack.extend(item.values())  # Giá trị chứa dữ liệu corpus/cache.
        elif isinstance(item, (list, tuple, set, frozenset)):  # Các container thường gặp trong corpus/BM25.
            stack.extend(item)  # Duyệt từng tham chiếu con.
        elif hasattr(item, "__dict__"):  # BM25 và RetrievalCache chứa dữ liệu trong thuộc tính Python.
            stack.append(vars(item))  # Không truy cập thuộc tính tính toán hoặc gọi model.
    return {"python_bytes": total, "truncated": bool(stack)}  # Nếu truncated thì số đo chỉ là cận dưới.


def rag_memory_snapshot(namespace):  # Chỉ gọi sau require_admin, không mở endpoint công khai mới.
    names = ("KNOWLEDGE", "_bm25_index", "_bm25_tokenized", "_BOUNDED_RETRIEVAL_CACHE", "KHO_TAI_LIEU")  # đo cả corpus PDF/DOCX, BM25/tập từ và metadata mới
    report = {name: deep_size(namespace.get(name)) for name in names}  # Không trả giá trị hay nội dung object.
    report["combined_deduplicated"] = deep_size([namespace.get(name) for name in names])  # Không cộng các hàng riêng vì có tham chiếu dùng chung.
    embedding_type = namespace.get("LocalHashEmbeddingFunction")  # Cache LRU không lộ payload qua API Python công khai.
    if embedding_type is not None:  # Chỉ đo khi module embedding đã được định nghĩa.
        info = embedding_type._embed_one_cached.cache_info()  # Chỉ đếm hit/miss/entry, không đọc văn bản được cache.
        report["embedding_cache"] = info._asdict()  # Không giả vờ đo được chính xác byte của closure LRU.
    report["pid"] = os.getpid()  # PID đổi thì không nối các điểm RAM thành cùng tiến trình.
    report["module_uptime_seconds"] = round(time.monotonic() - STARTED, 1)  # Giúp phân biệt warmup với chạy lâu.
    return report  # Caller đã xác thực mới được xem thống kê.