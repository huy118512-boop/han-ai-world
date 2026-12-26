_TTS_EMOJI_PATTERN = re.compile(  # Biên dịch chuỗi regex thành mẫu để chương trình dò tìm các cụm từ cần nhận diện.
    "["
    "\U0001F300-\U0001FAFF"  # symbols & pictographs, supplemental, extended-A
    "\U00002600-\U000026FF"  # misc symbols
    "\U00002700-\U000027BF"  # dingbats
    "\U0001F1E6-\U0001F1FF"  # regional indicators (cờ)
    "\U00002190-\U000021FF"  # mũi tên
    "\U00002B00-\U00002BFF"  # ký hiệu hình học/mũi tên khác
    "\U0001F900-\U0001F9FF"  # supplemental symbols & pictographs
    "\U0000FE0F"             # variation selector (biến thể emoji)
    "\U0000200D"             # zero-width joiner (ghép emoji)
    "]+",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    flags=re.UNICODE,  # Gán giá trị `re.UNICODE` vào biến `flags` để dùng ở các bước tiếp theo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


def clean_text_for_tts(text: str) -> str:  # Khai báo hàm `clean_text_for_tts` để xử lý chức năng `clean_text_for_tts` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `clean_text_for_tts`.
    """Chuẩn hóa văn bản cho Edge Neural TTS để nhịp đọc tự nhiên hơn.

    Giữ nguyên nội dung nhưng làm sạch các marker/emoji rác, giảm dấu câu
    lặp, và tạo khoảng nghỉ vừa phải ở ranh giới giữa các ý. Không chèn
    SSML hay ký tự lạ để tránh Edge TTS đọc ra ký hiệu.
    """

    cleaned = str(text or "").replace("|||", ". ")  # Gán giá trị `str(text or "").replace("|||", ". ")` vào biến `cleaned` để dùng ở các bước tiếp theo trong `clean_text_for_tts`.
    cleaned = _TTS_EMOJI_PATTERN.sub(" ", cleaned)  # Gán giá trị `_TTS_EMOJI_PATTERN.sub(" ", cleaned)` vào biến `cleaned` để dùng ở các bước tiếp theo trong `clean_text_for_tts`.

    # Chuẩn hóa một số kiểu xuống dòng / gạch đầu dòng thường làm giọng đọc
    # bị ngắt bất thường.
    cleaned = re.sub(r"[\r\n\t]+", " ", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.
    cleaned = re.sub(r"\s*[-–—•]\s+", ". ", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.

    # Giảm các chuỗi dấu câu lặp: "!!!", "...", "???" -> một nhịp rõ ràng.
    cleaned = re.sub(r"!{2,}", "!", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.
    cleaned = re.sub(r"\?{2,}", "?", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.
    cleaned = re.sub(r"\.{4,}", "...", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.
    cleaned = re.sub(r",\s*,+", ",", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.
    cleaned = re.sub(r";\s*;", ";", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.

    cleaned = re.sub(  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.
        r"[^0-9A-Za-zÀ-ỹà-ỹ\s.,!?;:'\"()\-]",  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện trong `clean_text_for_tts`.
        " ",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `clean_text_for_tts`.
        cleaned,  # Đưa tên/giá trị `cleaned` vào danh sách tham số hoặc cấu trúc đang khai báo trong `clean_text_for_tts`.
        flags=re.UNICODE,  # Gán giá trị `re.UNICODE` vào biến `flags` để dùng ở các bước tiếp theo trong `clean_text_for_tts`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `clean_text_for_tts`.
    cleaned = re.sub(r"\s+", " ", cleaned).strip()  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.

    # Khoảng cách quanh dấu câu để Edge TTS phân nhịp sạch hơn.
    cleaned = re.sub(r"\s+([,.;!?])", r"\1", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.
    cleaned = re.sub(r"([,.;!?])([A-Za-zÀ-ỹà-ỹ0-9])", r"\1 \2", cleaned)  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `clean_text_for_tts`.

    return cleaned.strip()  # Trả `cleaned.strip()` về cho nơi gọi hàm làm kết quả đầu ra trong `clean_text_for_tts`.


class TTSRequest(BaseModel):  # Khai báo lớp `TTSRequest` để gom các trường dữ liệu và phương thức liên quan trong `TTSRequest`.
    text: str = Field(min_length=1, max_length=4000)  # Khai báo trường/khóa `text` và giá trị hoặc kiểu dữ liệu đi kèm trong `TTSRequest`.
    # Tương thích ngược: client cũ chỉ cần gửi text; client mới có thể gửi mood.
    emotion: str | None = Field(default=None, max_length=32)  # Khai báo trường/khóa `emotion` và giá trị hoặc kiểu dữ liệu đi kèm trong `TTSRequest`.
    # Story Voice V4: không bắt buộc; client cũ vẫn chỉ cần gửi text/emotion.
    mode: str | None = Field(default=None, max_length=32)  # Khai báo trường/khóa `mode` và giá trị hoặc kiểu dữ liệu đi kèm trong `TTSRequest`.
    storytelling: bool = False  # Khai báo trường/khóa `storytelling` và giá trị hoặc kiểu dữ liệu đi kèm trong `TTSRequest`.
    story_genre: str | None = Field(default=None, max_length=32)  # Khai báo trường/khóa `story_genre` và giá trị hoặc kiểu dữ liệu đi kèm trong `TTSRequest`.



SKIN_EMOTIONS = (  # Gán giá trị `(` vào biến `SKIN_EMOTIONS` để dùng ở các bước tiếp theo.
    "default", "laugh", "happy", "love", "cute", "sad",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "scared", "angry", "shy", "proud", "touched", "silly",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
SKIN_MARKER_RE = re.compile(  # Biên dịch chuỗi regex thành mẫu để chương trình dò tìm các cụm từ cần nhận diện.
    r"\[SKIN:(default|laugh|happy|love|cute|sad|scared|angry|shy|proud|touched|silly)\]",  # Đây là một đoạn regex/chuỗi thô được ghép vào mẫu nhận diện.
    re.IGNORECASE,  # Thực hiện phần biểu thức/lệnh `re.IGNORECASE` trong luồng xử lý này.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


def infer_skin_emotion(text: str) -> str:  # Khai báo hàm `infer_skin_emotion` để xử lý chức năng `infer_skin_emotion` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `infer_skin_emotion`.
    t = (text or "").lower()  # Chuyển văn bản về chữ thường để so sánh/nhận diện không phân biệt hoa thường trong `infer_skin_emotion`.
    rules = (  # Gán giá trị `(` vào biến `rules` để dùng ở các bước tiếp theo trong `infer_skin_emotion`.
        ("laugh", ("haha", "buồn cười", "cười xỉu", "cười chết", "😂", "🤣", "😆")),  # Thực hiện phần biểu thức/lệnh `("laugh", ("haha", "buồn cười", "cười xỉu", "cười chết", "😂",...` trong luồng xử lý này trong `infer_skin_emotion`.
        ("happy", ("vui quá", "hạnh phúc", "phấn khích", "zui", "tuyệt vời", "🎉", "😄", "😁")),  # Thực hiện phần biểu thức/lệnh `("happy", ("vui quá", "hạnh phúc", "phấn khích", "zui", "tuyệ...` trong luồng xử lý này trong `infer_skin_emotion`.
        ("love", ("yêu hân", "thương hân", "iu hân", "iu quá", "yêu quá", "mê hân", "💗", "❤️", "🥰")),  # Thực hiện phần biểu thức/lệnh `("love", ("yêu hân", "thương hân", "iu hân", "iu quá", "yêu q...` trong luồng xử lý này trong `infer_skin_emotion`.
        ("cute", ("dễ thương", "cute", "đáng yêu", "awww", "🥺", "😊")),  # Thực hiện phần biểu thức/lệnh `("cute", ("dễ thương", "cute", "đáng yêu", "awww", "🥺", "😊"))` trong luồng xử lý này trong `infer_skin_emotion`.
        ("sad", ("buồn", "tủi", "chán", "mệt mỏi", "khóc", "đau lòng", "😭", "😢", "🥲")),  # Thực hiện phần biểu thức/lệnh `("sad", ("buồn", "tủi", "chán", "mệt mỏi", "khóc", "đau lòng"...` trong luồng xử lý này trong `infer_skin_emotion`.
        ("scared", ("sợ", "ghê quá", "kinh quá", "hoảng", "khiếp", "😨", "😱")),  # Thực hiện phần biểu thức/lệnh `("scared", ("sợ", "ghê quá", "kinh quá", "hoảng", "khiếp", "😨...` trong luồng xử lý này trong `infer_skin_emotion`.
        ("angry", ("bực", "giận", "ức chế", "cáu", "tức quá", "điên", "😡", "😤")),  # Thực hiện phần biểu thức/lệnh `("angry", ("bực", "giận", "ức chế", "cáu", "tức quá", "điên",...` trong luồng xử lý này trong `infer_skin_emotion`.
        ("shy", ("ngại", "quê quá", "xấu hổ", "thẹn", "😳")),  # Thực hiện phần biểu thức/lệnh `("shy", ("ngại", "quê quá", "xấu hổ", "thẹn", "😳"))` trong luồng xử lý này trong `infer_skin_emotion`.
        ("proud", ("flex", "đỉnh chưa", "tui giỏi", "tự hào", "pro quá", "😎")),  # Thực hiện phần biểu thức/lệnh `("proud", ("flex", "đỉnh chưa", "tui giỏi", "tự hào", "pro qu...` trong luồng xử lý này trong `infer_skin_emotion`.
        ("touched", ("cảm động", "xúc động", "rưng rưng", "🥹")),  # Thực hiện phần biểu thức/lệnh `("touched", ("cảm động", "xúc động", "rưng rưng", "🥹"))` trong luồng xử lý này trong `infer_skin_emotion`.
        ("silly", ("lú", "ngơ", "ngốc", "não cá vàng", "ảo ma", "🤪")),  # Thực hiện phần biểu thức/lệnh `("silly", ("lú", "ngơ", "ngốc", "não cá vàng", "ảo ma", "🤪"))` trong luồng xử lý này trong `infer_skin_emotion`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `infer_skin_emotion`.
    for emotion, keywords in rules:  # Lặp qua `rules`; mỗi lượt đưa phần tử vào biến `emotion, keywords` để xử lý trong `infer_skin_emotion`.
        if any(keyword in t for keyword in keywords):  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `any(keyword in t for keyword in keywords)` trong `infer_skin_emotion`.
            return emotion  # Trả `emotion` về cho nơi gọi hàm làm kết quả đầu ra trong `infer_skin_emotion`.
    return "default"  # Trả `"default"` về cho nơi gọi hàm làm kết quả đầu ra trong `infer_skin_emotion`.


def extract_skin_marker(text: str) -> tuple[str | None, str]:  # Khai báo hàm `extract_skin_marker` để xử lý chức năng `extract_skin_marker` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `extract_skin_marker`.
    raw = str(text or "")  # Gán giá trị `str(text or "")` vào biến `raw` để dùng ở các bước tiếp theo trong `extract_skin_marker`.
    match = SKIN_MARKER_RE.search(raw)  # Gán giá trị `SKIN_MARKER_RE.search(raw)` vào biến `match` để dùng ở các bước tiếp theo trong `extract_skin_marker`.
    emotion = match.group(1).lower() if match else None  # Chuyển văn bản về chữ thường để so sánh/nhận diện không phân biệt hoa thường trong `extract_skin_marker`.
    cleaned = SKIN_MARKER_RE.sub(" ", raw)  # Gán giá trị `SKIN_MARKER_RE.sub(" ", raw)` vào biến `cleaned` để dùng ở các bước tiếp theo trong `extract_skin_marker`.
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `cleaned` trong `extract_skin_marker`.
    return emotion, cleaned  # Trả `emotion, cleaned` về cho nơi gọi hàm làm kết quả đầu ra trong `extract_skin_marker`.


class ClientTurn(BaseModel):  # Khai báo lớp `ClientTurn` để gom các trường dữ liệu và phương thức liên quan trong `ClientTurn`.
    """Một lượt hội thoại do trình duyệt tự giải mã và gửi kèm khi bật chế độ riêng tư."""
    role: Literal["user", "assistant"]  # Khai báo trường/khóa `role` và giá trị hoặc kiểu dữ liệu đi kèm trong `ClientTurn`.
    text: str = Field(default="", max_length=4000)  # Khai báo trường/khóa `text` và giá trị hoặc kiểu dữ liệu đi kèm trong `ClientTurn`.


class ChatRequest(BaseModel):  # Khai báo lớp `ChatRequest` để gom các trường dữ liệu và phương thức liên quan trong `ChatRequest`.
    context_epoch: int = Field(default=0, ge=0, le=1_000_000_000)  # Metadata đồng bộ ngữ cảnh, không phải quyền do client tự xác nhận.
    message: str = Field(min_length=1, max_length=5000)  # Khai báo trường/khóa `message` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    top_k: int = Field(default=3, ge=1, le=5)  # Khai báo trường/khóa `top_k` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    persona_type: str = Field(default="female", max_length=40)  # Khai báo trường/khóa `persona_type` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    persona_id: str | None = Field(default=None, max_length=80)  # Khai báo trường/khóa `persona_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    persona_instruction: str | None = Field(default=None, max_length=700)  # Khai báo trường/khóa `persona_instruction` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    client_time: str | None = None  # Khai báo trường/khóa `client_time` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    local_hour: int | None = Field(default=None, ge=0, le=23)  # Khai báo trường/khóa `local_hour` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    local_minute: int | None = Field(default=None, ge=0, le=59)  # Khai báo trường/khóa `local_minute` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    timezone: str | None = None  # Khai báo trường/khóa `timezone` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    client_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `client_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    # Optional conversation history ID used by the streaming frontend.
    # Backward-compatible: omitted/null is valid, so the existing /api/chat
    # contract remains unchanged for clients that do not send it.
    conversation_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `conversation_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    # Chế độ riêng tư (Zero-Knowledge): server KHÔNG lưu nguyên văn lượt chat này và không tự đọc
    # lịch sử đã lưu; ngữ cảnh lấy từ client_context do trình duyệt tự giải mã và chủ động gửi.
    private_history: bool = False  # Khai báo trường/khóa `private_history` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    client_context: list[ClientTurn] | None = None  # Khai báo trường/khóa `client_context` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    # Ba trường dưới đây do giao diện (app.js) gửi lên khi người dùng chọn "Cố định theo tôi".
    # Cả ba đều tuỳ chọn: không gửi thì Hân vẫn chạy bình thường như trước (mirror).
    # Giới hạn max_length để chặn dữ liệu quá dài ngay từ cửa vào.
    # Xưng hô cố định từ Cài đặt (tuỳ chọn; thiếu = mirror theo cách người dùng nói).
    addressing_mode: str | None = Field(default=None, max_length=20)  # Khai báo trường/khóa `addressing_mode` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    han_calls_user: str | None = Field(default=None, max_length=24)  # Khai báo trường/khóa `han_calls_user` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.
    user_calls_han: str | None = Field(default=None, max_length=24)  # Khai báo trường/khóa `user_calls_han` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatRequest`.




class AdminUserCreate(BaseModel):  # Khai báo lớp `AdminUserCreate` để gom các trường dữ liệu và phương thức liên quan trong `AdminUserCreate`.
    username: str = Field(min_length=1, max_length=40)  # Khai báo trường/khóa `username` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminUserCreate`.
    password: str = Field(min_length=4, max_length=128)  # Khai báo trường/khóa `password` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminUserCreate`.
    duration_minutes: int = Field(default=30 * 24 * 60, ge=0, le=365 * 24 * 60)  # Khai báo trường/khóa `duration_minutes` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminUserCreate`.
    max_questions: int = Field(default=200, ge=0, le=100000)  # Khai báo trường/khóa `max_questions` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminUserCreate`.
    approved: bool = True  # Khai báo trường/khóa `approved` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminUserCreate`.


class AdminUserLimits(BaseModel):  # Khai báo lớp `AdminUserLimits` để gom các trường dữ liệu và phương thức liên quan trong `AdminUserLimits`.
    duration_minutes: int | None = Field(default=None, ge=0, le=365 * 24 * 60)  # Khai báo trường/khóa `duration_minutes` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminUserLimits`.
    max_questions: int | None = Field(default=None, ge=0, le=100000)  # Khai báo trường/khóa `max_questions` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminUserLimits`.
    active: bool | None = None  # Khai báo trường/khóa `active` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminUserLimits`.


class AdminMessageCreate(BaseModel):  # Khai báo lớp `AdminMessageCreate` để gom các trường dữ liệu và phương thức liên quan trong `AdminMessageCreate`.
    text: str = Field(min_length=1, max_length=5000)  # Khai báo trường/khóa `text` và giá trị hoặc kiểu dữ liệu đi kèm trong `AdminMessageCreate`.


class ProfileUpdateRequest(BaseModel):  # Khai báo lớp `ProfileUpdateRequest` để gom các trường dữ liệu và phương thức liên quan trong `ProfileUpdateRequest`.
    display_name: str = Field(default="", max_length=60)  # Khai báo trường/khóa `display_name` và giá trị hoặc kiểu dữ liệu đi kèm trong `ProfileUpdateRequest`.
    avatar_data_url: str | None = Field(default=None, max_length=750_000)  # Khai báo trường/khóa `avatar_data_url` và giá trị hoặc kiểu dữ liệu đi kèm trong `ProfileUpdateRequest`.


class ConversationCreateRequest(BaseModel):  # Khai báo lớp `ConversationCreateRequest` để gom các trường dữ liệu và phương thức liên quan trong `ConversationCreateRequest`.
    title: str = Field(default="Cuộc trò chuyện mới", max_length=120)  # Khai báo trường/khóa `title` và giá trị hoặc kiểu dữ liệu đi kèm trong `ConversationCreateRequest`.
    # Chế độ riêng tư: tiêu đề do trình duyệt mã hóa (zk1.…), server không đọc được.
    title_ciphertext: str | None = Field(default=None, max_length=4000)  # Khai báo trường/khóa `title_ciphertext` và giá trị hoặc kiểu dữ liệu đi kèm trong `ConversationCreateRequest`.


class ConversationMessageRequest(BaseModel):  # Khai báo lớp `ConversationMessageRequest` để gom các trường dữ liệu và phương thức liên quan trong `ConversationMessageRequest`.
    role: Literal["user", "assistant"] = "user"  # Khai báo trường/khóa `role` và giá trị hoặc kiểu dữ liệu đi kèm trong `ConversationMessageRequest`.
    text: str | None = Field(default=None, max_length=12_000)  # Khai báo trường/khóa `text` và giá trị hoặc kiểu dữ liệu đi kèm trong `ConversationMessageRequest`.
    # Chế độ riêng tư: nội dung do trình duyệt mã hóa; server chỉ lưu, không giải mã.
    ciphertext: str | None = Field(default=None, max_length=60_000)  # Khai báo trường/khóa `ciphertext` và giá trị hoặc kiểu dữ liệu đi kèm trong `ConversationMessageRequest`.


class GardenStateRequest(BaseModel):  # Khai báo lớp `GardenStateRequest` để gom các trường dữ liệu và phương thức liên quan trong `GardenStateRequest`.
    state: dict[str, Any] = Field(default_factory=dict)  # Khai báo trường/khóa `state` và giá trị hoặc kiểu dữ liệu đi kèm trong `GardenStateRequest`.
    patch: dict[str, Any] | None = None  # Khai báo trường/khóa `patch` và giá trị hoặc kiểu dữ liệu đi kèm trong `GardenStateRequest`.
    expected_revision: int | None = Field(default=None, ge=0)  # Client phải nêu phiên bản server đã đọc, không dùng giờ máy để đoán mới/cũ.


class GreetingRequest(BaseModel):  # Khai báo lớp `GreetingRequest` để gom các trường dữ liệu và phương thức liên quan trong `GreetingRequest`.
    persona_type: str = Field(default="female", max_length=40)  # Khai báo trường/khóa `persona_type` và giá trị hoặc kiểu dữ liệu đi kèm trong `GreetingRequest`.
    persona_id: str | None = Field(default=None, max_length=80)  # Khai báo trường/khóa `persona_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `GreetingRequest`.
    persona_instruction: str | None = Field(default=None, max_length=700)  # Khai báo trường/khóa `persona_instruction` và giá trị hoặc kiểu dữ liệu đi kèm trong `GreetingRequest`.
    client_time: str | None = None  # Khai báo trường/khóa `client_time` và giá trị hoặc kiểu dữ liệu đi kèm trong `GreetingRequest`.
    local_hour: int | None = Field(default=None, ge=0, le=23)  # Khai báo trường/khóa `local_hour` và giá trị hoặc kiểu dữ liệu đi kèm trong `GreetingRequest`.
    local_minute: int | None = Field(default=None, ge=0, le=59)  # Khai báo trường/khóa `local_minute` và giá trị hoặc kiểu dữ liệu đi kèm trong `GreetingRequest`.
    timezone: str | None = None  # Khai báo trường/khóa `timezone` và giá trị hoặc kiểu dữ liệu đi kèm trong `GreetingRequest`.


class ChatResponse(BaseModel):  # Khai báo lớp `ChatResponse` để gom các trường dữ liệu và phương thức liên quan trong `ChatResponse`.
    ok: bool = True  # Khai báo trường/khóa `ok` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    reply: str  # Khai báo trường/khóa `reply` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    persona_id: str | None = None  # Khai báo trường/khóa `persona_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    persona_type: str = "female"  # Khai báo trường/khóa `persona_type` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    emotion: str = "default"  # Khai báo trường/khóa `emotion` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    mode: str = "normal"  # Khai báo trường/khóa `mode` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    rag_contexts: list[str] = Field(default_factory=list)  # Khai báo trường/khóa `rag_contexts` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    evidence: list[dict[str, Any]] = Field(default_factory=list)  # Khai báo trường/khóa `evidence` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    model: str  # Khai báo trường/khóa `model` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    safety_level: str = "none"  # Khai báo trường/khóa `safety_level` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    safety_tier: str = "none"  # Khai báo trường/khóa `safety_tier` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    safety_score: int = 0  # Khai báo trường/khóa `safety_score` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    rewrite_locked: bool = False  # Khai báo trường/khóa `rewrite_locked` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    crisis_ui_required: bool = False  # Khai báo trường/khóa `crisis_ui_required` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    crisis_alert: bool = False  # Khai báo trường/khóa `crisis_alert` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    grounded: bool | None = None  # Khai báo trường/khóa `grounded` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    relevant: bool | None = None  # Khai báo trường/khóa `relevant` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    fallback_used: bool = False  # Khai báo trường/khóa `fallback_used` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    latency_ms: float | None = None  # Khai báo trường/khóa `latency_ms` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    safety: dict[str, Any] = Field(default_factory=dict)  # Khai báo trường/khóa `safety` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.
    meta: dict[str, Any] = Field(default_factory=dict)  # Khai báo trường/khóa `meta` và giá trị hoặc kiểu dữ liệu đi kèm trong `ChatResponse`.


class VisionRequest(BaseModel):  # Khai báo lớp `VisionRequest` để gom các trường dữ liệu và phương thức liên quan trong `VisionRequest`.
    # Base64 của ảnh JPEG/PNG chụp từ webcam — chấp nhận cả có/không tiền tố
    # "data:image/...;base64,". Giới hạn ~4MB base64 (tương đương ảnh nén
    # vừa phải) để tránh request quá nặng làm chậm/nghẽn backend.
    image_base64: str = Field(min_length=10, max_length=6_000_000)  # Khai báo trường/khóa `image_base64` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    message: str = Field(default="", max_length=1000)  # Khai báo trường/khóa `message` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    persona_type: str = Field(default="female", max_length=40)  # Khai báo trường/khóa `persona_type` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    persona_id: str | None = Field(default=None, max_length=80)  # Khai báo trường/khóa `persona_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    persona_instruction: str | None = Field(default=None, max_length=700)  # Khai báo trường/khóa `persona_instruction` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    client_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `client_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    live_session_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `live_session_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    conversation_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `conversation_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    # Giống ChatRequest: để chat có ảnh / camera cũng giữ đúng xưng hô người dùng đã chọn.
    # Xưng hô cố định từ Cài đặt (tuỳ chọn).
    addressing_mode: str | None = Field(default=None, max_length=20)  # Khai báo trường/khóa `addressing_mode` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    han_calls_user: str | None = Field(default=None, max_length=24)  # Khai báo trường/khóa `han_calls_user` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.
    user_calls_han: str | None = Field(default=None, max_length=24)  # Khai báo trường/khóa `user_calls_han` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionRequest`.


class VisionResponse(BaseModel):  # Khai báo lớp `VisionResponse` để gom các trường dữ liệu và phương thức liên quan trong `VisionResponse`.
    reply: str  # Khai báo trường/khóa `reply` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.
    emotion: str = "default"  # Khai báo trường/khóa `emotion` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.
    model: str  # Khai báo trường/khóa `model` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.
    safety_level: str = "none"  # Khai báo trường/khóa `safety_level` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.
    safety_tier: str = "none"  # Khai báo trường/khóa `safety_tier` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.
    safety_score: int = 0  # Khai báo trường/khóa `safety_score` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.
    rewrite_locked: bool = False  # Khai báo trường/khóa `rewrite_locked` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.
    crisis_ui_required: bool = False  # Khai báo trường/khóa `crisis_ui_required` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.
    crisis_alert: bool = False  # Khai báo trường/khóa `crisis_alert` và giá trị hoặc kiểu dữ liệu đi kèm trong `VisionResponse`.


class STTRequest(BaseModel):  # Khai báo lớp `STTRequest` để gom các trường dữ liệu và phương thức liên quan trong `STTRequest`.
    # Base64 của file âm thanh ghi từ mic trình duyệt (webm/ogg/mp4/wav/mp3),
    # chấp nhận cả có/không tiền tố "data:audio/...;base64,". Groq giới hạn
    # 25MB/file trên tier free -> giới hạn base64 ở mức an toàn dưới đó.
    audio_base64: str = Field(min_length=10, max_length=34_000_000)  # Khai báo trường/khóa `audio_base64` và giá trị hoặc kiểu dữ liệu đi kèm trong `STTRequest`.
    mime_type: str = Field(default="audio/webm", max_length=60)  # Khai báo trường/khóa `mime_type` và giá trị hoặc kiểu dữ liệu đi kèm trong `STTRequest`.
    client_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `client_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `STTRequest`.


class STTResponse(BaseModel):  # Khai báo lớp `STTResponse` để gom các trường dữ liệu và phương thức liên quan trong `STTResponse`.
    text: str  # Khai báo trường/khóa `text` và giá trị hoặc kiểu dữ liệu đi kèm trong `STTResponse`.
    language: str | None = None  # Khai báo trường/khóa `language` và giá trị hoặc kiểu dữ liệu đi kèm trong `STTResponse`.
    model: str  # Khai báo trường/khóa `model` và giá trị hoặc kiểu dữ liệu đi kèm trong `STTResponse`.


class KnowledgeAddRequest(BaseModel):  # Khai báo lớp `KnowledgeAddRequest` để gom các trường dữ liệu và phương thức liên quan trong `KnowledgeAddRequest`.
    topic: str = Field(min_length=1, max_length=200)  # Khai báo trường/khóa `topic` và giá trị hoặc kiểu dữ liệu đi kèm trong `KnowledgeAddRequest`.
    keywords: str = Field(default="", max_length=1000)  # Khai báo trường/khóa `keywords` và giá trị hoặc kiểu dữ liệu đi kèm trong `KnowledgeAddRequest`.
    content: str = Field(min_length=1, max_length=20000)  # Khai báo trường/khóa `content` và giá trị hoặc kiểu dữ liệu đi kèm trong `KnowledgeAddRequest`.


class PanicRequest(BaseModel):  # Khai báo lớp `PanicRequest` để gom các trường dữ liệu và phương thức liên quan trong `PanicRequest`.
    client_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `client_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `PanicRequest`.
    note: str = Field(  # Khai báo trường/khóa `note` và giá trị hoặc kiểu dữ liệu đi kèm trong `PanicRequest`.
        default="Người dùng bấm nút hỗ trợ khẩn cấp.",  # Gán giá trị `"Người dùng bấm nút hỗ trợ khẩn cấp."` vào biến `default` để dùng ở các bước tiếp theo trong `PanicRequest`.
        max_length=500,  # Gán giá trị `500` vào biến `max_length` để dùng ở các bước tiếp theo trong `PanicRequest`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `PanicRequest`.
    # "ai_chat": cần Hân trò chuyện xoa dịu ngay.
    # "hotline": cần kết nối khẩn cấp thực tế (chuyên gia/đường dây nóng).
    mode: Literal["ai_chat", "hotline"] = "ai_chat"  # Khai báo trường/khóa `mode` và giá trị hoặc kiểu dữ liệu đi kèm trong `PanicRequest`.


class DassRequest(BaseModel):  # Khai báo lớp `DassRequest` để gom các trường dữ liệu và phương thức liên quan trong `DassRequest`.
    answers: list[int] = Field(min_length=21, max_length=21)  # Khai báo trường/khóa `answers` và giá trị hoặc kiểu dữ liệu đi kèm trong `DassRequest`.
    client_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `client_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `DassRequest`.


class ReportRequest(BaseModel):  # Khai báo lớp `ReportRequest` để gom các trường dữ liệu và phương thức liên quan trong `ReportRequest`.
    title: str = Field(default="Báo cáo Trương Gia Hân", max_length=120)  # Khai báo trường/khóa `title` và giá trị hoặc kiểu dữ liệu đi kèm trong `ReportRequest`.
    client_id: str | None = Field(default=None, max_length=120)  # Khai báo trường/khóa `client_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `ReportRequest`.
    scores: dict[str, int] = Field(default_factory=dict)  # Khai báo trường/khóa `scores` và giá trị hoặc kiểu dữ liệu đi kèm trong `ReportRequest`.
    note: str = Field(default="", max_length=2000)  # Khai báo trường/khóa `note` và giá trị hoặc kiểu dữ liệu đi kèm trong `ReportRequest`.


DASS_DOMAINS = {  # Gán giá trị `{` vào biến `DASS_DOMAINS` để dùng ở các bước tiếp theo.
    "depression": [2, 4, 9, 12, 15, 16, 20],  # Thiết lập trường `depression` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "anxiety": [1, 3, 6, 8, 14, 18, 19],  # Thiết lập trường `anxiety` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "stress": [0, 5, 7, 10, 11, 13, 17],  # Thiết lập trường `stress` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


def score_dass21(answers: list[int]) -> dict[str, int]:  # Khai báo hàm `score_dass21` để xử lý chức năng `score_dass21` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `score_dass21`.
    clean = [max(0, min(3, int(value))) for value in answers]  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `score_dass21`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `score_dass21`.
        domain: sum(clean[index] for index in indices) * 2  # Khai báo trường/khóa `domain` và giá trị hoặc kiểu dữ liệu đi kèm trong `score_dass21`.
        for domain, indices in DASS_DOMAINS.items()  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `score_dass21`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `score_dass21`.


# --------------------------------------------------------------------------
# DASS-21 — Phân loại mức độ + màu sắc trực quan (chuẩn ngưỡng điểm DASS-21,
# áp dụng sau khi đã nhân hệ số 2). Thứ tự LEVEL_ORDER dùng để so sánh mức độ
# nặng nhất giữa 3 thang đo.
# --------------------------------------------------------------------------
LEVEL_ORDER = ["normal", "mild", "moderate", "severe", "extremely_severe"]  # Gán giá trị `["normal", "mild", "moderate", "severe", "ext...` vào biến `LEVEL_ORDER` để dùng ở các bước tiếp theo.

LEVEL_LABELS_VI = {  # Gán giá trị `{` vào biến `LEVEL_LABELS_VI` để dùng ở các bước tiếp theo.
    "normal": "Bình thường",  # Thiết lập trường `normal` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "mild": "Nhẹ",  # Thiết lập trường `mild` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "moderate": "Vừa",  # Thiết lập trường `moderate` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "severe": "Nặng",  # Thiết lập trường `severe` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "extremely_severe": "Rất nặng",  # Thiết lập trường `extremely_severe` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# Mã màu tối ưu cho nền Dark Mode (đủ độ sáng/tương phản để nổi bật).
LEVEL_COLORS = {  # Gán giá trị `{` vào biến `LEVEL_COLORS` để dùng ở các bước tiếp theo.
    "normal": "#34d399",         # xanh lá
    "mild": "#facc15",           # vàng
    "moderate": "#fb923c",       # cam
    "severe": "#f87171",         # đỏ nhạt
    "extremely_severe": "#dc2626",  # đỏ đậm
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# (ngưỡng_trên, mức_độ) — duyệt theo thứ tự tăng dần, điểm <= ngưỡng thì nhận
# mức đó; vượt ngưỡng cuối cùng -> extremely_severe.
DASS21_THRESHOLDS: dict[str, list[tuple[int, str]]] = {  # Khai báo trường/khóa `DASS21_THRESHOLDS` và giá trị hoặc kiểu dữ liệu đi kèm.
    "depression": [(9, "normal"), (13, "mild"), (20, "moderate"), (27, "severe")],  # Thiết lập trường `depression` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "anxiety": [(7, "normal"), (9, "mild"), (14, "moderate"), (19, "severe")],  # Thiết lập trường `anxiety` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "stress": [(14, "normal"), (18, "mild"), (25, "moderate"), (33, "severe")],  # Thiết lập trường `stress` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


def classify_domain_score(domain: str, score: int) -> str:  # Khai báo hàm `classify_domain_score` để nhận diện và phân loại trường hợp đầu vào; phần thân bên dưới thực hiện công việc này trong `classify_domain_score`.
    for threshold, level in DASS21_THRESHOLDS[domain]:  # Lặp qua `DASS21_THRESHOLDS[domain]`; mỗi lượt đưa phần tử vào biến `threshold, level` để xử lý trong `classify_domain_score`.
        if score <= threshold:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `score <= threshold` trong `classify_domain_score`.
            return level  # Trả `level` về cho nơi gọi hàm làm kết quả đầu ra trong `classify_domain_score`.
    return "extremely_severe"  # Trả `"extremely_severe"` về cho nơi gọi hàm làm kết quả đầu ra trong `classify_domain_score`.


def classify_dass21(scores: dict[str, int]) -> dict[str, dict[str, Any]]:  # Khai báo hàm `classify_dass21` để nhận diện và phân loại trường hợp đầu vào; phần thân bên dưới thực hiện công việc này trong `classify_dass21`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `classify_dass21`.
        domain: {  # Khai báo trường/khóa `domain` và giá trị hoặc kiểu dữ liệu đi kèm trong `classify_dass21`.
            "score": score,  # Thiết lập trường `score` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `classify_dass21`.
            "level": (level := classify_domain_score(domain, score)),  # Thiết lập trường `level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `classify_dass21`.
            "label": LEVEL_LABELS_VI[level],  # Thiết lập trường `label` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `classify_dass21`.
            "color": LEVEL_COLORS[level],  # Thiết lập trường `color` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `classify_dass21`.
        }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `classify_dass21`.
        for domain, score in scores.items()  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `classify_dass21`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `classify_dass21`.


def most_severe_level(levels: dict[str, dict[str, Any]]) -> str:  # Khai báo hàm `most_severe_level` để xử lý chức năng `most_severe_level` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `most_severe_level`.
    if not levels:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not levels` trong `most_severe_level`.
        return "normal"  # Trả `"normal"` về cho nơi gọi hàm làm kết quả đầu ra trong `most_severe_level`.
    return max(  # Trả `max(` về cho nơi gọi hàm làm kết quả đầu ra trong `most_severe_level`.
        (item["level"] for item in levels.values()),  # Thực hiện phần biểu thức/lệnh `(item["level"] for item in levels.values())` trong luồng xử lý này trong `most_severe_level`.
        key=LEVEL_ORDER.index,  # Gán giá trị `LEVEL_ORDER.index` vào biến `key` để dùng ở các bước tiếp theo trong `most_severe_level`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `most_severe_level`.


# --------------------------------------------------------------------------
# Gợi ý tự chăm sóc tức thời — chọn theo mức độ NẶNG NHẤT trong 3 thang đo.
# --------------------------------------------------------------------------
SELF_CARE_LIBRARY: dict[str, list[dict[str, Any]]] = {  # Khai báo trường/khóa `SELF_CARE_LIBRARY` và giá trị hoặc kiểu dữ liệu đi kèm.
    "normal": [  # Thiết lập trường `normal` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Duy trì nhịp sinh hoạt tốt",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 5,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Cậu đang ổn — cứ giữ đều giấc ngủ, vận động nhẹ và thời gian nghỉ như hiện tại nhé.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Có thể dành 5 phút mỗi ngày để viết lại 1 điều khiến cậu thấy ổn hôm nay.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    "mild": [  # Thiết lập trường `mild` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Thở hộp (Box Breathing)",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 3,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Hít vào chậm trong 4 giây.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Giữ hơi thở trong 4 giây.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Thở ra chậm trong 4 giây.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Giữ phổi rỗng trong 4 giây, rồi lặp lại chu kỳ 4-6 lần.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Tạm dừng 1 phút",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 1,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Đặt điện thoại xuống, thả lỏng vai và hàm.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Hít thở tự nhiên và chỉ tập trung vào cảm giác hơi thở đi qua mũi.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    "moderate": [  # Thiết lập trường `moderate` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Grounding 5-4-3-2-1",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 5,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Gọi tên 5 thứ cậu đang NHÌN thấy xung quanh.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Gọi tên 4 thứ cậu đang CHẠM/CẢM nhận được.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Gọi tên 3 âm thanh cậu đang NGHE thấy.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Gọi tên 2 mùi cậu có thể NGỬI thấy.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Gọi tên 1 vị cậu đang cảm nhận được (hoặc 1 điều cậu thích ở bản thân).",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Thở hộp (Box Breathing)",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 3,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Hít vào 4 giây — giữ 4 giây — thở ra 4 giây — giữ 4 giây.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Lặp lại 6-8 chu kỳ cho tới khi nhịp tim chậm lại.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Viết ra điều đang lo lắng",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 5,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Viết tự do trong 5 phút, không cần đúng ngữ pháp, chỉ cần trút hết ra giấy.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Sau đó khoanh tròn 1 việc nhỏ nhất cậu có thể làm ngay hôm nay.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    "severe": [  # Thiết lập trường `severe` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Grounding 5-4-3-2-1 (ưu tiên ngay)",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 5,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Gọi tên lần lượt 5-4-3-2-1 điều cậu nhìn/chạm/nghe/ngửi/nếm được ngay lúc này.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Làm chậm rãi, không vội — mục tiêu là đưa cậu về hiện tại.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Tìm một người tin tưởng ngay bây giờ",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 2,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Nhắn tin hoặc gọi cho một người lớn/bạn bè cậu tin tưởng, chỉ cần nói 'mình đang không ổn'.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Nếu không có ai ở gần, hãy cân nhắc dùng nút Hỗ trợ khẩn cấp bên dưới.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    "extremely_severe": [  # Thiết lập trường `extremely_severe` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Ưu tiên an toàn trước tiên",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 2,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Đừng ở một mình lúc này — tìm ngay người lớn hoặc người cậu tin tưởng ở gần.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Nếu có nguy hiểm tức thời, hãy liên hệ dịch vụ khẩn cấp hoặc dùng nút Hỗ trợ khẩn cấp bên dưới ngay.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị.
            "title": "Grounding trong lúc chờ hỗ trợ",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "duration_minutes": 3,  # Thiết lập trường `duration_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
            "steps": [  # Thiết lập trường `steps` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
                "Gọi tên 5 thứ cậu nhìn thấy, 4 thứ cậu chạm được, 3 âm thanh cậu nghe thấy.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
                "Thở chậm, không cần đếm nhịp — chỉ cần thở ra dài hơn hít vào.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


def get_self_care(level: str) -> list[dict[str, Any]]:  # Khai báo hàm `get_self_care` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `get_self_care`.
    return SELF_CARE_LIBRARY.get(level, SELF_CARE_LIBRARY["normal"])  # Trả `SELF_CARE_LIBRARY.get(level, SELF_CARE_LIBRARY["normal"])` về cho nơi gọi hàm làm kết quả đầu ra trong `get_self_care`.


# --------------------------------------------------------------------------
# Lịch sử DASS-21 — lưu theo client (hash) để vẽ biểu đồ xu hướng qua các
# lần đánh giá. File JSON riêng, cùng cơ chế ghi an toàn (tmp + replace) như
# memory.json.
# --------------------------------------------------------------------------
DASS_HISTORY_FILE = DATA_DIR / "dass_history.json"  # Gán giá trị `DATA_DIR / "dass_history.json"` vào biến `DASS_HISTORY_FILE` để dùng ở các bước tiếp theo.
_DASS_HISTORY_LOCK = threading.RLock()  # Gán giá trị `threading.RLock()` vào biến `_DASS_HISTORY_LOCK` để dùng ở các bước tiếp theo.
DASS_HISTORY_MAX_ENTRIES = 50  # Gán giá trị `50` vào biến `DASS_HISTORY_MAX_ENTRIES` để dùng ở các bước tiếp theo.


def _read_dass_history() -> dict[str, Any]:  # Khai báo hàm `_read_dass_history` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `_read_dass_history`.
    with _DASS_HISTORY_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_read_dass_history`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_read_dass_history`.
            return json.loads(DASS_HISTORY_FILE.read_text(encoding="utf-8"))  # Trả `json.loads(DASS_HISTORY_FILE.read_text(encoding="utf-8"))` về cho nơi gọi hàm làm kết quả đầu ra trong `_read_dass_history`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_read_dass_history`.
            return {"users": {}}  # Trả `{"users": {}}` về cho nơi gọi hàm làm kết quả đầu ra trong `_read_dass_history`.


def _write_dass_history(data: dict[str, Any]) -> None:  # Khai báo hàm `_write_dass_history` để ghi/lưu dữ liệu hoặc kết quả; phần thân bên dưới thực hiện công việc này trong `_write_dass_history`.
    with _DASS_HISTORY_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_write_dass_history`.
        temporary = DASS_HISTORY_FILE.with_suffix(".tmp")  # Gán giá trị `DASS_HISTORY_FILE.with_suffix(".tmp")` vào biến `temporary` để dùng ở các bước tiếp theo trong `_write_dass_history`.
        temporary.write_text(  # Gọi `temporary.write_text` để thực hiện chức năng tương ứng trong `_write_dass_history`.
            json.dumps(data, ensure_ascii=False, indent=2),  # Gọi `json.dumps` để thực hiện chức năng tương ứng trong `_write_dass_history`.
            encoding="utf-8",  # Gán giá trị `"utf-8"` vào biến `encoding` để dùng ở các bước tiếp theo trong `_write_dass_history`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_write_dass_history`.
        temporary.replace(DASS_HISTORY_FILE)  # Gọi `temporary.replace` để thực hiện chức năng tương ứng trong `_write_dass_history`.


def save_dass_result(  # Khai báo hàm `save_dass_result` để ghi/lưu dữ liệu hoặc kết quả; phần thân bên dưới thực hiện công việc này trong `save_dass_result`.
    client_id: str | None,  # Tham số `client_id` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm trong `save_dass_result`.
    scores: dict[str, int],  # Tiếp tục khai báo chữ ký hàm và các tham số đầu vào trong `save_dass_result`.
    levels: dict[str, dict[str, Any]],  # Tiếp tục khai báo chữ ký hàm và các tham số đầu vào trong `save_dass_result`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `save_dass_result`.
    entry = {  # Gán giá trị `{` vào biến `entry` để dùng ở các bước tiếp theo trong `save_dass_result`.
        "at": datetime.now(timezone.utc).isoformat(),  # Thiết lập trường `at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `save_dass_result`.
        "scores": scores,  # Thiết lập trường `scores` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `save_dass_result`.
        "levels": {domain: item["level"] for domain, item in levels.items()},  # Thiết lập trường `levels` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `save_dass_result`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `save_dass_result`.

    with _DASS_HISTORY_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `save_dass_result`.
        data = _read_dass_history()  # Gán giá trị `_read_dass_history()` vào biến `data` để dùng ở các bước tiếp theo trong `save_dass_result`.
        users = data.setdefault("users", {})  # Gán giá trị `data.setdefault("users", {})` vào biến `users` để dùng ở các bước tiếp theo trong `save_dass_result`.
        key = _user_key(client_id)  # Gán giá trị `_user_key(client_id)` vào biến `key` để dùng ở các bước tiếp theo trong `save_dass_result`.
        history = users.setdefault(key, [])  # Gán giá trị `users.setdefault(key, [])` vào biến `history` để dùng ở các bước tiếp theo trong `save_dass_result`.
        history.append(entry)  # Thêm một phần tử vào cuối danh sách hiện tại trong `save_dass_result`.
        users[key] = history[-DASS_HISTORY_MAX_ENTRIES:]  # Thực hiện phần biểu thức/lệnh `users[key] = history[-DASS_HISTORY_MAX_ENTRIES:]` trong luồng xử lý này trong `save_dass_result`.
        _write_dass_history(data)  # Gọi `_write_dass_history` để thực hiện chức năng tương ứng trong `save_dass_result`.

    return entry  # Trả `entry` về cho nơi gọi hàm làm kết quả đầu ra trong `save_dass_result`.


def get_dass_history(client_id: str | None) -> list[dict[str, Any]]:  # Khai báo hàm `get_dass_history` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `get_dass_history`.
    data = _read_dass_history()  # Gán giá trị `_read_dass_history()` vào biến `data` để dùng ở các bước tiếp theo trong `get_dass_history`.
    return data.get("users", {}).get(_user_key(client_id), [])  # Trả `data.get("users", {}).get(_user_key(client_id), [])` về cho nơi gọi hàm làm kết quả đầu ra trong `get_dass_history`.


# --------------------------------------------------------------------------
# ĐÊM 2 — Khởi tạo Self-RAG Agent (LangGraph) MỘT LẦN DUY NHẤT lúc module
# được nạp. Đặt ở đây (SAU get_dass_history, assess_crisis, write_alert,
# dispatch_multichannel_alert, key_manager, SYSTEM_PROMPT... đã được định
# nghĩa) để tất cả phụ thuộc truyền vào RagAgentDeps đều đã tồn tại.
#
# Toàn bộ hàm truyền vào đây là hàm GỐC của Đêm 1 — tac_nhan_tu_suy_luan.py chỉ GỌI
# chúng, không sửa đổi hành vi bên trong.
# --------------------------------------------------------------------------
