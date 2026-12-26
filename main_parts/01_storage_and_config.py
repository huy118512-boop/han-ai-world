def _supabase_diagnostic() -> dict[str, Any]:  # Khai báo hàm `_supabase_diagnostic` để xử lý chức năng `_supabase_diagnostic` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_supabase_diagnostic`.
    return cloud_sync.diagnostic()  # Trả `cloud_sync.diagnostic()` về cho nơi gọi hàm làm kết quả đầu ra trong `_supabase_diagnostic`.


def _supabase_configured() -> bool:  # Khai báo hàm `_supabase_configured` để xử lý chức năng `_supabase_configured` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_supabase_configured`.
    return cloud_sync.is_enabled()  # Trả `cloud_sync.is_enabled()` về cho nơi gọi hàm làm kết quả đầu ra trong `_supabase_configured`.



def _restore_local_snapshot_if_empty(  # Khai báo hàm `_restore_local_snapshot_if_empty` để xử lý chức năng `_restore_local_snapshot_if_empty` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_restore_local_snapshot_if_empty`.
    *,  # Dấu này phân tách tham số: các tham số phía sau phải được truyền bằng tên trong `_restore_local_snapshot_if_empty`.
    key_name: str,  # Tham số `key_name` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_restore_local_snapshot_if_empty`.
    local_file: Path,  # Tham số `local_file` nhận dữ liệu kiểu `Path` từ nơi gọi hàm trong `_restore_local_snapshot_if_empty`.
    container_key: str,  # Tham số `container_key` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_restore_local_snapshot_if_empty`.
) -> None:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `None` trong `_restore_local_snapshot_if_empty`.
    """Khôi phục local từ Supabase khi file tồn tại nhưng dữ liệu chính trống."""
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_restore_local_snapshot_if_empty`.
        if not local_file.exists():  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not local_file.exists()` trong `_restore_local_snapshot_if_empty`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_restore_local_snapshot_if_empty`.
        raw = json.loads(local_file.read_text(encoding="utf-8"))  # Đọc chuỗi JSON và chuyển thành dữ liệu Python, lưu vào `raw` trong `_restore_local_snapshot_if_empty`.
        if not isinstance(raw, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(raw, dict)` trong `_restore_local_snapshot_if_empty`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_restore_local_snapshot_if_empty`.
        current = raw.get(container_key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_restore_local_snapshot_if_empty`.
        if isinstance(current, dict) and current:  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(current, dict) and current` trong `_restore_local_snapshot_if_empty`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_restore_local_snapshot_if_empty`.
        restored = cloud_sync.pull_json(key_name)  # Gán giá trị `cloud_sync.pull_json(key_name)` vào biến `restored` để dùng ở các bước tiếp theo trong `_restore_local_snapshot_if_empty`.
        if not isinstance(restored, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(restored, dict)` trong `_restore_local_snapshot_if_empty`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_restore_local_snapshot_if_empty`.
        restored_container = restored.get(container_key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_restore_local_snapshot_if_empty`.
        if not isinstance(restored_container, dict) or not restored_container:  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(restored_container, dict) or not rest...` trong `_restore_local_snapshot_if_empty`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_restore_local_snapshot_if_empty`.
        local_file.parent.mkdir(parents=True, exist_ok=True)  # Gọi `local_file.parent.mkdir` để thực hiện chức năng tương ứng trong `_restore_local_snapshot_if_empty`.
        tmp = local_file.with_suffix(local_file.suffix + ".restore.tmp")  # Gán giá trị `local_file.with_suffix(local_file.suffix + "....` vào biến `tmp` để dùng ở các bước tiếp theo trong `_restore_local_snapshot_if_empty`.
        tmp.write_text(json.dumps(restored, ensure_ascii=False, indent=2), encoding="utf-8")  # Gọi `tmp.write_text` để thực hiện chức năng tương ứng trong `_restore_local_snapshot_if_empty`.
        tmp.replace(local_file)  # Gọi `tmp.replace` để thực hiện chức năng tương ứng trong `_restore_local_snapshot_if_empty`.
        logger.info("[SUPABASE][RESTORE_LOCAL] key=%s file=%s", key_name, local_file)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_restore_local_snapshot_if_empty`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_restore_local_snapshot_if_empty`.
        logger.warning('[SUPABASE][RESTORE_LOCAL_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.


def _seed_cloud_from_local_if_missing(  # Khai báo hàm `_seed_cloud_from_local_if_missing` để xử lý chức năng `_seed_cloud_from_local_if_missing` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_seed_cloud_from_local_if_missing`.
    *,  # Dấu này phân tách tham số: các tham số phía sau phải được truyền bằng tên trong `_seed_cloud_from_local_if_missing`.
    key_name: str,  # Tham số `key_name` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_seed_cloud_from_local_if_missing`.
    local_file: Path,  # Tham số `local_file` nhận dữ liệu kiểu `Path` từ nơi gọi hàm trong `_seed_cloud_from_local_if_missing`.
    container_key: str,  # Tham số `container_key` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_seed_cloud_from_local_if_missing`.
) -> None:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `None` trong `_seed_cloud_from_local_if_missing`.
    """Nếu local có dữ liệu mà cloud chưa có thì seed cloud một lần."""
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_seed_cloud_from_local_if_missing`.
        if not local_file.exists():  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not local_file.exists()` trong `_seed_cloud_from_local_if_missing`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_seed_cloud_from_local_if_missing`.
        raw = json.loads(local_file.read_text(encoding="utf-8"))  # Đọc chuỗi JSON và chuyển thành dữ liệu Python, lưu vào `raw` trong `_seed_cloud_from_local_if_missing`.
        if not isinstance(raw, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(raw, dict)` trong `_seed_cloud_from_local_if_missing`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_seed_cloud_from_local_if_missing`.
        local_container = raw.get(container_key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_seed_cloud_from_local_if_missing`.
        if not isinstance(local_container, dict) or not local_container:  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(local_container, dict) or not local_c...` trong `_seed_cloud_from_local_if_missing`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_seed_cloud_from_local_if_missing`.
        cloud, cloud_status = cloud_sync.pull_json_with_status(key_name)  # Thực hiện phần biểu thức/lệnh `cloud, cloud_status = cloud_sync.pull_json_with_status(key_name)` trong luồng xử lý này trong `_seed_cloud_from_local_if_missing`.
        # Chỉ seed nếu máy chủ xác nhận 200 OK và key CHƯA TỒN TẠI.
        # Lỗi mạng, khóa giải mã sai, hoặc dữ liệu cloud không hợp lệ
        # tuyệt đối không phải lý do để ghi đè dữ liệu Supabase đã có.
        if cloud_status != "missing":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `cloud_status != "missing"` trong `_seed_cloud_from_local_if_missing`.
            if cloud_status != "ok":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `cloud_status != "ok"` trong `_seed_cloud_from_local_if_missing`.
                logger.warning("[SUPABASE][SEED_SKIPPED] key=%s cloud_status=%s", key_name, cloud_status)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_seed_cloud_from_local_if_missing`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_seed_cloud_from_local_if_missing`.
        cloud_sync.push_json(key_name, raw)  # Gọi `cloud_sync.push_json` để thực hiện chức năng tương ứng trong `_seed_cloud_from_local_if_missing`.
        logger.info("[SUPABASE][SEED_LOCAL] key=%s", key_name)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_seed_cloud_from_local_if_missing`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_seed_cloud_from_local_if_missing`.
        logger.warning('[SUPABASE][SEED_LOCAL_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except`.
    import chromadb  # Nạp thư viện/thành phần từ `chromadb` để sử dụng chức năng có sẵn, tránh tự viết lại.
except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột.
    chromadb = None  # Gán giá trị `None` vào biến `chromadb` để dùng ở các bước tiếp theo.

try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except`.
    import groq as groq_sdk  # Nạp thư viện/thành phần từ `groq` để sử dụng chức năng có sẵn, tránh tự viết lại.
except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột.
    groq_sdk = None  # Gán giá trị `None` vào biến `groq_sdk` để dùng ở các bước tiếp theo.

try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except`.
    from reportlab.lib.colors import black  # Nạp thư viện/thành phần từ `reportlab.lib.colors` để sử dụng chức năng có sẵn, tránh tự viết lại.
    from reportlab.lib.pagesizes import A4  # Nạp thư viện/thành phần từ `reportlab.lib.pagesizes` để sử dụng chức năng có sẵn, tránh tự viết lại.
    from reportlab.pdfbase import pdfmetrics  # Nạp thư viện/thành phần từ `reportlab.pdfbase` để sử dụng chức năng có sẵn, tránh tự viết lại.
    from reportlab.pdfbase.ttfonts import TTFont  # Nạp thư viện/thành phần từ `reportlab.pdfbase.ttfonts` để sử dụng chức năng có sẵn, tránh tự viết lại.
    from reportlab.pdfgen import canvas  # Nạp thư viện/thành phần từ `reportlab.pdfgen` để sử dụng chức năng có sẵn, tránh tự viết lại.
    REPORTLAB_AVAILABLE = True  # Gán giá trị `True` vào biến `REPORTLAB_AVAILABLE` để dùng ở các bước tiếp theo.
except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột.
    black = None  # Gán giá trị `None` vào biến `black` để dùng ở các bước tiếp theo.
    A4 = None  # Gán giá trị `None` vào biến `A4` để dùng ở các bước tiếp theo.
    pdfmetrics = None  # Gán giá trị `None` vào biến `pdfmetrics` để dùng ở các bước tiếp theo.
    TTFont = None  # Gán giá trị `None` vào biến `TTFont` để dùng ở các bước tiếp theo.
    canvas = None  # Gán giá trị `None` vào biến `canvas` để dùng ở các bước tiếp theo.
    REPORTLAB_AVAILABLE = False  # Gán giá trị `False` vào biến `REPORTLAB_AVAILABLE` để dùng ở các bước tiếp theo.

load_dotenv()  # Gọi `load_dotenv` để thực hiện chức năng tương ứng.

# --------------------------------------------------------------------------
# VOICE ENGINE — toàn bộ prosody/TTS cảm xúc nằm trong module riêng.
# main.py chỉ giữ API contract/auth và gọi module chuyên trách.
# --------------------------------------------------------------------------
from han_voice_engine_v4 import VOICE_ENGINE  # Nạp thư viện/thành phần từ `han_voice_engine_v4` để sử dụng chức năng có sẵn, tránh tự viết lại.
EDGE_TTS_AVAILABLE = VOICE_ENGINE.available  # Gán giá trị `VOICE_ENGINE.available` vào biến `EDGE_TTS_AVAILABLE` để dùng ở các bước tiếp theo.
TTS_VOICE = VOICE_ENGINE.voice  # Gán giá trị `VOICE_ENGINE.voice` vào biến `TTS_VOICE` để dùng ở các bước tiếp theo.

APP_DIR = Path(__file__).resolve().parent  # Gán giá trị `Path(__file__).resolve().parent` vào biến `APP_DIR` để dùng ở các bước tiếp theo.
PROJECT_DIR = APP_DIR.parent if APP_DIR.name.lower() == "backend" else APP_DIR  # Chuyển văn bản về chữ thường để so sánh/nhận diện không phân biệt hoa thường.

KNOWLEDGE_CANDIDATES = (  # Gán giá trị `(` vào biến `KNOWLEDGE_CANDIDATES` để dùng ở các bước tiếp theo.
    APP_DIR / "tam_ly_hoc_duong.txt",  # Thực hiện phần biểu thức/lệnh `APP_DIR / "tam_ly_hoc_duong.txt"` trong luồng xử lý này.
    PROJECT_DIR / "tam_ly_hoc_duong.txt",  # Thực hiện phần biểu thức/lệnh `PROJECT_DIR / "tam_ly_hoc_duong.txt"` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

KNOWLEDGE_FILE = next(  # Gán giá trị `next(` vào biến `KNOWLEDGE_FILE` để dùng ở các bước tiếp theo.
    (path for path in KNOWLEDGE_CANDIDATES if path.exists()),  # Thực hiện phần biểu thức/lệnh `(path for path in KNOWLEDGE_CANDIDATES if path.exists())` trong luồng xử lý này.
    KNOWLEDGE_CANDIDATES[0],  # Thực hiện phần biểu thức/lệnh `KNOWLEDGE_CANDIDATES[0]` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# PERSISTENT DATA DIRECTORY — Render mặc định có filesystem ephemeral.
# Trên Render, đặt PERSISTENT_DATA_DIR=/var/data và gắn Persistent Disk tại /var/data
# (hoặc trỏ biến này tới thư mục datastore bền vững mà cậu dùng).
# Nếu không cấu hình, local vẫn dùng ./data như cũ.
PERSISTENT_DATA_DIR = os.getenv("PERSISTENT_DATA_DIR", "").strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `PERSISTENT_DATA_DIR`.
DATA_DIR = (  # Gán giá trị `(` vào biến `DATA_DIR` để dùng ở các bước tiếp theo.
    Path(PERSISTENT_DATA_DIR).expanduser().resolve()  # Gọi `Path` để thực hiện chức năng tương ứng.
    if PERSISTENT_DATA_DIR  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `PERSISTENT_DATA_DIR`.
    else PROJECT_DIR / "data"  # Thực hiện phần biểu thức/lệnh `else PROJECT_DIR / "data"` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# KIẾN THỨC HỌC TẬP CHUNG — source chuẩn ưu tiên + GPT/Groq fallback.
KNOWLEDGE_STANDARD_ROOT = PROJECT_DIR / "bo_kien_thuc" / "kho_kien_thuc_chuan"  # Gán giá trị `PROJECT_DIR / "bo_kien_thuc" / "kho_kien_thuc...` vào biến `KNOWLEDGE_STANDARD_ROOT` để dùng ở các bước tiếp theo.
KNOWLEDGE_STANDARD_STORE = StandardKnowledgeStore(KNOWLEDGE_STANDARD_ROOT)  # Gán giá trị `StandardKnowledgeStore(KNOWLEDGE_STANDARD_ROOT)` vào biến `KNOWLEDGE_STANDARD_STORE` để dùng ở các bước tiếp theo.

CHROMA_DIR = DATA_DIR / "chroma"  # Gán giá trị `DATA_DIR / "chroma"` vào biến `CHROMA_DIR` để dùng ở các bước tiếp theo.
REPORT_DIR = PROJECT_DIR / "reports"  # Gán giá trị `PROJECT_DIR / "reports"` vào biến `REPORT_DIR` để dùng ở các bước tiếp theo.
MEMORY_FILE = DATA_DIR / "memory.json"  # Gán giá trị `DATA_DIR / "memory.json"` vào biến `MEMORY_FILE` để dùng ở các bước tiếp theo.
FEEDBACK_RATINGS_FILE = DATA_DIR / "feedback_ratings.json"  # Gán giá trị `DATA_DIR / "feedback_ratings.json"` vào biến `FEEDBACK_RATINGS_FILE` để dùng ở các bước tiếp theo.
EMOTION_EVENTS_FILE = DATA_DIR / "emotion_events.jsonl"  # Gán giá trị `DATA_DIR / "emotion_events.jsonl"` vào biến `EMOTION_EVENTS_FILE` để dùng ở các bước tiếp theo.

# --------------------------------------------------------------------------
# RESEARCH ANALYTICS — dữ liệu nghiên cứu trước/sau và nhóm nguyên nhân áp lực.
# Không tạo số liệu giả; dashboard chỉ hiển thị kết quả có trong CSV/log thực tế.
# --------------------------------------------------------------------------
RESEARCH_DIR = DATA_DIR / "research"  # Gán giá trị `DATA_DIR / "research"` vào biến `RESEARCH_DIR` để dùng ở các bước tiếp theo.
STRESS_DATASET_FILE = Path(  # Gán giá trị `Path(` vào biến `STRESS_DATASET_FILE` để dùng ở các bước tiếp theo.
    os.getenv("STRESS_DATASET_FILE", str(RESEARCH_DIR / "stress_pre_post.csv"))  # Gọi `os.getenv` để thực hiện chức năng tương ứng.
).expanduser()  # Thực hiện phần biểu thức/lệnh `).expanduser()` trong luồng xử lý này.

# --------------------------------------------------------------------------
# BETA AUTH — đăng nhập/đăng ký, duyệt tài khoản, giới hạn thời gian/câu hỏi.

MEMORY_RECENT_LIMIT = 10  # Gán giá trị `10` vào biến `MEMORY_RECENT_LIMIT` để dùng ở các bước tiếp theo.
# Tiết kiệm token: chỉ gửi kèm N lượt hội thoại gần nhất (mỗi lượt = 1 câu người dùng + 1 câu của Hân)
# và cắt mỗi câu cũ tối đa M ký tự. Riêng khi người dùng có dấu hiệu khủng hoảng thì KHÔNG cắt,
# vì thông tin họ nói trước đó có thể quan trọng. Chỉnh bằng .env: CHAT_RECENT_TURNS, CHAT_RECENT_ENTRY_MAX_CHARS.
# Bản cân bằng: giữ đủ mạch trò chuyện gần đây nhưng vẫn giới hạn kích thước từng lượt.
# Có thể chỉnh qua .env nếu muốn ưu tiên tiết kiệm token hoặc giữ ngữ cảnh dài hơn.
CHAT_RECENT_TURNS = max(1, int(os.getenv("CHAT_RECENT_TURNS", "3") or 3))  # Mặc định 3 lượt = khoảng 6 tin user/assistant (hạ từ 4 để giảm token).
CHAT_RECENT_ENTRY_MAX_CHARS = max(120, int(os.getenv("CHAT_RECENT_ENTRY_MAX_CHARS", "350") or 350))  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp.


def _trim_recent_entry(entry: Any) -> Any:  # Khai báo hàm `_trim_recent_entry` để xử lý chức năng `_trim_recent_entry` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_trim_recent_entry`.
    if not isinstance(entry, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(entry, dict)` trong `_trim_recent_entry`.
        return entry  # Trả `entry` về cho nơi gọi hàm làm kết quả đầu ra trong `_trim_recent_entry`.
    trimmed = dict(entry)  # Gán giá trị `dict(entry)` vào biến `trimmed` để dùng ở các bước tiếp theo trong `_trim_recent_entry`.
    for key in ("user", "assistant"):  # Lặp qua `("user", "assistant")`; mỗi lượt đưa phần tử vào biến `key` để xử lý trong `_trim_recent_entry`.
        value = trimmed.get(key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_trim_recent_entry`.
        if isinstance(value, str) and len(value) > CHAT_RECENT_ENTRY_MAX_CHARS:  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(value, str) and len(value) > CHAT_RECENT_...` trong `_trim_recent_entry`.
            trimmed[key] = value[:CHAT_RECENT_ENTRY_MAX_CHARS].rstrip() + "…"  # Thực hiện phần biểu thức/lệnh `trimmed[key] = value[:CHAT_RECENT_ENTRY_MAX_CHARS].rstrip() +...` trong luồng xử lý này trong `_trim_recent_entry`.
    return trimmed  # Trả `trimmed` về cho nơi gọi hàm làm kết quả đầu ra trong `_trim_recent_entry`.

MEMORY_HISTORY_LIMIT = 240  # Gán giá trị `240` vào biến `MEMORY_HISTORY_LIMIT` để dùng ở các bước tiếp theo.
MEMORY_SEARCH_LIMIT = 4  # Gán giá trị `4` vào biến `MEMORY_SEARCH_LIMIT` để dùng ở các bước tiếp theo.
MEMORY_SESSION_GAP_SECONDS = 30 * 60  # Gán giá trị `30 * 60` vào biến `MEMORY_SESSION_GAP_SECONDS` để dùng ở các bước tiếp theo.
# Tóm tắt nền chỉ chạy mỗi vài lượt; giữ ngưỡng vừa phải để giảm gọi model mà không làm hổng trí nhớ.
# Lịch sử gần nhất vẫn được truyền nguyên vai trò user/assistant; summary bổ sung thông tin dài hạn.
MEMORY_SUMMARY_TRIGGER_MESSAGES = max(2, int(os.getenv("MEMORY_SUMMARY_TRIGGER_MESSAGES", "10") or 10))  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp.
MEMORY_SUMMARY_MAX_CHARS = 7000  # Gán giá trị `7000` vào biến `MEMORY_SUMMARY_MAX_CHARS` để dùng ở các bước tiếp theo.
MEMORY_SEARCH_STOPWORDS = {"hân","cậu","tớ","mình","tôi","bạn","với","của","cho","được","chuyện","tuần","trước","nhớ","không","còn","về","rồi","này"}  # Gán giá trị `{"hân","cậu","tớ","mình","tôi","bạn","với","c...` vào biến `MEMORY_SEARCH_STOPWORDS` để dùng ở các bước tiếp theo.
MEMORY_RETENTION_SECONDS = int(os.getenv("MEMORY_RETENTION_SECONDS", str(60 * 60 * 24 * 90)))  # Gán giá trị `int(os.getenv("MEMORY_RETENTION_SECONDS", str...` vào biến `MEMORY_RETENTION_SECONDS` để dùng ở các bước tiếp theo.

DATA_DIR.mkdir(parents=True, exist_ok=True)  # Gọi `DATA_DIR.mkdir` để thực hiện chức năng tương ứng.
REPORT_DIR.mkdir(parents=True, exist_ok=True)  # Gọi `REPORT_DIR.mkdir` để thực hiện chức năng tương ứng.
RESEARCH_DIR.mkdir(parents=True, exist_ok=True)  # Gọi `RESEARCH_DIR.mkdir` để thực hiện chức năng tương ứng.

logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.
    "[BOOT][STORAGE] DATA_DIR=%s persistent=%s",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    DATA_DIR,  # Đưa tên/giá trị `DATA_DIR` vào danh sách tham số hoặc cấu trúc đang khai báo.
    bool(PERSISTENT_DATA_DIR),  # Gọi `bool` để thực hiện chức năng tương ứng.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

_load_revoked_tokens_from_disk()  # Gọi `_load_revoked_tokens_from_disk` để thực hiện chức năng tương ứng.

MODEL_NAME = (  # Gán giá trị `(` vào biến `MODEL_NAME` để dùng ở các bước tiếp theo.
    os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()  # Gọi `os.getenv` để thực hiện chức năng tương ứng.
    or "openai/gpt-oss-120b"  # Thực hiện phần biểu thức/lệnh `or "openai/gpt-oss-120b"` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# Model dùng riêng cho Vision (Live Mode) — phải là model Groq hỗ trợ ảnh.
#
# LƯU Ý QUAN TRỌNG (đã xác minh trên console.groq.com/docs/vision): dòng
# "llama-4-scout"/"llama-4-maverick" — vốn là mặc định cũ ở đây — ĐÃ BỊ GROQ
# KHAI TỬ (deprecated). Nếu .env vẫn trỏ tới các model này, MỌI request ảnh
# sẽ rơi thẳng vào nhánh except trong generate_vision_answer() và Hân sẽ luôn
# trả lời kiểu "chưa xem được ảnh", bất kể ảnh gửi lên có hợp lệ hay không.
#
# Model vision hiện hành do Groq cung cấp (kiểm tra lại định kỳ tại link trên
# vì danh sách này có thể đổi):
#   - qwen/qwen3.6-27b  -> ổn định hơn, tối đa 5 ảnh/request, dùng làm PRIMARY.
#   - qwen/qwen3.8-27b  -> mạnh hơn (reasoning effort tuỳ chỉnh) nhưng đang ở
#                          preview và chỉ nhận tối đa 3 ảnh/request; dùng làm
#                          FALLBACK khi model chính lỗi/quá tải.
# Có thể đổi qua .env (GROQ_VISION_MODEL / GROQ_VISION_MODEL_FALLBACK) mà
# không cần sửa code.
VISION_MODEL_NAME = (  # Gán giá trị `(` vào biến `VISION_MODEL_NAME` để dùng ở các bước tiếp theo.
    os.getenv("GROQ_VISION_MODEL", "qwen/qwen3.6-27b").strip()  # Gọi `os.getenv` để thực hiện chức năng tương ứng.
    or "qwen/qwen3.6-27b"  # Thực hiện phần biểu thức/lệnh `or "qwen/qwen3.6-27b"` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
VISION_MODEL_FALLBACK = (  # Gán giá trị `(` vào biến `VISION_MODEL_FALLBACK` để dùng ở các bước tiếp theo.
    os.getenv("GROQ_VISION_MODEL_FALLBACK", "qwen/qwen3.8-27b").strip()  # Gọi `os.getenv` để thực hiện chức năng tương ứng.
    or "qwen/qwen3.8-27b"  # Thực hiện phần biểu thức/lệnh `or "qwen/qwen3.8-27b"` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
# Danh sách model sẽ thử LẦN LƯỢT cho mỗi request ảnh — trùng tên thì bỏ qua,
# và chỉ giữ fallback nếu nó khác model chính (tránh gọi lặp vô ích).
VISION_MODEL_CANDIDATES: list[str] = [  # Khai báo trường/khóa `VISION_MODEL_CANDIDATES` và giá trị hoặc kiểu dữ liệu đi kèm.
    m for m in dict.fromkeys([VISION_MODEL_NAME, VISION_MODEL_FALLBACK]) if m  # Thực hiện phần biểu thức/lệnh `m for m in dict.fromkeys([VISION_MODEL_NAME, VISION_MODEL_FAL...` trong luồng xử lý này.
]  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# Model dùng cho Speech-to-Text (nhận diện giọng nói) — Groq Whisper, dùng
# CHUNG bộ GROQ_API_KEY_* / key_manager với chat và vision, không cần thêm
# API key riêng. "whisper-large-v3-turbo" là bản turbo: nhanh, rẻ, độ chính
# xác vẫn rất tốt cho tiếng Việt — hợp cho hội thoại thời gian thực. Nếu
# muốn độ chính xác tối đa (chấp nhận chậm hơn) đổi qua .env:
#   GROQ_STT_MODEL=whisper-large-v3
STT_MODEL_NAME = (  # Gán giá trị `(` vào biến `STT_MODEL_NAME` để dùng ở các bước tiếp theo.
    os.getenv("GROQ_STT_MODEL", "whisper-large-v3-turbo").strip()  # Gọi `os.getenv` để thực hiện chức năng tương ứng.
    or "whisper-large-v3-turbo"  # Thực hiện phần biểu thức/lệnh `or "whisper-large-v3-turbo"` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# --------------------------------------------------------------------------
# ĐÊM 3 — MODEL ROUTING: model nhỏ/nhanh dùng riêng cho lane "simple" (chào
# hỏi, tâm trạng ngắn kiểu "hôm nay buồn quá") trong tac_nhan_tu_suy_luan.py, để trả
# lời gần như tức thì mà không phải chờ retrieve/grade/model lớn. Mặc định
# dùng openai/gpt-oss-20b — model nhỏ/nhanh hiện đang được Groq hỗ trợ
# chính thức (Groq đã khai tử llama-3.1-8b-instant cho tier free/developer
# từ 16/08/2026 và khuyến nghị chuyển sang model này, xem
# https://console.groq.com/docs/deprecations). Đặt GROQ_SMALL_MODEL="" trong
# .env để TẮT hoàn toàn Model Routing — khi đó mọi lane đều dùng MODEL_NAME
# như trước (rollback an toàn, không cần sửa code).
SMALL_MODEL_NAME = os.getenv("GROQ_SMALL_MODEL", "openai/gpt-oss-20b").strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `SMALL_MODEL_NAME`.
ROUTER_MODEL_NAME = os.getenv("GROQ_ROUTER_MODEL", "qwen/qwen3.8-27b").strip() or "qwen/qwen3.8-27b"  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `ROUTER_MODEL_NAME`.
DIEU_HANH.cau_hinh(DATA_DIR / "dieu_hanh_ai.json", {"recent_turns": CHAT_RECENT_TURNS, "rag_top_k": 3})  # Chỉ nạp lựa chọn đã lưu, mặc định None giữ chính sách cũ.
assess_crisis = DIEU_HANH.do_buoc("safety")(assess_crisis)  # Đo hàm đánh giá thật, không đổi từ khóa hoặc kết quả an toàn.

def _load_groq_api_keys() -> list[str]:  # Khai báo hàm nạp TOÀN BỘ key Groq độc lập (tối đa 64) để Multi-Key Auto-Failover dùng.
    """Nạp mọi key Groq theo thứ tự ưu tiên: GROQ_API_KEY_1..64 (theo số), rồi GROQ_API_KEYS, rồi GROQ_API_KEY.
    Loại chuỗi rỗng và key trùng nhau (giữ lần xuất hiện đầu tiên) để mỗi tài khoản chỉ xuất hiện một lần."""
    ket_qua: list[str] = []  # Danh sách key cuối cùng, giữ đúng thứ tự ưu tiên.
    da_thay: set[str] = set()  # Tập key đã gặp, dùng để loại trùng nhanh.

    def _them(gia_tri: Any) -> None:  # Hàm phụ: làm sạch một giá trị rồi thêm vào danh sách nếu hợp lệ.
        key = str(gia_tri or "").strip().strip('"').strip("'").strip()  # Bỏ khoảng trắng và dấu nháy thừa hay dính khi copy vào .env.
        if key and key not in da_thay:  # Chỉ nhận chuỗi không rỗng và chưa xuất hiện trước đó.
            da_thay.add(key)  # Đánh dấu key này đã được nạp.
            ket_qua.append(key)  # Thêm key vào danh sách theo đúng thứ tự.

    for so_thu_tu in range(1, 65):  # Duyệt số 1..64 theo thứ tự số tăng dần (không phải thứ tự chữ cái).
        _them(os.getenv(f"GROQ_API_KEY_{so_thu_tu}", ""))  # Đọc GROQ_API_KEY_<số>; biến không tồn tại thì là chuỗi rỗng và bị bỏ qua.
    for muc in re.split(r"[,;\s]+", os.getenv("GROQ_API_KEYS", "") or ""):  # Tách danh sách GROQ_API_KEYS theo dấu phẩy, chấm phẩy hoặc xuống dòng.
        _them(muc)  # Thêm từng key trong danh sách; trùng với key đánh số sẽ tự bị loại.
    _them(os.getenv("GROQ_API_KEY", ""))  # Cuối cùng là biến cũ GROQ_API_KEY để tương thích .env đời đầu.
    return ket_qua  # Trả danh sách key đã loại trùng; rỗng thì server vẫn chạy bằng đường dự phòng.



API_KEYS = _load_groq_api_keys()  # Gán giá trị `_load_groq_api_keys()` vào biến `API_KEYS` để dùng ở các bước tiếp theo.

if not API_KEYS:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not API_KEYS`.
    logger.warning(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.
        "[BOOT][NO_API_KEY] Không tìm thấy GROQ_API_KEY nào trong .env. "
        "Server vẫn khởi động được nhưng /api/chat sẽ luôn trả lời bằng "
        "local_rag_fallback() thay vì gọi Groq thật."
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng.
    logger.info("[BOOT] Đã nạp %d Groq API key độc lập (Multi-Key Failover). Model: %s", len(API_KEYS), MODEL_NAME)  # Ghi log số key đã nạp và model, tuyệt đối không ghi nội dung key.

# ĐÊM 2 — công tắc bật/tắt pipeline Self-RAG (LangGraph) trong /api/chat.
# Để "false" trong .env bất cứ lúc nào để rollback ngay lập tức về pipeline
# tuyến tính gốc của Đêm 1 mà KHÔNG cần sửa code / deploy lại logic.
USE_SELF_RAG_AGENT = (  # Gán giá trị `(` vào biến `USE_SELF_RAG_AGENT` để dùng ở các bước tiếp theo.
    os.getenv("USE_SELF_RAG_AGENT", "true").strip().lower()  # Gọi `os.getenv` để thực hiện chức năng tương ứng.
    not in {"0", "false", "no"}  # Thực hiện phần biểu thức/lệnh `not in {"0", "false", "no"}` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# Khi True: nếu safety_check của rag_agent phát hiện mức "immediate" ngay
# trong hội thoại thường (không qua nút Panic), TRỰC TIẾP bắn cảnh báo đa
# kênh (Telegram/Slack/Email) — xem ghi chú đánh đổi chi tiết trong
# RagAgentDeps.auto_dispatch_on_immediate (tac_nhan_tu_suy_luan.py).
AUTO_DISPATCH_ON_IMMEDIATE = (  # Gán giá trị `(` vào biến `AUTO_DISPATCH_ON_IMMEDIATE` để dùng ở các bước tiếp theo.
    os.getenv("AUTO_DISPATCH_ON_IMMEDIATE", "true").strip().lower()  # Gọi `os.getenv` để thực hiện chức năng tương ứng.
    not in {"0", "false", "no"}  # Thực hiện phần biểu thức/lệnh `not in {"0", "false", "no"}` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# BUGFIX: ADMIN_KEY/ADMIN_USERNAME/ADMIN_PASSWORD đã được import trực tiếp
# từ auth_core (nguồn sự thật duy nhất — auth_routes.py và mọi hàm auth khác
# đều đọc từ đó). Trước đây file này ĐỊNH NGHĨA LẠI y hệt 3 biến này ngay sau
# khi import — vô hại về giá trị (cùng công thức đọc biến môi trường) nhưng
# là code thừa/gây nhầm "nguồn sự thật" cho người bảo trì sau này. Xoá phần
# định nghĩa lại, chỉ giữ lại thông báo boot log.
if not ADMIN_KEY:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not ADMIN_KEY`.
    # ADMIN_KEY (header X-Admin-Key) chỉ là phương án đăng nhập dự phòng.
    # Đăng nhập quản trị chính vẫn hoạt động bình thường qua
    # /api/admin/login bằng tài khoản ADMIN_USERNAME/ADMIN_PASSWORD cấu hình
    # ở môi trường; thiếu ADMIN_KEY không tự tắt các route admin.
    logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.
        "[BOOT][ADMIN] ADMIN_KEY chưa được cấu hình — vẫn đăng nhập quản "
        "trị bình thường bằng tài khoản %s tại /api/admin/login.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
        ADMIN_USERNAME,  # Đưa tên/giá trị `ADMIN_USERNAME` vào danh sách tham số hoặc cấu trúc đang khai báo.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# --------------------------------------------------------------------------
# PANIC BUTTON — cấu hình kênh cảnh báo được quản lý bởi
# canh_bao_khan_cap.py; main.py chỉ giữ cấu hình hotline UI.
# --------------------------------------------------------------------------
NATIONAL_HOTLINE_LABEL = (  # Gán giá trị `(` vào biến `NATIONAL_HOTLINE_LABEL` để dùng ở các bước tiếp theo.
    os.getenv("NATIONAL_HOTLINE_LABEL", "Tổng đài quốc gia bảo vệ trẻ em 111").strip()  # Gọi `os.getenv` để thực hiện chức năng tương ứng.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
NATIONAL_HOTLINE_NUMBER = os.getenv("NATIONAL_HOTLINE_NUMBER", "111").strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `NATIONAL_HOTLINE_NUMBER`.

# HA/DR: Groq phải báo lỗi trong <= 9 giây để còn thời gian chuyển sang Gemini (mục tiêu RTO <= 10 giây).
GROQ_CONNECT_TIMEOUT_SECONDS = max(1.0, float(os.getenv("GROQ_CONNECT_TIMEOUT_SECONDS", "3.0")))  # Thời gian tối đa để bắt tay kết nối Groq; mạng treo thì bỏ sớm.
GROQ_READ_TIMEOUT_SECONDS = max(2.0, float(os.getenv("GROQ_READ_TIMEOUT_SECONDS", "8.0")))  # Thời gian tối đa chờ Groq trả dữ liệu sau khi đã kết nối.
GROQ_TOTAL_TIMEOUT_SECONDS = max(3.0, min(9.0, float(os.getenv("GROQ_TOTAL_TIMEOUT_SECONDS", "9.0"))))  # Trần tổng cho cả lượt gọi Groq, ép tối đa 9 giây dù .env ghi số lớn hơn.
key_manager = BoundedGroqManager(  # Giữ callback hiện có nhưng tắt retry SDK và giới hạn tổng thời gian.
    api_keys=API_KEYS,  # Truyền toàn bộ danh sách key độc lập; chữ ký constructor giữ nguyên như cũ.
    timeout_seconds=GROQ_TOTAL_TIMEOUT_SECONDS,  # Giảm từ 20.0 xuống 9.0 giây: Groq treo thì đi Gemini kịp RTO <= 10 giây.
    connect_timeout=GROQ_CONNECT_TIMEOUT_SECONDS,  # Timeout kết nối ngắn (3 giây) để phát hiện Groq sập nhanh.
    read_timeout=min(GROQ_READ_TIMEOUT_SECONDS, GROQ_TOTAL_TIMEOUT_SECONDS),  # Timeout đọc 8 giây, không bao giờ lớn hơn tổng 9 giây.
    input_bytes=max(1024, int(os.getenv("HAN_MAX_INPUT_BYTES", "20000"))),  # Hạ từ 48000 xuống 20000 byte để giảm token mỗi lượt; byte là cận trên bảo thủ cho token text.
)  # Đóng lời gọi khởi tạo manager.

# --------------------------------------------------------------------------
# TIẾT KIỆM TOKEN — giới hạn mức "suy nghĩ ngầm" của model gpt-oss.
# Với reasoning_format="hidden", model vẫn suy nghĩ ngầm và phần đó vẫn bị tính token.
# Mặc định medium nên một câu tán gẫu cũng tốn gấp nhiều lần câu trả lời nhìn thấy.
# GROQ_REASONING_EFFORT: low (mặc định) | medium | high | off (tắt, về hành vi cũ).
# Câu toán/giải bài dùng GROQ_REASONING_EFFORT_HARD (mặc định medium) để giữ độ chính xác.
# --------------------------------------------------------------------------
# Mức suy nghĩ ngầm: "low" = ít tốn token nhất. Đặt "off" để về như cũ.
# Cách đọc các biến bên dưới (tất cả chỉnh được trong .env, không cần sửa code):
#   - GROQ_REASONING_EFFORT: model suy nghĩ ngầm bao nhiêu. "low" = ít token nhất.
#     Đặt "off" để về hành vi cũ nếu thấy câu trả lời kém đi.
#   - GROQ_REASONING_EFFORT_HARD: mức dùng cho câu toán / giải bài (cần suy nghĩ kỹ hơn).
#   - KG_LEARN_MIN_CHARS: tin ngắn hơn số ký tự này không cần "học" vào đồ thị tri thức.
#   - PROMPT_*_CHARS: độ dài tối đa (ký tự) của từng khối khi đưa vào prompt.
GROQ_REASONING_EFFORT = os.getenv("GROQ_REASONING_EFFORT", "low").strip().lower()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `GROQ_REASONING_EFFORT`.
# Câu toán/giải bài cần suy nghĩ kỹ hơn nên dùng mức này.
GROQ_REASONING_EFFORT_HARD = os.getenv("GROQ_REASONING_EFFORT_HARD", "medium").strip().lower()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `GROQ_REASONING_EFFORT_HARD`.
# Tin ngắn hơn số ký tự này thì không cần "học" vào đồ thị tri thức.
# Knowledge Graph extraction consumes one additional LLM request in the background.
# Raise the default/floor to 120 characters; explicit "remember this" instructions
# still pass through even when they are short.
KG_LEARN_MIN_CHARS = max(120, int(os.getenv("KG_LEARN_MIN_CHARS", "120") or 120))
# Nhận diện yêu cầu ghi nhớ rõ ràng để tin nhắn ngắn vẫn được đưa vào luồng học khi phù hợp.
_KG_EXPLICIT_LEARN_RE = re.compile(
    r"(?:\b(?:hãy\s+)?(?:nhớ|ghi\s+nhớ|lưu\s+lại)\b|"
    r"\b(?:từ\s+giờ|sở\s+thích\s+của|mục\s+tiêu\s+của)\b)",
    re.IGNORECASE,
)
# Giới hạn độ dài từng khối khi đưa vào prompt (đơn vị: ký tự).
PROMPT_KG_SUMMARY_CHARS = max(0, int(os.getenv("PROMPT_KG_SUMMARY_CHARS", "600") or 600))  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp.
PROMPT_LEARNING_BRAIN_CHARS = max(0, int(os.getenv("PROMPT_LEARNING_BRAIN_CHARS", "800") or 800))  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp.
PROMPT_TEACHING_CHARS = max(0, int(os.getenv("PROMPT_TEACHING_CHARS", "450") or 450))  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp.
PROMPT_PROFILE_SUMMARY_CHARS = max(0, int(os.getenv("PROMPT_PROFILE_SUMMARY_CHARS", "500") or 500))  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp.


# Trả về tham số {"reasoning_effort": ...} để thêm vào lệnh gọi model.
# Chỉ model gpt-oss mới hiểu tham số này nên model khác sẽ nhận {} (không gửi gì thêm).
# hard=True dùng cho câu toán / giải bài để giữ độ chính xác.
# Cách dùng: client.chat.completions.create(model=..., **_effort_kwargs(model))
def _effort_kwargs(model: Any, hard: bool = False) -> dict[str, str]:  # Khai báo hàm `_effort_kwargs` để xử lý chức năng `_effort_kwargs` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_effort_kwargs`.
    """Trả về {"reasoning_effort": ...} nếu model là gpt-oss, ngược lại trả về {}."""
    ten_model = str(model or "").lower()  # Chuyển văn bản về chữ thường để so sánh/nhận diện không phân biệt hoa thường trong `_effort_kwargs`.
    # Chỉ model gpt-oss mới hiểu tham số này, model khác thì bỏ qua.
    if "gpt-oss" not in ten_model:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `"gpt-oss" not in ten_model` trong `_effort_kwargs`.
        return {}  # Trả `{}` về cho nơi gọi hàm làm kết quả đầu ra trong `_effort_kwargs`.
    if hard:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `hard` trong `_effort_kwargs`.
        muc = GROQ_REASONING_EFFORT_HARD  # Gán giá trị `GROQ_REASONING_EFFORT_HARD` vào biến `muc` để dùng ở các bước tiếp theo trong `_effort_kwargs`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `_effort_kwargs`.
        muc = GROQ_REASONING_EFFORT  # Gán giá trị `GROQ_REASONING_EFFORT` vào biến `muc` để dùng ở các bước tiếp theo trong `_effort_kwargs`.
    # Giá trị lạ hoặc "off" thì không gửi gì cả.
    if muc not in ("low", "medium", "high"):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `muc not in ("low", "medium", "high")` trong `_effort_kwargs`.
        return {}  # Trả `{}` về cho nơi gọi hàm làm kết quả đầu ra trong `_effort_kwargs`.
    return {"reasoning_effort": muc}  # Trả `{"reasoning_effort": muc}` về cho nơi gọi hàm làm kết quả đầu ra trong `_effort_kwargs`.


# Đi qua dữ liệu (dict / list) và xoá mọi giá trị rỗng: None, "", [], {}.
# Lý do: các giá trị rỗng vẫn bị tính token khi gửi cho model mà không có ích gì.
def _prune_empty(value: Any) -> Any:  # Khai báo hàm `_prune_empty` để điều phối và chạy quy trình xử lý; phần thân bên dưới thực hiện công việc này trong `_prune_empty`.
    """Xoá các giá trị rỗng (None, "", [], {}) để prompt đỡ tốn token."""
    if isinstance(value, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(value, dict)` trong `_prune_empty`.
        ket_qua = {}  # Gán giá trị `{}` vào biến `ket_qua` để dùng ở các bước tiếp theo trong `_prune_empty`.
        for key, item in value.items():  # Lặp qua `value.items()`; mỗi lượt đưa phần tử vào biến `key, item` để xử lý trong `_prune_empty`.
            gon = _prune_empty(item)  # Gán giá trị `_prune_empty(item)` vào biến `gon` để dùng ở các bước tiếp theo trong `_prune_empty`.
            if gon not in (None, "", [], {}):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `gon not in (None, "", [], {})` trong `_prune_empty`.
                ket_qua[key] = gon  # Thực hiện phần biểu thức/lệnh `ket_qua[key] = gon` trong luồng xử lý này trong `_prune_empty`.
        return ket_qua  # Trả `ket_qua` về cho nơi gọi hàm làm kết quả đầu ra trong `_prune_empty`.
    if isinstance(value, list):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(value, list)` trong `_prune_empty`.
        ket_qua = []  # Gán giá trị `[]` vào biến `ket_qua` để dùng ở các bước tiếp theo trong `_prune_empty`.
        for item in value:  # Lặp qua `value`; mỗi lượt đưa phần tử vào biến `item` để xử lý trong `_prune_empty`.
            gon = _prune_empty(item)  # Gán giá trị `_prune_empty(item)` vào biến `gon` để dùng ở các bước tiếp theo trong `_prune_empty`.
            if gon not in (None, "", [], {}):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `gon not in (None, "", [], {})` trong `_prune_empty`.
                ket_qua.append(gon)  # Thêm một phần tử vào cuối danh sách hiện tại trong `_prune_empty`.
        return ket_qua  # Trả `ket_qua` về cho nơi gọi hàm làm kết quả đầu ra trong `_prune_empty`.
    return value  # Trả `value` về cho nơi gọi hàm làm kết quả đầu ra trong `_prune_empty`.


# Đổi dữ liệu thành chuỗi JSON GỌN để đưa vào prompt:
#   - bỏ giá trị rỗng (gọi _prune_empty)
#   - bỏ khoảng trắng thừa (separators=(",", ":"))
#   - nếu limit > 0 và chuỗi dài hơn limit thì cắt bớt rồi thêm dấu "…"
def _compact_json(value: Any, limit: int = 0) -> str:  # Khai báo hàm `_compact_json` để xử lý chức năng `_compact_json` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_compact_json`.
    """Đổi dữ liệu sang chuỗi JSON gọn (không khoảng trắng thừa). limit > 0 thì cắt bớt."""
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_compact_json`.
        text = json.dumps(_prune_empty(value), ensure_ascii=False, separators=(",", ":"), default=str)  # Chuyển dữ liệu Python thành chuỗi JSON để lưu hoặc truyền đi trong `_compact_json`.
    except (TypeError, ValueError):  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_compact_json`.
        text = str(value)  # Lưu nội dung đầu vào vào `text` để các bước sau phân tích/xử lý trong `_compact_json`.
    if limit > 0 and len(text) > limit:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `limit > 0 and len(text) > limit` trong `_compact_json`.
        text = text[:limit].rstrip() + "…"  # Chuẩn hóa văn bản đầu vào để các bước so khớp phía sau ổn định hơn trong `_compact_json`.
    return text  # Trả `text` về cho nơi gọi hàm làm kết quả đầu ra trong `_compact_json`.


# --------------------------------------------------------------------------
# DEBUG TẠM THỜI — in ra Logs (KHÔNG cần Shell trả phí trên Render) để xác
# nhận bản deploy đang thực sự chạy MODEL_KNOWLEDGE_POLICY mới, không phải
# .pyc cũ còn sót lại trong __pycache__. Sau khi xác nhận xong có thể xoá
# khối này — không ảnh hưởng logic, chỉ là 1 dòng log lúc khởi động.
logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.
    "[BOOT][KNOWLEDGE_POLICY_FINGERPRINT] %s",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    MODEL_KNOWLEDGE_POLICY[:70].replace("\n", " "),  # Thực hiện phần biểu thức/lệnh `MODEL_KNOWLEDGE_POLICY[:70].replace("\n", " ")` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# --------------------------------------------------------------------------