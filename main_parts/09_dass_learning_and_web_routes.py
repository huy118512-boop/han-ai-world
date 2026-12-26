@app.post("/api/dass21")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def dass21(request: DassRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `dass21` để xử lý chức năng `dass21` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `dass21`.
    auth_username, _auth_account = _require_account(http_request)  # Thực hiện phần biểu thức/lệnh `auth_username, _auth_account = _require_account(http_request)` trong luồng xử lý này trong `dass21`.
    request.client_id = _account_memory_id(auth_username)  # Gán giá trị `_account_memory_id(auth_username)` vào biến `request.client_id` để dùng ở các bước tiếp theo trong `dass21`.
    invalid = [  # Gán giá trị `[` vào biến `invalid` để dùng ở các bước tiếp theo trong `dass21`.
        value  # Đưa tên/giá trị `value` vào danh sách tham số hoặc cấu trúc đang khai báo trong `dass21`.
        for value in request.answers  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `dass21`.
        if not isinstance(value, int) or value < 0 or value > 3  # Kiểm tra dữ liệu có đúng kiểu mong đợi hay không; điều kiện là `not isinstance(value, int) or value < 0 or value > 3` trong `dass21`.
    ]  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `dass21`.

    if invalid:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `invalid` trong `dass21`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `dass21`.
            status_code=422,  # Gán giá trị `422` vào biến `status_code` để dùng ở các bước tiếp theo trong `dass21`.
            detail="Mỗi câu DASS-21 phải có giá trị từ 0 đến 3.",  # Gán giá trị `"Mỗi câu DASS-21 phải có giá trị từ 0 đến 3."` vào biến `detail` để dùng ở các bước tiếp theo trong `dass21`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `dass21`.

    scores = score_dass21(request.answers)  # Gán giá trị `score_dass21(request.answers)` vào biến `scores` để dùng ở các bước tiếp theo trong `dass21`.
    levels = classify_dass21(scores)  # Gán giá trị `classify_dass21(scores)` vào biến `levels` để dùng ở các bước tiếp theo trong `dass21`.
    overall_level = most_severe_level(levels)  # Gán giá trị `most_severe_level(levels)` vào biến `overall_level` để dùng ở các bước tiếp theo trong `dass21`.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `dass21`.
        save_dass_result(request.client_id, scores, levels)  # Gọi `save_dass_result` để thực hiện chức năng tương ứng trong `dass21`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `dass21`.
        logger.warning('[DASS21][SAVE_HISTORY_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.

    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `dass21`.
        history = get_dass_history(request.client_id)  # Gán giá trị `get_dass_history(request.client_id)` vào biến `history` để dùng ở các bước tiếp theo trong `dass21`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `dass21`.
        logger.warning('[DASS21][READ_HISTORY_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.
        history = []  # Gán giá trị `[]` vào biến `history` để dùng ở các bước tiếp theo trong `dass21`.

    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `dass21`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "scores": scores,  # Thiết lập trường `scores` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "levels": levels,  # Thiết lập trường `levels` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "overall_level": overall_level,  # Thiết lập trường `overall_level` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "overall_label": LEVEL_LABELS_VI[overall_level],  # Thiết lập trường `overall_label` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "overall_color": LEVEL_COLORS[overall_level],  # Thiết lập trường `overall_color` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "self_care": get_self_care(overall_level),  # Thiết lập trường `self_care` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "history": history,  # Thiết lập trường `history` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "client_id": request.client_id,  # Thiết lập trường `client_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
        "note": (  # Thiết lập trường `note` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `dass21`.
            "Đây là bảng tự đánh giá/sàng lọc để theo dõi cá nhân, "
            "không phải chẩn đoán y khoa."
        ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `dass21`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `dass21`.


@app.get("/api/dass21/history")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def dass21_history(http_request: Request) -> dict[str, Any]:  # Khai báo hàm `dass21_history` để xử lý chức năng `dass21_history` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `dass21_history`.
    auth_username, _auth_account = _require_account(http_request)  # Thực hiện phần biểu thức/lệnh `auth_username, _auth_account = _require_account(http_request)` trong luồng xử lý này trong `dass21_history`.
    client_id = _account_memory_id(auth_username)  # Gán giá trị `_account_memory_id(auth_username)` vào biến `client_id` để dùng ở các bước tiếp theo trong `dass21_history`.
    try:  # Bắt đầu vùng có thể phát sinh lỗi; lỗi sẽ được xử lý tại các nhánh `except` trong `dass21_history`.
        history = get_dass_history(client_id)  # Gán giá trị `get_dass_history(client_id)` vào biến `history` để dùng ở các bước tiếp theo trong `dass21_history`.
    except Exception:  # Bắt lỗi `Exception` để xử lý sự cố có kiểm soát thay vì làm chương trình dừng đột ngột trong `dass21_history`.
        logger.warning('[DASS21][READ_HISTORY_FAILED] details_redacted')  # Bỏ nội dung chat/lỗi SDK khỏi log chẩn đoán.
        history = []  # Gán giá trị `[]` vào biến `history` để dùng ở các bước tiếp theo trong `dass21_history`.

    return {"ok": True, "client_id": client_id, "history": history}  # Trả `{"ok": True, "client_id": client_id, "history": history}` về cho nơi gọi hàm làm kết quả đầu ra trong `dass21_history`.


@app.post("/api/export-pdf")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
def export_pdf(request: ReportRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `export_pdf` để xử lý chức năng `export_pdf` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `export_pdf`.
    auth_username, _auth_account = _require_account(http_request)  # Thực hiện phần biểu thức/lệnh `auth_username, _auth_account = _require_account(http_request)` trong luồng xử lý này trong `export_pdf`.
    request.client_id = _account_memory_id(auth_username)  # Gán giá trị `_account_memory_id(auth_username)` vào biến `request.client_id` để dùng ở các bước tiếp theo trong `export_pdf`.
    if not REPORTLAB_AVAILABLE:  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not REPORTLAB_AVAILABLE` trong `export_pdf`.
        raise HTTPException(  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `export_pdf`.
            status_code=503,  # Gán giá trị `503` vào biến `status_code` để dùng ở các bước tiếp theo trong `export_pdf`.
            detail="Thiếu reportlab. Hãy cài requirements.txt.",  # Gán giá trị `"Thiếu reportlab. Hãy cài requirements.txt."` vào biến `detail` để dùng ở các bước tiếp theo trong `export_pdf`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.

    now = datetime.now()  # Gán giá trị `datetime.now()` vào biến `now` để dùng ở các bước tiếp theo trong `export_pdf`.
    filename = (  # Gán giá trị `(` vào biến `filename` để dùng ở các bước tiếp theo trong `export_pdf`.
        f"gia_han_report_{now.strftime('%Y%m%d_%H%M%S_%f')}.pdf"  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo trong `export_pdf`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
    path = REPORT_DIR / filename  # Gán giá trị `REPORT_DIR / filename` vào biến `path` để dùng ở các bước tiếp theo trong `export_pdf`.

    font_name = _pdf_font_name()  # Gán giá trị `_pdf_font_name()` vào biến `font_name` để dùng ở các bước tiếp theo trong `export_pdf`.
    pdf = canvas.Canvas(str(path), pagesize=A4)  # Gán giá trị `canvas.Canvas(str(path), pagesize=A4)` vào biến `pdf` để dùng ở các bước tiếp theo trong `export_pdf`.
    width, height = A4  # Thực hiện phần biểu thức/lệnh `width, height = A4` trong luồng xử lý này trong `export_pdf`.

    y = height - 60  # Gán giá trị `height - 60` vào biến `y` để dùng ở các bước tiếp theo trong `export_pdf`.

    pdf.setFillColor(black)  # Gọi `pdf.setFillColor` để thực hiện chức năng tương ứng trong `export_pdf`.
    pdf.setFont(font_name, 16)  # Gọi `pdf.setFont` để thực hiện chức năng tương ứng trong `export_pdf`.
    pdf.drawString(  # Gọi `pdf.drawString` để thực hiện chức năng tương ứng trong `export_pdf`.
        45,  # Đưa tên/giá trị `45` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        y,  # Đưa tên/giá trị `y` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        _pdf_safe_text(request.title),  # Gọi `_pdf_safe_text` để thực hiện chức năng tương ứng trong `export_pdf`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
    y -= 28  # Thực hiện phần biểu thức/lệnh `y -= 28` trong luồng xử lý này trong `export_pdf`.

    pdf.setFont(font_name, 10)  # Gọi `pdf.setFont` để thực hiện chức năng tương ứng trong `export_pdf`.
    pdf.drawString(  # Gọi `pdf.drawString` để thực hiện chức năng tương ứng trong `export_pdf`.
        45,  # Đưa tên/giá trị `45` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        y,  # Đưa tên/giá trị `y` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        _pdf_safe_text(  # Gọi `_pdf_safe_text` để thực hiện chức năng tương ứng trong `export_pdf`.
            "Ngày tạo: "
            + now.strftime("%d/%m/%Y %H:%M")  # Tiếp tục biểu thức nhiều dòng bằng phép toán/điều kiện này trong `export_pdf`.
        ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
    y -= 24  # Thực hiện phần biểu thức/lệnh `y -= 24` trong luồng xử lý này trong `export_pdf`.

    pdf.setFont(font_name, 11)  # Gọi `pdf.setFont` để thực hiện chức năng tương ứng trong `export_pdf`.
    pdf.drawString(  # Gọi `pdf.drawString` để thực hiện chức năng tương ứng trong `export_pdf`.
        45,  # Đưa tên/giá trị `45` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        y,  # Đưa tên/giá trị `y` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        _pdf_safe_text("Kết quả sàng lọc:"),  # Gọi `_pdf_safe_text` để thực hiện chức năng tương ứng trong `export_pdf`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
    y -= 20  # Thực hiện phần biểu thức/lệnh `y -= 20` trong luồng xử lý này trong `export_pdf`.

    for key, value in request.scores.items():  # Lặp qua `request.scores.items()`; mỗi lượt đưa phần tử vào biến `key, value` để xử lý trong `export_pdf`.
        if y < 70:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `y < 70` trong `export_pdf`.
            pdf.showPage()  # Gọi `pdf.showPage` để thực hiện chức năng tương ứng trong `export_pdf`.
            y = height - 60  # Gán giá trị `height - 60` vào biến `y` để dùng ở các bước tiếp theo trong `export_pdf`.
            pdf.setFont(font_name, 11)  # Gọi `pdf.setFont` để thực hiện chức năng tương ứng trong `export_pdf`.

        pdf.drawString(  # Gọi `pdf.drawString` để thực hiện chức năng tương ứng trong `export_pdf`.
            60,  # Đưa tên/giá trị `60` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
            y,  # Đưa tên/giá trị `y` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
            _pdf_safe_text(f"{key}: {value}"),  # Gọi `_pdf_safe_text` để thực hiện chức năng tương ứng trong `export_pdf`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
        y -= 18  # Thực hiện phần biểu thức/lệnh `y -= 18` trong luồng xử lý này trong `export_pdf`.

    y -= 8  # Thực hiện phần biểu thức/lệnh `y -= 8` trong luồng xử lý này trong `export_pdf`.
    pdf.drawString(  # Gọi `pdf.drawString` để thực hiện chức năng tương ứng trong `export_pdf`.
        45,  # Đưa tên/giá trị `45` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        y,  # Đưa tên/giá trị `y` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        _pdf_safe_text("Ghi chú:"),  # Gọi `_pdf_safe_text` để thực hiện chức năng tương ứng trong `export_pdf`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
    y -= 18  # Thực hiện phần biểu thức/lệnh `y -= 18` trong luồng xử lý này trong `export_pdf`.

    note = request.note.strip() or ""  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `note` trong `export_pdf`.
    chunks = [  # Gán giá trị `[` vào biến `chunks` để dùng ở các bước tiếp theo trong `export_pdf`.
        note[index:index + 90]  # Thực hiện phần biểu thức/lệnh `note[index:index + 90]` trong luồng xử lý này trong `export_pdf`.
        for index in range(0, len(note), 90)  # Lặp qua các phần tử để xử lý lần lượt từng phần tử trong `export_pdf`.
    ] or [""]  # Thực hiện phần biểu thức/lệnh `] or [""]` trong luồng xử lý này trong `export_pdf`.

    for chunk in chunks:  # Lặp qua `chunks`; mỗi lượt đưa phần tử vào biến `chunk` để xử lý trong `export_pdf`.
        if y < 70:  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `y < 70` trong `export_pdf`.
            pdf.showPage()  # Gọi `pdf.showPage` để thực hiện chức năng tương ứng trong `export_pdf`.
            y = height - 60  # Gán giá trị `height - 60` vào biến `y` để dùng ở các bước tiếp theo trong `export_pdf`.
            pdf.setFont(font_name, 10)  # Gọi `pdf.setFont` để thực hiện chức năng tương ứng trong `export_pdf`.

        pdf.drawString(  # Gọi `pdf.drawString` để thực hiện chức năng tương ứng trong `export_pdf`.
            60,  # Đưa tên/giá trị `60` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
            y,  # Đưa tên/giá trị `y` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
            _pdf_safe_text(chunk),  # Gọi `_pdf_safe_text` để thực hiện chức năng tương ứng trong `export_pdf`.
        )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
        y -= 16  # Thực hiện phần biểu thức/lệnh `y -= 16` trong luồng xử lý này trong `export_pdf`.

    pdf.setFont(font_name, 8)  # Gọi `pdf.setFont` để thực hiện chức năng tương ứng trong `export_pdf`.
    pdf.drawString(  # Gọi `pdf.drawString` để thực hiện chức năng tương ứng trong `export_pdf`.
        45,  # Đưa tên/giá trị `45` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        40,  # Đưa tên/giá trị `40` vào danh sách tham số hoặc cấu trúc đang khai báo trong `export_pdf`.
        _pdf_safe_text(  # Gọi `_pdf_safe_text` để thực hiện chức năng tương ứng trong `export_pdf`.
            "Báo cáo hỗ trợ theo dõi cá nhân, "
            "không thay thế đánh giá chuyên môn."
        ),  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.

    pdf.save()  # Gọi `pdf.save` để thực hiện chức năng tương ứng trong `export_pdf`.

    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `export_pdf`.
        "ok": True,  # Thiết lập trường `ok` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `export_pdf`.
        "filename": filename,  # Thiết lập trường `filename` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `export_pdf`.
        "path": str(path),  # Thiết lập trường `path` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `export_pdf`.
        "client_id": request.client_id,  # Thiết lập trường `client_id` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `export_pdf`.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `export_pdf`.


@app.get("/api/admin/key-status")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
async def key_status(  # Khai báo hàm `key_status` để xử lý chức năng `key_status` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `key_status`.
    x_admin_key: str | None = Header(default=None),  # Tham số `x_admin_key` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `key_status`.
    authorization: str | None = Header(default=None),  # Tham số `authorization` nhận dữ liệu kiểu `str | None` từ nơi gọi hàm; mặc định là `Header(default=None)` trong `key_status`.
) -> dict[str, Any]:  # Kết thúc danh sách tham số; hàm dự kiến trả về kiểu `dict[str, Any]` trong `key_status`.
    require_admin(x_admin_key, authorization)  # Gọi `require_admin` để thực hiện chức năng tương ứng trong `key_status`.

    return {  # Trả `{` về cho nơi gọi hàm làm kết quả đầu ra trong `key_status`.
        "model": MODEL_NAME,  # Thiết lập trường `model` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `key_status`.
        "total_keys": len(API_KEYS),  # Thiết lập trường `total_keys` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `key_status`.
        "keys": await key_manager.get_status(),  # Thiết lập trường `keys` với giá trị tương ứng; đây là một mục trong cấu hình/dữ liệu trong `key_status`.
        "rag_memory": rag_memory_snapshot(globals()),  # Đo theo yêu cầu sau require_admin; không chạy duyệt corpus trên mỗi chat.
    }  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `key_status`.




# --------------------------------------------------------------------------
# DASS-21 + Panic Button — trang giao diện được NHÚNG TRỰC TIẾP vào backend
# Python (không cần file .html/thư mục web riêng, không cần chạy thêm
# server nào khác). Chạy "python main.py" là có ngay tại /dass-panic.
# --------------------------------------------------------------------------
DASS_PANIC_PAGE_HTML = """<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trương Gia Hân — Sàng lọc DASS-21 &amp; Hỗ trợ khẩn cấp</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap" rel="stylesheet">
<style>
  :root{
    --bg: #10151d;
    --panel: #171e29;
    --panel-2: #1e2735;
    --line: #2a3444;
    --ink: #e9edf3;
    --ink-dim: #9aa7ba;
    --accent: #7fb8a4;
    --accent-soft: rgba(127,184,164,.16);
    --danger: #e2564f;
    --danger-soft: rgba(226,86,79,.14);
    --radius: 14px;
    --normal: #34d399;
    --mild: #facc15;
    --moderate: #fb923c;
    --severe: #f87171;
    --extremely_severe: #dc2626;
  }
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{
    background: radial-gradient(1200px 700px at 15% -10%, #172032 0%, var(--bg) 55%) fixed;
    color: var(--ink);
    font-family:"Be Vietnam Pro", system-ui, sans-serif;
    line-height:1.5;
    padding-bottom:120px;
  }
  h1,h2,h3{font-family:"Fraunces", Georgia, serif; font-weight:600; margin:0 0 .3em}
  .wrap{max-width:760px;margin:0 auto;padding:40px 20px 24px}
  header.top{margin-bottom:28px}
  header.top p{color:var(--ink-dim); max-width:56ch; margin-top:6px}
  .card{
    background:var(--panel);
    border:1px solid var(--line);
    border-radius:var(--radius);
    padding:22px 22px 24px;
    margin-bottom:18px;
  }
  .q{
    padding:16px 0;
    border-bottom:1px solid var(--line);
  }
  .q:last-child{border-bottom:none}
  .q p{margin:0 0 10px; font-size:15px}
  .opts{display:grid; grid-template-columns:repeat(4,1fr); gap:8px}
  @media (max-width:560px){ .opts{grid-template-columns:1fr 1fr} }
  .opt{
    position:relative;
  }
  .opt input{position:absolute; opacity:0; inset:0; cursor:pointer; width:100%; height:100%}
  .opt span{
    display:block;
    text-align:center;
    font-size:12.5px;
    color:var(--ink-dim);
    border:1px solid var(--line);
    border-radius:10px;
    padding:9px 6px;
    transition:border-color .15s, color .15s, background-color .15s;
  }
  .opt input:checked + span{
    border-color:var(--accent);
    color:var(--ink);
    background:var(--accent-soft);
  }
  .opt input:focus-visible + span{ outline:2px solid var(--accent); outline-offset:2px }

  .compute-row{
    position:sticky; bottom:16px;
    display:flex; justify-content:center;
    margin-top:6px;
    z-index:5;
  }
  button.primary{
    font-family:inherit; font-size:15px; font-weight:600;
    background:var(--accent); color:#0d1712;
    border:none; border-radius:999px;
    padding:13px 28px; cursor:pointer;
    box-shadow:0 6px 18px rgba(127,184,164,.25);
    transition:transform .12s, box-shadow .2s, filter .2s;
  }
  button.primary:hover{ filter:brightness(1.05) }
  button.primary:active{ transform:scale(.98) }
  button.primary.needs-update{
    animation: pulse-glow 1.4s ease-in-out infinite;
  }
  @keyframes pulse-glow{
    0%,100%{ box-shadow:0 6px 18px rgba(127,184,164,.25) }
    50%{ box-shadow:0 6px 26px rgba(127,184,164,.65) }
  }
  button.primary:disabled{ opacity:.55; cursor:not-allowed; animation:none }

  #results{ transition:opacity .2s }
  #results.stale{ opacity:.32; pointer-events:none; filter:grayscale(.4) }
  .stale-note{
    display:none;
    font-size:13px; color:var(--mild);
    text-align:center; margin:-6px 0 14px;
  }
  #results.stale ~ .stale-note, .stale-note.show{ display:block }

  .domain-grid{ display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-bottom:6px }
  @media (max-width:560px){ .domain-grid{grid-template-columns:1fr} }
  .domain{
    border-radius:12px; padding:14px 14px 12px;
    border:1px solid var(--line);
    background:var(--panel-2);
    border-top:3px solid var(--dc, var(--line));
  }
  .domain .name{font-size:12.5px; color:var(--ink-dim); text-transform:none}
  .domain .score{font-family:"Fraunces",serif; font-size:26px; margin:2px 0}
  .domain .level{
    display:inline-block; font-size:12.5px; font-weight:600;
    padding:2px 9px; border-radius:999px;
    color:#0c0f14;
    background:var(--dc, var(--ink-dim));
  }

  .overall-banner{
    margin:16px 0 4px; padding:14px 16px; border-radius:12px;
    border:1px solid var(--line); background:var(--panel-2);
    display:flex; align-items:center; gap:10px; font-size:14.5px;
  }
  .overall-banner .dot{width:10px; height:10px; border-radius:50%; flex:0 0 auto; background:var(--dc, var(--ink-dim))}

  .care-list{ display:grid; gap:10px; margin-top:14px }
  .care-item{
    border:1px solid var(--line); border-radius:12px; padding:14px 16px;
    background:var(--panel-2);
  }
  .care-item h4{ margin:0 0 6px; font-size:15px; font-family:"Be Vietnam Pro"; font-weight:600 }
  .care-item .mins{ color:var(--ink-dim); font-size:12.5px; float:right }
  .care-item ol{ margin:8px 0 0; padding-left:20px; font-size:14px; color:var(--ink-dim) }
  .care-item ol li{ margin-bottom:4px }

  .trend{ margin-top:10px }
  .trend svg{ width:100%; height:auto; display:block }
  .trend-empty{ color:var(--ink-dim); font-size:13.5px; text-align:center; padding:18px 0 }
  .legend{ display:flex; gap:14px; font-size:12.5px; color:var(--ink-dim); margin-top:8px; flex-wrap:wrap }
  .legend span{ display:inline-flex; align-items:center; gap:5px }
  .legend i{ width:9px; height:9px; border-radius:50%; display:inline-block }

  .note{ color:var(--ink-dim); font-size:12.5px; margin-top:6px }

  /* Panic button */
  #sosBtn{
    position:fixed; right:18px; bottom:18px; z-index:40;
    background:var(--danger); color:#fff; border:none;
    font-family:inherit; font-weight:700; font-size:14px;
    padding:14px 20px; border-radius:999px; cursor:pointer;
    box-shadow:0 8px 24px rgba(226,86,79,.4);
    display:flex; align-items:center; gap:8px;
  }
  #sosBtn:disabled{ opacity:.7; cursor:progress }
  #sosBtn .spinner{
    width:14px;height:14px;border-radius:50%;
    border:2px solid rgba(255,255,255,.4); border-top-color:#fff;
    animation:spin .7s linear infinite; display:none;
  }
  #sosBtn.loading .spinner{ display:inline-block }
  @keyframes spin{ to{ transform:rotate(360deg) } }

  .overlay{
    position:fixed; inset:0; background:rgba(6,9,14,.72);
    display:none; align-items:center; justify-content:center; z-index:50;
    padding:20px;
  }
  .overlay.show{ display:flex }
  .modal{
    background:var(--panel); border:1px solid var(--line); border-radius:16px;
    max-width:420px; width:100%; padding:24px 22px;
  }
  .modal h3{ font-size:19px }
  .modal p{ color:var(--ink-dim); font-size:14px; margin-top:6px }
  .modal .choice{
    width:100%; text-align:left; margin-top:12px;
    background:var(--panel-2); border:1px solid var(--line); color:var(--ink);
    border-radius:12px; padding:13px 14px; font-family:inherit; font-size:14.5px;
    cursor:pointer; transition:border-color .15s, background .15s;
  }
  .modal .choice:hover{ border-color:var(--accent) }
  .modal .choice b{ display:block; margin-bottom:2px; font-weight:600 }
  .modal .choice span{ color:var(--ink-dim); font-size:12.5px }
  .modal .cancel{
    margin-top:14px; background:none; border:none; color:var(--ink-dim);
    font-family:inherit; font-size:13px; cursor:pointer; width:100%;
    padding:8px;
  }

  .sos-result{
    margin-top:14px; padding:14px 15px; border-radius:12px;
    font-size:14px; border:1px solid var(--line);
  }
  .sos-result.ok{ background:var(--accent-soft); border-color:var(--accent) }
  .sos-result.fallback{ background:var(--danger-soft); border-color:var(--danger) }
  .sos-result a.tel{
    display:inline-flex; align-items:center; gap:8px; margin-top:10px;
    background:var(--danger); color:#fff; text-decoration:none;
    padding:11px 18px; border-radius:999px; font-weight:700; font-size:14.5px;
  }
</style>
</head>
<body>

<div class="wrap">
  <header class="top">
    <h1>Sàng lọc DASS-21</h1>
    <p>Bảng tự đánh giá mức độ căng thẳng, lo âu và trầm cảm — dùng để theo dõi cảm xúc của cậu theo thời gian, không phải chẩn đoán y khoa.</p>
  </header>

  <div class="card">
    <form id="dassForm"></form>
    <div class="stale-note">Cậu vừa đổi câu trả lời — bấm lại để cập nhật kết quả nhé.</div>
    <div class="compute-row">
      <button type="button" class="primary" id="computeBtn">Tính điểm</button>
    </div>
  </div>

  <div id="results" class="card" style="display:none">
    <h2 style="font-size:20px">Kết quả của cậu</h2>

    <div class="overall-banner" id="overallBanner"></div>

    <div class="domain-grid" id="domainGrid"></div>

    <h3 style="font-size:16px; margin-top:22px">Gợi ý tự chăm sóc ngay</h3>
    <div class="care-list" id="careList"></div>

    <h3 style="font-size:16px; margin-top:22px">Xu hướng qua các lần đánh giá</h3>
    <div class="trend" id="trendBox"></div>

    <p class="note">Đây là công cụ tự theo dõi, không thay thế đánh giá từ chuyên gia tâm lý.</p>
  </div>
</div>

<button id="sosBtn" onclick="openSos()">
  <span class="spinner"></span>
  <span id="sosLabel">Hỗ trợ khẩn cấp</span>
</button>

<div class="overlay" id="sosOverlay">
  <div class="modal">
    <h3>Cậu cần gì lúc này?</h3>
    <p>Chọn điều phù hợp nhất — Hân sẽ báo ngay cho đội ngũ hỗ trợ ở cả hai trường hợp.</p>

    <button class="choice" onclick="sendPanic('ai_chat')">
      <b>Trò chuyện xoa dịu ngay</b>
      <span>Hân sẽ ở đây trò chuyện cùng cậu trong lúc chờ hỗ trợ.</span>
    </button>
    <button class="choice" onclick="sendPanic('hotline')">
      <b>Kết nối khẩn cấp thực tế</b>
      <span>Cần chuyên gia hoặc đường dây nóng liên hệ ngay.</span>
    </button>

    <div id="sosResult"></div>

    <button class="cancel" onclick="closeSos()">Đóng</button>
  </div>
</div>

<script>
const API_BASE = ""; // cùng origin với FastAPI (mount /web + /api)

// ---- Client ID bền vững qua các phiên (không dùng để định danh cá nhân) ----
function getClientId(){
  let id = localStorage.getItem("gia_han_client_id");
  if(!id){
    id = "web-" + crypto.randomUUID();
    localStorage.setItem("gia_han_client_id", id);
  }
  return id;
}
const CLIENT_ID = getClientId();

// BUGFIX: trang /dass-panic này KHÔNG có form đăng nhập riêng, nhưng
// /api/dass21 và /api/panic ở backend đều bắt buộc _require_account()
// (đọc header Authorization: Bearer <token>). Trước đây trang này gọi
// fetch() trần, không gắn token -> LUÔN nhận 401 dù người dùng đã đăng
// nhập ở trang chat chính. Vì cùng origin nên localStorage dùng chung —
// đọc đúng key token mà index.html đã lưu (giahan_auth_token_v1) để 2
// trang luôn đồng bộ trạng thái đăng nhập.
const AUTH_TOKEN_KEY = "giahan_auth_token_v1";
function authHeaders(){
  const token = localStorage.getItem(AUTH_TOKEN_KEY) || "";
  return token ? {"Authorization": "Bearer " + token} : {};
}
function requireLoginOrAlert(){
  if(localStorage.getItem(AUTH_TOKEN_KEY)) return true;
  alert("Cậu cần đăng nhập ở trang chat chính trước, rồi quay lại trang này nhé.");
  return false;
}

// ---- 21 câu hỏi, đúng thứ tự khớp với chỉ số scoring phía backend ----
const QUESTIONS = [
  "Tôi thấy khó mà bình tĩnh lại được.",
  "Tôi thấy miệng mình khô khốc.",
  "Tôi hầu như không cảm nhận được cảm xúc tích cực nào.",
  "Tôi thấy khó thở dù không vận động gì (thở dồn, hụt hơi).",
  "Tôi thấy khó bắt tay vào làm việc gì đó.",
  "Tôi có xu hướng phản ứng thái quá với mọi tình huống.",
  "Tôi thấy tay mình run.",
  "Tôi cảm thấy mình đang tiêu tốn quá nhiều năng lượng vào lo lắng.",
  "Tôi lo mình sẽ hoảng loạn hoặc bối rối trước đám đông.",
  "Tôi cảm thấy không còn gì để mong đợi.",
  "Tôi thấy bản thân dễ bứt rứt, khó chịu.",
  "Tôi thấy khó thư giãn.",
  "Tôi cảm thấy buồn bã, chán nản.",
  "Tôi không chịu nổi bất cứ điều gì cản trở việc mình đang làm.",
  "Tôi thấy gần như sắp hoảng sợ.",
  "Tôi không thấy hào hứng với bất kỳ điều gì nữa.",
  "Tôi cảm thấy bản thân không đáng giá.",
  "Tôi thấy mình khá dễ phật lòng.",
  "Tôi nhận thấy nhịp tim mình đập nhanh dù không gắng sức.",
  "Tôi thấy sợ hãi vô cớ.",
  "Tôi cảm thấy cuộc sống vô nghĩa.",
];

const OPTIONS = [
  "Không đúng chút nào",
  "Đúng một phần / thỉnh thoảng",
  "Đúng phần lớn thời gian",
  "Rất đúng, gần như luôn luôn",
];

const LEVEL_LABEL = {normal:"Bình thường", mild:"Nhẹ", moderate:"Vừa", severe:"Nặng", extremely_severe:"Rất nặng"};
const DOMAIN_LABEL = {depression:"Trầm cảm", anxiety:"Lo âu", stress:"Căng thẳng"};

// ---- Render câu hỏi ----
const form = document.getElementById("dassForm");
QUESTIONS.forEach((text, i) => {
  const q = document.createElement("div");
  q.className = "q";
  q.innerHTML = `
    <p>${i + 1}. ${text}</p>
    <div class="opts">
      ${OPTIONS.map((label, val) => `
        <label class="opt">
          <input type="radio" name="q${i}" value="${val}" required>
          <span>${label}</span>
        </label>
      `).join("")}
    </div>
  `;
  form.appendChild(q);
});

let hasResult = false;

form.addEventListener("change", () => {
  if(!hasResult) return;
  document.getElementById("results").classList.add("stale");
  document.querySelector(".stale-note").classList.add("show");
  document.getElementById("computeBtn").classList.add("needs-update");
  document.getElementById("computeBtn").textContent = "Cập nhật kết quả";
});

document.getElementById("computeBtn").addEventListener("click", async () => {
  const answers = [];
  for(let i = 0; i < QUESTIONS.length; i++){
    const picked = form.querySelector(`input[name="q${i}"]:checked`);
    if(!picked){
      alert(`Cậu chưa trả lời câu ${i + 1}.`);
      return;
    }
    answers.push(Number(picked.value));
  }

  const btn = document.getElementById("computeBtn");
  if(!requireLoginOrAlert()) return;
  btn.disabled = true;
  const originalText = btn.textContent;
  btn.textContent = "Đang tính...";

  try{
    const res = await fetch(`${API_BASE}/api/dass21`, {
      method: "POST",
      headers: {"Content-Type": "application/json", ...authHeaders()},
      body: JSON.stringify({answers, client_id: CLIENT_ID}),
    });
    if(!res.ok){
      if(res.status === 401){ throw new Error("unauthorized"); }
      throw new Error("bad status");
    }
    const data = await res.json();
    renderResults(data);
    hasResult = true;
  }catch(err){
    alert(err && err.message === "unauthorized"
      ? "Phiên đăng nhập đã hết hạn, cậu đăng nhập lại ở trang chat chính nhé."
      : "Không tính được điểm lúc này, cậu thử lại nhé.");
  }finally{
    btn.disabled = false;
    btn.textContent = "Tính điểm";
    btn.classList.remove("needs-update");
  }
});

function renderResults(data){
  const results = document.getElementById("results");
  results.style.display = "block";
  results.classList.remove("stale");
  document.querySelector(".stale-note").classList.remove("show");

  const banner = document.getElementById("overallBanner");
  banner.style.setProperty("--dc", `var(--${data.overall_level})`);
  banner.innerHTML = `
    <span class="dot"></span>
    <span>Mức độ nặng nhất hiện tại: <b>${data.overall_label}</b></span>
  `;

  const grid = document.getElementById("domainGrid");
  grid.innerHTML = Object.entries(data.levels).map(([domain, info]) => `
    <div class="domain" style="--dc:${info.color}">
      <div class="name">${DOMAIN_LABEL[domain] || domain}</div>
      <div class="score">${info.score}</div>
      <span class="level" style="background:${info.color}">${info.label}</span>
    </div>
  `).join("");

  document.getElementById("careList").innerHTML = data.self_care.map(item => `
    <div class="care-item">
      <span class="mins">${item.duration_minutes} phút</span>
      <h4>${item.title}</h4>
      <ol>${item.steps.map(s => `<li>${s}</li>`).join("")}</ol>
    </div>
  `).join("");

  renderTrend(data.history);
  results.scrollIntoView({behavior:"smooth", block:"start"});
}

function renderTrend(history){
  const box = document.getElementById("trendBox");
  if(!history || history.length < 2){
    box.innerHTML = `<div class="trend-empty">Làm bài thêm vài lần nữa để thấy xu hướng theo thời gian nhé.</div>`;
    return;
  }

  const w = 680, h = 180, pad = 28;
  const maxScore = 42; // trần điểm DASS-21 mỗi thang sau nhân hệ số 2
  const stepX = (w - pad * 2) / (history.length - 1);
  const domains = ["depression", "anxiety", "stress"];
  const colors = {depression:"#a78bfa", anxiety:"#facc15", stress:"#38bdf8"};

  const toXY = (i, score) => {
    const x = pad + i * stepX;
    const y = h - pad - (score / maxScore) * (h - pad * 2);
    return [x, y];
  };

  const lines = domains.map(domain => {
    const points = history.map((entry, i) => toXY(i, entry.scores[domain] ?? 0));
    const path = points.map((p, i) => (i === 0 ? "M" : "L") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    return `<path d="${path}" fill="none" stroke="${colors[domain]}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join("");

  box.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet">
      <line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="#2a3444"/>
      ${lines}
    </svg>
    <div class="legend">
      ${domains.map(d => `<span><i style="background:${colors[d]}"></i>${DOMAIN_LABEL[d]}</span>`).join("")}
    </div>
  `;
}

// ---- Panic button ----
let sosLocked = false;

function openSos(){
  if(sosLocked) return;
  document.getElementById("sosResult").innerHTML = "";
  document.getElementById("sosOverlay").classList.add("show");
}
function closeSos(){
  document.getElementById("sosOverlay").classList.remove("show");
}

async function sendPanic(mode){
  if(sosLocked) return;
  sosLocked = true;

  const sosBtn = document.getElementById("sosBtn");
  const label = document.getElementById("sosLabel");
  sosBtn.disabled = true;
  sosBtn.classList.add("loading");
  label.textContent = "Đang gửi tín hiệu...";

  const resultBox = document.getElementById("sosResult");
  resultBox.innerHTML = "";

  const unlockAfterMs = 8000;
  const releaseLock = () => {
    sosLocked = false;
    sosBtn.disabled = false;
    sosBtn.classList.remove("loading");
    label.textContent = "Hỗ trợ khẩn cấp";
  };

  try{
    // Lưu ý an toàn: KHÔNG chặn nút SOS bằng yêu cầu đăng nhập (khác với
    // form DASS-21 ở trên) — đây là nút khẩn cấp, không được thêm rào cản.
    // Vẫn gắn token nếu có sẵn để backend ghi đúng cảnh báo cho tài khoản
    // đã đăng nhập; nếu không có/hết hạn, request có thể trả 401 nhưng
    // catch-block bên dưới đã sẵn fallback hiện hotline ngay lập tức.
    const res = await fetch(`${API_BASE}/api/panic`, {
      method: "POST",
      headers: {"Content-Type": "application/json", ...authHeaders()},
      body: JSON.stringify({
        client_id: CLIENT_ID,
        mode,
        note: "Người dùng bấm nút hỗ trợ khẩn cấp từ trang DASS-21.",
      }),
    });

    if(!res.ok) throw new Error("bad status");
    const data = await res.json();
    renderSosResult(data);
  }catch(err){
    // Lỗi mạng/server thật sự — luôn hiện hotline ngay, không phụ thuộc backend.
    renderSosResult({
      fallback_required: true,
      message: "Không gửi được tín hiệu do lỗi mạng. Cậu hãy gọi ngay số bên dưới.",
      hotline: {label: "Tổng đài quốc gia bảo vệ trẻ em 111", number: "111", tel_uri: "tel:111"},
    });
  }finally{
    setTimeout(releaseLock, unlockAfterMs);
  }
}

function renderSosResult(data){
  const box = document.getElementById("sosResult");
  const isFallback = !!data.fallback_required;
  box.innerHTML = `
    <div class="sos-result ${isFallback ? "fallback" : "ok"}">
      ${data.message || ""}
      ${isFallback ? `
        <div>
          <a class="tel" href="${data.hotline.tel_uri}">📞 Gọi ngay ${data.hotline.number} — ${data.hotline.label}</a>
        </div>
      ` : ""}
    </div>
  `;
}

// Cho phép link ngoài (ví dụ nút "🆘 Nút hỗ trợ" trong trang chat) mở thẳng
// vào modal SOS bằng cách thêm #sos vào cuối URL: /dass-panic#sos
if (location.hash === "#sos") {
  openSos();
}
</script>
</body>
</html>
"""


@app.get("/dass-panic", response_class=HTMLResponse)  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def dass_panic_page() -> HTMLResponse:  # Khai báo hàm `dass_panic_page` để xử lý chức năng `dass_panic_page` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `dass_panic_page`.
    return HTMLResponse(content=DASS_PANIC_PAGE_HTML)  # Trả `HTMLResponse(content=DASS_PANIC_PAGE_HTML)` về cho nơi gọi hàm làm kết quả đầu ra trong `dass_panic_page`.


# --------------------------------------------------------------------------
# LEARNING BRAIN API — có thể dùng để dạy, luyện tập, truy hồi và theo dõi
# mức độ thành thạo. Các route này không thay đổi UI hiện tại; frontend có thể
# gọi dần về sau khi cần chế độ học tập chuyên sâu.
# --------------------------------------------------------------------------
class LearningPracticeRequest(BaseModel):  # Khai báo lớp `LearningPracticeRequest` để gom các trường dữ liệu và phương thức liên quan trong `LearningPracticeRequest`.
    skill: str = Field(min_length=1, max_length=80)  # Khai báo trường/khóa `skill` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningPracticeRequest`.
    success: bool  # Khai báo trường/khóa `success` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningPracticeRequest`.
    task: str = Field(default="", max_length=2500)  # Khai báo trường/khóa `task` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningPracticeRequest`.
    answer: str = Field(default="", max_length=2500)  # Khai báo trường/khóa `answer` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningPracticeRequest`.
    feedback: str = Field(default="", max_length=1200)  # Khai báo trường/khóa `feedback` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningPracticeRequest`.
    concepts: list[str] = Field(default_factory=list)  # Khai báo trường/khóa `concepts` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningPracticeRequest`.

class LearningTeachRequest(BaseModel):  # Khai báo lớp `LearningTeachRequest` để gom các trường dữ liệu và phương thức liên quan trong `LearningTeachRequest`.
    text: str = Field(min_length=1, max_length=5000)  # Khai báo trường/khóa `text` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningTeachRequest`.

class LearningRecallRequest(BaseModel):  # Khai báo lớp `LearningRecallRequest` để gom các trường dữ liệu và phương thức liên quan trong `LearningRecallRequest`.
    query: str = Field(min_length=1, max_length=2000)  # Khai báo trường/khóa `query` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningRecallRequest`.
    limit: int = Field(default=8, ge=1, le=20)  # Khai báo trường/khóa `limit` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningRecallRequest`.

class LearningOptInRequest(BaseModel):  # Khai báo lớp `LearningOptInRequest` để gom các trường dữ liệu và phương thức liên quan trong `LearningOptInRequest`.
    opt_in: bool  # Khai báo trường/khóa `opt_in` và giá trị hoặc kiểu dữ liệu đi kèm trong `LearningOptInRequest`.

@app.post("/api/learning/opt-in")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def learning_opt_in(request: LearningOptInRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `learning_opt_in` để xử lý chức năng `learning_opt_in` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `learning_opt_in`.
    """Cho phép học sinh chủ động BẬT/TẮT việc Hân được phân tích cuộc trò
    chuyện của họ để đề xuất vào Pending Learning Pool. Lưu BỀN vào chính
    accounts.json (giống active/max_questions...) — không phải cờ tạm theo
    từng request chat, để tránh việc quên gửi opt_in ở 1 lượt chat làm mất
    quyền học của người dùng hôm đó mà không ai biết."""
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `learning_opt_in`.
    with _AUTH_LOCK:  # Mở ngữ cảnh tài nguyên; Python tự giải phóng/đóng tài nguyên khi thoát khối trong `learning_opt_in`.
        data = _read_auth()  # Gán giá trị `_read_auth()` vào biến `data` để dùng ở các bước tiếp theo trong `learning_opt_in`.
        account = data["users"][username]  # Gán giá trị `data["users"][username]` vào biến `account` để dùng ở các bước tiếp theo trong `learning_opt_in`.
        account["learning_opt_in"] = bool(request.opt_in)  # Thực hiện phần biểu thức/lệnh `account["learning_opt_in"] = bool(request.opt_in)` trong luồng xử lý này trong `learning_opt_in`.
        _write_auth(data)  # Gọi `_write_auth` để thực hiện chức năng tương ứng trong `learning_opt_in`.
    return {"ok": True, "learning_opt_in": bool(request.opt_in)}  # Trả `{"ok": True, "learning_opt_in": bool(request.opt_in)}` về cho nơi gọi hàm làm kết quả đầu ra trong `learning_opt_in`.

@app.post("/api/learning/teach")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def learning_teach(request: LearningTeachRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `learning_teach` để xử lý chức năng `learning_teach` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `learning_teach`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `learning_teach`.
    result = await LEARNING_DECISION.teach(_account_memory_id(username), request.text)  # Lưu kết quả xử lý vào `result` để trả về hoặc dùng ở bước tiếp theo trong `learning_teach`.
    return {"ok": True, **result}  # Trả `{"ok": True, **result}` về cho nơi gọi hàm làm kết quả đầu ra trong `learning_teach`.

@app.post("/api/learning/practice")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def learning_practice(request: LearningPracticeRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `learning_practice` để xử lý chức năng `learning_practice` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `learning_practice`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `learning_practice`.
    result = LEARNING_DECISION.practice(  # Lưu kết quả xử lý vào `result` để trả về hoặc dùng ở bước tiếp theo trong `learning_practice`.
        _account_memory_id(username),  # Gọi `_account_memory_id` để thực hiện chức năng tương ứng trong `learning_practice`.
        skill_name=request.skill.strip().lower(),  # Loại bỏ khoảng trắng ở đầu/cuối dữ liệu rồi lưu vào `skill_name` trong `learning_practice`.
        success=request.success,  # Gán giá trị `request.success` vào biến `success` để dùng ở các bước tiếp theo trong `learning_practice`.
        task=request.task,  # Gán giá trị `request.task` vào biến `task` để dùng ở các bước tiếp theo trong `learning_practice`.
        answer=request.answer,  # Lưu kết quả xử lý vào `answer` để trả về hoặc dùng ở bước tiếp theo trong `learning_practice`.
        feedback=request.feedback,  # Gán giá trị `request.feedback` vào biến `feedback` để dùng ở các bước tiếp theo trong `learning_practice`.
        concepts=request.concepts,  # Gán giá trị `request.concepts` vào biến `concepts` để dùng ở các bước tiếp theo trong `learning_practice`.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển) trong `learning_practice`.
    return {"ok": True, "result": result, "brain": LEARNING_DECISION.snapshot(_account_memory_id(username))}  # Trả `{"ok": True, "result": result, "brain": LEARNING_DECISION...` về cho nơi gọi hàm làm kết quả đầu ra trong `learning_practice`.

@app.post("/api/learning/recall")  # Áp dụng decorator `app.post` để bổ sung hành vi cho hàm/lớp bên dưới.
async def learning_recall(request: LearningRecallRequest, http_request: Request) -> dict[str, Any]:  # Khai báo hàm `learning_recall` để xử lý chức năng `learning_recall` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `learning_recall`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `learning_recall`.
    return {"ok": True, "items": LEARNING_DECISION.recall(_account_memory_id(username), request.query, request.limit)}  # Trả `{"ok": True, "items": LEARNING_DECISION.recall(_account_m...` về cho nơi gọi hàm làm kết quả đầu ra trong `learning_recall`.

@app.get("/api/learning/brain")  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
async def learning_brain_state(http_request: Request) -> dict[str, Any]:  # Khai báo hàm `learning_brain_state` để xử lý chức năng `learning_brain_state` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `learning_brain_state`.
    username, _account = _require_account(http_request, consume_question=False)  # Thực hiện phần biểu thức/lệnh `username, _account = _require_account(http_request, consume_q...` trong luồng xử lý này trong `learning_brain_state`.
    return {"ok": True, "brain": LEARNING_DECISION.snapshot(_account_memory_id(username))}  # Trả `{"ok": True, "brain": LEARNING_DECISION.snapshot(_account...` về cho nơi gọi hàm làm kết quả đầu ra trong `learning_brain_state`.


WEB_DIR = PROJECT_DIR / "web"  # Gán giá trị `PROJECT_DIR / "web"` vào biến `WEB_DIR` để dùng ở các bước tiếp theo.

@app.get("/", response_class=HTMLResponse)  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def home_page() -> HTMLResponse:  # Khai báo hàm `home_page` để xử lý chức năng `home_page` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `home_page`.
    index_file = WEB_DIR / "index.html"  # Gán giá trị `WEB_DIR / "index.html"` vào biến `index_file` để dùng ở các bước tiếp theo trong `home_page`.
    if index_file.exists():  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `index_file.exists()` trong `home_page`.
        return FileResponse(index_file, media_type="text/html")  # Trả `FileResponse(index_file, media_type="text/html")` về cho nơi gọi hàm làm kết quả đầu ra trong `home_page`.
    return HTMLResponse("<h1>Trương Gia Hân</h1><p>Frontend chưa được cài.</p>", status_code=503)  # Trả `HTMLResponse("<h1>Trương Gia Hân</h1><p>Frontend chưa đượ...` về cho nơi gọi hàm làm kết quả đầu ra trong `home_page`.

# Đường dẫn ngắn cho khu vườn; không thay đổi cách mount tĩnh hiện có.
# Nếu thư mục garden chưa được cài, trả 404 thay vì chuyển hướng đến trang trắng.
@app.get("/garden", include_in_schema=False)  # Áp dụng decorator `app.get` để bổ sung hành vi cho hàm/lớp bên dưới.
def garden_shortcut() -> RedirectResponse:  # Khai báo hàm `garden_shortcut` để xử lý chức năng `garden_shortcut` theo nhiệm vụ của nó; phần thân bên dưới thực hiện công việc này trong `garden_shortcut`.
    if not (WEB_DIR / "garden" / "index.html").is_file():  # Kiểm tra trường hợp điều kiện/giá trị không thỏa mãn; điều kiện là `not (WEB_DIR / "garden" / "index.html").is_file()` trong `garden_shortcut`.
        raise HTTPException(status_code=404, detail="Chưa tìm thấy web/garden/index.html.")  # Chủ động phát sinh lỗi để báo rằng thao tác hiện tại không thể tiếp tục trong `garden_shortcut`.
    return RedirectResponse(url="/web/garden/", status_code=307)  # Trả `RedirectResponse(url="/web/garden/", status_code=307)` về cho nơi gọi hàm làm kết quả đầu ra trong `garden_shortcut`.


if WEB_DIR.exists():  # Kiểm tra điều kiện trước khi quyết định có chạy khối lệnh bên dưới; điều kiện là `WEB_DIR.exists()`.
    app.mount(  # Gọi `app.mount` để thực hiện chức năng tương ứng.
        "/web",  # Cung cấp chuỗi văn bản làm dữ liệu/cấu hình cho cấu trúc đang khai báo.
        StaticFiles(directory=WEB_DIR, html=True),  # Gọi `StaticFiles` để thực hiện chức năng tương ứng.
        name="web",  # Gán giá trị `"web"` vào biến `name` để dùng ở các bước tiếp theo.
    )  # Đóng cấu trúc nhiều dòng đang khai báo (lời gọi hàm, danh sách hoặc từ điển).


# Bảng điều hành chỉ đăng ký model từ server, không trả API key hoặc nội dung học sinh.
for _provider, _model, _role, _configured in (  # Một ID nhiều vai trò sẽ được gộp thành một thẻ.
    ("groq", MODEL_NAME, "chat_main", bool(API_KEYS)),  # Model chính cho học tập/suy luận.
    ("groq", SMALL_MODEL_NAME, "chat_small", bool(API_KEYS) and bool(SMALL_MODEL_NAME)),  # Chat thường/model nhẹ nếu đã cấu hình.
    ("groq", ROUTER_MODEL_NAME, "router", bool(API_KEYS)),  # Qwen chỉ phân loại khi caller cần.
    ("groq", VISION_MODEL_NAME, "vision", bool(API_KEYS)),  # Không tự coi cấu hình vision cũ là đã hoạt động.
    ("groq", VISION_MODEL_FALLBACK, "vision_fallback", bool(API_KEYS)),  # Có thể trùng model router.
    ("groq", STT_MODEL_NAME, "speech_to_text", bool(API_KEYS)),  # Nhận diện tiếng nói, không phải model trả lời chat.
    ("groq", WEB_GROQ_MODEL, "web_search", bool(API_KEYS) and bool(WEB_GROQ_MODEL)),  # Tìm web bằng browser_search (thường trùng model chính nên gộp một thẻ).
    ("groq", SAFEGUARD_MODEL, "safeguard", bool(API_KEYS) and bool(SAFEGUARD_ENABLED) and bool(SAFEGUARD_MODEL)),  # Lớp an toàn thứ hai, chỉ nâng mức.
    ("gemini", GEMINI_FLASH_MODEL, "gemini_flash", bool(GEMINI_SERVICE.configured)),  # Chỉ tên được service thật xuất ra.
    ("gemini", GEMINI_LIVE_MODEL, "gemini_live", bool(GEMINI_SERVICE.configured)),  # Nói chuyện bằng giọng cho Vườn 2D.
):  # Kết thúc danh sách cấu hình tường minh, không đọc key vào dashboard.
    DIEU_HANH.dang_ky_model(_provider, _model, _role, _configured)  # Thêm metadata, không gửi request probe có tính phí.
def _an_toan_de_mo_ngu_canh_moi(question):  # Chỉ cho bỏ ngữ cảnh cũ khi cả hai lớp an toàn hiện hữu đều cho phép.
    from rag_agent import classify_safety_risks, _safety_severity_tier  # Dùng lại bộ lọc đang chạy, không tự tin kiểm tra từ client.
    assessment = assess_crisis(question)  # Không lưu hoặc gửi câu hỏi ra provider từ endpoint kiểm tra metadata.
    ui_tier = classify_ui_safety_tier(assessment, question)[0]  # Giữ đúng quy tắc phân tầng UI phía server.
    agent_tier = _safety_severity_tier(question, assessment)[0]  # Không bỏ sót hard gate riêng của agent.
    return ui_tier == "none" and agent_tier == "none" and not classify_safety_risks(question)["blocked"]  # Bất kỳ tín hiệu an toàn nào cũng hoãn reset.
app.include_router(tao_router_dieu_hanh(DIEU_HANH, require_admin, _admin_load_account, _require_account, _an_toan_de_mo_ngu_canh_moi))  # Mọi quyền vẫn xác nhận bằng hàm backend hiện hữu.
