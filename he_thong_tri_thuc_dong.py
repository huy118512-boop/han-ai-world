# SƠ ĐỒ HOẠT ĐỘNG:
# Tin nhắn + client_id
#        |
#        v
# AI trích observation -> Kiểm tra dữ liệu, loại nội dung chẩn đoán
#        |
#        v
# Tạo/cập nhật node + edge -> Tăng bằng chứng, confidence, kiểm tra mâu thuẫn
#        |
#        v
# Lưu JSON local -> Đồng bộ cloud ở nền
#        |
#        v
# Câu hỏi mới -> Chấm điểm các quan hệ liên quan -> Trả context ngắn cho AI
#
# Lưu ý: đây là bộ nhớ quan sát cá nhân, không phải công cụ chẩn đoán y khoa.
"""
Trương Gia Hân — Hệ Thống Tri Thức Động (Continuous Knowledge Graph)

Mục tiêu:
- Xây một Knowledge Graph riêng cho từng tài khoản.
- Lưu triplet: thực thể --[quan hệ]--> thực thể.
- Theo dõi weight, confidence, evidence_count và thời gian.
- Decay theo thời gian để tri thức cũ tự yếu dần.
- Phát hiện mâu thuẫn ở các quan hệ dạng "slot" (sở thích, mục tiêu,
  lớp học, kiểu hỗ trợ...).
- Chỉ retrieval một vùng lân cận nhỏ để không làm phình prompt.
- Learning bằng Groq chạy background, không chặn đường trả lời chính.
- Persistence local JSON + cloud_sync (nếu đã cấu hình).

LƯU Ý:
- Đây là hệ thống lưu ngữ cảnh/quan sát cá nhân, không phải công cụ chẩn đoán.
- Không lưu kết luận chẩn đoán y khoa từ model vào graph.
"""

from __future__ import annotations  # bật hỗ trợ chú thích kiểu dữ liệu

import asyncio  # tạo và quản lý tác vụ bất đồng bộ
import copy  # sao chép graph mà không làm ảnh hưởng bản gốc
import hashlib  # tạo mã hash cho tài khoản/node/edge
import json  # đọc và ghi graph dạng JSON
import logging  # ghi log để theo dõi hoạt động và lỗi
import math  # tính công thức decay
import os  # đọc cấu hình từ biến môi trường
import re  # chuẩn hóa và tách chuỗi bằng biểu thức chính quy
import threading  # khóa dữ liệu khi nhiều luồng cùng truy cập
from datetime import datetime, timezone  # lấy công cụ xử lý thời gian và UTC
from pathlib import Path  # xử lý đường dẫn file
from typing import Any, Awaitable, Callable  # khai báo kiểu dữ liệu và kiểu callback

import cloud_sync  # nạp module đọc/ghi graph trên cloud

logger = logging.getLogger("gia_han.he_thong_tri_thuc_dong")  # tạo logger riêng cho module này

GraphLLM = Callable[[str, str], Awaitable[str]]  # quy định kiểu hàm AI bất đồng bộ nhận prompt và nội dung

_SCHEMA_VERSION = 1  # đánh dấu phiên bản cấu trúc dữ liệu
_DEFAULT_MAX_NODES = int(os.getenv("KG_MAX_NODES_PER_USER", "180"))  # đọc giới hạn từ biến môi trường; thiếu thì dùng mức mặc định
_DEFAULT_MAX_EDGES = int(os.getenv("KG_MAX_EDGES_PER_USER", "260"))  # đọc giới hạn từ biến môi trường; thiếu thì dùng mức mặc định
_DEFAULT_MAX_EVENTS = int(os.getenv("KG_MAX_EVENTS_PER_USER", "120"))  # đọc giới hạn từ biến môi trường; thiếu thì dùng mức mặc định
_CONTEXT_LIMIT = int(os.getenv("KG_CONTEXT_LIMIT", "12"))  # đọc giới hạn từ biến môi trường; thiếu thì dùng mức mặc định

# Decay nhanh/chậm theo loại quan hệ. Giá trị càng lớn càng giảm nhanh.
_DECAY_RATES = {  # khai báo tốc độ giảm trọng số theo từng loại quan hệ
    "cam_xuc_hien_tai": 0.10,  # cảm xúc hiện tại giảm nhanh vì chỉ là trạng thái nhất thời
    "ap_luc": 0.055,  # áp lực giảm tương đối nhanh khi thời gian trôi qua
    "xung_dot": 0.040,  # xung đột giảm dần theo thời gian
    "thoi_quen": 0.020,  # thói quen giảm chậm hơn trạng thái nhất thời
    "so_thich": 0.012,  # sở thích giảm chậm vì thường ổn định hơn
    "muc_tieu": 0.008,  # mục tiêu giảm chậm nếu chưa có thông tin mới
    "lop_hoc": 0.002,  # lớp học giảm rất chậm vì ít thay đổi
    "ten": 0.0005,  # tên giảm rất chậm vì thường ổn định
    "moi_quan_he": 0.008,  # quan hệ giảm chậm theo thời gian
    "phuong_phap_ho_tro": 0.012,  # cách hỗ trợ giảm chậm để còn dùng lại
    "mac_dinh": 0.018,  # tốc độ mặc định cho loại quan hệ chưa khai báo
}

_RELATION_ALIASES = {  # quy đổi cách gọi khác nhau về một mã quan hệ
    "áp lực": "ap_luc",  # khi gặp cách gọi này thì quy về mã "ap_luc"
    "ap luc": "ap_luc",  # khi gặp cách gọi này thì quy về mã "ap_luc"
    "stress": "ap_luc",  # khi gặp cách gọi này thì quy về mã "ap_luc"
    "lo âu": "cam_xuc_hien_tai",  # khi gặp cách gọi này thì quy về mã "cam_xuc_hien_tai"
    "cảm xúc": "cam_xuc_hien_tai",  # khi gặp cách gọi này thì quy về mã "cam_xuc_hien_tai"
    "emotion": "cam_xuc_hien_tai",  # khi gặp cách gọi này thì quy về mã "cam_xuc_hien_tai"
    "xung đột": "xung_dot",  # khi gặp cách gọi này thì quy về mã "xung_dot"
    "sở thích": "so_thich",  # khi gặp cách gọi này thì quy về mã "so_thich"
    "thích": "so_thich",  # khi gặp cách gọi này thì quy về mã "so_thich"
    "ghét": "so_thich",  # khi gặp cách gọi này thì quy về mã "so_thich"
    "mục tiêu": "muc_tieu",  # khi gặp cách gọi này thì quy về mã "muc_tieu"
    "goal": "muc_tieu",  # khi gặp cách gọi này thì quy về mã "muc_tieu"
    "thói quen": "thoi_quen",  # khi gặp cách gọi này thì quy về mã "thoi_quen"
    "lớp": "lop_hoc",  # khi gặp cách gọi này thì quy về mã "lop_hoc"
    "lớp học": "lop_hoc",  # khi gặp cách gọi này thì quy về mã "lop_hoc"
    "tên": "ten",  # khi gặp cách gọi này thì quy về mã "ten"
    "hỗ trợ": "phuong_phap_ho_tro",  # khi gặp cách gọi này thì quy về mã "phuong_phap_ho_tro"
    "cách hỗ trợ": "phuong_phap_ho_tro",  # khi gặp cách gọi này thì quy về mã "phuong_phap_ho_tro"
    "quan hệ": "moi_quan_he",  # khi gặp cách gọi này thì quy về mã "moi_quan_he"
}

# Các relation dạng slot không nên tồn tại nhiều giá trị active cùng lúc.
_SLOT_RELATIONS = {  # các quan hệ chỉ nên có một giá trị active tại một thời điểm
    "ten",  # quan hệ này chỉ giữ một giá trị active để tránh hai giá trị mâu thuẫn
    "lop_hoc",  # quan hệ này chỉ giữ một giá trị active để tránh hai giá trị mâu thuẫn
    "so_thich",  # quan hệ này chỉ giữ một giá trị active để tránh hai giá trị mâu thuẫn
    "muc_tieu",  # quan hệ này chỉ giữ một giá trị active để tránh hai giá trị mâu thuẫn
    "phuong_phap_ho_tro",  # quan hệ này chỉ giữ một giá trị active để tránh hai giá trị mâu thuẫn
}

# Một số relation diễn tả trạng thái nên không được coi là "fact lâu dài".
_EPHEMERAL_RELATIONS = {"cam_xuc_hien_tai"}  # các quan hệ trạng thái ngắn hạn, không xem là dữ kiện bền vững

_TOKEN_RE = re.compile(r"[0-9A-Za-zÀ-ỹĐđ_]+", re.UNICODE)  # mẫu dùng để tách từ trong câu hỏi và nội dung graph


def _now_iso() -> str:  # lấy thời điểm hiện tại theo UTC
    return datetime.now(timezone.utc).isoformat()  # trả kết quả cho hàm gọi


def _parse_iso(value: str | None) -> datetime | None:  # đổi chuỗi thời gian thành datetime; sai định dạng thì trả None
    if not value:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
        return None  # trả giá trị an toàn khi không đủ dữ liệu/điều kiện
    try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))  # trả thời gian đã chuyển từ chuỗi ISO
    except Exception:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
        return None  # trả giá trị an toàn khi không đủ dữ liệu/điều kiện


def _days_since(value: str | None) -> float:  # tính số ngày từ lần cập nhật đến hiện tại
    dt = _parse_iso(value)  # lưu thời gian sau khi phân tích
    if dt is None:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
        return 0.0  # trả giá trị an toàn khi không đủ dữ liệu/điều kiện
    return max(0.0, (datetime.now(timezone.utc) - dt).total_seconds() / 86400.0)  # trả số ngày từ mốc đã lưu đến hiện tại


def _canonical_text(value: Any) -> str:  # làm sạch văn bản và giới hạn tối đa 500 ký tự
    text = re.sub(r"\s+", " ", str(value or "")).strip()  # gộp khoảng trắng thừa và bỏ khoảng trắng hai đầu
    return text[:500]  # cắt tối đa 500 ký tự để dữ liệu không quá dài


def _norm_tokens(text: str) -> set[str]:  # tách câu thành tập từ thường để tìm nội dung liên quan
    return {  # trả kết quả cho hàm gọi
        token.lower()  # đưa từ về chữ thường để so khớp không phân biệt hoa/thường
        for token in _TOKEN_RE.findall(str(text or "").lower())  # duyệt lần lượt từng phần tử
        if len(token) > 1  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
    }


def _hash_id(*parts: str) -> str:  # tạo ID ổn định từ các thành phần đầu vào
    raw = "||".join(_canonical_text(part).lower() for part in parts)  # ghép các thành phần đã làm sạch thành một chuỗi
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]  # trả mã hash rút gọn làm định danh


def _user_key(client_id: str | None) -> str:  # tạo khóa hash riêng cho mỗi tài khoản
    raw = (client_id or "local-demo").strip() or "local-demo"  # dùng client_id; thiếu thì lấy khóa demo mặc định
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]  # trả mã hash rút gọn làm định danh


def _normalize_relation(relation: str) -> str:  # đưa nhiều cách gọi về một tên quan hệ thống nhất
    raw = re.sub(r"\s+", " ", str(relation or "").strip().lower())  # chuẩn hóa chuỗi bằng biểu thức chính quy
    return _RELATION_ALIASES.get(raw, re.sub(r"[^a-z0-9_]+", "_", raw)[:80] or "lien_quan")  # trả mã quan hệ chuẩn; không khớp thì tự tạo tên chuẩn hóa


def _decay_rate(relation: str) -> float:  # lấy tốc độ decay theo loại quan hệ
    return float(_DECAY_RATES.get(_normalize_relation(relation), _DECAY_RATES["mac_dinh"]))  # trả tốc độ decay tương ứng hoặc dùng mức mặc định


def _effective_weight(edge: dict[str, Any], now: datetime | None = None) -> float:  # tính trọng số còn lại sau khi giảm theo thời gian | Lý do: dùng decay để thông tin cũ yếu dần, không giữ mọi dữ kiện mạnh như nhau mãi mãi
    now = now or datetime.now(timezone.utc)  # lấy thời gian UTC để thống nhất mốc thời gian
    updated = _parse_iso(edge.get("last_seen")) or now  # lấy lần cập nhật gần nhất
    days = max(0.0, (now - updated).total_seconds() / 86400.0)  # đổi thời gian từ giây sang số ngày đã trôi qua
    base = max(0.0, min(1.0, float(edge.get("weight", 0.0) or 0.0)))  # giới hạn giá trị để tránh vượt phạm vi hợp lệ
    return base * math.exp(-_decay_rate(str(edge.get("relation", ""))) * days)  # trả trọng số đã giảm theo thời gian


def _effective_confidence(edge: dict[str, Any]) -> float:  # đọc confidence và giới hạn trong khoảng 0–1
    try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
        return max(0.0, min(1.0, float(edge.get("confidence", 0.0) or 0.0)))  # ép confidence về khoảng 0–1
    except Exception:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
        return 0.0  # trả giá trị an toàn khi không đủ dữ liệu/điều kiện


def _safe_graph_template() -> dict[str, Any]:  # tạo graph rỗng đúng cấu trúc mặc định
    return {  # trả kết quả cho hàm gọi
        "schema_version": _SCHEMA_VERSION,  # phiên bản cấu trúc graph
        "updated_at": _now_iso(),  # thời điểm cập nhật graph
        "nodes": {},  # bảng node/thực thể
        "edges": {},  # bảng edge/quan hệ
        "events": [],  # nhật ký hoạt động
    }


class HeThongTriThucDong:  # lớp quản lý graph cá nhân của từng tài khoản
    """Kho tri thức cá nhân dạng graph, nhẹ và không phụ thuộc graph DB."""

    def __init__(  # khởi tạo thư mục, model, giới hạn và khóa/cache của graph
        self,  # đối tượng hiện tại của lớp
        data_dir: Path,  # thư mục lưu graph local
        llm: GraphLLM | None = None,  # hàm AI dùng để trích observation; có thể không bật
        *,  # các tham số sau phải truyền bằng tên, tránh nhầm vị trí
        max_nodes: int = _DEFAULT_MAX_NODES,  # giới hạn số node tối đa được lưu
        max_edges: int = _DEFAULT_MAX_EDGES,  # giới hạn số quan hệ tối đa được lưu
        max_events: int = _DEFAULT_MAX_EVENTS,  # giới hạn số sự kiện lịch sử được giữ
    ) -> None:  # mở khối xử lý tiếp theo
        self.data_dir = Path(data_dir)  # lưu data_dir vào đối tượng để các hàm khác sử dụng
        self.graph_dir = self.data_dir / "tri_thuc_dong"  # lưu graph_dir vào đối tượng để các hàm khác sử dụng
        self.graph_dir.mkdir(parents=True, exist_ok=True)  # tạo thư mục lưu graph, nếu có rồi thì không báo lỗi
        self.llm = llm  # lưu llm vào đối tượng để các hàm khác sử dụng
        self.max_nodes = max(40, int(max_nodes))  # giới hạn giá trị để tránh vượt phạm vi hợp lệ
        self.max_edges = max(60, int(max_edges))  # giới hạn giá trị để tránh vượt phạm vi hợp lệ
        self.max_events = max(30, int(max_events))  # giới hạn giá trị để tránh vượt phạm vi hợp lệ
        self._lock = threading.RLock()  # tạo khóa tái nhập bảo vệ dữ liệu graph khi truy cập đồng thời
        self._cache: dict[str, dict[str, Any]] = {}  # cache graph trong RAM để giảm số lần đọc file
        self._restore_tasks: dict[str, asyncio.Task[Any]] = {}  # lưu tác vụ khôi phục cloud đang chạy theo từng tài khoản

    def _path(self, user_key: str) -> Path:  # tạo đường dẫn file JSON riêng cho tài khoản
        return self.graph_dir / f"{user_key}.json"  # trả đường dẫn file graph của tài khoản

    def _load_local_locked(self, user_key: str) -> dict[str, Any]:  # đọc graph từ cache hoặc JSON local | Lý do: ưu tiên cache để giảm đọc ổ đĩa, không gọi cloud trực tiếp trên request chính
        cached = self._cache.get(user_key)  # lấy graph từ cache
        if isinstance(cached, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            return cached  # trả kết quả cho hàm gọi
        path = self._path(user_key)  # lưu đường dẫn file graph
        try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
            data = json.loads(path.read_text(encoding="utf-8"))  # chuyển chuỗi JSON thành dữ liệu Python
            if not isinstance(data, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                raise ValueError("graph root is not an object")  # báo lỗi để chuyển sang phần xử lý ngoại lệ
        except Exception:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
            data = _safe_graph_template()  # file lỗi hoặc chưa có thì bắt đầu bằng graph rỗng
        data.setdefault("schema_version", _SCHEMA_VERSION)  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        data.setdefault("updated_at", _now_iso())  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        data.setdefault("nodes", {})  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        data.setdefault("edges", {})  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        data.setdefault("events", [])  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        if not isinstance(data["nodes"], dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            data["nodes"] = {}  # lưu kết quả trung gian cho bước xử lý tiếp theo
        if not isinstance(data["edges"], dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            data["edges"] = {}  # lưu kết quả trung gian cho bước xử lý tiếp theo
        if not isinstance(data["events"], list):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            data["events"] = []  # lưu kết quả trung gian cho bước xử lý tiếp theo
        self._cache[user_key] = data  # lưu graph vào cache để lần sau đọc nhanh hơn
        return data  # trả kết quả cho hàm gọi

    def _save_local_locked(self, user_key: str, graph: dict[str, Any]) -> None:  # lưu JSON qua file tạm rồi thay file chính | Lý do: giảm nguy cơ file chính bị ghi dở nếu tiến trình gặp lỗi
        graph["updated_at"] = _now_iso()  # cập nhật thời điểm lưu mới nhất
        path = self._path(user_key)  # lưu đường dẫn file graph
        tmp = path.with_suffix(".tmp")  # tạo tên file tạm trước khi thay file chính
        tmp.write_text(json.dumps(graph, ensure_ascii=False, indent=2), encoding="utf-8")  # chuyển graph thành chuỗi JSON để lưu
        tmp.replace(path)  # thay file chính bằng file tạm đã ghi xong

    def _cloud_key(self, user_key: str) -> str:  # tạo tên khóa graph dùng khi đồng bộ cloud
        return f"knowledge_graph:{user_key}"  # trả kết quả cho hàm gọi

    def _schedule_cloud_restore(self, user_key: str) -> None:  # lên lịch khôi phục cloud bằng tác vụ nền | Lý do: không bắt người dùng chờ tải dữ liệu cloud trong request
        if user_key in self._restore_tasks:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            task = self._restore_tasks[user_key]  # giữ tham chiếu tới tác vụ nền
            if not task.done():  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                return  # kết thúc hàm tại đây
        try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
            task = asyncio.create_task(self._restore_from_cloud(user_key))  # chạy việc này ở background, không chặn luồng chính
            self._restore_tasks[user_key] = task  # lưu _restore_tasks[user_key] vào đối tượng để các hàm khác sử dụng
        except RuntimeError:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
            # Không có event loop; local-only là đủ cho môi trường sync/test.
            pass  # không xử lý thêm ở nhánh dự phòng này

    async def _restore_from_cloud(self, user_key: str) -> None:  # tải graph cloud về nếu local chưa có dữ liệu đáng kể
        try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
            restored = await asyncio.to_thread(cloud_sync.pull_json, self._cloud_key(user_key))  # đưa thao tác I/O đồng bộ sang thread riêng để tránh chặn event loop
            if not isinstance(restored, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                return  # kết thúc hàm tại đây
            with self._lock:  # khóa vùng cập nhật graph để tránh hai luồng ghi đè nhau
                local = self._load_local_locked(user_key)  # lấy graph local đã nạp hoặc cache
                # Chỉ restore khi local chưa có graph đáng kể.
                if local.get("nodes") or local.get("edges"):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                    return  # kết thúc hàm tại đây
                local.clear()  # xóa nội dung hiện tại trước khi nạp dữ liệu mới
                local.update(copy.deepcopy(restored))  # chép dữ liệu cloud vào graph local bằng bản sao độc lập
                local.setdefault("schema_version", _SCHEMA_VERSION)  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
                local.setdefault("nodes", {})  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
                local.setdefault("edges", {})  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
                local.setdefault("events", [])  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
                self._save_local_locked(user_key, local)  # ghi graph mới xuống file local
                logger.info("[KG][RESTORE_OK] user=%s", user_key)  # ghi log để theo dõi kết quả hoặc lỗi
        except Exception:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
            logger.warning("[KG][RESTORE_FAILED] user=%s", user_key, exc_info=True)  # ghi log để theo dõi kết quả hoặc lỗi

    async def _sync_cloud(self, user_key: str, graph: dict[str, Any]) -> None:  # đẩy bản sao graph lên cloud bằng tác vụ nền
        try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
            snapshot = copy.deepcopy(graph)  # tạo bản sao sâu để tránh sửa nhầm dữ liệu đang dùng
            await asyncio.to_thread(cloud_sync.push_json, self._cloud_key(user_key), snapshot)  # đưa thao tác I/O đồng bộ sang thread riêng để tránh chặn event loop
            logger.info("[KG][CLOUD_SYNC_OK] user=%s", user_key)  # ghi log để theo dõi kết quả hoặc lỗi
        except Exception:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
            logger.warning("[KG][CLOUD_SYNC_FAILED] user=%s", user_key, exc_info=True)  # ghi log để theo dõi kết quả hoặc lỗi

    def _ensure_node_locked(  # tạo node mới hoặc cập nhật node đã có | Lý do: ID hash giúp cùng một thực thể không bị tạo trùng liên tục
        self,  # đối tượng hiện tại của lớp
        graph: dict[str, Any],  # graph của tài khoản đang cập nhật
        *,  # các tham số sau phải truyền bằng tên, tránh nhầm vị trí
        node_type: str,  # phân loại node, ví dụ student hoặc goal
        value: str,  # nội dung của thực thể cần lưu
        confidence: float,  # độ tin cậy của observation
    ) -> str:  # mở khối xử lý tiếp theo
        value = _canonical_text(value)  # nội dung thực thể
        node_type = _canonical_text(node_type).lower() or "entity"  # chuẩn hóa loại node
        node_id = _hash_id(node_type, value)  # tạo mã duy nhất cho node
        now = _now_iso()  # lưu mốc thời gian hiện tại
        nodes = graph.setdefault("nodes", {})  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        node = nodes.get(node_id)  # lưu node đang xử lý
        if not isinstance(node, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            node = {  # lưu node đang xử lý
                "id": node_id,  # mã định danh
                "type": node_type,  # loại node
                "value": value,  # nội dung thực thể
                "confidence": max(0.0, min(1.0, confidence)),  # lưu độ tin cậy hợp lệ của node
                "first_seen": now,  # thời điểm ghi nhận lần đầu
                "last_seen": now,  # thời điểm ghi nhận gần nhất
                "evidence_count": 0,  # số bằng chứng đã ghi nhận
                "status": "active",  # trạng thái của node/edge
            }
            nodes[node_id] = node  # bảng node/thực thể
        else:  # xử lý trường hợp còn lại
            node["last_seen"] = now  # lưu node đang xử lý
            node["confidence"] = max(  # giữ mức tin cậy cao hơn giữa dữ liệu cũ và quan sát mới
                float(node.get("confidence", 0.0) or 0.0),  # lấy độ tin cậy đã lưu trước đó
                max(0.0, min(1.0, confidence)),  # lấy confidence mới sau khi giới hạn 0–1
            )
            node["status"] = "active"  # lưu node đang xử lý
        return node_id  # trả kết quả cho hàm gọi

    def _apply_contradiction_locked(self, graph: dict[str, Any], new_edge: dict[str, Any]) -> None:  # đánh dấu quan hệ cũ bị thay thế nếu quan hệ mới đủ tin cậy | Lý do: chỉ áp dụng cho nhóm slot như tên/sở thích/mục tiêu, không áp lên mọi quan hệ
        relation = str(new_edge.get("relation", ""))  # chuẩn hóa tên quan hệ
        if relation not in _SLOT_RELATIONS:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            return  # kết thúc hàm tại đây
        for edge_id, edge in graph.get("edges", {}).items():  # duyệt lần lượt từng phần tử
            if edge_id == new_edge.get("id") or not isinstance(edge, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                continue  # bỏ qua mục này và xét mục tiếp theo
            if edge.get("source") != new_edge.get("source"):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                continue  # bỏ qua mục này và xét mục tiếp theo
            if edge.get("relation") != relation:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                continue  # bỏ qua mục này và xét mục tiếp theo
            if edge.get("target") == new_edge.get("target"):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                continue  # bỏ qua mục này và xét mục tiếp theo
            current_conf = _effective_confidence(new_edge)  # lưu kết quả trung gian cho bước xử lý tiếp theo
            old_conf = _effective_confidence(edge)  # lưu kết quả trung gian cho bước xử lý tiếp theo
            if current_conf >= old_conf * 0.85:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                edge["status"] = "superseded"  # đánh dấu quan hệ cũ đã bị thông tin mới thay thế
                edge["superseded_at"] = _now_iso()  # ghi thời điểm quan hệ cũ bị thay thế
                edge["superseded_by"] = new_edge.get("id")  # ghi ID quan hệ mới thay thế nó

    def _add_observation_locked(  # lưu observation thành node và edge, cập nhật bằng chứng | Lý do: dùng triplet chủ thể–quan hệ–đối tượng để truy vấn rõ ràng, không lưu cả câu chat thành một khối khó tìm
        self,  # đối tượng hiện tại của lớp
        graph: dict[str, Any],  # graph của tài khoản đang cập nhật
        *,  # các tham số sau phải truyền bằng tên, tránh nhầm vị trí
        subject_type: str,  # loại của node chủ thể
        subject: str,  # nội dung node chủ thể, thường là người dùng
        relation: str,  # quan hệ nối chủ thể với đối tượng
        object_type: str,  # loại của node đối tượng
        object_value: str,  # giá trị/nội dung của node đích
        confidence: float,  # độ tin cậy của observation
        weight: float,  # mức quan trọng ban đầu của quan hệ
        evidence: str,  # câu/bằng chứng làm căn cứ cho observation
        source: str = "conversation",  # ghi nhận observation đến từ hội thoại hay nguồn nào
    ) -> bool:  # mở khối xử lý tiếp theo
        subject = _canonical_text(subject) or "Người dùng"  # làm sạch tên chủ thể, mặc định là Người dùng
        object_value = _canonical_text(object_value)  # làm sạch giá trị đối tượng
        if not object_value:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            return False  # trả giá trị an toàn khi không đủ dữ liệu/điều kiện

        relation = _normalize_relation(relation)  # chuẩn hóa tên quan hệ
        confidence = max(0.0, min(1.0, float(confidence or 0.0)))  # ép độ tin cậy về khoảng 0–1
        weight = max(0.05, min(1.0, float(weight or confidence or 0.5)))  # giữ trọng số trong khoảng 0.05–1

        source_id = self._ensure_node_locked(  # đảm bảo node chủ thể/đối tượng tồn tại trước khi tạo edge
            graph,  # thực hiện bước xử lý của đoạn này
            node_type=subject_type or "student",  # chuẩn hóa loại node
            value=subject,  # nội dung thực thể
            confidence=confidence,  # giới hạn độ tin cậy trong khoảng 0–1
        )
        target_id = self._ensure_node_locked(  # đảm bảo node chủ thể/đối tượng tồn tại trước khi tạo edge
            graph,  # thực hiện bước xử lý của đoạn này
            node_type=object_type or "entity",  # chuẩn hóa loại node
            value=object_value,  # nội dung thực thể
            confidence=confidence,  # giới hạn độ tin cậy trong khoảng 0–1
        )

        edge_id = _hash_id(source_id, relation, target_id)  # tạo mã duy nhất cho quan hệ
        now = _now_iso()  # lưu mốc thời gian hiện tại
        edges = graph.setdefault("edges", {})  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        old = edges.get(edge_id)  # lấy quan hệ đã tồn tại nếu có
        if not isinstance(old, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            old = {  # lấy quan hệ đã tồn tại nếu có
                "id": edge_id,  # mã định danh
                "source": source_id,  # node nguồn hoặc nguồn tạo dữ liệu
                "relation": relation,  # loại quan hệ
                "target": target_id,  # node đích
                "weight": weight,  # trọng số ban đầu
                "confidence": confidence,  # độ tin cậy
                "evidence_count": 0,  # số bằng chứng đã ghi nhận
                "first_seen": now,  # thời điểm ghi nhận lần đầu
                "last_seen": now,  # thời điểm ghi nhận gần nhất
                "status": "active",  # trạng thái của node/edge
                "source_type": source,  # nguồn tạo quan hệ
                "evidence": [],  # danh sách bằng chứng
            }
            edges[edge_id] = old  # bảng edge/quan hệ
        else:  # xử lý trường hợp còn lại
            old["weight"] = max(  # cập nhật trọng số dựa trên giá trị đã decay và observation mới
                _effective_weight(old),  # thực hiện bước xử lý của đoạn này
                min(1.0, _effective_weight(old) * 0.85 + weight * 0.25),  # giới hạn giá trị để tránh vượt phạm vi hợp lệ
            )
            old["confidence"] = min(  # cập nhật độ tin cậy nhưng không cho vượt quá 1
                1.0,  # thực hiện bước xử lý của đoạn này
                max(_effective_confidence(old), confidence) * 0.8 + confidence * 0.2,  # giới hạn giá trị để tránh vượt phạm vi hợp lệ
            )
            old["last_seen"] = now  # lấy quan hệ đã tồn tại nếu có
            old["status"] = "active"  # lấy quan hệ đã tồn tại nếu có

        old["evidence_count"] = int(old.get("evidence_count", 0) or 0) + 1  # tăng số lần có bằng chứng cho quan hệ
        ev_list = old.setdefault("evidence", [])  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        ev_list.append({"at": now, "text": evidence[:800], "source": source})  # thêm bản ghi mới vào danh sách
        old["evidence"] = ev_list[-6:]  # chỉ giữ 6 bằng chứng gần nhất để graph không phình to
        self._apply_contradiction_locked(graph, old)  # kiểm tra edge mới có thay thế thông tin cũ hay không

        # Node evidence cũng tăng nhẹ theo edge evidence.
        for node_id in (source_id, target_id):  # duyệt lần lượt từng phần tử
            node = graph["nodes"].get(node_id)  # lưu node đang xử lý
            if isinstance(node, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                node["evidence_count"] = int(node.get("evidence_count", 0) or 0) + 1  # lưu node đang xử lý
                node["last_seen"] = now  # lưu node đang xử lý

        return True  # trả kết quả cho hàm gọi

    def _prune_locked(self, graph: dict[str, Any]) -> None:  # giảm trọng số cũ và giới hạn số node/edge/event | Lý do: giữ graph gọn, không để dữ liệu tăng vô hạn
        now = datetime.now(timezone.utc)  # lấy thời gian UTC để thống nhất mốc thời gian
        edges = graph.setdefault("edges", {})  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        nodes = graph.setdefault("nodes", {})  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
        events = graph.setdefault("events", [])  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu

        for edge in edges.values():  # duyệt lần lượt từng phần tử
            if not isinstance(edge, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                continue  # bỏ qua mục này và xét mục tiếp theo
            effective = _effective_weight(edge, now)  # lưu trọng số sau decay
            edge["effective_weight"] = round(effective, 5)  # lưu edge đang xử lý
            if effective < 0.08 and edge.get("status") == "active":  # kiểm tra trạng thái trước khi dùng dữ liệu
                edge["status"] = "weak"  # lưu edge đang xử lý

        active_edges = [  # danh sách edge được đưa đi xếp hạng
            (eid, edge)  # mở cấu trúc danh sách/đối tượng dữ liệu
            for eid, edge in edges.items()  # duyệt lần lượt từng phần tử
            if isinstance(edge, dict)  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
        ]
        active_edges.sort(  # sắp xếp theo mức độ ưu tiên trước khi chọn dữ liệu
            key=lambda item: (  # lấy khóa hash đại diện cho tài khoản
                1 if item[1].get("status") == "active" else 0,  # thực hiện bước xử lý của đoạn này
                _effective_weight(item[1], now),  # thực hiện bước xử lý của đoạn này
                int(item[1].get("evidence_count", 0) or 0),  # thực hiện bước xử lý của đoạn này
            ),
            reverse=True,  # lưu kết quả trung gian cho bước xử lý tiếp theo
        )
        if len(active_edges) > self.max_edges:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            keep = {eid for eid, _ in active_edges[: self.max_edges]}  # tập ID cần giữ lại sau khi dọn graph
            for eid in list(edges):  # duyệt lần lượt từng phần tử
                if eid not in keep:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                    edges.pop(eid, None)  # loại bỏ mục không còn nằm trong giới hạn cần giữ

        referenced = set()  # tập node đang được edge tham chiếu
        for edge in edges.values():  # duyệt lần lượt từng phần tử
            if isinstance(edge, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                referenced.add(edge.get("source"))  # thực hiện bước xử lý của đoạn này
                referenced.add(edge.get("target"))  # thực hiện bước xử lý của đoạn này
        referenced.discard(None)  # thực hiện bước xử lý của đoạn này

        node_items = list(nodes.items())  # danh sách node để sắp xếp và giới hạn
        node_items.sort(  # sắp xếp theo mức độ ưu tiên trước khi chọn dữ liệu
            key=lambda item: (  # lấy khóa hash đại diện cho tài khoản
                1 if item[0] in referenced else 0,  # thực hiện bước xử lý của đoạn này
                int(item[1].get("evidence_count", 0) or 0) if isinstance(item[1], dict) else 0,  # kiểm tra đúng kiểu dữ liệu trước khi xử lý
                _days_since(item[1].get("last_seen")) * -1 if isinstance(item[1], dict) else 0,  # kiểm tra đúng kiểu dữ liệu trước khi xử lý
            ),
            reverse=True,  # lưu kết quả trung gian cho bước xử lý tiếp theo
        )
        if len(node_items) > self.max_nodes:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            keep = {nid for nid, _ in node_items[: self.max_nodes]}  # tập ID cần giữ lại sau khi dọn graph
            for nid in list(nodes):  # duyệt lần lượt từng phần tử
                if nid not in keep:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                    nodes.pop(nid, None)  # loại bỏ mục không còn nằm trong giới hạn cần giữ

        if len(events) > self.max_events:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            graph["events"] = events[-self.max_events :]  # lấy graph đang xử lý

    def apply_observations(  # kiểm tra rồi lưu tối đa 8 observation cho đúng tài khoản | Lý do: giới hạn số mục mỗi lượt để tránh ghi quá nhiều dữ kiện chưa chắc chắn
        self,  # đối tượng hiện tại của lớp
        client_id: str | None,  # mã tài khoản dùng để tách dữ liệu từng người
        observations: list[dict[str, Any]],  # danh sách observation đã được model trích xuất
        *,  # các tham số sau phải truyền bằng tên, tránh nhầm vị trí
        evidence_text: str = "",  # lưu kết quả trung gian cho bước xử lý tiếp theo
        source: str = "conversation",  # ghi nhận observation đến từ hội thoại hay nguồn nào
    ) -> int:  # mở khối xử lý tiếp theo
        key = _user_key(client_id)  # lấy khóa hash đại diện cho tài khoản
        if not client_id:  # kiểm tra đã có tài khoản để tách dữ liệu riêng chưa
            return 0  # trả giá trị an toàn khi không đủ dữ liệu/điều kiện
        changed = 0  # đếm số observation được ghi thành công
        with self._lock:  # khóa vùng cập nhật graph để tránh hai luồng ghi đè nhau
            graph = self._load_local_locked(key)  # lấy graph local đã nạp hoặc cache
            for item in observations[:8]:  # chỉ duyệt tối đa 8 observation trong một lượt
                if not isinstance(item, dict):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                    continue  # bỏ qua mục này và xét mục tiếp theo
                # Không cho phép extractor tự ghi diagnosis.
                if str(item.get("kind", "")).lower() in {"diagnosis", "medical_diagnosis", "chandoan"}:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                    continue  # bỏ qua mục này và xét mục tiếp theo
                relation = _normalize_relation(str(item.get("relation", "")))  # chuẩn hóa tên quan hệ
                if not relation or not item.get("object"):  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                    continue  # bỏ qua mục này và xét mục tiếp theo
                if self._add_observation_locked(  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                    graph,  # thực hiện bước xử lý của đoạn này
                    subject_type=str(item.get("subject_type", "student")),  # lưu kết quả trung gian cho bước xử lý tiếp theo
                    subject=str(item.get("subject", "Người dùng")),  # làm sạch tên chủ thể, mặc định là Người dùng
                    relation=relation,  # chuẩn hóa tên quan hệ
                    object_type=str(item.get("object_type", "entity")),  # lưu kết quả trung gian cho bước xử lý tiếp theo
                    object_value=str(item.get("object", "")),  # làm sạch giá trị đối tượng
                    confidence=float(item.get("confidence", 0.5) or 0.5),  # giới hạn độ tin cậy trong khoảng 0–1
                    weight=float(item.get("weight", item.get("confidence", 0.5)) or 0.5),  # giới hạn trọng số trong khoảng hợp lệ
                    evidence=evidence_text or str(item.get("evidence", "")),  # danh sách bằng chứng
                    source=source,  # node nguồn hoặc nguồn tạo dữ liệu
                ):  # mở khối xử lý tiếp theo
                    changed += 1  # lưu kết quả trung gian cho bước xử lý tiếp theo

            graph.setdefault("events", []).append(  # lấy trường hiện có hoặc tạo giá trị mặc định nếu thiếu
                {  # mở cấu trúc danh sách/đối tượng dữ liệu
                    "at": _now_iso(),  # thời điểm sự kiện
                    "type": "observation_batch",  # loại node
                    "count": changed,  # số observation trong lượt
                    "source": source,  # node nguồn hoặc nguồn tạo dữ liệu
                }
            )
            self._prune_locked(graph)  # dọn graph để không vượt quá giới hạn cấu hình
            self._save_local_locked(key, graph)  # ghi graph mới xuống file local

        if changed:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
            try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
                task = asyncio.create_task(self._sync_cloud(key, copy.deepcopy(graph)))  # chạy việc này ở background, không chặn luồng chính
                _ = task  # lưu kết quả trung gian cho bước xử lý tiếp theo
            except RuntimeError:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
                pass  # không xử lý thêm ở nhánh dự phòng này
        return changed  # trả kết quả cho hàm gọi

    def get_context(self, client_id: str | None, question: str, limit: int = _CONTEXT_LIMIT) -> dict[str, Any]:  # chọn một vùng graph nhỏ phù hợp câu hỏi | Lý do: chỉ đưa vài quan hệ liên quan vào prompt, không nhồi toàn bộ graph làm tốn token
        """Lấy vùng graph gần câu hỏi. Chỉ local I/O + lexical scoring."""
        if not client_id:  # kiểm tra đã có tài khoản để tách dữ liệu riêng chưa
            return {"nodes": [], "edges": [], "summary": ""}  # trả kết quả cho hàm gọi
        key = _user_key(client_id)  # lấy khóa hash đại diện cho tài khoản
        query_tokens = _norm_tokens(question)  # tách từ trong câu hỏi để so khớp

        with self._lock:  # khóa vùng cập nhật graph để tránh hai luồng ghi đè nhau
            path = self._path(key)  # lưu đường dẫn file graph
            graph_exists = path.exists() or key in self._cache  # lưu kết quả trung gian cho bước xử lý tiếp theo
            graph = self._load_local_locked(key)  # lấy graph local đã nạp hoặc cache
            if not graph_exists:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                # Restore cloud chạy nền; không block request chính.
                self._schedule_cloud_restore(key)  # lên lịch khôi phục cloud ở nền
            now = datetime.now(timezone.utc)  # lấy thời gian UTC để thống nhất mốc thời gian
            candidates: list[tuple[float, dict[str, Any]]] = []  # lưu kết quả trung gian cho bước xử lý tiếp theo
            for edge in graph.get("edges", {}).values():  # duyệt lần lượt từng phần tử
                if not isinstance(edge, dict) or edge.get("status") in {"superseded", "expired"}:  # kiểm tra trạng thái trước khi dùng dữ liệu
                    continue  # bỏ qua mục này và xét mục tiếp theo
                source_node = graph.get("nodes", {}).get(edge.get("source"), {})  # lưu kết quả trung gian cho bước xử lý tiếp theo
                target_node = graph.get("nodes", {}).get(edge.get("target"), {})  # lưu kết quả trung gian cho bước xử lý tiếp theo
                blob = " ".join(  # lưu kết quả trung gian cho bước xử lý tiếp theo
                    [  # mở cấu trúc danh sách/đối tượng dữ liệu
                        str(source_node.get("value", "")),  # thực hiện bước xử lý của đoạn này
                        str(edge.get("relation", "")),  # thực hiện bước xử lý của đoạn này
                        str(target_node.get("value", "")),  # thực hiện bước xử lý của đoạn này
                    ]
                ).lower()  # thực hiện bước xử lý của đoạn này
                hit = len(query_tokens & _norm_tokens(blob))  # số từ trùng giữa câu hỏi và nội dung graph
                relation_bonus = 0.12 if edge.get("relation") in {"ap_luc", "cam_xuc_hien_tai", "muc_tieu"} else 0.0  # điểm cộng cho nhóm quan hệ ưu tiên
                score = hit * 1.0 + _effective_weight(edge, now) * 0.55 + _effective_confidence(edge) * 0.25 + relation_bonus  # điểm phù hợp của quan hệ với câu hỏi
                if hit or score >= 0.38:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                    payload = {  # đóng gói dữ liệu của một quan hệ
                        "source": source_node.get("value", "Người dùng"),  # node nguồn hoặc nguồn tạo dữ liệu
                        "relation": edge.get("relation"),  # loại quan hệ
                        "target": target_node.get("value", ""),  # node đích
                        "weight": round(float(edge.get("weight", 0.0) or 0.0), 4),  # trọng số ban đầu
                        "effective_weight": round(_effective_weight(edge, now), 4),  # trọng số sau decay
                        "confidence": round(_effective_confidence(edge), 4),  # độ tin cậy
                        "evidence_count": int(edge.get("evidence_count", 0) or 0),  # số bằng chứng đã ghi nhận
                        "last_seen": edge.get("last_seen"),  # thời điểm ghi nhận gần nhất
                        "status": edge.get("status", "active"),  # trạng thái của node/edge
                    }
                    candidates.append((score, payload))  # thêm bản ghi mới vào danh sách

            candidates.sort(key=lambda item: item[0], reverse=True)  # sắp xếp theo mức độ ưu tiên trước khi chọn dữ liệu
            selected = [item[1] for item in candidates[: max(1, int(limit))]]  # giới hạn giá trị để tránh vượt phạm vi hợp lệ
            node_values = []  # danh sách tên node được lấy ra
            seen_nodes = set()  # tập node đã thêm để tránh lặp
            for edge in selected:  # duyệt lần lượt từng phần tử
                for value in (edge.get("source"), edge.get("target")):  # duyệt lần lượt từng phần tử
                    if value and value not in seen_nodes:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                        seen_nodes.add(value)  # thực hiện bước xử lý của đoạn này
                        node_values.append(value)  # thêm bản ghi mới vào danh sách

            if not selected:  # kiểm tra điều kiện trước khi thực hiện bước tiếp theo
                # Nếu câu hỏi không match cạnh nào, vẫn cho phép lấy vài mục tiêu
                # bền vững theo confidence để model có context tối thiểu.
                fallback_edges = [  # các edge dự phòng khi không tìm thấy kết quả phù hợp
                    edge for edge in graph.get("edges", {}).values()  # thực hiện bước xử lý của đoạn này
                    if isinstance(edge, dict) and edge.get("status") == "active"  # kiểm tra trạng thái trước khi dùng dữ liệu
                    and edge.get("relation") not in _EPHEMERAL_RELATIONS  # thực hiện bước xử lý của đoạn này
                ]
                fallback_edges.sort(  # sắp xếp theo mức độ ưu tiên trước khi chọn dữ liệu
                    key=lambda e: (_effective_weight(e, now), _effective_confidence(e)),  # lấy khóa hash đại diện cho tài khoản
                    reverse=True,  # lưu kết quả trung gian cho bước xử lý tiếp theo
                )
                selected = []  # các quan hệ được chọn để trả về
                for edge in fallback_edges[: min(4, int(limit))]:  # duyệt lần lượt từng phần tử
                    src = graph.get("nodes", {}).get(edge.get("source"), {}).get("value", "Người dùng")  # lưu kết quả trung gian cho bước xử lý tiếp theo
                    tgt = graph.get("nodes", {}).get(edge.get("target"), {}).get("value", "")  # lưu kết quả trung gian cho bước xử lý tiếp theo
                    selected.append({  # thêm bản ghi mới vào danh sách
                        "source": src,  # node nguồn hoặc nguồn tạo dữ liệu
                        "relation": edge.get("relation"),  # loại quan hệ
                        "target": tgt,  # node đích
                        "weight": round(float(edge.get("weight", 0.0) or 0.0), 4),  # trọng số ban đầu
                        "effective_weight": round(_effective_weight(edge, now), 4),  # trọng số sau decay
                        "confidence": round(_effective_confidence(edge), 4),  # độ tin cậy
                        "evidence_count": int(edge.get("evidence_count", 0) or 0),  # số bằng chứng đã ghi nhận
                        "last_seen": edge.get("last_seen"),  # thời điểm ghi nhận gần nhất
                        "status": edge.get("status", "active"),  # trạng thái của node/edge
                    })  # thực hiện bước xử lý của đoạn này

            summary_parts = [  # các câu tóm tắt quan hệ đã chọn
                f"{item['source']} --[{item['relation']}]--> {item['target']} "  # thực hiện bước xử lý của đoạn này
                f"(tin cậy {item['confidence']}, trọng số hiện tại {item['effective_weight']}, "  # thực hiện bước xử lý của đoạn này
                f"{item['evidence_count']} bằng chứng)"  # thực hiện bước xử lý của đoạn này
                for item in selected  # duyệt lần lượt từng phần tử
            ]
            return {  # trả kết quả cho hàm gọi
                "nodes": node_values[:12],  # bảng node/thực thể
                "edges": selected,  # bảng edge/quan hệ
                "summary": "\n".join(summary_parts)[:5000],  # tên trường summary
            }

    def snapshot(self, client_id: str | None) -> dict[str, Any]:  # trả bản sao graph để xem mà không sửa dữ liệu đang lưu
        if not client_id:  # kiểm tra đã có tài khoản để tách dữ liệu riêng chưa
            return _safe_graph_template()  # trả kết quả cho hàm gọi
        key = _user_key(client_id)  # lấy khóa hash đại diện cho tài khoản
        with self._lock:  # khóa vùng cập nhật graph để tránh hai luồng ghi đè nhau
            return copy.deepcopy(self._load_local_locked(key))  # trả kết quả cho hàm gọi

    def clear(self, client_id: str | None) -> bool:  # đưa graph của tài khoản về trạng thái rỗng
        if not client_id:  # kiểm tra đã có tài khoản để tách dữ liệu riêng chưa
            return False  # trả giá trị an toàn khi không đủ dữ liệu/điều kiện
        key = _user_key(client_id)  # lấy khóa hash đại diện cho tài khoản
        with self._lock:  # khóa vùng cập nhật graph để tránh hai luồng ghi đè nhau
            existed = key in self._cache or self._path(key).exists()  # đánh dấu graph đã tồn tại trước khi xóa
            self._cache[key] = _safe_graph_template()  # thay cache của tài khoản bằng graph rỗng
            try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
                self._save_local_locked(key, self._cache[key])  # ghi graph mới xuống file local
            except Exception:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
                logger.warning("[KG][CLEAR_FAILED] user=%s", key, exc_info=True)  # ghi log để theo dõi kết quả hoặc lỗi
            return existed  # trả kết quả cho hàm gọi

    async def learn_from_message(  # nhờ model trích observation từ hội thoại rồi lưu vào graph | Lý do: model chỉ trích dữ kiện được nói rõ, không lưu kết luận chẩn đoán
        self,  # đối tượng hiện tại của lớp
        client_id: str | None,  # mã tài khoản dùng để tách dữ liệu từng người
        message: str,  # tin nhắn cần phân tích để trích observation
        answer: str = "",  # lưu kết quả trung gian cho bước xử lý tiếp theo
    ) -> int:  # mở khối xử lý tiếp theo
        """Phân tích observation bằng model nhỏ trong background."""
        if not client_id or not self.llm or not message.strip():  # kiểm tra đã có tài khoản để tách dữ liệu riêng chưa
            return 0  # trả giá trị an toàn khi không đủ dữ liệu/điều kiện
        prompt = (  # hướng dẫn model chỉ trích observation có căn cứ
            "Trích xuất OBSERVATION cá nhân từ đoạn chat của một học sinh. "  # câu hướng dẫn yêu cầu model lấy dữ kiện cá nhân
            "Chỉ trích xuất điều người dùng thực sự nói hoặc được nhắc rất rõ; "  # không tự suy đoán khi người dùng chưa nói rõ
            "không chẩn đoán y khoa, không suy diễn bệnh/tính cách cố định, không bịa. "  # chặn việc tạo kết luận y khoa hoặc thông tin bịa đặt
            "Ưu tiên: tên, lớp, mục tiêu, sở thích, tác nhân gây áp lực, thói quen, "  # liệt kê các nhóm thông tin cần trích
            "mối quan hệ, cách người dùng thích được hỗ trợ, và cảm xúc hiện tại. "  # bổ sung nhóm quan hệ, hỗ trợ và cảm xúc
            "Chỉ trả JSON hợp lệ theo schema: "  # yêu cầu model trả đúng định dạng JSON
            "{\"observations\":[{"  # bắt đầu mẫu cấu trúc JSON đầu ra
            "\"subject_type\":\"student\",\"subject\":\"Người dùng\","  # khai báo chủ thể của observation
            "\"relation\":\"muc_tieu\",\"object_type\":\"goal\",\"object\":\"...\","  # ví dụ quan hệ và đối tượng
            "\"confidence\":0.0,\"weight\":0.0,\"kind\":\"observation\",\"evidence\":\"...\"}]}"  # các trường độ tin cậy, trọng số, loại và bằng chứng
            " Không trích xuất nếu câu không có dữ kiện cá nhân đủ rõ."  # bỏ qua nội dung không đủ căn cứ
        )
        user_text = f"TIN NHẮN HỌC SINH:\n{message[:2400]}\n\nPHẢN HỒI CỦA HÂN:\n{answer[:1800]}"  # ghép tin nhắn và phản hồi, đồng thời giới hạn độ dài đầu vào
        try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
            raw = await self.llm(prompt, user_text)  # gửi prompt và hội thoại cho model
            parsed = json.loads(str(raw or "{}"))  # chuyển kết quả JSON của model thành dữ liệu Python
            observations = parsed.get("observations", []) if isinstance(parsed, dict) else []  # lấy danh sách observation nếu JSON là từ điển
            if not isinstance(observations, list):  # kiểm tra kết quả có đúng dạng danh sách không
                observations = []  # dữ liệu không đúng dạng thì bỏ qua
        except Exception:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
            logger.warning("[KG][EXTRACT_FAILED] user=%s", _user_key(client_id), exc_info=True)  # ghi log lỗi trích xuất
            return 0  # không có observation hợp lệ để lưu

        return self.apply_observations(  # chuyển dữ liệu đã trích sang hàm kiểm tra và lưu
            client_id,  # tài khoản sở hữu graph
            observations,  # danh sách observation cần lưu
            evidence_text=message[:800],  # giữ một phần tin nhắn làm bằng chứng gốc
            source="conversation_llm",  # ghi nguồn là model trích từ hội thoại
        )

    def schedule_learning(self, client_id: str | None, message: str, answer: str = "") -> None:  # đưa việc học từ hội thoại vào background | Lý do: không chặn thời gian trả lời chính của AI
        if not client_id or not message.strip() or not self.llm:  # kiểm tra đã có tài khoản, tin nhắn và model chưa
            return  # không có đủ điều kiện thì dừng
        try:  # bắt lỗi để một dữ liệu sai không làm dừng cả hệ thống
            task = asyncio.create_task(self.learn_from_message(client_id, message, answer))  # chạy việc này ở background, không chặn luồng chính
            _ = task  # giữ tham chiếu tới tác vụ vừa tạo
        except RuntimeError:  # xử lý lỗi và chuyển về giá trị/nhánh an toàn
            logger.debug("[KG] Không tạo được background task vì event loop chưa sẵn sàng.")  # ghi log khi chưa có event loop


__all__ = ["HeThongTriThucDong"]  # chỉ định tên lớp được công khai khi import module