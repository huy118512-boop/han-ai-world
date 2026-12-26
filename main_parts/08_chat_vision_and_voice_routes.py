# =============================================================================
# 08_CHAT_VISION_AND_VOICE_ROUTES.PY — GIẢI THÍCH LUỒNG HOẠT ĐỘNG
#
# Vai trò của file:
#   Đây là lớp API nhận request từ giao diện, kiểm tra tài khoản rồi điều phối
#   sang các bộ xử lý chat, ảnh, âm thanh và một số tính năng liên quan.
#   Các engine RAG, Safety, Persona, Learning, Groq/Gemini và Voice được gọi
#   từ đây; phần triển khai sâu của từng engine nằm ở module riêng.
#
# SƠ ĐỒ TỔNG QUAN
#
#   Trình duyệt / ứng dụng
#          |
#          v
#   FastAPI nhận endpoint + kiểm tra dữ liệu / tài khoản
#          |
#          +-------------------------------+
#          |               |               |
#          v               v               v
#      /api/chat      /api/chat/stream   /api/vision
#          |               |               |
#          |          Queue + SSE           |
#          |               |               |
#          +-------+-------+               |
#                  |                       |
#                  v                       v
#           Persona + Memory         Giải mã ảnh
#           Learning + Safety        + kiểm tra an toàn
#                  |                 + chọn model vision
#          +-------+--------+               |
#          |                |               v
#          v                v          Sinh câu trả lời
#      Self-RAG          Legacy              |
#      (nếu bật)       (pipeline cũ)          |
#          |                |                |
#          +-------+--------+----------------+
#                  |
#                  v
#       Hậu kiểm / định dạng / lưu lịch sử
#                  |
#                  v
#          ChatResponse trả về UI
#
#   Âm thanh:
#     /api/stt  : audio base64 -> bytes -> Groq STT -> văn bản transcript
#     /api/tts  : văn bản -> làm sạch + cảm xúc -> VoiceEngine -> audio MP3
#
#   Tính năng khác:
#     /api/relationship/analyze -> kiểm tra quyền + phân tích ảnh quan hệ
#     /api/simulation            -> kiểm tra quyền + chạy bài tập mô phỏng
#
# LƯU Ý ĐỌC CODE:
#   - Các dòng chú thích bắt đầu bằng # chỉ giải thích, không được thực thi.
#   - File này là tầng điều phối API; một số biến/hàm được import hoặc khởi tạo
#     ở module khác nên cần xem cùng các module đó để hiểu toàn hệ thống.
#   - Sơ đồ mô tả các nhánh chính. Nhánh thực tế phụ thuộc cờ cấu hình, loại
#     request, kết quả Safety, khả năng provider và tham số streaming.
# =============================================================================

# -----------------------------------------------------------------------------
# ENDPOINT 1 — CHAT THƯỜNG (/api/chat)
# Nhận một câu hỏi và trả về một ChatResponse dạng JSON sau khi xử lý xong.
# -----------------------------------------------------------------------------
@app.post("/api/chat", response_model=ChatResponse)  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
@DIEU_HANH.theo_doi_chat  # Mỗi lượt có metadata riêng; auth/lưu/SOS vẫn do thân hàm gốc xử lý.
async def chat(  # Khai báo hàm `chat` để xử lý chức năng `chat` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `chat`.
    request: ChatRequest,  # Tham số `request` nhận dữ liệu kiểu `ChatRequest` từ nơi gọi hàm trong `chat`.
    http_request: Request,  # Tham số `http_request` nhận dữ liệu kiểu `Request` từ nơi gọi hàm trong `chat`.
    _stream_callback: Callable[[str], Awaitable[None]] | None = None,  # Tiếp tục khai báo chữ ký hàm và các tham số đầu vào trong `chat`.
    _stream_meta_callback: Callable[[dict[str, Any]], Awaitable[None]] | None = None,  # Tiếp tục khai báo chữ ký hàm và các tham số đầu vào trong `chat`.
    _force_legacy: bool = False,  # Tham số `_force_legacy` nhận dữ liệu kiểu `bool` từ nơi gọi hàm; mặc định là `False` trong `chat`.
    _skip_learning: bool = False,  # Tham số `_skip_learning` nhận dữ liệu kiểu `bool` từ nơi gọi hàm; mặc định là `False` trong `chat`.
    _stream_fast_lane: bool = False,  # Tham số `_stream_fast_lane` nhận dữ liệu kiểu `bool` từ nơi gọi hàm; mặc định là `False` trong `chat`.
) -> ChatResponse:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `ChatResponse` trong `chat`.
    # Bắt đầu đồng hồ/ngân sách cho cả lượt chat để các lần gọi model không
    # kéo dài vô hạn; request_id dùng để ghép log và metadata của đúng lượt.
    begin_request_budget(max_calls=12, seconds=CHAT_TURN_BUDGET_SECONDS)  # Chính sách 1 key Groq: ngân sách cố định 12 call (các node điều phối + retry), không tăng theo số key; deadline chat vẫn chặn tổng thời gian.
    request_started = time.perf_counter()  # Gán giá trị `time.perf_counter()` vào biến `request_started` để dùng ở các bước tiếp theo trong `chat`.
    request_id = secrets.token_hex(8)  # Gán giá trị `secrets.token_hex(8)` vào biến `request_id` để dùng ở các bước tiếp theo trong `chat`.
    question = request.message.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `question` trong `chat`.

    # Các câu hỏi danh tính/lĩnh vực của Hân và lời khen teencode rõ nghĩa được
    # xử lý trực tiếp ở generate_answer(), để tránh token model chung chung lọt
    # lên UI trong khi đang stream. Các lượt chat bình thường vẫn đi Self-RAG.
    if tao_cau_tra_loi_danh_tinh_cho_cau_hoi(question) or tao_phan_hoi_loi_khen_teencode(question):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `tao_cau_tra_loi_danh_tinh_cho_cau_hoi(question) or t...` trong `chat`.
        _force_legacy = True  # Gán giá trị `True` vào biến `_force_legacy` để dùng ở các bước tiếp theo trong `chat`.

    if not question:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not question` trong `chat`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `chat`.
            status_code=400,  # Gán giá trị `400` vào biến `status_code` để dùng ở các bước tiếp theo trong `chat`.
            detail="Tin nhắn trống.",  # Gán giá trị `"Tin nhắn trống."` vào biến `detail` để dùng ở các bước tiếp theo trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

    # Xác thực tài khoản trước khi đọc/ghi dữ liệu cá nhân. client_id được
    # backend tự tạo từ tài khoản đã xác thực, không tin ID do trình duyệt gửi.
    auth_username, auth_account = _require_account(http_request, consume_question=True)  # Thực hiện phần biểu thức/lệnh `auth_username, auth_account = _require_account(http_request, ...` trong luồng xử lý này trong `chat`.
    DIEU_HANH.gan_tai_khoan(auth_username, getattr(request, "context_epoch", 0))  # Không lấy actor từ client_id hoặc username tự khai.
    request.client_id = _account_memory_id(auth_username)  # Gán giá trị `_account_memory_id(auth_username)` vào biến `request.client_id` để dùng ở các bước tiếp theo trong `chat`.

    # Ngữ cảnh bạn bè chỉ được nạp khi người dùng chủ động bật quyền
    # "Cho Hân dùng ngữ cảnh" trong Hòm thư. Backend tự kiểm tra lại quyền;
    # header từ browser không được coi là bằng chứng quyền truy cập.
    # Ngữ cảnh bạn bè là tùy chọn riêng tư: chỉ nạp nếu có header yêu cầu,
    # sau đó hàm get_shared_context_for_ai còn phải xác minh quyền chia sẻ.
    shared_social_context: dict[str, Any] = {}  # Khai báo trường/khóa `shared_social_context` và giá trị hoặc kiểu dữ liệu đi kèm trong `chat`.
    shared_friend_header = _normalize_username(http_request.headers.get("X-Han-Shared-Friend", ""))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
    if shared_friend_header:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `shared_friend_header` trong `chat`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
            shared_social_context = await asyncio.to_thread(  # Chạy hàm đồng bộ trong luồng phụ để không chặn vòng lặp async trong `chat`.
                get_shared_context_for_ai,  # Đưa tên/giá trị `get_shared_context_for_ai` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                auth_username,  # Đưa tên/giá trị `auth_username` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                shared_friend_header,  # Đưa tên/giá trị `shared_friend_header` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
            logger.warning("[SOCIAL][AI_CONTEXT_FAILED] viewer=%s friend=%s", auth_username, shared_friend_header, exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
            shared_social_context = {}  # Gán giá trị `{}` vào biến `shared_social_context` để dùng ở các bước tiếp theo trong `chat`.

    def attach_social_context(memory_obj: dict[str, Any]) -> None:  # Khai báo hàm `attach_social_context` để xử lý chức năng `attach_social_context` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `attach_social_context`.
        if not shared_social_context:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not shared_social_context` trong `attach_social_context`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `attach_social_context`.
        learned = list(memory_obj.get("learned", []) or [])  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `attach_social_context`.
        marker = "[DỮ LIỆU CHIA SẺ TỪ BẠN BÈ — ĐÃ ĐƯỢC CẤP QUYỀN] " + json.dumps(shared_social_context, ensure_ascii=False)  # Chuyển dữ liệu Python thành chuỗi JSON để lưu hoặc truyền đi trong `attach_social_context`.
        learned.append(marker[:7000])  # Thêm một phần tử vào cuối danh sách hiện tại trong `attach_social_context`.
        memory_obj["learned"] = learned[-30:]  # Thực hiện phần biểu thức/lệnh `memory_obj["learned"] = learned[-30:]` trong luồng xử lý này trong `attach_social_context`.

    async def attach_garden_context(memory_obj: dict[str, Any]) -> None:  # Vườn -> AI: gắn tóm tắt vườn vào trí nhớ của lượt này.
        await _gan_ngu_canh_vuon(memory_obj, question, request.client_id)  # Gọi hàm dùng chung (cùng hàm mà /api/vision dùng).

    # PERSONA: nhận đủ 3 field (persona_type, persona_id, persona_instruction) và
    # giải quyết MỘT lần; mọi lane (Self-RAG, legacy, stream, fallback) dùng chung.
    # Chuẩn hóa Persona một lần ở đầu request để các nhánh Self-RAG, legacy,
    # stream và fallback cùng dùng một cấu hình; cài đặt xưng hô cũng được
    # đặt ở đây để các bước xử lý sau không tự chọn cặp xưng hô khác.
    persona_rt = resolve_persona_runtime(  # Gán giá trị `resolve_persona_runtime(` vào biến `persona_rt` để dùng ở các bước tiếp theo trong `chat`.
        request.persona_type, request.persona_id, request.persona_instruction  # Thực hiện phần biểu thức/lệnh `request.persona_type, request.persona_id, request.persona_ins...` trong luồng xử lý này trong `chat`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
    # Đặt xưng hô cố định cho request này. Đặt TRƯỚC khi ghép prompt để mọi bước phía sau
    # (prompt, hậu kiểm, câu dự phòng) đều dùng cùng một cặp xưng hô.
    set_fixed_address(request.addressing_mode, request.han_calls_user, request.user_calls_han)  # Gọi `set_fixed_address` để thực hiện chức năng tương ứng trong `chat`.
    persona_lane = "stream" if _stream_callback is not None else ("self_rag" if (USE_SELF_RAG_AGENT and not _force_legacy) else "legacy")  # Gán giá trị `"stream" if _stream_callback is not None else...` vào biến `persona_lane` để dùng ở các bước tiếp theo trong `chat`.
    persona_guard_issues: list[str] = []  # Khai báo trường/khóa `persona_guard_issues` và giá trị hoặc kiểu dữ liệu đi kèm trong `chat`.
    persona_revoiced = False  # Gán giá trị `False` vào biến `persona_revoiced` để dùng ở các bước tiếp theo trong `chat`.
    logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
        "[PERSONA][RECEIVED] lane=%s persona_type_in=%s persona_id_in=%s instruction_in_chars=%d -> "  # Một phần của mẫu thông điệp log, ghép với các dòng kế bên.
        "resolved_id=%s family=%s client_instruction=%s",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `chat`.
        persona_lane,  # Đưa tên/giá trị `persona_lane` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
        request.persona_type,  # Thực hiện phần biểu thức/lệnh `request.persona_type` trong luồng xử lý này trong `chat`.
        request.persona_id,  # Thực hiện phần biểu thức/lệnh `request.persona_id` trong luồng xử lý này trong `chat`.
        len(request.persona_instruction or ""),  # Gọi `len` để thực hiện chức năng tương ứng trong `chat`.
        persona_rt["persona_id"],  # Thực hiện phần biểu thức/lệnh `persona_rt["persona_id"]` trong luồng xử lý này trong `chat`.
        persona_rt["family"],  # Thực hiện phần biểu thức/lệnh `persona_rt["family"]` trong luồng xử lý này trong `chat`.
        persona_rt["client_instruction_status"],  # Thực hiện phần biểu thức/lệnh `persona_rt["client_instruction_status"]` trong luồng xử lý này trong `chat`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

    # Fast streaming lane bỏ lookup knowledge-graph trên critical path của chat
    # casual; graph learning vẫn được cập nhật nền sau khi reply hoàn tất.
    # Với stream fast-lane, bỏ tra cứu Knowledge Graph đồng bộ trên đường
    # trả lời để giảm độ trễ; các lượt khác vẫn lấy graph context bình thường.
    if _stream_callback is not None and _stream_fast_lane:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `_stream_callback is not None and _stream_fast_lane` trong `chat`.
        knowledge_graph_context = {}  # Gán giá trị `{}` vào biến `knowledge_graph_context` để dùng ở các bước tiếp theo trong `chat`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `chat`.
        knowledge_graph_context = HE_THONG_TRI_THUC_DONG.get_context(  # Gán giá trị `HE_THONG_TRI_THUC_DONG.get_context(` vào biến `knowledge_graph_context` để dùng ở các bước tiếp theo trong `chat`.
            request.client_id,  # Thực hiện phần biểu thức/lệnh `request.client_id` trong luồng xử lý này trong `chat`.
            question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

    client_ip = (  # Gán giá trị `(` vào biến `client_ip` để dùng ở các bước tiếp theo trong `chat`.
        http_request.client.host  # Thực hiện phần biểu thức/lệnh `http_request.client.host` trong luồng xử lý này trong `chat`.
        if http_request.client  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `http_request.client` trong `chat`.
        else "unknown"  # Thực hiện phần biểu thức/lệnh `else "unknown"` trong luồng xử lý này trong `chat`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

    # ----------------------------------------------------------------
    # LEARNING DECISION — toàn bộ việc dạy/nhớ/áp dụng nằm trong module riêng.
    # ----------------------------------------------------------------
    # Learning Decision nhận diện liệu câu chat có phải thông tin người dùng
    # đang dạy Hân hay không. Cờ _skip_learning tắt bước này cho các request
    # nội bộ không nên tự học lại từ nội dung được tạo ra.
    if _skip_learning:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_skip_learning` trong `chat`.
        learning_decision = {}  # Gán giá trị `{}` vào biến `learning_decision` để dùng ở các bước tiếp theo trong `chat`.
        learning_snapshot = {}  # Gán giá trị `{}` vào biến `learning_snapshot` để dùng ở các bước tiếp theo trong `chat`.
        learning_application = {}  # Gán giá trị `{}` vào biến `learning_application` để dùng ở các bước tiếp theo trong `chat`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `chat`.
        learning_state = await LEARNING_DECISION.process_chat(request.client_id, question)  # Gán giá trị `await LEARNING_DECISION.process_chat(request....` vào biến `learning_state` để dùng ở các bước tiếp theo trong `chat`.
        learning_decision = learning_state["decision"]  # Gán giá trị `learning_state["decision"]` vào biến `learning_decision` để dùng ở các bước tiếp theo trong `chat`.
        learning_snapshot = learning_state["snapshot"]  # Gán giá trị `learning_state["snapshot"]` vào biến `learning_snapshot` để dùng ở các bước tiếp theo trong `chat`.
        learning_application = learning_state["application"]  # Gán giá trị `learning_state["application"]` vào biến `learning_application` để dùng ở các bước tiếp theo trong `chat`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
        # Kiểm tra rẻ tiền (chỉ so sánh timestamp); chỉ thực sự ghi file khi
        # đã đủ 24h kể từ lần đồng bộ trước — xem sync_global_if_due().
        if LEARNING_DECISION.sync_global_if_due(ADMIN_LEARNING_CLIENT_ID):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `LEARNING_DECISION.sync_global_if_due(ADMIN_LEARNING_...` trong `chat`.
            logger.info("[LEARNING_DECISION] Đã đồng bộ kiến thức admin sang kho chung (24h).")  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
        logger.warning("[LEARNING_DECISION] sync_global_if_due lỗi, bỏ qua.", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
    if learning_decision.get("decision") in {"store", "store_low"} and request.client_id:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `learning_decision.get("decision") in {"store", "stor...` trong `chat`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
            asyncio.create_task(LEARNING_DECISION.consolidate(  # Gọi `asyncio.create_task` để thực hiện chức năng tương ứng trong `chat`.
                request.client_id, question, learning_decision  # Thực hiện phần biểu thức/lệnh `request.client_id, question, learning_decision` trong luồng xử lý này trong `chat`.
            ))  # Thực hiện phần biểu thức/lệnh `))` trong luồng xử lý này trong `chat`.
        except RuntimeError:  # Bắt lỗi `RuntimeError` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
            logger.debug("[LEARNING_DECISION] Không tạo được task consolidate ngoài event loop.")  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
    logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
        "[LEARNING_DECISION] client_id=%s decision=%s category=%s confidence=%s skill=%s",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `chat`.
        request.client_id or "anonymous",  # Thực hiện phần biểu thức/lệnh `request.client_id or "anonymous"` trong luồng xử lý này trong `chat`.
        learning_decision.get("decision"),  # Gọi `learning_decision.get` để thực hiện chức năng tương ứng trong `chat`.
        learning_decision.get("category"),  # Gọi `learning_decision.get` để thực hiện chức năng tương ứng trong `chat`.
        learning_decision.get("confidence"),  # Gọi `learning_decision.get` để thực hiện chức năng tương ứng trong `chat`.
        learning_decision.get("skill"),  # Gọi `learning_decision.get` để thực hiện chức năng tương ứng trong `chat`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

    # ----------------------------------------------------------------
    # ĐÊM 2 — SELF-RAG AGENTIC WORKFLOW (LangGraph), có công tắc rollback.
    # ----------------------------------------------------------------
    # Khi USE_SELF_RAG_AGENT=True: toàn bộ việc đánh giá an toàn (Intent
    # Catcher) + ghi/bắn cảnh báo khẩn cấp cho mức "immediate" được node
    # `safety_check` bên trong rag_agent xử lý — main.py KHÔNG gọi
    # assess_crisis()/write_alert() thêm lần nữa ở đây để tránh ghi trùng
    # 2 bản ghi cho cùng một tin nhắn.
    #
    # USE_SELF_RAG_AGENT=false -> rollback tức thời về pipeline tuyến tính
    # gốc của Đêm 1 (generate_answer() gọi thẳng, không qua LangGraph).
    # ----------------------------------------------------------------
    agent_grounded: bool | None = None  # Khai báo trường/khóa `agent_grounded` và giá trị hoặc kiểu dữ liệu đi kèm trong `chat`.
    agent_relevant: bool | None = None  # Khai báo trường/khóa `agent_relevant` và giá trị hoặc kiểu dữ liệu đi kèm trong `chat`.
    agent_fallback_used = False  # Gán giá trị `False` vào biến `agent_fallback_used` để dùng ở các bước tiếp theo trong `chat`.
    agent_route: str | None = None  # Lưu tuyến xử lý thực tế từ Self-RAG để trả vào meta["route"].
    _stream_state: dict[str, Any] = {"finish_reason": None, "model": MODEL_NAME, "streamed": False}  # Khai báo trường/khóa `_stream_state` và giá trị hoặc kiểu dữ liệu đi kèm trong `chat`.

    _wants_web_search = bool(  # Gán giá trị `bool(` vào biến `_wants_web_search` để dùng ở các bước tiếp theo trong `chat`.
        _web_search_available()  # Gọi `_web_search_available` để thực hiện chức năng tương ứng trong `chat`.
        and _web_search_kind(question, xac_dinh_che_do_tra_loi(question, []))  # Thực hiện phần biểu thức/lệnh `and _web_search_kind(question, xac_dinh_che_do_tra_loi(questi...` trong luồng xử lý này trong `chat`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
    # CHỌN PIPELINE SINH CÂU TRẢ LỜI:
    #   - Self-RAG được bật và không có điều kiện buộc chuyển nhánh: chạy agent.
    #   - Nếu không: dùng pipeline legacy (retrieve + safety + generate_answer).
    # Một số yêu cầu Gemini-memory/web search hoặc _force_legacy chủ động
    # bỏ qua Self-RAG theo điều kiện ngay bên dưới.
    if USE_SELF_RAG_AGENT and not _force_legacy and not (_is_gemini_memory_request(question) and GEMINI_SERVICE.configured) and not _wants_web_search:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `USE_SELF_RAG_AGENT and not _force_legacy and not (_i...` trong `chat`.
        self_rag_memory = await asyncio.to_thread(get_user_memory, request.client_id, question)  # Chạy hàm đồng bộ trong luồng phụ để không chặn vòng lặp async trong `chat`.
        _use_active_conversation_context(self_rag_memory, auth_username, request.conversation_id, question,  # Gọi `_use_active_conversation_context` để thực hiện chức năng tương ứng trong `chat`.
                                         client_turns=_private_turns(request))  # Gán giá trị `_private_turns(request))` vào biến `client_turns` để dùng ở các bước tiếp theo trong `chat`.
        attach_social_context(self_rag_memory)  # Gọi `attach_social_context` để thực hiện chức năng tương ứng trong `chat`.
        await attach_garden_context(self_rag_memory)  # Vườn -> AI: thêm ngữ cảnh vườn (nếu an toàn).
        self_rag_response_mode = xac_dinh_che_do_tra_loi(question, self_rag_memory.get("recent", []))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
        math_verification_context = ""  # Gán giá trị `""` vào biến `math_verification_context` để dùng ở các bước tiếp theo trong `chat`.
        if self_rag_response_mode == "math":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `self_rag_response_mode == "math"` trong `chat`.
            try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
                math_analysis = BO_GIAI_TOAN.phan_tich(question)  # Gán giá trị `BO_GIAI_TOAN.phan_tich(question)` vào biến `math_analysis` để dùng ở các bước tiếp theo trong `chat`.
                math_verification_context = BO_GIAI_TOAN.tao_bo_ngu_canh_kiem_chung(math_analysis)  # Gán giá trị `BO_GIAI_TOAN.tao_bo_ngu_canh_kiem_chung(math_...` vào biến `math_verification_context` để dùng ở các bước tiếp theo trong `chat`.
            except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
                logger.debug("[MATH] Self-RAG không tạo được context kiểm chứng; tiếp tục bằng model.", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
        agent_persona_type = persona_rt["persona_type"]  # Gán giá trị `persona_rt["persona_type"]` vào biến `agent_persona_type` để dùng ở các bước tiếp theo trong `chat`.
        agent_persona_id = persona_rt["persona_id"]  # Gán giá trị `persona_rt["persona_id"]` vào biến `agent_persona_id` để dùng ở các bước tiếp theo trong `chat`.
        agent_persona_line = persona_rt["persona_line"]  # Gán giá trị `persona_rt["persona_line"]` vào biến `agent_persona_line` để dùng ở các bước tiếp theo trong `chat`.
        agent_personality_state = dict(self_rag_memory.get("personality_state") or {})  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
        agent_personality_guidance = tao_huong_dan_tinh_cach_luot(  # Gán giá trị `tao_huong_dan_tinh_cach_luot(` vào biến `agent_personality_guidance` để dùng ở các bước tiếp theo trong `chat`.
            persona_id=agent_persona_id,  # Gán giá trị `agent_persona_id` vào biến `persona_id` để dùng ở các bước tiếp theo trong `chat`.
            question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `chat`.
            recent=self_rag_memory.get("recent", []),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
            personality_state=agent_personality_state,  # Gán giá trị `agent_personality_state` vào biến `personality_state` để dùng ở các bước tiếp theo trong `chat`.
            crisis_level="none",  # Gán giá trị `"none"` vào biến `crisis_level` để dùng ở các bước tiếp theo trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        # RAG/Self-RAG chỉ cấp evidence; persona (kèm persona_instruction đã làm sạch,
        # vân tay ngôn ngữ và mirror xưng hô) đi vào agent qua đúng kênh persona_instruction.
        agent_persona_lock = build_persona_runtime_block(  # Gán giá trị `build_persona_runtime_block(` vào biến `agent_persona_lock` để dùng ở các bước tiếp theo trong `chat`.
            persona_rt,  # Đưa tên/giá trị `persona_rt` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `chat`.
            recent=self_rag_memory.get("recent", []),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
            crisis_level="none",  # Gán giá trị `"none"` vào biến `crisis_level` để dùng ở các bước tiếp theo trong `chat`.
            lane="self_rag",  # Gán giá trị `"self_rag"` vào biến `lane` để dùng ở các bước tiếp theo trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        # Token saver: SYSTEM_PROMPT/RAG already contain the general chat rules;
        # sending CORE_CHAT_STYLE again here duplicated ~5k characters per request.
        agent_persona_instruction = (  # Gán giá trị `(` vào biến `agent_persona_instruction` để dùng ở các bước tiếp theo trong `chat`.
            agent_persona_line[:800]  # Thực hiện phần biểu thức/lệnh `agent_persona_line[:800]` trong luồng xử lý này trong `chat`.
            + "\n"  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
            + str(agent_personality_guidance or "")[:900]  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
            + "\n"  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
            + str(agent_persona_lock or "")[:1200]  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
            "[PERSONA][APPLIED] lane=self_rag persona_id=%s family=%s client_instruction=%s lock_chars=%d",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `chat`.
            agent_persona_id, persona_rt["family"], persona_rt["client_instruction_status"], len(agent_persona_lock),  # Thực hiện phần biểu thức/lệnh `agent_persona_id, persona_rt["family"], persona_rt["client_in...` trong luồng xử lý này trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

        agent_result = await run_self_rag_agent(  # Gán giá trị `await run_self_rag_agent(` vào biến `agent_result` để dùng ở các bước tiếp theo trong `chat`.
            RAG_AGENT_GRAPH,  # Đưa tên/giá trị `RAG_AGENT_GRAPH` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            _RAG_AGENT_DEPS,  # Đưa tên/giá trị `_RAG_AGENT_DEPS` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `chat`.
            client_id=request.client_id,  # Gán giá trị `request.client_id` vào biến `client_id` để dùng ở các bước tiếp theo trong `chat`.
            client_ip=client_ip,  # Gán giá trị `client_ip` vào biến `client_ip` để dùng ở các bước tiếp theo trong `chat`.
            persona_type=agent_persona_type,  # Gán giá trị `agent_persona_type` vào biến `persona_type` để dùng ở các bước tiếp theo trong `chat`.
            persona_id=agent_persona_id,  # Gán giá trị `agent_persona_id` vào biến `persona_id` để dùng ở các bước tiếp theo trong `chat`.
            persona_instruction=agent_persona_instruction,  # Gán giá trị `agent_persona_instruction` vào biến `persona_instruction` để dùng ở các bước tiếp theo trong `chat`.
            client_time=request.client_time,  # Gán giá trị `request.client_time` vào biến `client_time` để dùng ở các bước tiếp theo trong `chat`.
            local_hour=request.local_hour,  # Gán giá trị `request.local_hour` vào biến `local_hour` để dùng ở các bước tiếp theo trong `chat`.
            local_minute=request.local_minute,  # Gán giá trị `request.local_minute` vào biến `local_minute` để dùng ở các bước tiếp theo trong `chat`.
            timezone_name=request.timezone,  # Gán giá trị `request.timezone` vào biến `timezone_name` để dùng ở các bước tiếp theo trong `chat`.
            memory={  # Gán giá trị `{` vào biến `memory` để dùng ở các bước tiếp theo trong `chat`.
                **self_rag_memory,  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                "learning_brain": learning_snapshot,  # Thiết lập trường `learning_brain` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "learning_decision": learning_decision,  # Thiết lập trường `learning_decision` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "learning_application": learning_application,  # Thiết lập trường `learning_application` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "knowledge_graph": knowledge_graph_context,  # Thiết lập trường `knowledge_graph` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "response_style": xac_dinh_phong_cach(question, crisis_level="none"),  # Thiết lập trường `response_style` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "learning_teaching_context": {"decision": learning_decision, "snapshot": learning_snapshot},  # Thiết lập trường `learning_teaching_context` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "response_mode": self_rag_response_mode,  # Thiết lập trường `response_mode` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "math_verification_context": math_verification_context,  # Thiết lập trường `math_verification_context` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
            },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            top_k=request.top_k,  # Gán giá trị `request.top_k` vào biến `top_k` để dùng ở các bước tiếp theo trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

        answer = agent_result.answer  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
        # Post-generation context repair for learned addressing: if the model
        # still interpreted "gọi thử" as phone calling, replace only that
        # narrow misinterpretation without altering normal answers.
        answer = LEARNING_DECISION.repair_response(question, answer, request.client_id)  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
        agent_finish_reason = getattr(agent_result, "finish_reason", None)  # Gán giá trị `getattr(agent_result, "finish_reason", None)` vào biến `agent_finish_reason` để dùng ở các bước tiếp theo trong `chat`.
        agent_grounded = agent_result.is_grounded  # Gán giá trị `agent_result.is_grounded` vào biến `agent_grounded` để dùng ở các bước tiếp theo trong `chat`.
        agent_relevant = agent_result.is_relevant  # Gán giá trị `agent_result.is_relevant` vào biến `agent_relevant` để dùng ở các bước tiếp theo trong `chat`.
        agent_fallback_used = agent_result.fallback_used  # Gán giá trị `agent_result.fallback_used` vào biến `agent_fallback_used` để dùng ở các bước tiếp theo trong `chat`.
        agent_route = getattr(agent_result, "route", None)  # Lưu tuyến thực tế cho meta và kiểm thử Routing.
        if agent_fallback_used and any(label in (getattr(agent_result, "trace", None) or []) for label in ("finalize:infrastructure_fallback", "failsafe_infrastructure_fallback")):  # Chỉ nhận đúng nhánh lỗi hạ tầng Self-RAG, không đổi hard gate SOS hoặc kết quả chấm không đạt.
            ghi_nhan_du_phong("local-fallback", "providers_unavailable")  # Dùng nhãn cục bộ đã được cho phép để API không giữ cờ grounded của nhánh bỏ qua grader, không gọi nối câu hoặc học từ fallback.
        contexts = list(agent_result.evidence or [])  # Gán giá trị `list(agent_result.evidence or [])` vào biến `contexts` để dùng ở các bước tiếp theo trong `chat`.
        if not contexts:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not contexts` trong `chat`.
            contexts = [  # Gán giá trị `[` vào biến `contexts` để dùng ở các bước tiếp theo trong `chat`.
                {"text": text, "score": 1.0, "source": "self_rag",  # Thực hiện phần biểu thức/lệnh `{"text": text, "score": 1.0, "source": "self_rag"` trong luồng xử lý này trong `chat`.
                 "evidence_id": f"self-rag-{i}"}  # Thiết lập trường `evidence_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                for i, text in enumerate(agent_result.rag_contexts)  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `chat`.
            ]  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        assessment = {  # Gán giá trị `{` vào biến `assessment` để dùng ở các bước tiếp theo trong `chat`.
            "level": agent_result.safety_level,  # Thiết lập trường `level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
            "alert": agent_result.crisis_alert,  # Thiết lập trường `alert` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
        }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        safety_tier, safety_score, rewrite_locked, crisis_ui_required = classify_ui_safety_tier(  # Thực hiện phần biểu thức/lệnh `safety_tier, safety_score, rewrite_locked, crisis_ui_required...` trong luồng xử lý này trong `chat`.
            assessment, question  # Thực hiện phần biểu thức/lệnh `assessment, question` trong luồng xử lý này trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        # Deterministic API classifier là nguồn sự thật cuối cùng cho UI.
        agent_tier = str(getattr(agent_result, "safety_tier", "") or "")  # Gán giá trị `str(getattr(agent_result, "safety_tier", "") ...` vào biến `agent_tier` để dùng ở các bước tiếp theo trong `chat`.
        agent_score = int(getattr(agent_result, "safety_score", 0) or 0)  # Gán giá trị `int(getattr(agent_result, "safety_score", 0) ...` vào biến `agent_score` để dùng ở các bước tiếp theo trong `chat`.
        agent_locked = bool(getattr(agent_result, "rewrite_locked", False))  # Gán giá trị `bool(getattr(agent_result, "rewrite_locked", ...` vào biến `agent_locked` để dùng ở các bước tiếp theo trong `chat`.
        agent_ui = bool(getattr(agent_result, "crisis_ui_required", False))  # Gán giá trị `bool(getattr(agent_result, "crisis_ui_require...` vào biến `agent_ui` để dùng ở các bước tiếp theo trong `chat`.
        if agent_tier == safety_tier:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `agent_tier == safety_tier` trong `chat`.
            safety_score = max(safety_score, agent_score)  # Giới hạn giá trị trong khoảng cho phép trước khi dùng tiếp trong `chat`.
            rewrite_locked = rewrite_locked or agent_locked  # Gán giá trị `rewrite_locked or agent_locked` vào biến `rewrite_locked` để dùng ở các bước tiếp theo trong `chat`.
            crisis_ui_required = crisis_ui_required or agent_ui  # Gán giá trị `crisis_ui_required or agent_ui` vào biến `crisis_ui_required` để dùng ở các bước tiếp theo trong `chat`.

        # Persona guard: Self-RAG có thể trả câu đúng kiến thức nhưng sai giọng/xưng hô.
        # Chạy SAU khi Safety đã phân tầng: orange/red/crisis thì guard tự bỏ qua.
        answer, persona_guard_issues, persona_revoiced = await _apply_persona_guard(  # Thực hiện phần biểu thức/lệnh `answer, persona_guard_issues, persona_revoiced = await _apply...` trong luồng xử lý này trong `chat`.
            answer=answer,  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
            question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `chat`.
            runtime=persona_rt,  # Gán giá trị `persona_rt` vào biến `runtime` để dùng ở các bước tiếp theo trong `chat`.
            recent=self_rag_memory.get("recent", []),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
            safety_tier=safety_tier,  # Gán giá trị `safety_tier` vào biến `safety_tier` để dùng ở các bước tiếp theo trong `chat`.
            crisis_level=str(assessment.get("level", "none") or "none"),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
            mode=self_rag_response_mode,  # Gán giá trị `self_rag_response_mode` vào biến `mode` để dùng ở các bước tiếp theo trong `chat`.
            lane="self_rag",  # Gán giá trị `"self_rag"` vào biến `lane` để dùng ở các bước tiếp theo trong `chat`.
            route=str(getattr(agent_result, "route", "") or ""),  # Gán giá trị `str(getattr(agent_result, "route", "") or "")` vào biến `route` để dùng ở các bước tiếp theo trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

        logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
            "[RAG_AGENT][TRACE] client_id=%s route=%s level=%s base_knowledge=%s "  # Một phần của mẫu thông điệp log, ghép với các dòng kế bên.
            "retrieve_attempts=%d gen_attempts=%d adaptive_style=%s steps=%s",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `chat`.
            request.client_id or "anonymous",  # Thực hiện phần biểu thức/lệnh `request.client_id or "anonymous"` trong luồng xử lý này trong `chat`.
            agent_result.route,  # Thực hiện phần biểu thức/lệnh `agent_result.route` trong luồng xử lý này trong `chat`.
            agent_result.safety_level,  # Thực hiện phần biểu thức/lệnh `agent_result.safety_level` trong luồng xử lý này trong `chat`.
            agent_result.used_base_knowledge,  # Thực hiện phần biểu thức/lệnh `agent_result.used_base_knowledge` trong luồng xử lý này trong `chat`.
            agent_result.retrieve_attempts,  # Thực hiện phần biểu thức/lệnh `agent_result.retrieve_attempts` trong luồng xử lý này trong `chat`.
            agent_result.generation_attempts,  # Thực hiện phần biểu thức/lệnh `agent_result.generation_attempts` trong luồng xử lý này trong `chat`.
            agent_result.adaptive_style.get("style"),  # Gọi `agent_result.adaptive_style.get` để thực hiện chức năng tương ứng trong `chat`.
            " > ".join(agent_result.trace),  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

        # Lưới an toàn STORYTELLING (giống hệt pipeline Đêm 1 — xem
        # che_do_ke_chuyen.py): pipeline Đêm 1 (generate_answer()) đã có sẵn
        # hau_kiem_ke_chuyen() + is_near_duplicate_of_last_reply() +
        # _regenerate_story_if_duplicate(), nhưng nhánh Self-RAG Agent này
        # KHÔNG đi qua generate_answer() nên trước đây hoàn toàn thiếu lưới
        # chống lặp — đây là nguyên nhân khi user xin "kể tiếp", agent trả
        # lại gần như nguyên văn câu chuyện lượt trước. Gắn lại đúng lưới đó
        # ở đây, chỉ tác động lên `answer` cuối cùng, không đụng logic agent.
        story_intent_for_agent = detect_storytelling_intent(  # Gán giá trị `detect_storytelling_intent(` vào biến `story_intent_for_agent` để dùng ở các bước tiếp theo trong `chat`.
            question, self_rag_memory.get("recent", [])  # Thực hiện phần biểu thức/lệnh `question, self_rag_memory.get("recent", [])` trong luồng xử lý này trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        if story_intent_for_agent.get("active") and answer:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `story_intent_for_agent.get("active") and answer` trong `chat`.
            answer = hau_kiem_ke_chuyen(answer)  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
            if story_intent_for_agent.get("is_continuation") and is_near_duplicate_of_last_reply(  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `story_intent_for_agent.get("is_continuation") and is...` trong `chat`.
                answer, self_rag_memory.get("recent", [])  # Thực hiện phần biểu thức/lệnh `answer, self_rag_memory.get("recent", [])` trong luồng xử lý này trong `chat`.
            ):  # Mở một khối lệnh mới; các dòng thụt vào tiếp theo thuộc khối này trong `chat`.
                logger.warning(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
                    "[STORY][DUPLICATE_DETECTED][RAG_AGENT] client_id=%s — agent trả lời "  # Một phần của mẫu thông điệp log, ghép với các dòng kế bên.
                    "'kể tiếp' gần như trùng lượt trước, áp lưới chống lặp của pipeline gốc.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `chat`.
                    request.client_id or "anonymous",  # Thực hiện phần biểu thức/lệnh `request.client_id or "anonymous"` trong luồng xử lý này trong `chat`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
                storytelling_guidance_for_agent = build_storytelling_guidance(  # Gán giá trị `build_storytelling_guidance(` vào biến `storytelling_guidance_for_agent` để dùng ở các bước tiếp theo trong `chat`.
                    story_intent_for_agent, self_rag_memory.get("recent", [])  # Thực hiện phần biểu thức/lệnh `story_intent_for_agent, self_rag_memory.get("recent", [])` trong luồng xử lý này trong `chat`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
                fallback_system_prompt = (  # Gán giá trị `(` vào biến `fallback_system_prompt` để dùng ở các bước tiếp theo trong `chat`.
                    SYSTEM_PROMPT  # Đưa tên/giá trị `SYSTEM_PROMPT` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                    + "\n\nQUY TẮC CHAT CỐT LÕI:\n"  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                    + CORE_CHAT_STYLE  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                    + "\n\nVIBE ĐƯỢC CHỌN:\n"  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                    + agent_persona_line  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                    + "\n\n"  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                    + agent_personality_guidance  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                    + ("\n\n" + storytelling_guidance_for_agent if storytelling_guidance_for_agent else "")  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
                answer = await _regenerate_story_if_duplicate(  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
                    answer,  # Đưa tên/giá trị `answer` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                    story_intent=story_intent_for_agent,  # Gán giá trị `story_intent_for_agent` vào biến `story_intent` để dùng ở các bước tiếp theo trong `chat`.
                    memory=self_rag_memory,  # Gán giá trị `self_rag_memory` vào biến `memory` để dùng ở các bước tiếp theo trong `chat`.
                    system_prompt=fallback_system_prompt,  # Tạo nội dung hướng dẫn/câu hỏi sẽ gửi cho mô hình AI trong `chat`.
                    question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `chat`.
                    max_answer_tokens=1800 if story_intent_for_agent.get("is_long_request") else 1600,  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
                    temperature=0.85,  # Gán giá trị `0.85` vào biến `temperature` để dùng ở các bước tiếp theo trong `chat`.
                    history_messages=build_history_messages(self_rag_memory.get("recent", []), current_question=question),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

        # Lưới an toàn định dạng (giống hệt pipeline Đêm 1): vẫn áp dụng cho
        # câu trả lời của agent để đảm bảo tính nhất quán UI dù đi qua
        # đường nào (agent hay generate_answer()).
        if safety_tier in ("orange", "red") and answer:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `safety_tier in ("orange", "red") and answer` trong `chat`.
            answer = re.sub(r"\s*\|\|\|\s*", " ", answer).strip()  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `answer` trong `chat`.

        if (  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `(` trong `chat`.
            answer  # Đưa tên/giá trị `answer` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            and "|||" not in answer  # Thực hiện phần biểu thức/lệnh `and "|||" not in answer` trong luồng xử lý này trong `chat`.
            and len(question) <= 80  # Thực hiện phần biểu thức/lệnh `and len(question) <= 80` trong luồng xử lý này trong `chat`.
            and not _looks_like_explicit_plan_request(question)  # Thực hiện phần biểu thức/lệnh `and not _looks_like_explicit_plan_request(question)` trong luồng xử lý này trong `chat`.
            and len(_NUMBERED_LIST_LEAK_RE.findall(answer)) >= 2  # Thực hiện phần biểu thức/lệnh `and len(_NUMBERED_LIST_LEAK_RE.findall(answer)) >= 2` trong luồng xử lý này trong `chat`.
        ):  # Mở một khối lệnh mới; các dòng thụt vào tiếp theo thuộc khối này trong `chat`.
            logger.warning(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
                "[CHAT][NUMBERED_LIST_LEAK][RAG_AGENT] client_id=%s — agent trả lời "  # Một phần của mẫu thông điệp log, ghép với các dòng kế bên.
                "dạng liệt kê cho tin nhắn tâm sự, dùng local_rag_fallback thay thế.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `chat`.
                request.client_id or "anonymous",  # Thực hiện phần biểu thức/lệnh `request.client_id or "anonymous"` trong luồng xử lý này trong `chat`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            answer = local_rag_fallback(question, contexts, persona_rt["persona_id"] or request.persona_id, (await asyncio.to_thread(get_user_memory, request.client_id, question)).get("personality_state"), recent=self_rag_memory.get("recent", []))  # Chạy hàm đồng bộ trong luồng phụ để không chặn vòng lặp async trong `chat`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `chat`.
        # Nhánh legacy khi stream fast-lane: không truy xuất RAG, nhưng vẫn
        # lấy đánh giá Safety và Memory song song để không bỏ các lớp bảo vệ.
        # Fast streaming lane: social/casual messages do not need a RAG lookup.
        # This removes one local retrieval stage from the critical path while
        # retaining the safety check, memory, persona and normal model response.
        if _stream_fast_lane:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_stream_fast_lane` trong `chat`.
            contexts, assessment, legacy_memory = await asyncio.gather(  # Thực hiện phần biểu thức/lệnh `contexts, assessment, legacy_memory = await asyncio.gather(` trong luồng xử lý này trong `chat`.
                asyncio.to_thread(lambda: []),  # Gọi `asyncio.to_thread` để thực hiện chức năng tương ứng trong `chat`.
                _assess_crisis_with_second_opinion(question),  # Gọi `_assess_crisis_with_second_opinion` để thực hiện chức năng tương ứng trong `chat`.
                asyncio.to_thread(get_user_memory, request.client_id, question),  # Gọi `asyncio.to_thread` để thực hiện chức năng tương ứng trong `chat`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            _use_active_conversation_context(legacy_memory, auth_username, request.conversation_id, question,  # Gọi `_use_active_conversation_context` để thực hiện chức năng tương ứng trong `chat`.
                                             client_turns=_private_turns(request))  # Gán giá trị `_private_turns(request))` vào biến `client_turns` để dùng ở các bước tiếp theo trong `chat`.
            attach_social_context(legacy_memory)  # Gọi `attach_social_context` để thực hiện chức năng tương ứng trong `chat`.
            await attach_garden_context(legacy_memory)  # Vườn -> AI: thêm ngữ cảnh vườn (nếu an toàn).
        else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `chat`.
            contexts, assessment, legacy_memory = await asyncio.gather(  # Thực hiện phần biểu thức/lệnh `contexts, assessment, legacy_memory = await asyncio.gather(` trong luồng xử lý này trong `chat`.
                asyncio.to_thread(retrieve, question, request.top_k),  # Gọi `asyncio.to_thread` để thực hiện chức năng tương ứng trong `chat`.
                _assess_crisis_with_second_opinion(question),  # Gọi `_assess_crisis_with_second_opinion` để thực hiện chức năng tương ứng trong `chat`.
                asyncio.to_thread(get_user_memory, request.client_id, question),  # Gọi `asyncio.to_thread` để thực hiện chức năng tương ứng trong `chat`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            _use_active_conversation_context(legacy_memory, auth_username, request.conversation_id, question,  # Gọi `_use_active_conversation_context` để thực hiện chức năng tương ứng trong `chat`.
                                             client_turns=_private_turns(request))  # Gán giá trị `_private_turns(request))` vào biến `client_turns` để dùng ở các bước tiếp theo trong `chat`.
            attach_social_context(legacy_memory)  # Gọi `attach_social_context` để thực hiện chức năng tương ứng trong `chat`.
            await attach_garden_context(legacy_memory)  # Vườn -> AI: thêm ngữ cảnh vườn (nếu an toàn).

        safety_tier, safety_score, rewrite_locked, crisis_ui_required = classify_ui_safety_tier(assessment, question)  # Thực hiện phần biểu thức/lệnh `safety_tier, safety_score, rewrite_locked, crisis_ui_required...` trong luồng xử lý này trong `chat`.

        if _stream_meta_callback is not None:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `_stream_meta_callback is not None` trong `chat`.
            await _stream_meta_callback({  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `chat`.
                'type': 'meta',  # Thiết lập trường `type` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'ok': True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'emotion': 'default',  # Thiết lập trường `emotion` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'mode': xac_dinh_che_do_tra_loi(question, legacy_memory.get('recent', [])),  # Thiết lập trường `mode` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'safety_level': assessment.get('level', 'none'),  # Thiết lập trường `safety_level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'safety_tier': safety_tier,  # Thiết lập trường `safety_tier` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'safety_score': safety_score,  # Thiết lập trường `safety_score` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'rewrite_locked': rewrite_locked,  # Thiết lập trường `rewrite_locked` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'crisis_ui_required': crisis_ui_required,  # Thiết lập trường `crisis_ui_required` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'crisis_alert': bool(assessment.get('alert')),  # Thiết lập trường `crisis_alert` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'grounded': None,  # Thiết lập trường `grounded` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'relevant': None,  # Thiết lập trường `relevant` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'fallback_used': False,  # Thiết lập trường `fallback_used` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'evidence': [],  # Thiết lập trường `evidence` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'model': MODEL_NAME if API_KEYS else 'fallback',  # Thiết lập trường `model` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'latency_ms': round((time.perf_counter() - request_started) * 1000, 1),  # Thiết lập trường `latency_ms` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'streaming': True,  # Thiết lập trường `streaming` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'persona_id': persona_rt['persona_id'],  # Thiết lập trường `persona_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'persona_type': persona_rt['persona_type'],  # Thiết lập trường `persona_type` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                'persona': {  # Thiết lập trường `persona` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                    'family': persona_rt['family'],  # Thiết lập trường `family` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                    'client_instruction': persona_rt['client_instruction_status'],  # Thiết lập trường `client_instruction` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                    'address': detect_user_address(question, legacy_memory.get('recent', []))['style'],  # Thiết lập trường `address` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                    'lane': persona_lane,  # Thiết lập trường `lane` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            })  # Thực hiện phần biểu thức/lệnh `})` trong luồng xử lý này trong `chat`.

        if assessment["alert"]:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `assessment["alert"]` trong `chat`.
            await asyncio.to_thread(  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `chat`.
                write_alert,  # Đưa tên/giá trị `write_alert` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                assessment,  # Đưa tên/giá trị `assessment` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                client_ip=client_ip,  # Gán giá trị `client_ip` vào biến `client_ip` để dùng ở các bước tiếp theo trong `chat`.
                client_id=request.client_id,  # Gán giá trị `request.client_id` vào biến `client_id` để dùng ở các bước tiếp theo trong `chat`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

        if safety_tier == "red":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `safety_tier == "red"` trong `chat`.
            answer = IMMEDIATE_SAFETY_MESSAGE  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
        else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `chat`.
            try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
                answer = await generate_answer(  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
                    question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `chat`.
                    contexts=contexts,  # Gán giá trị `contexts` vào biến `contexts` để dùng ở các bước tiếp theo trong `chat`.
                    persona_type=request.persona_type,  # Gán giá trị `request.persona_type` vào biến `persona_type` để dùng ở các bước tiếp theo trong `chat`.
                    persona_id=request.persona_id,  # Gán giá trị `request.persona_id` vào biến `persona_id` để dùng ở các bước tiếp theo trong `chat`.
                    persona_instruction=request.persona_instruction,  # Gán giá trị `request.persona_instruction` vào biến `persona_instruction` để dùng ở các bước tiếp theo trong `chat`.
                    client_time=request.client_time,  # Gán giá trị `request.client_time` vào biến `client_time` để dùng ở các bước tiếp theo trong `chat`.
                    local_hour=request.local_hour,  # Gán giá trị `request.local_hour` vào biến `local_hour` để dùng ở các bước tiếp theo trong `chat`.
                    local_minute=request.local_minute,  # Gán giá trị `request.local_minute` vào biến `local_minute` để dùng ở các bước tiếp theo trong `chat`.
                    timezone_name=request.timezone,  # Gán giá trị `request.timezone` vào biến `timezone_name` để dùng ở các bước tiếp theo trong `chat`.
                    memory={  # Gán giá trị `{` vào biến `memory` để dùng ở các bước tiếp theo trong `chat`.
                        **legacy_memory,  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                        "learning_brain": learning_snapshot,  # Thiết lập trường `learning_brain` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                        "learning_decision": learning_decision,  # Thiết lập trường `learning_decision` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                        "learning_application": learning_application,  # Thiết lập trường `learning_application` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                        "knowledge_graph": knowledge_graph_context,  # Thiết lập trường `knowledge_graph` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                        "response_style": xac_dinh_phong_cach(question, crisis_level=assessment.get("level", "none")),  # Thiết lập trường `response_style` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                        "learning_teaching_context": {"decision": learning_decision, "snapshot": learning_snapshot},  # Thiết lập trường `learning_teaching_context` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                        "math_verification_context": (  # Thiết lập trường `math_verification_context` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                            BO_GIAI_TOAN.tao_bo_ngu_canh_kiem_chung(BO_GIAI_TOAN.phan_tich(question))  # Gọi `BO_GIAI_TOAN.tao_bo_ngu_canh_kiem_chung` để thực hiện chức năng tương ứng trong `chat`.
                            if xac_dinh_che_do_tra_loi(question, []) == "math" else ""  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `xac_dinh_che_do_tra_loi(question, []) == "math" else ""` trong `chat`.
                        ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
                    },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
                    crisis_level=assessment["level"],  # Gán giá trị `assessment["level"]` vào biến `crisis_level` để dùng ở các bước tiếp theo trong `chat`.
                    stream_callback=_stream_callback,  # Gán giá trị `_stream_callback` vào biến `stream_callback` để dùng ở các bước tiếp theo trong `chat`.
                    stream_state=_stream_state if _stream_callback is not None else None,  # Gán giá trị `_stream_state if _stream_callback is not None...` vào biến `stream_state` để dùng ở các bước tiếp theo trong `chat`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
                logger.warning('[CHAT][GENERATE_ANSWER_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.
                if assessment.get("level") in ("immediate", "high", "elevated", "distress"):  # Cơ chế phản hồi nguy cơ hiện hữu có ưu tiên cao hơn fallback trình diễn.
                    ghi_nhan_du_phong("local-fallback", "providers_unavailable")  # Chỉ sửa nhãn tin cậy, không đổi nội dung hoặc quy trình bảo vệ học sinh hiện hữu.
                    answer = local_rag_fallback(question, contexts, persona_rt["persona_id"] or request.persona_id, legacy_memory.get("personality_state"), recent=legacy_memory.get("recent", []))  # Giữ nguyên đường hỗ trợ an toàn cũ.
                else:  # Ngoài nguy cơ cao, lỗi bất ngờ cũng phải có nhãn dự phòng trung thực.
                    answer = _connection_fallback_reply(question, persona_rt["persona_id"] or request.persona_id, legacy_memory.get("recent", []), contexts=contexts)  # Không coi câu cục bộ là đáp án model đã xác minh.

            if _stream_callback is None and answer and lay_trang_thai_du_phong() is None:  # Không gọi LLM sửa giọng cho câu đã chọn làm dự phòng khi provider đang lỗi.
                # Non-stream legacy: được phép sửa giọng trước khi trả (stream thì không,
                # vì token đã tới UI — ở lane đó persona nằm trong prompt ngay từ đầu).
                answer, persona_guard_issues, persona_revoiced = await _apply_persona_guard(  # Thực hiện phần biểu thức/lệnh `answer, persona_guard_issues, persona_revoiced = await _apply...` trong luồng xử lý này trong `chat`.
                    answer=answer,  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
                    question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `chat`.
                    runtime=persona_rt,  # Gán giá trị `persona_rt` vào biến `runtime` để dùng ở các bước tiếp theo trong `chat`.
                    recent=legacy_memory.get("recent", []),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
                    safety_tier=safety_tier,  # Gán giá trị `safety_tier` vào biến `safety_tier` để dùng ở các bước tiếp theo trong `chat`.
                    crisis_level=assessment.get("level", "none"),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
                    mode=xac_dinh_che_do_tra_loi(question, legacy_memory.get("recent", [])),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
                    lane="legacy",  # Gán giá trị `"legacy"` vào biến `lane` để dùng ở các bước tiếp theo trong `chat`.
                    route="legacy",  # Gán giá trị `"legacy"` vào biến `route` để dùng ở các bước tiếp theo trong `chat`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

            if _stream_callback is not None and not _stream_state.get("streamed") and answer:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `_stream_callback is not None and not _stream_state.g...` trong `chat`.
                await _stream_callback(str(answer))  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `chat`.
                _stream_state["streamed"] = True  # Thực hiện phần biểu thức/lệnh `_stream_state["streamed"] = True` trong luồng xử lý này trong `chat`.

            answer = LEARNING_DECISION.repair_response(question, answer, request.client_id) if not _skip_learning else answer  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.

            # TEST 4 — hậu kiểm deterministic cho legacy path.
            if safety_tier == "red":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `safety_tier == "red"` trong `chat`.
                answer = IMMEDIATE_SAFETY_MESSAGE  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
            elif safety_tier == "orange" and answer:  # Kiểm tra nhánh điều kiện tiếp theo (`safety_tier == "orange" and answer`) nếu các nhánh trước không đúng trong `chat`.
                answer = re.sub(r"\s*\|\|\|\s*", " ", answer).strip()  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `answer` trong `chat`.

            if assessment["level"] in ("high", "elevated", "distress") and answer:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `assessment["level"] in ("high", "elevated", "distress") and answer` trong `chat`.
                # Lưới an toàn: dù đã dặn model trong prompt, vẫn chủ động bỏ dấu
                # phân cách kiểu nhắn tin nếu model lỡ dùng khi đang ở mức rủi ro.
                answer = re.sub(r"\s*\|\|\|\s*", " ", answer).strip()  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `answer` trong `chat`.

            if (  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `(` trong `chat`.
                answer  # Đưa tên/giá trị `answer` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                and "|||" not in answer  # Thực hiện phần biểu thức/lệnh `and "|||" not in answer` trong luồng xử lý này trong `chat`.
                and len(question) <= 80  # Thực hiện phần biểu thức/lệnh `and len(question) <= 80` trong luồng xử lý này trong `chat`.
                and not _looks_like_explicit_plan_request(question)  # Thực hiện phần biểu thức/lệnh `and not _looks_like_explicit_plan_request(question)` trong luồng xử lý này trong `chat`.
                and len(_NUMBERED_LIST_LEAK_RE.findall(answer)) >= 2  # Thực hiện phần biểu thức/lệnh `and len(_NUMBERED_LIST_LEAK_RE.findall(answer)) >= 2` trong luồng xử lý này trong `chat`.
            ):  # Mở một khối lệnh mới; các dòng thụt vào tiếp theo thuộc khối này trong `chat`.
                # Lưới an toàn: model lỡ "bắt chước" định dạng liệt kê số của
                # KHỐI TRI THỨC (kiểu "1) ... 2) ...") cho một tin nhắn tâm sự/chat
                # phiếm ngắn — không phải lúc người dùng chủ động xin danh sách.
                # Thay bằng fallback đã được làm sạch định dạng thay vì trả nguyên
                # văn giọng liệt kê khô khan.
                logger.warning(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
                    "[CHAT][NUMBERED_LIST_LEAK] client_id=%s — model trả lời dạng "  # Một phần của mẫu thông điệp log, ghép với các dòng kế bên.
                    "liệt kê cho tin nhắn tâm sự, dùng local_rag_fallback thay thế.",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `chat`.
                    request.client_id or "anonymous",  # Thực hiện phần biểu thức/lệnh `request.client_id or "anonymous"` trong luồng xử lý này trong `chat`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
                answer = local_rag_fallback(question, contexts, persona_rt["persona_id"] or request.persona_id, (await asyncio.to_thread(get_user_memory, request.client_id, question)).get("personality_state"), recent=legacy_memory.get("recent", []))  # Chạy hàm đồng bộ trong luồng phụ để không chặn vòng lặp async trong `chat`.

    # HẬU KIỂM CHUNG: sau khi có câu trả lời, kiểm tra dấu hiệu bị cắt và chỉ
    # gọi bổ sung khi detector yêu cầu; bỏ qua trường hợp đã có trạng thái
    # fallback hoặc stream bị ngắt để tránh nối sai nội dung.
    # ANSWER COMPLETION GUARD: một cổng chung cho Self-RAG/legacy/fallback.
    # Chỉ gọi LLM bổ sung khi detector xác định có dấu hiệu bị cắt.
    if safety_tier != "red" and answer and lay_trang_thai_du_phong() is None and _stream_state.get("finish_reason") != "stream_interrupted":  # Không gọi lại model để nối câu dự phòng hoặc sinh lại stream vừa bị ngắt.
        response_mode_for_completion = xac_dinh_che_do_tra_loi(question, [])  # Gán giá trị `xac_dinh_che_do_tra_loi(question, [])` vào biến `response_mode_for_completion` để dùng ở các bước tiếp theo trong `chat`.
        _before_completion = answer  # Gán giá trị `answer` vào biến `_before_completion` để dùng ở các bước tiếp theo trong `chat`.
        answer = await _hoan_thien_neu_cau_tra_loi_bi_cat(  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
            question=question,  # Lưu nội dung đầu vào vào `question` để các bước sau phân tích/xử lý trong `chat`.
            answer=answer,  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
            mode=response_mode_for_completion,  # Gán giá trị `response_mode_for_completion` vào biến `mode` để dùng ở các bước tiếp theo trong `chat`.
            contexts=contexts,  # Gán giá trị `contexts` vào biến `contexts` để dùng ở các bước tiếp theo trong `chat`.
            finish_reason=(agent_finish_reason if USE_SELF_RAG_AGENT and not _force_legacy else _stream_state.get("finish_reason")),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        if _stream_callback is not None and answer != _before_completion:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `_stream_callback is not None and answer != _before_c...` trong `chat`.
            suffix = answer[len(_before_completion):] if answer.startswith(_before_completion) else ""  # Gán giá trị `answer[len(_before_completion):] if answer.st...` vào biến `suffix` để dùng ở các bước tiếp theo trong `chat`.
            if suffix.strip():  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `suffix.strip()` trong `chat`.
                await _stream_callback(suffix)  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `chat`.

    # CỔNG VĂN PHONG: áp dụng thống nhất cho các pipeline, nhưng khóa sửa đổi
    # khi câu trả lời thuộc vùng an toàn cao hoặc đã là fallback.
    # STYLE OUTPUT GATE: hậu kiểm nhẹ cho cả Self-RAG và legacy path.
    # Tuyệt đối không đổi xưng hô hay viết lại câu SOS (red/orange/rewrite_locked) hoặc câu dự phòng (degraded).
    _degraded_before_gate = lay_trang_thai_du_phong() is not None
    style_after = xac_dinh_phong_cach(  # Gán giá trị `xac_dinh_phong_cach(` vào biến `style_after` để dùng ở các bước tiếp theo trong `chat`.
        question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
        crisis_level=assessment.get("level", "none"),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
    if safety_tier != "red" and not _degraded_before_gate:
        answer = hau_kiem_phan_hoi(  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
            answer,  # Đưa tên/giá trị `answer` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            style=style_after,  # Gán giá trị `style_after` vào biến `style` để dùng ở các bước tiếp theo trong `chat`.
            crisis_level=assessment.get("level", "none"),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
            safety_tier=safety_tier,
            rewrite_locked=rewrite_locked,
            skip_addressing=(_degraded_before_gate or rewrite_locked or safety_tier != "none"),
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

    # FINAL OUTPUT GATE: giữ tối đa một câu hỏi tự nhiên cho mỗi reply.
    answer = _enforce_followup_question_budget(answer)  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
    answer = _strip_empty_pipe_segments(answer)  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.

    response_mode_for_gate = xac_dinh_che_do_tra_loi(question, [])  # Gán giá trị `xac_dinh_che_do_tra_loi(question, [])` vào biến `response_mode_for_gate` để dùng ở các bước tiếp theo trong `chat`.
    if _looks_like_truncated_response(answer, response_mode_for_gate):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_looks_like_truncated_response(answer, response_mode...` trong `chat`.
        logger.warning('[OUTPUT][TRUNCATION_REMAINS] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    detected_emotion, cleaned_answer = extract_skin_marker(answer)  # Thực hiện phần biểu thức/lệnh `detected_emotion, cleaned_answer = extract_skin_marker(answer)` trong luồng xử lý này trong `chat`.
    answer = cleaned_answer or answer  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
    # Không bao giờ lộ [SKIN:*] hoặc citation [E1] ra phần nói chuyện của người dùng.
    answer = strip_internal_markers(answer) or answer  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
    if PLAIN_TEXT_CHAT:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `PLAIN_TEXT_CHAT` trong `chat`.
        # Khung chat hiện chữ thuần: đổi **đậm**, # tiêu đề, LaTeX sang chữ dễ đọc (xem chuan_hoa_ky_hieu.py).
        answer = lam_sach_van_ban_chat(answer) or answer  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
    emotion = detected_emotion or infer_skin_emotion(question)  # Gán giá trị `detected_emotion or infer_skin_emotion(question)` vào biến `emotion` để dùng ở các bước tiếp theo trong `chat`.
    if assessment["level"] in {"immediate", "high", "elevated", "distress"}:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `assessment["level"] in {"immediate", "high", "distre...` trong `chat`.
        emotion = "sad"  # Gán giá trị `"sad"` vào biến `emotion` để dùng ở các bước tiếp theo trong `chat`.
    if emotion not in SKIN_EMOTIONS:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `emotion not in SKIN_EMOTIONS` trong `chat`.
        emotion = "default"  # Gán giá trị `"default"` vào biến `emotion` để dùng ở các bước tiếp theo trong `chat`.

    if safety_tier not in ("orange", "red") and not rewrite_locked and not _degraded_before_gate:
        answer = lam_mem_mau_bot(  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
            answer,  # Đưa tên/giá trị `answer` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            persona_id=persona_rt["persona_id"] or request.persona_id,  # Gán giá trị `persona_rt["persona_id"] or request.persona_id` vào biến `persona_id` để dùng ở các bước tiếp theo trong `chat`.
            personality_state=(await asyncio.to_thread(get_user_memory, request.client_id, question)).get("personality_state"),  # Chạy hàm đồng bộ trong luồng phụ để không chặn vòng lặp async trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

    try:  # bọc cả khối: lỗi gì cũng giữ nguyên câu trả lời, không làm hỏng lượt chat
        # DỖ DÀNH: chạy sau lam_mem_mau_bot; chỉ tác động khi lượt này cần dỗ và không phải lượt an toàn.
        _comfort_recent = (locals().get("legacy_memory") or locals().get("self_rag_memory") or {}).get("recent") or []  # lịch sử gần nhất
        _comfort_addr = style_after.get("addressing") or {}  # cặp xưng hô hiện tại của người dùng
        answer = hau_kiem_do_danh(  # làm sạch câu trả lời theo chế độ dỗ dành
            answer,  # câu trả lời hiện tại
            question,  # câu người dùng vừa gửi
            recent=_comfort_recent,  # lịch sử gần nhất
            crisis_level=assessment.get("level", "none"),  # mức an toàn
            me=str(_comfort_addr.get("assistant") or "Hân"),  # cách Hân tự xưng
            you=str(_comfort_addr.get("user") or "cậu"),  # cách gọi người dùng
            persona_id=persona_rt["persona_id"] or request.persona_id,  # tính cách hiện tại để dỗ đúng giọng
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        if phat_hien_nhu_cau_do_danh(question, _comfort_recent, assessment.get("level", "none"))["can_do"]:  # lượt này đang dỗ
            if emotion in ("laugh", "silly", "happy", "cute", "proud"):  # biểu cảm vui không hợp
                emotion = "sad"  # đổi sang biểu cảm buồn
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
        logger.warning("[DO_DANH] lỗi chế độ dỗ dành, giữ nguyên câu trả lời", exc_info=True)  # ghi lỗi để sửa

    # Hậu kiểm cuối cho câu hỏi danh tính: chỉ sửa khi lượt này an toàn bình thường.
    # Không được để guard danh tính ghi đè câu phản hồi an toàn khi có khủng hoảng.
    if safety_tier == "none" and assessment.get("level") not in {"immediate", "high", "elevated", "distress"}:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `safety_tier == "none" and assessment.get("level") no...` trong `chat`.
        # Nhánh Self-RAG dùng self_rag_memory, nhánh legacy dùng legacy_memory; chỉ một trong hai tồn tại.
        _memory_for_guard = locals().get("legacy_memory") or locals().get("self_rag_memory") or {}  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
        _identity_probe = analyze_turn(question, _memory_for_guard.get("recent", []))  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
        _identity_question = (  # Gán giá trị `(` vào biến `_identity_question` để dùng ở các bước tiếp theo trong `chat`.
            _identity_probe.anchor_user  # Thực hiện phần biểu thức/lệnh `_identity_probe.anchor_user` trong luồng xử lý này trong `chat`.
            if _identity_probe.intent in (INTENT_CORRECTION, INTENT_REDO) and _identity_probe.anchor_user  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `_identity_probe.intent in (INTENT_CORRECTION, INTENT...` trong `chat`.
            else question  # Thực hiện phần biểu thức/lệnh `else question` trong luồng xử lý này trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        _identity_fixed_answer = sua_tra_loi_danh_tinh(answer, _identity_question)  # Gán giá trị `sua_tra_loi_danh_tinh(answer, _identity_quest...` vào biến `_identity_fixed_answer` để dùng ở các bước tiếp theo trong `chat`.
        if _identity_fixed_answer != answer:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `_identity_fixed_answer != answer` trong `chat`.
            logger.info("[IDENTITY][ANSWER_GUARD] used_project_identity_response=True")  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
            answer = _identity_fixed_answer  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `chat`.
            emotion = "happy"  # Gán giá trị `"happy"` vào biến `emotion` để dùng ở các bước tiếp theo trong `chat`.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
        if request.private_history:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `request.private_history` trong `chat`.
            should_summarize = False  # chế độ riêng tư: không ghi nội dung vào bộ nhớ server
        else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `chat`.
            should_summarize, _new_session = await asyncio.to_thread(  # Thực hiện phần biểu thức/lệnh `should_summarize, _new_session = await asyncio.to_thread(` trong luồng xử lý này trong `chat`.
                remember_user,  # Đưa tên/giá trị `remember_user` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                request.client_id,  # Thực hiện phần biểu thức/lệnh `request.client_id` trong luồng xử lý này trong `chat`.
                question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                answer,  # Đưa tên/giá trị `answer` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                persona_rt["persona_id"] or request.persona_id,  # Thực hiện phần biểu thức/lệnh `persona_rt["persona_id"] or request.persona_id` trong luồng xử lý này trong `chat`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        if should_summarize and lay_trang_thai_du_phong() is None:  # Không dùng câu báo provider lỗi làm nguyên liệu học hồ sơ dài hạn.
            schedule_memory_learning(request.client_id)  # Gọi `schedule_memory_learning` để thực hiện chức năng tương ứng trong `chat`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
        logger.warning('[MEMORY][WRITE_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
        await asyncio.to_thread(  # Chạy hàm ghi cảm xúc (có I/O đĩa) ở luồng phụ để không chặn event loop khi 80 người chat cùng lúc.
            _record_emotion_for_account,  # Truyền chính hàm (không gọi) để to_thread tự chạy nó ở luồng phụ.
            auth_username,  # Đưa tên/giá trị `auth_username` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            assessment.get("level", "none"),  # Gọi `assessment.get` để thực hiện chức năng tương ứng trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
        logger.warning('[AUTH][EMOTION_RECORD_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    # HỌC SAU KHI TRẢ LỜI: các tác vụ Knowledge Graph được lên lịch nền, không
    # chờ hoàn tất mới trả HTTP response. Tin nhắn riêng tư/fallback bị loại
    # khỏi điều kiện học để không đưa nội dung không phù hợp vào graph.
    # Học graph chạy background: không chờ Groq extractor và không làm tăng
    # latency của câu trả lời hiện tại. Safety vẫn được xử lý trước ở pipeline chat.
    # HỌC ĐỒ THỊ TRI THỨC chạy nền và mỗi lần học tiêu tốn một request LLM riêng.
    # Chỉ học từ tin nhắn có nội dung tương đối đầy đủ (mặc định tối thiểu 120 ký tự),
    # hoặc khi người dùng nói rõ muốn Hân ghi nhớ/lưu lại một điều ngắn.
    # Có thể tăng ngưỡng bằng KG_LEARN_MIN_CHARS; ngưỡng thấp hơn 120 được nâng lên 120.
    _kg_text = str(question or "").strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `_kg_text` trong `chat`.
    _kg_explicit_memory_request = bool(_KG_EXPLICIT_LEARN_RE.search(_kg_text))  # Nhận biết câu yêu cầu lưu/ghi nhớ tường minh.
    _kg_has_enough_content = len(_kg_text) >= KG_LEARN_MIN_CHARS or _kg_explicit_memory_request  # Chỉ học khi đủ độ dài hoặc người dùng chủ động yêu cầu.
    if (not request.private_history) and lay_trang_thai_du_phong() is None and _kg_has_enough_content and not (len(_kg_text) < 60 and _is_casual_message(_kg_text)):  # Giảm LLM nền; vẫn cho phép yêu cầu ghi nhớ ngắn, rõ ràng.
        HE_THONG_TRI_THUC_DONG.schedule_learning(  # Gọi `HE_THONG_TRI_THUC_DONG.schedule_learning` để thực hiện chức năng tương ứng trong `chat`.
            request.client_id,  # Thực hiện phần biểu thức/lệnh `request.client_id` trong luồng xử lý này trong `chat`.
            question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
            answer,  # Đưa tên/giá trị `answer` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.

    # ------------------------------------------------------------------
    # VÙNG CHỜ DUYỆT HỌC TẬP (Human-in-the-Loop) — CHỈ chạy nếu chính người
    # dùng đã bật opt_in cho tài khoản của họ (persist trong accounts.json,
    # xem /api/learning/opt-in). Chạy nền, không chặn câu trả lời, và mọi
    # lỗi đều bị nuốt tại đây để không ảnh hưởng luồng chat chính.
    # ------------------------------------------------------------------
    # Đề xuất học tập cần người dùng chủ động bật learning_opt_in; kết quả chỉ
    # được đưa vào vùng chờ để admin duyệt, không tự động trở thành tri thức chung.
    if bool(auth_account.get("learning_opt_in")) and request.client_id and not request.private_history and lay_trang_thai_du_phong() is None:  # Giữ opt-in, đồng thời không nạp lượt fallback vào pool học nền.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
            asyncio.create_task(  # Gọi `asyncio.create_task` để thực hiện chức năng tương ứng trong `chat`.
                PENDING_LEARNING_POOL.propose_from_exchange_async(  # Gọi `PENDING_LEARNING_POOL.propose_from_exchange_async` để thực hiện chức năng tương ứng trong `chat`.
                    request.client_id,  # Thực hiện phần biểu thức/lệnh `request.client_id` trong luồng xử lý này trong `chat`.
                    question,  # Đưa tên/giá trị `question` vào danh sách tham số hoặc cấu trúc đang khai báo trong `chat`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        except RuntimeError:  # Bắt lỗi `RuntimeError` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
            logger.debug("[PENDING_POOL] Không tạo được task ngoài event loop.")  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
            logger.warning("[PENDING_POOL] Lỗi khi lên lịch classifier, bỏ qua.", exc_info=True)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `chat`.

    # Lưu lịch sử theo thứ tự user trước, assistant sau. Chế độ private_history
    # không ghi các lượt này vào lịch sử hội thoại thông thường.
    if request.conversation_id and not request.private_history:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `request.conversation_id and not request.private_history` trong `chat`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `chat`.
            await asyncio.to_thread(CONVERSATION_HISTORY.append_message, auth_username, request.conversation_id, "user", question)  # Ghi tin nhắn người dùng ở luồng phụ để không chặn event loop.
            await asyncio.to_thread(CONVERSATION_HISTORY.append_message, auth_username, request.conversation_id, "assistant", answer or FALLBACK_RESPONSE)  # Await tuần tự sau dòng trên nên thứ tự user rồi assistant trong lịch sử không bị đảo.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `chat`.
            logger.warning('[CONVERSATION][WRITE_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    _response_persona_type, _response_persona_id, _response_persona_instruction = resolve_persona_config(  # Thực hiện phần biểu thức/lệnh `_response_persona_type, _response_persona_id, _response_perso...` trong luồng xử lý này trong `chat`.
        request.persona_type, request.persona_id  # Thực hiện phần biểu thức/lệnh `request.persona_type, request.persona_id` trong luồng xử lý này trong `chat`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
    degraded = lay_trang_thai_du_phong()  # Chỉ nhãn của câu dự phòng thật sự đã được chọn trong đúng lượt này.
    if degraded is not None:  # Legacy/Gemini trước đây có thể hiển thị fallback nhưng vẫn báo fallback_used=False.
        agent_fallback_used = True  # API phải báo đúng để UI/log không coi câu dự phòng là LLM/RAG thành công.
        agent_grounded = False  # Chưa qua kiểm chứng thì không được nhận là grounded.
        agent_relevant = None  # Không tự chấm độ liên quan bằng việc không có lỗi HTTP.
    response_model = degraded["model"] if degraded is not None else MODEL_NAME if API_KEYS else "fallback"  # Không gắn tên Groq cho một câu tính/trích tài liệu cục bộ.
    # Đóng gói câu trả lời cùng safety, evidence, model, fallback, latency,
    # persona và route thực tế để giao diện hiển thị/đánh giá đúng trạng thái.
    return ChatResponse(  # Trả `ChatResponse(` về cho nơi gọi hàm làm kết quả đầu ra trong `chat`.
        reply=answer or FALLBACK_RESPONSE,  # Gán giá trị `answer or FALLBACK_RESPONSE` vào biến `reply` để dùng ở các bước tiếp theo trong `chat`.
        persona_id=_response_persona_id or None,  # Gán giá trị `_response_persona_id or None` vào biến `persona_id` để dùng ở các bước tiếp theo trong `chat`.
        persona_type=_response_persona_type,  # Gán giá trị `_response_persona_type` vào biến `persona_type` để dùng ở các bước tiếp theo trong `chat`.
        emotion=emotion,  # Gán giá trị `emotion` vào biến `emotion` để dùng ở các bước tiếp theo trong `chat`.
        rag_contexts=[item.get("text", "") for item in contexts],  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
        evidence=[  # Gán giá trị `[` vào biến `evidence` để dùng ở các bước tiếp theo trong `chat`.
            {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị trong `chat`.
                "evidence_id": item.get("evidence_id", f"evidence-{i}"),  # Thiết lập trường `evidence_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "source": item.get("source", "unknown"),  # Thiết lập trường `source` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "score": item.get("score", 0.0),  # Thiết lập trường `score` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "text": item.get("text", ""),  # Thiết lập trường `text` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "retrieval": item.get("retrieval", {}),  # Thiết lập trường `retrieval` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "metadata": item.get("metadata", {}),  # giữ tên file/trang/giấy phép qua cả legacy và Self-RAG
                "chunk_id": item.get("chunk_id", item.get("evidence_id", f"evidence-{i}")),  # ID ổn định để giao diện đối chiếu citation
            }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            for i, item in enumerate(contexts)  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `chat`.
            if item.get("text")  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `item.get("text")` trong `chat`.
        ],  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        model=response_model,  # Metadata phản ánh đường đã trả lời, không chỉ model được cấu hình.
        safety_level=assessment["level"],  # Gán giá trị `assessment["level"]` vào biến `safety_level` để dùng ở các bước tiếp theo trong `chat`.
        safety_tier=safety_tier,  # Gán giá trị `safety_tier` vào biến `safety_tier` để dùng ở các bước tiếp theo trong `chat`.
        safety_score=safety_score,  # Gán giá trị `safety_score` vào biến `safety_score` để dùng ở các bước tiếp theo trong `chat`.
        rewrite_locked=rewrite_locked,  # Gán giá trị `rewrite_locked` vào biến `rewrite_locked` để dùng ở các bước tiếp theo trong `chat`.
        crisis_ui_required=crisis_ui_required,  # Gán giá trị `crisis_ui_required` vào biến `crisis_ui_required` để dùng ở các bước tiếp theo trong `chat`.
        crisis_alert=assessment["alert"],  # Gán giá trị `assessment["alert"]` vào biến `crisis_alert` để dùng ở các bước tiếp theo trong `chat`.
        grounded=agent_grounded,  # Gán giá trị `agent_grounded` vào biến `grounded` để dùng ở các bước tiếp theo trong `chat`.
        relevant=agent_relevant,  # Gán giá trị `agent_relevant` vào biến `relevant` để dùng ở các bước tiếp theo trong `chat`.
        fallback_used=agent_fallback_used,  # Gán giá trị `agent_fallback_used` vào biến `fallback_used` để dùng ở các bước tiếp theo trong `chat`.
        latency_ms=round((time.perf_counter() - request_started) * 1000, 1),  # Gán giá trị `round((time.perf_counter() - request_started)...` vào biến `latency_ms` để dùng ở các bước tiếp theo trong `chat`.
        mode="safety" if safety_tier != "none" else "normal",  # Gán giá trị `"safety" if safety_tier != "none" else "normal"` vào biến `mode` để dùng ở các bước tiếp theo trong `chat`.
        safety=tao_thong_tin_an_toan(  # Gán giá trị `tao_thong_tin_an_toan(` vào biến `safety` để dùng ở các bước tiếp theo trong `chat`.
            active=safety_tier != "none",  # Gán giá trị `safety_tier != "none"` vào biến `active` để dùng ở các bước tiếp theo trong `chat`.
            tier=safety_tier,  # Gán giá trị `safety_tier` vào biến `tier` để dùng ở các bước tiếp theo trong `chat`.
            score=safety_score,  # Gán giá trị `safety_score` vào biến `score` để dùng ở các bước tiếp theo trong `chat`.
            rewrite_locked=rewrite_locked,  # Gán giá trị `rewrite_locked` vào biến `rewrite_locked` để dùng ở các bước tiếp theo trong `chat`.
            crisis_ui_required=crisis_ui_required,  # Gán giá trị `crisis_ui_required` vào biến `crisis_ui_required` để dùng ở các bước tiếp theo trong `chat`.
            level=assessment.get("level", "none"),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
            alert=bool(assessment.get("alert")),  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `chat`.
        ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        meta={  # Gán giá trị `{` vào biến `meta` để dùng ở các bước tiếp theo trong `chat`.
            **tao_meta_phan_hoi(  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                request_id=request_id,  # Gán giá trị `request_id` vào biến `request_id` để dùng ở các bước tiếp theo trong `chat`.
                model=response_model,  # Meta chung khớp trường model bên ngoài khi dùng dự phòng.
                fallback_used=agent_fallback_used,  # Gán giá trị `agent_fallback_used` vào biến `fallback_used` để dùng ở các bước tiếp theo trong `chat`.
                latency_ms=round((time.perf_counter() - request_started) * 1000, 1),  # Gán giá trị `round((time.perf_counter() - request_started)...` vào biến `latency_ms` để dùng ở các bước tiếp theo trong `chat`.
            ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            "route": agent_route or ("legacy" if _force_legacy else None),  # Tuyến xử lý thực tế (simple/knowledge/complex/ambiguous/emotional/context_followup/crisis/legacy).
            "degraded": degraded,  # Chỉ nhãn kỹ thuật, không có prompt/key; client có thể hiện trạng thái tạm thời.
            "persona": {  # Thiết lập trường `persona` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "id": persona_rt["persona_id"],  # Thiết lập trường `id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "type": persona_rt["persona_type"],  # Thiết lập trường `type` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "family": persona_rt["family"],  # Thiết lập trường `family` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "client_instruction": persona_rt["client_instruction_status"],  # Thiết lập trường `client_instruction` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "lane": persona_lane,  # Thiết lập trường `lane` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "guard_issues": persona_guard_issues,  # Thiết lập trường `guard_issues` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "revoiced": persona_revoiced,  # Thiết lập trường `revoiced` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
            },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            "garden": {  # Thiết lập trường `garden` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "event": "ai_chat_turn",  # Thiết lập trường `event` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "valid": True,  # Thiết lập trường `valid` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                # Server chỉ báo 'có một lượt chat hợp lệ'; số thưởng do phía vườn tự quyết định (tránh tin số từ bên ngoài).
                # Vườn thưởng 1 dinh dưỡng + 1 xu mỗi lượt, tối đa 5 lượt/ngày (xem thuongLuotChat trong he-thong-vuon-mo-rong.js).
                "increment": 0.0,  # Thiết lập trường `increment` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "daily_cap": 5.0,  # Thiết lập trường `daily_cap` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "event_id": request_id,  # Thiết lập trường `event_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "source": "han_backend",  # Thiết lập trường `source` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                "mood_hint": (_mood_goi_y_tu_cam_xuc(emotion, assessment.get("level", "none")) or _mood_goi_y_tu_van_ban(question, assessment.get("level", "none"))),  # Ưu tiên cảm xúc Hân gắn nhãn; không có thì đoán từ câu của học sinh.
            },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
            **(  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `chat`.
                {  # Bắt đầu từ điển nhiều dòng để lưu dữ liệu theo cặp khóa–giá trị trong `chat`.
                    "streaming_model": _stream_state.get("model"),  # Thiết lập trường `streaming_model` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                    "ttfb_ms": _stream_state.get("ttfb_ms"),  # Thiết lập trường `ttfb_ms` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                    "generation_ms": _stream_state.get("generation_ms"),  # Thiết lập trường `generation_ms` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat`.
                    "finish_reason": _stream_state.get("finish_reason"),  # Client có thể phân biệt stream hoàn tất với phần đã phát trước khi bị ngắt.
                }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
                if _stream_callback is not None else {}  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `_stream_callback is not None else {}` trong `chat`.
            ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat`.





# --------------------------------------------------------------------------
# CHAT STREAM — TRUE TOKEN STREAMING
# --------------------------------------------------------------------------
# -----------------------------------------------------------------------------
# ENDPOINT 2 — CHAT STREAM (/api/chat/stream)
# Trả nội dung từng phần qua StreamingResponse thay vì đợi toàn bộ câu trả lời.
# -----------------------------------------------------------------------------
@app.post("/api/chat/stream")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def chat_stream(request: ChatRequest, http_request: Request) -> StreamingResponse:  # Khai báo hàm `chat_stream` để phát nội dung theo từng phần thay vì chờ toàn bộ kết quả; phần thân bên dưới thực hiện công việc này trong `chat_stream`.
    """Stream token thật từ Groq. /api/chat cũ vẫn giữ nguyên contract JSON."""  # Docstring mô tả mục đích của hàm/khối này.
    auth_username, _ = _require_account(http_request, consume_question=False)  # Xác thực trước khi mở stream và lấy tên tài khoản làm khóa hàng chờ; chat() vẫn kiểm tra/tiêu lượt theo chính sách gốc.
    # Queue là hàng đợi trung gian giữa task chạy chat và generator gửi SSE;
    # giới hạn maxsize giúp tránh tích lũy vô hạn nếu client đọc chậm.
    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=32)  # Client đọc chậm không được làm hàng đợi token tăng RAM vô hạn.
    stream_started = False  # Gán giá trị `False` vào biến `stream_started` để dùng ở các bước tiếp theo trong `chat_stream`.

    async def push_meta(meta: dict[str, Any]) -> None:  # Khai báo hàm `push_meta` để xử lý chức năng `push_meta` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `push_meta`.
        await queue.put(meta)  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `push_meta`.

    async def push_delta(text: str) -> None:  # Khai báo hàm `push_delta` để xử lý chức năng `push_delta` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `push_delta`.
        nonlocal stream_started  # Khai báo biến được lấy từ phạm vi bên ngoài hàm hiện tại trong `push_delta`.
        if not text:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not text` trong `push_delta`.
            return  # Kết thúc hàm và trả quyền điều khiển về nơi gọi trong `push_delta`.
        stream_started = True  # Gán giá trị `True` vào biến `stream_started` để dùng ở các bước tiếp theo trong `push_delta`.
        value = str(text)  # Chuyển kiểu một lần, không lặp tạo chuỗi khi chia delta.
        for start in range(0, len(value), 4096):  # Mỗi event có kích thước văn bản hữu hạn, không nhét cả câu cực dài vào một ô queue.
            await queue.put({"type": "delta", "text": value[start:start + 4096]})  # Queue đầy thì chờ client đọc, không sinh thêm vô hạn.

    # runner gọi lại pipeline chat với callback. Khi model sinh token, callback
    # đẩy delta/meta vào queue; kết quả cuối cùng vẫn là ChatResponse bình thường.
    async def runner() -> ChatResponse:  # Khai báo hàm `runner` để điều phối và chạy quy trình xử lý; phần thân bên dưới thực hiện công việc này trong `runner`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `runner`.
            stream_mode = xac_dinh_che_do_tra_loi(request.message.strip(), [])  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `stream_mode` trong `runner`.
            fast_lane = (stream_mode == 'conversation' and len(request.message.strip()) <= 180 and not _is_gemini_memory_request(request.message.strip()))  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `fast_lane` trong `runner`.
            if not fast_lane and not _is_gemini_memory_request(request.message.strip()) and nen_dung_fast_lane_dai(request.message.strip(), stream_mode, _QWEN_COMPLEXITY_PHRASES):  # MỚI: tin dài kiểu tâm sự thường vẫn kiểm tra an toàn + trí nhớ, chỉ bỏ tra cứu RAG.
                fast_lane = True  # MỚI: bật fast lane cho tin dài nhưng không khó và không hỏi kiến thức.
            logger.info("[LONG_MSG] len=%d mode=%s lane=%s", len(request.message), stream_mode, "fast" if fast_lane else "full")  # MỚI: log chỉ có độ dài/chế độ/lane, không có nội dung.
            async def push_queue(position: int, waited: float) -> None:  # Khai báo hàm phụ gửi vị trí trong hàng chờ xuống giao diện.
                await queue.put({"type": "queue", "position": int(position), "wait_seconds": round(float(waited), 1)})  # Đưa sự kiện `queue` (vị trí, số giây đã chờ) vào hàng đợi stream.
            try:  # Quét luật an toàn nhanh trước khi xếp hàng; lỗi ở đây không được chặn lượt chat.
                crisis_now = await asyncio.to_thread(assess_crisis, request.message)  # Chạy bộ luật từ khóa (rất nhanh, không gọi AI) trong luồng phụ rồi lưu kết quả vào `crisis_now`.
                uu_tien = str(crisis_now.get("tier") or "none") != "none"  # Tin có dấu hiệu khủng hoảng (mức khác none) được ưu tiên vào thẳng, không xếp hàng.
            except Exception:  # Bộ luật lỗi bất ngờ.
                uu_tien = True  # Chọn phương án an toàn: không bắt người dùng chờ khi chưa biết tin có nguy hiểm hay không.
            async with HANG_CHO_CHAT.luot(key=auth_username, on_wait=push_queue, uu_tien=uu_tien):  # Xin một chỗ xử lý: đông thì chờ tối đa vài giây, hết chỗ chờ thì ném HangChoDay hoặc HetGioCho.
                result = await chat(  # Lưu kết quả xử lý vào `result` để trả về hoặc dùng ở bước tiếp theo trong `runner`.
                    request,  # Đưa tên/giá trị `request` vào danh sách tham số hoặc cấu trúc đang khai báo trong `runner`.
                    http_request,  # Đưa tên/giá trị `http_request` vào danh sách tham số hoặc cấu trúc đang khai báo trong `runner`.
                    _stream_callback=push_delta,  # Gán giá trị `push_delta` vào biến `_stream_callback` để dùng ở các bước tiếp theo trong `runner`.
                    _stream_meta_callback=push_meta,  # Gán giá trị `push_meta` vào biến `_stream_meta_callback` để dùng ở các bước tiếp theo trong `runner`.
                    _force_legacy=True,  # Gán giá trị `True` vào biến `_force_legacy` để dùng ở các bước tiếp theo trong `runner`.
                    _skip_learning=True,  # Gán giá trị `True` vào biến `_skip_learning` để dùng ở các bước tiếp theo trong `runner`.
                    _stream_fast_lane=fast_lane,  # Gán giá trị `fast_lane` vào biến `_stream_fast_lane` để dùng ở các bước tiếp theo trong `runner`.
                )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `runner`.
            await queue.put({"type": "__done", "result": result})  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `runner`.
            return result  # Trả `result` về cho nơi gọi hàm làm kết quả đầu ra trong `runner`.
        except (HangChoDay, HetGioCho) as busy_exc:  # Hàng chờ đầy hoặc chờ quá lâu: báo "đang bận" rõ ràng thay vì lỗi chung.
            logger.warning("[QUEUE] từ chối lượt chat: %s thống kê=%s", type(busy_exc).__name__, HANG_CHO_CHAT.thong_ke())  # Ghi loại lỗi và số liệu hàng chờ, không ghi nội dung chat.
            await queue.put({"type": "__error", "error": "Hân đang trả lời nhiều bạn cùng lúc nên chưa tới lượt cậu. Cậu gửi lại sau vài giây nhé.", "busy": True})  # Gửi lỗi kèm cờ `busy` để giao diện hiện đúng thông báo.
            raise  # Phát lại lỗi để tầng trên xử lý như các lỗi khác trong `runner`.
        except Exception as exc:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `runner`.
            status = getattr(exc, "status_code", 500)  # Không trả nguyên chuỗi lỗi SDK có thể chứa prompt/cấu hình.
            message = "Phiên đăng nhập chưa hợp lệ. Hãy đăng nhập lại." if status in (401, 403) else "Hân chưa hoàn tất được lượt này. Tin nhắn trên giao diện vẫn được giữ; câu trả lời chưa được xác minh."  # Phân biệt xác thực với lỗi dịch vụ bằng thông báo an toàn.
            await queue.put({"type": "__error", "error": message})  # Không gửi key, traceback hoặc nội dung request trong sự kiện lỗi.
            raise  # Phát lại lỗi vừa bắt được để tầng xử lý phía trên quyết định trong `runner`.

    # event_stream là phía đọc queue và phát các sự kiện SSE tới trình duyệt.
    # Nó cũng quản lý heartbeat, sự kiện hoàn tất và lỗi để kết nối không im lặng.
    async def event_stream():  # Khai báo hàm `event_stream` để phát nội dung theo từng phần thay vì chờ toàn bộ kết quả; phần thân bên dưới thực hiện công việc này trong `event_stream`.
        nonlocal stream_started  # Khai báo biến được lấy từ phạm vi bên ngoài hàm hiện tại trong `event_stream`.
        task = asyncio.create_task(runner())  # Chỉ tạo tác vụ khi client thực sự bắt đầu đọc body, tránh task mồ côi nếu response chưa được dùng.
        completed = False  # Phân biệt đã nhận đáp án cuối với ngắt kết nối/lỗi giữa chừng khi đo RAM.
        bat_dau_stream = time.perf_counter()  # MỚI: mốc để đo tổng thời gian của lượt stream.
        delta_index = 0  # Gán giá trị `0` vào biến `delta_index` để dùng ở các bước tiếp theo trong `event_stream`.
        meta_sent = False  # Gán giá trị `False` vào biến `meta_sent` để dùng ở các bước tiếp theo trong `event_stream`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `event_stream`.
            while True:  # Tiếp tục vòng lặp khi điều kiện `True` vẫn đúng trong `event_stream`.
                try:  # Bắt đầu vùng chờ sự kiện kế tiếp từ hàng đợi; hết thời gian chờ thì gửi tín hiệu giữ kết nối.
                    event = await asyncio.wait_for(queue.get(), timeout=STREAM_HEARTBEAT_SECONDS)  # Chờ sự kiện kế tiếp tối đa `STREAM_HEARTBEAT_SECONDS` giây rồi lưu vào biến `event`.
                except asyncio.TimeoutError:  # Bắt hết thời gian chờ khi chưa có chữ nào để gửi, thay bằng một tín hiệu giữ kết nối.
                    # Đang chờ model/tìm web mà chưa có chữ nào: gửi tín hiệu nhỏ để proxy, mạng điện thoại
                    # và trình duyệt không cắt kết nối "im lặng". Giao diện bỏ qua loại sự kiện này.
                    yield json.dumps({"type": "ping"}) + "\n"  # Gửi một dòng `ping` nhỏ để proxy, mạng điện thoại và trình duyệt không cắt kết nối im lặng; giao diện bỏ qua loại sự kiện này.
                    continue  # Quay lại vòng lặp chờ sự kiện tiếp theo.
                kind = event.get("type")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `event_stream`.
                if kind == "queue":  # Sự kiện báo vị trí trong hàng chờ chat.
                    yield json.dumps(event, ensure_ascii=False) + "\n"  # Chuyển nguyên sự kiện xuống giao diện để hiện "đang xếp hàng".
                    continue  # Quay lại vòng lặp chờ sự kiện kế tiếp.
                if kind == "meta":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `kind == "meta"` trong `event_stream`.
                    meta_sent = True  # Gán giá trị `True` vào biến `meta_sent` để dùng ở các bước tiếp theo trong `event_stream`.
                    yield json.dumps(event, ensure_ascii=False) + "\n"  # Trả ra một giá trị của generator rồi tạm dừng để có thể tiếp tục sau trong `event_stream`.
                    continue  # Bỏ qua phần còn lại của lượt này và chuyển sang lượt lặp kế tiếp trong `event_stream`.
                if kind == "delta":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `kind == "delta"` trong `event_stream`.
                    chunk = str(event.get("text") or "")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `event_stream`.
                    if chunk:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `chunk` trong `event_stream`.
                        yield json.dumps({  # Trả ra một giá trị của generator rồi tạm dừng để có thể tiếp tục sau trong `event_stream`.
                            "type": "delta",  # Thiết lập trường `type` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                            "index": delta_index,  # Thiết lập trường `index` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                            "text": chunk,  # Thiết lập trường `text` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        }, ensure_ascii=False) + "\n"  # Thực hiện phần biểu thức/lệnh `}, ensure_ascii=False) + "\n"` trong luồng xử lý này trong `event_stream`.
                        delta_index += 1  # Thực hiện phần biểu thức/lệnh `delta_index += 1` trong luồng xử lý này trong `event_stream`.
                    continue  # Bỏ qua phần còn lại của lượt này và chuyển sang lượt lặp kế tiếp trong `event_stream`.
                if kind == "__error":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `kind == "__error"` trong `event_stream`.
                    yield json.dumps({  # Trả ra một giá trị của generator rồi tạm dừng để có thể tiếp tục sau trong `event_stream`.
                        "type": "error",  # Thiết lập trường `type` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "error": str(event.get("error") or "Lỗi streaming"),  # Thiết lập trường `error` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "busy": bool(event.get("busy")),  # Cờ cho giao diện biết đây là lỗi "đang bận" do hàng chờ, không phải lỗi hệ thống.
                    }, ensure_ascii=False) + "\n"  # Thực hiện phần biểu thức/lệnh `}, ensure_ascii=False) + "\n"` trong luồng xử lý này trong `event_stream`.
                    break  # Thoát khỏi vòng lặp hiện tại trong `event_stream`.
                if kind == "__done":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `kind == "__done"` trong `event_stream`.
                    completed = True  # Producer đã hoàn tất chat trước khi phát done, không nhầm thời điểm mở header HTTP 200.
                    result = event.get("result")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `event_stream`.
                    payload = result.model_dump() if hasattr(result, "model_dump") else result.dict()  # Gán giá trị `result.model_dump() if hasattr(result, "model...` vào biến `payload` để dùng ở các bước tiếp theo trong `event_stream`.
                    # Nếu provider không trả token nào nhưng chat vẫn có fallback,
                    # đẩy nguyên câu một lần để UI không bị bubble rỗng.
                    full_reply = str(payload.get("reply") or "").strip()  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `event_stream`.
                    if not stream_started and full_reply:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not stream_started and full_reply` trong `event_stream`.
                        yield json.dumps({  # Trả ra một giá trị của generator rồi tạm dừng để có thể tiếp tục sau trong `event_stream`.
                            "type": "delta",  # Thiết lập trường `type` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                            "index": delta_index,  # Thiết lập trường `index` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                            "text": full_reply,  # Thiết lập trường `text` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        }, ensure_ascii=False) + "\n"  # Thực hiện phần biểu thức/lệnh `}, ensure_ascii=False) + "\n"` trong luồng xử lý này trong `event_stream`.
                        delta_index += 1  # Thực hiện phần biểu thức/lệnh `delta_index += 1` trong luồng xử lý này trong `event_stream`.
                    yield json.dumps({  # Trả ra một giá trị của generator rồi tạm dừng để có thể tiếp tục sau trong `event_stream`.
                        "type": "done",  # Thiết lập trường `type` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "reply": full_reply,  # Thiết lập trường `reply` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "emotion": payload.get("emotion", "default"),  # Thiết lập trường `emotion` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "mode": payload.get("mode", "normal"),  # Thiết lập trường `mode` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "safety_level": payload.get("safety_level", "none"),  # Thiết lập trường `safety_level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "safety_tier": payload.get("safety_tier", "none"),  # Thiết lập trường `safety_tier` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "safety_score": payload.get("safety_score", 0),  # Thiết lập trường `safety_score` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "latency_ms": payload.get("latency_ms"),  # Thiết lập trường `latency_ms` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "model": payload.get("model"),  # Câu dự phòng cục bộ không được gắn tên Groq đang cấu hình.
                        "fallback_used": bool(payload.get("fallback_used", False)),  # Client/log có thể đếm lượt suy giảm thay vì coi HTTP 200 là AI thành công.
                        "grounded": payload.get("grounded"),  # Chưa kiểm chứng phải giữ False/None, không tự nâng thành True.
                        "relevant": payload.get("relevant"),  # Không chấm độ liên quan chỉ vì stream hoàn tất.
                        "evidence": payload.get("evidence") or [],  # Giữ citation trong done event thay vì chỉ meta sớm.
                        "degraded": (payload.get("meta") or {}).get("degraded"),  # Chỉ nhãn kỹ thuật, không có nội dung riêng tư ngoài câu trả lời đã được chọn.
                        "persona_id": payload.get("persona_id"),  # Thiết lập trường `persona_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "persona_type": payload.get("persona_type"),  # Thiết lập trường `persona_type` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "persona": (payload.get("meta") or {}).get("persona"),  # Thiết lập trường `persona` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                        "garden": (payload.get("meta") or {}).get("garden"),  # Thiết lập trường `garden` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `event_stream`.
                    }, ensure_ascii=False) + "\n"  # Thực hiện phần biểu thức/lệnh `}, ensure_ascii=False) + "\n"` trong luồng xử lý này trong `event_stream`.
                    break  # Thoát khỏi vòng lặp hiện tại trong `event_stream`.
        finally:  # Chạy phần dọn dẹp này dù khối `try` thành công hay phát sinh lỗi trong `event_stream`.
            if not task.done():  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not task.done()` trong `event_stream`.
                task.cancel()  # Gọi `task.cancel` để thực hiện chức năng tương ứng trong `event_stream`.
            try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `event_stream`.
                await task  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `event_stream`.
            except asyncio.CancelledError:  # Bắt lỗi `asyncio.CancelledError` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `event_stream`.
                pass  # Giữ khối lệnh rỗng làm chỗ dự phòng; hiện tại không thực hiện thao tác nào trong `event_stream`.
            except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `event_stream`.
                pass  # Giữ khối lệnh rỗng làm chỗ dự phòng; hiện tại không thực hiện thao tác nào trong `event_stream`.
            log_process_memory("chat_stream_done" if completed else "chat_stream_closed")  # Đo thêm sau khi dọn body/task, thay vì chỉ mốc middleware ngay sau header.
            logger.info("[STREAM_END] completed=%s deltas=%d elapsed_ms=%d", completed, delta_index, (time.perf_counter() - bat_dau_stream) * 1000)  # MỚI: chỉ ghi con số.

    # StreamingResponse biến event_stream thành HTTP stream; định dạng SSE cho
    # phép frontend nhận meta/token/final theo từng sự kiện.
    return StreamingResponse(  # Trả `StreamingResponse(` về cho nơi gọi hàm làm kết quả đầu ra trong `chat_stream`.
        event_stream(),  # Gọi `event_stream` để thực hiện chức năng tương ứng trong `chat_stream`.
        media_type="application/x-ndjson; charset=utf-8",  # Gán giá trị `"application/x-ndjson; charset=utf-8"` vào biến `media_type` để dùng ở các bước tiếp theo trong `chat_stream`.
        headers={  # Gán giá trị `{` vào biến `headers` để dùng ở các bước tiếp theo trong `chat_stream`.
            "Cache-Control": "no-cache, no-store, must-revalidate, no-transform",  # Thiết lập trường `Cache-Control` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat_stream`.
            "X-Accel-Buffering": "no",  # Thiết lập trường `X-Accel-Buffering` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat_stream`.
            "Connection": "keep-alive",  # Thiết lập trường `Connection` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `chat_stream`.
        },  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat_stream`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `chat_stream`.


# -----------------------------------------------------------------------------
# ENDPOINT 3 — PHÂN TÍCH ẢNH (/api/vision)
# Nhận ảnh dạng base64, kiểm tra an toàn rồi gửi ảnh + câu hỏi tới model vision.
# -----------------------------------------------------------------------------
@app.post("/api/vision", response_model=VisionResponse)  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def vision(  # Khai báo hàm `vision` để xử lý chức năng `vision` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `vision`.
    request: VisionRequest,  # Tham số `request` nhận dữ liệu kiểu `VisionRequest` từ nơi gọi hàm trong `vision`.
    http_request: Request,  # Tham số `http_request` nhận dữ liệu kiểu `Request` từ nơi gọi hàm trong `vision`.
) -> VisionResponse:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `VisionResponse` trong `vision`.
    auth_username, _auth_account = _require_account(http_request, consume_question=True)  # Thực hiện phần biểu thức/lệnh `auth_username, _auth_account = _require_account(http_request,...` trong luồng xử lý này trong `vision`.
    request.client_id = _account_memory_id(auth_username)  # Gán giá trị `_account_memory_id(auth_username)` vào biến `request.client_id` để dùng ở các bước tiếp theo trong `vision`.
    # Đặt xưng hô cố định cho request chat có ảnh (giống bên chat chữ).
    set_fixed_address(request.addressing_mode, request.han_calls_user, request.user_calls_han)  # Gọi `set_fixed_address` để thực hiện chức năng tương ứng trong `vision`.

    if not API_KEYS and not GEMINI_SERVICE.configured:  # Chỉ báo 503 khi cả Groq lẫn Gemini đều chưa có key, để Gemini còn gánh được ảnh.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `vision`.
            status_code=503,  # Gán giá trị `503` vào biến `status_code` để dùng ở các bước tiếp theo trong `vision`.
            detail="Chưa cấu hình Groq API key nên Hân chưa xem được camera lúc này.",  # Gán giá trị `"Chưa cấu hình Groq API key nên Hân chưa xem ...` vào biến `detail` để dùng ở các bước tiếp theo trong `vision`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.

    begin_request_budget(max_calls=12, seconds=45)  # Ngân sách riêng cho một lượt ảnh: tối đa 12 lần gọi model và 45 giây, tránh một ảnh treo giữ chỗ lâu.
    # Chuẩn hóa dữ liệu ảnh đầu vào: nếu đã là Data URL thì giữ tiền tố MIME;
    # nếu chỉ là base64 thô thì phần code sau sẽ bổ sung định dạng phù hợp.
    raw_b64 = request.image_base64.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `raw_b64` trong `vision`.
    if raw_b64.startswith("data:"):  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `raw_b64.startswith("data:")` trong `vision`.
        # Đã có sẵn tiền tố data URL hợp lệ -> dùng nguyên văn.
        image_data_url = raw_b64  # Gán giá trị `raw_b64` vào biến `image_data_url` để dùng ở các bước tiếp theo trong `vision`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `vision`.
        image_data_url = f"data:image/jpeg;base64,{raw_b64}"  # Gán giá trị `f"data:image/jpeg;base64,{raw_b64}"` vào biến `image_data_url` để dùng ở các bước tiếp theo trong `vision`.

    caption = request.message.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `caption` trong `vision`.

    if request.live_session_id:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `request.live_session_id` trong `vision`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `vision`.
            live_ctx = live_context_text(request.live_session_id, auth_username)  # Gán giá trị `live_context_text(request.live_session_id, au...` vào biến `live_ctx` để dùng ở các bước tiếp theo trong `vision`.
            if live_ctx:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `live_ctx` trong `vision`.
                caption = ((caption + "\n") if caption else "") + "[LIVE WORLD MODEL — metadata, không thay thế bằng chứng trong ảnh] " + live_ctx  # Gán giá trị `((caption + "\n") if caption else "") + "[LIV...` vào biến `caption` để dùng ở các bước tiếp theo trong `vision`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `vision`.
            logger.warning('[VISION][LIVE_CONTEXT_READ_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    client_ip = (  # Gán giá trị `(` vào biến `client_ip` để dùng ở các bước tiếp theo trong `vision`.
        http_request.client.host  # Thực hiện phần biểu thức/lệnh `http_request.client.host` trong luồng xử lý này trong `vision`.
        if http_request.client  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `http_request.client` trong `vision`.
        else "unknown"  # Thực hiện phần biểu thức/lệnh `else "unknown"` trong luồng xử lý này trong `vision`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.

    # Đánh giá phần chú thích/câu hỏi đi kèm ảnh trước khi gọi model vision.
    # Hàm đồng bộ được chạy trong thread để không chặn event loop của FastAPI.
    assessment = await asyncio.to_thread(assess_crisis, caption) if caption else {  # Chạy hàm đồng bộ trong luồng phụ để không chặn vòng lặp async trong `vision`.
        "level": "none",  # Thiết lập trường `level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `vision`.
        "alert": False,  # Thiết lập trường `alert` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `vision`.
        "matched": [],  # Thiết lập trường `matched` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `vision`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.

    if assessment["alert"]:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `assessment["alert"]` trong `vision`.
        await asyncio.to_thread(  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `vision`.
            write_alert,  # Đưa tên/giá trị `write_alert` vào danh sách tham số hoặc cấu trúc đang khai báo trong `vision`.
            caption,  # Đưa tên/giá trị `caption` vào danh sách tham số hoặc cấu trúc đang khai báo trong `vision`.
            assessment,  # Đưa tên/giá trị `assessment` vào danh sách tham số hoặc cấu trúc đang khai báo trong `vision`.
            client_ip=client_ip,  # Gán giá trị `client_ip` vào biến `client_ip` để dùng ở các bước tiếp theo trong `vision`.
            client_id=request.client_id,  # Gán giá trị `request.client_id` vào biến `client_id` để dùng ở các bước tiếp theo trong `vision`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.

    used_vision_model = VISION_MODEL_NAME  # Gán giá trị `VISION_MODEL_NAME` vào biến `used_vision_model` để dùng ở các bước tiếp theo trong `vision`.
    # Chọn model/prompt theo mức đánh giá: nhánh khẩn cấp phải ưu tiên thông
    # điệp an toàn; các trường hợp còn lại mới đi theo xử lý phân tích ảnh.
    if assessment["level"] == "immediate":  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `assessment["level"] == "immediate"` trong `vision`.
        answer = IMMEDIATE_SAFETY_MESSAGE  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `vision`.
    else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `vision`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `vision`.
            vision_memory = await asyncio.to_thread(get_user_memory, request.client_id)  # Lấy trí nhớ người dùng cho luồng ảnh.
            if caption:  # Chỉ gắn vườn khi người dùng có gõ chữ (khung webcam im lặng thì bỏ qua để khỏi nhắc lặp).
                await _gan_ngu_canh_vuon(vision_memory, caption, request.client_id)  # Gắn vườn vào trí nhớ luồng ảnh.
            answer, used_vision_model = await generate_vision_answer(  # Thực hiện phần biểu thức/lệnh `answer, used_vision_model = await generate_vision_answer(` trong luồng xử lý này trong `vision`.
                image_data_url=image_data_url,  # Gán giá trị `image_data_url` vào biến `image_data_url` để dùng ở các bước tiếp theo trong `vision`.
                caption=caption,  # Gán giá trị `caption` vào biến `caption` để dùng ở các bước tiếp theo trong `vision`.
                persona_type=request.persona_type,  # Gán giá trị `request.persona_type` vào biến `persona_type` để dùng ở các bước tiếp theo trong `vision`.
                persona_id=request.persona_id,  # Gán giá trị `request.persona_id` vào biến `persona_id` để dùng ở các bước tiếp theo trong `vision`.
                persona_instruction=request.persona_instruction,  # Gán giá trị `request.persona_instruction` vào biến `persona_instruction` để dùng ở các bước tiếp theo trong `vision`.
                memory=vision_memory,  # Gán giá trị `vision_memory` vào biến `memory` để dùng ở các bước tiếp theo trong `vision`.
                crisis_level=assessment["level"],  # Gán giá trị `assessment["level"]` vào biến `crisis_level` để dùng ở các bước tiếp theo trong `vision`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `vision`.
            logger.warning('[VISION][GENERATE_ANSWER_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.
            answer = (  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `vision`.
                "Hân bị lỗi kết nối lúc xử lý ảnh nên chưa xem được 🥺|||"  # Một phần của chuỗi văn bản (prompt/thông báo) ghép nối với các dòng kế bên.
                "Cậu gửi lại ảnh giúp Hân xíu nha!"  # Một phần của chuỗi văn bản (prompt/thông báo) ghép nối với các dòng kế bên.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.

        if assessment["level"] in ("high", "elevated", "distress") and answer:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `assessment["level"] in ("high", "elevated", "distress") and answer` trong `vision`.
            answer = re.sub(r"\s*\|\|\|\s*", " ", answer).strip()  # Dùng biểu thức chính quy để thay thế/làm sạch nội dung rồi lưu kết quả vào `answer` trong `vision`.

    # DỖ DÀNH cho Live/camera: cùng quy tắc như chat chữ. Bọc try: lỗi gì cũng giữ nguyên câu trả lời.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `vision`.
        _v_text = request.message.split("[LIVE")[0].strip()  # lời thật của người dùng, bỏ ghi chú kỹ thuật của Live
        _v_recent = (await asyncio.to_thread(get_user_memory, request.client_id)).get("recent") or []  # lịch sử gần nhất
        _v_addr = _FIXED_ADDRESS.get() or {}  # xưng hô cố định người dùng đã chọn (nếu có)
        answer = hau_kiem_do_danh(  # làm sạch câu trả lời theo chế độ dỗ dành
            answer,  # câu trả lời của model
            _v_text,  # lời người dùng
            recent=_v_recent,  # lịch sử gần nhất
            crisis_level=assessment.get("level", "none"),  # mức an toàn
            me=str(_v_addr.get("self") or "Hân"),  # cách Hân tự xưng
            you=str(_v_addr.get("you") or "cậu"),  # cách gọi người dùng
            persona_id=request.persona_id,  # tính cách hiện tại để dỗ đúng giọng
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `vision`.
        logger.warning("[DO_DANH][VISION] lỗi chế độ dỗ dành, giữ nguyên câu trả lời", exc_info=True)  # ghi lỗi để sửa

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `vision`.
        await asyncio.to_thread(  # Chờ thao tác bất đồng bộ hoàn tất rồi mới chạy tiếp, tránh dùng kết quả khi chưa sẵn sàng trong `vision`.
            remember_user,  # Đưa tên/giá trị `remember_user` vào danh sách tham số hoặc cấu trúc đang khai báo trong `vision`.
            request.client_id,  # Thực hiện phần biểu thức/lệnh `request.client_id` trong luồng xử lý này trong `vision`.
            "[Ảnh từ webcam Phiên Live] " + (caption or "(không có chú thích)"),  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `vision`.
            answer,  # Đưa tên/giá trị `answer` vào danh sách tham số hoặc cấu trúc đang khai báo trong `vision`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `vision`.
        logger.warning('[MEMORY][WRITE_FAILED][VISION] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    detected_emotion, cleaned_answer = extract_skin_marker(answer)  # Thực hiện phần biểu thức/lệnh `detected_emotion, cleaned_answer = extract_skin_marker(answer)` trong luồng xử lý này trong `vision`.
    answer = cleaned_answer or answer  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `vision`.
    if PLAIN_TEXT_CHAT:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `PLAIN_TEXT_CHAT` trong `vision`.
        answer = lam_sach_van_ban_chat(answer) or answer     # đường chat có ảnh cũng phải hiện chữ thuần
    emotion = detected_emotion or infer_skin_emotion(caption)  # Gán giá trị `detected_emotion or infer_skin_emotion(caption)` vào biến `emotion` để dùng ở các bước tiếp theo trong `vision`.
    if emotion not in SKIN_EMOTIONS:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `emotion not in SKIN_EMOTIONS` trong `vision`.
        emotion = "default"  # Gán giá trị `"default"` vào biến `emotion` để dùng ở các bước tiếp theo trong `vision`.
    try:  # lượt đang dỗ thì không để avatar làm mặt vui
        if phat_hien_nhu_cau_do_danh(request.message, None, assessment.get("level", "none"))["can_do"] and emotion in ("laugh", "silly", "happy", "cute", "proud"):  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `phat_hien_nhu_cau_do_danh(request.message, None, ass...` trong `vision`.
            emotion = "sad"  # đổi sang biểu cảm buồn
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `vision`.
        pass  # lỗi thì giữ nguyên biểu cảm cũ

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `vision`.
        _record_emotion_for_account(auth_username, caption, assessment.get("level", "none"))  # Gọi `_record_emotion_for_account` để thực hiện chức năng tương ứng trong `vision`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `vision`.
        logger.warning('[AUTH][EMOTION_RECORD_FAILED][VISION] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    if request.conversation_id:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `request.conversation_id` trong `vision`.
        try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `vision`.
            user_text = request.message.strip() or "📷 [Ảnh từ camera]"  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `user_text` trong `vision`.
            CONVERSATION_HISTORY.append_message(auth_username, request.conversation_id, "user", user_text)  # Gọi `CONVERSATION_HISTORY.append_message` để thực hiện chức năng tương ứng trong `vision`.
            CONVERSATION_HISTORY.append_message(auth_username, request.conversation_id, "assistant", answer or FALLBACK_RESPONSE)  # Gọi `CONVERSATION_HISTORY.append_message` để thực hiện chức năng tương ứng trong `vision`.
        except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `vision`.
            logger.warning('[CONVERSATION][WRITE_FAILED][VISION] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    return VisionResponse(  # Trả `VisionResponse(` về cho nơi gọi hàm làm kết quả đầu ra trong `vision`.
        reply=answer or FALLBACK_RESPONSE,  # Gán giá trị `answer or FALLBACK_RESPONSE` vào biến `reply` để dùng ở các bước tiếp theo trong `vision`.
        emotion=emotion,  # Gán giá trị `emotion` vào biến `emotion` để dùng ở các bước tiếp theo trong `vision`.
        model=used_vision_model,  # Gán giá trị `used_vision_model` vào biến `model` để dùng ở các bước tiếp theo trong `vision`.
        safety_level=assessment["level"],  # Gán giá trị `assessment["level"]` vào biến `safety_level` để dùng ở các bước tiếp theo trong `vision`.
        crisis_alert=assessment["alert"],  # Gán giá trị `assessment["alert"]` vào biến `crisis_alert` để dùng ở các bước tiếp theo trong `vision`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `vision`.


# Đuôi file suy ra từ mime_type trình duyệt gửi lên — Groq Whisper cần tên
# file có đuôi hợp lệ để tự nhận diện định dạng audio (không bắt buộc phải
# đúng 100% nhưng nên khớp để tránh lỗi decode).
_STT_EXT_BY_MIME = {  # Gán giá trị `{` vào biến `_STT_EXT_BY_MIME` để dùng ở các bước tiếp theo.
    "audio/webm": "webm",  # Thiết lập trường `audio/webm` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/ogg": "ogg",  # Thiết lập trường `audio/ogg` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/ogg; codecs=opus": "ogg",  # Thiết lập trường `audio/ogg; codecs=opus` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/mp4": "m4a",  # Thiết lập trường `audio/mp4` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/m4a": "m4a",  # Thiết lập trường `audio/m4a` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/mpeg": "mp3",  # Thiết lập trường `audio/mpeg` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/mp3": "mp3",  # Thiết lập trường `audio/mp3` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/wav": "wav",  # Thiết lập trường `audio/wav` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/x-wav": "wav",  # Thiết lập trường `audio/x-wav` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
    "audio/wave": "wav",  # Thiết lập trường `audio/wave` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu.
}  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


# -----------------------------------------------------------------------------
# ENDPOINT 4 — SPEECH TO TEXT (/api/stt)
# Chuyển âm thanh người dùng gửi lên thành transcript dạng văn bản.
# -----------------------------------------------------------------------------
@app.post("/api/stt", response_model=STTResponse)  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def speech_to_text(  # Khai báo hàm `speech_to_text` để xử lý chức năng `speech_to_text` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `speech_to_text`.
    request: STTRequest,  # Tham số `request` nhận dữ liệu kiểu `STTRequest` từ nơi gọi hàm trong `speech_to_text`.
    http_request: Request,  # Tham số `http_request` nhận dữ liệu kiểu `Request` từ nơi gọi hàm trong `speech_to_text`.
) -> STTResponse:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `STTResponse` trong `speech_to_text`.
    # consume_question=False: nghe giọng nói chỉ để lấy text, KHÔNG trừ
    # lượt câu hỏi của user — lượt câu hỏi sẽ bị trừ khi text đó được gửi
    # thật sự tới /api/chat.
    auth_username, _auth_account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `auth_username, _auth_account = _require_account(http_request,...` trong luồng xử lý này trong `speech_to_text`.

    if not API_KEYS:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not API_KEYS` trong `speech_to_text`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `speech_to_text`.
            status_code=503,  # Gán giá trị `503` vào biến `status_code` để dùng ở các bước tiếp theo trong `speech_to_text`.
            detail="Chưa cấu hình Groq API key nên Hân chưa nghe được giọng nói lúc này.",  # Gán giá trị `"Chưa cấu hình Groq API key nên Hân chưa nghe...` vào biến `detail` để dùng ở các bước tiếp theo trong `speech_to_text`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `speech_to_text`.

    # Tách Data URL nếu có rồi giải mã base64 thành bytes; dữ liệu rỗng hoặc
    # base64 lỗi sẽ bị từ chối trước khi gửi sang dịch vụ nhận dạng giọng nói.
    raw_b64 = request.audio_base64.strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `raw_b64` trong `speech_to_text`.
    if raw_b64.startswith("data:") and "," in raw_b64:  # Kiểm tra một giá trị có nằm trong tập/danh sách hay không; điều kiện là `raw_b64.startswith("data:") and "," in raw_b64` trong `speech_to_text`.
        raw_b64 = raw_b64.split(",", 1)[1]  # Gán giá trị `raw_b64.split(",", 1)[1]` vào biến `raw_b64` để dùng ở các bước tiếp theo trong `speech_to_text`.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `speech_to_text`.
        audio_bytes = base64.b64decode(raw_b64)  # Gán giá trị `base64.b64decode(raw_b64)` vào biến `audio_bytes` để dùng ở các bước tiếp theo trong `speech_to_text`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `speech_to_text`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `speech_to_text`.
            status_code=400,  # Gán giá trị `400` vào biến `status_code` để dùng ở các bước tiếp theo trong `speech_to_text`.
            detail="Dữ liệu âm thanh không hợp lệ (giải mã base64 thất bại).",  # Gán giá trị `"Dữ liệu âm thanh không hợp lệ (giải mã base6...` vào biến `detail` để dùng ở các bước tiếp theo trong `speech_to_text`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `speech_to_text`.

    if not audio_bytes:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not audio_bytes` trong `speech_to_text`.
        raise HTTPException(status_code=400, detail="File âm thanh rỗng.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `speech_to_text`.

    mime_key = request.mime_type.strip().lower()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `mime_key` trong `speech_to_text`.
    ext = _STT_EXT_BY_MIME.get(mime_key, "webm")  # Lấy giá trị của khóa/thuộc tính; có thể dùng giá trị mặc định nếu không tìm thấy trong `speech_to_text`.
    filename = f"voice.{ext}"  # Gán giá trị `f"voice.{ext}"` vào biến `filename` để dùng ở các bước tiếp theo trong `speech_to_text`.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `speech_to_text`.
        # Gửi file âm thanh tới model STT qua key_manager để được quản lý key,
        # timeout và lỗi provider thống nhất với các lời gọi AI khác.
        response = await key_manager.execute(  # Lưu kết quả xử lý vào `response` để trả về hoặc dùng ở bước tiếp theo trong `speech_to_text`.
            lambda client: client.audio.transcriptions.create(  # Thực hiện phần biểu thức/lệnh `lambda client: client.audio.transcriptions.create(` trong luồng xử lý này trong `speech_to_text`.
                file=(filename, audio_bytes),  # Gán giá trị `(filename, audio_bytes)` vào biến `file` để dùng ở các bước tiếp theo trong `speech_to_text`.
                model=STT_MODEL_NAME,  # Gán giá trị `STT_MODEL_NAME` vào biến `model` để dùng ở các bước tiếp theo trong `speech_to_text`.
                language="vi",  # Gán giá trị `"vi"` vào biến `language` để dùng ở các bước tiếp theo trong `speech_to_text`.
                response_format="verbose_json",  # Gán giá trị `"verbose_json"` vào biến `response_format` để dùng ở các bước tiếp theo trong `speech_to_text`.
                temperature=0.0,  # Gán giá trị `0.0` vào biến `temperature` để dùng ở các bước tiếp theo trong `speech_to_text`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `speech_to_text`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `speech_to_text`.
    except Exception as error:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `speech_to_text`.
        _log_groq_error(error)  # Gọi `_log_groq_error` để thực hiện chức năng tương ứng trong `speech_to_text`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `speech_to_text`.
            status_code=502,  # Gán giá trị `502` vào biến `status_code` để dùng ở các bước tiếp theo trong `speech_to_text`.
            detail="Hân bị lỗi kết nối lúc nghe giọng nói, cậu thử lại giúp Hân nhé.",  # Gán giá trị `"Hân bị lỗi kết nối lúc nghe giọng nói, cậu t...` vào biến `detail` để dùng ở các bước tiếp theo trong `speech_to_text`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `speech_to_text`.

    if isinstance(response, str):  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `isinstance(response, str)` trong `speech_to_text`.
        # key_manager hết key khả dụng / trả về FALLBACK_RESPONSE dạng str.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `speech_to_text`.
            status_code=502,  # Gán giá trị `502` vào biến `status_code` để dùng ở các bước tiếp theo trong `speech_to_text`.
            detail="Hân chưa nghe rõ, cậu thử lại giúp Hân nhé.",  # Gán giá trị `"Hân chưa nghe rõ, cậu thử lại giúp Hân nhé."` vào biến `detail` để dùng ở các bước tiếp theo trong `speech_to_text`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `speech_to_text`.

    text = str(getattr(response, "text", "") or "").strip()  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `text` trong `speech_to_text`.
    language = getattr(response, "language", None)  # Gán giá trị `getattr(response, "language", None)` vào biến `language` để dùng ở các bước tiếp theo trong `speech_to_text`.

    if not text:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not text` trong `speech_to_text`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `speech_to_text`.
            status_code=422,  # Gán giá trị `422` vào biến `status_code` để dùng ở các bước tiếp theo trong `speech_to_text`.
            detail="Hân chưa nghe được nội dung gì rõ ràng, cậu nói lại giúp Hân nha.",  # Gán giá trị `"Hân chưa nghe được nội dung gì rõ ràng, cậu ...` vào biến `detail` để dùng ở các bước tiếp theo trong `speech_to_text`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `speech_to_text`.

    logger.info(  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `speech_to_text`.
        "[STT] username=%s model=%s chars=%d",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `speech_to_text`.
        auth_username,  # Đưa tên/giá trị `auth_username` vào danh sách tham số hoặc cấu trúc đang khai báo trong `speech_to_text`.
        STT_MODEL_NAME,  # Đưa tên/giá trị `STT_MODEL_NAME` vào danh sách tham số hoặc cấu trúc đang khai báo trong `speech_to_text`.
        len(text),  # Gọi `len` để thực hiện chức năng tương ứng trong `speech_to_text`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `speech_to_text`.

    return STTResponse(text=text, language=language, model=STT_MODEL_NAME)  # Trả `STTResponse(text=text, language=language, model=STT_MODEL...` về cho nơi gọi hàm làm kết quả đầu ra trong `speech_to_text`.



# -----------------------------------------------------------------------------
# ENDPOINT 5 — PHÂN TÍCH QUAN HỆ (/api/relationship/analyze)
# Route xác thực, kiểm tra ảnh mã hóa rồi giao phần phân tích cho module quan hệ.
# -----------------------------------------------------------------------------
@app.post("/api/relationship/analyze", response_model=KetQuaPhanTichQuanHe)  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def phan_tich_quan_he(  # Khai báo hàm `phan_tich_quan_he` để xử lý chức năng `phan_tich_quan_he` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `phan_tich_quan_he`.
    request: YeuCauPhanTichQuanHe,  # Tham số `request` nhận dữ liệu kiểu `YeuCauPhanTichQuanHe` từ nơi gọi hàm trong `phan_tich_quan_he`.
    http_request: Request,  # Tham số `http_request` nhận dữ liệu kiểu `Request` từ nơi gọi hàm trong `phan_tich_quan_he`.
) -> KetQuaPhanTichQuanHe:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `KetQuaPhanTichQuanHe` trong `phan_tich_quan_he`.
    ten_tai_khoan, _tai_khoan = _require_account(http_request, consume_question=True)  # Thực hiện phần biểu thức/lệnh `ten_tai_khoan, _tai_khoan = _require_account(http_request, co...` trong luồng xử lý này trong `phan_tich_quan_he`.
    kiem_tra_du_lieu_anh_ma_hoa(request.anh_du_lieu)  # Gọi `kiem_tra_du_lieu_anh_ma_hoa` để thực hiện chức năng tương ứng trong `phan_tich_quan_he`.
    return await BO_PHAN_QUAN_HE.phan_tich_anh(  # Trả `await BO_PHAN_QUAN_HE.phan_tich_anh(` về cho nơi gọi hàm làm kết quả đầu ra trong `phan_tich_quan_he`.
        anh_du_lieu=request.anh_du_lieu,  # Gán giá trị `request.anh_du_lieu` vào biến `anh_du_lieu` để dùng ở các bước tiếp theo trong `phan_tich_quan_he`.
        boi_canh=request.boi_canh,  # Gán giá trị `request.boi_canh` vào biến `boi_canh` để dùng ở các bước tiếp theo trong `phan_tich_quan_he`.
        ten_tai_khoan=ten_tai_khoan,  # Gán giá trị `ten_tai_khoan` vào biến `ten_tai_khoan` để dùng ở các bước tiếp theo trong `phan_tich_quan_he`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `phan_tich_quan_he`.


# -----------------------------------------------------------------------------
# ENDPOINT 6 — TẬP DƯỢT / MÔ PHỎNG (/api/simulation)
# Route xác thực và chuyển dữ liệu tình huống sang bộ phận xử lý quan hệ.
# -----------------------------------------------------------------------------
@app.post("/api/simulation", response_model=KetQuaTapDuot)  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def tap_duot(  # Khai báo hàm `tap_duot` để xử lý chức năng `tap_duot` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `tap_duot`.
    request: YeuCauTapDuot,  # Tham số `request` nhận dữ liệu kiểu `YeuCauTapDuot` từ nơi gọi hàm trong `tap_duot`.
    http_request: Request,  # Tham số `http_request` nhận dữ liệu kiểu `Request` từ nơi gọi hàm trong `tap_duot`.
) -> KetQuaTapDuot:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `KetQuaTapDuot` trong `tap_duot`.
    ten_tai_khoan, _tai_khoan = _require_account(http_request, consume_question=True)  # Thực hiện phần biểu thức/lệnh `ten_tai_khoan, _tai_khoan = _require_account(http_request, co...` trong luồng xử lý này trong `tap_duot`.
    return await BO_PHAN_QUAN_HE.tap_duot(  # Trả `await BO_PHAN_QUAN_HE.tap_duot(` về cho nơi gọi hàm làm kết quả đầu ra trong `tap_duot`.
        ten_tai_khoan=ten_tai_khoan,  # Gán giá trị `ten_tai_khoan` vào biến `ten_tai_khoan` để dùng ở các bước tiếp theo trong `tap_duot`.
        ten_doi_tuong=request.ten_doi_tuong,  # Gán giá trị `request.ten_doi_tuong` vào biến `ten_doi_tuong` để dùng ở các bước tiếp theo trong `tap_duot`.
        tin_nhan_thu=request.tin_nhan_thu,  # Gán giá trị `request.tin_nhan_thu` vào biến `tin_nhan_thu` để dùng ở các bước tiếp theo trong `tap_duot`.
        du_lieu_tham_chieu=request.du_lieu_tham_chieu,  # Gán giá trị `request.du_lieu_tham_chieu` vào biến `du_lieu_tham_chieu` để dùng ở các bước tiếp theo trong `tap_duot`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `tap_duot`.


# -----------------------------------------------------------------------------
# ENDPOINT 7 — TEXT TO SPEECH (/api/tts)
# Chuyển văn bản thành âm thanh MP3; hỗ trợ giọng đọc thường và giọng kể chuyện.
# -----------------------------------------------------------------------------
@app.post("/api/tts")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def text_to_speech(request: TTSRequest, http_request: Request) -> Response:  # Khai báo hàm `text_to_speech` để xử lý chức năng `text_to_speech` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `text_to_speech`.
    _require_account(http_request)  # Gọi `_require_account` để thực hiện chức năng tương ứng trong `text_to_speech`.
    if not EDGE_TTS_AVAILABLE:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not EDGE_TTS_AVAILABLE` trong `text_to_speech`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `text_to_speech`.
            status_code=503,  # Gán giá trị `503` vào biến `status_code` để dùng ở các bước tiếp theo trong `text_to_speech`.
            detail=(  # Gán giá trị `(` vào biến `detail` để dùng ở các bước tiếp theo trong `text_to_speech`.
                "Chưa cài thư viện edge-tts trên server nên Hân chưa đọc "  # Một phần của chuỗi văn bản (prompt/thông báo) ghép nối với các dòng kế bên.
                "được câu trả lời. Hãy chạy: pip install edge-tts"  # Một phần của chuỗi văn bản (prompt/thông báo) ghép nối với các dòng kế bên.
            ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.

    # VoiceEngine suy ra/chuẩn hóa cảm xúc và phần văn bản cần đọc; bước này
    # quyết định phong cách đọc trước khi làm sạch dấu/ký hiệu không cần phát âm.
    emotion, voice_text = VOICE_ENGINE.resolve_emotion(  # Thực hiện phần biểu thức/lệnh `emotion, voice_text = VOICE_ENGINE.resolve_emotion(` trong luồng xử lý này trong `text_to_speech`.
        request.text,  # Thực hiện phần biểu thức/lệnh `request.text` trong luồng xử lý này trong `text_to_speech`.
        request.emotion,  # Thực hiện phần biểu thức/lệnh `request.emotion` trong luồng xử lý này trong `text_to_speech`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
    cleaned_text = VOICE_ENGINE.clean_text(voice_text)  # Gán giá trị `VOICE_ENGINE.clean_text(voice_text)` vào biến `cleaned_text` để dùng ở các bước tiếp theo trong `text_to_speech`.
    if not cleaned_text:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not cleaned_text` trong `text_to_speech`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `text_to_speech`.
            status_code=422,  # Gán giá trị `422` vào biến `status_code` để dùng ở các bước tiếp theo trong `text_to_speech`.
            detail="Không có nội dung hợp lệ để Hân đọc thành tiếng.",  # Gán giá trị `"Không có nội dung hợp lệ để Hân đọc thành ti...` vào biến `detail` để dùng ở các bước tiếp theo trong `text_to_speech`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.

    # STORY VOICE V4: client có thể bật rõ mode/storytelling; đồng thời backend
    # tự nhận diện truyện khi frontend cũ chỉ gửi text. Đây là nhánh riêng,
    # không thay đổi API /api/tts cũ.
    story_mode = bool(request.storytelling) or str(request.mode or "").strip().lower() in {  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `story_mode` trong `text_to_speech`.
        "story", "storytelling", "ke_chuyen", "kể chuyện"  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `text_to_speech`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
    if not story_mode and request.story_genre:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not story_mode and request.story_genre` trong `text_to_speech`.
        story_mode = True  # Gán giá trị `True` vào biến `story_mode` để dùng ở các bước tiếp theo trong `text_to_speech`.
    if not story_mode:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not story_mode` trong `text_to_speech`.
        story_mode = nhan_dien_van_ban_ke_chuyen(cleaned_text)  # Gán giá trị `nhan_dien_van_ban_ke_chuyen(cleaned_text)` vào biến `story_mode` để dùng ở các bước tiếp theo trong `text_to_speech`.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `text_to_speech`.
        # Chế độ kể chuyện dùng kế hoạch đọc chia đơn vị/đoạn và bộ tổng hợp riêng;
        # chế độ thường gọi synthesize() để tạo một lượt âm thanh tiêu chuẩn.
        if story_mode:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `story_mode` trong `text_to_speech`.
            story_plan = tao_ke_hoach_giong_doc(  # Gán giá trị `tao_ke_hoach_giong_doc(` vào biến `story_plan` để dùng ở các bước tiếp theo trong `text_to_speech`.
                cleaned_text,  # Đưa tên/giá trị `cleaned_text` vào danh sách tham số hoặc cấu trúc đang khai báo trong `text_to_speech`.
                genre=(request.story_genre or None),  # Gán giá trị `(request.story_genre or None)` vào biến `genre` để dùng ở các bước tiếp theo trong `text_to_speech`.
                max_units=VOICE_ENGINE.max_units_per_reply,  # Gán giá trị `VOICE_ENGINE.max_units_per_reply` vào biến `max_units` để dùng ở các bước tiếp theo trong `text_to_speech`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
            audio_bytes, style, story_meta = await VOICE_ENGINE.synthesize_story(  # Thực hiện phần biểu thức/lệnh `audio_bytes, style, story_meta = await VOICE_ENGINE.synthesiz...` trong luồng xử lý này trong `text_to_speech`.
                cleaned_text,  # Đưa tên/giá trị `cleaned_text` vào danh sách tham số hoặc cấu trúc đang khai báo trong `text_to_speech`.
                story_plan=story_plan,  # Gán giá trị `story_plan` vào biến `story_plan` để dùng ở các bước tiếp theo trong `text_to_speech`.
                requested_emotion=emotion,  # Gán giá trị `emotion` vào biến `requested_emotion` để dùng ở các bước tiếp theo trong `text_to_speech`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
        else:  # Xử lý trường hợp còn lại khi các nhánh điều kiện phía trên đều không đúng trong `text_to_speech`.
            audio_bytes, style = await VOICE_ENGINE.synthesize(  # Thực hiện phần biểu thức/lệnh `audio_bytes, style = await VOICE_ENGINE.synthesize(` trong luồng xử lý này trong `text_to_speech`.
                cleaned_text,  # Đưa tên/giá trị `cleaned_text` vào danh sách tham số hoặc cấu trúc đang khai báo trong `text_to_speech`.
                requested_emotion=emotion,  # Gán giá trị `emotion` vào biến `requested_emotion` để dùng ở các bước tiếp theo trong `text_to_speech`.
            )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
            story_meta = {  # Gán giá trị `{` vào biến `story_meta` để dùng ở các bước tiếp theo trong `text_to_speech`.
                "storytelling": False,  # Thiết lập trường `storytelling` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `text_to_speech`.
                "genre": None,  # Thiết lập trường `genre` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `text_to_speech`.
                "tone": None,  # Thiết lập trường `tone` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `text_to_speech`.
                "units": 1,  # Thiết lập trường `units` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `text_to_speech`.
                "merged_with_ffmpeg": False,  # Thiết lập trường `merged_with_ffmpeg` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `text_to_speech`.
                "crossfade": False,  # Thiết lập trường `crossfade` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `text_to_speech`.
                "voice": VOICE_ENGINE.voice,  # Thiết lập trường `voice` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `text_to_speech`.
            }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
    except asyncio.TimeoutError:  # Bắt lỗi `asyncio.TimeoutError` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `text_to_speech`.
        logger.info("[TTS][QUEUE_BUSY] synth_limit=%s wait_seconds=%s", VOICE_ENGINE.max_concurrent_syntheses, VOICE_ENGINE.synth_queue_wait_seconds)  # Ghi log để theo dõi hoạt động hoặc lỗi; thường không làm thay đổi nội dung trả lời trong `text_to_speech`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `text_to_speech`.
            status_code=503,  # Gán giá trị `503` vào biến `status_code` để dùng ở các bước tiếp theo trong `text_to_speech`.
            detail="Hân đang tạo âm thanh cho nhiều người cùng lúc. Tin nhắn chữ vẫn dùng được; bạn thử phát tiếng lại sau nhé.",  # Gán giá trị `"Hân đang tạo âm thanh cho nhiều người cùng l...` vào biến `detail` để dùng ở các bước tiếp theo trong `text_to_speech`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `text_to_speech`.
        logger.warning('[TTS][EDGE_TTS_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `text_to_speech`.
            status_code=502,  # Gán giá trị `502` vào biến `status_code` để dùng ở các bước tiếp theo trong `text_to_speech`.
            detail="Hân chưa đọc được câu này lúc này, cậu thử lại xíu nhé.",  # Gán giá trị `"Hân chưa đọc được câu này lúc này, cậu thử l...` vào biến `detail` để dùng ở các bước tiếp theo trong `text_to_speech`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.

    if not audio_bytes:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not audio_bytes` trong `text_to_speech`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `text_to_speech`.
            status_code=502,  # Gán giá trị `502` vào biến `status_code` để dùng ở các bước tiếp theo trong `text_to_speech`.
            detail="Không tạo được âm thanh cho câu trả lời này.",  # Gán giá trị `"Không tạo được âm thanh cho câu trả lời này."` vào biến `detail` để dùng ở các bước tiếp theo trong `text_to_speech`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.

    # Trả bytes âm thanh với MIME audio/mpeg. Các header X-Han-TTS-* cho phép
    # frontend/DevTools biết voice, cảm xúc, tốc độ và metadata của bản đọc.
    response = Response(  # Lưu kết quả xử lý vào `response` để trả về hoặc dùng ở bước tiếp theo trong `text_to_speech`.
        content=audio_bytes,  # Gán giá trị `audio_bytes` vào biến `content` để dùng ở các bước tiếp theo trong `text_to_speech`.
        media_type="audio/mpeg",  # Gán giá trị `"audio/mpeg"` vào biến `media_type` để dùng ở các bước tiếp theo trong `text_to_speech`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `text_to_speech`.
    # Cho phép DevTools/monitor kiểm tra chính xác voice/acting/story đang dùng.
    response.headers["X-Han-TTS-Voice"] = VOICE_ENGINE.voice  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Voice"] = VOICE_ENGINE.voice` trong luồng xử lý này trong `text_to_speech`.
    response.headers["X-Han-TTS-Emotion"] = style.emotion  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Emotion"] = style.emotion` trong luồng xử lý này trong `text_to_speech`.
    response.headers["X-Han-TTS-Rate"] = style.rate  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Rate"] = style.rate` trong luồng xử lý này trong `text_to_speech`.
    response.headers["X-Han-TTS-Pitch"] = style.pitch  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Pitch"] = style.pitch` trong luồng xử lý này trong `text_to_speech`.
    response.headers["X-Han-TTS-Volume"] = style.volume  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Volume"] = style.volume` trong luồng xử lý này trong `text_to_speech`.
    response.headers["X-Han-TTS-Story"] = "1" if story_meta.get("storytelling") else "0"  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Story"] = "1" if story_meta.get("...` trong luồng xử lý này trong `text_to_speech`.
    response.headers["X-Han-TTS-Story-Genre"] = str(story_meta.get("genre") or "")  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Story-Genre"] = str(story_meta.ge...` trong luồng xử lý này trong `text_to_speech`.
    response.headers["X-Han-TTS-Story-Units"] = str(story_meta.get("units") or 1)  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Story-Units"] = str(story_meta.ge...` trong luồng xử lý này trong `text_to_speech`.
    response.headers["X-Han-TTS-Story-Merged"] = "1" if story_meta.get("merged_with_ffmpeg") else "0"  # Thực hiện phần biểu thức/lệnh `response.headers["X-Han-TTS-Story-Merged"] = "1" if story_met...` trong luồng xử lý này trong `text_to_speech`.
    return response  # Trả `response` về cho nơi gọi hàm làm kết quả đầu ra trong `text_to_speech`.