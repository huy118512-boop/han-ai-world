"""Router cho bảng điều hành AI và số phiên ngữ cảnh của chính người dùng.
Đầu vào: request đã có token/key qua cùng cơ chế xác thực của Hân.
Đầu ra: metadata đã lọc hoặc cấu hình đã kiểm tra; không có API đọc chat ở đây.
Cách dùng: main.include_router(tao_router(DIEU_HANH, require_admin, ...)).
Không gửi tin nhắn, cảnh báo thử hay gọi model từ các endpoint này.
"""
from fastapi import APIRouter, Body, HTTPException, Request  # Dùng FastAPI sẵn có, không thêm dependency sản phẩm.
from fastapi.responses import JSONResponse  # Metadata tài khoản không được cache dùng chung.
from toi_uu.han_perf.dieu_hanh_ai import XungDotCauHinh  # Phân biệt tab cũ với giá trị cấu hình không hợp lệ.


class PhanHoiRiengTu(JSONResponse):  # Áp cùng HTTP cache policy cho toàn bộ endpoint mới.
    def __init__(self, content, **kwargs):  # FastAPI vẫn tự mã hóa dict như trước.
        kwargs["headers"] = {**kwargs.get("headers", {}), "Cache-Control": "private, no-store", "Vary": "Authorization, X-Admin-Key"}  # Không cho proxy/browser dùng lại dữ liệu tài khoản khác.
        super().__init__(content, **kwargs)  # Giữ status và các tùy chọn JSONResponse của framework.


def tao_router(control, require_admin, load_account, require_account, safe_to_reset=None):  # Các hàm quyền/an toàn truyền từ main thật, không tin client tự khai.
    router = APIRouter(default_response_class=PhanHoiRiengTu)  # Không đổi hoặc thay thế router hiện hữu.

    def admin(request):  # Kiểm tra quyền ở mỗi endpoint, kể cả endpoint chỉ đọc.
        require_admin(request.headers.get("X-Admin-Key"), request.headers.get("Authorization"))  # Dùng đúng hai phương án xác thực hiện hữu.

    def that_bai(error):  # Trả mã cố định thay vì nguyên exception có thể chứa dữ liệu nội bộ.
        if isinstance(error, XungDotCauHinh):  # Request từ tab cũ phải tải lại, không tự gửi lại snapshot cũ.
            raise HTTPException(status_code=409, detail="revision_conflict_reload_required") from None  # Không ghi đè cấu hình người khác vừa lưu.
        if isinstance(error, (ValueError, TypeError)):  # Body sai cấu trúc hoặc ngoài khoảng cho phép.
            raise HTTPException(status_code=422, detail="invalid_runtime_configuration") from None  # Không phản chiếu giá trị tùy ý.
        raise HTTPException(status_code=503, detail="runtime_storage_unavailable") from None  # Lỗi đĩa không được thông báo là đã lưu thành công.

    @router.get("/api/admin/ai/runtime")  # Dữ liệu vận hành không đặt trong /health công cộng.
    def runtime(request: Request):  # Không có tham số để yêu cầu đọc raw prompt.
        admin(request)  # Người dùng thường hoặc khách không được đọc metadata người khác.
        return control.snapshot()  # Các trường đã lọc theo danh sách cho phép ở module core.

    @router.post("/api/admin/ai/config")  # Chỉ lưu khi admin chủ động bấm, không tự sửa khi kéo thanh trượt.
    def save_config(request: Request, body: dict = Body(...)):  # JSON chỉ chứa values và expected_revision.
        admin(request)  # Kiểm tra quyền trước khi đọc/ghi cấu hình server.
        if set(body) != {"values", "expected_revision"}:  # Không nhận trường API key, safety hoặc tên model tùy ý.
            raise HTTPException(status_code=422, detail="invalid_runtime_fields")  # Không đụng bản cấu hình cũ.
        try:  # Lỗi kiểm tra/ghi dữ liệu phải được đưa thành HTTP rõ ràng.
            return {"ok": True, "config": control.luu_cau_hinh(body["values"], body["expected_revision"])}  # Ghi nguyên tử và đối chiếu phiên bản.
        except (ValueError, TypeError, OSError) as error:  # Không retry thao tác ghi trong router.
            that_bai(error)  # Ném mã cố định, giữ nguyên file cũ nếu ghi chưa thành công.

    @router.get("/api/admin/ai/users/{username}/activity")  # Chỉ metadata hiệu năng theo tài khoản đã xác thực quyền admin.
    def user_activity(username: str, request: Request):  # Không nhận conversation ID để đọc lịch sử học sinh.
        admin(request)  # Chặn truy cập trực tiếp bằng URL khi không có quyền.
        key, _account = load_account(username)  # Chuẩn hóa và xác nhận tài khoản tồn tại bằng hàm gốc của Hân.
        return {"ok": True, **control.hoat_dong_tai_khoan(key)}  # Không gọi cloud_sync hoặc lịch sử riêng tư.

    @router.post("/api/admin/ai/users/{username}/context-reset")  # Đây là thay đổi có tác dụng phụ, không tự retry từ UI.
    def context_reset(username: str, request: Request, body: dict = Body(...)):  # Không nhận nội dung chat để xóa.
        admin(request)  # Một học sinh không thể đặt lại ngữ cảnh tài khoản khác.
        key, _account = load_account(username)  # Không tin username chưa được backend đối chiếu.
        if set(body) != {"expected_epoch"}:  # Không cho yêu cầu này trở thành endpoint xóa dữ liệu.
            raise HTTPException(status_code=422, detail="invalid_context_fields")  # Giữ dữ liệu tài khoản/vườn/lịch sử nguyên vẹn.
        try:  # Có thể lỗi phiên bản hoặc đĩa, phải báo đúng thay vì nói thành công.
            epoch = control.dat_lai_ngu_canh(key, body["expected_epoch"])  # Chỉ tăng số phiên để app bắt đầu ngữ cảnh mới.
            return {"ok": True, "context_epoch": epoch, "applies": "next_chat", "history_deleted": False}  # Phản ánh đúng phạm vi thao tác.
        except (ValueError, TypeError, OSError) as error:  # Không tự gửi lại POST làm tăng epoch lần nữa.
            that_bai(error)  # UI phải để admin tải lại khi có xung đột.

    @router.get("/api/ai/context-epoch")  # Người dùng chỉ đọc một số phiên nhỏ của chính mình trước lúc gửi chat.
    def own_context_epoch(request: Request):  # Endpoint này không trả danh sách tài khoản hay telemetry.
        username, _account = require_account(request, consume_question=False)  # Không tiêu lượt chat chỉ để đồng bộ metadata.
        if control.doc_cau_hinh()["warning"]:  # Cấu hình hỏng không được giả vờ server đã yêu cầu quay về epoch 0.
            raise HTTPException(status_code=503, detail="context_epoch_unavailable")  # Client giữ hội thoại hiện hữu khi chưa biết số phiên chính thức.
        return {"ok": True, "context_epoch": control.phien_ngu_canh(username)}  # Actor luôn lấy từ token đã xác thực.

    @router.post("/api/ai/context-epoch")  # Chỉ gọi thêm khi có yêu cầu reset, trước khi app bỏ ngữ cảnh cũ.
    def approve_new_context(request: Request, body: dict = Body(...)):  # Không ghi hoặc gửi nội dung này ra provider.
        username, _account = require_account(request, consume_question=False)  # Chỉ chủ tài khoản được kiểm tra cho chính lượt của mình.
        if control.doc_cau_hinh()["warning"]:  # Không đồng ý bỏ ngữ cảnh khi chưa đọc được cấu hình/epoch đã lưu.
            raise HTTPException(status_code=503, detail="context_epoch_unavailable")  # Không đổi metadata hoặc dữ liệu tài khoản.
        message = body.get("message")  # Văn bản dùng tạm để gọi cùng bộ kiểm tra an toàn server.
        if set(body) != {"message"} or not isinstance(message, str) or not 1 <= len(message) <= 5000:  # Không tạo đường vào payload không giới hạn.
            raise HTTPException(status_code=422, detail="invalid_context_preflight")  # Không phản chiếu message vào lỗi.
        allowed = False  # Thiếu bộ kiểm tra hoặc lỗi luôn hoãn reset, không tự kết luận an toàn.
        if safe_to_reset is not None and not control.co_ngu_canh_nhay_cam(username):  # Giữ cửa sổ nguy cơ đã ghi nhận, kể cả khi tin hiện tại chỉ là “ừ”.
            try:  # Lỗi an toàn không được biến thành mất lịch sử trong prompt.
                allowed = safe_to_reset(message) is True  # Quyết định từ server; chat thật vẫn đánh giá lại theo quy trình cũ.
            except Exception:  # Không lưu exception hoặc câu hỏi vào log vận hành.
                allowed = False  # Hoãn reset cho tới lượt phù hợp thay vì bỏ qua safety.
        return {"ok": True, "context_epoch": control.phien_ngu_canh(username), "allow_new_context": allowed}  # Không có chẩn đoán hoặc dữ liệu tài khoản khác.

    return router  # Main thêm router này sau khi các hàm quyền hiện hữu đã được định nghĩa.
