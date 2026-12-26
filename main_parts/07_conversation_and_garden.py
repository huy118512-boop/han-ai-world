def _conversation_context_for(username: str, conversation_id: str | None,  # Khai báo hàm `_conversation_context_for` để xử lý chức năng `_conversation_context_for` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_conversation_context_for`.
                              question: str = "") -> dict[str, Any] | None:  # Tham số `question` nhận dữ liệu kiểu `str` từ nơi gọi hàm; mặc định là `"") -> dict[str, Any] | None:` trong `_conversation_context_for`.
    """Ngữ cảnh của ĐÚNG cuộc trò chuyện đang mở: lượt gần (tầng hoá) + tóm tắt các lượt cũ.

    None chỉ có nghĩa client không gửi conversation_id (tương thích client cũ).
    Đã có ID nhưng tài khoản/ID không đọc được -> fail-closed bằng ngữ cảnh rỗng để tuyệt đối không
    rơi ngược về cuộc trò chuyện khác. v2.127: không còn cắt cứng 450 ký tự/4 lượt; lượt mới nhất giữ gần
    nguyên văn, lượt cũ rơi khỏi cửa sổ được tóm tắt (xem mach_hoi_thoai.py)."""
    empty = {"recent": [], "summary": "", "facts": "", "total_turns": 0}  # Gán giá trị `{"recent": [], "summary": "", "facts": "", "t...` vào biến `empty` để dùng ở các bước tiếp theo trong `_conversation_context_for`.
    if not conversation_id:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not conversation_id` trong `_conversation_context_for`.
        return None  # Trả `None`, nghĩa là không có giá trị kết quả cụ thể trong `_conversation_context_for`.
    if not username:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not username` trong `_conversation_context_for`.
        return empty  # Trả `empty` về cho nơi gọi hàm làm kết quả đầu ra trong `_conversation_context_for`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_conversation_context_for`.
        conversation = CONVERSATION_HISTORY.get(username, str(conversation_id))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_conversation_context_for`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_conversation_context_for`.
        logger.warning("[CONVERSATION][CONTEXT_READ_FAILED]", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_conversation_context_for`.
        return empty  # Trả `empty` về cho nơi gọi hàm làm kết quả đầu ra trong `_conversation_context_for`.
    if not isinstance(conversation, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(conversation, dict)` trong `_conversation_context_for`.
        logger.warning("[CONVERSATION][CONTEXT_NOT_FOUND] conversation_id=%s", str(conversation_id)[:120])  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_conversation_context_for`.
        return empty  # Trả `empty` về cho nơi gọi hàm làm kết quả đầu ra trong `_conversation_context_for`.
    messages = conversation.get("messages") if isinstance(conversation.get("messages"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_conversation_context_for`.
    messages = [m for m in messages if isinstance(m, dict) and "ct" not in m]  # bản mã server không đọc được
    return build_conversation_context(  # Trả `build_conversation_context(` về cho nơi gọi hàm làm kết quả đầu ra trong `_conversation_context_for`.
        messages,  # Đưa tên/giá trị `messages` vào danh sách tham số hoặc cấu trúc đang khai báo trong `_conversation_context_for`.
        scope=_normalize_username(username) if username else "",  # Gán giá trị `_normalize_username(username) if username els...` vào biến `scope` để dùng ở các bước tiếp theo trong `_conversation_context_for`.
        conversation_id=str(conversation_id),  # Gán giá trị `str(conversation_id)` vào biến `conversation_id` để dùng ở các bước tiếp theo trong `_conversation_context_for`.
        current_question=question,  # Gán giá trị `question` vào biến `current_question` để dùng ở các bước tiếp theo trong `_conversation_context_for`.
        verbatim_turns=DEFAULT_VERBATIM_TURNS,  # Gán giá trị `DEFAULT_VERBATIM_TURNS` vào biến `verbatim_turns` để dùng ở các bước tiếp theo trong `_conversation_context_for`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_conversation_context_for`.


def _recent_turns_for_conversation(username: str, conversation_id: str | None, limit: int | None = None) -> list[dict[str, str]] | None:  # Khai báo hàm `_recent_turns_for_conversation` để xử lý chức năng `_recent_turns_for_conversation` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_recent_turns_for_conversation`.
    """Giữ chữ ký cũ cho nơi khác còn gọi; trả về các lượt gần của đúng cuộc trò chuyện."""  # Docstring mô tả mục đích của hàm/khối này.
    ctx = _conversation_context_for(username, conversation_id)  # Gán giá trị `_conversation_context_for(username, conversat...` vào biến `ctx` để dùng ở các bước tiếp theo trong `_recent_turns_for_conversation`.
    if ctx is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `ctx is None` trong `_recent_turns_for_conversation`.
        return None  # Trả `None`, nghĩa là không có giá trị kết quả cụ thể trong `_recent_turns_for_conversation`.
    recent = ctx["recent"]  # Gán giá trị `ctx["recent"]` vào biến `recent` để dùng ở các bước tiếp theo trong `_recent_turns_for_conversation`.
    if limit:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `limit` trong `_recent_turns_for_conversation`.
        recent = recent[-max(1, min(int(limit), 10)):]  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `_recent_turns_for_conversation`.
    return recent  # Trả `recent` về cho nơi gọi hàm làm kết quả đầu ra trong `_recent_turns_for_conversation`.


_ZK_PREFIX = "zk1."  # Gán giá trị `"zk1."` vào biến `_ZK_PREFIX` để dùng ở các bước tiếp theo.


def _require_zk_envelope(value: str | None, field: str) -> str | None:  # Khai báo hàm `_require_zk_envelope` để xử lý chức năng `_require_zk_envelope` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_require_zk_envelope`.
    """Chỉ nhận chuỗi đúng định dạng zk1.<keyId>.<iv>.<ciphertext>, tránh plaintext lọt vào cột bản mã."""  # Docstring mô tả mục đích của hàm/khối này.
    if not value:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not value` trong `_require_zk_envelope`.
        return None  # Trả `None`, nghĩa là không có giá trị kết quả cụ thể trong `_require_zk_envelope`.
    text = str(value)  # Lưu nội dung đầu vào vào `text` để các bước sau phân tích/xử lý trong `_require_zk_envelope`.
    if not text.startswith(_ZK_PREFIX) or text.count(".") != 3:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not text.startswith(_ZK_PREFIX) or text.count(".") != 3` trong `_require_zk_envelope`.
        raise HTTPException(status_code=422, detail=f"{field} phải là bản mã định dạng zk1.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `_require_zk_envelope`.
    return text  # Trả `text` về cho nơi gọi hàm làm kết quả đầu ra trong `_require_zk_envelope`.


def _client_turns_to_recent(turns: Any) -> list[dict[str, str]]:  # Khai báo hàm `_client_turns_to_recent` để xử lý chức năng `_client_turns_to_recent` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_client_turns_to_recent`.
    """Ghép các lượt user/assistant liên tiếp thành cặp {user, assistant} (cùng dạng memory['recent'])."""  # Docstring mô tả mục đích của hàm/khối này.
    def field(turn: Any, key: str) -> str:  # Khai báo hàm `field` để xử lý chức năng `field` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `field`.
        return str(turn.get(key, "") if isinstance(turn, dict) else getattr(turn, key, "") or "")  # Trả `str(turn.get(key, "") if isinstance(turn, dict) else geta...` về cho nơi gọi hàm làm kết quả đầu ra trong `field`.

    now = datetime.now(timezone.utc).isoformat()  # Gán giá trị `datetime.now(timezone.utc).isoformat()` vào biến `now` để dùng ở các bước tiếp theo trong `_client_turns_to_recent`.
    pairs: list[dict[str, str]] = []  # Khai báo trường/khóa `pairs` và giá trị hoặc kiểu dữ liệu đi kèm trong `_client_turns_to_recent`.
    waiting_user: str | None = None  # Khai báo trường/khóa `waiting_user` và giá trị hoặc kiểu dữ liệu đi kèm trong `_client_turns_to_recent`.
    for turn in list(turns or [])[-12:]:  # Lặp qua `list(turns or [])[-12:]`; mỗi lượt đưa phần tử vào biến `turn` để xử lý trong `_client_turns_to_recent`.
        text = field(turn, "text").strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `text` trong `_client_turns_to_recent`.
        if field(turn, "role") == "user":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `field(turn, "role") == "user"` trong `_client_turns_to_recent`.
            if waiting_user is not None:  # lượt user trước chưa có trả lời
                pairs.append({"at": now, "user": waiting_user[:1200], "assistant": ""})  # Thêm một phần tử vào cuối danh sách hiện tại trong `_client_turns_to_recent`.
            waiting_user = text  # Gán giá trị `text` vào biến `waiting_user` để dùng ở các bước tiếp theo trong `_client_turns_to_recent`.
        else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `_client_turns_to_recent`.
            pairs.append({"at": now, "user": (waiting_user or "")[:1200], "assistant": text[:1600]})  # Thêm một phần tử vào cuối danh sách hiện tại trong `_client_turns_to_recent`.
            waiting_user = None  # Gán giá trị `None` vào biến `waiting_user` để dùng ở các bước tiếp theo trong `_client_turns_to_recent`.
    if waiting_user is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `waiting_user is not None` trong `_client_turns_to_recent`.
        pairs.append({"at": now, "user": waiting_user[:1200], "assistant": ""})  # Thêm một phần tử vào cuối danh sách hiện tại trong `_client_turns_to_recent`.
    return pairs  # Trả `pairs` về cho nơi gọi hàm làm kết quả đầu ra trong `_client_turns_to_recent`.


def _private_turns(request: "ChatRequest") -> list[dict[str, str]] | None:  # Khai báo hàm `_private_turns` để xử lý chức năng `_private_turns` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_private_turns`.
    """None = chế độ thường. Danh sách (kể cả rỗng) = chế độ riêng tư: không bao giờ đọc lịch sử trên server."""  # Docstring mô tả mục đích của hàm/khối này.
    if not request.private_history:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not request.private_history` trong `_private_turns`.
        return None  # Trả `None`, nghĩa là không có giá trị kết quả cụ thể trong `_private_turns`.
    return _client_turns_to_recent(request.client_context)  # Trả `_client_turns_to_recent(request.client_context)` về cho nơi gọi hàm làm kết quả đầu ra trong `_private_turns`.


def _use_active_conversation_context(memory_obj: dict[str, Any], username: str, conversation_id: str | None,  # Khai báo hàm `_use_active_conversation_context` để xử lý chức năng `_use_active_conversation_context` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_use_active_conversation_context`.
                                     question: str = "",  # Tham số `question` nhận dữ liệu kiểu `str` từ nơi gọi hàm; mặc định là `""` trong `_use_active_conversation_context`.
                                     client_turns: list[dict[str, str]] | None = None) -> None:  # Tiếp tục khai báo chữ ký hàm và các tham số đầu vào trong `_use_active_conversation_context`.
    """Không để last turns hoặc memory-search của cuộc trò chuyện khác làm lệch câu trả lời.

    Đặt `recent` (tầng hoá), `conversation_summary` (tóm tắt lượt cũ) và cờ `conversation_scoped` để các
    lớp phía sau (RAG agent, legacy, fallback) biết không cần/không được cắt thêm hay trộn thêm."""
    if client_turns is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `client_turns is not None` trong `_use_active_conversation_context`.
        # Chế độ riêng tư: ngữ cảnh do trình duyệt tự giải mã và gửi lên; server không đọc lịch sử đã lưu.
        ctx = {"recent": client_turns, "summary": "", "facts": "", "total_turns": len(client_turns)}  # Gán giá trị `{"recent": client_turns, "summary": "", "fact...` vào biến `ctx` để dùng ở các bước tiếp theo trong `_use_active_conversation_context`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `_use_active_conversation_context`.
        ctx = _conversation_context_for(username, conversation_id, question)  # Gán giá trị `_conversation_context_for(username, conversat...` vào biến `ctx` để dùng ở các bước tiếp theo trong `_use_active_conversation_context`.
    if ctx is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `ctx is None` trong `_use_active_conversation_context`.
        return  # backward-compatible cho client chưa gửi conversation_id
    memory_obj["recent"] = ctx["recent"]  # Thực hiện phần biểu thức/lệnh `memory_obj["recent"] = ctx["recent"]` trong luồng xử lý này trong `_use_active_conversation_context`.
    memory_obj["conversation_summary"] = ctx["summary"]  # Thực hiện phần biểu thức/lệnh `memory_obj["conversation_summary"] = ctx["summary"]` trong luồng xử lý này trong `_use_active_conversation_context`.
    memory_obj["conversation_facts"] = ctx.get("facts", "")  # Thực hiện phần biểu thức/lệnh `memory_obj["conversation_facts"] = ctx.get("facts", "")` trong luồng xử lý này trong `_use_active_conversation_context`.
    memory_obj["conversation_scoped"] = True  # Thực hiện phần biểu thức/lệnh `memory_obj["conversation_scoped"] = True` trong luồng xử lý này trong `_use_active_conversation_context`.
    # Search lịch sử dài hạn theo từ khóa có thể kéo trúng một cuộc trò chuyện khác.
    # Giữ facts/preferences lâu dài nhưng không dùng window lịch sử chéo làm ngữ cảnh trực tiếp.
    memory_obj["memory_search"] = []  # Thực hiện phần biểu thức/lệnh `memory_obj["memory_search"] = []` trong luồng xử lý này trong `_use_active_conversation_context`.
    state = dict(memory_obj.get("personality_state") or {})  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_use_active_conversation_context`.
    for key in ("last_user_tone", "user_style", "preferred_address", "recent_messages"):  # Lặp qua `("last_user_tone", "user_style", "prefe...`; mỗi lượt đưa phần tử vào biến `key` để xử lý trong `_use_active_conversation_context`.
        state.pop(key, None)  # Lấy và đồng thời loại bỏ một phần tử/khóa khỏi cấu trúc dữ liệu trong `_use_active_conversation_context`.
    memory_obj["personality_state"] = state  # Thực hiện phần biểu thức/lệnh `memory_obj["personality_state"] = state` trong luồng xử lý này trong `_use_active_conversation_context`.
    safe_memory = DIEU_HANH.loc_ngu_canh(memory_obj)  # Chỉ bỏ cửa sổ chat cũ khi epoch server yêu cầu, không xóa dữ liệu đã lưu.
    memory_obj.update(safe_memory)  # Bản dùng để tạo prompt được cập nhật; object trong kho tài khoản không bị ghi.
    logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_use_active_conversation_context`.
        "[CONVERSATION][CONTEXT_SCOPED] recent_turns=%d summary_chars=%d total_turns=%d engine=%s",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `_use_active_conversation_context`.
        len(ctx["recent"]), len(ctx["summary"]), ctx["total_turns"], CONTEXT_ENGINE_VERSION,  # Gọi `len` để thực hiện chức năng tương ứng trong `_use_active_conversation_context`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_use_active_conversation_context`.


logger.info("[CONTEXT_ENGINE] mach_hoi_thoai version=%s loaded (history by role + rolling summary + turn intent)", CONTEXT_ENGINE_VERSION)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.


def _garden_account_path(user_key: str) -> Path:  # Khai báo hàm `_garden_account_path` để xử lý chức năng `_garden_account_path` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_garden_account_path`.
    digest = hashlib.sha256(user_key.encode("utf-8")).hexdigest()  # Gán giá trị `hashlib.sha256(user_key.encode("utf-8")).hexd...` vào biến `digest` để dùng ở các bước tiếp theo trong `_garden_account_path`.
    folder = DATA_DIR / "garden_state"  # Gán giá trị `DATA_DIR / "garden_state"` vào biến `folder` để dùng ở các bước tiếp theo trong `_garden_account_path`.
    folder.mkdir(parents=True, exist_ok=True)  # Gọi `folder.mkdir` để thực hiện chức năng tương ứng trong `_garden_account_path`.
    return folder / f"{digest}.json"  # Trả `folder / f"{digest}.json"` về cho nơi gọi hàm làm kết quả đầu ra trong `_garden_account_path`.


def _read_garden_local(user_key: str) -> dict[str, Any] | None:  # Khai báo hàm `_read_garden_local` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `_read_garden_local`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_read_garden_local`.
        value = json.loads(_garden_account_path(user_key).read_text(encoding="utf-8"))  # Đọc chuỗi JSON và chuyển thành dữ liệu Python, lưu vào `value` trong `_read_garden_local`.
        return value if isinstance(value, dict) else None  # Trả `value if isinstance(value, dict) else None` về cho nơi gọi hàm làm kết quả đầu ra trong `_read_garden_local`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_read_garden_local`.
        return None  # Trả `None`, nghĩa là không có giá trị kết quả cụ thể trong `_read_garden_local`.


_GARDEN_STATE_LOCK = threading.RLock()  # Gán giá trị `threading.RLock()` vào biến `_GARDEN_STATE_LOCK` để dùng ở các bước tiếp theo.
_GARDEN_STATE_CACHE: dict[str, dict[str, Any]] = {}  # Khai báo trường/khóa `_GARDEN_STATE_CACHE` và giá trị hoặc kiểu dữ liệu đi kèm.
_GARDEN_AI_HINT_CACHE: dict[str, tuple[float, str]] = {}  # Nhớ tạm tóm tắt vườn cho AI: {tài khoản: (hết hạn, đoạn văn)}.


def _load_garden_state(user_key: str, *, refresh_cloud: bool = False) -> dict[str, Any]:  # Khai báo hàm `_load_garden_state` để nạp dữ liệu hoặc cấu hình; phần thân bên dưới thực hiện công việc này trong `_load_garden_state`.
    with _GARDEN_STATE_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_load_garden_state`.
        cached = _GARDEN_STATE_CACHE.get(user_key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_load_garden_state`.
        if cached is not None and not refresh_cloud:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `cached is not None and not refresh_cloud` trong `_load_garden_state`.
            return json.loads(json.dumps(cached, ensure_ascii=False))  # Trả `json.loads(json.dumps(cached, ensure_ascii=False))` về cho nơi gọi hàm làm kết quả đầu ra trong `_load_garden_state`.
        local = _read_garden_local(user_key)  # Gán giá trị `_read_garden_local(user_key)` vào biến `local` để dùng ở các bước tiếp theo trong `_load_garden_state`.
        cloud = None  # Gán giá trị `None` vào biến `cloud` để dùng ở các bước tiếp theo trong `_load_garden_state`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_load_garden_state`.
            cloud = cloud_sync.pull_user_json(user_key, "garden_state")  # Gán giá trị `cloud_sync.pull_user_json(user_key, "garden_s...` vào biến `cloud` để dùng ở các bước tiếp theo trong `_load_garden_state`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_load_garden_state`.
            logger.warning("[GARDEN][CLOUD_READ_FAILED]", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_load_garden_state`.
        if isinstance(local, dict) and (not isinstance(cloud, dict) or (int(local.get("_revision", 0) or 0), int(local.get("updatedAt", 0) or 0)) > (int(cloud.get("_revision", 0) or 0), int(cloud.get("updatedAt", 0) or 0))):  # Ưu tiên revision server; chỉ dùng updatedAt để so snapshot legacy cùng revision.
            # Đọc trạng thái KHÔNG được tự ghi cloud: pull_json có thể trả None
            # do mạng chập chờn, không có nghĩa snapshot cloud đã bị xóa.
            # Bản cập nhật thật từ giao diện vẫn đi qua _write_garden_state().
            chosen = local  # Gán giá trị `local` vào biến `chosen` để dùng ở các bước tiếp theo trong `_load_garden_state`.
        else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `_load_garden_state`.
            chosen = cloud if isinstance(cloud, dict) else local if isinstance(local, dict) else {}  # Gán giá trị `cloud if isinstance(cloud, dict) else local i...` vào biến `chosen` để dùng ở các bước tiếp theo trong `_load_garden_state`.
        _GARDEN_STATE_CACHE[user_key] = json.loads(json.dumps(chosen, ensure_ascii=False))  # Thực hiện phần biểu thức/lệnh `_GARDEN_STATE_CACHE[user_key] = json.loads(json.dumps(chosen,...` trong luồng xử lý này trong `_load_garden_state`.
        return json.loads(json.dumps(chosen, ensure_ascii=False))  # Trả `json.loads(json.dumps(chosen, ensure_ascii=False))` về cho nơi gọi hàm làm kết quả đầu ra trong `_load_garden_state`.


def _write_garden_state(user_key: str, state: dict[str, Any]) -> None:  # Khai báo hàm `_write_garden_state` để ghi/lưu dữ liệu hoặc kết quả; phần thân bên dưới thực hiện công việc này trong `_write_garden_state`.
    with _GARDEN_STATE_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_write_garden_state`.
        path = _garden_account_path(user_key)  # Gán giá trị `_garden_account_path(user_key)` vào biến `path` để dùng ở các bước tiếp theo trong `_write_garden_state`.
        temporary = path.with_suffix(".tmp")  # Gán giá trị `path.with_suffix(".tmp")` vào biến `temporary` để dùng ở các bước tiếp theo trong `_write_garden_state`.
        temporary.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")  # Gọi `temporary.write_text` để thực hiện chức năng tương ứng trong `_write_garden_state`.
        temporary.replace(path)  # Gọi `temporary.replace` để thực hiện chức năng tương ứng trong `_write_garden_state`.
        _GARDEN_STATE_CACHE[user_key] = json.loads(json.dumps(state, ensure_ascii=False))  # Thực hiện phần biểu thức/lệnh `_GARDEN_STATE_CACHE[user_key] = json.loads(json.dumps(state, ...` trong luồng xử lý này trong `_write_garden_state`.
        _GARDEN_AI_HINT_CACHE.pop(user_key, None)  # Vườn vừa đổi nên bỏ bản tóm tắt cũ, lượt chat sau sẽ dựng lại.
        if cloud_sync.is_enabled() and not cloud_sync.push_user_json(user_key, "garden_state", state):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `cloud_sync.is_enabled() and not cloud_sync.push_user...` trong `_write_garden_state`.
            logger.error("[GARDEN][CLOUD_WRITE_FAILED]")  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_write_garden_state`.
            raise RuntimeError("Không lưu được trạng thái Garden lên Supabase.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `_write_garden_state`.


# ===== Vườn -> AI: tóm tắt ngắn về vườn để AI trò chuyện cá nhân hóa =====
_GARDEN_AI_MARKER = "[NGỮ CẢNH VƯỜN TÂM HỒN CỦA HỌC SINH — chỉ dùng khi hợp ngữ cảnh]"  # Dòng đầu để nhận ra và thay bản cũ.
_GARDEN_AI_TTL_GIAY = 60  # Giữ bản tóm tắt 60 giây, không đọc lại vườn ở mỗi lượt chat.
_VN_TZ = timezone(timedelta(hours=7))  # Giờ Việt Nam (UTC+7) để biết "hôm nay" của học sinh.
_GARDEN_MOOD_TEXT = {"happy": "vui", "anxious": "lo lắng", "tired": "mệt mỏi", "angry": "tức giận", "calm": "bình yên"}  # Mã tâm trạng -> chữ tiếng Việt.
_GARDEN_RISK_PHRASES = (  # Cụm từ (không dấu) cho thấy chủ đề nặng nề: khi gặp thì KHÔNG nhắc vườn.
    "tu sat", "muon chet", "khong muon song", "het muon song", "bien mat khoi the gioi",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "ket thuc cuoc doi", "ket thuc tat ca", "tu lam dau", "tu huy hoai", "rach tay", "cat tay",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "song de lam gi", "bi bao luc", "bi xam hai", "bi lam dung", "bi doa", "bi uy hiep",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
    "bat nat", "co lap", "noi xau", "che gieu", "xuc pham", "so sanh", "tranh cai",  # Nhóm bắt nạt/mâu thuẫn: cô lập, nói xấu, chế giễu, xúc phạm, so sánh, tranh cãi.
    "de doa", "khong an toan", "nguy hiem", "hoang loan", "ton thuong",  # Nhóm nguy hiểm: đe dọa, không an toàn, nguy hiểm, hoảng loạn, tổn thương.
    "muon bien mat", "khong muon thuc day",  # Nhóm ý nghĩ muốn biến mất, không muốn thức dậy.
    "buon", "co don", "ap luc", "that vong", "lo lang", "kiet suc",  # Nhóm cảm xúc tiêu cực: buồn, cô đơn, áp lực, thất vọng, lo lắng, kiệt sức.
)  # Hết danh sách cụm từ.


def _bo_dau_tieng_viet(text: str) -> str:  # Đổi chữ có dấu thành không dấu để so khớp cả khi học sinh gõ không dấu.
    text = unicodedata.normalize("NFD", str(text or "").lower())  # Chuyển chữ thường rồi tách dấu ra khỏi chữ.
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")  # Bỏ các ký tự dấu.
    return text.replace("đ", "d")  # Chữ đ không tách được nên đổi riêng.


def _cau_hoi_nhay_cam_khong_goi_y_vuon(question: str) -> bool:  # True nếu câu hỏi nặng nề, không nên gợi ý chăm cây.
    raw = str(question or "").lower()  # Chữ thường nguyên dấu.
    if "tự tử" in raw:  # Từ này có dấu thì kiểm tra riêng vì "tu tu" không dấu trùng với "từ từ".
        return True  # Chủ đề nặng nề.
    plain = _bo_dau_tieng_viet(raw)  # Bản không dấu.
    return any(p in plain for p in _GARDEN_RISK_PHRASES)  # Có cụm nào xuất hiện thì trả True.
    # Lưu ý: đây chỉ là lớp chặn thêm; việc phát hiện khủng hoảng chính vẫn do assess_crisis đảm nhiệm.


def _dung_tom_tat_vuon(state: Any) -> str:  # Từ dữ liệu vườn dựng ra một đoạn văn ngắn; rỗng nếu chưa có cây.
    if not isinstance(state, dict):  # Dữ liệu vườn không hợp lệ.
        return ""  # Không có gì để nói.
    now_vn = datetime.now(_VN_TZ)  # Giờ hiện tại ở Việt Nam.
    today_key = now_vn.strftime("%Y-%m-%d")  # Khóa ngày giống dayKey() bên JS.
    maps = state.get("maps") if isinstance(state.get("maps"), list) else []  # Danh sách bản đồ năm.
    try:  # Đọc năm và tháng hiện tại của vườn.
        year = int(state.get("currentYear") or now_vn.year)  # Năm của vườn.
        month = int(state.get("currentMonth") or now_vn.month)  # Tháng của vườn.
    except (TypeError, ValueError):  # Dữ liệu hỏng.
        year, month = now_vn.year, now_vn.month  # Dùng năm tháng hiện tại.
    cur_map = next((m for m in maps if isinstance(m, dict) and str(m.get("id")) == str(state.get("currentMapId"))), None)  # Bản đồ đang dùng.
    if cur_map is None:  # Không tìm thấy theo mã.
        cur_map = next((m for m in maps if isinstance(m, dict) and str(m.get("year")) == str(year)), None)  # Tìm theo năm.
    trees = cur_map.get("trees") if isinstance(cur_map, dict) and isinstance(cur_map.get("trees"), list) else []  # Các cây trong bản đồ.
    tree = next((t for t in trees if isinstance(t, dict) and str(t.get("month")) == str(month)), None)  # Cây của tháng này.
    if tree is None:  # Tháng này chưa trồng cây.
        return ""  # Không nói về vườn.
    ten = str(tree.get("name") or "").strip()[:40]  # Tên cây, cắt ngắn cho gọn.
    if not ten:  # Cây chưa có tên.
        return ""  # Không đủ thông tin.
    try:  # Đọc phần trăm sinh trưởng.
        pct = float(tree.get("growthPercent") or 0)  # Phần trăm sinh trưởng.
    except (TypeError, ValueError):  # Dữ liệu hỏng.
        pct = 0.0  # Coi như 0%.
    truong_thanh = bool(tree.get("mature")) or pct >= 50  # Cây trưởng thành khi đạt mốc 50%.
    daily = tree.get("daily") if isinstance(tree.get("daily"), dict) else {}  # Nhật ký chăm cây theo ngày.
    rec = daily.get(today_key) if isinstance(daily.get(today_key), dict) else {}  # Bản ghi của hôm nay.
    mood_ma = str(tree.get("mood") or "")  # Mã tâm trạng gần nhất.
    mood_hom_nay = str(tree.get("moodAt") or "")[:10] == today_key and mood_ma in _GARDEN_MOOD_TEXT  # Chỉ dùng tâm trạng nếu chọn trong hôm nay.
    cau_1 = f"Cây đang trồng: {ten}, " + ("đã trưởng thành" if truong_thanh else f"sinh trưởng {pct:.0f}% (trưởng thành ở mốc 50%)")  # Câu về cây và tiến độ.
    if not truong_thanh and isinstance(tree.get("estimatedDaysLeft"), (int, float)):  # Có ước tính số ngày còn lại.
        cau_1 += f", còn khoảng {int(tree['estimatedDaysLeft'])} ngày nếu chăm đều"  # Thêm số ngày còn lại.
    viec = [  # Các việc hôm nay.
        "đã tưới cây" if rec.get("watering") else "chưa tưới cây",  # Trạng thái tưới cây.
        f"tâm trạng vườn là {_GARDEN_MOOD_TEXT[mood_ma]}" if mood_hom_nay else "chưa chọn tâm trạng vườn",  # Trạng thái tâm trạng.
    ]  # Hết danh sách việc.
    cau_2 = "Hôm nay: " + ", ".join(viec)  # Câu về việc hôm nay.
    cach_dung = (  # Hướng dẫn cho AI cách dùng thông tin này (viết nghiêm ngặt).
        "GỢI Ý TÙY CHỌN (không bắt buộc): chỉ nhắc đến khu vườn khi học sinh chủ động hỏi về vườn hoặc đang trò chuyện vui vẻ bình thường; khi đó nhắc NGẮN GỌN (tối đa MỘT câu, giọng tự nhiên như bạn bè). "  # Vườn chỉ là gợi ý tùy chọn, nhắc ngắn khi người dùng hỏi hoặc đang vui bình thường.
        "TUYỆT ĐỐI KHÔNG nhắc đến vườn/cây khi học sinh đang buồn, lo lắng, áp lực, bị bắt nạt, mâu thuẫn với gia đình/bạn bè hoặc có bất kỳ cảm xúc tiêu cực nào. "  # Cấm nhắc vườn/cây khi người dùng có cảm xúc tiêu cực hoặc đang gặp chuyện nặng.
        "Chỉ được dùng đúng tên cây, % sinh trưởng và trạng thái tưới ghi ở trên; TUYỆT ĐỐI KHÔNG bịa thêm số liệu, ngày, cấp độ hay tên cây khác. "  # Một phần của chuỗi văn bản (prompt/thông báo) ghép nối với các dòng kế bên.
        "Không ép, không nhắc lại nếu mấy lượt gần đây đã nhắc, không nhắc khi chủ đề nghiêm trọng hay khủng hoảng, không biến thành chẩn đoán hay lời khuyên điều trị."  # Một phần của chuỗi văn bản (prompt/thông báo) ghép nối với các dòng kế bên.
    )  # Hết hướng dẫn.
    return f"{_GARDEN_AI_MARKER} {cau_1}. {cau_2}. {cach_dung}"  # Ghép thành đoạn hoàn chỉnh.


def _tom_tat_vuon_cho_ai(user_key: str) -> str:  # Lấy tóm tắt vườn của một tài khoản, có nhớ tạm 60 giây.
    now = time.time()  # Giờ hiện tại (giây).
    cached = _GARDEN_AI_HINT_CACHE.get(user_key)  # Xem đã nhớ tạm chưa.
    if cached and cached[0] > now:  # Còn hạn.
        return cached[1]  # Trả luôn, khỏi tính lại.
    nho = _lay_tom_tat_vuon(user_key)  # Bản tóm tắt nhỏ do trang vườn gửi (RAM hoặc đĩa).
    state = _state_tu_tom_tat_vuon(nho)  # Ưu tiên bản tóm tắt nhỏ của hôm nay (None nếu chưa có hoặc đã cũ).
    if state is None:  # Không có bản nhỏ dùng được.
        state = _GARDEN_STATE_CACHE.get(user_key)  # Quay về bản vườn đầy đủ trong RAM.
    if state is None:  # Chưa có trong RAM.
        state = _read_garden_local(user_key)  # Đọc file trên máy chủ trước (nhanh, không gọi mạng).
    if state is None:  # Máy chủ khởi động lại và file local mất.
        try:  # Thử kéo bản trên cloud, lỗi cũng không được làm hỏng chat.
            state = _load_garden_state(user_key)  # Đọc local rồi cloud một lần, kết quả được nhớ trong RAM.
        except Exception:  # Cloud lỗi.
            logger.warning("[GARDEN][AI_HINT_CLOUD_READ_FAILED]", exc_info=True)  # Ghi log để biết.
            state = None  # Coi như chưa có dữ liệu.
    try:  # Dựng tóm tắt, lỗi gì cũng không được làm hỏng việc chat.
        text = _dung_tom_tat_vuon(state)  # Dựng đoạn tóm tắt.
        if not text:  # Không dựng được (thường do tháng này chưa trồng cây).
            text = _dung_tom_tat_mood_don(nho)  # Thử câu chỉ có tâm trạng hôm nay.
    except Exception:  # Có lỗi bất ngờ.
        logger.warning("[GARDEN][AI_HINT_FAILED]", exc_info=True)  # Ghi log để biết.
        text = ""  # Chat vẫn chạy, chỉ không có ngữ cảnh vườn.
    if not text:  # Không dựng được tóm tắt thì ghi lý do để dễ tìm lỗi.
        logger.info("[GARDEN][AI_HINT_EMPTY] reason=%s", _chan_doan_vuon(state))  # Chỉ ghi lý do, không ghi dữ liệu riêng tư.
    if len(_GARDEN_AI_HINT_CACHE) > 2000:  # Tránh nhớ tạm phình quá lớn.
        _GARDEN_AI_HINT_CACHE.clear()  # Xóa sạch rồi nhớ lại dần.
    _GARDEN_AI_HINT_CACHE[user_key] = (now + _GARDEN_AI_TTL_GIAY, text)  # Nhớ tạm kết quả.
    return text  # Trả tóm tắt.


_GARDEN_CTX_KEY = "garden_context"  # Khóa riêng trong trí nhớ để prompt đọc nguyên văn, không bị cắt 160 ký tự như "learned".


def _chan_doan_vuon(state: Any) -> str:  # Tìm lý do không dựng được tóm tắt vườn (chỉ để ghi log).
    if not isinstance(state, dict) or not state:  # Dữ liệu vườn là None hoặc rỗng.
        return "state_rong_hoac_chua_dong_bo"  # Client chưa gửi vườn lên server.
    maps = state.get("maps")  # Lấy danh sách bản đồ năm.
    if not isinstance(maps, list) or not maps:  # Không có bản đồ nào.
        return "khong_co_maps"  # Vườn chưa có bản đồ.
    trees = []  # Gom cây của mọi bản đồ vào một danh sách.
    for m in maps:  # Duyệt từng bản đồ.
        if isinstance(m, dict) and isinstance(m.get("trees"), list):  # Bản đồ hợp lệ và có danh sách cây.
            trees += [t for t in m["trees"] if isinstance(t, dict)]  # Thêm các cây hợp lệ.
    if not trees:  # Chưa trồng cây nào.
        return "chua_trong_cay"  # Lý do: vườn chưa có cây.
    if not any(str(t.get("name") or "").strip() for t in trees):  # Có cây nhưng không cây nào có tên.
        return "cay_khong_co_ten"  # Lý do: trường name bị trống.
    return "khong_co_cay_thang_hien_tai_hoac_lech_ban_do_nam"  # Còn lại: tháng/năm không khớp.


async def _gan_ngu_canh_vuon(memory_obj: dict[str, Any], question: str, user_key: str) -> None:  # Gắn tóm tắt vườn vào trí nhớ lượt chat (dùng chung cho mọi luồng).
    learned = [x for x in list(memory_obj.get("learned", []) or []) if not str(x).startswith(_GARDEN_AI_MARKER)]  # Bỏ bản tóm tắt vườn cũ.
    memory_obj["learned"] = learned  # Ghi lại danh sách đã làm sạch.
    memory_obj[_GARDEN_CTX_KEY] = ""  # Mặc định là chưa có ngữ cảnh vườn.
    if _cau_hoi_nhay_cam_khong_goi_y_vuon(question):  # Câu hỏi nặng nề thì không đưa vườn vào.
        return  # Dừng, để AI trả lời theo luồng an toàn.
    try:  # Lỗi vườn không được làm hỏng lượt chat.
        hint = await asyncio.to_thread(_tom_tat_vuon_cho_ai, user_key)  # Đọc tóm tắt ở luồng phụ để không chặn server.
    except Exception:  # Có lỗi bất ngờ.
        logger.warning("[GARDEN][ATTACH_FAILED]", exc_info=True)  # Ghi log để biết.
        return  # Chat vẫn chạy bình thường.
    if not hint:  # Chưa có cây hoặc chưa đồng bộ vườn.
        return  # Không có gì để thêm.
    memory_obj[_GARDEN_CTX_KEY] = hint  # Lưu ở khóa riêng để chèn thẳng vào system prompt.
    memory_obj["learned"] = (learned + [hint])[-30:]  # Vẫn thêm vào learned để nhánh Self-RAG cũ đọc được.


def _khoi_ngu_canh_vuon_cho_prompt(memory: dict[str, Any], crisis_level: str = "none") -> str:  # Dựng khối vườn để dán vào CUỐI system prompt.
    if crisis_level != "none":  # Bất kỳ mức nào khác "none" (yellow/distress, orange/elevated, red/immediate, high) đều không nhắc vườn.
        return ""  # Trả rỗng.
    hint = str((memory or {}).get(_GARDEN_CTX_KEY) or "").strip()  # Lấy tóm tắt vườn đã gắn sẵn.
    if not hint:  # Không có tóm tắt.
        return ""  # Không thêm gì.
    return "NGỮ CẢNH VƯỜN CỦA LƯỢT NÀY (Safety và persona vẫn cao hơn):\n" + hint  # Ghép tiêu đề với tóm tắt.



@app.get("/api/garden/state")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def get_garden_state(http_request: Request) -> dict[str, Any]:  # Khai báo hàm `get_garden_state` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `get_garden_state`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `get_garden_state`.
    user_key = _account_memory_id(username)  # Gán giá trị `_account_memory_id(username)` vào biến `user_key` để dùng ở các bước tiếp theo trong `get_garden_state`.
    state = _load_garden_state(user_key, refresh_cloud=True)  # Gán giá trị `_load_garden_state(user_key, refresh_cloud=True)` vào biến `state` để dùng ở các bước tiếp theo trong `get_garden_state`.
    return {"ok": True, "state": state, "cloud_enabled": cloud_sync.is_enabled()}  # Trả `{"ok": True, "state": state, "cloud_enabled": cloud_sync....` về cho nơi gọi hàm làm kết quả đầu ra trong `get_garden_state`.


def _save_garden_request(http_request: Request, state: dict[str, Any], expected_revision: int | None = None) -> dict[str, Any]:  # Phiên bản bảo vệ cả PUT và PATCH khỏi ghi đè bản mới.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `_save_garden_request`.
    user_key = _account_memory_id(username)  # Gán giá trị `_account_memory_id(username)` vào biến `user_key` để dùng ở các bước tiếp theo trong `_save_garden_request`.
    state = json.loads(json.dumps(state, ensure_ascii=False))  # Đọc chuỗi JSON và chuyển thành dữ liệu Python, lưu vào `state` trong `_save_garden_request`.
    with _GARDEN_STATE_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_save_garden_request`.
        existing = _GARDEN_STATE_CACHE.get(user_key) or _read_garden_local(user_key) or {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_save_garden_request`.
        if expected_revision is None:  # Client cũ chưa biết phiên bản không được ghi đè toàn bộ snapshot.
            raise HTTPException(status_code=428, detail="Hãy tải lại vườn để lấy phiên bản trước khi lưu.")  # Không tự retry thao tác ghi thiếu điều kiện.
        revision = int(existing.get("_revision", 0) or 0)  # Giá trị này do server phát hành, không tin revision bên trong state gửi lên.
        if expected_revision != revision:  # Hai tab/máy cùng sửa phải phát hiện xung đột.
            raise HTTPException(status_code=409, detail="Vườn đã đổi trên phiên khác; bản cục bộ vẫn được giữ.")  # Không tự chọn bản mới bằng đồng hồ client.
        state["_revision"] = revision + 1  # Chỉ tăng sau khi điều kiện phiên bản khớp.
        old_tasks = existing.get("bridgeTasks") if isinstance(existing, dict) else None  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_save_garden_request`.
        new_tasks = state.get("bridgeTasks")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_save_garden_request`.
        if isinstance(old_tasks, dict) and isinstance(new_tasks, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(old_tasks, dict) and isinstance(new_tasks...` trong `_save_garden_request`.
            old_day, new_day = str(old_tasks.get("dateKey") or ""), str(new_tasks.get("dateKey") or "")  # Thực hiện phần biểu thức/lệnh `old_day, new_day = str(old_tasks.get("dateKey") or ""), str(n...` trong luồng xử lý này trong `_save_garden_request`.
            if old_day > new_day:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `old_day > new_day` trong `_save_garden_request`.
                state["bridgeTasks"] = old_tasks  # Thực hiện phần biểu thức/lệnh `state["bridgeTasks"] = old_tasks` trong luồng xử lý này trong `_save_garden_request`.
            elif old_day == new_day and old_tasks.get("updatedAt", 0) > new_tasks.get("updatedAt", 0):  # Kiểm tra nhánh điều kiện tiếp theo (`old_day == new_day and old_tasks.get("updatedAt", 0)...`) nếu các nhánh trước không đúng trong `_save_garden_request`.
                old_state = old_tasks.get("state") if isinstance(old_tasks.get("state"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_save_garden_request`.
                new_state = new_tasks.get("state") if isinstance(new_tasks.get("state"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_save_garden_request`.
                merged_state = dict(new_state)  # Gán giá trị `dict(new_state)` vào biến `merged_state` để dùng ở các bước tiếp theo trong `_save_garden_request`.
                for flag in ("waterDone", "memoryDone", "silentDone"):  # Lặp qua `("waterDone", "memoryDone", "silentDone")`; mỗi lượt đưa phần tử vào biến `flag` để xử lý trong `_save_garden_request`.
                    merged_state[flag] = bool(old_state.get(flag)) or bool(new_state.get(flag))  # Thực hiện phần biểu thức/lệnh `merged_state[flag] = bool(old_state.get(flag)) or bool(new_st...` trong luồng xử lý này trong `_save_garden_request`.
                for metric in ("silentMinutes", "fertilizeProgress"):  # Lặp qua `("silentMinutes", "fertilizeProgress")`; mỗi lượt đưa phần tử vào biến `metric` để xử lý trong `_save_garden_request`.
                    merged_state[metric] = max(float(old_state.get(metric, 0) or 0), float(new_state.get(metric, 0) or 0))  # Thực hiện phần biểu thức/lệnh `merged_state[metric] = max(float(old_state.get(metric, 0) or ...` trong luồng xử lý này trong `_save_garden_request`.
                old_seen = old_tasks.get("seenChatEvents") if isinstance(old_tasks.get("seenChatEvents"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_save_garden_request`.
                new_seen = new_tasks.get("seenChatEvents") if isinstance(new_tasks.get("seenChatEvents"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_save_garden_request`.
                state["bridgeTasks"] = {  # Thực hiện phần biểu thức/lệnh `state["bridgeTasks"] = {` trong luồng xử lý này trong `_save_garden_request`.
                    **new_tasks,  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_save_garden_request`.
                    "state": merged_state,  # Thiết lập trường `state` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_save_garden_request`.
                    "seenChatEvents": list(dict.fromkeys(old_seen + new_seen))[-50:],  # Thiết lập trường `seenChatEvents` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_save_garden_request`.
                    "updatedAt": max(int(old_tasks.get("updatedAt", 0) or 0), int(new_tasks.get("updatedAt", 0) or 0)),  # Thiết lập trường `updatedAt` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_save_garden_request`.
                }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_save_garden_request`.
        state["updatedAt"] = max(int(state.get("updatedAt", 0) or 0), int(time.time() * 1000))  # Thực hiện phần biểu thức/lệnh `state["updatedAt"] = max(int(state.get("updatedAt", 0) or 0),...` trong luồng xử lý này trong `_save_garden_request`.
        if len(json.dumps(state, ensure_ascii=False).encode("utf-8")) > 20_000_000:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `len(json.dumps(state, ensure_ascii=False).encode("ut...` trong `_save_garden_request`.
            raise HTTPException(status_code=413, detail="Dữ liệu Garden vượt quá giới hạn đồng bộ 20 MB.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `_save_garden_request`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_save_garden_request`.
            _write_garden_state(user_key, state)  # Gọi `_write_garden_state` để thực hiện chức năng tương ứng trong `_save_garden_request`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_save_garden_request`.
            logger.warning('[GARDEN][SAVE_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.
            raise HTTPException(status_code=500, detail="Không lưu được trạng thái Garden.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `_save_garden_request`.
    return {"ok": True, "updated_at": state["updatedAt"], "revision": state["_revision"], "cloud_enabled": cloud_sync.is_enabled()}  # Client dùng revision cho lần lưu tiếp theo.


@app.put("/api/garden/state")  # Áp dụng decorator `app.put` để bổ sung hành vi cho hàm/lớp bên dưới.
def put_garden_state(request: GardenStateRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `put_garden_state` để xử lý chức năng `put_garden_state` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `put_garden_state`.
    return _save_garden_request(http_request, request.state, request.expected_revision)  # PUT phải ghi có điều kiện phiên bản.


@app.patch("/api/garden/state")  # Áp dụng decorator `app.patch` để bổ sung hành vi cho hàm/lớp bên dưới.
def patch_garden_state(request: GardenStateRequest, http_request: Request) -> dict[str, Any]:  # PATCH vẫn giữ quyền xác thực ở server.
    username, _account = _require_account(http_request, consume_question=False)  # Không tin account ID do client gửi.
    user_key = _account_memory_id(username)  # Tách dữ liệu theo tài khoản chính thức.
    with _GARDEN_STATE_LOCK:  # Giữ khóa qua cả đọc, merge và lưu để hai PATCH không mất trường của nhau.
        current = _load_garden_state(user_key)  # Lấy bản sao trạng thái hiện tại dưới cùng RLock.
        current.update(request.patch or request.state)  # Giữ nguyên quy tắc merge cấp đầu của API cũ.
        return _save_garden_request(http_request, current, request.expected_revision)  # PATCH có cùng điều kiện phiên bản và không retry tự động.


# ===== Vườn <-> AI qua cảm xúc: đường nhỏ /api/garden/ai-summary + gợi ý tâm trạng từ Hân =====
_GARDEN_AI_SUMMARY: dict[str, dict[str, Any]] = {}  # Kho nhớ tạm bản tóm tắt nhỏ do trang vườn gửi, khóa theo tài khoản.
_GARDEN_MOOD_CODES = ("happy", "anxious", "tired", "angry", "calm")  # 5 mã tâm trạng hợp lệ của vườn (giống bên JavaScript).
_CAM_XUC_SKIN_SANG_MOOD = {  # Bảng đổi cảm xúc của Hân (skin) sang mã tâm trạng của vườn.
    "happy": "happy", "laugh": "happy", "love": "happy", "cute": "happy", "proud": "happy", "silly": "happy",  # Nhóm vui đều ứng với "vui".
    "touched": "calm", "shy": "anxious", "scared": "anxious",  # Xúc động -> bình yên; ngại hoặc sợ -> lo lắng.
    "sad": "tired", "angry": "angry",  # Buồn -> mệt mỏi (mưa rơi); giận -> tức giận (giông bão).
}  # Cảm xúc "default" không có trong bảng nên sẽ không gợi ý gì.


def _mood_goi_y_tu_cam_xuc(emotion: str, safety_level: str) -> str:  # Từ cảm xúc của Hân đổi ra mã tâm trạng gợi ý cho vườn.
    if safety_level in ("immediate", "high", "elevated", "distress"):  # Đang ở mức an toàn cao thì không gợi ý chuyện vườn.
        return ""  # Trả chuỗi rỗng nghĩa là không gợi ý.
    return _CAM_XUC_SKIN_SANG_MOOD.get(str(emotion or "").lower(), "")  # Tra bảng, không có thì trả rỗng.


# Từ khóa trong câu của học sinh -> mã tâm trạng vườn. Dùng khi Hân không gắn nhãn cảm xúc (ví dụ câu trả lời mẫu có sẵn).
_TU_KHOA_MOOD = (  # Thứ tự quan trọng: nhóm đứng trước được ưu tiên.
    ("angry", r"bực|tức|giận|cáu|ghét|khó chịu|điên"),  # Nhóm tức giận.
    ("anxious", r"\blo\b|lo lắng|\bsợ\b|hồi hộp|áp lực|căng thẳng|stress|run quá"),  # Nhóm lo lắng.
    ("tired", r"buồn|mệt|chán|nản|tụt mood|kiệt sức|tủi thân|cô đơn|thất vọng|khóc|thất tình|chia tay|điểm kém"),  # Nhóm buồn, mệt.
    ("happy", r"\bvui\b|hạnh phúc|tuyệt vời|sướng|hào hứng|yêu đời|phấn khởi"),  # Nhóm vui.
    ("calm", r"bình yên|nhẹ nhõm|thư giãn|yên tâm"),  # Nhóm bình yên.
)  # Hết bảng từ khóa.


def _mood_goi_y_tu_van_ban(question: str, safety_level: str) -> str:  # Đoán tâm trạng từ chính câu của học sinh (cách dự phòng).
    if safety_level in ("immediate", "high", "elevated", "distress"):  # Mức an toàn cao thì không gợi ý chuyện vườn.
        return ""  # Trả rỗng.
    van_ban = re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(question or "")).lower()).strip()  # Chuẩn hóa dấu về NFC để bàn phím gõ dấu tách rời vẫn khớp từ khóa, rồi chữ thường, gọn khoảng trắng.
    if not van_ban or len(van_ban) > 180:  # Rỗng hoặc quá dài (khó đoán đúng).
        return ""  # Không gợi ý.
    for mood, mau in _TU_KHOA_MOOD:  # Duyệt từng nhóm theo thứ tự ưu tiên.
        for kq in re.finditer(mau, van_ban):  # Tìm mọi chỗ khớp từ khóa của nhóm.
            truoc = van_ban[max(0, kq.start() - 6):kq.start()]  # Lấy vài ký tự ngay trước từ khóa.
            if re.search(r"(không|chẳng|chả|hổng|đâu có)\s*$", truoc):  # Có phủ định ngay trước ("không vui").
                continue  # Bỏ qua chỗ khớp này.
            return mood  # Gặp từ khóa hợp lệ thì trả mã tâm trạng.
    return ""  # Không khớp từ khóa nào.


class GardenAiSummaryRequest(BaseModel):  # Khuôn dữ liệu cho đường nhỏ /api/garden/ai-summary.
    summary: dict[str, Any] = Field(default_factory=dict)  # Bản tóm tắt cây do trang vườn gửi lên.


def _lam_sach_tom_tat_vuon(raw: dict[str, Any]) -> dict[str, Any] | None:  # Kiểm tra từng trường vì dữ liệu từ trình duyệt không đáng tin.
    ten = str(raw.get("name") or "").strip()[:40]  # Lấy tên cây, cắt tối đa 40 ký tự (có thể rỗng nếu tháng này chưa trồng cây).
    if not ten and str(raw.get("mood") or "") not in _GARDEN_MOOD_CODES:  # Không có cây và cũng không có tâm trạng hợp lệ.
        return None  # Không có gì đáng lưu.
    try:  # Đọc phần trăm sinh trưởng, có thể hỏng.
        pct = max(0.0, min(100.0, float(raw.get("growthPercent") or 0)))  # Ép số về khoảng từ 0 đến 100.
    except (TypeError, ValueError):  # Không đổi được sang số.
        pct = 0.0  # Coi như 0%.
    ngay_con = raw.get("estimatedDaysLeft")  # Số ngày còn lại ước tính (có thể không có).
    if not isinstance(ngay_con, (int, float)) or isinstance(ngay_con, bool) or not 0 <= ngay_con <= 400:  # Không phải số hợp lý.
        ngay_con = None  # Bỏ qua trường này.
    mood = str(raw.get("mood") or "")  # Mã tâm trạng gần nhất.
    if mood not in _GARDEN_MOOD_CODES:  # Mã lạ hoặc rỗng.
        mood = ""  # Coi như chưa chọn.
    day_key = str(raw.get("dayKey") or "")[:10]  # Ngày của thiết bị học sinh, dạng năm-tháng-ngày.
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day_key):  # Sai định dạng ngày.
        return None  # Không lưu.
    return {  # Trả bản đã làm sạch, chỉ gồm các trường AI cần.
        "name": ten,  # Tên cây.
        "growthPercent": pct,  # Phần trăm sinh trưởng.
        "mature": bool(raw.get("mature")),  # Cây đã trưởng thành chưa.
        "estimatedDaysLeft": None if ngay_con is None else int(ngay_con),  # Số ngày còn lại hoặc None.
        "mood": mood,  # Mã tâm trạng.
        "moodAt": str(raw.get("moodAt") or "")[:10],  # Ngày chọn tâm trạng.
        "watered": bool(raw.get("watered")),  # Hôm nay đã tưới chưa.
        "dayKey": day_key,  # Ngày của bản tóm tắt.
    }  # Hết bản làm sạch.


def _duong_dan_tom_tat_vuon(user_key: str) -> Path:  # Đường dẫn file lưu bản tóm tắt nhỏ, nằm cạnh file vườn của tài khoản.
    goc = _garden_account_path(user_key)  # Lấy đường dẫn file vườn chính.
    return goc.with_name(goc.stem + ".ai.json")  # Đổi đuôi thành .ai.json để không đè lên file vườn.


def _lay_tom_tat_vuon(user_key: str) -> dict[str, Any] | None:  # Lấy bản tóm tắt nhỏ: RAM trước, không có thì đọc đĩa (server khởi động lại vẫn còn).
    nho = _GARDEN_AI_SUMMARY.get(user_key)  # Thử lấy trong RAM.
    if nho:  # Có trong RAM.
        return nho  # Dùng luôn.
    try:  # Đọc đĩa có thể lỗi.
        du_lieu = json.loads(_duong_dan_tom_tat_vuon(user_key).read_text(encoding="utf-8"))  # Đọc file JSON.
        sach = _lam_sach_tom_tat_vuon(du_lieu) if isinstance(du_lieu, dict) else None  # Làm sạch lại cho chắc.
        if sach:  # Hợp lệ.
            _GARDEN_AI_SUMMARY[user_key] = sach  # Nhớ vào RAM cho lần sau.
            return sach  # Trả bản đọc được.
    except Exception:  # File chưa có hoặc hỏng.
        pass  # Coi như chưa có bản tóm tắt.
    return None  # Không có gì.


def _dung_tom_tat_mood_don(nho: dict[str, Any] | None) -> str:  # Dựng câu khi học sinh chưa có cây tháng này nhưng đã chọn tâm trạng hôm nay.
    if not nho:  # Chưa có bản tóm tắt.
        return ""  # Không nói gì.
    hom_nay = datetime.now(_VN_TZ).strftime("%Y-%m-%d")  # Ngày hôm nay ở Việt Nam.
    if nho.get("dayKey") != hom_nay or nho.get("moodAt") != hom_nay:  # Không phải tâm trạng chọn hôm nay.
        return ""  # Bỏ qua.
    chu = _GARDEN_MOOD_TEXT.get(str(nho.get("mood") or ""))  # Đổi mã tâm trạng sang chữ tiếng Việt.
    if not chu:  # Mã lạ hoặc rỗng.
        return ""  # Bỏ qua.
    return (f"{_GARDEN_AI_MARKER} Hôm nay học sinh chọn tâm trạng vườn là {chu}. "  # Câu thông tin.
            "Nếu hợp ngữ cảnh, hãy đáp lại nhẹ nhàng, đồng điệu với tâm trạng này (tối đa MỘT câu nhắc tới). "  # Hướng dẫn cách dùng.
            "Không chẩn đoán, không bịa thêm chi tiết, không nhắc khi chủ đề nghiêm trọng hay khủng hoảng.")  # Giới hạn an toàn.


def _state_tu_tom_tat_vuon(nho: dict[str, Any] | None) -> dict[str, Any] | None:  # Đổi bản nhỏ về dạng state để dùng lại hàm _dung_tom_tat_vuon.
    if not nho:  # Chưa có bản nhỏ.
        return None  # Không có gì để đổi.
    now_vn = datetime.now(_VN_TZ)  # Giờ hiện tại ở Việt Nam.
    hom_nay = now_vn.strftime("%Y-%m-%d")  # Khóa ngày hôm nay.
    if nho.get("dayKey") != hom_nay:  # Bản nhỏ là của ngày hôm trước.
        return None  # Bỏ, để quay về bản vườn đầy đủ.
    cay = {  # Dựng lại "cây tháng này" giống dữ liệu vườn đầy đủ.
        "month": now_vn.month, "name": nho["name"], "growthPercent": nho["growthPercent"],  # Tháng, tên, phần trăm.
        "mature": nho["mature"], "estimatedDaysLeft": nho["estimatedDaysLeft"],  # Trưởng thành, ngày còn lại.
        "mood": nho["mood"], "moodAt": nho["moodAt"],  # Tâm trạng và ngày chọn.
        "daily": {hom_nay: {"watering": nho["watered"]}},  # Nhật ký hôm nay: đã tưới hay chưa.
    }  # Hết cây.
    return {"currentYear": now_vn.year, "currentMonth": now_vn.month, "currentMapId": "ai-summary",  # Năm, tháng, mã bản đồ giả.
            "maps": [{"id": "ai-summary", "year": now_vn.year, "trees": [cay]}]}  # Một bản đồ chứa đúng một cây.


@app.put("/api/garden/ai-summary")  # Đường mà trang vườn đang gọi nhưng trước đây server chưa có (bị lỗi 404 âm thầm).
def put_garden_ai_summary(request: GardenAiSummaryRequest, http_request: Request) -> dict[str, Any]:  # Nhận bản tóm tắt nhỏ của vườn.
    username, _account = _require_account(http_request, consume_question=False)  # Xác thực tài khoản, không trừ lượt hỏi.
    user_key = _account_memory_id(username)  # Khóa tài khoản chính thức, không tin ID do trình duyệt gửi.
    sach = _lam_sach_tom_tat_vuon(request.summary)  # Làm sạch dữ liệu.
    if sach is None:  # Dữ liệu không hợp lệ.
        raise HTTPException(status_code=422, detail="Bản tóm tắt vườn không hợp lệ.")  # Báo lỗi rõ ràng cho client.
    with _GARDEN_STATE_LOCK:  # Khóa để nhiều luồng không ghi chồng nhau.
        if len(_GARDEN_AI_SUMMARY) > 2000:  # Kho quá lớn.
            _GARDEN_AI_SUMMARY.clear()  # Xóa sạch rồi nhớ lại dần.
        _GARDEN_AI_SUMMARY[user_key] = sach  # Lưu bản mới nhất của tài khoản.
        _GARDEN_AI_HINT_CACHE.pop(user_key, None)  # Bỏ đoạn tóm tắt cũ để lượt chat sau dựng lại ngay.
    try:  # Ghi ra đĩa để server khởi động lại vẫn nhớ.
        _duong_dan_tom_tat_vuon(user_key).write_text(json.dumps(sach, ensure_ascii=False), encoding="utf-8")  # Lưu JSON nhỏ.
    except Exception:  # Ghi đĩa lỗi không được làm hỏng việc chính.
        logger.warning("[GARDEN][AI_SUMMARY_DISK_FAILED]", exc_info=True)  # Ghi log để biết.
    return {"ok": True}  # Báo đã nhận.


@app.get("/api/garden/ai-debug")  # Đường chẩn đoán: cho biết chính xác Hân đang "thấy" gì về vườn.
def get_garden_ai_debug(http_request: Request) -> dict[str, Any]:  # Chỉ trả dữ liệu của chính tài khoản đang đăng nhập.
    username, _account = _require_account(http_request, consume_question=False)  # Xác thực, không trừ lượt hỏi.
    user_key = _account_memory_id(username)  # Khóa tài khoản chính thức.
    nho = _lay_tom_tat_vuon(user_key)  # Bản tóm tắt nhỏ hiện có.
    _GARDEN_AI_HINT_CACHE.pop(user_key, None)  # Bỏ nhớ tạm để thấy kết quả mới nhất.
    text = _tom_tat_vuon_cho_ai(user_key)  # Đoạn Hân sẽ nhận được trong prompt.
    return {  # Trả kết quả dễ đọc.
        "hom_nay": datetime.now(_VN_TZ).strftime("%Y-%m-%d"),  # Ngày hôm nay theo giờ Việt Nam.
        "co_ban_tom_tat": bool(nho),  # Trang vườn đã gửi bản tóm tắt chưa.
        "ngay_ban_tom_tat": (nho or {}).get("dayKey"),  # Bản tóm tắt là của ngày nào.
        "tam_trang": (nho or {}).get("mood"),  # Tâm trạng đã nhận được.
        "co_cay": bool((nho or {}).get("name")),  # Có cây tháng này không.
        "hint_ngan_cho_AI": text[:260],  # Đoạn đầu của thông tin Hân nhận.
        "ly_do_rong": "" if text else "chua_co_ban_tom_tat_hom_nay_hoac_chua_chon_tam_trang",  # Lý do nếu rỗng.
    }  # Hết kết quả.


@app.get("/api/conversations")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def list_conversations(http_request: Request) -> dict[str, Any]:  # Khai báo hàm `list_conversations` để xử lý chức năng `list_conversations` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `list_conversations`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `list_conversations`.
    return {"ok": True, "conversations": CONVERSATION_HISTORY.list(username)}  # Trả `{"ok": True, "conversations": CONVERSATION_HISTORY.list(u...` về cho nơi gọi hàm làm kết quả đầu ra trong `list_conversations`.


@app.post("/api/conversations")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def create_conversation(request: ConversationCreateRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `create_conversation` để tạo cấu trúc hoặc kết quả phục vụ bước tiếp theo; phần thân bên dưới thực hiện công việc này trong `create_conversation`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `create_conversation`.
    item = CONVERSATION_HISTORY.create(  # Gán giá trị `CONVERSATION_HISTORY.create(` vào biến `item` để dùng ở các bước tiếp theo trong `create_conversation`.
        username,  # Đưa tên/giá trị `username` vào danh sách tham số hoặc cấu trúc đang khai báo trong `create_conversation`.
        request.title.strip() or "Cuộc trò chuyện mới",  # Gọi `request.title.strip` để thực hiện chức năng tương ứng trong `create_conversation`.
        title_ciphertext=_require_zk_envelope(request.title_ciphertext, "title_ciphertext"),  # Gán giá trị `_require_zk_envelope(request.title_ciphertext...` vào biến `title_ciphertext` để dùng ở các bước tiếp theo trong `create_conversation`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `create_conversation`.
    return {"ok": True, "conversation": item}  # Trả `{"ok": True, "conversation": item}` về cho nơi gọi hàm làm kết quả đầu ra trong `create_conversation`.


@app.get("/api/conversations/{conversation_id}")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def get_conversation(conversation_id: str, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `get_conversation` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `get_conversation`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `get_conversation`.
    item = CONVERSATION_HISTORY.get(username, conversation_id)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `get_conversation`.
    if item is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `item is None` trong `get_conversation`.
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc trò chuyện.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `get_conversation`.
    return {"ok": True, "conversation": item}  # Trả `{"ok": True, "conversation": item}` về cho nơi gọi hàm làm kết quả đầu ra trong `get_conversation`.


@app.delete("/api/conversations/{conversation_id}")  # Áp dụng decorator `app.delete` để bổ sung hành vi cho hàm/lớp bên dưới.
def delete_conversation(conversation_id: str, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `delete_conversation` để xóa dữ liệu hoặc trạng thái được chỉ định; phần thân bên dưới thực hiện công việc này trong `delete_conversation`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `delete_conversation`.
    if not CONVERSATION_HISTORY.delete(username, conversation_id):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not CONVERSATION_HISTORY.delete(username, conversati...` trong `delete_conversation`.
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc trò chuyện.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `delete_conversation`.
    return {"ok": True}  # Trả `{"ok": True}` về cho nơi gọi hàm làm kết quả đầu ra trong `delete_conversation`.


@app.post("/api/conversations/{conversation_id}/messages")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def append_conversation_message(conversation_id: str, request: ConversationMessageRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `append_conversation_message` để xử lý chức năng `append_conversation_message` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `append_conversation_message`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `append_conversation_message`.
    if request.ciphertext and request.text:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `request.ciphertext and request.text` trong `append_conversation_message`.
        # Chặn client vô tình gửi cả plaintext lẫn bản mã.
        raise HTTPException(status_code=422, detail="Không được gửi text kèm ciphertext.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `append_conversation_message`.
    sealed = _require_zk_envelope(request.ciphertext, "ciphertext")  # Gán giá trị `_require_zk_envelope(request.ciphertext, "cip...` vào biến `sealed` để dùng ở các bước tiếp theo trong `append_conversation_message`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `append_conversation_message`.
        result = CONVERSATION_HISTORY.append_message(username, conversation_id, request.role, request.text, sealed)  # Lưu kết quả xử lý vào `result` để trả về hoặc dùng ở bước tiếp theo trong `append_conversation_message`.
    except KeyError:  # Bắt lỗi `KeyError` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `append_conversation_message`.
        raise HTTPException(status_code=404, detail="Không tìm thấy cuộc trò chuyện.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `append_conversation_message`.
    except ValueError as exc:  # Bắt lỗi `ValueError` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `append_conversation_message`.
        raise HTTPException(status_code=422, detail=str(exc))  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `append_conversation_message`.
    return result  # Trả `result` về cho nơi gọi hàm làm kết quả đầu ra trong `append_conversation_message`.


@app.get("/api/admin-messages")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def get_admin_messages(http_request: Request) -> dict[str, Any]:  # Khai báo hàm `get_admin_messages` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `get_admin_messages`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `get_admin_messages`.
    user_key = _account_memory_id(username)  # Gán giá trị `_account_memory_id(username)` vào biến `user_key` để dùng ở các bước tiếp theo trong `get_admin_messages`.
    document = cloud_sync.pull_user_json(user_key, "admin_messages") if cloud_sync.is_enabled() else None  # Gán giá trị `cloud_sync.pull_user_json(user_key, "admin_me...` vào biến `document` để dùng ở các bước tiếp theo trong `get_admin_messages`.
    messages = document.get("messages") if isinstance(document, dict) and isinstance(document.get("messages"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `get_admin_messages`.
    unread = sum(1 for m in messages if isinstance(m, dict) and not m.get("read_at"))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `get_admin_messages`.
    return {"ok": True, "messages": messages[-100:], "unread": unread}  # Trả `{"ok": True, "messages": messages[-100:], "unread": unread}` về cho nơi gọi hàm làm kết quả đầu ra trong `get_admin_messages`.


@app.post("/api/admin-messages/{message_id}/read")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def mark_admin_message_read(message_id: str, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `mark_admin_message_read` để xử lý chức năng `mark_admin_message_read` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `mark_admin_message_read`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `mark_admin_message_read`.
    user_key = _account_memory_id(username)  # Gán giá trị `_account_memory_id(username)` vào biến `user_key` để dùng ở các bước tiếp theo trong `mark_admin_message_read`.
    document = cloud_sync.pull_user_json(user_key, "admin_messages") if cloud_sync.is_enabled() else None  # Gán giá trị `cloud_sync.pull_user_json(user_key, "admin_me...` vào biến `document` để dùng ở các bước tiếp theo trong `mark_admin_message_read`.
    if not isinstance(document, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(document, dict)` trong `mark_admin_message_read`.
        raise HTTPException(status_code=404, detail="Không tìm thấy tin nhắn.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `mark_admin_message_read`.
    messages = document.get("messages") if isinstance(document.get("messages"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `mark_admin_message_read`.
    now=datetime.now(timezone.utc).isoformat(); found=False  # Gán giá trị `datetime.now(timezone.utc).isoformat(); found...` vào biến `now` để dùng ở các bước tiếp theo trong `mark_admin_message_read`.
    for message in messages:  # Lặp qua `messages`; mỗi lượt đưa phần tử vào biến `message` để xử lý trong `mark_admin_message_read`.
        if isinstance(message,dict) and str(message.get("id"))==str(message_id):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(message,dict) and str(message.get("id"))=...` trong `mark_admin_message_read`.
            message["read_at"]=now; found=True; break  # Thực hiện phần biểu thức/lệnh `message["read_at"]=now; found=True; break` trong luồng xử lý này trong `mark_admin_message_read`.
    if not found: raise HTTPException(status_code=404, detail="Không tìm thấy tin nhắn.")  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not found: raise HTTPException(status_code=404, deta...` trong `mark_admin_message_read`.
    document["updatedAt"]=int(time.time()*1000)  # Thực hiện phần biểu thức/lệnh `document["updatedAt"]=int(time.time()*1000)` trong luồng xử lý này trong `mark_admin_message_read`.
    if cloud_sync.is_enabled() and not cloud_sync.push_user_json(user_key,"admin_messages",document):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `cloud_sync.is_enabled() and not cloud_sync.push_user...` trong `mark_admin_message_read`.
        raise HTTPException(status_code=500,detail="Không cập nhật được trạng thái tin nhắn.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `mark_admin_message_read`.
    return {"ok":True}  # Trả `{"ok":True}` về cho nơi gọi hàm làm kết quả đầu ra trong `mark_admin_message_read`.


# --------------------------------------------------------------------------
# ANSWER COMPLETION GUARD — chỉ repair khi heuristic xác nhận câu trả lời có
# dấu hiệu bị cắt. Mặc định tối đa 2 lần, không chạm RAG/Self-RAG/auth.
# --------------------------------------------------------------------------
ANSWER_COMPLETION_MAX_RETRIES = max(0, min(2, int(os.getenv("ANSWER_COMPLETION_MAX_RETRIES", "2"))))  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp.


async def _hoan_thien_neu_cau_tra_loi_bi_cat(  # Khai báo hàm `_hoan_thien_neu_cau_tra_loi_bi_cat` để hoàn thiện phần kết quả còn thiếu; phần thân bên dưới thực hiện công việc này trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    *,  # Dấu này phân tách tham số: các tham số phía sau phải được truyền bằng tên trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    question: str,  # Tham số `question` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    answer: str,  # Tham số `answer` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    mode: str,  # Tham số `mode` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    contexts: list[dict[str, Any]],  # Tiếp tục khai báo chữ ký hàm và các tham số đầu vào trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    finish_reason: str | None = None,  # Tham số `finish_reason` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `None` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
) -> str:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `str` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    """Một cổng duy nhất cho cả Self-RAG và legacy path."""  # Docstring mô tả mục đích của hàm/khối này.
    if not answer or ANSWER_COMPLETION_MAX_RETRIES <= 0:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not answer or ANSWER_COMPLETION_MAX_RETRIES <= 0` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        return answer  # Trả `answer` về cho nơi gọi hàm làm kết quả đầu ra trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    if not _looks_like_truncated_response(answer, mode, finish_reason=finish_reason):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not _looks_like_truncated_response(answer, mode, fin...` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        return answer  # Trả `answer` về cho nơi gọi hàm làm kết quả đầu ra trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.

    marker_match = re.search(r"\s*(\[SKIN:[a-z_]+\])\s*$", answer, flags=re.IGNORECASE)  # Gán giá trị `re.search(r"\s*(\[SKIN:[a-z_]+\])\s*$", answe...` vào biến `marker_match` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    skin_marker = marker_match.group(1) if marker_match else ""  # Gán giá trị `marker_match.group(1) if marker_match else ""` vào biến `skin_marker` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    answer_body = answer[:marker_match.start()].strip() if marker_match else answer  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `answer_body` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.

    evidence_parts: list[str] = []  # Khai báo trường/khóa `evidence_parts` và giá trị hoặc kiểu dữ liệu đi kèm trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    for item in contexts or []:  # Lặp qua `contexts or []`; mỗi lượt đưa phần tử vào biến `item` để xử lý trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        if not isinstance(item, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(item, dict)` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            continue  # Bỏ qua phần còn lại của lượt này và chuyển sang lượt lặp kế tiếp trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        text_value = str(item.get("text", "") or "").strip()  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        if not text_value:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not text_value` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            continue  # Bỏ qua phần còn lại của lượt này và chuyển sang lượt lặp kế tiếp trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            relevant = _rag_context_is_relevant(question, item)  # Gán giá trị `_rag_context_is_relevant(question, item)` vào biến `relevant` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            relevant = False  # Gán giá trị `False` vào biến `relevant` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        if relevant:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `relevant` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            evidence_parts.append(text_value)  # Thêm một phần tử vào cuối danh sách hiện tại trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    evidence_text = "\n\n---\n\n".join(evidence_parts[:4])  # Gán giá trị `"\n\n---\n\n".join(evidence_parts[:4])` vào biến `evidence_text` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.

    async def _completion_llm(system_prompt: str, user_prompt: str, max_tokens: int) -> str:  # Khai báo hàm `_completion_llm` để xử lý chức năng `_completion_llm` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_completion_llm`.
        response = await key_manager.execute(  # Lưu kết quả xử lý vào `response` để trả về hoặc dùng ở bước tiếp theo trong `_completion_llm`.
            lambda client: client.chat.completions.create(  # Thực hiện phần biểu thức/lệnh `lambda client: client.chat.completions.create(` trong luồng xử lý này trong `_completion_llm`.
                model=MODEL_NAME,  # Gán giá trị `MODEL_NAME` vào biến `model` để dùng ở các bước tiếp theo trong `_completion_llm`.
                messages=[  # Gán giá trị `[` vào biến `messages` để dùng ở các bước tiếp theo trong `_completion_llm`.
                    {"role": "system", "content": system_prompt},  # Thực hiện phần biểu thức/lệnh `{"role": "system", "content": system_prompt}` trong luồng xử lý này trong `_completion_llm`.
                    {"role": "user", "content": user_prompt},  # Thực hiện phần biểu thức/lệnh `{"role": "user", "content": user_prompt}` trong luồng xử lý này trong `_completion_llm`.
                ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_completion_llm`.
                temperature=0.15,  # Gán giá trị `0.15` vào biến `temperature` để dùng ở các bước tiếp theo trong `_completion_llm`.
                top_p=0.9,  # Gán giá trị `0.9` vào biến `top_p` để dùng ở các bước tiếp theo trong `_completion_llm`.
                max_tokens=max_tokens,  # Gán giá trị `max_tokens` vào biến `max_tokens` để dùng ở các bước tiếp theo trong `_completion_llm`.
                reasoning_format="hidden",  # Gán giá trị `"hidden"` vào biến `reasoning_format` để dùng ở các bước tiếp theo trong `_completion_llm`.
                # Giới hạn mức suy nghĩ ngầm của model để tiết kiệm token (xem _effort_kwargs).
                **_effort_kwargs(MODEL_NAME),  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_completion_llm`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_completion_llm`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_completion_llm`.
        choices = getattr(response, "choices", None) or []  # Gán giá trị `getattr(response, "choices", None) or []` vào biến `choices` để dùng ở các bước tiếp theo trong `_completion_llm`.
        if not choices:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not choices` trong `_completion_llm`.
            return ""  # Trả `""` về cho nơi gọi hàm làm kết quả đầu ra trong `_completion_llm`.
        message = getattr(choices[0], "message", None)  # Lưu nội dung đầu vào vào `message` để các bước sau phân tích/xử lý trong `_completion_llm`.
        return str(getattr(message, "content", "") or "").strip()  # Trả `str(getattr(message, "content", "") or "").strip()` về cho nơi gọi hàm làm kết quả đầu ra trong `_completion_llm`.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        repaired = await complete_truncated_answer(  # Gán giá trị `await complete_truncated_answer(` vào biến `repaired` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            answer=answer_body,  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            mode=mode,  # Gán giá trị `mode` vào biến `mode` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            call_llm=_completion_llm,  # Gán giá trị `_completion_llm` vào biến `call_llm` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            evidence_text=evidence_text,  # Gán giá trị `evidence_text` vào biến `evidence_text` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            max_retries=ANSWER_COMPLETION_MAX_RETRIES,  # Gán giá trị `ANSWER_COMPLETION_MAX_RETRIES` vào biến `max_retries` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            finish_reason=finish_reason,  # Gán giá trị `finish_reason` vào biến `finish_reason` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        logger.warning(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            "[OUTPUT][COMPLETION_GUARD_FAILED] client_id=%s — giữ nguyên reply hiện tại.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            getattr(request, "client_id", None) if "request" in locals() else "anonymous",  # Gọi `getattr` để thực hiện chức năng tương ứng trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
            exc_info=True,  # Gán giá trị `True` vào biến `exc_info` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        repaired = answer_body  # Gán giá trị `answer_body` vào biến `repaired` để dùng ở các bước tiếp theo trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.

    if skin_marker and repaired and "[SKIN:" not in repaired.upper():  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `skin_marker and repaired and "[SKIN:" not in repaire...` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
        repaired = f"{repaired} {skin_marker}".strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `repaired` trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.
    return repaired or answer  # Trả `repaired or answer` về cho nơi gọi hàm làm kết quả đầu ra trong `_hoan_thien_neu_cau_tra_loi_bi_cat`.



PERSONA_REVOICE_MODE = os.getenv("PERSONA_REVOICE_MODE", "auto").strip().lower()  # auto | always | off


async def _apply_persona_guard(  # Khai báo hàm `_apply_persona_guard` để xử lý chức năng `_apply_persona_guard` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_apply_persona_guard`.
    *,  # Dấu này phân tách tham số: các tham số phía sau phải được truyền bằng tên trong `_apply_persona_guard`.
    answer: str,  # Tham số `answer` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_apply_persona_guard`.
    question: str,  # Tham số `question` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_apply_persona_guard`.
    runtime: dict[str, Any],  # Tiếp tục khai báo chữ ký hàm và các tham số đầu vào trong `_apply_persona_guard`.
    recent: list[Any] | None,  # Tham số `recent` nhận dữ liệu kiểu `list[Any] | None` từ nơi gọi hàm trong `_apply_persona_guard`.
    safety_tier: str,  # Tham số `safety_tier` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_apply_persona_guard`.
    crisis_level: str,  # Tham số `crisis_level` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_apply_persona_guard`.
    mode: str,  # Tham số `mode` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_apply_persona_guard`.
    lane: str,  # Tham số `lane` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `_apply_persona_guard`.
    route: str = "",  # Tham số `route` nhận dữ liệu kiểu `str` từ nơi gọi hàm; mặc định là `""` trong `_apply_persona_guard`.
) -> tuple[str, list[str], bool]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `tuple[str, list[str], bool]` trong `_apply_persona_guard`.
    """Bảo đảm persona quyết định cách diễn đạt, kể cả khi RAG/Self-RAG đã sinh câu trả lời.

    - Kiểm tra tất định (khuôn sáo, sai xưng hô, lộ marker, quá nhiều emoji…).
    - Nếu lệch: MỘT lượt viết lại bằng đúng PERSONA LOCK, giữ nguyên dữ kiện. Chỉ nhận bản
      viết lại khi nó thực sự ít lỗi hơn; mọi lỗi/timeout -> giữ bản gốc.
    - Không đụng vào câu trả lời ở tầng an toàn orange/red (Safety có quyền ưu tiên).
    Trả về (answer, issues_phát_hiện, đã_viết_lại).
    """
    if answer and _WEB_SOURCES_HEADER in answer:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `answer and _WEB_SOURCES_HEADER in answer` trong `_apply_persona_guard`.
        # Câu trả lời tra cứu web có danh sách nguồn thật: không viết lại để khỏi làm mất/hỏng nguồn.
        return answer, [], False  # Trả `answer, [], False` về cho nơi gọi hàm làm kết quả đầu ra trong `_apply_persona_guard`.
    if (  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `(` trong `_apply_persona_guard`.
        not answer  # Thực hiện phần biểu thức/lệnh `not answer` trong luồng xử lý này trong `_apply_persona_guard`.
        or safety_tier in ("red", "orange")  # Thực hiện phần biểu thức/lệnh `or safety_tier in ("red", "orange")` trong luồng xử lý này trong `_apply_persona_guard`.
        or crisis_level in ("immediate", "high", "elevated", "distress")  # Thực hiện phần biểu thức/lệnh `or crisis_level in ("immediate", "high", "elevated", "distress")` trong luồng xử lý này trong `_apply_persona_guard`.
        or PERSONA_REVOICE_MODE == "off"  # Thực hiện phần biểu thức/lệnh `or PERSONA_REVOICE_MODE == "off"` trong luồng xử lý này trong `_apply_persona_guard`.
    ):  # Mở một khối lệnh mới; các dòng thụt vào tiếp theo thuộc khối này trong `_apply_persona_guard`.
        return answer, [], False  # Trả `answer, [], False` về cho nơi gọi hàm làm kết quả đầu ra trong `_apply_persona_guard`.
    issues = check_persona_conformance(answer, question, runtime, recent, crisis_level, mode)  # Gán giá trị `check_persona_conformance(answer, question, r...` vào biến `issues` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
    if not issues and PERSONA_REVOICE_MODE != "always":  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not issues and PERSONA_REVOICE_MODE != "always"` trong `_apply_persona_guard`.
        return answer, [], False  # Trả `answer, [], False` về cho nơi gọi hàm làm kết quả đầu ra trong `_apply_persona_guard`.
    if not PERSONA_CONFORMANCE_REWRITE or not API_KEYS:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not PERSONA_CONFORMANCE_REWRITE or not API_KEYS` trong `_apply_persona_guard`.
        logger.warning("[PERSONA][GUARD] lane=%s route=%s issues=%s (không viết lại)", lane, route, issues)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_apply_persona_guard`.
        return answer, issues, False  # Trả `answer, issues, False` về cho nơi gọi hàm làm kết quả đầu ra trong `_apply_persona_guard`.

    marker_match = re.search(r"\s*(\[SKIN:[a-z_]+\])\s*$", answer, flags=re.IGNORECASE)  # Gán giá trị `re.search(r"\s*(\[SKIN:[a-z_]+\])\s*$", answe...` vào biến `marker_match` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
    skin_marker = marker_match.group(1) if marker_match else ""  # Gán giá trị `marker_match.group(1) if marker_match else ""` vào biến `skin_marker` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
    draft = answer[:marker_match.start()].strip() if marker_match else answer.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `draft` trong `_apply_persona_guard`.
    lock = build_persona_runtime_block(  # Gán giá trị `build_persona_runtime_block(` vào biến `lock` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
        runtime, question=question, recent=recent, crisis_level=crisis_level, lane=lane + "_revoice"  # Thực hiện phần biểu thức/lệnh `runtime, question=question, recent=recent, crisis_level=crisi...` trong luồng xử lý này trong `_apply_persona_guard`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_apply_persona_guard`.
    system_prompt = (  # Tạo nội dung hướng dẫn/câu hỏi sẽ gửi cho mô hình AI trong `_apply_persona_guard`.
        SYSTEM_PROMPT  # Đưa tên/giá trị `SYSTEM_PROMPT` vào danh sách tham số hoặc cấu trúc đang khai báo trong `_apply_persona_guard`.
        + "\n\nQUY TẮC CHAT CỐT LÕI:\n" + CORE_CHAT_STYLE  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_apply_persona_guard`.
        + "\n\nVIBE ĐƯỢC CHỌN:\n" + str(runtime.get("persona_line") or "")  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_apply_persona_guard`.
        + "\n\n" + lock  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_apply_persona_guard`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_apply_persona_guard`.
    user_prompt = (  # Tạo nội dung hướng dẫn/câu hỏi sẽ gửi cho mô hình AI trong `_apply_persona_guard`.
        "TIN NHẮN CỦA NGƯỜI DÙNG:\n" + question  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `_apply_persona_guard`.
        + "\n\nBẢN NHÁP (kiến thức/ý chính đúng nhưng giọng chưa đúng persona):\n" + draft  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_apply_persona_guard`.
        + "\n\nVẤN ĐỀ CẦN SỬA: " + "; ".join(issues or ["đảm bảo đúng vân tay persona"])  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_apply_persona_guard`.
        + "\n\nHãy viết lại bản nháp thành câu trả lời cuối cùng đúng giọng persona và đúng cách xưng hô đã mirror. "  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_apply_persona_guard`.
        "Giữ nguyên các dữ kiện, con số, kết luận đúng (được bỏ đoạn mà phần VẤN ĐỀ yêu cầu bỏ); không thêm thông tin mới; không giải thích việc viết lại. "  # Một phần của chuỗi văn bản (prompt/thông báo) ghép nối với các dòng kế bên.
        "Chỉ trả về lời nhắn gửi cho người dùng."  # Một phần của chuỗi văn bản (prompt/thông báo) ghép nối với các dòng kế bên.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_apply_persona_guard`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_apply_persona_guard`.
        response = await key_manager.execute(  # Lưu kết quả xử lý vào `response` để trả về hoặc dùng ở bước tiếp theo trong `_apply_persona_guard`.
            lambda client: client.chat.completions.create(  # Thực hiện phần biểu thức/lệnh `lambda client: client.chat.completions.create(` trong luồng xử lý này trong `_apply_persona_guard`.
                model=MODEL_NAME,  # Gán giá trị `MODEL_NAME` vào biến `model` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
                messages=[  # Gán giá trị `[` vào biến `messages` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
                    {"role": "system", "content": system_prompt},  # Thực hiện phần biểu thức/lệnh `{"role": "system", "content": system_prompt}` trong luồng xử lý này trong `_apply_persona_guard`.
                    {"role": "user", "content": user_prompt},  # Thực hiện phần biểu thức/lệnh `{"role": "user", "content": user_prompt}` trong luồng xử lý này trong `_apply_persona_guard`.
                ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_apply_persona_guard`.
                temperature=0.7,  # Gán giá trị `0.7` vào biến `temperature` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
                top_p=0.9,  # Gán giá trị `0.9` vào biến `top_p` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
                max_tokens=900,  # Gán giá trị `900` vào biến `max_tokens` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
                reasoning_format="hidden",  # Gán giá trị `"hidden"` vào biến `reasoning_format` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
                # Giới hạn mức suy nghĩ ngầm của model để tiết kiệm token (xem _effort_kwargs).
                **_effort_kwargs(MODEL_NAME),  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `_apply_persona_guard`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_apply_persona_guard`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_apply_persona_guard`.
        choices = getattr(response, "choices", None) or []  # Gán giá trị `getattr(response, "choices", None) or []` vào biến `choices` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
        rewritten = str(getattr(getattr(choices[0], "message", None), "content", "") or "").strip() if choices else ""  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `rewritten` trong `_apply_persona_guard`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_apply_persona_guard`.
        logger.warning("[PERSONA][GUARD] lane=%s viết lại thất bại, giữ bản gốc.", lane, exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_apply_persona_guard`.
        return answer, issues, False  # Trả `answer, issues, False` về cho nơi gọi hàm làm kết quả đầu ra trong `_apply_persona_guard`.

    rewritten = re.sub(r"\s*\[SKIN:[a-z_]+\]\s*$", "", rewritten, flags=re.IGNORECASE).strip()  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `rewritten` trong `_apply_persona_guard`.
    if not rewritten or rewritten == FALLBACK_RESPONSE:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not rewritten or rewritten == FALLBACK_RESPONSE` trong `_apply_persona_guard`.
        return answer, issues, False  # Trả `answer, issues, False` về cho nơi gọi hàm làm kết quả đầu ra trong `_apply_persona_guard`.
    remaining = check_persona_conformance(rewritten, question, runtime, recent, crisis_level, mode)  # Gán giá trị `check_persona_conformance(rewritten, question...` vào biến `remaining` để dùng ở các bước tiếp theo trong `_apply_persona_guard`.
    if issues and len(remaining) >= len(issues):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `issues and len(remaining) >= len(issues)` trong `_apply_persona_guard`.
        logger.warning("[PERSONA][GUARD] lane=%s bản viết lại không tốt hơn (%s) -> giữ bản gốc.", lane, remaining)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_apply_persona_guard`.
        return answer, issues, False  # Trả `answer, issues, False` về cho nơi gọi hàm làm kết quả đầu ra trong `_apply_persona_guard`.
    logger.info("[PERSONA][GUARD] lane=%s route=%s đã viết lại đúng giọng; issues_trước=%s sau=%s", lane, route, issues, remaining)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_apply_persona_guard`.
    return (f"{rewritten} {skin_marker}".strip() if skin_marker else rewritten), issues, True  # Trả `(f"{rewritten} {skin_marker}".strip() if skin_marker else...` về cho nơi gọi hàm làm kết quả đầu ra trong `_apply_persona_guard`.