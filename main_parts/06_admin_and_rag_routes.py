_RAG_AGENT_DEPS = RagAgentDeps(  # Gán giá trị `RagAgentDeps(` vào biến `_RAG_AGENT_DEPS` để dùng ở các bước tiếp theo.
    retrieve_fn=retrieve,  # Gán giá trị `retrieve` vào biến `retrieve_fn` để dùng ở các bước tiếp theo.
    assess_crisis_fn=assess_crisis,  # Gán giá trị `assess_crisis` vào biến `assess_crisis_fn` để dùng ở các bước tiếp theo.
    write_alert_fn=write_alert,  # Gán giá trị `write_alert` vào biến `write_alert_fn` để dùng ở các bước tiếp theo.
    dispatch_alert_fn=dispatch_multichannel_alert,  # Gán giá trị `dispatch_multichannel_alert` vào biến `dispatch_alert_fn` để dùng ở các bước tiếp theo.
    get_dass_history_fn=get_dass_history,  # Gán giá trị `get_dass_history` vào biến `get_dass_history_fn` để dùng ở các bước tiếp theo.
    is_casual_fn=_is_casual_message,  # Gán giá trị `_is_casual_message` vào biến `is_casual_fn` để dùng ở các bước tiếp theo.
    rag_context_relevant_fn=_rag_context_is_relevant,  # Gán giá trị `_rag_context_is_relevant` vào biến `rag_context_relevant_fn` để dùng ở các bước tiếp theo.
    call_llm=key_manager.execute,  # Gán giá trị `key_manager.execute` vào biến `call_llm` để dùng ở các bước tiếp theo.
    model_name=MODEL_NAME,  # Gán giá trị `MODEL_NAME` vào biến `model_name` để dùng ở các bước tiếp theo.
    small_model_name=SMALL_MODEL_NAME,  # Gán giá trị `SMALL_MODEL_NAME` vào biến `small_model_name` để dùng ở các bước tiếp theo.
    base_system_prompt=SYSTEM_PROMPT,  # Gán giá trị `SYSTEM_PROMPT` vào biến `base_system_prompt` để dùng ở các bước tiếp theo.
    persona_prompts=PERSONA_PROMPTS,  # Gán giá trị `PERSONA_PROMPTS` vào biến `persona_prompts` để dùng ở các bước tiếp theo.
    national_hotline_label=NATIONAL_HOTLINE_LABEL,  # Gán giá trị `NATIONAL_HOTLINE_LABEL` vào biến `national_hotline_label` để dùng ở các bước tiếp theo.
    national_hotline_number=NATIONAL_HOTLINE_NUMBER,  # Gán giá trị `NATIONAL_HOTLINE_NUMBER` vào biến `national_hotline_number` để dùng ở các bước tiếp theo.
    auto_dispatch_on_immediate=AUTO_DISPATCH_ON_IMMEDIATE,  # Gán giá trị `AUTO_DISPATCH_ON_IMMEDIATE` vào biến `auto_dispatch_on_immediate` để dùng ở các bước tiếp theo.
    get_memory_fn=get_user_memory,  # Gán giá trị `get_user_memory` vào biến `get_memory_fn` để dùng ở các bước tiếp theo.
    search_memory_fn=search_user_memory,  # Gán giá trị `search_user_memory` vào biến `search_memory_fn` để dùng ở các bước tiếp theo.
    intent_classifier_fn=None,  # Gán giá trị `None` vào biến `intent_classifier_fn` để dùng ở các bước tiếp theo.
    reasoning_effort=GROQ_REASONING_EFFORT,  # Gán giá trị `GROQ_REASONING_EFFORT` vào biến `reasoning_effort` để dùng ở các bước tiếp theo.
    max_query_expansions=2,  # Gán giá trị `2` vào biến `max_query_expansions` để dùng ở các bước tiếp theo.
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).

# build_rag_graph() compile đồ thị MỘT LẦN — KHÔNG được gọi lại mỗi request
# (compile tốn kém hơn nhiều so với .ainvoke() trên một graph đã compile sẵn).
RAG_AGENT_GRAPH = build_rag_graph(_RAG_AGENT_DEPS)  # Gán giá trị `build_rag_graph(_RAG_AGENT_DEPS)` vào biến `RAG_AGENT_GRAPH` để dùng ở các bước tiếp theo.

if USE_SELF_RAG_AGENT:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `USE_SELF_RAG_AGENT`.
    logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.
        "[BOOT][RAG_AGENT] Self-RAG Agentic Workflow (LangGraph) ĐANG BẬT cho "
        "/api/chat. auto_dispatch_on_immediate=%s. Đặt USE_SELF_RAG_AGENT=false "
        "trong .env để rollback về pipeline tuyến tính gốc của Đêm 1.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
        AUTO_DISPATCH_ON_IMMEDIATE,  # Đưa tên/giá trị `AUTO_DISPATCH_ON_IMMEDIATE` vào danh sách tham số hoặc cấu trúc đang khai báo.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    if SMALL_MODEL_NAME:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `SMALL_MODEL_NAME`.
        logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.
            "[BOOT][MODEL_ROUTING] Model Routing ĐANG BẬT — lane 'simple' "
            "(chào hỏi/tâm trạng ngắn) dùng model nhỏ/nhanh '%s'; lane "
            "'knowledge'/'complex' vẫn dùng model chính '%s'. Đặt "
            "GROQ_SMALL_MODEL=\"\" trong .env để tắt (mọi lane dùng model chính).",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            SMALL_MODEL_NAME,  # Đưa tên/giá trị `SMALL_MODEL_NAME` vào danh sách tham số hoặc cấu trúc đang khai báo.
            MODEL_NAME,  # Đưa tên/giá trị `MODEL_NAME` vào danh sách tham số hoặc cấu trúc đang khai báo.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng.
        logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.
            "[BOOT][MODEL_ROUTING] GROQ_SMALL_MODEL rỗng — Model Routing chỉ "
            "còn tác dụng bỏ qua RAG cho lane 'simple' (vẫn dùng model "
            "chính '%s' cho mọi lane, không đổi model).",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
            MODEL_NAME,  # Đưa tên/giá trị `MODEL_NAME` vào danh sách tham số hoặc cấu trúc đang khai báo.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng.
    logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời.
        "[BOOT][RAG_AGENT] Self-RAG Agentic Workflow ĐANG TẮT — /api/chat dùng "
        "pipeline tuyến tính gốc của Đêm 1 (generate_answer())."
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


def _rate_limited(client_ip: str, path: str) -> tuple[bool, int]:  # Khai báo hàm `_rate_limited` để xử lý chức năng `_rate_limited` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_rate_limited`.
    """Apply independent limits per endpoint so TTS won't exhaust chat's bucket."""
    limit, window_seconds = RATE_LIMITS_BY_PATH.get(  # Thực hiện phần biểu thức/lệnh `limit, window_seconds = RATE_LIMITS_BY_PATH.get(` trong luồng xử lý này trong `_rate_limited`.
        path, (RATE_LIMIT, RATE_WINDOW_SECONDS)  # Thực hiện phần biểu thức/lệnh `path, (RATE_LIMIT, RATE_WINDOW_SECONDS)` trong luồng xử lý này trong `_rate_limited`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_rate_limited`.
    # Keep endpoint buckets independent for each client IP.
    bucket_key = f"{client_ip}:{path}"  # Gán giá trị `f"{client_ip}:{path}"` vào biến `bucket_key` để dùng ở các bước tiếp theo trong `_rate_limited`.
    now = time.monotonic()  # Gán giá trị `time.monotonic()` vào biến `now` để dùng ở các bước tiếp theo trong `_rate_limited`.

    with _RATE_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_rate_limited`.
        history = _RATE_HISTORY[bucket_key]  # Gán giá trị `_RATE_HISTORY[bucket_key]` vào biến `history` để dùng ở các bước tiếp theo trong `_rate_limited`.

        while history and now - history[0] >= window_seconds:  # Tiếp tục vòng lặp khi điều kiện `history and now - history[0] >= window_sec...` vẫn đúng trong `_rate_limited`.
            history.popleft()  # Gọi `history.popleft` để thực hiện chức năng tương ứng trong `_rate_limited`.

        if len(history) >= limit:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `len(history) >= limit` trong `_rate_limited`.
            return True, window_seconds  # Trả `True, window_seconds` về cho nơi gọi hàm làm kết quả đầu ra trong `_rate_limited`.

        history.append(now)  # Thêm một phần tử vào cuối danh sách hiện tại trong `_rate_limited`.
        return False, window_seconds  # Trả `False, window_seconds` về cho nơi gọi hàm làm kết quả đầu ra trong `_rate_limited`.


PANIC_COOLDOWN_SECONDS = 8.0  # Gán giá trị `8.0` vào biến `PANIC_COOLDOWN_SECONDS` để dùng ở các bước tiếp theo.
_PANIC_LAST_CALL: dict[str, float] = {}  # Khai báo trường/khóa `_PANIC_LAST_CALL` và giá trị hoặc kiểu dữ liệu đi kèm.
_PANIC_LOCK = threading.RLock()  # Gán giá trị `threading.RLock()` vào biến `_PANIC_LOCK` để dùng ở các bước tiếp theo.


def _panic_rate_limited(key: str) -> bool:  # Khai báo hàm `_panic_rate_limited` để xử lý chức năng `_panic_rate_limited` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_panic_rate_limited`.
    now = time.monotonic()  # Gán giá trị `time.monotonic()` vào biến `now` để dùng ở các bước tiếp theo trong `_panic_rate_limited`.
    with _PANIC_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_panic_rate_limited`.
        last = _PANIC_LAST_CALL.get(key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_panic_rate_limited`.
        if last is not None and now - last < PANIC_COOLDOWN_SECONDS:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `last is not None and now - last < PANIC_COOLDOWN_SEC...` trong `_panic_rate_limited`.
            return True  # Trả kết quả đúng để báo thao tác/điều kiện đã đạt trong `_panic_rate_limited`.
        _PANIC_LAST_CALL[key] = now  # Thực hiện phần biểu thức/lệnh `_PANIC_LAST_CALL[key] = now` trong luồng xử lý này trong `_panic_rate_limited`.
        return False  # Trả kết quả sai để báo thao tác/điều kiện chưa đạt trong `_panic_rate_limited`.


def _session_from_authorization(authorization: str | None) -> tuple[str, dict[str, Any]] | None:  # Khai báo hàm `_session_from_authorization` để xử lý chức năng `_session_from_authorization` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_session_from_authorization`.
    header = (authorization or "").strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `header` trong `_session_from_authorization`.
    token = header[7:].strip() if header.lower().startswith("bearer ") else ""  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `token` trong `_session_from_authorization`.
    if not token:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not token` trong `_session_from_authorization`.
        return None  # Trả `None`, nghĩa là không có giá trị kết quả cụ thể trong `_session_from_authorization`.
    return _authenticate_token(token)  # Trả `_authenticate_token(token)` về cho nơi gọi hàm làm kết quả đầu ra trong `_session_from_authorization`.


def require_admin(  # Khai báo hàm `require_admin` để xử lý chức năng `require_admin` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `require_admin`.
    x_admin_key: str | None = None,  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `None` trong `require_admin`.
    authorization: str | None = None,  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `None` trong `require_admin`.
) -> None:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `None` trong `require_admin`.
    # Legacy admin-key access remains supported.
    if ADMIN_KEY and x_admin_key == ADMIN_KEY:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `ADMIN_KEY and x_admin_key == ADMIN_KEY` trong `require_admin`.
        return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `require_admin`.

    session = _session_from_authorization(authorization)  # Gán giá trị `_session_from_authorization(authorization)` vào biến `session` để dùng ở các bước tiếp theo trong `require_admin`.
    if session:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `session` trong `require_admin`.
        username, account = session  # Thực hiện phần biểu thức/lệnh `username, account = session` trong luồng xử lý này trong `require_admin`.
        status = _auth_status(account)  # Gán giá trị `_auth_status(account)` vào biến `status` để dùng ở các bước tiếp theo trong `require_admin`.
        if _is_admin_account(username, account) and status["approved"] and status["active"]:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_is_admin_account(username, account) and status["app...` trong `require_admin`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `require_admin`.

    # Đăng nhập quản trị mặc định (username/password qua /api/admin/login)
    # luôn khả dụng bất kể ADMIN_KEY đã cấu hình hay chưa, nên ở đây chỉ còn
    # một lý do khiến request bị từ chối: token/ADMIN_KEY không hợp lệ.
    raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `require_admin`.
        status_code=401,  # Gán giá trị `401` vào biến `status_code` để dùng ở các bước tiếp theo trong `require_admin`.
        detail="Phiên quản trị không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại tại /admin.",  # Gán giá trị `"Phiên quản trị không hợp lệ hoặc đã hết hạn....` vào biến `detail` để dùng ở các bước tiếp theo trong `require_admin`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `require_admin`.


def _pdf_font_name() -> str:  # Khai báo hàm `_pdf_font_name` để xử lý chức năng `_pdf_font_name` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_pdf_font_name`.
    if not REPORTLAB_AVAILABLE:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not REPORTLAB_AVAILABLE` trong `_pdf_font_name`.
        return "Helvetica"  # Trả `"Helvetica"` về cho nơi gọi hàm làm kết quả đầu ra trong `_pdf_font_name`.

    windir = os.getenv("WINDIR", r"C:\Windows")  # Gán giá trị `os.getenv("WINDIR", r"C:\Windows")` vào biến `windir` để dùng ở các bước tiếp theo trong `_pdf_font_name`.
    windows_candidates = (  # Gán giá trị `(` vào biến `windows_candidates` để dùng ở các bước tiếp theo trong `_pdf_font_name`.
        ("GiaHanArial", Path(windir) / "Fonts" / "arial.ttf"),  # Thực hiện phần biểu thức/lệnh `("GiaHanArial", Path(windir) / "Fonts" / "arial.ttf")` trong luồng xử lý này trong `_pdf_font_name`.
        ("GiaHanTahoma", Path(windir) / "Fonts" / "tahoma.ttf"),  # Thực hiện phần biểu thức/lệnh `("GiaHanTahoma", Path(windir) / "Fonts" / "tahoma.ttf")` trong luồng xử lý này trong `_pdf_font_name`.
        ("GiaHanSegoeUI", Path(windir) / "Fonts" / "segoeui.ttf"),  # Thực hiện phần biểu thức/lệnh `("GiaHanSegoeUI", Path(windir) / "Fonts" / "segoeui.ttf")` trong luồng xử lý này trong `_pdf_font_name`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_pdf_font_name`.
    unix_candidates = (  # Gán giá trị `(` vào biến `unix_candidates` để dùng ở các bước tiếp theo trong `_pdf_font_name`.
        ("GiaHanDejaVu", Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")),  # Thực hiện phần biểu thức/lệnh `("GiaHanDejaVu", Path("/usr/share/fonts/truetype/dejavu/DejaV...` trong luồng xử lý này trong `_pdf_font_name`.
        ("GiaHanNotoSans", Path("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf")),  # Thực hiện phần biểu thức/lệnh `("GiaHanNotoSans", Path("/usr/share/fonts/truetype/noto/NotoS...` trong luồng xử lý này trong `_pdf_font_name`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_pdf_font_name`.

    registered = set(pdfmetrics.getRegisteredFontNames())  # Tạo tập hợp để lưu giá trị không trùng lặp trong `_pdf_font_name`.

    for font_name, font_path in (*windows_candidates, *unix_candidates):  # Lặp qua `(*windows_candidates, *unix_candidates)`; mỗi lượt đưa phần tử vào biến `font_name, font_path` để xử lý trong `_pdf_font_name`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_pdf_font_name`.
            if font_path.exists():  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `font_path.exists()` trong `_pdf_font_name`.
                if font_name not in registered:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `font_name not in registered` trong `_pdf_font_name`.
                    pdfmetrics.registerFont(TTFont(font_name, str(font_path)))  # Gọi `pdfmetrics.registerFont` để thực hiện chức năng tương ứng trong `_pdf_font_name`.
                return font_name  # Trả `font_name` về cho nơi gọi hàm làm kết quả đầu ra trong `_pdf_font_name`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_pdf_font_name`.
            continue  # Bỏ qua phần còn lại của lượt này và chuyển sang lượt lặp kế tiếp trong `_pdf_font_name`.

    return "Helvetica"  # Trả `"Helvetica"` về cho nơi gọi hàm làm kết quả đầu ra trong `_pdf_font_name`.


def _pdf_bold_font_name() -> str:  # Khai báo hàm `_pdf_bold_font_name` để xử lý chức năng `_pdf_bold_font_name` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_pdf_bold_font_name`.
    if not REPORTLAB_AVAILABLE:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not REPORTLAB_AVAILABLE` trong `_pdf_bold_font_name`.
        return "Helvetica-Bold"  # Trả `"Helvetica-Bold"` về cho nơi gọi hàm làm kết quả đầu ra trong `_pdf_bold_font_name`.

    windir = os.getenv("WINDIR", r"C:\Windows")  # Gán giá trị `os.getenv("WINDIR", r"C:\Windows")` vào biến `windir` để dùng ở các bước tiếp theo trong `_pdf_bold_font_name`.
    candidates = (  # Gán giá trị `(` vào biến `candidates` để dùng ở các bước tiếp theo trong `_pdf_bold_font_name`.
        ("GiaHanArial-Bold", Path(windir) / "Fonts" / "arialbd.ttf"),  # Thực hiện phần biểu thức/lệnh `("GiaHanArial-Bold", Path(windir) / "Fonts" / "arialbd.ttf")` trong luồng xử lý này trong `_pdf_bold_font_name`.
        ("GiaHanTahoma-Bold", Path(windir) / "Fonts" / "tahomabd.ttf"),  # Thực hiện phần biểu thức/lệnh `("GiaHanTahoma-Bold", Path(windir) / "Fonts" / "tahomabd.ttf")` trong luồng xử lý này trong `_pdf_bold_font_name`.
        ("GiaHanSegoeUI-Bold", Path(windir) / "Fonts" / "segoeuib.ttf"),  # Thực hiện phần biểu thức/lệnh `("GiaHanSegoeUI-Bold", Path(windir) / "Fonts" / "segoeuib.ttf")` trong luồng xử lý này trong `_pdf_bold_font_name`.
        ("GiaHanDejaVu-Bold", Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")),  # Thực hiện phần biểu thức/lệnh `("GiaHanDejaVu-Bold", Path("/usr/share/fonts/truetype/dejavu/...` trong luồng xử lý này trong `_pdf_bold_font_name`.
        ("GiaHanNotoSans-Bold", Path("/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf")),  # Thực hiện phần biểu thức/lệnh `("GiaHanNotoSans-Bold", Path("/usr/share/fonts/truetype/noto/...` trong luồng xử lý này trong `_pdf_bold_font_name`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_pdf_bold_font_name`.

    registered = set(pdfmetrics.getRegisteredFontNames())  # Tạo tập hợp để lưu giá trị không trùng lặp trong `_pdf_bold_font_name`.
    for font_name, font_path in candidates:  # Lặp qua `candidates`; mỗi lượt đưa phần tử vào biến `font_name, font_path` để xử lý trong `_pdf_bold_font_name`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_pdf_bold_font_name`.
            if font_path.exists():  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `font_path.exists()` trong `_pdf_bold_font_name`.
                if font_name not in registered:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `font_name not in registered` trong `_pdf_bold_font_name`.
                    pdfmetrics.registerFont(TTFont(font_name, str(font_path)))  # Gọi `pdfmetrics.registerFont` để thực hiện chức năng tương ứng trong `_pdf_bold_font_name`.
                return font_name  # Trả `font_name` về cho nơi gọi hàm làm kết quả đầu ra trong `_pdf_bold_font_name`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_pdf_bold_font_name`.
            continue  # Bỏ qua phần còn lại của lượt này và chuyển sang lượt lặp kế tiếp trong `_pdf_bold_font_name`.

    return "Helvetica-Bold"  # Trả `"Helvetica-Bold"` về cho nơi gọi hàm làm kết quả đầu ra trong `_pdf_bold_font_name`.


def _pdf_safe_text(text: str) -> str:  # Khai báo hàm `_pdf_safe_text` để xử lý chức năng `_pdf_safe_text` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_pdf_safe_text`.
    value = str(text)  # Gán giá trị `str(text)` vào biến `value` để dùng ở các bước tiếp theo trong `_pdf_safe_text`.

    if _pdf_font_name() != "Helvetica":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_pdf_font_name() != "Helvetica"` trong `_pdf_safe_text`.
        return value  # Trả `value` về cho nơi gọi hàm làm kết quả đầu ra trong `_pdf_safe_text`.

    normalized = unicodedata.normalize("NFKD", value)  # Chuẩn hóa cách mã hóa Unicode để chữ tiếng Việt được xử lý nhất quán trong `_pdf_safe_text`.
    return "".join(  # Trả `"".join(` về cho nơi gọi hàm làm kết quả đầu ra trong `_pdf_safe_text`.
        character  # Đưa tên/giá trị `character` vào danh sách tham số hoặc cấu trúc đang khai báo trong `_pdf_safe_text`.
        for character in normalized  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `_pdf_safe_text`.
        if not unicodedata.combining(character)  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not unicodedata.combining(character)` trong `_pdf_safe_text`.
    ).encode("ascii", "ignore").decode("ascii")  # Thực hiện phần biểu thức/lệnh `).encode("ascii", "ignore").decode("ascii")` trong luồng xử lý này trong `_pdf_safe_text`.


def _admin_page() -> str:  # Khai báo hàm `_admin_page` để xử lý chức năng `_admin_page` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_admin_page`.
    """Trang điều hành Admin tách CSS/JS riêng để dễ bảo trì và không làm main.py phình thêm.

    Static assets được phục vụ từ /web bởi app.mount() bên dưới.
    """
    # Trả HTML của trang quản trị dưới dạng raw string để giữ nguyên CSS/JavaScript nhúng.
    # Không thêm comment Python vào phần HTML bên dưới vì đó là nội dung giao diện trả về trình duyệt.
    return r"""<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trương Gia Hân — Command Center</title>
<link rel="stylesheet" href="/web/css/quan_tri.css">
<link rel="stylesheet" href="/web/css/canh_bao_khan_cap_admin.css?v=20261101">
</head>
<body class="admin-body">
<div class="admin-shell">
  <header class="admin-topbar">
    <div class="brand-lockup">
      <div class="brand-mark">H</div>
      <div>
        <div class="brand-name">TRƯƠNG GIA HÂN</div>
        <div class="brand-sub">AI COMMAND CENTER · ADMIN v2.0</div>
      </div>
    </div>
    <div class="topbar-right">
      <span class="system-chip"><i></i><span id="systemPulse">ADMIN · CHƯA ĐO PROVIDER</span></span>
      <span class="admin-user-chip">👑 <b>Huy Admin</b></span>
    </div>
  </header>

  <section class="auth-panel" id="authPanel">
    <div>
      <div class="eyebrow">SECURE ADMIN ACCESS</div>
      <h1>Truy cập trung tâm điều hành</h1>
      <p>Đăng nhập để quản lý tài khoản, tín hiệu cảm xúc, cảnh báo, kiến thức và lớp bảo mật.</p>
    </div>
    <div class="auth-form">
      <label>Tên admin<input id="adminUser" value="Huy" autocomplete="username"></label>
      <label>Mật khẩu<input id="adminPass" type="password" autocomplete="current-password"></label>
      <div class="auth-actions">
        <button class="primary" id="loginAdminBtn" type="button">Đăng nhập</button>
        <input id="key" type="password" placeholder="ADMIN_KEY (dự phòng)">
        <button id="logoutAdminBtn" type="button">Đăng xuất</button>
      </div>
      <div id="loginState" class="notice">Chưa đăng nhập quản trị.</div>
      <div id="systemErrorBanner" class="notice danger hidden"></div>
    </div>
  </section>

  <main id="dashboard" class="hidden">
    <section class="hero-panel">
      <div>
        <div class="eyebrow">OPERATIONS / HUMAN-SAFE CONTROL</div>
        <h2>Điều hành hệ thống</h2>
        <p>Không ồn ào, không dư thừa. Chỉ giữ các tín hiệu và hành động mà người điều hành cần nhìn thấy ngay.</p>
      </div>
      <div class="hero-actions">
        <button class="ghost primary-soft" id="refreshAllBtn" type="button">↻ Đồng bộ</button>
        <button class="ghost research-export-btn" id="exportDatasetBtn" type="button">⇩ Xuất Dataset .CSV</button>
        <button class="ghost" id="openUsersBtn" type="button">👥 Người dùng</button>
        <button class="ghost" id="openSecurityBtn" type="button">🛡️ Bảo mật</button>
      </div>
    </section>

    <nav class="tabs" aria-label="Admin navigation">
      <button class="tab active" data-tab="overview">Tổng quan</button>
      <button class="tab" data-tab="users">Tài khoản</button>
      <button class="tab" data-tab="emotions">Cảm xúc</button>
      <button class="tab" data-tab="alerts">Cảnh báo</button>
      <button class="tab" data-tab="ratings">Đánh giá</button>
      <button class="tab" data-tab="map">Sơ đồ</button>
      <button class="tab" data-tab="security">Bảo mật</button>
      <button class="tab" data-tab="pending-learning">Học chờ duyệt</button>
      <button class="tab" data-tab="system">Hệ thống</button>
      <button class="tab" data-tab="ai-monitor">AI Giám sát</button>
    </nav>

    <section class="tab-panel active" id="panel-overview">
      <div class="metric-grid" id="overviewMetrics"></div>
      <div class="overview-grid">
        <section class="panel-card urgent-card">
          <div class="section-head"><div><div class="eyebrow danger-text">PRIORITY SIGNAL</div><h3>Khẩn cấp</h3></div><button class="ghost" id="openUrgentBtn" type="button">Mở hàng khẩn</button></div>
          <div id="urgentSummary" class="urgent-list"></div>
        </section>
        <section class="panel-card">
          <div class="section-head"><div><div class="eyebrow">OPERATIONS</div><h3>Thao tác nhanh</h3></div></div>
          <div class="quick-grid">
            <button class="quick" data-go="users"><b>＋</b><span>Tạo tài khoản</span></button>
            <button class="quick" data-go="users"><b>✓</b><span>Duyệt tài khoản</span></button>
            <button class="quick" data-go="alerts"><b>🚨</b><span>Kiểm tra cảnh báo</span></button>
            <button class="quick" data-go="security"><b>🛡</b><span>Giới hạn gửi ảnh</span></button>
          </div>
          <div id="overviewStatus" class="notice soft">Đang đồng bộ dữ liệu…</div>
        </section>
      </div>
    </section>

    <section class="tab-panel" id="panel-users">
      <section class="panel-card">
        <div class="section-head">
          <div><div class="eyebrow">USER OPERATIONS</div><h3>Chi tiết theo tài khoản</h3><p class="hint">Tài khoản <b>khẩn cấp</b> được ưu tiên lên đầu và highlight nền hồng/đỏ nhạt.</p></div>
          <button class="ghost" id="loadUsersBtn" type="button">↻ Làm mới</button>
        </div>
        <div class="users-toolbar">
          <div class="search-box"><span>⌕</span><input id="userSearch" type="search" placeholder="Tìm tài khoản…"></div>
          <div class="filter-box" id="userFilters">
            <button class="filter active" data-user-filter="all">Tất cả</button>
            <button class="filter" data-user-filter="urgent">🚨 Khẩn</button>
            <button class="filter" data-user-filter="pending">Chờ duyệt</button>
            <button class="filter" data-user-filter="active">Đang dùng</button>
            <button class="filter" data-user-filter="locked">Khóa</button>
          </div>
        </div>
        <div id="usersTable" class="users-table"></div>
        <div id="userActionState" class="notice soft">Chọn một tài khoản để thao tác.</div>
      </section>

      <div class="split-grid">
        <section class="panel-card">
          <div class="section-head"><div><div class="eyebrow">PROVISION</div><h3>Cấp tài khoản</h3></div></div>
          <div class="form-grid">
            <label>Tên tài khoản<input id="newUsername" placeholder="beta01" autocomplete="off"></label>
            <label>Mật khẩu<input id="newPassword" type="password" placeholder="Ít nhất 4 ký tự" autocomplete="new-password"></label>
            <label>Thời gian (phút)<input id="newMinutes" type="number" min="0" value="43200"></label>
            <label>Lượt chat tối đa<input id="newQuestions" type="number" min="0" value="200"></label>
          </div>
          <div class="preset-row">
            <button class="preset" data-preset="1440|50">1 ngày · 50</button>
            <button class="preset" data-preset="10080|100">7 ngày · 100</button>
            <button class="preset" data-preset="43200|200">30 ngày · 200</button>
            <button class="preset" data-preset="0|0">∞ Không giới hạn</button>
          </div>
          <div class="toolbar-line"><button class="primary" id="createUserBtn" type="button">＋ Cấp tài khoản</button><button class="ghost" id="generatePasswordBtn" type="button">🔐 Tạo mật khẩu</button></div>
        </section>
        <section class="panel-card">
          <div class="section-head"><div><div class="eyebrow">ADMIN NOTES</div><h3>Nguyên tắc vận hành</h3></div></div>
          <ul class="clean-list">
            <li><b>Khẩn cấp</b><span>luôn được đưa lên đầu bảng để giảm thời gian phát hiện.</span></li>
            <li><b>Mật khẩu</b><span>không bao giờ hiển thị trong danh sách sau khi tạo.</span></li>
            <li><b>Khóa</b><span>khóa tài khoản qua API; token cũ sẽ bị kiểm tra active ở request kế tiếp.</span></li>
          </ul>
        </section>
      </div>
    </section>

    <section class="tab-panel" id="panel-emotions">
      <section class="panel-card">
        <div class="section-head">
          <div><div class="eyebrow">EMOTION MONITOR</div><h3>Trạng thái cảm xúc</h3><p class="hint">Tổng hợp tín hiệu ngôn ngữ, không phải chẩn đoán.</p></div>
          <button class="ghost" id="loadEmotionsBtn" type="button">↻ Làm mới</button>
        </div>
        <div id="emotionMetrics" class="metric-grid compact"></div>
        <div id="emotionTable" class="table-wrap"></div>
      </section>
      <section class="panel-card research-card">
        <div class="section-head">
          <div><div class="eyebrow">RESEARCH / PRE–POST</div><h3>So sánh stress trước và sau 2 tuần</h3><p class="hint">Paired t-test trên các cặp dữ liệu thực có trong <code>data/research/stress_pre_post.csv</code>.</p></div>
          <span class="research-badge">N mục tiêu: 80</span>
        </div>
        <div id="stressResearch" class="research-analysis">
          <div class="empty-state">Đang tải phân tích…</div>
        </div>
      </section>
    </section>

    <section class="tab-panel" id="panel-alerts">
      <section class="panel-card">
        <div class="section-head"><div><div class="eyebrow danger-text">SAFETY ALERTS</div><h3>Cảnh báo gần nhất</h3></div><button class="ghost" id="loadAlertsBtn" type="button">↻ Làm mới</button></div>
        <div id="pressureResearch" class="pressure-research">
          <div class="research-headline"><div><div class="eyebrow">RESEARCH / PRESSURE CLUSTERS</div><h4>Word Cloud nhóm nguyên nhân áp lực</h4><p class="hint" id="pressureResearchNote">Đang tải nhóm nguyên nhân…</p></div><span class="research-badge">AI grouping</span></div>
          <div id="pressureCloud" class="pressure-cloud"><div class="empty-state">Đang tải…</div></div>
        </div>
        <div id="alerts" class="alerts-list"></div>
      </section>
    </section>

    <section class="tab-panel" id="panel-ratings">
      <section class="panel-card"><div class="section-head"><div><div class="eyebrow">FEEDBACK</div><h3>Đánh giá Hân</h3></div><button class="ghost" id="loadRatingsBtn" type="button">↻ Làm mới</button></div><div id="ratingSummary" class="metric-grid compact"></div><div id="ratingsList" class="ratings-list"></div></section>
    </section>

    <section class="tab-panel" id="panel-map">
      <section class="panel-card" id="hso-root"><!-- Sơ đồ kiến trúc toàn diện Hân AI (bản Việt hóa, không còn tên file/hàm); CSS so_do_kien_truc.css, JS so_do_kien_truc.js -->
        <div class="eyebrow">SƠ ĐỒ HỆ THỐNG</div><!-- Nhãn nhỏ -->
        <h3>Sơ đồ kiến trúc toàn diện Hân AI</h3><!-- Tiêu đề thẻ -->
        <div class="hso-toolbar"><!-- Thanh công cụ -->
          <div class="hso-filters" role="group" aria-label="Bộ lọc tô sáng luồng"><button type="button" class="hso-ctrl-btn hso-filter-btn hso-active" data-filter="all">1. Tổng thể</button><button type="button" class="hso-ctrl-btn hso-filter-btn" data-filter="ha">2. Hạ tầng &amp; dự phòng</button><button type="button" class="hso-ctrl-btn hso-filter-btn" data-filter="chat">3. Luồng chat &amp; tra cứu tài liệu</button><button type="button" class="hso-ctrl-btn hso-filter-btn" data-filter="sos">4. An toàn SOS 2 lớp</button><button type="button" class="hso-ctrl-btn hso-filter-btn" data-filter="multimodal">5. Mắt · Trực tiếp · Giọng nói</button><button type="button" class="hso-ctrl-btn hso-filter-btn" data-filter="garden">6. Vườn 2D ↔ Hân AI</button><button type="button" class="hso-ctrl-btn hso-filter-btn" data-filter="admin">7. Trang quản trị</button></div><!-- 7 nút lọc luồng -->
          <div class="hso-tools"><div class="hso-zoomgroup"><button type="button" class="hso-zoom-btn hso-active" data-zoom="fit">Vừa khung</button><button type="button" class="hso-zoom-btn" data-zoom="0.75">75%</button><button type="button" class="hso-zoom-btn" data-zoom="0.9">90%</button><button type="button" class="hso-zoom-btn" data-zoom="1">100%</button></div><button type="button" class="hso-print-btn" id="hso-print">In / Xuất PDF (A4 ngang)</button></div><!-- Zoom và in -->
        </div>
        <p class="hso-hint">Bấm vào bất kỳ khối nào để xem ghi chú chi tiết. Chọn một nút lọc để tô sáng luồng tương ứng.</p><!-- Cách dùng -->
        <div class="hso-scroll" id="hso-scroll"><div class="hso-stage" id="hso-stage"><div class="hso-sheet" id="hso-sheet"><!-- Tờ sơ đồ 1560px -->
        <svg class="hso-svg" id="hso-svg" aria-hidden="true"></svg><!-- Lớp mũi tên do JS vẽ, nằm DƯỚI các ô -->
<!-- TIÊU ĐỀ TRÊN TỜ SƠ ĐỒ (HIỆN KHI IN) -->
        <div class="hso-flex hso-items-end hso-justify-between hso-border-b hso-border-slate-200 hso-pb-2p5 hso-mb-4">
          <div>
            <div class="hso-flex hso-items-center hso-gap-1p5 hso-mb-1">
              <span class="hso-px-2 hso-py-0p5 hso-rounded-full hso-text-9p5px hso-font-bold hso-bg-indigo-100 hso-text-indigo-800 hso-border hso-border-indigo-200">DỰ ÁN KHKT — TRƯƠNG GIA HÂN (HÂN AI)</span>
              <span class="hso-px-2 hso-py-0p5 hso-rounded-full hso-text-9p5px hso-font-bold hso-bg-emerald-100 hso-text-emerald-800 hso-border hso-border-emerald-200">TỰ ĐỔI MÁY CHỦ · TRA CỨU TÀI LIỆU CHUẨN · SOS 2 LỚP · ĐA PHƯƠNG THỨC · CHẾ ĐỘ ẨN DANH</span>
            </div>
            <h2 class="hso-text-16px hso-font-extrabold hso-text-slate-900 hso-tracking-tight hso-m-0">
              SƠ ĐỒ KIẾN TRÚC HỆ THỐNG TOÀN DIỆN — HÂN AI &amp; TRUNG TÂM QUẢN TRỊ
            </h2>
          </div>

          <div class="hso-flex hso-items-center hso-gap-4 hso-text-10p5px hso-text-slate-600 hso-font-semibold">
            <span class="hso-inline-flex hso-items-center hso-gap-1p5">
              <svg width="24" height="10" viewBox="0 0 24 10"><line x1="0" y1="5" x2="18" y2="5" stroke="#4f46e5" stroke-width="2"/><polygon points="18,2 24,5 18,8" fill="#4f46e5"/></svg>
              Luồng xử lý chính
            </span>
            <span class="hso-inline-flex hso-items-center hso-gap-1p5">
              <svg width="24" height="10" viewBox="0 0 24 10"><line x1="0" y1="5" x2="18" y2="5" stroke="#b45309" stroke-width="1.8" stroke-dasharray="4 3"/><polygon points="18,2 24,5 18,8" fill="#b45309"/></svg>
              Dự phòng / Học nền / Đồng bộ / Quản trị
            </span>
            <span class="hso-inline-flex hso-items-center hso-gap-1p5">
              <svg width="24" height="10" viewBox="0 0 24 10"><polygon points="6,2 0,5 6,8" fill="#059669"/><line x1="6" y1="5" x2="18" y2="5" stroke="#059669" stroke-width="1.9" stroke-dasharray="3 2"/><polygon points="18,2 24,5 18,8" fill="#059669"/></svg>
              Vườn 2D ↔ Hân AI
            </span>
          </div>
        </div>

        <!-- ================================================================ -->
        <!-- 1. HÀNG TRÊN — HẠ TẦNG DỰ PHÒNG & CỔNG VÀO                       -->
        <!-- ================================================================ -->
        <div class="hso-grid hso-items-stretch hso-mb-5" style="grid-template-columns: 225px 380px 380px 1fr; column-gap: 40px; row-gap: 20px;">
          <div id="n-student" data-tags="all,ha,chat,sos,multimodal,garden,admin"
               data-detail="Giao diện web học sinh dùng trên trình duyệt. Mỗi tin nhắn được gửi kèm mã chống gửi trùng. Học sinh có thể bật chế độ ẩn danh (không lưu lịch sử trò chuyện, nội dung được mã hóa ngay trên máy của em) và bấm nút cầu cứu khẩn cấp (SOS) khi cần giúp đỡ. Đồng thời nhận hộp thư và thông báo từ quản trị viên."
               class="hso-node-box hso-c-violet">
            <div class="hso-node-title">👤 Học sinh (Trình duyệt / Web App)</div>
            <div class="hso-node-body">
              Gửi tin nhắn, ảnh, giọng nói, mở Vườn 2D. Có thể bật <strong>chế độ ẩn danh (không lưu lịch sử)</strong> và <strong>nút cầu cứu khẩn cấp</strong>.
            </div>
          </div>

          <div id="n-cf-worker" data-tags="all,ha,chat,sos"
               data-detail="Lớp trung chuyển độc lập, chi phí 0đ, chạy bên ngoài máy chủ chính. Nếu máy chủ chính bị lỗi mạng, chậm quá 20 giây hoặc báo quá tải, cổng tự chuyển sang máy chủ dự phòng và cho máy chủ chính nghỉ 15 giây để các lượt sau không phải chờ lại. Cứ 5 phút cổng tự kiểm tra, giữ ấm cả hai máy chủ và lưu nhật ký hoạt động 72 giờ."
               class="hso-node-box hso-c-cyan">
            <div class="hso-node-title">☁️ Cổng trung chuyển dự phòng (tự đổi máy chủ khi quá tải/lỗi)</div>
            <div class="hso-node-body">
              Chi phí <strong>0đ</strong>, chạy ngoài máy chủ chính · Chính chậm quá <strong>20s</strong> hoặc báo quá tải → tự chuyển <strong>máy chủ dự phòng</strong> · Nghỉ <strong>15s</strong> rồi thử lại · Cứ 5 phút kiểm tra &amp; lưu nhật ký 72 giờ.
            </div>
          </div>

          <div id="n-render" data-tags="all,ha,chat,sos"
               data-detail="Máy chủ xử lý chính (và máy chủ dự phòng). Mọi tin nhắn đều qua lớp chống gửi trùng trong 5 phút, để khi mạng yếu gửi lại thì không sinh câu trả lời lặp và không bị trừ 2 lượt hỏi. Phiên đăng nhập được xác thực bằng mã bảo mật và mỗi lượt hỏi trừ 1 lượt trong hạn mức."
               class="hso-node-box hso-c-indigo">
            <div class="hso-node-title">🖥️ Máy chủ chính &amp; Dự phòng (xác thực người dùng, chống gửi trùng)</div>
            <div class="hso-node-body">
              Xác thực tài khoản &amp; trừ <strong>1 lượt hỏi</strong> · <strong>Chống gửi trùng</strong> trong <strong>5 phút</strong> để mạng yếu gửi lại không sinh câu trả lời lặp.
            </div>
          </div>

          <div id="n-endpoint" data-tags="all,chat,sos,garden"
               data-detail="Cổng xử lý tin nhắn chính. Đặt giới hạn 12 lượt gọi AI cho mỗi câu hỏi và kiểm tra nhanh mức nguy cơ để tin nhắn SOS được ưu tiên đi thẳng, không phải xếp hàng. Gom đồng bộ 21 tính cách của Hân, trí nhớ dài hạn, tối đa 12 mối liên hệ trong mạng kiến thức và tình trạng Vườn 2D."
               class="hso-node-box hso-c-violet">
            <div class="hso-node-title">💬 Cổng nhận tin nhắn trò chuyện</div>
            <div class="hso-node-body">
              Có hàng chờ, tin <strong>SOS được ưu tiên đi thẳng</strong> · Gom <strong>21 tính cách của Hân</strong>, trí nhớ, <strong>mạng kiến thức</strong> (tối đa 12 mối liên hệ), tình trạng <strong>Vườn 2D</strong>.
            </div>
          </div>
        </div>

        <!-- ================================================================ -->
        <!-- 2. KHU VỰC GIỮA — 3 CỘT SONG SONG                                -->
        <!-- ================================================================ -->
        <div class="hso-grid hso-items-start" style="grid-template-columns: 300px 1fr 390px; column-gap: 46px; row-gap: 20px;">

          <!-- ==================== CỘT TRÁI: AN TOÀN SOS 2 LỚP & DỰ PHÒNG ==================== -->
          <div class="hso-flex hso-flex-col hso-gap-3p5">
            <div class="hso-text-10p5px hso-font-extrabold hso-text-rose-700 hso-uppercase hso-tracking-wider hso-px-1 hso-border-b hso-border-rose-200 hso-pb-1">
              An toàn SOS 2 lớp &amp; Dự phòng khi mất mạng
            </div>

            <div id="n-blocked" data-tags="all,sos"
                 data-detail="Chặn ngay các yêu cầu ngoài phạm vi an toàn học đường như xin chẩn đoán bệnh, kê đơn thuốc, hoặc cố tình lách luật để điều khiển AI. Hân trả lời bằng câu soạn sẵn, tuyệt đối không gọi AI."
                 class="hso-node-box hso-c-amber">
              <div class="hso-node-title">🟡 Yêu cầu bị chặn</div>
              <div class="hso-node-body">
                Xin chẩn đoán bệnh, kê thuốc, cố lách luật AI → trả câu soạn sẵn, <strong>không gọi AI</strong>.
              </div>
            </div>

            <div id="n-highrisk" data-tags="all,sos"
                 data-detail="Cổng cứng mức Đỏ (90–100 điểm) hoặc học sinh tự bấm nút cầu cứu khẩn cấp trên giao diện. Dừng hẳn luồng AI, trả ngay câu an toàn soạn sẵn kèm đường dây nóng hỗ trợ khẩn cấp."
                 class="hso-node-box hso-c-rose">
              <div class="hso-node-title">🔴 Nguy cơ rất cao (mức Đỏ 90–100 điểm) + Nút cầu cứu khẩn cấp</div>
              <div class="hso-node-body">
                Dừng ngay luồng AI (hoặc học sinh tự bấm <strong>nút cầu cứu khẩn cấp</strong>), trả <strong>câu an toàn soạn sẵn</strong> kèm đường dây nóng.
              </div>
            </div>

            <div id="n-write-alert" data-tags="all,sos,admin"
                 data-detail="Lưu sự kiện cảnh báo với mã định danh đã băm (che danh tính) và trích tối đa 500 ký tự ngữ cảnh; chống gửi trùng trong 60 giây. Phát báo động đỏ về điện thoại quản trị viên (chỉ gửi mã sự kiện, không kèm nội dung chat), kèm dự phòng qua Telegram, Slack hoặc Email."
                 class="hso-node-box hso-c-teal">
              <div class="hso-node-title">🚨 Ghi cảnh báo &amp; Chống trùng 60s</div>
              <div class="hso-node-body">
                Lưu cảnh báo (che danh tính, trích ≤500 ký tự), chống trùng <strong>60s</strong> → báo về <strong>điện thoại quản trị viên</strong> (không kèm nội dung chat) + dự phòng <strong>Telegram / Slack / Email</strong>.
              </div>
            </div>

            <div class="hso-h-4"></div>

            <div id="n-groq-err" data-tags="all,ha,chat"
                 data-detail="Khi một khóa AI chạm giới hạn hoặc lỗi mạng, hệ thống chỉ cho khóa đó nghỉ riêng rồi xoay sang khóa khỏe tiếp theo trong danh sách 1–64 khóa (tối đa thử lại 9 giây). Hết thời gian hoặc toàn bộ khóa lỗi thì tự chuyển sang AI dự phòng (Gemini Flash, xoay 1–7 khóa)."
                 class="hso-node-box hso-c-blue">
              <div class="hso-node-title">🔄 AI chính lỗi / hết khóa → Xoay khóa &amp; Dự phòng</div>
              <div class="hso-node-body">
                Xoay vòng <strong>1–64 khóa AI</strong> (khóa lỗi nghỉ riêng) → quá <strong>9s</strong> chuyển <strong>AI dự phòng</strong> (xoay <strong>1–7 khóa</strong>).
              </div>
            </div>

            <div id="n-offline" data-tags="all,ha,sos,admin"
                 data-detail="Chế độ suy giảm có kiểm soát khi mất mạng hoặc cả hai hệ AI cùng ngừng. Không gọi AI bên ngoài, trả lời bằng tài liệu có sẵn trong máy và gắn nhãn dự phòng để quản trị viên theo dõi. Đã kiểm thử gây lỗi: hệ thống phục hồi trong khoảng 0,05 giây và lớp lọc an toàn vẫn bắt đúng mức Đỏ."
                 class="hso-node-box hso-c-slate-dashed">
              <div class="hso-node-title">💾 Dự phòng khi mất mạng / lỗi AI (lớp lọc an toàn tại máy vẫn chạy bình thường)</div>
              <div class="hso-node-body">
                <strong>Không cần mạng/AI:</strong> trả lời bằng tài liệu có sẵn trong máy (trích ≤600 ký tự kèm nguồn), câu dự phòng theo tính cách; <strong>lớp lọc an toàn tại máy vẫn chạy bình thường</strong>. Gắn nhãn để quản trị viên biết.
              </div>
            </div>
          </div>

          <!-- ==================== CỘT GIỮA: LUỒNG CHAT CHÍNH · TRA CỨU TÀI LIỆU · ĐÁM MÂY ==================== -->
          <div class="hso-flex hso-flex-col hso-gap-3">
            <div class="hso-text-10p5px hso-font-extrabold hso-text-indigo-700 hso-uppercase hso-tracking-wider hso-px-1 hso-border-b hso-border-indigo-200 hso-pb-1">
              Luồng chat chính · Tra cứu tài liệu chuẩn · Lưu &amp; đồng bộ đám mây
            </div>

            <!-- Lọc an toàn 2 lớp -->
            <div id="n-safety" data-tags="all,chat,sos"
                 data-detail="Luôn chạy đầu tiên, trước mọi lời gọi AI. Lớp 1 là bộ lọc luật chạy ngay tại máy, chia 4 bậc (không, vàng, cam, đỏ), biết lọc câu nói quá (như mệt muốn chết), câu phủ định (như không muốn chết), tách từ dễ nhầm dấu (tự tử/từ từ) và leo thang khi nhiều dấu hiệu cùng xuất hiện. Lớp 2 là kiểm duyệt thông minh bằng AI (chờ tối đa 2,5 giây) để bắt câu ẩn ý, theo nguyên tắc cứng: CHỈ ĐƯỢC NÂNG MỨC, không bao giờ hạ mức."
                 class="hso-node-box hso-c-violet">
              <div class="hso-node-title">🛡️ Lọc an toàn 2 lớp (Lớp 1: Bộ lọc tại máy; Lớp 2: Kiểm duyệt thông minh, chỉ được nâng mức)</div>
              <div class="hso-node-body">
                Luôn chạy đầu tiên. <strong>Lớp 1</strong> luật tại máy chia 4 bậc (không · vàng · cam · đỏ), hiểu câu nói quá, phủ định, nhầm dấu + <strong>Lớp 2</strong> AI kiểm duyệt (chờ tối đa <strong>2,5s</strong>), <strong>CHỈ ĐƯỢC NÂNG MỨC</strong>.
              </div>
            </div>

            <!-- Đi tiếp -> Phân loại đường đi + bộ chọn đường -->
            <div class="hso-grid hso-gap-3p5 hso-items-center" style="grid-template-columns: 1fr 195px; column-gap: 28px;">
              <div id="n-route" data-tags="all,chat,sos"
                   data-detail="Nếu mức nguy cơ cao (cam) thì vẫn ghi cảnh báo cho quản trị viên rồi mới rẽ vào 3 làn. Việc phân loại dùng luật tự viết để không tốn lượt gọi AI; chỉ câu hỏi mơ hồ mới nhờ thêm bộ chọn đường đi."
                   class="hso-node-box hso-c-green">
                <div class="hso-node-title">🟢 Đi tiếp → Phân loại đường đi</div>
                <div class="hso-node-body">
                  Mức cao vẫn ghi cảnh báo cho quản trị viên; sau đó rẽ <strong>3 làn</strong> bằng luật tự viết, chỉ nhờ AI chọn đường khi câu mơ hồ.
                </div>
              </div>

              <div id="n-router-qwen" data-tags="all,chat"
                   data-detail="Mô hình AI phụ (Qwen) chỉ được gọi khi câu hỏi rơi vào vùng mơ hồ mà luật nhanh không phân biệt được."
                   class="hso-node-box hso-c-orange">
                <div class="hso-node-title">🧭 Bộ chọn đường đi (AI phụ)</div>
                <div class="hso-node-body">
                  <strong>Chỉ gọi khi câu mơ hồ</strong>.
                </div>
              </div>
            </div>

            <!-- 3 LÀN SONG SONG -->
            <div class="hso-grid hso-items-start" style="grid-template-columns: 172px 1fr 182px; column-gap: 20px;">

              <!-- Làn 1: Nhanh -->
              <div class="hso-flex hso-flex-col hso-gap-3">
                <div id="n-lane-fast" data-tags="all,chat"
                     data-detail="Tách riêng các câu chào hỏi xã giao, hỏi nối tiếp ngắn và tâm sự cảm xúc sang làn nhanh, bỏ qua bước tra cứu tài liệu để trả lời nhanh và tự nhiên."
                     class="hso-node-box hso-c-violet">
                  <div class="hso-node-title">⚡ Làn 1: Nhanh</div>
                  <div class="hso-node-body">Chào hỏi, cảm xúc, hỏi nối tiếp.</div>
                </div>

                <div id="n-model-20b" data-tags="all,chat"
                     data-detail="Dùng AI nhỏ, nhẹ để trả lời nhanh. Các câu chào ngắn được trả lời bằng mẫu có sẵn nên không tốn lượt gọi AI nào."
                     class="hso-node-box hso-c-orange">
                  <div class="hso-node-title">AI nhỏ (trả lời nhanh)</div>
                  <div class="hso-node-body">AI nhỏ (hoặc <strong>câu mẫu, 0 lần gọi AI</strong>).</div>
                </div>
              </div>

              <!-- Làn 2: Kiến thức / Tra cứu tài liệu -->
              <div class="hso-flex hso-flex-col hso-gap-3">
                <div id="n-lane-rag" data-tags="all,chat"
                     data-detail="Kích hoạt quy trình tra cứu tài liệu chuẩn đầy đủ cho câu hỏi kiến thức tâm lý, kỹ năng học tập hoặc câu hỏi phức tạp: viết lại câu hỏi, tìm kết hợp từ khóa và ngữ nghĩa (60% ngữ nghĩa, 40% từ khóa) trong tài liệu PDF/DOCX và kho chuẩn, rồi chấm điểm để chọn lọc. Nếu chưa tìm được, hệ thống tự đặt thêm tối đa 2 câu hỏi phụ để tìm lại; hết lượt thì dùng kiến thức an toàn có sẵn."
                     class="hso-node-box hso-c-violet">
                  <div class="hso-node-title">📚 Làn 2: Kiến thức / Phức tạp (Tra cứu tài liệu chuẩn)</div>
                  <div class="hso-node-body">
                    Viết lại câu hỏi → <strong>tìm kết hợp từ khóa &amp; ngữ nghĩa</strong> (60% ngữ nghĩa + 40% từ khóa, gồm PDF/DOCX + kho chuẩn) → <strong>chấm điểm chọn lọc</strong> (chưa có kết quả: đặt thêm tối đa 2 câu hỏi phụ tìm lại; hết lượt dùng kiến thức an toàn có sẵn).
                  </div>
                </div>

                <div id="n-model-120b" data-tags="all,chat"
                     data-detail="AI chính (mạnh nhất) viết câu trả lời bám sát tài liệu đã chọn lọc, gắn nguồn trích dẫn và điều chỉnh văn phong theo kết quả thang đo DASS-21 của học sinh."
                     class="hso-node-box hso-c-orange">
                  <div class="hso-node-title">AI chính (mạnh nhất)</div>
                  <div class="hso-node-body">Viết câu trả lời gắn nguồn trích dẫn, điều chỉnh giọng điệu theo <strong>DASS-21</strong>.</div>
                </div>
              </div>

              <!-- Làn 3: Tìm web -->
              <div class="hso-flex hso-flex-col hso-gap-3">
                <div id="n-lane-web" data-tags="all,chat"
                     data-detail="Kích hoạt khi câu hỏi cần thông tin mới ngoài kho tài liệu có sẵn (ví dụ lịch thi, tin tức giáo dục)."
                     class="hso-node-box hso-c-blue">
                  <div class="hso-node-title">🌐 Làn 3: Tìm trên mạng</div>
                  <div class="hso-node-body">Câu cần thông tin mới nhất.</div>
                </div>

                <div id="n-web-search" data-tags="all,chat,ha"
                     data-detail="Thử trước khoảng 70% bằng Gemini Flash kèm Google Search, khoảng 30% bằng công cụ tìm web của Groq; nếu một bên lỗi sẽ tự chuyển sang bên kia làm dự phòng."
                     class="hso-node-box hso-c-orange">
                  <div class="hso-node-title">Tìm kiếm (2 nguồn)</div>
                  <div class="hso-node-body">Google (~70%) hoặc công cụ tìm web khác (~30%), <strong>dự phòng chéo</strong> cho nhau.</div>
                </div>
              </div>
            </div>

            <!-- Tự kiểm chứng -->
            <div id="n-verify" data-tags="all,chat"
                 data-detail="Vòng tự kiểm chứng bằng chính AI chính (đặt độ sáng tạo thấp nhất): kiểm tra câu trả lời có bám sát tài liệu không và có đúng câu hỏi không. Nếu sai hoặc thiếu căn cứ thì quay lại viết lại với giọng điệu thận trọng hơn. Hết lượt hoặc bộ chấm bị lỗi thì từ chối an toàn, trả câu dự phòng soạn sẵn thay vì đoán bừa."
                 class="hso-node-box hso-c-violet" style="width: 78%;">
              <div class="hso-node-title">🔍 Tự kiểm chứng (bám sát tài liệu; không chắc thì viết lại hoặc từ chối an toàn)</div>
              <div class="hso-node-body">
                Kiểm tra câu trả lời có <strong>bám tài liệu</strong> và <strong>đúng câu hỏi</strong> không. Chưa đạt → <strong>viết lại</strong> với giọng thận trọng hơn. Hết lượt → <strong>từ chối an toàn</strong> bằng câu soạn sẵn.
              </div>
            </div>

            <!-- Hậu kiểm -->
            <div id="n-postcheck" data-tags="all,chat"
                 data-detail="Chuỗi kiểm tra cuối cùng trước khi gửi: giữ đúng giọng của Hân, tự viết tiếp nếu câu bị cắt dở, bớt câu hỏi mẫu thừa, tách nhãn cảm xúc, xóa ký hiệu nội bộ, chặn số điện thoại bịa, áp dụng chế độ dỗ dành và giữ vững danh tính Hân."
                 class="hso-node-box hso-c-rose">
              <div class="hso-node-title">🪄 Hậu kiểm đầu ra (giữ đúng giọng Hân, xóa ký hiệu nội bộ, chặn số điện thoại bịa)</div>
              <div class="hso-node-body">
                Giữ đúng giọng Hân, nối câu bị cắt dở, bớt câu hỏi mẫu thừa, tách nhãn cảm xúc, <strong>xóa ký hiệu nội bộ</strong>, <strong>chặn số điện thoại bịa</strong>, chế độ dỗ dành.
              </div>
            </div>

            <!-- Hàng kết thúc 2 nhánh song song -->
            <div class="hso-grid hso-grid-cols-2 hso-items-stretch" style="column-gap: 24px;">
              <div id="n-return" data-tags="all,chat,garden"
                   data-detail="Trả lời theo luồng thời gian thực, từng đoạn nhỏ hiện dần trên màn hình. Kèm thông tin để Vườn 2D tự cộng thưởng lượt chăm cây (tối đa 5 lượt mỗi ngày) và đổi gợi ý tâm trạng."
                   class="hso-node-box hso-c-violet">
                <div class="hso-node-title">📤 Trả về trình duyệt</div>
                <div class="hso-node-body">
                  Gửi <strong>từng đoạn theo thời gian thực</strong>, kèm thông tin để Vườn 2D thưởng lượt chăm cây &amp; đổi gợi ý tâm trạng.
                </div>
              </div>

              <div id="n-bg-save" data-tags="all,chat,ha,admin"
                   data-detail="Chạy hoàn toàn ở luồng nền (bỏ qua việc lưu nội dung nếu học sinh bật chế độ ẩn danh). Ghi trí nhớ, nhãn cảm xúc, cập nhật mạng kiến thức (kiến thức cũ mờ dần theo thời gian, điều mâu thuẫn được thay thế, giữ tối đa 180 điểm và 260 mối nối) và đưa đề xuất vào vùng chờ duyệt học tập (chỉ khi học sinh tự chọn tham gia)."
                   class="hso-node-box hso-c-green">
                <div class="hso-node-title">💾 Lưu &amp; Học ở nền (bỏ qua nếu bật chế độ ẩn danh)</div>
                <div class="hso-node-body">
                  Ghi trí nhớ, nhãn cảm xúc, <strong>mạng kiến thức</strong> (cũ mờ dần, tự thay điều mâu thuẫn, tối đa 180 điểm / 260 mối nối), vùng chờ duyệt (học sinh tự chọn tham gia).
                </div>
              </div>
            </div>

            <!-- Sao lưu đám mây -->
            <div id="n-supabase-sync" data-tags="all,ha,admin"
                 data-detail="Đồng bộ bản sao đã mã hóa lên đám mây. Có cơ chế tự ngắt chống sập (lỗi 2 lần thì tạm dừng 15 giây để chat không bị treo) và lưu tạm chờ đồng bộ lại trong bộ nhớ (gộp bản ghi mới nhất), tự đẩy lên khi đám mây hồi phục. Đã kiểm thử gây lỗi: phục hồi trong khoảng 0,2 giây và không mất dữ liệu."
                 class="hso-node-box hso-c-cyan">
              <div class="hso-node-title">🗄️ Sao lưu đám mây (Tự ngắt chống sập &amp; Lưu tạm chờ đồng bộ lại)</div>
              <div class="hso-node-body">
                Sao lưu <strong>mã hóa</strong> · <strong>Tự ngắt chống sập</strong> (lỗi 2 lần → tạm dừng <strong>15s</strong>, chat không bị treo) + <strong>Lưu tạm chờ đồng bộ lại</strong> (gộp bản mới nhất), tự đẩy lên khi hồi phục.
              </div>
            </div>
          </div>

          <!-- ==================== CỘT PHẢI: ĐA PHƯƠNG THỨC (MẮT · TRỰC TIẾP · GIỌNG NÓI) & VƯỜN 2D ==================== -->
          <div class="hso-flex hso-flex-col hso-gap-3">
            <div class="hso-text-10p5px hso-font-extrabold hso-text-emerald-700 hso-uppercase hso-tracking-wider hso-px-1 hso-border-b hso-border-emerald-200 hso-pb-1">
              Đa phương thức: Mắt · Trực tiếp · Giọng nói &amp; Vườn 2D
            </div>

            <div id="n-vision" data-tags="all,multimodal,sos,garden"
                 data-detail="Nhận ảnh từ camera hoặc tải lên (tối đa 5MB), ghép thêm thông tin camera trực tiếp (cử chỉ tay, hướng nhìn, số người, vùng quan tâm) và tình trạng Vườn 2D, quét an toàn, rồi cho AI đọc ảnh. Nếu AI đọc ảnh lỗi thì tự chuyển sang AI dự phòng (chờ tối đa 15 giây), sau đó hậu kiểm đầu ra."
                 class="hso-node-box hso-c-orange">
              <div class="hso-node-title">👁️ Mắt Camera / Xem ảnh</div>
              <div class="hso-node-body">
                Ảnh ≤5MB + thông tin camera (cử chỉ tay, ánh mắt, số người, vùng quan tâm) → <strong>quét an toàn</strong> → AI đọc ảnh → lỗi thì chuyển <strong>AI dự phòng (chờ 15s)</strong> → hậu kiểm đầu ra.
              </div>
            </div>

            <div id="n-live" data-tags="all,multimodal,ha"
                 data-detail="Phiên trò chuyện giọng nói và hình ảnh thời gian thực, kết nối 2 chiều có xác thực. Tối đa 8 phiên cùng lúc; xoay vòng 1–7 khóa AI; nén bộ nhớ hội thoại để không bị ngắt sau 2 phút khi bật camera. Đầu vào là âm thanh và ảnh (tối đa 300KB mỗi khung), đầu ra là giọng nói, phụ đề và cho phép ngắt lời."
                 class="hso-node-box hso-c-blue">
              <div class="hso-node-title">🎙️ Phiên Trực tiếp đa phương thức</div>
              <div class="hso-node-body">
                Kết nối 2 chiều có xác thực · Tối đa <strong>8 phiên</strong> cùng lúc · Xoay <strong>1–7 khóa AI</strong> · Nén bộ nhớ để không ngắt sau 2 phút bật camera · <strong>Vào:</strong> âm thanh + ảnh ≤300KB · <strong>Ra:</strong> giọng nói + phụ đề + cho phép ngắt lời.
              </div>
            </div>

            <!-- Hàng 2 cột nhỏ cho nghe và đọc -->
            <div class="hso-grid hso-grid-cols-2 hso-items-stretch" style="column-gap: 16px;">
              <div id="n-stt" data-tags="all,multimodal"
                   data-detail="Nhận âm thanh các định dạng phổ biến, gửi cho AI nhận dạng giọng nói (đặt tiếng Việt, độ chính xác cao nhất, không trừ lượt hỏi) rồi trả về văn bản tiếng Việt."
                   class="hso-node-box hso-c-orange">
                <div class="hso-node-title">🎧 Nghe giọng nói</div>
                <div class="hso-node-body">
                  Âm thanh → AI nhận dạng <strong>tiếng Việt</strong>, <strong>không trừ lượt</strong> → chữ.
                </div>
              </div>

              <div id="n-tts" data-tags="all,multimodal,ha"
                   data-detail="Đọc to bằng giọng đọc tiếng Việt chạy cục bộ, không tốn khóa AI nào. Tối đa 4 luồng cùng lúc (chờ tối đa 15 giây), điều chỉnh ngữ điệu theo 12 cảm xúc và hỗ trợ chế độ kể chuyện ghép âm thanh."
                   class="hso-node-box hso-c-violet">
                <div class="hso-node-title">🔊 Đọc to</div>
                <div class="hso-node-body">
                  Giọng đọc tiếng Việt cục bộ, <strong>0 khóa AI</strong> · ≤4 luồng (chờ ≤15s) · Ngữ điệu theo <strong>12 cảm xúc</strong> + chế độ kể chuyện.
                </div>
              </div>
            </div>

            <!-- Vườn 2D Thuần Canvas -->
            <div id="n-garden" data-tags="all,garden,chat"
                 data-detail="Vườn 2D thuần Canvas không dùng ảnh ngoài (do Cao Sỹ Thành Trung phụ trách): vẽ 5 loài cây × 8 giai đoạn bằng đường cong, chuyển động mượt, gió lay cây, lưu tạm hình ảnh và dựng từng phần mỗi khung (7ms) để giữ 30 FPS. Có kéo-thả bình tưới mini, hứng mưa, cửa hàng. Kết nối 2 chiều với Hân AI: chat thưởng lượt chăm cây (tối đa 5 lượt mỗi ngày) và gợi ý tâm trạng cho Vườn; tình trạng vườn được đưa vào ngữ cảnh cho Chat và Xem ảnh."
                 class="hso-node-box hso-c-emerald">
              <div class="hso-node-title">🌱 Vườn 2D Thuần Canvas</div>
              <div class="hso-node-body">
                <strong>5 loài cây × 8 giai đoạn</strong> (đường cong, chuyển động mượt, gió lay, lưu tạm hình ảnh + dựng từng phần 7ms mỗi khung giữ <strong>30 FPS</strong>) · Kéo-thả bình tưới mini, hứng mưa, cửa hàng.<br/>
                <strong>2 chiều với Hân AI:</strong> Chat thưởng lượt chăm (≤5/ngày) &amp; gợi ý tâm trạng → Vườn; tình trạng vườn → đưa vào Chat &amp; Xem ảnh.
              </div>
            </div>

            <!-- Kho dữ liệu cộng đồng Vườn -->
            <div id="n-supabase-rpc" data-tags="all,garden,ha"
                 data-detail="Cổng truy cập kho dữ liệu có khóa bảo vệ theo từng người, dành riêng cho tính năng cộng đồng của khu vườn: mã mời, ví nước/vàng và kết bạn. Tách biệt hoàn toàn với cơ sở dữ liệu chat tâm lý của Hân AI."
                 class="hso-node-box hso-c-cyan">
              <div class="hso-node-title">🔐 Kho dữ liệu cộng đồng Vườn (khóa bảo vệ theo từng người)</div>
              <div class="hso-node-body">
                Mã mời, ví nước/vàng, kết bạn — <strong>tách biệt hoàn toàn dữ liệu tâm lý</strong>.
              </div>
            </div>

            <!-- AI Giám sát của Admin -->
            <div id="n-admin-ai-ext" data-tags="all,admin"
                 data-detail="Hạ tầng AI giám sát độc lập dành riêng cho quản trị viên: cụm 7 tài khoản AI, có công tắc bật/tắt độc lập, chỉ đọc số liệu tổng hợp đã che thông tin nhạy cảm, tuyệt đối không đụng tới nội dung chat của học sinh."
                 class="hso-node-box hso-c-green">
              <div class="hso-node-title">🤖 AI Giám sát của quản trị viên</div>
              <div class="hso-node-body">
                Cụm <strong>7 tài khoản AI</strong> riêng, công tắc bật/tắt độc lập, chỉ đọc số liệu tổng hợp đã che thông tin nhạy cảm, <strong>không đọc chat học sinh</strong>.
              </div>
            </div>
          </div>
        </div>

        <!-- ================================================================ -->
        <!-- 3. HÀNG ĐÁY — TRUNG TÂM QUẢN TRỊ                                 -->
        <!-- ================================================================ -->
        <section id="n-admin-panel" data-tags="all,admin,sos,ha"
                 data-detail="Trung tâm Quản trị Hân AI: xác thực chặt bằng mã quản trị. Áp dụng nguyên tắc cách ly quyền riêng tư: chỉ xem trạng thái, hạn mức, cảnh báo và mã nghiên cứu ẩn danh; KHÔNG đọc nội dung chat thường."
                 class="hso-c-admin-shell hso-mt-6">
          <div class="hso-flex hso-flex-wrap hso-items-center hso-justify-between hso-gap-2 hso-mb-2p5 hso-pb-2 hso-border-b hso-border-amber-200o90">
            <div class="hso-text-12p5px hso-font-extrabold hso-text-amber-950 hso-flex hso-flex-wrap hso-items-center hso-gap-2">
              👑 TRUNG TÂM QUẢN TRỊ
              <span class="hso-px-2 hso-py-0p5 hso-rounded-full hso-text-9p5px hso-font-bold hso-bg-rose-100 hso-text-rose-800 hso-border hso-border-rose-300">
                Xác thực chặt bằng mã quản trị · Quản trị viên duyệt thủ công
              </span>
              <span class="hso-px-2 hso-py-0p5 hso-rounded-full hso-text-9p5px hso-font-bold hso-bg-amber-100 hso-text-amber-900 hso-border hso-border-amber-300">
                Mã hóa ẩn danh — Chỉ xem trạng thái &amp; cảnh báo, KHÔNG đọc nội dung chat
              </span>
            </div>
          </div>

          <!-- 7 thẻ mô-đun con xếp đều 1 hàng ngang -->
          <div class="hso-grid hso-grid-cols-7 hso-gap-2p5">
            <div id="adm-1" data-tags="all,admin,sos"
                 data-detail="Theo dõi cảnh báo khẩn cấp thời gian thực: cứ 4 giây kiểm tra một lần, nháy viền đỏ hai bên màn hình và phát còi báo động liên tục cho đến khi giáo viên/người trực bấm Đã tiếp nhận và xử lý, hệ thống sẽ lưu vết việc tiếp nhận."
                 class="hso-admin-subcard">
              <div class="hso-text-11px hso-font-extrabold hso-text-rose-800 hso-mb-1">🚨 1. Cảnh báo SOS</div>
              <div class="hso-text-10px hso-leading-snug hso-text-slate-700">
                Cứ <strong>4s</strong> kiểm tra một lần, nháy viền đỏ + còi báo động tới khi bấm <em>"Đã tiếp nhận &amp; Xử lý"</em> (có lưu vết).
              </div>
            </div>

            <div id="adm-2" data-tags="all,admin"
                 data-detail="Quản lý danh sách tài khoản học sinh: duyệt hoặc khóa tài khoản, cấp hạn mức lượt hỏi hằng ngày, nhắn thông báo trực tiếp xuống hộp thư học sinh và xem biểu đồ phân bố nhãn cảm xúc."
                 class="hso-admin-subcard">
              <div class="hso-text-11px hso-font-extrabold hso-text-amber-800 hso-mb-1">💛 2. Cảm xúc &amp; Tài khoản</div>
              <div class="hso-text-10px hso-leading-snug hso-text-slate-700">
                Duyệt/khóa tài khoản, cấp hạn mức lượt hỏi, nhắn tin xuống hộp thư, xem phân bố cảm xúc.
              </div>
            </div>

            <div id="adm-3" data-tags="all,admin,chat"
                 data-detail="Giám sát sức khỏe hệ thống theo từng lượt chat mà không lưu nội dung: đo độ trễ phản hồi, bộ nhớ máy chủ, tỷ lệ phải dùng dự phòng và đường đi của câu hỏi."
                 class="hso-admin-subcard">
              <div class="hso-text-11px hso-font-extrabold hso-text-violet-800 hso-mb-1">📊 3. Theo dõi lượt chat</div>
              <div class="hso-text-10px hso-leading-snug hso-text-slate-700">
                Đo độ trễ, bộ nhớ máy chủ, tỷ lệ dùng dự phòng, đường đi của câu hỏi (không lưu nội dung).
              </div>
            </div>

            <div id="adm-4" data-tags="all,admin,ha"
                 data-detail="Hiển thị trạng thái thời gian thực của 1–64 khóa AI chính (đã che bớt ký tự, thời gian nghỉ, lượt dùng, số lần quá tải), tình trạng AI dự phòng và trạng thái tự ngắt chống sập của đám mây."
                 class="hso-admin-subcard">
              <div class="hso-text-11px hso-font-extrabold hso-text-sky-800 hso-mb-1">🔑 4. Khóa AI &amp; Hạ tầng</div>
              <div class="hso-text-10px hso-leading-snug hso-text-slate-700">
                Trạng thái 1–64 khóa AI (đã che, thời gian nghỉ, lượt dùng), AI dự phòng, <strong>Tự ngắt chống sập</strong> của đám mây.
              </div>
            </div>

            <div id="adm-5" data-tags="all,admin,chat"
                 data-detail="Quản trị viên duyệt thủ công: chấp nhận hoặc từ chối tri thức do học sinh tự chọn tham gia đề xuất, và kích hoạt nạp lại kho tài liệu PDF/DOCX."
                 class="hso-admin-subcard">
              <div class="hso-text-11px hso-font-extrabold hso-text-indigo-800 hso-mb-1">🧠 5. Học chờ duyệt</div>
              <div class="hso-text-10px hso-leading-snug hso-text-slate-700">
                <strong>Quản trị viên duyệt thủ công</strong> đề xuất của học sinh tự chọn tham gia + nạp lại kho tài liệu PDF/DOCX.
              </div>
            </div>

            <div id="adm-6" data-tags="all,admin"
                 data-detail="Phục vụ trực tiếp báo cáo khoa học: thống kê sàng lọc thang đo DASS-21, so sánh kết quả trước và sau sử dụng, gom nhóm các loại áp lực học đường và xuất bảng dữ liệu ẩn danh 12 cột."
                 class="hso-admin-subcard">
              <div class="hso-text-11px hso-font-extrabold hso-text-teal-800 hso-mb-1">📋 6. DASS-21 &amp; Nghiên cứu</div>
              <div class="hso-text-10px hso-leading-snug hso-text-slate-700">
                Thống kê sàng lọc DASS-21, <strong>so sánh trước/sau</strong>, gom nhóm áp lực, xuất bảng ẩn danh <strong>12 cột</strong>.
              </div>
            </div>

            <div id="adm-7" data-tags="all,admin"
                 data-detail="Quản lý trợ lý AI phân tích riêng cho quản trị viên: công tắc bật/tắt cứng, theo dõi 7 tài khoản AI, hỏi phân tích lỗi và số liệu tổng hợp. AI chỉ thấy mã ẩn danh; chỉ trình duyệt của quản trị viên mới giải mã được tại máy."
                 class="hso-admin-subcard">
              <div class="hso-text-11px hso-font-extrabold hso-text-emerald-800 hso-mb-1">🤖 7. AI Giám sát</div>
              <div class="hso-text-10px hso-leading-snug hso-text-slate-700">
                Bật/tắt công tắc, theo dõi <strong>7 tài khoản AI</strong>, hỏi phân tích lỗi/số liệu (AI chỉ thấy <strong>mã ẩn danh</strong>, giải mã tại trình duyệt quản trị).
              </div>
            </div>
          </div>
        </section>
        </div></div></div><!-- Hết tờ sơ đồ, sân khấu, khung cuộn -->
      </section>
      <div id="hso-drawer" role="dialog" aria-live="polite" aria-label="Chi tiết khối"><!-- Hộp chú thích, JS đưa ra body -->
        <div class="hso-drawer-head"><div id="hso-drawer-title">Chi tiết khối</div><button type="button" id="hso-drawer-close" aria-label="Đóng">✕</button></div>
        <div id="hso-drawer-meta"></div>
        <p id="hso-drawer-body"></p>
      </div>
    </section>

    <section class="tab-panel" id="panel-security">
      <style>
#panel-security .sg-summary{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:12px 14px;margin:4px 0 14px;border-radius:12px;border:1px solid #e1dcee;background:#faf8fd;font-size:13px;line-height:1.6}
#panel-security .sg-summary.ok{border-color:#cfe9db;background:#effaf4}
#panel-security .sg-summary.bad{border-color:#f0c4c7;background:#fff1f1}
#panel-security .sg-summary b{font-weight:800}
#panel-security .sg-groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
#panel-security .sg-group{margin:0;min-width:0;border:1px solid #e8e4f0;border-radius:14px;padding:14px;background:#fff}
#panel-security .sg-group legend{font-weight:800;font-size:14px;padding:0 6px}
#panel-security .sg-explain{margin:2px 0 10px;font-size:12.5px;line-height:1.65;color:#6c6580}
#panel-security .sg-fields{display:grid;gap:10px}
#panel-security .sg-fields label{display:grid;gap:4px;font-weight:700;font-size:13px}
#panel-security .sg-fields small{font-weight:400;font-size:11.5px;line-height:1.5;color:#8b83a3}
#panel-security .sg-now{display:inline-block;margin-top:2px;padding:2px 9px;border-radius:99px;background:#efeafb;color:#5e47b2;font-size:12px;font-weight:700}
#panel-security .sg-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
#panel-security .sg-raw{margin-top:12px}
#panel-security .sg-raw summary{cursor:pointer;font-size:12.5px;font-weight:700;color:#5e47b2}
@media(max-width:760px){#panel-security .sg-groups{grid-template-columns:1fr}}
</style>
<section class="panel-card"><div class="section-head"><div><div class="eyebrow">AN TOÀN KHI GỬI ẢNH</div><h3>Giới hạn gửi ảnh (camera)</h3><p class="hint">Khi học sinh gửi ảnh từ camera, máy chủ kiểm tra để tránh bị gửi dồn dập, bị dùng lại ảnh cũ hoặc làm quá tải máy. Các số mặc định đã ổn; chỉ đổi khi thật sự cần.</p></div><button class="ghost" id="loadSecurityBtn" type="button">↻ Tải lại</button></div>
      <div id="sgSummary" class="sg-summary" aria-live="polite">Đang tải trạng thái…</div>
      <div class="sg-groups">
        <fieldset class="sg-group"><legend>1. Mỗi học sinh được gửi bao nhiêu ảnh?</legend>
          <p class="sg-explain">Chặn một người gửi ảnh liên tục. <span class="sg-now" id="sgRateSentence"></span></p>
          <div class="sg-fields">
            <label>Số ảnh tối đa<input id="secRate" type="number" min="1" max="30"><small>Khuyến nghị 3 · được nhập từ 1 đến 30</small></label>
            <label>Trong khoảng thời gian (giây)<input id="secWindow" type="number" min="10" max="600"><small>Khuyến nghị 60 · được nhập từ 10 đến 600</small></label>
          </div>
        </fieldset>
        <fieldset class="sg-group"><legend>2. Máy xử lý được bao nhiêu ảnh cùng lúc?</legend>
          <p class="sg-explain">Tránh máy bị quá tải khi nhiều bạn gửi ảnh cùng một lúc. Ảnh dư sẽ xếp hàng chờ; hết chỗ chờ hoặc chờ quá lâu thì bị từ chối.</p>
          <div class="sg-fields">
            <label>Số ảnh xử lý cùng lúc<input id="secConcurrency" type="number" min="1" max="16"><small>Khuyến nghị 3 · từ 1 đến 16</small></label>
            <label>Số ảnh được xếp hàng chờ<input id="secQueue" type="number" min="0" max="64"><small>Khuyến nghị 6 · từ 0 đến 64 (0 = hết chỗ là từ chối ngay)</small></label>
            <label>Mỗi ảnh chờ tối đa (giây)<input id="secQueueWait" type="number" min="1" max="120" step="0.5"><small>Khuyến nghị 20 · từ 1 đến 120</small></label>
          </div>
        </fieldset>
        <fieldset class="sg-group"><legend>3. Chống gửi lại ảnh cũ (nâng cao)</legend>
          <p class="sg-explain">Mỗi ảnh đi kèm một mã dùng một lần và giờ gửi. Nhờ đó ảnh bị chặn giữa đường rồi gửi lại sẽ không được nhận. Ít khi cần đổi.</p>
          <div class="sg-fields">
            <label>Mã xác thực có hiệu lực trong (giây)<input id="secChallengeTtl" type="number" min="15" max="180"><small>Khuyến nghị 45 · từ 15 đến 180. Quá hạn hoặc dùng lại thì bị từ chối.</small></label>
            <label>Giờ trên ảnh được lệch tối đa (giây)<input id="secTimestamp" type="number" min="5" max="120"><small>Khuyến nghị 30 · từ 5 đến 120. Đặt quá nhỏ có thể từ chối nhầm điện thoại chỉnh sai giờ.</small></label>
          </div>
        </fieldset>
        <fieldset class="sg-group"><legend>4. Bảo vệ bộ nhớ (RAM) của máy chủ</legend>
          <p class="sg-explain">Khi máy sắp hết bộ nhớ, tạm ngừng nhận ảnh mới để các phần khác (chat, đăng nhập) không bị chết theo.</p>
          <div class="sg-fields">
            <label>Tạm ngừng nhận ảnh khi RAM đã dùng trên (%)<input id="secRamPercent" type="number" min="50" max="98" step="0.5"><small>Khuyến nghị 85 · từ 50 đến 98</small></label>
            <label>Hoặc khi RAM còn trống dưới (MB)<input id="secRamMb" type="number" min="32" max="8192"><small>Khuyến nghị 256 · từ 32 đến 8192</small></label>
          </div>
        </fieldset>
      </div>
      <div class="sg-actions"><button class="primary" id="saveSecurityBtn" type="button">💾 Lưu cấu hình</button><button class="ghost" id="secDefaultsBtn" type="button">↩ Điền giá trị khuyến nghị</button><span class="hint">Điền giá trị khuyến nghị chỉ điền vào ô, chưa lưu cho tới khi bạn bấm Lưu.</span></div>
      <div id="securityConfigState" class="notice soft"></div>
      <details class="sg-raw"><summary>Xem dữ liệu kỹ thuật (JSON)</summary><pre id="securityStatus" class="code-box"></pre></details></section>
    </section>

    <section class="tab-panel" id="panel-pending-learning">
      <section class="panel-card">
        <div class="section-head">
          <div><div class="eyebrow">HUMAN-IN-THE-LOOP</div><h3>Học từ chat — chờ duyệt</h3><p class="hint">Chỉ chứa nội dung từ học sinh đã <b>tự bật opt-in</b>, đã qua lọc an toàn (PII, nội dung không phù hợp). Duyệt là áp dụng ngay cho toàn bộ hệ thống.</p></div>
          <button class="ghost" id="loadPendingLearningBtn" type="button">↻ Làm mới</button>
        </div>
        <div id="pendingLearningList" class="alerts-list"></div>
        <div id="pendingLearningState" class="notice soft">Đang tải…</div>
      </section>
    </section>

    <section class="tab-panel" id="panel-system">
      <section class="panel-card"><div class="section-head"><div><div class="eyebrow">RUNTIME</div><h3>Trạng thái hệ thống</h3></div><button class="ghost" id="loadSystemBtn" type="button">↻ Tải lại</button></div><pre id="systemStatus" class="code-box"></pre></section>
      <section class="panel-card"><div class="eyebrow">RAG KNOWLEDGE</div><h3>Kho kiến thức</h3><div class="form-grid knowledge-form"><label>Chủ đề<input id="knowledgeTopic"></label><label>Từ khóa<input id="knowledgeKeywords"></label></div><textarea id="knowledgeContent" class="textarea" placeholder="Nội dung kiến thức…"></textarea><div class="toolbar-line"><button class="primary" id="addKnowledgeBtn" type="button">＋ Thêm kiến thức</button><button class="ghost" id="reloadKnowledgeBtn" type="button">↻ Nạp lại RAG</button></div><div id="topicList" class="topic-list"></div></section>
    </section>

    <section class="tab-panel" id="panel-ai-monitor"></section>
  </main>
</div>
<script src="/web/js/quan_tri.js" defer></script>
<script src="/web/js/canh_bao_khan_cap_admin.js?v=20261101" defer></script>
<!-- Bộ điều hành được tách riêng để giữ giao diện và chức năng quản trị hiện hữu. -->
<link rel="stylesheet" href="/web/css/dieu_hanh_ai.css?v=20261030">
<!-- Nạp module giao diện sau script quản trị để dùng các điểm nối đã có. -->
<script src="/web/js/dieu_hanh_ai.js?v=20261030" defer></script>
<!-- Tab AI Giám sát: công tắc bật/tắt, số liệu thật do server tính, hỏi AI và kiểm tra số. -->
<link rel="stylesheet" href="/web/css/giam_sat_ai.css?v=20261114">
<!-- Sơ đồ kiến trúc toàn diện mới (thay so_do_he_thong.css): 7 luồng, bấm khối xem chi tiết, in A4 ngang. -->
<link rel="stylesheet" href="/web/css/so_do_kien_truc.css?v=20261204">
<script src="/web/js/giam_sat_ai.js?v=20261114" defer></script>
<script src="/web/js/so_do_kien_truc.js?v=20261204" defer></script>
</body>
</html>"""


RATE_LIMITED_PATHS = {"/api/chat", "/api/vision", "/api/tts", "/api/stt"}  # Gán giá trị `{"/api/chat", "/api/vision", "/api/tts", "/ap...` vào biến `RATE_LIMITED_PATHS` để dùng ở các bước tiếp theo.


@app.middleware("http")  # Áp dụng decorator `app.middleware` để bổ sung hành vi cho hàm/lớp bên dưới.
async def chat_rate_limit_middleware(request: Request, call_next):  # Khai báo hàm `chat_rate_limit_middleware` để xử lý chức năng `chat_rate_limit_middleware` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `chat_rate_limit_middleware`.
    if request.method == "POST" and request.url.path in RATE_LIMITED_PATHS:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `request.method == "POST" and request.url.path in RAT...` trong `chat_rate_limit_middleware`.
        client_ip = request.client.host if request.client else "unknown"  # Gán giá trị `request.client.host if request.client else "u...` vào biến `client_ip` để dùng ở các bước tiếp theo trong `chat_rate_limit_middleware`.

        limited, retry_after = _rate_limited(client_ip, request.url.path)  # Thực hiện phần biểu thức/lệnh `limited, retry_after = _rate_limited(client_ip, request.url.p...` trong luồng xử lý này trong `chat_rate_limit_middleware`.
        if limited:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `limited` trong `chat_rate_limit_middleware`.
            return JSONResponse(  # Trả `JSONResponse(` về cho nơi gọi hàm làm kết quả đầu ra trong `chat_rate_limit_middleware`.
                status_code=429,  # Gán giá trị `429` vào biến `status_code` để dùng ở các bước tiếp theo trong `chat_rate_limit_middleware`.
                content={  # Gán giá trị `{` vào biến `content` để dùng ở các bước tiếp theo trong `chat_rate_limit_middleware`.
                    "detail": (  # Thiết lập trường `detail` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat_rate_limit_middleware`.
                        "Hân đang xử lý nhiều yêu cầu cùng loại rồi. "
                        "Chờ một chút rồi thử lại nha."
                    ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat_rate_limit_middleware`.
                    "error": "RATE_LIMITED",  # Thiết lập trường `error` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat_rate_limit_middleware`.
                    "retry_after": retry_after,  # Thiết lập trường `retry_after` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat_rate_limit_middleware`.
                },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat_rate_limit_middleware`.
                headers={"Retry-After": str(retry_after)},  # Gán giá trị `{"Retry-After": str(retry_after)}` vào biến `headers` để dùng ở các bước tiếp theo trong `chat_rate_limit_middleware`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat_rate_limit_middleware`.

    return await call_next(request)  # Trả `await call_next(request)` về cho nơi gọi hàm làm kết quả đầu ra trong `chat_rate_limit_middleware`.


# --------------------------------------------------------------------------
# CỔNG BẢO MẬT ẢNH — HMAC challenge + nonce + timestamp + rate limit +
# memory guard + bounded concurrency. Chỉ áp dụng /api/relationship/analyze,
# không chạm vào chat/text bình thường.
# --------------------------------------------------------------------------
@app.middleware("http")  # Áp dụng decorator `app.middleware` để bổ sung hành vi cho hàm/lớp bên dưới.
async def cong_bao_mat_middleware(request: Request, call_next):  # Khai báo hàm `cong_bao_mat_middleware` để xử lý chức năng `cong_bao_mat_middleware` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `cong_bao_mat_middleware`.
    return await middleware_bao_mat(request, call_next)  # Trả `await middleware_bao_mat(request, call_next)` về cho nơi gọi hàm làm kết quả đầu ra trong `cong_bao_mat_middleware`.

@app.get("/health")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def health() -> dict[str, Any]:  # Khai báo hàm `health` để xử lý chức năng `health` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `health`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `health`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "model": MODEL_NAME,  # Thiết lập trường `model` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "vision_model": VISION_MODEL_NAME,  # Thiết lập trường `vision_model` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "vision_enabled": bool(API_KEYS),  # Thiết lập trường `vision_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "stt_model": STT_MODEL_NAME,  # Thiết lập trường `stt_model` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "stt_enabled": bool(API_KEYS),  # Thiết lập trường `stt_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "knowledge_file": str(KNOWLEDGE_FILE),  # Thiết lập trường `knowledge_file` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "knowledge_blocks": len(KNOWLEDGE),  # Thiết lập trường `knowledge_blocks` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "groq_configured": bool(API_KEYS),  # Thiết lập trường `groq_configured` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "groq_keys": len(API_KEYS),  # Thiết lập trường `groq_keys` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "ai_status": "ready" if API_KEYS else "not_configured",  # Thiết lập trường `ai_status` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "answer_completion_guard": True,  # Thiết lập trường `answer_completion_guard` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "answer_completion_max_retries": ANSWER_COMPLETION_MAX_RETRIES,  # Thiết lập trường `answer_completion_max_retries` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "admin_configured": bool(ADMIN_KEY),  # Thiết lập trường `admin_configured` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "chromadb_enabled": _chroma_collection is not None,  # Thiết lập trường `chromadb_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "reportlab_enabled": REPORTLAB_AVAILABLE,  # Thiết lập trường `reportlab_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_enabled": EDGE_TTS_AVAILABLE,  # Thiết lập trường `tts_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_engine": "v4",  # Thiết lập trường `tts_engine` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_voice": TTS_VOICE,  # Thiết lập trường `tts_voice` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_mood_enabled": VOICE_ENGINE.enabled,  # Thiết lập trường `tts_mood_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_mood_emotions": list(VOICE_ENGINE.supported_emotions),  # Thiết lập trường `tts_mood_emotions` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_prosody_enabled": VOICE_ENGINE.prosody_enabled,  # Thiết lập trường `tts_prosody_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_acting_enabled": VOICE_ENGINE.acting_enabled,  # Thiết lập trường `tts_acting_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_semantic_enabled": VOICE_ENGINE.semantic_enabled,  # Thiết lập trường `tts_semantic_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_segmented": VOICE_ENGINE.segmented,  # Thiết lập trường `tts_segmented` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_seamless_merge": VOICE_ENGINE.seamless_merge,  # Thiết lập trường `tts_seamless_merge` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_crossfade": VOICE_ENGINE.crossfade_enabled,  # Thiết lập trường `tts_crossfade` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_max_units": VOICE_ENGINE.max_units_per_reply,  # Thiết lập trường `tts_max_units` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_story_voice_enabled": True,  # Thiết lập trường `tts_story_voice_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_story_auto_detect": True,  # Thiết lập trường `tts_story_auto_detect` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "tts_story_plan_units": VOICE_ENGINE.max_units_per_reply,  # Thiết lập trường `tts_story_plan_units` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "supabase": _supabase_diagnostic(),  # Thiết lập trường `supabase` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "crisis_monitor": True,  # Thiết lập trường `crisis_monitor` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "long_term_memory": True,  # Thiết lập trường `long_term_memory` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
        "security_gateway": bao_mat_trang_thai(),  # Thiết lập trường `security_gateway` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `health`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `health`.


@app.get("/api/knowledge")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def knowledge_info() -> dict[str, Any]:  # Khai báo hàm `knowledge_info` để xử lý chức năng `knowledge_info` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `knowledge_info`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `knowledge_info`.
        "file": str(KNOWLEDGE_FILE),  # Thiết lập trường `file` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `knowledge_info`.
        "blocks": len(KNOWLEDGE),  # Thiết lập trường `blocks` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `knowledge_info`.
        "topics": [  # Thiết lập trường `topics` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `knowledge_info`.
            chunk.splitlines()[0]  # Gọi `chunk.splitlines` để thực hiện chức năng tương ứng trong `knowledge_info`.
            .replace("[CHỦ ĐỀ:", "")  # Gọi `.replace` để thực hiện chức năng tương ứng trong `knowledge_info`.
            .replace("]", "")  # Gọi `.replace` để thực hiện chức năng tương ứng trong `knowledge_info`.
            .strip()  # Gọi `.strip` để thực hiện chức năng tương ứng trong `knowledge_info`.
            for chunk in KNOWLEDGE  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `knowledge_info`.
            if chunk.startswith("[CHỦ ĐỀ:")  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `chunk.startswith("[CHỦ ĐỀ:")` trong `knowledge_info`.
        ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `knowledge_info`.
        "chromadb_enabled": _chroma_collection is not None,  # Thiết lập trường `chromadb_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `knowledge_info`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `knowledge_info`.




# --------------------------------------------------------------------------
# FEEDBACK / RATING — đánh giá Hân theo từng tài khoản
# --------------------------------------------------------------------------
def _read_feedback_ratings() -> dict[str, Any]:  # Khai báo hàm `_read_feedback_ratings` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `_read_feedback_ratings`.
    if not FEEDBACK_RATINGS_FILE.exists():  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not FEEDBACK_RATINGS_FILE.exists()` trong `_read_feedback_ratings`.
        restored = cloud_sync.pull_json("feedback_ratings")  # Gán giá trị `cloud_sync.pull_json("feedback_ratings")` vào biến `restored` để dùng ở các bước tiếp theo trong `_read_feedback_ratings`.
        if isinstance(restored, dict) and isinstance(restored.get("ratings"), dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(restored, dict) and isinstance(restored.g...` trong `_read_feedback_ratings`.
            try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_read_feedback_ratings`.
                FEEDBACK_RATINGS_FILE.parent.mkdir(parents=True, exist_ok=True)  # Gọi `FEEDBACK_RATINGS_FILE.parent.mkdir` để thực hiện chức năng tương ứng trong `_read_feedback_ratings`.
                tmp = FEEDBACK_RATINGS_FILE.with_suffix(".tmp")  # Gán giá trị `FEEDBACK_RATINGS_FILE.with_suffix(".tmp")` vào biến `tmp` để dùng ở các bước tiếp theo trong `_read_feedback_ratings`.
                tmp.write_text(json.dumps(restored, ensure_ascii=False, indent=2), encoding="utf-8")  # Gọi `tmp.write_text` để thực hiện chức năng tương ứng trong `_read_feedback_ratings`.
                tmp.replace(FEEDBACK_RATINGS_FILE)  # Gọi `tmp.replace` để thực hiện chức năng tương ứng trong `_read_feedback_ratings`.
                logger.info("[FEEDBACK] Đã phục hồi feedback_ratings.json từ Supabase sau restart.")  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_read_feedback_ratings`.
            except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_read_feedback_ratings`.
                logger.warning("[FEEDBACK] Phục hồi từ Supabase OK nhưng ghi file local lỗi.", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_read_feedback_ratings`.
            return restored  # Trả `restored` về cho nơi gọi hàm làm kết quả đầu ra trong `_read_feedback_ratings`.
        return {"ratings": {}}  # Trả `{"ratings": {}}` về cho nơi gọi hàm làm kết quả đầu ra trong `_read_feedback_ratings`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_read_feedback_ratings`.
        data = json.loads(FEEDBACK_RATINGS_FILE.read_text(encoding="utf-8"))  # Đọc chuỗi JSON và chuyển thành dữ liệu Python, lưu vào `data` trong `_read_feedback_ratings`.
        if not isinstance(data, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(data, dict)` trong `_read_feedback_ratings`.
            return {"ratings": {}}  # Trả `{"ratings": {}}` về cho nơi gọi hàm làm kết quả đầu ra trong `_read_feedback_ratings`.
        ratings = data.get("ratings")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_read_feedback_ratings`.
        if not isinstance(ratings, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(ratings, dict)` trong `_read_feedback_ratings`.
            data["ratings"] = {}  # Thực hiện phần biểu thức/lệnh `data["ratings"] = {}` trong luồng xử lý này trong `_read_feedback_ratings`.
        return data  # Trả `data` về cho nơi gọi hàm làm kết quả đầu ra trong `_read_feedback_ratings`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_read_feedback_ratings`.
        logger.warning('[FEEDBACK][READ_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.
        return {"ratings": {}}  # Trả `{"ratings": {}}` về cho nơi gọi hàm làm kết quả đầu ra trong `_read_feedback_ratings`.


def _write_feedback_ratings(data: dict[str, Any]) -> None:  # Khai báo hàm `_write_feedback_ratings` để ghi/lưu dữ liệu hoặc kết quả; phần thân bên dưới thực hiện công việc này trong `_write_feedback_ratings`.
    FEEDBACK_RATINGS_FILE.parent.mkdir(parents=True, exist_ok=True)  # Gọi `FEEDBACK_RATINGS_FILE.parent.mkdir` để thực hiện chức năng tương ứng trong `_write_feedback_ratings`.
    tmp = FEEDBACK_RATINGS_FILE.with_suffix(".tmp")  # Gán giá trị `FEEDBACK_RATINGS_FILE.with_suffix(".tmp")` vào biến `tmp` để dùng ở các bước tiếp theo trong `_write_feedback_ratings`.
    tmp.write_text(  # Gọi `tmp.write_text` để thực hiện chức năng tương ứng trong `_write_feedback_ratings`.
        json.dumps(data, ensure_ascii=False, indent=2),  # Gọi `json.dumps` để thực hiện chức năng tương ứng trong `_write_feedback_ratings`.
        encoding="utf-8",  # Gán giá trị `"utf-8"` vào biến `encoding` để dùng ở các bước tiếp theo trong `_write_feedback_ratings`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_write_feedback_ratings`.
    tmp.replace(FEEDBACK_RATINGS_FILE)  # Gọi `tmp.replace` để thực hiện chức năng tương ứng trong `_write_feedback_ratings`.
    cloud_sync.push_json("feedback_ratings", data)  # Gọi `cloud_sync.push_json` để thực hiện chức năng tương ứng trong `_write_feedback_ratings`.


class FeedbackRatingRequest(BaseModel):  # Khai báo lớp `FeedbackRatingRequest` để gom các trường dữ liệu và phương thức liên quan trong `FeedbackRatingRequest`.
    stars: int = Field(ge=1, le=5)  # Khai báo trường/khóa `stars` và giá trị hoặc kiểu dữ liệu đi kèm trong `FeedbackRatingRequest`.
    comment: str = Field(default="", max_length=1000)  # Khai báo trường/khóa `comment` và giá trị hoặc kiểu dữ liệu đi kèm trong `FeedbackRatingRequest`.


def _feedback_summary_locked(data: dict[str, Any]) -> dict[str, Any]:  # Khai báo hàm `_feedback_summary_locked` để xử lý chức năng `_feedback_summary_locked` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_feedback_summary_locked`.
    ratings = data.get("ratings", {}) if isinstance(data, dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_feedback_summary_locked`.
    if not isinstance(ratings, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(ratings, dict)` trong `_feedback_summary_locked`.
        ratings = {}  # Gán giá trị `{}` vào biến `ratings` để dùng ở các bước tiếp theo trong `_feedback_summary_locked`.
    rows = [value for value in ratings.values() if isinstance(value, dict)]  # Gán giá trị `[value for value in ratings.values() if isins...` vào biến `rows` để dùng ở các bước tiếp theo trong `_feedback_summary_locked`.
    distribution = {str(i): 0 for i in range(1, 6)}  # Gán giá trị `{str(i): 0 for i in range(1, 6)}` vào biến `distribution` để dùng ở các bước tiếp theo trong `_feedback_summary_locked`.
    for row in rows:  # Lặp qua `rows`; mỗi lượt đưa phần tử vào biến `row` để xử lý trong `_feedback_summary_locked`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_feedback_summary_locked`.
            stars = int(row.get("stars", 0))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_feedback_summary_locked`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_feedback_summary_locked`.
            stars = 0  # Gán giá trị `0` vào biến `stars` để dùng ở các bước tiếp theo trong `_feedback_summary_locked`.
        if 1 <= stars <= 5:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `1 <= stars <= 5` trong `_feedback_summary_locked`.
            distribution[str(stars)] += 1  # Thực hiện phần biểu thức/lệnh `distribution[str(stars)] += 1` trong luồng xử lý này trong `_feedback_summary_locked`.
    total = len(rows)  # Gán giá trị `len(rows)` vào biến `total` để dùng ở các bước tiếp theo trong `_feedback_summary_locked`.
    average = round(  # Gán giá trị `round(` vào biến `average` để dùng ở các bước tiếp theo trong `_feedback_summary_locked`.
        sum(int(row.get("stars", 0)) for row in rows) / total, 2  # Gọi `sum` để thực hiện chức năng tương ứng trong `_feedback_summary_locked`.
    ) if total else 0.0  # Thực hiện phần biểu thức/lệnh `) if total else 0.0` trong luồng xử lý này trong `_feedback_summary_locked`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `_feedback_summary_locked`.
        "total": total,  # Thiết lập trường `total` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_feedback_summary_locked`.
        "average": average,  # Thiết lập trường `average` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_feedback_summary_locked`.
        "distribution": distribution,  # Thiết lập trường `distribution` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_feedback_summary_locked`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_feedback_summary_locked`.


@app.get("/api/feedback/me")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def feedback_me(request: Request) -> dict[str, Any]:  # Khai báo hàm `feedback_me` để xử lý chức năng `feedback_me` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `feedback_me`.
    username, _account = _require_account(request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(request, consume_questi...` trong luồng xử lý này trong `feedback_me`.
    with _FEEDBACK_RATINGS_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `feedback_me`.
        data = _read_feedback_ratings()  # Gán giá trị `_read_feedback_ratings()` vào biến `data` để dùng ở các bước tiếp theo trong `feedback_me`.
        rating = data.get("ratings", {}).get(username)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `feedback_me`.
        return {"ok": True, "rating": rating if isinstance(rating, dict) else None}  # Trả `{"ok": True, "rating": rating if isinstance(rating, dict)...` về cho nơi gọi hàm làm kết quả đầu ra trong `feedback_me`.


@app.post("/api/feedback/rating")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def feedback_rating(request: FeedbackRatingRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `feedback_rating` để xử lý chức năng `feedback_rating` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `feedback_rating`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `feedback_rating`.
    comment = request.comment.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `comment` trong `feedback_rating`.
    now = datetime.now(timezone.utc).isoformat()  # Gán giá trị `datetime.now(timezone.utc).isoformat()` vào biến `now` để dùng ở các bước tiếp theo trong `feedback_rating`.
    with _FEEDBACK_RATINGS_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `feedback_rating`.
        data = _read_feedback_ratings()  # Gán giá trị `_read_feedback_ratings()` vào biến `data` để dùng ở các bước tiếp theo trong `feedback_rating`.
        ratings = data.setdefault("ratings", {})  # Gán giá trị `data.setdefault("ratings", {})` vào biến `ratings` để dùng ở các bước tiếp theo trong `feedback_rating`.
        ratings[username] = {  # Thực hiện phần biểu thức/lệnh `ratings[username] = {` trong luồng xử lý này trong `feedback_rating`.
            "username": username,  # Thiết lập trường `username` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `feedback_rating`.
            "stars": int(request.stars),  # Thiết lập trường `stars` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `feedback_rating`.
            "comment": comment,  # Thiết lập trường `comment` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `feedback_rating`.
            "updated_at": now,  # Thiết lập trường `updated_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `feedback_rating`.
        }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `feedback_rating`.
        _write_feedback_ratings(data)  # Gọi `_write_feedback_ratings` để thực hiện chức năng tương ứng trong `feedback_rating`.
        summary = _feedback_summary_locked(data)  # Gán giá trị `_feedback_summary_locked(data)` vào biến `summary` để dùng ở các bước tiếp theo trong `feedback_rating`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `feedback_rating`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `feedback_rating`.
        "message": "Đã lưu đánh giá của bạn cho Hân.",  # Thiết lập trường `message` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `feedback_rating`.
        "rating": ratings[username],  # Thiết lập trường `rating` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `feedback_rating`.
        "summary": summary,  # Thiết lập trường `summary` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `feedback_rating`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `feedback_rating`.


@app.get("/api/admin/ratings")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_ratings(  # Khai báo hàm `admin_ratings` để xử lý chức năng `admin_ratings` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_ratings`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_ratings`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_ratings`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_ratings`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_ratings`.
    with _FEEDBACK_RATINGS_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_ratings`.
        data = _read_feedback_ratings()  # Gán giá trị `_read_feedback_ratings()` vào biến `data` để dùng ở các bước tiếp theo trong `admin_ratings`.
        ratings = list(data.get("ratings", {}).values())  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_ratings`.
        ratings = [  # Gán giá trị `[` vào biến `ratings` để dùng ở các bước tiếp theo trong `admin_ratings`.
            item for item in ratings  # Thực hiện phần biểu thức/lệnh `item for item in ratings` trong luồng xử lý này trong `admin_ratings`.
            if isinstance(item, dict)  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(item, dict)` trong `admin_ratings`.
            and isinstance(item.get("username"), str)  # Thực hiện phần biểu thức/lệnh `and isinstance(item.get("username"), str)` trong luồng xử lý này trong `admin_ratings`.
        ]  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_ratings`.
        ratings.sort(key=lambda item: str(item.get("updated_at", "")), reverse=True)  # Gọi `ratings.sort` để thực hiện chức năng tương ứng trong `admin_ratings`.
        summary = _feedback_summary_locked(data)  # Gán giá trị `_feedback_summary_locked(data)` vào biến `summary` để dùng ở các bước tiếp theo trong `admin_ratings`.
    return {"ok": True, "ratings": ratings, "summary": summary}  # Trả `{"ok": True, "ratings": ratings, "summary": summary}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_ratings`.


# BUGFIX: 6 decorator route auth (/api/auth/register, /api/auth/login,
# /api/admin/login, /api/auth/logout, /api/auth/me, /api/auth/status) từng
# nằm ở đây đã KHÔNG còn thân hàm riêng (bị xoá khi tách logic sang
# auth_routes.py) — Python vẫn parse được vì decorator liên tiếp là hợp lệ,
# nên cả 6 decorator "mồ côi" đó vô tình CHỒNG LÊN hàm admin_knowledge() bên
# dưới. Hiện tại chưa lộ lỗi vì app.include_router(auth_router) (đăng ký các
# route auth THẬT từ auth_routes.py) chạy trước trong bảng route nên luôn
# được khớp trước — nhưng đây là bẫy rất dễ vỡ nếu thứ tự include_router
# từng bị đổi. auth_routes.py đã có đầy đủ implementation đúng cho cả 6
# route này, nên xoá thẳng phần decorator thừa, chỉ giữ lại route thật của
# admin_knowledge().
@app.get("/api/admin/knowledge")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_knowledge(  # Khai báo hàm `admin_knowledge` để xử lý chức năng `admin_knowledge` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_knowledge`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_knowledge`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_knowledge`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_knowledge`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_knowledge`.

    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_knowledge`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `admin_knowledge`.
        "blocks": len(KNOWLEDGE),  # Thiết lập trường `blocks` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `admin_knowledge`.
        "topics": [  # Thiết lập trường `topics` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `admin_knowledge`.
            chunk.splitlines()[0]  # Gọi `chunk.splitlines` để thực hiện chức năng tương ứng trong `admin_knowledge`.
            .replace("[CHỦ ĐỀ:", "")  # Gọi `.replace` để thực hiện chức năng tương ứng trong `admin_knowledge`.
            .replace("]", "")  # Gọi `.replace` để thực hiện chức năng tương ứng trong `admin_knowledge`.
            .strip()  # Gọi `.strip` để thực hiện chức năng tương ứng trong `admin_knowledge`.
            for chunk in KNOWLEDGE  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `admin_knowledge`.
            if chunk.startswith("[CHỦ ĐỀ:")  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `chunk.startswith("[CHỦ ĐỀ:")` trong `admin_knowledge`.
        ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_knowledge`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_knowledge`.


@app.post("/api/admin/knowledge")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_add_knowledge(  # Khai báo hàm `admin_add_knowledge` để xử lý chức năng `admin_add_knowledge` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_add_knowledge`.
    request: KnowledgeAddRequest,  # Tham số `request` nhận dữ liệu kiểu `KnowledgeAddRequest` từ nơi gọi hàm trong `admin_add_knowledge`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_add_knowledge`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_add_knowledge`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_add_knowledge`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_add_knowledge`.

    topic = request.topic.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `topic` trong `admin_add_knowledge`.
    keywords = request.keywords.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `keywords` trong `admin_add_knowledge`.
    content = request.content.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `content` trong `admin_add_knowledge`.

    block = (  # Gán giá trị `(` vào biến `block` để dùng ở các bước tiếp theo trong `admin_add_knowledge`.
        f"[CHỦ ĐỀ: {topic}]\n"  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `admin_add_knowledge`.
        f"Từ khóa: {keywords}\n"  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `admin_add_knowledge`.
        f"{content}\n"  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `admin_add_knowledge`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_add_knowledge`.

    existing = (  # Gán giá trị `(` vào biến `existing` để dùng ở các bước tiếp theo trong `admin_add_knowledge`.
        KNOWLEDGE_FILE.read_text(encoding="utf-8-sig").rstrip()  # Gọi `KNOWLEDGE_FILE.read_text` để thực hiện chức năng tương ứng trong `admin_add_knowledge`.
        if KNOWLEDGE_FILE.exists()  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `KNOWLEDGE_FILE.exists()` trong `admin_add_knowledge`.
        else ""  # Thực hiện phần biểu thức/lệnh `else ""` trong luồng xử lý này trong `admin_add_knowledge`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_add_knowledge`.

    separator = "\n\n" if existing else ""  # Gán giá trị `"\n\n" if existing else ""` vào biến `separator` để dùng ở các bước tiếp theo trong `admin_add_knowledge`.

    KNOWLEDGE_FILE.write_text(  # Gọi `KNOWLEDGE_FILE.write_text` để thực hiện chức năng tương ứng trong `admin_add_knowledge`.
        existing + separator + block,  # Thực hiện phần biểu thức/lệnh `existing + separator + block` trong luồng xử lý này trong `admin_add_knowledge`.
        encoding="utf-8",  # Gán giá trị `"utf-8"` vào biến `encoding` để dùng ở các bước tiếp theo trong `admin_add_knowledge`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_add_knowledge`.

    reload_knowledge()  # Gọi `reload_knowledge` để thực hiện chức năng tương ứng trong `admin_add_knowledge`.

    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_add_knowledge`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `admin_add_knowledge`.
        "message": f"Đã thêm chủ đề: {topic}",  # Thiết lập trường `message` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `admin_add_knowledge`.
        "blocks": len(KNOWLEDGE),  # Thiết lập trường `blocks` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `admin_add_knowledge`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_add_knowledge`.


@app.post("/api/admin/reload")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_reload_knowledge(  # Khai báo hàm `admin_reload_knowledge` để nạp dữ liệu hoặc cấu hình; phần thân bên dưới thực hiện công việc này trong `admin_reload_knowledge`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_reload_knowledge`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_reload_knowledge`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_reload_knowledge`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_reload_knowledge`.

    reload_knowledge()  # Gọi `reload_knowledge` để thực hiện chức năng tương ứng trong `admin_reload_knowledge`.

    loi_tai_lieu = KHO_TAI_LIEU.loi_nap_cuoi if KHO_TAI_LIEU is not None else "module_missing"  # báo rõ nguồn phụ chưa nạp được thay vì nhận thành công toàn bộ
    return {  # giữ các khóa cũ cho giao diện admin, thêm thông tin nguồn tài liệu
        "ok": not bool(loi_tai_lieu),  # false khi reload tài liệu thất bại dù nguồn cũ vẫn dùng được
        "message": "Nguồn văn bản đã nạp; nguồn tài liệu giữ bản cũ do lỗi." if loi_tai_lieu else f"Đã nạp lại RAG: {len(KNOWLEDGE)} khối kiến thức và {len(KHO_TAI_LIEU.chunks)} chunk tài liệu.",  # thông báo đúng phần đã thành công
        "blocks": len(KNOWLEDGE),  # không đổi ý nghĩa bộ đếm kiến thức cũ
        "tai_lieu_rag": {"chunks": len(KHO_TAI_LIEU.chunks) if KHO_TAI_LIEU is not None else 0, "reload_error": loi_tai_lieu, "vector": KHO_TAI_LIEU.collection is not None if KHO_TAI_LIEU is not None else False},  # chỉ metadata sau require_admin
    }  # không trả nguyên văn lỗi SDK, nội dung tài liệu hay thông tin tài khoản


# ---------------------------------------------------------------------------
# ADMIN — Vùng chờ duyệt học tập (Human-in-the-Loop Centralized Learning)
# ---------------------------------------------------------------------------
@app.get("/api/admin/pending-learning")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_list_pending_learning(  # Khai báo hàm `admin_list_pending_learning` để xử lý chức năng `admin_list_pending_learning` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_list_pending_learning`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_list_pending_learning`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_list_pending_learning`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_list_pending_learning`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_list_pending_learning`.
    items = PENDING_LEARNING_POOL.list_pending()  # Gán giá trị `PENDING_LEARNING_POOL.list_pending()` vào biến `items` để dùng ở các bước tiếp theo trong `admin_list_pending_learning`.
    return {"ok": True, "items": items, "count": len(items)}  # Trả `{"ok": True, "items": items, "count": len(items)}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_list_pending_learning`.


@app.get("/api/admin/pending-learning/stats")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_pending_learning_stats(  # Khai báo hàm `admin_pending_learning_stats` để xử lý chức năng `admin_pending_learning_stats` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_pending_learning_stats`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_pending_learning_stats`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_pending_learning_stats`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_pending_learning_stats`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_pending_learning_stats`.
    return {"ok": True, "stats": PENDING_LEARNING_POOL.stats()}  # Trả `{"ok": True, "stats": PENDING_LEARNING_POOL.stats()}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_pending_learning_stats`.


class PendingLearningActionRequest(BaseModel):  # Khai báo lớp `PendingLearningActionRequest` để gom các trường dữ liệu và phương thức liên quan trong `PendingLearningActionRequest`.
    item_id: str = Field(min_length=1, max_length=64)  # Khai báo trường/khóa `item_id` và giá trị hoặc kiểu dữ liệu đi kèm trong `PendingLearningActionRequest`.


@app.post("/api/admin/pending-learning/approve")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_approve_pending_learning(  # Khai báo hàm `admin_approve_pending_learning` để xử lý chức năng `admin_approve_pending_learning` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_approve_pending_learning`.
    request: PendingLearningActionRequest,  # Tham số `request` nhận dữ liệu kiểu `PendingLearningActionRequest` từ nơi gọi hàm trong `admin_approve_pending_learning`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_approve_pending_learning`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_approve_pending_learning`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_approve_pending_learning`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_approve_pending_learning`.
    approved = PENDING_LEARNING_POOL.approve(request.item_id)  # Gán giá trị `PENDING_LEARNING_POOL.approve(request.item_id)` vào biến `approved` để dùng ở các bước tiếp theo trong `admin_approve_pending_learning`.
    if approved is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `approved is None` trong `admin_approve_pending_learning`.
        raise HTTPException(status_code=404, detail="Không tìm thấy item hoặc item đã được xử lý.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_approve_pending_learning`.
    # Instant Central Sync: áp dụng ngay vào kho tri thức chung, mọi user
    # đều đọc được ở lượt chat tiếp theo (snapshot(merge_global=True)).
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `admin_approve_pending_learning`.
        LEARNING_DECISION.brain.promote_approved_item(  # Gọi `LEARNING_DECISION.brain.promote_approved_item` để thực hiện chức năng tương ứng trong `admin_approve_pending_learning`.
            approved.get("content", ""), approved.get("category", "")  # Gọi `approved.get` để thực hiện chức năng tương ứng trong `admin_approve_pending_learning`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_approve_pending_learning`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `admin_approve_pending_learning`.
        logger.warning("[PENDING_POOL] promote_approved_item lỗi sau khi approve.", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `admin_approve_pending_learning`.
    logger.info("[PENDING_POOL][APPROVED] item_id=%s category=%s", request.item_id, approved.get("category"))  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `admin_approve_pending_learning`.
    return {"ok": True, "item": approved}  # Trả `{"ok": True, "item": approved}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_approve_pending_learning`.


@app.post("/api/admin/pending-learning/reject")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_reject_pending_learning(  # Khai báo hàm `admin_reject_pending_learning` để xử lý chức năng `admin_reject_pending_learning` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_reject_pending_learning`.
    request: PendingLearningActionRequest,  # Tham số `request` nhận dữ liệu kiểu `PendingLearningActionRequest` từ nơi gọi hàm trong `admin_reject_pending_learning`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_reject_pending_learning`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_reject_pending_learning`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_reject_pending_learning`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_reject_pending_learning`.
    ok = PENDING_LEARNING_POOL.reject(request.item_id)  # Gán giá trị `PENDING_LEARNING_POOL.reject(request.item_id)` vào biến `ok` để dùng ở các bước tiếp theo trong `admin_reject_pending_learning`.
    if not ok:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not ok` trong `admin_reject_pending_learning`.
        raise HTTPException(status_code=404, detail="Không tìm thấy item hoặc item đã được xử lý.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_reject_pending_learning`.
    return {"ok": True}  # Trả `{"ok": True}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_reject_pending_learning`.


@app.post("/api/greeting")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def greeting(request: GreetingRequest) -> dict[str, str]:  # Khai báo hàm `greeting` để xử lý chức năng `greeting` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `greeting`.
    hour = request.local_hour  # Gán giá trị `request.local_hour` vào biến `hour` để dùng ở các bước tiếp theo trong `greeting`.
    minute = request.local_minute or 0  # Gán giá trị `request.local_minute or 0` vào biến `minute` để dùng ở các bước tiếp theo trong `greeting`.

    if hour is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `hour is None` trong `greeting`.
        context = "Không rõ thời gian địa phương."  # Gán giá trị `"Không rõ thời gian địa phương."` vào biến `context` để dùng ở các bước tiếp theo trong `greeting`.
    elif 5 <= hour < 11:  # Kiểm tra nhánh điều kiện tiếp theo (`5 <= hour < 11`) nếu các nhánh trước không đúng trong `greeting`.
        context = f"buổi sáng {hour:02d}:{minute:02d}"  # Gán giá trị `f"buổi sáng {hour:02d}:{minute:02d}"` vào biến `context` để dùng ở các bước tiếp theo trong `greeting`.
    elif 11 <= hour < 14:  # Kiểm tra nhánh điều kiện tiếp theo (`11 <= hour < 14`) nếu các nhánh trước không đúng trong `greeting`.
        context = f"buổi trưa {hour:02d}:{minute:02d}"  # Gán giá trị `f"buổi trưa {hour:02d}:{minute:02d}"` vào biến `context` để dùng ở các bước tiếp theo trong `greeting`.
    elif 14 <= hour < 18:  # Kiểm tra nhánh điều kiện tiếp theo (`14 <= hour < 18`) nếu các nhánh trước không đúng trong `greeting`.
        context = f"buổi chiều {hour:02d}:{minute:02d}"  # Gán giá trị `f"buổi chiều {hour:02d}:{minute:02d}"` vào biến `context` để dùng ở các bước tiếp theo trong `greeting`.
    elif 18 <= hour < 23:  # Kiểm tra nhánh điều kiện tiếp theo (`18 <= hour < 23`) nếu các nhánh trước không đúng trong `greeting`.
        context = f"buổi tối {hour:02d}:{minute:02d}"  # Gán giá trị `f"buổi tối {hour:02d}:{minute:02d}"` vào biến `context` để dùng ở các bước tiếp theo trong `greeting`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `greeting`.
        context = f"khuya {hour:02d}:{minute:02d}"  # Gán giá trị `f"khuya {hour:02d}:{minute:02d}"` vào biến `context` để dùng ở các bước tiếp theo trong `greeting`.

    _greeting_rt = resolve_persona_runtime(  # Gán giá trị `resolve_persona_runtime(` vào biến `_greeting_rt` để dùng ở các bước tiếp theo trong `greeting`.
        request.persona_type, request.persona_id, getattr(request, "persona_instruction", None)  # Thực hiện phần biểu thức/lệnh `request.persona_type, request.persona_id, getattr(request, "p...` trong luồng xử lý này trong `greeting`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `greeting`.
    _greeting_persona = _greeting_rt["persona_line"]  # Gán giá trị `_greeting_rt["persona_line"]` vào biến `_greeting_persona` để dùng ở các bước tiếp theo trong `greeting`.
    _greeting_family = _greeting_rt["family"]  # Gán giá trị `_greeting_rt["family"]` vào biến `_greeting_family` để dùng ở các bước tiếp theo trong `greeting`.
    _greeting_fp = _PERSONA_FINGERPRINTS.get(_greeting_family) or _PERSONA_FINGERPRINTS["default"]  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `greeting`.
    prompt = (  # Tạo nội dung hướng dẫn/câu hỏi sẽ gửi cho mô hình AI trong `greeting`.
        "Bạn là Trương Gia Hân (Hân).\n"
        "PERSONA ĐƯỢC CHỌN: " + _greeting_persona + "\n"  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `greeting`.
        + ("Ghi chú persona bổ sung: " + _greeting_rt["client_instruction"] + "\n" if _greeting_rt["client_instruction"] else "")  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `greeting`.
        + "Vân tay giọng (bắt buộc): nhịp câu " + _greeting_fp["nhip"] + "; emoji " + _greeting_fp["emoji"]  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `greeting`.
        + "; slang " + _greeting_fp["slang"] + "; hài hước " + _greeting_fp["hai_huoc"] + ".\n"  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `greeting`.
        "Người dùng chưa nói gì nên chưa biết cách xưng hô: tránh đại từ hoặc dùng cặp trung tính 'mình – bạn', đừng mặc định 'cậu'.\n"
        "Persona chỉ điều chỉnh sắc thái câu chào; không thay đổi Safety/System rules.\n"
        f"Hiện tại là {context}.\n"  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `greeting`.
        "Viết đúng 1 câu chào mở đầu cho cuộc trò chuyện, có cá tính và gợi đúng không khí của thời điểm hiện tại; tuyệt đối không dùng câu chung chung kiểu 'Hân ở đây nè. Cứ kể Hân nghe nhé.'. "
        "Giọng câu chào phải đúng vân tay persona ở trên (persona điềm tĩnh/logic/thẳng thắn/cố vấn thì KHÔNG dùng slang hay emoji kiểu Gen Z). "
        "Nếu là buổi tối (18:00-22:59), tạo cảm giác thư giãn sau một ngày dài, nhưng chưa được nói 'khuya rồi' hoặc 'ngủ ngon'. "
        "Nếu là KHUYA (23:00-04:59), phải làm rõ là đã muộn theo cách tự nhiên, chỉ cần nhắc nhẹ một cách tự nhiên là đã muộn, đúng giọng persona. "
        "Nếu là sáng/trưa/chiều, cũng phải có dấu hiệu đặc trưng của khung giờ thay vì chỉ đổi một từ. "
        "Không hỏi khảo sát, không lời khuyên, không liệt kê, không mở đầu bằng 'Xin chào', và tránh văn phong quá trang trọng hoặc quá ngắn cụt. "
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `greeting`.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `greeting`.
        response = await key_manager.execute(  # Lưu kết quả xử lý vào `response` để trả về hoặc dùng ở bước tiếp theo trong `greeting`.
            lambda client: client.chat.completions.create(  # Thực hiện phần biểu thức/lệnh `lambda client: client.chat.completions.create(` trong luồng xử lý này trong `greeting`.
                model=MODEL_NAME,  # Gán giá trị `MODEL_NAME` vào biến `model` để dùng ở các bước tiếp theo trong `greeting`.
                messages=[  # Gán giá trị `[` vào biến `messages` để dùng ở các bước tiếp theo trong `greeting`.
                    {"role": "system", "content": "Bạn là Trương Gia Hân. " + prompt},  # Thực hiện phần biểu thức/lệnh `{"role": "system", "content": "Bạn là Trương Gia Hân. " + pro...` trong luồng xử lý này trong `greeting`.
                ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `greeting`.
                temperature=0.7,  # Gán giá trị `0.7` vào biến `temperature` để dùng ở các bước tiếp theo trong `greeting`.
                max_tokens=80,  # Gán giá trị `80` vào biến `max_tokens` để dùng ở các bước tiếp theo trong `greeting`.
                reasoning_format="hidden",  # Gán giá trị `"hidden"` vào biến `reasoning_format` để dùng ở các bước tiếp theo trong `greeting`.
                # Giới hạn mức suy nghĩ ngầm của model để tiết kiệm token (xem _effort_kwargs).
                **_effort_kwargs(MODEL_NAME),  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `greeting`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `greeting`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `greeting`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `greeting`.
        return {"greeting": _time_specific_greeting(hour, minute, _greeting_family)}  # Trả `{"greeting": _time_specific_greeting(hour, minute, _greet...` về cho nơi gọi hàm làm kết quả đầu ra trong `greeting`.

    if isinstance(response, str):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(response, str)` trong `greeting`.
        return {"greeting": response.strip() or _time_specific_greeting(hour, minute, _greeting_family)}  # Trả `{"greeting": response.strip() or _time_specific_greeting(...` về cho nơi gọi hàm làm kết quả đầu ra trong `greeting`.

    choices = getattr(response, "choices", None) or []  # Gán giá trị `getattr(response, "choices", None) or []` vào biến `choices` để dùng ở các bước tiếp theo trong `greeting`.
    if choices:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `choices` trong `greeting`.
        message = getattr(choices[0], "message", None)  # Lưu nội dung đầu vào vào `message` để các bước sau phân tích/xử lý trong `greeting`.
        text = getattr(message, "content", None)  # Lưu nội dung đầu vào vào `text` để các bước sau phân tích/xử lý trong `greeting`.
        if text:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `text` trong `greeting`.
            return {"greeting": str(text).strip()}  # Trả `{"greeting": str(text).strip()}` về cho nơi gọi hàm làm kết quả đầu ra trong `greeting`.

    return {"greeting": _time_specific_greeting(hour, minute, _greeting_family)}  # Trả `{"greeting": _time_specific_greeting(hour, minute, _greet...` về cho nơi gọi hàm làm kết quả đầu ra trong `greeting`.


_CRISP_GREETINGS = {  # Gán giá trị `{` vào biến `_CRISP_GREETINGS` để dùng ở các bước tiếp theo.
    "calm": "Cứ từ từ, có gì thì nói Hân nghe.",  # Thiết lập trường `calm` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "direct": "Có gì thì nói thẳng, Hân nghe.",  # Thiết lập trường `direct` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "tutor": "Hôm nay muốn học hay ôn gì thì nói Hân nhé.",  # Thiết lập trường `tutor` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "logic": "Có việc gì cần gỡ thì nói Hân.",  # Thiết lập trường `logic` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "project": "Hôm nay mình bắt đầu từ việc nào?",  # Thiết lập trường `project` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


def _time_specific_greeting(hour: int | None, minute: int = 0, family: str = "default") -> str:  # Khai báo hàm `_time_specific_greeting` để xử lý chức năng `_time_specific_greeting` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_time_specific_greeting`.
    """Deterministic, time-aware fallback when greeting LLM is unavailable (persona-aware)."""
    if family in _CRISP_GREETINGS:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `family in _CRISP_GREETINGS` trong `_time_specific_greeting`.
        if hour is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `hour is None` trong `_time_specific_greeting`.
            return _CRISP_GREETINGS[family]  # Trả `_CRISP_GREETINGS[family]` về cho nơi gọi hàm làm kết quả đầu ra trong `_time_specific_greeting`.
        if 5 <= hour < 11:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `5 <= hour < 11` trong `_time_specific_greeting`.
            period = "Buổi sáng"  # Gán giá trị `"Buổi sáng"` vào biến `period` để dùng ở các bước tiếp theo trong `_time_specific_greeting`.
        elif 11 <= hour < 14:  # Kiểm tra nhánh điều kiện tiếp theo (`11 <= hour < 14`) nếu các nhánh trước không đúng trong `_time_specific_greeting`.
            period = "Buổi trưa"  # Gán giá trị `"Buổi trưa"` vào biến `period` để dùng ở các bước tiếp theo trong `_time_specific_greeting`.
        elif 14 <= hour < 18:  # Kiểm tra nhánh điều kiện tiếp theo (`14 <= hour < 18`) nếu các nhánh trước không đúng trong `_time_specific_greeting`.
            period = "Buổi chiều"  # Gán giá trị `"Buổi chiều"` vào biến `period` để dùng ở các bước tiếp theo trong `_time_specific_greeting`.
        elif 18 <= hour < 23:  # Kiểm tra nhánh điều kiện tiếp theo (`18 <= hour < 23`) nếu các nhánh trước không đúng trong `_time_specific_greeting`.
            period = "Buổi tối"  # Gán giá trị `"Buổi tối"` vào biến `period` để dùng ở các bước tiếp theo trong `_time_specific_greeting`.
        else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `_time_specific_greeting`.
            period = "Khuya rồi"  # Gán giá trị `"Khuya rồi"` vào biến `period` để dùng ở các bước tiếp theo trong `_time_specific_greeting`.
        return f"{period}, {hour:02d}:{minute:02d}. {_CRISP_GREETINGS[family]}"  # Trả `f"{period}, {hour:02d}:{minute:02d}. {_CRISP_GREETINGS[fa...` về cho nơi gọi hàm làm kết quả đầu ra trong `_time_specific_greeting`.
    if hour is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `hour is None` trong `_time_specific_greeting`.
        return "Hân ghé đây nè ✨ Nay cậu sao rùi, có gì muốn kể Hân nghe khum?"  # Trả `"Hân ghé đây nè ✨ Nay cậu sao rùi, có gì muốn kể Hân nghe...` về cho nơi gọi hàm làm kết quả đầu ra trong `_time_specific_greeting`.
    if 5 <= hour < 11:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `5 <= hour < 11` trong `_time_specific_greeting`.
        return f"Sáng {hour:02d}:{minute:02d} rùi nè ☀️ Cậu hôm nay bắt đầu ngày mới ổn áp khum?"  # Trả `f"Sáng {hour:02d}:{minute:02d} rùi nè ☀️ Cậu hôm nay bắt ...` về cho nơi gọi hàm làm kết quả đầu ra trong `_time_specific_greeting`.
    if 11 <= hour < 14:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `11 <= hour < 14` trong `_time_specific_greeting`.
        return f"Trưa {hour:02d}:{minute:02d} rùi nè 🌤️ Cậu có tranh thủ nghỉ một chút chưaaa?"  # Trả `f"Trưa {hour:02d}:{minute:02d} rùi nè 🌤️ Cậu có tranh thủ...` về cho nơi gọi hàm làm kết quả đầu ra trong `_time_specific_greeting`.
    if 14 <= hour < 18:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `14 <= hour < 18` trong `_time_specific_greeting`.
        return f"Chiều {hour:02d}:{minute:02d} rùi nè ✨ Nay cậu trôi qua tới đâu rồiii?"  # Trả `f"Chiều {hour:02d}:{minute:02d} rùi nè ✨ Nay cậu trôi qua...` về cho nơi gọi hàm làm kết quả đầu ra trong `_time_specific_greeting`.
    if 18 <= hour < 23:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `18 <= hour < 23` trong `_time_specific_greeting`.
        return f"Tối {hour:02d}:{minute:02d} rùi đó 🌙 Cậu qua một ngày hôm nay ổn áp khum?"  # Trả `f"Tối {hour:02d}:{minute:02d} rùi đó 🌙 Cậu qua một ngày h...` về cho nơi gọi hàm làm kết quả đầu ra trong `_time_specific_greeting`.
    return f"{hour:02d}:{minute:02d} rùi đóaa 🌙 Cậu còn thức hả, tối nay có gì muốn kể Hân nghe khum?"  # Trả `f"{hour:02d}:{minute:02d} rùi đóaa 🌙 Cậu còn thức hả, tối...` về cho nơi gọi hàm làm kết quả đầu ra trong `_time_specific_greeting`.


@app.get("/api/memory")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def memory_info(http_request: Request) -> dict[str, Any]:  # Khai báo hàm `memory_info` để xử lý chức năng `memory_info` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `memory_info`.
    username, _account = _require_account(http_request)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request)` trong luồng xử lý này trong `memory_info`.
    client_id = _account_memory_id(username)  # Gán giá trị `_account_memory_id(username)` vào biến `client_id` để dùng ở các bước tiếp theo trong `memory_info`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `memory_info`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `memory_info`.
        "anonymous_mode": False,  # Thiết lập trường `anonymous_mode` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `memory_info`.
        "account": username,  # Thiết lập trường `account` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `memory_info`.
        "memory_retention_seconds": MEMORY_RETENTION_SECONDS,  # Thiết lập trường `memory_retention_seconds` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `memory_info`.
        "memory": get_user_memory(client_id),  # Thiết lập trường `memory` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `memory_info`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `memory_info`.


@app.post("/api/memory/clear")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def memory_clear(http_request: Request) -> dict[str, Any]:  # Khai báo hàm `memory_clear` để xử lý chức năng `memory_clear` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `memory_clear`.
    username, _account = _require_account(http_request)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request)` trong luồng xử lý này trong `memory_clear`.
    client_id = _account_memory_id(username)  # Gán giá trị `_account_memory_id(username)` vào biến `client_id` để dùng ở các bước tiếp theo trong `memory_clear`.
    existed = clear_user_memory(client_id)  # Gán giá trị `clear_user_memory(client_id)` vào biến `existed` để dùng ở các bước tiếp theo trong `memory_clear`.
    return {"ok": True, "cleared": True, "had_memory": existed}  # Trả `{"ok": True, "cleared": True, "had_memory": existed}` về cho nơi gọi hàm làm kết quả đầu ra trong `memory_clear`.


@app.post("/api/panic")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def panic(  # Khai báo hàm `panic` để xử lý chức năng `panic` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `panic`.
    request: PanicRequest,  # Tham số `request` nhận dữ liệu kiểu `PanicRequest` từ nơi gọi hàm trong `panic`.
    http_request: Request,  # Tham số `http_request` nhận dữ liệu kiểu `Request` từ nơi gọi hàm trong `panic`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `panic`.
    auth_username, _auth_account = _require_account(http_request)  # Thực hiện phần biểu thức/lệnh `auth_username, _auth_account = _require_account(http_request)` trong luồng xử lý này trong `panic`.
    request.client_id = _account_memory_id(auth_username)  # Gán giá trị `_account_memory_id(auth_username)` vào biến `request.client_id` để dùng ở các bước tiếp theo trong `panic`.
    client_ip = http_request.client.host if http_request.client else "unknown"  # Gán giá trị `http_request.client.host if http_request.clie...` vào biến `client_ip` để dùng ở các bước tiếp theo trong `panic`.
    cooldown_key = request.client_id or client_ip  # Gán giá trị `request.client_id or client_ip` vào biến `cooldown_key` để dùng ở các bước tiếp theo trong `panic`.

    # Chống spam click hoảng loạn: nếu người dùng vừa bấm cách đây < 8 giây,
    # không tạo bản ghi/báo động mới, chỉ báo là đã ghi nhận trước đó.
    if _panic_rate_limited(cooldown_key):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_panic_rate_limited(cooldown_key)` trong `panic`.
        return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `panic`.
            "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "throttled": True,  # Thiết lập trường `throttled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "message": "Yêu cầu hỗ trợ của cậu đã được ghi nhận, đội ngũ đang xử lý.",  # Thiết lập trường `message` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "hotline": {  # Thiết lập trường `hotline` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
                "label": NATIONAL_HOTLINE_LABEL,  # Thiết lập trường `label` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
                "number": NATIONAL_HOTLINE_NUMBER,  # Thiết lập trường `number` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
                "tel_uri": f"tel:{NATIONAL_HOTLINE_NUMBER}",  # Thiết lập trường `tel_uri` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.
        }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.

    assessment = {  # Gán giá trị `{` vào biến `assessment` để dùng ở các bước tiếp theo trong `panic`.
        "level": "immediate",  # Thiết lập trường `level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "alert": True,  # Thiết lập trường `alert` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "matched": ["panic_button", f"mode:{request.mode}"],  # Thiết lập trường `matched` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.

    local_saved = True  # Gán giá trị `True` vào biến `local_saved` để dùng ở các bước tiếp theo trong `panic`.
    alert: dict[str, Any]  # Khai báo trường/khóa `alert` và giá trị hoặc kiểu dữ liệu đi kèm trong `panic`.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `panic`.
        alert = write_alert(  # Gán giá trị `write_alert(` vào biến `alert` để dùng ở các bước tiếp theo trong `panic`.
            request.note,  # Thực hiện phần biểu thức/lệnh `request.note` trong luồng xử lý này trong `panic`.
            assessment,  # Đưa tên/giá trị `assessment` vào danh sách tham số hoặc cấu trúc đang khai báo trong `panic`.
            client_ip=client_ip,  # Gán giá trị `client_ip` vào biến `client_ip` để dùng ở các bước tiếp theo trong `panic`.
            client_id=request.client_id,  # Gán giá trị `request.client_id` vào biến `client_id` để dùng ở các bước tiếp theo trong `panic`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `panic`.
        logger.warning('[PANIC][WRITE_ALERT_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.
        local_saved = False  # Gán giá trị `False` vào biến `local_saved` để dùng ở các bước tiếp theo trong `panic`.
        alert = {  # Gán giá trị `{` vào biến `alert` để dùng ở các bước tiếp theo trong `panic`.
            "id": hashlib.sha256(  # Thiết lập trường `id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
                f"{time.time()}|{request.client_id or ''}".encode("utf-8")  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `panic`.
            ).hexdigest()[:16],  # Thực hiện phần biểu thức/lệnh `).hexdigest()[:16]` trong luồng xử lý này trong `panic`.
            "created_at": datetime.now(timezone.utc).isoformat(),  # Thiết lập trường `created_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "level": "immediate",  # Thiết lập trường `level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "message_excerpt": request.note[:500],  # Thiết lập trường `message_excerpt` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "client_ip": client_ip,  # Thiết lập trường `client_ip` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "client_id_hash": (  # Thiết lập trường `client_id_hash` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
                hashlib.sha256(request.client_id.encode("utf-8")).hexdigest()[:16]  # Gọi `hashlib.sha256` để thực hiện chức năng tương ứng trong `panic`.
                if request.client_id  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `request.client_id` trong `panic`.
                else None  # Thực hiện phần biểu thức/lệnh `else None` trong luồng xử lý này trong `panic`.
            ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.
        }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.

    dispatch: dict[str, bool | None] = {"telegram": None, "slack": None, "email": None}  # Khai báo trường/khóa `dispatch` và giá trị hoặc kiểu dữ liệu đi kèm trong `panic`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `panic`.
        dispatch = dispatch_multichannel_alert(alert, request.mode)  # Gán giá trị `dispatch_multichannel_alert(alert, request.mode)` vào biến `dispatch` để dùng ở các bước tiếp theo trong `panic`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `panic`.
        logger.warning('[PANIC][DISPATCH_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    any_channel_configured = any(_DISPATCH_CHANNELS_CONFIGURED.values())  # Gán giá trị `any(_DISPATCH_CHANNELS_CONFIGURED.values())` vào biến `any_channel_configured` để dùng ở các bước tiếp theo trong `panic`.
    any_channel_succeeded = any(value for value in dispatch.values())  # Gán giá trị `any(value for value in dispatch.values())` vào biến `any_channel_succeeded` để dùng ở các bước tiếp theo trong `panic`.

    # Bắt buộc hiện fallback (hotline) khi: không lưu được cục bộ, HOẶC có
    # cấu hình kênh báo động nhưng không kênh nào gửi thành công (lỗi
    # mạng/server) — đúng yêu cầu "chống lỗi" của nút khẩn cấp.
    fallback_required = (not local_saved) or (  # Gán giá trị `(not local_saved) or (` vào biến `fallback_required` để dùng ở các bước tiếp theo trong `panic`.
        any_channel_configured and not any_channel_succeeded  # Thực hiện phần biểu thức/lệnh `any_channel_configured and not any_channel_succeeded` trong luồng xử lý này trong `panic`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.

    if request.mode == "hotline":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `request.mode == "hotline"` trong `panic`.
        message = (  # Lưu nội dung đầu vào vào `message` để các bước sau phân tích/xử lý trong `panic`.
            "Hân đã ghi nhận tín hiệu và báo ngay cho đội ngũ hỗ trợ. "
            "Trong lúc chờ, cậu có thể gọi luôn số bên dưới nếu cần ai đó ngay bây giờ."
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `panic`.
        message = (  # Lưu nội dung đầu vào vào `message` để các bước sau phân tích/xử lý trong `panic`.
            "Hân ở đây với cậu rồi. Đội ngũ hỗ trợ cũng đã được báo, "
            "cứ nói chuyện với Hân trong lúc chờ nhé — cậu không một mình đâu."
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.

    if fallback_required:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `fallback_required` trong `panic`.
        message = (  # Lưu nội dung đầu vào vào `message` để các bước sau phân tích/xử lý trong `panic`.
            "Hân đã lưu lại yêu cầu của cậu, nhưng tín hiệu báo động chưa "
            "gửi được do lỗi mạng/hệ thống. Cậu hãy gọi ngay số bên dưới để "
            "được hỗ trợ trực tiếp."
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.

    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `panic`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "throttled": False,  # Thiết lập trường `throttled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "alert_id": alert["id"],  # Thiết lập trường `alert_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "mode": request.mode,  # Thiết lập trường `mode` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "message": message,  # Thiết lập trường `message` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "local_saved": local_saved,  # Thiết lập trường `local_saved` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "dispatch": dispatch,  # Thiết lập trường `dispatch` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "fallback_required": fallback_required,  # Thiết lập trường `fallback_required` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        "hotline": {  # Thiết lập trường `hotline` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "label": NATIONAL_HOTLINE_LABEL,  # Thiết lập trường `label` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "number": NATIONAL_HOTLINE_NUMBER,  # Thiết lập trường `number` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
            "tel_uri": f"tel:{NATIONAL_HOTLINE_NUMBER}",  # Thiết lập trường `tel_uri` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `panic`.
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `panic`.



# --------------------------------------------------------------------------
# ADMIN — quản lý tài khoản + báo cáo + Garden + tin nhắn
# --------------------------------------------------------------------------
def _admin_load_account(username: str) -> tuple[str, dict[str, Any]]:  # Khai báo hàm `_admin_load_account` để nạp dữ liệu hoặc cấu hình; phần thân bên dưới thực hiện công việc này trong `_admin_load_account`.
    key = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `key` để dùng ở các bước tiếp theo trong `_admin_load_account`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_admin_load_account`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `_admin_load_account`.
        account = data.get("users", {}).get(key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_load_account`.
        if not isinstance(account, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(account, dict)` trong `_admin_load_account`.
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `_admin_load_account`.
        return key, dict(account)  # Trả `key, dict(account)` về cho nơi gọi hàm làm kết quả đầu ra trong `_admin_load_account`.


def _admin_report_for_user(username: str, account: dict[str, Any]) -> dict[str, Any]:  # Khai báo hàm `_admin_report_for_user` để xử lý chức năng `_admin_report_for_user` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_admin_report_for_user`.
    key = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `key` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    view = _safe_account_view(key, account)  # Gán giá trị `_safe_account_view(key, account)` vào biến `view` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_admin_report_for_user`.
        conversations = CONVERSATION_HISTORY._read(key)  # Gán giá trị `CONVERSATION_HISTORY._read(key)` vào biến `conversations` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_admin_report_for_user`.
        conversations = []  # Gán giá trị `[]` vào biến `conversations` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    user_messages = assistant_messages = total_messages = 0  # Gán giá trị `assistant_messages = total_messages = 0` vào biến `user_messages` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    last_chat_at = None  # Gán giá trị `None` vào biến `last_chat_at` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    for conv in conversations:  # Lặp qua `conversations`; mỗi lượt đưa phần tử vào biến `conv` để xử lý trong `_admin_report_for_user`.
        msgs = conv.get("messages") if isinstance(conv, dict) and isinstance(conv.get("messages"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
        total_messages += len(msgs)  # Thực hiện phần biểu thức/lệnh `total_messages += len(msgs)` trong luồng xử lý này trong `_admin_report_for_user`.
        for msg in msgs:  # Lặp qua `msgs`; mỗi lượt đưa phần tử vào biến `msg` để xử lý trong `_admin_report_for_user`.
            if not isinstance(msg, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(msg, dict)` trong `_admin_report_for_user`.
                continue  # Bỏ qua phần còn lại của lượt này và chuyển sang lượt lặp kế tiếp trong `_admin_report_for_user`.
            role = str(msg.get("role") or msg.get("type") or "")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
            if role == "user":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `role == "user"` trong `_admin_report_for_user`.
                user_messages += 1  # Thực hiện phần biểu thức/lệnh `user_messages += 1` trong luồng xử lý này trong `_admin_report_for_user`.
            elif role in {"assistant", "bot"}:  # Kiểm tra nhánh điều kiện tiếp theo (`role in {"assistant", "bot"}`) nếu các nhánh trước không đúng trong `_admin_report_for_user`.
                assistant_messages += 1  # Thực hiện phần biểu thức/lệnh `assistant_messages += 1` trong luồng xử lý này trong `_admin_report_for_user`.
            stamp = msg.get("time") or msg.get("created_at")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
            if stamp and (last_chat_at is None or str(stamp) > str(last_chat_at)):  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `stamp and (last_chat_at is None or str(stamp) > str(...` trong `_admin_report_for_user`.
                last_chat_at = stamp  # Gán giá trị `stamp` vào biến `last_chat_at` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.

    user_key = _account_memory_id(key)  # Gán giá trị `_account_memory_id(key)` vào biến `user_key` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_admin_report_for_user`.
        garden = _load_garden_state(user_key, refresh_cloud=True)  # Gán giá trị `_load_garden_state(user_key, refresh_cloud=True)` vào biến `garden` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_admin_report_for_user`.
        garden = {}  # Gán giá trị `{}` vào biến `garden` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    maps = garden.get("maps") if isinstance(garden.get("maps"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    current_map = next((m for m in maps if isinstance(m, dict) and str(m.get("id")) == str(garden.get("currentMapId"))), None)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    if current_map is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `current_map is None` trong `_admin_report_for_user`.
        current_map = next((m for m in maps if isinstance(m, dict) and int(m.get("year", 0) or 0) == int(garden.get("currentYear") or datetime.now().year)), None)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    trees = current_map.get("trees") if isinstance(current_map, dict) and isinstance(current_map.get("trees"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    month = int(garden.get("currentMonth") or datetime.now().month)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    tree = next((t for t in trees if isinstance(t, dict) and int(t.get("month", 0) or 0) == month), None)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    if tree is None and trees:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `tree is None and trees` trong `_admin_report_for_user`.
        tree = trees[-1]  # Gán giá trị `trees[-1]` vào biến `tree` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    tree = tree if isinstance(tree, dict) else {}  # Gán giá trị `tree if isinstance(tree, dict) else {}` vào biến `tree` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    settings = garden.get("settings") if isinstance(garden.get("settings"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    bridge = garden.get("bridgeTasks") if isinstance(garden.get("bridgeTasks"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    task_state = bridge.get("state") if isinstance(bridge.get("state"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.

    total_trees = total_mature = total_decor = total_memories = total_photos = total_wishes = 0  # Gán giá trị `total_mature = total_decor = total_memories =...` vào biến `total_trees` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    yearly = []  # Gán giá trị `[]` vào biến `yearly` để dùng ở các bước tiếp theo trong `_admin_report_for_user`.
    for m in maps:  # Lặp qua `maps`; mỗi lượt đưa phần tử vào biến `m` để xử lý trong `_admin_report_for_user`.
        if not isinstance(m, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(m, dict)` trong `_admin_report_for_user`.
            continue  # Bỏ qua phần còn lại của lượt này và chuyển sang lượt lặp kế tiếp trong `_admin_report_for_user`.
        mt = m.get("trees") if isinstance(m.get("trees"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
        mm = m.get("memories") if isinstance(m.get("memories"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
        dec = m.get("decorations") if isinstance(m.get("decorations"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
        mature = sum(1 for t in mt if isinstance(t, dict) and (t.get("mature") or float(t.get("growthPercent", 0) or 0) >= 50))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
        photos = sum(1 for x in mm if isinstance(x, dict) and x.get("imageId"))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
        wishes = sum(1 for x in mm if isinstance(x, dict) and x.get("type") == "wish")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
        total_trees += len(mt); total_mature += mature; total_decor += len(dec); total_memories += len(mm); total_photos += photos; total_wishes += wishes  # Thực hiện phần biểu thức/lệnh `total_trees += len(mt); total_mature += mature; total_decor +...` trong luồng xử lý này trong `_admin_report_for_user`.
        yearly.append({"year":m.get("year"),"trees":len(mt),"mature_trees":mature,"decorations":len(dec),"memories":len(mm),"photos":photos,"wishes":wishes,"has_summary":isinstance(m.get("summary"),dict)})  # Thêm một phần tử vào cuối danh sách hiện tại trong `_admin_report_for_user`.

    status = view.get("status") if isinstance(view.get("status"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    emotion = view.get("latest_emotion") if isinstance(view.get("latest_emotion"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_admin_report_for_user`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `_admin_report_for_user`.
        "username": key,  # Thiết lập trường `username` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "display_name": str(account.get("display_name") or key)[:60],  # Thiết lập trường `display_name` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "approved": bool(status.get("approved", account.get("approved", False))),  # Thiết lập trường `approved` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "active": bool(status.get("active", account.get("active", False))),  # Thiết lập trường `active` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "created_at": account.get("created_at"),  # Thiết lập trường `created_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "approved_at": account.get("approved_at"),  # Thiết lập trường `approved_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "expires_at": status.get("expires_at", account.get("expires_at")),  # Thiết lập trường `expires_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "max_questions": status.get("max_questions", account.get("max_questions")),  # Thiết lập trường `max_questions` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "questions_left": status.get("questions_left"),  # Thiết lập trường `questions_left` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "total_conversations": len(conversations),  # Thiết lập trường `total_conversations` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "user_messages": user_messages,  # Thiết lập trường `user_messages` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "assistant_messages": assistant_messages,  # Thiết lập trường `assistant_messages` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "total_messages": total_messages,  # Thiết lập trường `total_messages` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "last_chat_at": last_chat_at,  # Thiết lập trường `last_chat_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "latest_emotion_label": emotion.get("label"),  # Thiết lập trường `latest_emotion_label` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "latest_emotion_level": emotion.get("level"),  # Thiết lập trường `latest_emotion_level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "latest_emotion_at": emotion.get("at"),  # Thiết lập trường `latest_emotion_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_year": garden.get("currentYear"),  # Thiết lập trường `garden_year` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_month": garden.get("currentMonth"),  # Thiết lập trường `garden_month` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_tree_name": tree.get("name"),  # Thiết lập trường `garden_tree_name` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_tree_seed_id": tree.get("seedId"),  # Thiết lập trường `garden_tree_seed_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_tree_growth_percent": tree.get("growthPercent"),  # Thiết lập trường `garden_tree_growth_percent` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_tree_mature": bool(tree.get("mature")),  # Thiết lập trường `garden_tree_mature` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_tree_mood": tree.get("mood"),  # Thiết lập trường `garden_tree_mood` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_tree_mood_at": tree.get("moodAt"),  # Thiết lập trường `garden_tree_mood_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_estimated_days_left": tree.get("estimatedDaysLeft"),  # Thiết lập trường `garden_estimated_days_left` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_maps_saved": len(maps),  # Thiết lập trường `garden_maps_saved` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_trees_total": total_trees,  # Thiết lập trường `garden_trees_total` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_mature_trees": total_mature,  # Thiết lập trường `garden_mature_trees` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_decorations": total_decor,  # Thiết lập trường `garden_decorations` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_memories": total_memories,  # Thiết lập trường `garden_memories` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_photos": total_photos,  # Thiết lập trường `garden_photos` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "garden_wishes": total_wishes,  # Thiết lập trường `garden_wishes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "coins": settings.get("coins"),  # Thiết lập trường `coins` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "water": settings.get("water"),  # Thiết lập trường `water` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "nutrition": settings.get("nutrition"),  # Thiết lập trường `nutrition` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "fertilize_progress": task_state.get("fertilizeProgress"),  # Thiết lập trường `fertilize_progress` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "silent_minutes": task_state.get("silentMinutes"),  # Thiết lập trường `silent_minutes` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "silent_done": bool(task_state.get("silentDone")),  # Thiết lập trường `silent_done` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "shooting_stars_unlocked": bool(settings.get("shootingStarsUnlocked")),  # Thiết lập trường `shooting_stars_unlocked` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "shooting_stars_enabled": bool(settings.get("shootingStarsEnabled", True)),  # Thiết lập trường `shooting_stars_enabled` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
        "year_summaries": yearly,  # Thiết lập trường `year_summaries` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `_admin_report_for_user`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_admin_report_for_user`.


@app.get("/api/admin/users/{username}/report")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_user_report(username: str, x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Khai báo hàm `admin_user_report` để xử lý chức năng `admin_user_report` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_user_report`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_user_report`.
    key, account = _admin_load_account(username)  # Thực hiện phần biểu thức/lệnh `key, account = _admin_load_account(username)` trong luồng xử lý này trong `admin_user_report`.
    return {"ok": True, "report": _admin_report_for_user(key, account)}  # Trả `{"ok": True, "report": _admin_report_for_user(key, account)}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_user_report`.


@app.get("/api/admin/users/{username}/garden")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_user_garden(username: str, x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Khai báo hàm `admin_user_garden` để xử lý chức năng `admin_user_garden` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_user_garden`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_user_garden`.
    key, _account = _admin_load_account(username)  # Thực hiện phần biểu thức/lệnh `key, _account = _admin_load_account(username)` trong luồng xử lý này trong `admin_user_garden`.
    garden = _load_garden_state(_account_memory_id(key), refresh_cloud=True)  # Gán giá trị `_load_garden_state(_account_memory_id(key), r...` vào biến `garden` để dùng ở các bước tiếp theo trong `admin_user_garden`.
    maps = garden.get("maps") if isinstance(garden.get("maps"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
    year = int(garden.get("currentYear") or datetime.now().year); month = int(garden.get("currentMonth") or datetime.now().month)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
    cmap = next((m for m in maps if isinstance(m, dict) and str(m.get("id")) == str(garden.get("currentMapId"))), None)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
    if cmap is None: cmap = next((m for m in maps if isinstance(m, dict) and int(m.get("year",0) or 0)==year), None)  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `cmap is None: cmap = next((m for m in maps if isinst...` trong `admin_user_garden`.
    trees = cmap.get("trees") if isinstance(cmap, dict) and isinstance(cmap.get("trees"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
    tree = next((t for t in trees if isinstance(t, dict) and int(t.get("month",0) or 0)==month), None) or (trees[-1] if trees else {})  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
    tree = tree if isinstance(tree, dict) else {}  # Gán giá trị `tree if isinstance(tree, dict) else {}` vào biến `tree` để dùng ở các bước tiếp theo trong `admin_user_garden`.
    bridge = garden.get("bridgeTasks") if isinstance(garden.get("bridgeTasks"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
    settings = garden.get("settings") if isinstance(garden.get("settings"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
    tasks = bridge.get("state") if isinstance(bridge.get("state"), dict) else {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
    years = []  # Gán giá trị `[]` vào biến `years` để dùng ở các bước tiếp theo trong `admin_user_garden`.
    for m in maps:  # Lặp qua `maps`; mỗi lượt đưa phần tử vào biến `m` để xử lý trong `admin_user_garden`.
        if not isinstance(m, dict): continue  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(m, dict): continue` trong `admin_user_garden`.
        mt=m.get("trees") if isinstance(m.get("trees"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
        mm=m.get("memories") if isinstance(m.get("memories"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_garden`.
        years.append({"year":m.get("year"),"trees":len(mt),"mature_trees":sum(1 for t in mt if isinstance(t,dict) and (t.get("mature") or float(t.get("growthPercent",0) or 0)>=50)),"decorations":len(m.get("decorations") if isinstance(m.get("decorations"),list) else []),"memories":len(mm),"photos":sum(1 for x in mm if isinstance(x,dict) and x.get("imageId")),"wishes":sum(1 for x in mm if isinstance(x,dict) and x.get("type")=="wish")})  # Thêm một phần tử vào cuối danh sách hiện tại trong `admin_user_garden`.
    return {"ok":True,"username":key,"current":{"year":year,"month":month,"tree":{"name":tree.get("name"),"seedId":tree.get("seedId"),"growthPercent":tree.get("growthPercent"),"mature":bool(tree.get("mature")),"mood":tree.get("mood"),"moodAt":tree.get("moodAt"),"estimatedDaysLeft":tree.get("estimatedDaysLeft"),"decorations":len(tree.get("decorations") if isinstance(tree.get("decorations"),list) else []),"memories":len(tree.get("memories") if isinstance(tree.get("memories"),list) else [])},"tasks":tasks,"coins":settings.get("coins"),"water":settings.get("water"),"nutrition":settings.get("nutrition"),"shootingStarsUnlocked":bool(settings.get("shootingStarsUnlocked")),"shootingStarsEnabled":bool(settings.get("shootingStarsEnabled",True))},"years":years}  # Trả `{"ok":True,"username":key,"current":{"year":year,"month":...` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_user_garden`.


@app.post("/api/admin/users/{username}/message")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_user_message(username: str, request: AdminMessageCreate, x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Khai báo hàm `admin_user_message` để xử lý chức năng `admin_user_message` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_user_message`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_user_message`.
    key, _account = _admin_load_account(username)  # Thực hiện phần biểu thức/lệnh `key, _account = _admin_load_account(username)` trong luồng xử lý này trong `admin_user_message`.
    user_key = _account_memory_id(key)  # Gán giá trị `_account_memory_id(key)` vào biến `user_key` để dùng ở các bước tiếp theo trong `admin_user_message`.
    document = cloud_sync.pull_user_json(user_key, "admin_messages") if cloud_sync.is_enabled() else None  # Gán giá trị `cloud_sync.pull_user_json(user_key, "admin_me...` vào biến `document` để dùng ở các bước tiếp theo trong `admin_user_message`.
    if not isinstance(document, dict): document = {"version":1,"messages":[]}  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(document, dict): document = {"version...` trong `admin_user_message`.
    messages = document.get("messages") if isinstance(document.get("messages"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_message`.
    msg={"id":str(uuid.uuid4()),"text":request.text.strip(),"created_at":datetime.now(timezone.utc).isoformat(),"read_at":None,"sender":"admin"}  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `msg` trong `admin_user_message`.
    messages=(messages+[msg])[-200:]  # Gán giá trị `(messages+[msg])[-200:]` vào biến `messages` để dùng ở các bước tiếp theo trong `admin_user_message`.
    payload={"version":1,"updatedAt":int(time.time()*1000),"messages":messages}  # Gán giá trị `{"version":1,"updatedAt":int(time.time()*1000...` vào biến `payload` để dùng ở các bước tiếp theo trong `admin_user_message`.
    if cloud_sync.is_enabled() and not cloud_sync.push_user_json(user_key,"admin_messages",payload):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `cloud_sync.is_enabled() and not cloud_sync.push_user...` trong `admin_user_message`.
        raise HTTPException(status_code=500, detail="Không lưu được tin nhắn Admin lên Supabase.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_user_message`.
    if not cloud_sync.is_enabled():  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not cloud_sync.is_enabled()` trong `admin_user_message`.
        folder=DATA_DIR/"admin_messages"; folder.mkdir(parents=True,exist_ok=True); digest=hashlib.sha256(user_key.encode("utf-8")).hexdigest(); (folder/f"{digest}.json").write_text(json.dumps(payload,ensure_ascii=False),encoding="utf-8")  # Chuyển dữ liệu Python thành chuỗi JSON để lưu hoặc truyền đi trong `admin_user_message`.
    return {"ok":True,"message":msg}  # Trả `{"ok":True,"message":msg}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_user_message`.


def _build_admin_reports() -> list[dict[str, Any]]:  # Khai báo hàm `_build_admin_reports` để tạo cấu trúc hoặc kết quả phục vụ bước tiếp theo; phần thân bên dưới thực hiện công việc này trong `_build_admin_reports`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_build_admin_reports`.
        accounts=[(u,dict(a)) for u,a in sorted(_read_auth().get("users",{}).items()) if isinstance(a,dict)]  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_build_admin_reports`.
    return [_admin_report_for_user(u,a) for u,a in accounts]  # Trả `[_admin_report_for_user(u,a) for u,a in accounts]` về cho nơi gọi hàm làm kết quả đầu ra trong `_build_admin_reports`.


@app.get("/api/admin/export/users/{username}.csv")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_export_one_user_csv(username: str, x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> Response:  # Khai báo hàm `admin_export_one_user_csv` để xử lý chức năng `admin_export_one_user_csv` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_export_one_user_csv`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_export_one_user_csv`.
    key, account = _admin_load_account(username)  # Thực hiện phần biểu thức/lệnh `key, account = _admin_load_account(username)` trong luồng xử lý này trong `admin_export_one_user_csv`.
    report = _admin_report_for_user(key, account)  # Gán giá trị `_admin_report_for_user(key, account)` vào biến `report` để dùng ở các bước tiếp theo trong `admin_export_one_user_csv`.
    fields = ["username","display_name","approved","active","created_at","approved_at","expires_at","max_questions","questions_left","total_conversations","user_messages","assistant_messages","total_messages","last_chat_at","latest_emotion_label","latest_emotion_level","latest_emotion_at","garden_year","garden_month","garden_tree_name","garden_tree_seed_id","garden_tree_growth_percent","garden_tree_mature","garden_tree_mood","garden_tree_mood_at","garden_estimated_days_left","garden_maps_saved","garden_trees_total","garden_mature_trees","garden_decorations","garden_memories","garden_photos","garden_wishes","coins","water","nutrition","fertilize_progress","silent_minutes","silent_done","shooting_stars_unlocked","shooting_stars_enabled"]  # Gán giá trị `["username","display_name","approved","active...` vào biến `fields` để dùng ở các bước tiếp theo trong `admin_export_one_user_csv`.
    out=io.StringIO(newline=""); writer=csv.DictWriter(out,fieldnames=fields,extrasaction="ignore"); writer.writeheader(); writer.writerow(report)  # Gán giá trị `io.StringIO(newline=""); writer=csv.DictWrite...` vào biến `out` để dùng ở các bước tiếp theo trong `admin_export_one_user_csv`.
    return Response(content=out.getvalue().encode("utf-8-sig"),media_type="text/csv; charset=utf-8",headers={"Content-Disposition":f'attachment; filename="gia_han_{key}_report.csv"'})  # Trả `Response(content=out.getvalue().encode("utf-8-sig"),media...` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_export_one_user_csv`.


@app.get("/api/admin/export/users.csv")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_export_users_csv(x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> Response:  # Khai báo hàm `admin_export_users_csv` để xử lý chức năng `admin_export_users_csv` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_export_users_csv`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_export_users_csv`.
    reports=_build_admin_reports()  # Gán giá trị `_build_admin_reports()` vào biến `reports` để dùng ở các bước tiếp theo trong `admin_export_users_csv`.
    fields=["username","display_name","approved","active","created_at","approved_at","expires_at","max_questions","questions_left","total_conversations","user_messages","assistant_messages","total_messages","last_chat_at","latest_emotion_label","latest_emotion_level","latest_emotion_at","garden_year","garden_month","garden_tree_name","garden_tree_seed_id","garden_tree_growth_percent","garden_tree_mature","garden_tree_mood","garden_tree_mood_at","garden_estimated_days_left","garden_maps_saved","garden_trees_total","garden_mature_trees","garden_decorations","garden_memories","garden_photos","garden_wishes","coins","water","nutrition","fertilize_progress","silent_minutes","silent_done","shooting_stars_unlocked","shooting_stars_enabled"]  # Gán giá trị `["username","display_name","approved","active...` vào biến `fields` để dùng ở các bước tiếp theo trong `admin_export_users_csv`.
    out=io.StringIO(newline=""); writer=csv.DictWriter(out,fieldnames=fields,extrasaction="ignore"); writer.writeheader(); [writer.writerow(r) for r in reports]  # Gán giá trị `io.StringIO(newline=""); writer=csv.DictWrite...` vào biến `out` để dùng ở các bước tiếp theo trong `admin_export_users_csv`.
    stamp=datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")  # Gán giá trị `datetime.now(timezone.utc).strftime("%Y%m%d_%...` vào biến `stamp` để dùng ở các bước tiếp theo trong `admin_export_users_csv`.
    return Response(content=out.getvalue().encode("utf-8-sig"),media_type="text/csv; charset=utf-8",headers={"Content-Disposition":f'attachment; filename="gia_han_user_report_{stamp}.csv"'})  # Trả `Response(content=out.getvalue().encode("utf-8-sig"),media...` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_export_users_csv`.


@app.get("/api/admin/export/users.json")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_export_users_json(x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> Response:  # Khai báo hàm `admin_export_users_json` để xử lý chức năng `admin_export_users_json` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_export_users_json`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_export_users_json`.
    reports=_build_admin_reports(); stamp=datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")  # Gán giá trị `_build_admin_reports(); stamp=datetime.now(ti...` vào biến `reports` để dùng ở các bước tiếp theo trong `admin_export_users_json`.
    content=json.dumps({"exported_at":datetime.now(timezone.utc).isoformat(),"users":reports},ensure_ascii=False,indent=2)  # Chuyển dữ liệu Python thành chuỗi JSON để lưu hoặc truyền đi trong `admin_export_users_json`.
    return Response(content=content.encode("utf-8"),media_type="application/json; charset=utf-8",headers={"Content-Disposition":f'attachment; filename="gia_han_user_report_{stamp}.json"'})  # Trả `Response(content=content.encode("utf-8"),media_type="appl...` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_export_users_json`.


@app.delete("/api/admin/users/{username}")  # Áp dụng decorator `app.delete` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_delete_user(username: str, x_admin_key: str | None = Header(default=None), authorization: str | None = Header(default=None)) -> dict[str, Any]:  # Khai báo hàm `admin_delete_user` để xóa dữ liệu hoặc trạng thái được chỉ định; phần thân bên dưới thực hiện công việc này trong `admin_delete_user`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_delete_user`.
    key=_normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `key` để dùng ở các bước tiếp theo trong `admin_delete_user`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_delete_user`.
        data=_read_auth(); account=data.get("users",{}).get(key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_delete_user`.
        if not isinstance(account,dict): raise HTTPException(status_code=404,detail="Không tìm thấy tài khoản.")  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(account,dict): raise HTTPException(st...` trong `admin_delete_user`.
        if _is_admin_account(key,account): raise HTTPException(status_code=400,detail="Không thể xóa tài khoản quản trị viên.")  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_is_admin_account(key,account): raise HTTPException(...` trong `admin_delete_user`.
        del data["users"][key]; _write_auth(data)  # Xóa tham chiếu/khóa được chỉ định khỏi phạm vi hoặc cấu trúc dữ liệu trong `admin_delete_user`.
    user_key=_account_memory_id(key)  # Gán giá trị `_account_memory_id(key)` vào biến `user_key` để dùng ở các bước tiếp theo trong `admin_delete_user`.
    try: CONVERSATION_HISTORY._cache.pop(user_key,None)  # Khai báo trường/khóa `try` và giá trị hoặc kiểu dữ liệu đi kèm trong `admin_delete_user`.
    except Exception: pass  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `admin_delete_user`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `admin_delete_user`.
        with _GARDEN_STATE_LOCK: _GARDEN_STATE_CACHE.pop(user_key,None)  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_delete_user`.
    except Exception: pass  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `admin_delete_user`.
    for path in [CONVERSATION_HISTORY._local_path(user_key), _garden_account_path(user_key)]:  # Lặp qua `[CONVERSATION_HISTORY._local_path(user_...`; mỗi lượt đưa phần tử vào biến `path` để xử lý trong `admin_delete_user`.
        try: path.unlink(missing_ok=True)  # Khai báo trường/khóa `try` và giá trị hoặc kiểu dữ liệu đi kèm trong `admin_delete_user`.
        except Exception: pass  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `admin_delete_user`.
    cloud_deleted={}  # Gán giá trị `{}` vào biến `cloud_deleted` để dùng ở các bước tiếp theo trong `admin_delete_user`.
    for ns in ("conversation_history","garden_state","user_settings","admin_messages"):  # Lặp qua `("conversation_history","garden_state",...`; mỗi lượt đưa phần tử vào biến `ns` để xử lý trong `admin_delete_user`.
        try: cloud_deleted[ns]=bool(cloud_sync.delete_user_json(user_key,ns)) if cloud_sync.is_enabled() else False  # Khai báo trường/khóa `try` và giá trị hoặc kiểu dữ liệu đi kèm trong `admin_delete_user`.
        except Exception: cloud_deleted[ns]=False  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `admin_delete_user`.
    try: cloud_deleted["memory"]=bool(cloud_sync.delete_user_memory(user_key)) if cloud_sync.is_enabled() else False  # Khai báo trường/khóa `try` và giá trị hoặc kiểu dữ liệu đi kèm trong `admin_delete_user`.
    except Exception: cloud_deleted["memory"]=False  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `admin_delete_user`.
    return {"ok":True,"deleted":key,"cloud_deleted":cloud_deleted}  # Trả `{"ok":True,"deleted":key,"cloud_deleted":cloud_deleted}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_delete_user`.


@app.get("/api/admin/users")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_users(  # Khai báo hàm `admin_users` để xử lý chức năng `admin_users` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_users`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_users`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_users`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_users`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_users`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_users`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `admin_users`.
        users = []  # Gán giá trị `[]` vào biến `users` để dùng ở các bước tiếp theo trong `admin_users`.
        for username, account in sorted(data.get("users", {}).items()):  # Lặp qua `sorted(data.get("users", {}).items())`; mỗi lượt đưa phần tử vào biến `username, account` để xử lý trong `admin_users`.
            view = _safe_account_view(username, account)  # Gán giá trị `_safe_account_view(username, account)` vào biến `view` để dùng ở các bước tiếp theo trong `admin_users`.
            view["display_name"] = str(account.get("display_name") or username)[:60]  # Thực hiện phần biểu thức/lệnh `view["display_name"] = str(account.get("display_name") or use...` trong luồng xử lý này trong `admin_users`.
            _avatar_raw = str(account.get("avatar_data_url") or "")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_users`.
            # Gắn mã phiên bản (hash ảnh) vào URL để trang admin biết khi user đổi ảnh
            # và tải lại thay vì dùng bản cache cũ.
            view["avatar_url"] = (  # Thực hiện phần biểu thức/lệnh `view["avatar_url"] = (` trong luồng xử lý này trong `admin_users`.
                f"/api/admin/users/{_urlquote(username, safe='')}/avatar?v={hashlib.sha1(_avatar_raw.encode('utf-8')).hexdigest()[:12]}"  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `admin_users`.
                if _avatar_raw else None  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_avatar_raw else None` trong `admin_users`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_users`.
            emotion = view.get("latest_emotion") or {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_users`.
            level = str(emotion.get("level", "low")).strip().lower() if isinstance(emotion, dict) else "low"  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_users`.
            view["urgent"] = level in {"urgent", "red", "critical", "khẩn", "khẩn cấp"}  # Thực hiện phần biểu thức/lệnh `view["urgent"] = level in {"urgent", "red", "critical", "khẩn...` trong luồng xử lý này trong `admin_users`.
            users.append(view)  # Thêm một phần tử vào cuối danh sách hiện tại trong `admin_users`.
    return {"ok": True, "users": users, "emotion": _emotion_dashboard()}  # Trả `{"ok": True, "users": users, "emotion": _emotion_dashboar...` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_users`.


@app.post("/api/admin/users")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_create_user(  # Khai báo hàm `admin_create_user` để tạo cấu trúc hoặc kết quả phục vụ bước tiếp theo; phần thân bên dưới thực hiện công việc này trong `admin_create_user`.
    request: AdminUserCreate,  # Tham số `request` nhận dữ liệu kiểu `AdminUserCreate` từ nơi gọi hàm trong `admin_create_user`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_create_user`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_create_user`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_create_user`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_create_user`.
    username = _normalize_username(request.username)  # Gán giá trị `_normalize_username(request.username)` vào biến `username` để dùng ở các bước tiếp theo trong `admin_create_user`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_create_user`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `admin_create_user`.
        account = _create_account_locked(  # Gán giá trị `_create_account_locked(` vào biến `account` để dùng ở các bước tiếp theo trong `admin_create_user`.
            data, username, request.password, approved=request.approved,  # Thực hiện phần biểu thức/lệnh `data, username, request.password, approved=request.approved` trong luồng xử lý này trong `admin_create_user`.
            duration_minutes=request.duration_minutes, max_questions=request.max_questions,  # Gán giá trị `request.duration_minutes, max_questions=reque...` vào biến `duration_minutes` để dùng ở các bước tiếp theo trong `admin_create_user`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_create_user`.
        _write_auth(data)  # Gọi `_write_auth` để thực hiện chức năng tương ứng trong `admin_create_user`.
    return {"ok": True, "user": _safe_account_view(username, account)}  # Trả `{"ok": True, "user": _safe_account_view(username, account)}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_create_user`.


def _admin_link_auth(token: str | None, admin_key: str | None) -> None:  # Khai báo hàm `_admin_link_auth` để xử lý chức năng `_admin_link_auth` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_admin_link_auth`.
    """Xác thực cho các link "Cho phép" dạng bấm-thẳng (không cần JS/fetch).

    Chấp nhận HOẶC ADMIN_KEY (dạng ?admin_key=...) HOẶC token phiên admin
    (dạng ?token=...) — hoạt động độc lập với toàn bộ cơ chế fetch/JSON ở
    trên, nên dù JS trang admin có lỗi gì thì nút này vẫn bấm được.
    """
    if ADMIN_KEY and admin_key == ADMIN_KEY:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `ADMIN_KEY and admin_key == ADMIN_KEY` trong `_admin_link_auth`.
        return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_admin_link_auth`.
    if token:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `token` trong `_admin_link_auth`.
        session = _authenticate_token(token)  # Gán giá trị `_authenticate_token(token)` vào biến `session` để dùng ở các bước tiếp theo trong `_admin_link_auth`.
        if session:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `session` trong `_admin_link_auth`.
            username, account = session  # Thực hiện phần biểu thức/lệnh `username, account = session` trong luồng xử lý này trong `_admin_link_auth`.
            status = _auth_status(account)  # Gán giá trị `_auth_status(account)` vào biến `status` để dùng ở các bước tiếp theo trong `_admin_link_auth`.
            if _is_admin_account(username, account) and status["approved"] and status["active"]:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_is_admin_account(username, account) and status["app...` trong `_admin_link_auth`.
                return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `_admin_link_auth`.
    raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `_admin_link_auth`.
        status_code=401,  # Gán giá trị `401` vào biến `status_code` để dùng ở các bước tiếp theo trong `_admin_link_auth`.
        detail="Link đã hết hạn hoặc không hợp lệ. Hãy đăng nhập lại tại /admin rồi thử lại.",  # Gán giá trị `"Link đã hết hạn hoặc không hợp lệ. Hãy đăng ...` vào biến `detail` để dùng ở các bước tiếp theo trong `_admin_link_auth`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `_admin_link_auth`.


@app.get("/admin/quick-approve/{username}")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_quick_approve(  # Khai báo hàm `admin_quick_approve` để xử lý chức năng `admin_quick_approve` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_quick_approve`.
    username: str,  # Tham số `username` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `admin_quick_approve`.
    token: str | None = None,  # Tham số `token` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `None` trong `admin_quick_approve`.
    admin_key: str | None = None,  # Tham số `admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `None` trong `admin_quick_approve`.
    days: int = 30,  # Tham số `days` nhận dữ liệu kiểu `int` từ nơi gọi hàm; mặc định là `30` trong `admin_quick_approve`.
    max_questions: int = 200,  # Tham số `max_questions` nhận dữ liệu kiểu `int` từ nơi gọi hàm; mặc định là `200` trong `admin_quick_approve`.
) -> RedirectResponse:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `RedirectResponse` trong `admin_quick_approve`.
    """Duyệt tài khoản bằng một cú bấm link thuần (GET, chuyển trang bình
    thường) — KHÔNG dùng fetch()/JSON ở phía trình duyệt, nên không thể bị
    hỏng bởi bất kỳ lỗi JavaScript nào trên trang /admin.
    """
    _admin_link_auth(token, admin_key)  # Gọi `_admin_link_auth` để thực hiện chức năng tương ứng trong `admin_quick_approve`.
    key = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `key` để dùng ở các bước tiếp theo trong `admin_quick_approve`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_quick_approve`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `admin_quick_approve`.
        account = data.get("users", {}).get(key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_quick_approve`.
        if not isinstance(account, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(account, dict)` trong `admin_quick_approve`.
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_quick_approve`.
        now = datetime.now(timezone.utc)  # Gán giá trị `datetime.now(timezone.utc)` vào biến `now` để dùng ở các bước tiếp theo trong `admin_quick_approve`.
        account["approved"] = True  # Thực hiện phần biểu thức/lệnh `account["approved"] = True` trong luồng xử lý này trong `admin_quick_approve`.
        account["active"] = True  # Thực hiện phần biểu thức/lệnh `account["active"] = True` trong luồng xử lý này trong `admin_quick_approve`.
        account["approved_at"] = now.isoformat()  # Thực hiện phần biểu thức/lệnh `account["approved_at"] = now.isoformat()` trong luồng xử lý này trong `admin_quick_approve`.
        account["expires_at"] = None if days <= 0 else (now + timedelta(days=days)).isoformat()  # Thực hiện phần biểu thức/lệnh `account["expires_at"] = None if days <= 0 else (now + timedel...` trong luồng xử lý này trong `admin_quick_approve`.
        account["max_questions"] = max(0, int(max_questions))  # Thực hiện phần biểu thức/lệnh `account["max_questions"] = max(0, int(max_questions))` trong luồng xử lý này trong `admin_quick_approve`.
        _write_auth(data)  # Gọi `_write_auth` để thực hiện chức năng tương ứng trong `admin_quick_approve`.
    redirect_url = "/admin?ok=" + _urlquote("Đã cho phép " + key)  # Gán giá trị `"/admin?ok=" + _urlquote("Đã cho phép " + key)` vào biến `redirect_url` để dùng ở các bước tiếp theo trong `admin_quick_approve`.
    if token:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `token` trong `admin_quick_approve`.
        redirect_url += "&token=" + _urlquote(token)  # Thực hiện phần biểu thức/lệnh `redirect_url += "&token=" + _urlquote(token)` trong luồng xử lý này trong `admin_quick_approve`.
    return RedirectResponse(url=redirect_url, status_code=303)  # Trả `RedirectResponse(url=redirect_url, status_code=303)` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_quick_approve`.


@app.post("/api/admin/users/{username}/approve")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_approve_user(  # Khai báo hàm `admin_approve_user` để xử lý chức năng `admin_approve_user` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_approve_user`.
    username: str,  # Tham số `username` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `admin_approve_user`.
    request: AdminUserLimits,  # Tham số `request` nhận dữ liệu kiểu `AdminUserLimits` từ nơi gọi hàm trong `admin_approve_user`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_approve_user`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_approve_user`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_approve_user`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_approve_user`.
    key = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `key` để dùng ở các bước tiếp theo trong `admin_approve_user`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_approve_user`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `admin_approve_user`.
        account = data.get("users", {}).get(key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_approve_user`.
        if not isinstance(account, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(account, dict)` trong `admin_approve_user`.
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_approve_user`.
        now = datetime.now(timezone.utc)  # Gán giá trị `datetime.now(timezone.utc)` vào biến `now` để dùng ở các bước tiếp theo trong `admin_approve_user`.
        account["approved"] = True  # Thực hiện phần biểu thức/lệnh `account["approved"] = True` trong luồng xử lý này trong `admin_approve_user`.
        account["active"] = True  # Thực hiện phần biểu thức/lệnh `account["active"] = True` trong luồng xử lý này trong `admin_approve_user`.
        account["approved_at"] = now.isoformat()  # Thực hiện phần biểu thức/lệnh `account["approved_at"] = now.isoformat()` trong luồng xử lý này trong `admin_approve_user`.
        if request.duration_minutes is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `request.duration_minutes is not None` trong `admin_approve_user`.
            account["expires_at"] = None if request.duration_minutes == 0 else (  # Thực hiện phần biểu thức/lệnh `account["expires_at"] = None if request.duration_minutes == 0...` trong luồng xử lý này trong `admin_approve_user`.
                now + timedelta(minutes=request.duration_minutes)  # Thực hiện phần biểu thức/lệnh `now + timedelta(minutes=request.duration_minutes)` trong luồng xử lý này trong `admin_approve_user`.
            ).isoformat()  # Thực hiện phần biểu thức/lệnh `).isoformat()` trong luồng xử lý này trong `admin_approve_user`.
        if request.max_questions is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `request.max_questions is not None` trong `admin_approve_user`.
            account["max_questions"] = request.max_questions  # Thực hiện phần biểu thức/lệnh `account["max_questions"] = request.max_questions` trong luồng xử lý này trong `admin_approve_user`.
        _write_auth(data)  # Gọi `_write_auth` để thực hiện chức năng tương ứng trong `admin_approve_user`.
    return {"ok": True, "user": _safe_account_view(key, account)}  # Trả `{"ok": True, "user": _safe_account_view(key, account)}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_approve_user`.


@app.get("/api/admin/users/{username}/avatar")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_user_avatar(  # Khai báo hàm `admin_user_avatar` để xử lý chức năng `admin_user_avatar` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_user_avatar`.
    username: str,  # Tham số `username` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `admin_user_avatar`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_user_avatar`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_user_avatar`.
) -> Response:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `Response` trong `admin_user_avatar`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_user_avatar`.
    key = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `key` để dùng ở các bước tiếp theo trong `admin_user_avatar`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_user_avatar`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `admin_user_avatar`.
        account = data.get("users", {}).get(key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_avatar`.
        if not isinstance(account, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(account, dict)` trong `admin_user_avatar`.
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_user_avatar`.
        avatar = str(account.get("avatar_data_url") or "").strip()  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_user_avatar`.
    if not avatar.startswith("data:image/") or "," not in avatar:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not avatar.startswith("data:image/") or "," not in a...` trong `admin_user_avatar`.
        raise HTTPException(status_code=404, detail="Tài khoản chưa có ảnh đại diện.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_user_avatar`.
    header, payload = avatar.split(",", 1)  # Thực hiện phần biểu thức/lệnh `header, payload = avatar.split(",", 1)` trong luồng xử lý này trong `admin_user_avatar`.
    mime = header[5:].split(";", 1)[0] or "image/jpeg"  # Gán giá trị `header[5:].split(";", 1)[0] or "image/jpeg"` vào biến `mime` để dùng ở các bước tiếp theo trong `admin_user_avatar`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `admin_user_avatar`.
        content = base64.b64decode(payload, validate=True)  # Gán giá trị `base64.b64decode(payload, validate=True)` vào biến `content` để dùng ở các bước tiếp theo trong `admin_user_avatar`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `admin_user_avatar`.
        raise HTTPException(status_code=500, detail="Ảnh đại diện không hợp lệ.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_user_avatar`.
    return Response(content=content, media_type=mime, headers={"Cache-Control": "private, max-age=300"})  # Trả `Response(content=content, media_type=mime, headers={"Cach...` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_user_avatar`.


@app.post("/api/admin/users/{username}/limits")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_update_user_limits(  # Khai báo hàm `admin_update_user_limits` để cập nhật trạng thái/dữ liệu hiện có; phần thân bên dưới thực hiện công việc này trong `admin_update_user_limits`.
    username: str,  # Tham số `username` nhận dữ liệu kiểu `str` từ nơi gọi hàm trong `admin_update_user_limits`.
    request: AdminUserLimits,  # Tham số `request` nhận dữ liệu kiểu `AdminUserLimits` từ nơi gọi hàm trong `admin_update_user_limits`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_update_user_limits`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_update_user_limits`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_update_user_limits`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_update_user_limits`.
    key = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `key` để dùng ở các bước tiếp theo trong `admin_update_user_limits`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_update_user_limits`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `admin_update_user_limits`.
        account = data.get("users", {}).get(key)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_update_user_limits`.
        if not isinstance(account, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(account, dict)` trong `admin_update_user_limits`.
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_update_user_limits`.
        now = datetime.now(timezone.utc)  # Gán giá trị `datetime.now(timezone.utc)` vào biến `now` để dùng ở các bước tiếp theo trong `admin_update_user_limits`.
        if request.duration_minutes is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `request.duration_minutes is not None` trong `admin_update_user_limits`.
            account["expires_at"] = None if request.duration_minutes == 0 else (  # Thực hiện phần biểu thức/lệnh `account["expires_at"] = None if request.duration_minutes == 0...` trong luồng xử lý này trong `admin_update_user_limits`.
                now + timedelta(minutes=request.duration_minutes)  # Thực hiện phần biểu thức/lệnh `now + timedelta(minutes=request.duration_minutes)` trong luồng xử lý này trong `admin_update_user_limits`.
            ).isoformat()  # Thực hiện phần biểu thức/lệnh `).isoformat()` trong luồng xử lý này trong `admin_update_user_limits`.
        if request.max_questions is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `request.max_questions is not None` trong `admin_update_user_limits`.
            account["max_questions"] = int(request.max_questions)  # Thực hiện phần biểu thức/lệnh `account["max_questions"] = int(request.max_questions)` trong luồng xử lý này trong `admin_update_user_limits`.
        if request.active is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `request.active is not None` trong `admin_update_user_limits`.
            account["active"] = bool(request.active)  # Thực hiện phần biểu thức/lệnh `account["active"] = bool(request.active)` trong luồng xử lý này trong `admin_update_user_limits`.
        _write_auth(data)  # Gọi `_write_auth` để thực hiện chức năng tương ứng trong `admin_update_user_limits`.
        # Không còn _ACTIVE_SESSIONS để "pop" thủ công nữa — nhưng không cần:
        # vì _authenticate_token() luôn đọc lại accounts.json và kiểm tra
        # active/approved ở MỌI request, tài khoản vừa bị khóa/hết hạn ở đây
        # sẽ bị từ chối truy cập ngay từ request kế tiếp, dù token cũ vẫn còn
        # hạn dùng danh nghĩa (chữ ký hợp lệ) — không hề bypass quyền.
    return {"ok": True, "user": _safe_account_view(key, account)}  # Trả `{"ok": True, "user": _safe_account_view(key, account)}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_update_user_limits`.


@app.get("/api/admin/emotions")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_emotions(  # Khai báo hàm `admin_emotions` để xử lý chức năng `admin_emotions` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_emotions`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_emotions`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_emotions`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_emotions`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_emotions`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_emotions`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `admin_emotions`.
        # Dùng chung _safe_account_view() với /api/admin/users để trạng thái
        # "online" (🟢) được tính đúng theo session Beta thật, thay vì luôn
        # thiếu field "online" như trước (khiến bảng cảm xúc luôn hiện Offline).
        users = []  # Gán giá trị `[]` vào biến `users` để dùng ở các bước tiếp theo trong `admin_emotions`.
        for username, account in sorted(data.get("users", {}).items()):  # Lặp qua `sorted(data.get("users", {}).items())`; mỗi lượt đưa phần tử vào biến `username, account` để xử lý trong `admin_emotions`.
            view = _safe_account_view(username, account)  # Gán giá trị `_safe_account_view(username, account)` vào biến `view` để dùng ở các bước tiếp theo trong `admin_emotions`.
            emotion = view.get("latest_emotion") or {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_emotions`.
            level = str(emotion.get("level", "low")).strip().lower() if isinstance(emotion, dict) else "low"  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_emotions`.
            view["urgent"] = level in {"urgent", "red", "critical", "khẩn", "khẩn cấp"}  # Thực hiện phần biểu thức/lệnh `view["urgent"] = level in {"urgent", "red", "critical", "khẩn...` trong luồng xử lý này trong `admin_emotions`.
            users.append(view)  # Thêm một phần tử vào cuối danh sách hiện tại trong `admin_emotions`.
    return {"ok": True, "dashboard": _emotion_dashboard(), "users": users}  # Trả `{"ok": True, "dashboard": _emotion_dashboard(), "users": ...` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_emotions`.


@app.get("/api/admin/research/stats")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_research_stats(  # Khai báo hàm `admin_research_stats` để tìm kiếm/lấy các tài liệu hoặc dữ liệu liên quan; phần thân bên dưới thực hiện công việc này trong `admin_research_stats`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_research_stats`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_research_stats`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_research_stats`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_research_stats`.
    result = paired_t_test(STRESS_DATASET_FILE, expected_n=80)  # Lưu kết quả xử lý vào `result` để trả về hoặc dùng ở bước tiếp theo trong `admin_research_stats`.
    # Không trả đường dẫn filesystem nội bộ cho browser.
    result.pop("dataset_path", None)  # Lấy và đồng thời loại bỏ một phần tử/khóa khỏi cấu trúc dữ liệu trong `admin_research_stats`.
    return result  # Trả `result` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_research_stats`.


@app.get("/api/admin/research/pressure-clusters")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_research_pressure_clusters(  # Khai báo hàm `admin_research_pressure_clusters` để tìm kiếm/lấy các tài liệu hoặc dữ liệu liên quan; phần thân bên dưới thực hiện công việc này trong `admin_research_pressure_clusters`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_research_pressure_clusters`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_research_pressure_clusters`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_research_pressure_clusters`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_research_pressure_clusters`.
    return pressure_clusters(STRESS_DATASET_FILE, ALERT_FILE)  # Trả `pressure_clusters(STRESS_DATASET_FILE, ALERT_FILE)` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_research_pressure_clusters`.


@app.get("/api/admin/research/export.csv")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_research_export_csv(  # Khai báo hàm `admin_research_export_csv` để tìm kiếm/lấy các tài liệu hoặc dữ liệu liên quan; phần thân bên dưới thực hiện công việc này trong `admin_research_export_csv`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_research_export_csv`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_research_export_csv`.
) -> Response:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `Response` trong `admin_research_export_csv`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_research_export_csv`.
    content = build_anonymized_csv(  # Gán giá trị `build_anonymized_csv(` vào biến `content` để dùng ở các bước tiếp theo trong `admin_research_export_csv`.
        STRESS_DATASET_FILE,  # Đưa tên/giá trị `STRESS_DATASET_FILE` vào danh sách tham số hoặc cấu trúc đang khai báo trong `admin_research_export_csv`.
        EMOTION_EVENTS_FILE,  # Đưa tên/giá trị `EMOTION_EVENTS_FILE` vào danh sách tham số hoặc cấu trúc đang khai báo trong `admin_research_export_csv`.
        ALERT_FILE,  # Đưa tên/giá trị `ALERT_FILE` vào danh sách tham số hoặc cấu trúc đang khai báo trong `admin_research_export_csv`.
        salt=os.getenv("ADMIN_RESEARCH_EXPORT_SALT", "gia-han-research-default-salt"),  # Gán giá trị `os.getenv("ADMIN_RESEARCH_EXPORT_SALT", "gia-...` vào biến `salt` để dùng ở các bước tiếp theo trong `admin_research_export_csv`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_research_export_csv`.
    filename = f"gia_han_research_dataset_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}.csv"  # Gán giá trị `f"gia_han_research_dataset_{datetime.now(time...` vào biến `filename` để dùng ở các bước tiếp theo trong `admin_research_export_csv`.
    return Response(  # Trả `Response(` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_research_export_csv`.
        content=content,  # Gán giá trị `content` vào biến `content` để dùng ở các bước tiếp theo trong `admin_research_export_csv`.
        media_type="text/csv; charset=utf-8",  # Gán giá trị `"text/csv; charset=utf-8"` vào biến `media_type` để dùng ở các bước tiếp theo trong `admin_research_export_csv`.
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},  # Gán giá trị `{"Content-Disposition": f'attachment; filenam...` vào biến `headers` để dùng ở các bước tiếp theo trong `admin_research_export_csv`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `admin_research_export_csv`.


# --------------------------------------------------------------------------
# BÁO CÁO NGHIÊN CỨU (bảng 12 cột ẩn danh cho trang Admin) — logic ở bao_cao_nghien_cuu.py.
# Phải đặt SAU require_admin và admin_research_export_csv. Cần ADMIN_RESEARCH_EXPORT_SALT trong .env.
# --------------------------------------------------------------------------
from bao_cao_nghien_cuu import tao_router_bao_cao  # Nạp thư viện/thành phần từ `bao_cao_nghien_cuu` để sử dụng chức năng có sẵn, tránh tự viết lại.

app.include_router(  # Gọi `app.include_router` để thực hiện chức năng tương ứng.
    tao_router_bao_cao(  # Gọi `tao_router_bao_cao` để thực hiện chức năng tương ứng.
        doc_hoi_thoai=lambda u: CONVERSATION_HISTORY._read(u),  # Gán giá trị `lambda u: CONVERSATION_HISTORY._read(u)` vào biến `doc_hoi_thoai` để dùng ở các bước tiếp theo.
        require_admin=require_admin,  # Gán giá trị `require_admin` vào biến `require_admin` để dùng ở các bước tiếp theo.
        read_auth=_read_auth,  # Gán giá trị `_read_auth` vào biến `read_auth` để dùng ở các bước tiếp theo.
        auth_lock=_AUTH_LOCK,  # Gán giá trị `_AUTH_LOCK` vào biến `auth_lock` để dùng ở các bước tiếp theo.
        account_memory_id=_account_memory_id,  # Gán giá trị `_account_memory_id` vào biến `account_memory_id` để dùng ở các bước tiếp theo.
        safe_account_view=_safe_account_view,  # Gán giá trị `_safe_account_view` vào biến `safe_account_view` để dùng ở các bước tiếp theo.
        is_admin_account=_is_admin_account,  # Gán giá trị `_is_admin_account` vào biến `is_admin_account` để dùng ở các bước tiếp theo.
        alert_file=ALERT_FILE,  # Gán giá trị `ALERT_FILE` vào biến `alert_file` để dùng ở các bước tiếp theo.
        stress_file=STRESS_DATASET_FILE,  # Gán giá trị `STRESS_DATASET_FILE` vào biến `stress_file` để dùng ở các bước tiếp theo.
        doc_dass=lambda u: get_dass_history(_account_memory_id(u)),  # Điểm DASS-21 của một học sinh (để lấy stress trước/sau).
        emotion_events_file=EMOTION_EVENTS_FILE,  # File sự kiện cảm xúc (chỉ nhãn, mức, thời điểm).
        ai_phan_tich=lambda he_thong, nguoi_dung: CF_ADMIN_POOL.complete_sync("analytics_agent", [{"role": "system", "content": he_thong}, {"role": "user", "content": nguoi_dung}], max_tokens=3500)["text"],  # Gọi Qwen 3.8 27B (cụm Cloudflare admin).
        ai_dang_bat=lambda: ADMIN_AI_SWITCH.enabled,  # Công tắc bật/tắt AI giám sát.
        cache_file=DATA_DIR / "research_ai_cache.json",  # Cache kết quả AI để không gọi lại thừa.
        nguon_file={"dass_history": DASS_HISTORY_FILE, "emotion_events": EMOTION_EVENTS_FILE, "alerts": ALERT_FILE, "alert_acks": ALERT_FILE.with_name("alert_acks.jsonl")},  # Để bảng báo cáo hiện tình trạng các file dữ liệu.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).
)  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


# Cụm 7 tài khoản Cloudflare Workers AI chỉ dành cho Web Admin (AI giám sát + Analytics Agent + Error Monitoring).
# Tách hẳn khỏi API_KEYS/Groq/Gemini của người dùng: chỉ đọc ADMIN_CLOUDFLARE_TOKEN_1..7 và CLOUDFLARE_ACCOUNT_ID_1..7.
def _cf_admin_research_stats() -> dict[str, Any]:  # Thống kê trước/sau cho Analytics Agent.
    result = paired_t_test(STRESS_DATASET_FILE, expected_n=80)  # Chỉ số thống kê tổng hợp, không có dữ liệu cá nhân.
    result.pop("dataset_path", None)  # Không đưa đường dẫn nội bộ cho AI.
    return result  # Trả thống kê đã làm sạch.


def _cf_hs_code(username: str) -> str:  # Mã ẩn danh HS-XXXXXXXX: DÙNG CHUNG cách tạo với bảng báo cáo nghiên cứu để hai nơi ra cùng một mã.
    from bao_cao_nghien_cuu import tao_ma_an_danh  # Hàm tạo mã của báo cáo nghiên cứu.
    return tao_ma_an_danh(username, os.getenv("ADMIN_RESEARCH_EXPORT_SALT", "") or "gia-han-research-default-salt")  # Cùng khóa bí mật ADMIN_RESEARCH_EXPORT_SALT.


def _cf_level_name(level: str) -> str:  # Đổi mức cảm xúc của hệ thống sang nhãn Low/Medium/High/Critical.
    value = str(level or "").strip().lower()  # Chuẩn hóa chữ.
    if value in {"urgent", "red", "critical", "khẩn", "khẩn cấp"}:  # Nhóm mức khẩn cấp.
        return "Critical"  # Nhãn cao nhất.
    if value in {"high", "orange", "cao", "alert", "warning"}:  # Nhóm mức cao.
        return "High"  # Nhãn cao.
    if value in {"medium", "yellow", "trung bình", "moderate"}:  # Nhóm mức vừa.
        return "Medium"  # Nhãn vừa.
    return "Low"  # Còn lại là thấp.


def _cf_admin_collect_facts() -> dict[str, Any]:  # Gom SỐ LIỆU THẬT do code đếm; AI chỉ được đọc lại, không tự tính.
    with _AUTH_LOCK:  # Khóa file tài khoản khi đọc.
        data = _read_auth()  # Đọc danh sách tài khoản.
        views = [(name, _safe_account_view(name, account)) for name, account in sorted(data.get("users", {}).items())]  # Dạng xem an toàn, không có mật khẩu.
    total = len(views)  # Tổng số tài khoản.
    approved = active = online = 0  # Bộ đếm trạng thái.
    attention: list[dict[str, Any]] = []  # Học sinh mức High/Critical (đã đổi sang mã HS-).
    alias_map: dict[str, str] = {}  # Bảng mã HS- -> tên thật, chỉ trả cho trình duyệt admin, KHÔNG gửi cho AI.
    for name, view in views:  # Duyệt từng tài khoản.
        status = view.get("status") if isinstance(view.get("status"), dict) else {}  # Trạng thái duyệt/hoạt động.
        approved += 1 if status.get("approved") is True else 0  # Chỉ đếm khi chắc chắn True.
        active += 1 if status.get("active") is True else 0  # Chỉ đếm khi chắc chắn True.
        online += 1 if view.get("online") is True else 0  # Chỉ đếm khi chắc chắn True.
        emotion = view.get("latest_emotion") or {}  # Cảm xúc mới nhất.
        raw_level = str(emotion.get("level", "low")) if isinstance(emotion, dict) else "low"  # Mức cảm xúc gốc.
        label = _cf_level_name(raw_level)  # Nhãn Low/Medium/High/Critical.
        if label in ("High", "Critical"):  # Chỉ lấy hai mức cần chú ý.
            code = _cf_hs_code(name)  # Mã ẩn danh của học sinh.
            alias_map[code] = name  # Nhớ tên thật ở phía server/trình duyệt admin.
            attention.append({"ma": code, "muc": label, "muc_goc": raw_level, "dang_online": view.get("online") is True})  # AI chỉ thấy mã HS-.
    attention.sort(key=lambda item: 0 if item["muc"] == "Critical" else 1)  # Critical lên trước High.
    with _ALERT_LOCK:  # Khóa file cảnh báo khi đọc.
        recent_alerts = _recent_alerts(ALERT_FILE)  # Cảnh báo gần đây.
        pending_count, _pending_items = _pending_alerts(ALERT_FILE, 20)  # Số cảnh báo chưa tiếp nhận.
    now = time.monotonic()  # Mốc thời gian để biết key nào đang nghỉ.
    key_rows = []  # Trạng thái từng key chính (chỉ số thứ tự, không có giá trị key).
    with _STREAM_KEY_LOCK:  # Khóa bảng nghỉ của key.
        for index, key in enumerate(API_KEYS, start=1):  # Đánh số key từ 1.
            wait = max(0.0, _STREAM_KEY_COOLDOWN_UNTIL.get(key, 0.0) - now)  # Số giây còn phải nghỉ.
            key_rows.append({"key_so": index, "trang_thai": "dang_nghi" if wait > 0 else "san_sang", "nghi_con_giay": int(wait)})  # Một dòng trạng thái.
    resting = sum(1 for row in key_rows if row["trang_thai"] == "dang_nghi")  # Đếm key đang nghỉ.
    return {  # Gói số liệu.
        "tai_khoan": {  # Nhóm tài khoản người dùng.
            "tong_so": total,  # Tổng số tài khoản.
            "da_duyet": approved,  # Số đã duyệt.
            "dang_hoat_dong": active,  # Số đang hoạt động.
            "dang_online": online,  # Số đang online.
            "ty_le_dang_online_phan_tram": round(online / total * 100, 1) if total else None,  # Tỉ lệ do code tính sẵn.
        },  # Hết nhóm tài khoản.
        "hoc_sinh_can_can_thiep": {"so_luong": len(attention), "danh_sach": attention},  # Danh sách mã HS- mức High/Critical.
        "canh_bao": {  # Nhóm cảnh báo.
            "so_canh_bao_gan_day": len(recent_alerts) if isinstance(recent_alerts, (list, tuple)) else None,  # Số cảnh báo gần đây.
            "so_chua_tiep_nhan": pending_count,  # Số chưa tiếp nhận.
        },  # Hết nhóm cảnh báo.
        "api_key_chinh": {  # Chỉ có SỐ THỨ TỰ và trạng thái, tuyệt đối không có giá trị key.
            "tong_so_key": len(API_KEYS),  # Tổng số key.
            "dang_nghi": resting,  # Số key đang nghỉ (quota/lỗi).
            "san_sang": len(API_KEYS) - resting,  # Số key sẵn sàng.
            "model_chat_chinh": MODEL_NAME,  # Tên model chat chính.
            "chi_tiet": key_rows,  # Từng key theo số thứ tự.
        },  # Hết nhóm key.
        "_alias_map": alias_map,  # Router sẽ tách phần này ra trước khi gửi cho AI.
    }  # Hết gói.


_CF_TELEMETRY_FILE = DATA_DIR / "model_telemetry.jsonl"  # Nhật ký từng lượt gọi mô hình (chỉ số liệu kỹ thuật, không có nội dung chat).
_CF_TELEMETRY_LOCK = threading.Lock()  # Khóa để nhiều lượt chat ghi cùng lúc không rối file.


def _cf_telemetry_sink(record: dict[str, Any]) -> None:  # Được dieu_hanh_ai gọi sau mỗi lượt gọi mô hình.
    line = json.dumps(record, ensure_ascii=False, default=str)  # Một bản ghi thành một dòng JSON.
    with _CF_TELEMETRY_LOCK:  # Giữ khóa khi ghi.
        try:  # Lỗi ghi file không được làm hỏng chat.
            _CF_TELEMETRY_FILE.parent.mkdir(parents=True, exist_ok=True)  # Tạo thư mục nếu thiếu.
            with _CF_TELEMETRY_FILE.open("a", encoding="utf-8") as handle:  # Mở file để thêm cuối.
                handle.write(line + "\n")  # Ghi dòng mới.
            if _CF_TELEMETRY_FILE.stat().st_size > 4_000_000:  # File quá 4 MB thì cắt bớt.
                kept = _CF_TELEMETRY_FILE.read_text(encoding="utf-8").splitlines()[-20000:]  # Giữ 20.000 dòng cuối.
                _CF_TELEMETRY_FILE.write_text("\n".join(kept) + "\n", encoding="utf-8")  # Ghi lại bản đã cắt.
        except Exception:  # Mọi lỗi ghi file.
            pass  # Bỏ qua.


DIEU_HANH.telemetry_sink = _cf_telemetry_sink  # Bắt đầu ghi nhật ký từ lượt gọi tiếp theo.


# === CF_PERSIST_BEGIN ===
# VẤN ĐỀ: Render (gói miễn phí) xóa sạch file mỗi lần deploy/khởi động lại. Tài khoản, trí nhớ, đánh giá đã được lưu lên Supabase,
# nhưng điểm DASS-21, sự kiện cảm xúc, cảnh báo và xác nhận cảnh báo thì CHƯA -> báo cáo nghiên cứu bị trống mỗi lần cập nhật code.
# GIẢI PHÁP: một luồng chạy nền (không làm chậm lúc khởi động) khôi phục 4 file này từ Supabase rồi định kỳ đẩy lên lại.
_CF_PERSIST_MAX_LINES = 3000  # Mỗi file dạng dòng chỉ giữ 3.000 dòng cuối để gói dữ liệu không quá lớn.
_CF_PERSIST_FILES = (  # (khóa trên Supabase, đường dẫn file trên server, kiểu dữ liệu)
    ("dass_history", DASS_HISTORY_FILE, "json"),  # Điểm DASS-21 (một khối JSON có "users").
    ("emotion_events", EMOTION_EVENTS_FILE, "jsonl"),  # Sự kiện cảm xúc (mỗi dòng một JSON).
    ("alerts", ALERT_FILE, "jsonl"),  # Cảnh báo an toàn.
    ("alert_acks", ALERT_FILE.with_name("alert_acks.jsonl"), "jsonl"),  # Xác nhận "Đã tiếp nhận" (để đo thời gian tiếp cận).
)  # Hết danh sách file.


def _cf_read_local(path: Path, kind: str):  # Đọc file trên server: JSON -> dict, JSONL -> danh sách dòng.
    try:  # File chưa có hoặc hỏng thì coi như rỗng.
        text = path.read_text(encoding="utf-8")  # Đọc nội dung.
    except Exception:  # Không đọc được.
        return {} if kind == "json" else []  # Rỗng.
    if kind == "json":  # Kiểu một khối JSON.
        try:  # Thử đọc JSON.
            data = json.loads(text)  # Đọc.
        except Exception:  # JSON hỏng.
            return {}  # Coi như rỗng.
        return data if isinstance(data, dict) else {}  # Chỉ nhận dict.
    return [line for line in text.splitlines() if line.strip()]  # Kiểu dòng: bỏ dòng trống.


def _cf_write_local(path: Path, kind: str, data) -> None:  # Ghi file trên server (ghi file tạm rồi đổi tên cho an toàn).
    path.parent.mkdir(parents=True, exist_ok=True)  # Tạo thư mục nếu thiếu.
    temp = path.with_suffix(path.suffix + ".restore.tmp")  # File tạm.
    temp.write_text(json.dumps(data, ensure_ascii=False) if kind == "json" else "\n".join(data) + "\n", encoding="utf-8")  # Ghi nội dung.
    temp.replace(path)  # Thay file cũ.


def _cf_payload(kind: str, data) -> dict:  # Đóng gói dữ liệu để đẩy lên Supabase.
    return data if kind == "json" else {"lines": data[-_CF_PERSIST_MAX_LINES:]}  # Kiểu dòng thì bọc trong {"lines": [...]}.


def _cf_merge(kind: str, cloud: dict, local):  # Gộp dữ liệu trên mây với dữ liệu mới trên server, KHÔNG làm mất bên nào.
    if kind == "json":  # Điểm DASS-21.
        users = {k: list(v) for k, v in (cloud.get("users") or {}).items()}  # Bản trên mây.
        for key, entries in ((local or {}).get("users") or {}).items():  # Dữ liệu mới trên server.
            have = users.setdefault(key, [])  # Danh sách lần đo của người đó.
            seen = {json.dumps(e, sort_keys=True, ensure_ascii=False) for e in have}  # Những lần đo đã có.
            have.extend(e for e in entries if json.dumps(e, sort_keys=True, ensure_ascii=False) not in seen)  # Thêm lần đo mới.
        merged = dict(cloud); merged.update({k: v for k, v in (local or {}).items() if k != "users" and k not in merged})  # Giữ các trường khác.
        merged["users"] = users  # Gắn lại danh sách người dùng.
        return merged  # Trả bản gộp.
    old = list(cloud.get("lines") or [])  # Các dòng trên mây (cũ).
    seen_lines = set(old)  # Để bỏ dòng trùng.
    return old + [line for line in (local or []) if line not in seen_lines]  # Dòng cũ trước, dòng mới trên server sau.


def _cf_persist_worker() -> None:  # Luồng nền: khôi phục khi khởi động rồi đẩy lên Supabase mỗi 60 giây khi có thay đổi.
    if not cloud_sync.is_enabled():  # Chưa cấu hình Supabase.
        return  # Không có gì để làm.
    ready: dict[str, bool] = {}  # File nào đã biết chắc trạng thái trên mây (mới được phép đẩy lên).
    pushed: dict[str, tuple] = {}  # Dấu hiệu (giờ sửa, kích thước) lần đẩy gần nhất.
    while True:  # Chạy mãi.
        for key, path, kind in _CF_PERSIST_FILES:  # Từng file.
            try:  # Lỗi một file không làm dừng các file khác.
                if not ready.get(key):  # Chưa khôi phục xong file này.
                    cloud, status = cloud_sync.pull_json_with_status(key)  # Hỏi Supabase: có dữ liệu cũ không?
                    if status == "ok" and isinstance(cloud, dict) and cloud:  # Có dữ liệu cũ.
                        merged = _cf_merge(kind, cloud, _cf_read_local(path, kind))  # Gộp với dữ liệu mới.
                        _cf_write_local(path, kind, merged)  # Ghi lại file trên server.
                        logger.info("[PERSIST][RESTORE] key=%s", key)  # Ghi log (không có nội dung).
                    ready[key] = status in ("ok", "missing")  # Chỉ đẩy khi chắc chắn không ghi đè nhầm dữ liệu trên mây.
                    if not ready[key]:  # Lỗi mạng hoặc lỗi khác.
                        continue  # Thử lại ở vòng sau.
                stat = path.stat() if path.exists() else None  # Thông tin file.
                sig = (stat.st_mtime_ns, stat.st_size) if stat else None  # Dấu hiệu thay đổi.
                if sig is None or sig == pushed.get(key):  # Không có file hoặc không đổi.
                    continue  # Bỏ qua.
                data = _cf_read_local(path, kind)  # Đọc dữ liệu hiện tại.
                if not data:  # Rỗng thì KHÔNG đẩy (tránh xóa dữ liệu trên mây).
                    continue  # Bỏ qua.
                if cloud_sync.push_json(key, _cf_payload(kind, data)) is not False:  # Đẩy lên Supabase.
                    pushed[key] = sig  # Ghi nhớ đã đẩy.
            except Exception:  # Mọi lỗi.
                logger.warning("[PERSIST][FAILED] key=%s details_redacted", key)  # Ghi log không có nội dung.
        time.sleep(60)  # Nghỉ 60 giây rồi kiểm tra lại.


threading.Thread(target=_cf_persist_worker, name="cf-persist", daemon=True).start()  # Chạy nền, không chặn lúc khởi động.
# === CF_PERSIST_END ===


app.include_router(  # Gắn router AI giám sát vào ứng dụng.
    create_cloudflare_admin_router(  # Dựng router với các hàm đọc dữ liệu của dự án.
        require_admin=require_admin,  # Dùng đúng cơ chế đăng nhập admin hiện có.
        read_dass_history=_read_dass_history,  # Đọc lịch sử DASS-21.
        collect_facts=_cf_admin_collect_facts,  # Gom số liệu thật.
        research_stats=_cf_admin_research_stats,  # Thống kê nghiên cứu.
        switch_file=DATA_DIR / "admin_ai_switch.json",  # Nơi lưu công tắc bật/tắt.
        telemetry_file=_CF_TELEMETRY_FILE,  # Nhật ký hiệu suất từng mô hình.
        alert_file=ALERT_FILE,  # File cảnh báo để đo thời gian tiếp cận.
        user_code=_cf_hs_code,  # Đổi tên tài khoản sang mã HS-.
    )  # Hết tham số.
)  # Hết gắn router.


@app.get("/api/admin/alerts")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_alerts(  # Khai báo hàm `admin_alerts` để xử lý chức năng `admin_alerts` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_alerts`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_alerts`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_alerts`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_alerts`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_alerts`.
    with _ALERT_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_alerts`.
        alerts = _recent_alerts(ALERT_FILE)  # Chỉ đọc đuôi file + cache, không nạp cả file vào RAM.
    return {"ok": True, "alerts": alerts}  # Trả `{"ok": True, "alerts": alerts}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_alerts`.


@app.get("/api/admin/alerts/pending")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_alerts_pending(  # Khai báo hàm `admin_alerts_pending` để xử lý chức năng `admin_alerts_pending` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_alerts_pending`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_alerts_pending`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_alerts_pending`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_alerts_pending`.
    """Endpoint nhẹ cho còi/viền đỏ: chỉ cảnh báo khẩn chưa tiếp nhận (tối đa 20 cái mới nhất)."""
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_alerts_pending`.
    with _ALERT_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_alerts_pending`.
        count, items = _pending_alerts(ALERT_FILE, 20)  # Thực hiện phần biểu thức/lệnh `count, items = _pending_alerts(ALERT_FILE, 20)` trong luồng xử lý này trong `admin_alerts_pending`.
    return {"ok": True, "count": count, "alerts": items}  # Trả `{"ok": True, "count": count, "alerts": items}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_alerts_pending`.


@app.post("/api/admin/alerts/ack")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def admin_alerts_ack(  # Khai báo hàm `admin_alerts_ack` để xử lý chức năng `admin_alerts_ack` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_alerts_ack`.
    http_request: Request,  # Tham số `http_request` nhận dữ liệu kiểu `Request` từ nơi gọi hàm trong `admin_alerts_ack`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_alerts_ack`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `admin_alerts_ack`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `admin_alerts_ack`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `admin_alerts_ack`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `admin_alerts_ack`.
        body = await http_request.json()  # Gán giá trị `await http_request.json()` vào biến `body` để dùng ở các bước tiếp theo trong `admin_alerts_ack`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `admin_alerts_ack`.
        body = {}  # Gán giá trị `{}` vào biến `body` để dùng ở các bước tiếp theo trong `admin_alerts_ack`.
    if not isinstance(body, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(body, dict)` trong `admin_alerts_ack`.
        body = {}  # Gán giá trị `{}` vào biến `body` để dùng ở các bước tiếp theo trong `admin_alerts_ack`.
    keys = body.get("keys") if isinstance(body.get("keys"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_alerts_ack`.
    ack_all = bool(body.get("all"))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `admin_alerts_ack`.
    if not keys and not ack_all:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not keys and not ack_all` trong `admin_alerts_ack`.
        raise HTTPException(status_code=400, detail="Thiếu keys hoặc all=true.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `admin_alerts_ack`.
    with _ALERT_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `admin_alerts_ack`.
        count = _ack_alerts(ALERT_FILE, [str(k) for k in keys[:500]], ack_all=ack_all)  # Gán giá trị `_ack_alerts(ALERT_FILE, [str(k) for k in keys...` vào biến `count` để dùng ở các bước tiếp theo trong `admin_alerts_ack`.
    return {"ok": True, "acknowledged": count}  # Trả `{"ok": True, "acknowledged": count}` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_alerts_ack`.


@app.get("/admin", response_class=HTMLResponse)  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def admin_page() -> str:  # Khai báo hàm `admin_page` để xử lý chức năng `admin_page` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `admin_page`.
    return _admin_page()  # Trả `_admin_page()` về cho nơi gọi hàm làm kết quả đầu ra trong `admin_page`.


@app.get("/api/profile")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def get_profile(http_request: Request) -> dict[str, Any]:  # Khai báo hàm `get_profile` để lấy/đọc dữ liệu cần thiết; phần thân bên dưới thực hiện công việc này trong `get_profile`.
    username, account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, account = _require_account(http_request, consume_qu...` trong luồng xử lý này trong `get_profile`.
    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `get_profile`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `get_profile`.
        "profile": {  # Thiết lập trường `profile` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `get_profile`.
            "username": username,  # Thiết lập trường `username` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `get_profile`.
            "display_name": str(account.get("display_name") or username)[:60],  # Thiết lập trường `display_name` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `get_profile`.
            "avatar_data_url": account.get("avatar_data_url"),  # Thiết lập trường `avatar_data_url` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `get_profile`.
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `get_profile`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `get_profile`.


@app.post("/api/profile")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def update_profile(request: ProfileUpdateRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `update_profile` để cập nhật trạng thái/dữ liệu hiện có; phần thân bên dưới thực hiện công việc này trong `update_profile`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `update_profile`.
    display_name = re.sub(r"\s+", " ", request.display_name.strip())[:60] or username  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `display_name` trong `update_profile`.
    avatar = request.avatar_data_url  # Gán giá trị `request.avatar_data_url` vào biến `avatar` để dùng ở các bước tiếp theo trong `update_profile`.
    if avatar is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `avatar is not None` trong `update_profile`.
        avatar = avatar.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `avatar` trong `update_profile`.
        if avatar and not avatar.startswith("data:image/"):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `avatar and not avatar.startswith("data:image/")` trong `update_profile`.
            raise HTTPException(status_code=422, detail="Ảnh đại diện phải là dữ liệu ảnh hợp lệ.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `update_profile`.
        if len(avatar) > 750_000:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `len(avatar) > 750_000` trong `update_profile`.
            raise HTTPException(status_code=413, detail="Ảnh đại diện hơi lớn. Hãy chọn ảnh nhỏ hơn.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `update_profile`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `update_profile`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `update_profile`.
        account = data.get("users", {}).get(username)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `update_profile`.
        if not isinstance(account, dict):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(account, dict)` trong `update_profile`.
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `update_profile`.
        account["display_name"] = display_name  # Thực hiện phần biểu thức/lệnh `account["display_name"] = display_name` trong luồng xử lý này trong `update_profile`.
        account["avatar_data_url"] = avatar or None  # Thực hiện phần biểu thức/lệnh `account["avatar_data_url"] = avatar or None` trong luồng xử lý này trong `update_profile`.
        _write_auth(data)  # Gọi `_write_auth` để thực hiện chức năng tương ứng trong `update_profile`.
    return {"ok": True, "profile": {"username": username, "display_name": display_name, "avatar_data_url": avatar or None}}  # Trả `{"ok": True, "profile": {"username": username, "display_n...` về cho nơi gọi hàm làm kết quả đầu ra trong `update_profile`.


class _AccountConversationHistory:  # Khai báo lớp `_AccountConversationHistory` để gom các trường dữ liệu và phương thức liên quan trong `_AccountConversationHistory`.
    """Conversation documents keyed in han_kv_store by authenticated account."""

    def __init__(self) -> None:  # Khai báo hàm `__init__` để xử lý chức năng `__init__` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `__init__`.
        self._lock = threading.RLock()  # Gán giá trị `threading.RLock()` vào biến `self._lock` để dùng ở các bước tiếp theo trong `__init__`.
        self._cache: dict[str, list[dict[str, Any]]] = {}  # Khai báo trường/khóa `self._cache` và giá trị hoặc kiểu dữ liệu đi kèm trong `__init__`.

    @staticmethod  # Đánh dấu phương thức không cần nhận `self` hay `cls` trong `_AccountConversationHistory`.
    def _user_key(username: str) -> str:  # Khai báo hàm `_user_key` để xử lý chức năng `_user_key` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_user_key`.
        return _account_memory_id(username)  # Trả `_account_memory_id(username)` về cho nơi gọi hàm làm kết quả đầu ra trong `_user_key`.

    @staticmethod  # Đánh dấu phương thức không cần nhận `self` hay `cls` trong `_AccountConversationHistory`.
    def _local_path(user_key: str) -> Path:  # Khai báo hàm `_local_path` để xử lý chức năng `_local_path` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_local_path`.
        digest = hashlib.sha256(user_key.encode("utf-8")).hexdigest()  # Gán giá trị `hashlib.sha256(user_key.encode("utf-8")).hexd...` vào biến `digest` để dùng ở các bước tiếp theo trong `_local_path`.
        path = DATA_DIR / "conversation_accounts" / f"{digest}.json"  # Gán giá trị `DATA_DIR / "conversation_accounts" / f"{diges...` vào biến `path` để dùng ở các bước tiếp theo trong `_local_path`.
        path.parent.mkdir(parents=True, exist_ok=True)  # Gọi `path.parent.mkdir` để thực hiện chức năng tương ứng trong `_local_path`.
        return path  # Trả `path` về cho nơi gọi hàm làm kết quả đầu ra trong `_local_path`.

    def _read(self, username: str) -> list[dict[str, Any]]:  # Khai báo hàm `_read` để xử lý chức năng `_read` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `_read`.
        username = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `username` để dùng ở các bước tiếp theo trong `_read`.
        user_key = self._user_key(username)  # Gán giá trị `self._user_key(username)` vào biến `user_key` để dùng ở các bước tiếp theo trong `_read`.
        with self._lock:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `_read`.
            if user_key in self._cache:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `user_key in self._cache` trong `_read`.
                return self._cache[user_key]  # Trả `self._cache[user_key]` về cho nơi gọi hàm làm kết quả đầu ra trong `_read`.
            rows: list[dict[str, Any]] = []  # Khai báo trường/khóa `rows` và giá trị hoặc kiểu dữ liệu đi kèm trong `_read`.
            cloud_document = None  # Gán giá trị `None` vào biến `cloud_document` để dùng ở các bước tiếp theo trong `_read`.
            try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_read`.
                cloud_document = cloud_sync.pull_user_json(user_key, "conversation_history")  # Gán giá trị `cloud_sync.pull_user_json(user_key, "conversa...` vào biến `cloud_document` để dùng ở các bước tiếp theo trong `_read`.
            except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_read`.
                logger.warning("[CONVERSATION][CLOUD_READ_FAILED]", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_read`.
            local_document = None  # Gán giá trị `None` vào biến `local_document` để dùng ở các bước tiếp theo trong `_read`.
            try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_read`.
                path = self._local_path(user_key)  # Gán giá trị `self._local_path(user_key)` vào biến `path` để dùng ở các bước tiếp theo trong `_read`.
                local_document = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None  # Đọc chuỗi JSON và chuyển thành dữ liệu Python, lưu vào `local_document` trong `_read`.
            except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_read`.
                pass  # Giữ khối lệnh rỗng làm chỗ dự phòng; hiện tại không thực hiện thao tác nào trong `_read`.
            cloud_valid = isinstance(cloud_document, dict) and isinstance(cloud_document.get("conversations"), list)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_read`.
            local_valid = isinstance(local_document, dict) and isinstance(local_document.get("conversations"), list)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_read`.
            if local_valid and (not cloud_valid or int(local_document.get("updatedAt", 0) or 0) > int(cloud_document.get("updatedAt", 0) or 0)):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `local_valid and (not cloud_valid or int(local_docume...` trong `_read`.
                rows = [x for x in local_document["conversations"] if isinstance(x, dict)]  # Gán giá trị `[x for x in local_document["conversations"] i...` vào biến `rows` để dùng ở các bước tiếp theo trong `_read`.
                self._write(user_key, rows)  # Gọi `self._write` để thực hiện chức năng tương ứng trong `_read`.
            elif cloud_valid:  # Kiểm tra nhánh điều kiện tiếp theo (`cloud_valid`) nếu các nhánh trước không đúng trong `_read`.
                rows = [x for x in cloud_document["conversations"] if isinstance(x, dict)]  # Gán giá trị `[x for x in cloud_document["conversations"] i...` vào biến `rows` để dùng ở các bước tiếp theo trong `_read`.
            if not cloud_valid and not local_valid:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not cloud_valid and not local_valid` trong `_read`.
                # One-time-compatible migration from the previous username-bucket store.
                try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_read`.
                    for summary in _LEGACY_CONVERSATION_HISTORY.list(username):  # Lặp qua `_LEGACY_CONVERSATION_HISTORY.list(usern...`; mỗi lượt đưa phần tử vào biến `summary` để xử lý trong `_read`.
                        legacy = _LEGACY_CONVERSATION_HISTORY.get(username, str(summary.get("id") or ""))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `_read`.
                        if legacy:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `legacy` trong `_read`.
                            rows.append(legacy)  # Thêm một phần tử vào cuối danh sách hiện tại trong `_read`.
                except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_read`.
                    logger.warning("[CONVERSATION][LEGACY_READ_FAILED]", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_read`.
            rows.sort(key=lambda x: str(x.get("updated_at") or x.get("created_at") or ""), reverse=True)  # Gọi `rows.sort` để thực hiện chức năng tương ứng trong `_read`.
            self._cache[user_key] = rows  # Thực hiện phần biểu thức/lệnh `self._cache[user_key] = rows` trong luồng xử lý này trong `_read`.
            if rows:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `rows` trong `_read`.
                self._write(user_key, rows)  # Gọi `self._write` để thực hiện chức năng tương ứng trong `_read`.
            return rows  # Trả `rows` về cho nơi gọi hàm làm kết quả đầu ra trong `_read`.

    def _write(self, user_key: str, rows: list[dict[str, Any]]) -> None:  # Khai báo hàm `_write` để ghi/lưu dữ liệu hoặc kết quả; phần thân bên dưới thực hiện công việc này trong `_write`.
        snapshot = json.loads(json.dumps(rows, ensure_ascii=False))  # Đọc chuỗi JSON và chuyển thành dữ liệu Python, lưu vào `snapshot` trong `_write`.
        payload = {"version": 1, "updatedAt": int(time.time() * 1000), "conversations": snapshot}  # Gán giá trị `{"version": 1, "updatedAt": int(time.time() *...` vào biến `payload` để dùng ở các bước tiếp theo trong `_write`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `_write`.
            path = self._local_path(user_key)  # Gán giá trị `self._local_path(user_key)` vào biến `path` để dùng ở các bước tiếp theo trong `_write`.
            temp = path.with_suffix(".tmp")  # Gán giá trị `path.with_suffix(".tmp")` vào biến `temp` để dùng ở các bước tiếp theo trong `_write`.
            temp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")  # Gọi `temp.write_text` để thực hiện chức năng tương ứng trong `_write`.
            temp.replace(path)  # Gọi `temp.replace` để thực hiện chức năng tương ứng trong `_write`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `_write`.
            logger.warning("[CONVERSATION][LOCAL_WRITE_FAILED]", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_write`.
        if cloud_sync.is_enabled() and not cloud_sync.push_user_json(user_key, "conversation_history", payload):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `cloud_sync.is_enabled() and not cloud_sync.push_user...` trong `_write`.
            logger.error("[CONVERSATION][CLOUD_WRITE_FAILED]")  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `_write`.
            raise RuntimeError("Không lưu được lịch sử cuộc trò chuyện lên Supabase.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `_write`.

    def create(self, username: str, title: str = "Cuộc trò chuyện mới",  # Khai báo hàm `create` để tạo cấu trúc hoặc kết quả phục vụ bước tiếp theo; phần thân bên dưới thực hiện công việc này trong `create`.
               title_ciphertext: str | None = None) -> dict[str, Any]:  # Tham số `title_ciphertext` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `None) -> dict[str, Any]:` trong `create`.
        username = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `username` để dùng ở các bước tiếp theo trong `create`.
        user_key = self._user_key(username)  # Gán giá trị `self._user_key(username)` vào biến `user_key` để dùng ở các bước tiếp theo trong `create`.
        item = {  # Gán giá trị `{` vào biến `item` để dùng ở các bước tiếp theo trong `create`.
            "id": str(uuid.uuid4()),  # Thiết lập trường `id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `create`.
            "title": str(title or "Cuộc trò chuyện mới").strip()[:120],  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `create`.
            "created_at": datetime.now(timezone.utc).isoformat(),  # Thiết lập trường `created_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `create`.
            "updated_at": datetime.now(timezone.utc).isoformat(),  # Thiết lập trường `updated_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `create`.
            "messages": [],  # Thiết lập trường `messages` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `create`.
        }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `create`.
        if title_ciphertext:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `title_ciphertext` trong `create`.
            item["title"] = "Cuộc trò chuyện mới"  # tiêu đề thật chỉ tồn tại ở dạng bản mã
            item["title_ct"] = title_ciphertext  # Thực hiện phần biểu thức/lệnh `item["title_ct"] = title_ciphertext` trong luồng xử lý này trong `create`.
        with self._lock:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `create`.
            rows = self._read(username)  # Gán giá trị `self._read(username)` vào biến `rows` để dùng ở các bước tiếp theo trong `create`.
            rows.insert(0, item)  # Gọi `rows.insert` để thực hiện chức năng tương ứng trong `create`.
            del rows[100:]  # Xóa tham chiếu/khóa được chỉ định khỏi phạm vi hoặc cấu trúc dữ liệu trong `create`.
            self._write(user_key, rows)  # Gọi `self._write` để thực hiện chức năng tương ứng trong `create`.
            return json.loads(json.dumps(item, ensure_ascii=False))  # Trả `json.loads(json.dumps(item, ensure_ascii=False))` về cho nơi gọi hàm làm kết quả đầu ra trong `create`.

    def list(self, username: str) -> list[dict[str, Any]]:  # Khai báo hàm `list` để xử lý chức năng `list` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `list`.
        rows = self._read(username)  # Gán giá trị `self._read(username)` vào biến `rows` để dùng ở các bước tiếp theo trong `list`.
        result = []  # Lưu kết quả xử lý vào `result` để trả về hoặc dùng ở bước tiếp theo trong `list`.
        for item in rows:  # Lặp qua `rows`; mỗi lượt đưa phần tử vào biến `item` để xử lý trong `list`.
            messages = item.get("messages") if isinstance(item.get("messages"), list) else []  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `list`.
            last = messages[-1] if messages else {}  # Gán giá trị `messages[-1] if messages else {}` vào biến `last` để dùng ở các bước tiếp theo trong `list`.
            result.append({  # Thêm một phần tử vào cuối danh sách hiện tại trong `list`.
                "id": item.get("id"),  # Thiết lập trường `id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `list`.
                "title": item.get("title") or "Cuộc trò chuyện",  # Thiết lập trường `title` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `list`.
                "title_ct": item.get("title_ct"),  # Thiết lập trường `title_ct` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `list`.
                "created_at": item.get("created_at"),  # Thiết lập trường `created_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `list`.
                "updated_at": item.get("updated_at") or item.get("created_at"),  # Thiết lập trường `updated_at` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `list`.
                "message_count": len(messages),  # Thiết lập trường `message_count` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `list`.
                "summary": str(last.get("text") or "")[:160],  # Thiết lập trường `summary` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `list`.
            })  # Thực hiện phần biểu thức/lệnh `})` trong luồng xử lý này trong `list`.
        return result  # Trả `result` về cho nơi gọi hàm làm kết quả đầu ra trong `list`.

    def get(self, username: str, conversation_id: str) -> dict[str, Any] | None:  # Khai báo hàm `get` để xử lý chức năng `get` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `get`.
        for item in self._read(username):  # Lặp qua `self._read(username)`; mỗi lượt đưa phần tử vào biến `item` để xử lý trong `get`.
            if str(item.get("id")) == str(conversation_id):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `str(item.get("id")) == str(conversation_id)` trong `get`.
                return json.loads(json.dumps(item, ensure_ascii=False))  # Trả `json.loads(json.dumps(item, ensure_ascii=False))` về cho nơi gọi hàm làm kết quả đầu ra trong `get`.
        return None  # Trả `None`, nghĩa là không có giá trị kết quả cụ thể trong `get`.

    def delete(self, username: str, conversation_id: str) -> bool:  # Khai báo hàm `delete` để xóa dữ liệu hoặc trạng thái được chỉ định; phần thân bên dưới thực hiện công việc này trong `delete`.
        user_key = self._user_key(_normalize_username(username))  # Gán giá trị `self._user_key(_normalize_username(username))` vào biến `user_key` để dùng ở các bước tiếp theo trong `delete`.
        with self._lock:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `delete`.
            rows = self._read(username)  # Gán giá trị `self._read(username)` vào biến `rows` để dùng ở các bước tiếp theo trong `delete`.
            kept = [x for x in rows if str(x.get("id")) != str(conversation_id)]  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `delete`.
            if len(kept) == len(rows):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `len(kept) == len(rows)` trong `delete`.
                return False  # Trả kết quả sai để báo thao tác/điều kiện chưa đạt trong `delete`.
            self._cache[user_key] = kept  # Thực hiện phần biểu thức/lệnh `self._cache[user_key] = kept` trong luồng xử lý này trong `delete`.
            self._write(user_key, kept)  # Gọi `self._write` để thực hiện chức năng tương ứng trong `delete`.
            return True  # Trả kết quả đúng để báo thao tác/điều kiện đã đạt trong `delete`.

    def append_message(self, username: str, conversation_id: str, role: str,  # Khai báo hàm `append_message` để xử lý chức năng `append_message` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `append_message`.
                       text: str | None = None, ciphertext: str | None = None) -> dict[str, Any]:  # Tham số `text` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `None, ciphertext: str | None = N...` trong `append_message`.
        username = _normalize_username(username)  # Gán giá trị `_normalize_username(username)` vào biến `username` để dùng ở các bước tiếp theo trong `append_message`.
        user_key = self._user_key(username)  # Gán giá trị `self._user_key(username)` vào biến `user_key` để dùng ở các bước tiếp theo trong `append_message`.
        clean = str(text or "").strip()[:12_000]  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `clean` trong `append_message`.
        sealed = str(ciphertext or "").strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `sealed` trong `append_message`.
        if sealed and not sealed.startswith(_ZK_PREFIX):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `sealed and not sealed.startswith(_ZK_PREFIX)` trong `append_message`.
            raise ValueError("Ciphertext must use the zk1 format")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `append_message`.
        if not clean and not sealed:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not clean and not sealed` trong `append_message`.
            raise ValueError("Message cannot be empty")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `append_message`.
        role = "user" if role == "user" else "assistant"  # Gán giá trị `"user" if role == "user" else "assistant"` vào biến `role` để dùng ở các bước tiếp theo trong `append_message`.
        now = datetime.now(timezone.utc).isoformat()  # Gán giá trị `datetime.now(timezone.utc).isoformat()` vào biến `now` để dùng ở các bước tiếp theo trong `append_message`.
        with self._lock:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `append_message`.
            rows = self._read(username)  # Gán giá trị `self._read(username)` vào biến `rows` để dùng ở các bước tiếp theo trong `append_message`.
            target = next((x for x in rows if str(x.get("id")) == str(conversation_id)), None)  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `append_message`.
            if target is None:  # Kiểm tra giá trị có bị thiếu/none hay không; điều kiện là `target is None` trong `append_message`.
                raise KeyError("conversation_not_found")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `append_message`.
            messages = target.setdefault("messages", [])  # Gán giá trị `target.setdefault("messages", [])` vào biến `messages` để dùng ở các bước tiếp theo trong `append_message`.
            if sealed:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `sealed` trong `append_message`.
                # Chỉ giữ bản mã: tuyệt đối không lưu plaintext dù client có gửi kèm.
                messages.append({"id": str(uuid.uuid4()), "role": role, "ct": sealed, "time": now})  # Thêm một phần tử vào cuối danh sách hiện tại trong `append_message`.
            else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `append_message`.
                messages.append({"id": str(uuid.uuid4()), "role": role, "text": clean, "time": now})  # Thêm một phần tử vào cuối danh sách hiện tại trong `append_message`.
            if len(messages) > 2000:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `len(messages) > 2000` trong `append_message`.
                del messages[:-2000]  # Xóa tham chiếu/khóa được chỉ định khỏi phạm vi hoặc cấu trúc dữ liệu trong `append_message`.
            if not sealed and role == "user" and (not target.get("title") or target.get("title") == "Cuộc trò chuyện mới"):  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not sealed and role == "user" and (not target.get("t...` trong `append_message`.
                target["title"] = clean[:80]  # Thực hiện phần biểu thức/lệnh `target["title"] = clean[:80]` trong luồng xử lý này trong `append_message`.
            target["updated_at"] = now  # Thực hiện phần biểu thức/lệnh `target["updated_at"] = now` trong luồng xử lý này trong `append_message`.
            rows.sort(key=lambda x: str(x.get("updated_at") or ""), reverse=True)  # Gọi `rows.sort` để thực hiện chức năng tương ứng trong `append_message`.
            self._write(user_key, rows)  # Gọi `self._write` để thực hiện chức năng tương ứng trong `append_message`.
            return {"ok": True, "conversation_id": conversation_id, "updated_at": now}  # Trả `{"ok": True, "conversation_id": conversation_id, "updated...` về cho nơi gọi hàm làm kết quả đầu ra trong `append_message`.


# New writes use a per-account KV key; the former store remains available above
# only as a one-time migration source for existing conversations.
CONVERSATION_HISTORY = _AccountConversationHistory()  # Gán giá trị `_AccountConversationHistory()` vào biến `CONVERSATION_HISTORY` để dùng ở các bước tiếp theo.