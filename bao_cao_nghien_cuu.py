"""
BÁO CÁO NGHIÊN CỨU — trả bảng 12 cột (ẩn danh) cho trang Admin.

File này CHỈ có 1 việc: khi trang Admin gọi
    GET /api/admin/research/report-table
thì gom dữ liệu của từng học sinh lại, đổi tên thật thành mã ẩn danh (HS-xxxxxxxx)
rồi trả về cho bảng trong quan_tri.js.

Dữ liệu lấy từ 3 nơi (đều là file có sẵn của dự án):
    1. accounts.json         -> tài khoản: lớp, trạng thái duyệt/khóa, cảm xúc gần nhất
    2. file cảnh báo (jsonl) -> các lần hệ thống báo khẩn cấp (nút SOS, tin nhắn nguy cơ)
    3. stress_pre_post.csv   -> điểm stress trước/sau + hoạt động can thiệp

CÁCH GẮN VÀO main.py (chỉ cần thêm 1 đoạn, xem hàm tao_router_bao_cao ở cuối file):
    Dán đoạn dưới đây vào main.py, NGAY SAU hàm admin_research_export_csv
    (vì phải nằm sau chỗ định nghĩa require_admin):

        from bao_cao_nghien_cuu import tao_router_bao_cao
        app.include_router(
            tao_router_bao_cao(
                require_admin=require_admin,
                read_auth=_read_auth,
                auth_lock=_AUTH_LOCK,
                account_memory_id=_account_memory_id,
                safe_account_view=_safe_account_view,
                is_admin_account=_is_admin_account,
                alert_file=ALERT_FILE,
                stress_file=STRESS_DATASET_FILE,
            )
        )
"""

import csv
import hashlib
import hmac
import json
import logging
import os
import re
import threading
from datetime import datetime, timezone

from fastapi import APIRouter, Header, HTTPException

logger = logging.getLogger(__name__)


# =====================================================================
# PHẦN 1: MÃ ẨN DANH
# =====================================================================

# Khóa bí mật để tạo mã ẩn danh. Đặt trong file .env:
#     ADMIN_RESEARCH_EXPORT_SALT=mot-chuoi-dai-ngau-nhien-cua-rieng-ban
# (dùng chung với nút xuất CSV cũ cho khỏi phải nhớ thêm 1 khóa nữa)
DEFAULT_SALT = "gia-han-research-default-salt"


def lay_khoa_bi_mat():
    """Lấy khóa bí mật từ .env. Nếu quên đặt thì dùng khóa mặc định và CẢNH BÁO."""
    khoa = os.getenv("ADMIN_RESEARCH_EXPORT_SALT", "")
    if khoa == "":
        # Khóa mặc định ai đọc code cũng biết -> mã ẩn danh dễ bị dò ngược.
        logger.warning("[BAO_CAO] Chưa đặt ADMIN_RESEARCH_EXPORT_SALT trong .env, "
                       "đang dùng khóa mặc định (KHÔNG an toàn khi nộp bài/chạy thật).")
        khoa = DEFAULT_SALT
    return khoa


def tao_ma_an_danh(username, khoa):
    """
    Đổi tên đăng nhập thành mã ẩn danh.
    Ví dụ: 'haikizamc' -> 'HS-3F9A1C2B'
    - Cùng 1 học sinh luôn ra cùng 1 mã (để theo dõi được qua thời gian).
    - Người khác nhìn mã không đoán ngược ra tên được.
    """
    # HMAC = phép băm có dùng khóa bí mật, an toàn hơn băm thường
    chuoi = hmac.new(khoa.encode("utf-8"), username.encode("utf-8"), hashlib.sha256).hexdigest()
    return "HS-" + chuoi[:8].upper()  # lấy 8 ký tự đầu (ít bị trùng hơn 6 ký tự)


# =====================================================================
# PHẦN 2: CÁC HÀM NHỎ DÙNG CHUNG
# =====================================================================

# Thứ tự mức cảnh báo: số càng lớn càng nguy hiểm
THU_TU_MUC = {"low": 0, "medium": 1, "high": 2}


def doi_muc_canh_bao(muc):
    """
    Hệ thống có nhiều tên mức khác nhau (immediate, urgent, medium, positive...).
    Gộp hết về 3 mức: low / medium / high.
    """
    muc = str(muc or "").strip().lower()
    if muc in ("high", "urgent", "immediate", "critical", "red", "khẩn", "khẩn cấp"):
        return "high"
    if muc in ("medium", "moderate", "yellow", "trung bình"):
        return "medium"
    return "low"


def muc_cao_hon(a, b):
    """So sánh 2 mức, trả về mức nguy hiểm hơn."""
    if THU_TU_MUC[a] >= THU_TU_MUC[b]:
        return a
    return b


def lay_gia_tri(dong, danh_sach_ten_cot):
    """
    Tìm giá trị trong 1 dòng CSV theo nhiều tên cột có thể có.
    Ví dụ danh_sach_ten_cot = ["stress_pre", "pre", "truoc"] -> cột nào có thì lấy.
    Không có cột nào -> trả về chuỗi rỗng.
    """
    for ten in danh_sach_ten_cot:
        if ten in dong and str(dong[ten]).strip() != "":
            return str(dong[ten]).strip()
    return ""


def doi_sang_so(text):
    """Đổi chữ sang số. Không đổi được (hoặc rỗng) thì trả về None."""
    if text is None or str(text).strip() == "":
        return None
    try:
        return float(str(text).replace(",", "."))  # chấp nhận cả 12,5 lẫn 12.5
    except ValueError:
        return None


def tinh_trang_thai_tai_khoan(account):
    """
    Trả về 1 trong 3 chữ: pending (chờ duyệt) / locked (đã khóa) / active (đang dùng).
    Khớp với bảng STATUS_VI trong quan_tri.js.
    """
    if not account.get("approved"):
        return "pending"
    if not account.get("active"):
        return "locked"
    return "active"


# =====================================================================
# PHẦN 3: ĐỌC DỮ LIỆU TỪ CÁC FILE
# =====================================================================

def doc_canh_bao(alert_file):
    """
    Đọc file cảnh báo (mỗi dòng 1 cảnh báo dạng JSON).
    Trả về dict: { client_id_hash : [danh sách cảnh báo của học sinh đó] }
    """
    ket_qua = {}
    if not alert_file.exists():
        return ket_qua  # chưa có cảnh báo nào -> trả về dict rỗng

    with open(alert_file, "r", encoding="utf-8") as f:
        for dong in f:
            dong = dong.strip()
            if dong == "":
                continue
            try:
                canh_bao = json.loads(dong)
            except ValueError:
                continue  # dòng hỏng thì bỏ qua, không làm sập cả bảng
            ma = canh_bao.get("client_id_hash")
            if not ma:
                continue  # cảnh báo không biết của ai thì không ghép được
            if ma not in ket_qua:
                ket_qua[ma] = []
            ket_qua[ma].append(canh_bao)
    return ket_qua


def doc_stress_csv(stress_file):
    """
    Đọc file stress_pre_post.csv.
    Trả về dict: { username(viết thường) : {pre, post, intervention, cause, grade} }

    Tên cột có thể khác nhau tùy file của cậu, nên mỗi thứ mình liệt kê nhiều tên.
    Nếu file của cậu dùng tên cột khác -> thêm tên đó vào danh sách tương ứng.
    """
    cot_username = ["username", "user", "tai_khoan", "student_id", "ma_hoc_sinh"]
    cot_pre = ["stress_pre", "pre", "pre_score", "stress_truoc", "truoc"]
    cot_post = ["stress_post", "post", "post_score", "stress_sau", "sau"]
    cot_can_thiep = ["intervention_activity", "intervention", "hoat_dong", "hoat_dong_can_thiep"]
    cot_nguyen_nhan = ["pressure_cause", "cause", "nguyen_nhan", "chu_de"]
    cot_lop = ["grade", "lop", "khoi", "khoi_lop"]

    ket_qua = {}
    if not stress_file.exists():
        return ket_qua

    # utf-8-sig để đọc được cả file CSV có dấu BOM (do Excel lưu)
    with open(stress_file, "r", encoding="utf-8-sig", newline="") as f:
        doc = csv.DictReader(f)
        for dong in doc:
            ten = lay_gia_tri(dong, cot_username).lower()
            if ten == "":
                continue
            # Nếu 1 học sinh có nhiều dòng thì dòng SAU ghi đè dòng TRƯỚC
            ket_qua[ten] = {
                "pre": doi_sang_so(lay_gia_tri(dong, cot_pre)),
                "post": doi_sang_so(lay_gia_tri(dong, cot_post)),
                "intervention": lay_gia_tri(dong, cot_can_thiep),
                "cause": lay_gia_tri(dong, cot_nguyen_nhan),
                "grade": lay_gia_tri(dong, cot_lop),
            }
    return ket_qua


def dem_so_phien(username, ham_doc_hoi_thoai):  # hàm đếm số cuộc hội thoại THẬT của 1 học sinh
    """
    Trả về số cuộc hội thoại đã lưu của học sinh.
    - Đọc được (kể cả danh sách rỗng)  -> trả về số đếm thật (rỗng = 0 thật, vì đã đọc và thấy 0 cuộc)
    - Không đọc được / không có hàm đọc -> trả về None (nghĩa là "chưa biết", KHÔNG phải 0)
    """
    if ham_doc_hoi_thoai is None:  # nếu main.py không truyền hàm đọc lịch sử chat vào
        return None  # thì không biết -> trả None, không được tự điền 0
    try:  # thử đọc, vì việc đọc có thể lỗi (mạng, file hỏng...)
        danh_sach = ham_doc_hoi_thoai(username)  # gọi hàm đọc lịch sử chat của học sinh này
    except Exception:  # nếu đọc bị lỗi
        logger.warning("[BAO_CAO] Không đọc được lịch sử chat của 1 tài khoản")  # ghi log, KHÔNG ghi tên học sinh
        return None  # lỗi thì là "chưa biết", không phải 0
    if not isinstance(danh_sach, list):  # nếu kết quả không phải danh sách (dữ liệu lạ)
        return None  # thì cũng coi là "chưa biết"
    return len(danh_sach)  # đếm số phần tử = số cuộc hội thoại


# =====================================================================
# PHẦN 4: GHÉP DỮ LIỆU THÀNH 1 DÒNG CHO MỖI HỌC SINH
# =====================================================================

def tinh_muc_va_thoi_diem(canh_bao_cua_hs, cam_xuc):
    """
    Từ danh sách cảnh báo + cảm xúc gần nhất, tìm ra:
      - muc: mức nguy hiểm cao nhất từng ghi nhận (low/medium/high),
             hoặc None nếu học sinh CHƯA có bản ghi nào (không tự gán "low")
      - thoi_diem: lần bất ổn GẦN NHẤT (None nếu chưa từng bất ổn)
    """
    muc = None  # None = chưa có dữ liệu nào; trước đây là "low" (tự gán, không đúng sự thật)
    thoi_diem = None  # chưa có thời điểm bất ổn nào

    # (a) Xét từng cảnh báo khẩn cấp
    for cb in canh_bao_cua_hs:  # duyệt từng cảnh báo của học sinh
        if cb.get("level"):  # chỉ tính mức khi cảnh báo THỰC SỰ có ghi mức
            muc_cb = doi_muc_canh_bao(cb.get("level"))  # đổi tên mức về low/medium/high
            muc = muc_cb if muc is None else muc_cao_hon(muc, muc_cb)  # chưa có mức thì lấy luôn, có rồi thì lấy mức cao hơn
        luc = cb.get("created_at")  # lấy thời điểm tạo cảnh báo
        # Chuỗi thời gian ISO so sánh chữ cái cũng đúng thứ tự -> lấy cái lớn nhất
        if luc and (thoi_diem is None or str(luc) > str(thoi_diem)):  # nếu mới hơn cái đang giữ
            thoi_diem = luc  # thì giữ cái mới hơn

    # (b) Xét cảm xúc gần nhất (chỉ khi tài khoản THỰC SỰ có bản ghi cảm xúc kèm mức)
    if isinstance(cam_xuc, dict) and cam_xuc.get("level"):  # có bản ghi và có ghi mức
        muc_cam_xuc = doi_muc_canh_bao(cam_xuc.get("level"))  # đổi về low/medium/high
        muc = muc_cam_xuc if muc is None else muc_cao_hon(muc, muc_cam_xuc)  # cùng cách chọn mức như trên
        if muc_cam_xuc != "low":  # chỉ từ medium trở lên mới tính là "bất ổn" (giữ nguyên quy tắc cũ)
            luc = cam_xuc.get("at")  # lấy thời điểm ghi cảm xúc
            if luc and (thoi_diem is None or str(luc) > str(thoi_diem)):  # nếu mới hơn
                thoi_diem = luc  # thì giữ lại

    return muc, thoi_diem  # trả về (mức, thời điểm); có thể là None nếu không có dữ liệu


def tinh_trang_thai_xu_ly(co_canh_bao, muc, account):
    """
    - 'reported'       : đã có cảnh báo gửi đội hỗ trợ (hoặc tài khoản có cờ đã báo)
    - 'self_recovered' : có dấu hiệu bất ổn nhưng không cần báo -> tự phục hồi
    - ''               : chưa từng có dấu hiệu bất ổn -> để trống cho đúng sự thật
    (Quy ước này là do mình đặt, nếu nhóm cậu định nghĩa khác thì sửa ở đây.)
    """
    if co_canh_bao or account.get("reported_to_counselor"):
        return "reported"
    if muc not in (None, "low"):  # None = chưa có dữ liệu -> không được coi là "tự phục hồi" (giữ đúng kết quả cũ)
        return "self_recovered"
    return ""


def tao_bang_bao_cao(ds_tai_khoan, canh_bao, stress, khoa, ham_ma_hoa_id, ham_xem_tai_khoan, ham_la_admin,
                     ham_doc_hoi_thoai=None):  # tham số MỚI, có giá trị mặc định nên chỗ gọi cũ vẫn chạy
    """
    Duyệt từng tài khoản, ghép dữ liệu, trả về danh sách các dòng.
    (Tách riêng thành hàm để dễ test, không phụ thuộc FastAPI.)
    """
    cac_dong = []

    for username in sorted(ds_tai_khoan.keys()):
        account = ds_tai_khoan[username]

        # Tài khoản quản trị không phải học sinh -> bỏ qua
        if ham_la_admin(username, account):
            continue

        # --- Lấy thông tin phụ từ "bản xem an toàn" của tài khoản ---
        try:
            view = ham_xem_tai_khoan(username, account)
        except Exception:
            view = {}  # lỗi thì coi như không có, không làm sập cả bảng

        # --- Ghép cảnh báo của học sinh này ---
        # Cảnh báo lưu mã = sha256(id_bộ_nhớ)[:16] (xem route /api/panic trong main.py)
        id_bo_nho = ham_ma_hoa_id(username)
        ma_canh_bao = hashlib.sha256(id_bo_nho.encode("utf-8")).hexdigest()[:16]
        canh_bao_cua_hs = canh_bao.get(ma_canh_bao, [])

        # --- Dữ liệu stress của học sinh này (nếu có trong CSV) ---
        so_lieu = stress.get(username.lower(), {})

        muc, thoi_diem = tinh_muc_va_thoi_diem(canh_bao_cua_hs, account.get("latest_emotion"))

        # Khối lớp: ưu tiên tài khoản, không có thì lấy từ CSV
        lop = account.get("grade") or account.get("lop") or account.get("khoi") or so_lieu.get("grade") or ""

        dong = {
            "anon_student_id": tao_ma_an_danh(username, khoa),
            "grade": lop,
            "status": tinh_trang_thai_tai_khoan(account),
            "risk_level": muc,
            "pressure_cause": so_lieu.get("cause", ""),
            "distress_timestamp": thoi_diem,
            "session_count": dem_so_phien(username, ham_doc_hoi_thoai),  # đếm từ lịch sử chat thật; None nếu không biết
            "stress_pre": so_lieu.get("pre"),
            "stress_post": so_lieu.get("post"),
            "intervention_activity": so_lieu.get("intervention", ""),
            "handling_status": tinh_trang_thai_xu_ly(len(canh_bao_cua_hs) > 0, muc, account),
        }
        # Lưu ý: KHÔNG đưa username/email vào dòng. "reduction_rate" để trình duyệt tự tính.
        cac_dong.append(dong)

    return cac_dong


# =====================================================================
# PHẦN 5: HOÀN THIỆN BẢNG — KHÔNG Ô TRẮNG, STRESS TỪ DASS-21, PHÂN TÍCH AI CÓ CACHE
# =====================================================================

CHUA_CAP_NHAT = "Chưa cập nhật"  # chữ điền vào ô thiếu dữ liệu
MUC_HOP_LE = ("Low", "Medium", "High", "Critical")  # 4 mức cảnh báo được phép
TRANG_THAI_HOP_LE = ("Đã ổn định", "Đang theo dõi", "Cần can thiệp gấp")  # 3 trạng thái xử lý AI được phép trả về
SO_HS_MOI_LO = 8  # mỗi lần gọi AI gửi tối đa 8 học sinh
SO_LO_MOI_LAN_BAM = 3  # mỗi lần bấm nút chỉ chạy tối đa 3 lô (24 học sinh) để không chờ quá lâu
_KHOA_CACHE = threading.Lock()  # khóa khi ghi file cache

try:  # dùng bộ nhóm chủ đề có sẵn của dự án (so khớp từ khóa, chạy ngay trên máy chủ)
    from bo_phan_tich_du_lieu_admin import classify_pressure as _nhom_chu_de
except Exception:  # không import được thì bỏ qua phần gợi ý chủ đề
    _nhom_chu_de = None  # đánh dấu là không có


def muc_4_bac_tu_canh_bao(level):  # đổi mức của CẢNH BÁO sang Low/Medium/High/Critical
    level = str(level or "").strip().lower()  # chuẩn hóa chữ
    if level in ("immediate", "critical", "red", "urgent", "khẩn cấp", "khan cap", "khẩn"):  # nhóm nặng nhất
        return "Critical"  # mức cao nhất
    if level in ("high", "orange", "elevated", "cao"):  # nhóm cao
        return "High"  # mức cao
    if level in ("medium", "moderate", "yellow", "watch", "trung bình"):  # nhóm vừa
        return "Medium"  # mức vừa
    return "Low"  # còn lại là thấp


def muc_4_bac_tu_cam_xuc(level):  # đổi mức của CẢM XÚC sang Low/Medium/High/Critical
    level = str(level or "").strip().lower()  # chuẩn hóa chữ
    if level in ("urgent", "red", "critical", "khẩn", "khẩn cấp"):  # nhóm nặng nhất
        return "Critical"  # mức cao nhất
    if level in ("high", "orange", "cao"):  # nhóm cao
        return "High"  # mức cao
    if level in ("medium", "moderate", "yellow", "trung bình"):  # nhóm vừa
        return "Medium"  # mức vừa
    return "Low"  # còn lại là thấp


def muc_cao_nhat(cac_muc):  # lấy mức nặng nhất trong danh sách
    thu_tu = {"Low": 0, "Medium": 1, "High": 2, "Critical": 3}  # số càng lớn càng nặng
    return max(cac_muc, key=lambda m: thu_tu[m]) if cac_muc else "Low"  # rỗng thì Low


def lay_so_dass(lich_su):  # lấy điểm stress các lần đo DASS-21 (cũ -> mới)
    diem = []  # danh sách điểm
    for lan in lich_su or []:  # duyệt từng lần đo
        so = doi_sang_so((lan.get("scores") or {}).get("stress")) if isinstance(lan, dict) else None  # điểm stress của lần đo
        if so is not None:  # chỉ nhận số thật
            diem.append(so)  # thêm vào danh sách
    return diem  # trả danh sách điểm


def dien_stress(dong, so_lan_dass, diem_dass, so_lieu_csv):  # điền 3 cột stress, không để trắng
    pre = post = None  # điểm trước/sau
    if len(diem_dass) >= 2:  # đủ 2 lần đo DASS-21
        pre, post = diem_dass[0], diem_dass[-1]  # trước = lần đầu, sau = lần mới nhất
    elif so_lieu_csv.get("pre") is not None and so_lieu_csv.get("post") is not None:  # chưa đủ DASS nhưng file nghiên cứu có đủ cặp
        pre, post = so_lieu_csv["pre"], so_lieu_csv["post"]  # dùng cặp điểm trong file nghiên cứu
    if pre is not None and post is not None:  # có đủ cặp điểm
        dong["stress_pre"], dong["stress_post"] = pre, post  # ghi điểm
        dong["reduction_rate"] = round((pre - post) / pre * 100, 1) if pre > 0 else "Không tính được (điểm trước bằng 0)"  # mức giảm (%)
    elif len(diem_dass) == 1:  # mới đo 1 lần
        dong["stress_pre"], dong["stress_post"], dong["reduction_rate"] = diem_dass[0], "Chưa đủ 2 lần đo", "Chưa đủ 2 lần đo"  # có điểm đầu, chưa có điểm sau
    else:  # chưa đo lần nào
        dong["stress_pre"], dong["stress_post"], dong["reduction_rate"] = "Chưa đo", "Chưa đo", "Chưa đo"  # nói rõ chưa đo


def tao_dau_vao_ai(ma, du_lieu):  # gói dữ liệu gửi cho AI: CHỈ nhãn, mức, thời điểm, KHÔNG có nội dung chat
    return {  # một học sinh
        "ma": ma,  # mã ẩn danh
        "so_phien": du_lieu["so_phien"],  # số phiên tương tác
        "su_kien_cam_xuc": du_lieu["cam_xuc"][-20:],  # tối đa 20 lần ghi cảm xúc gần nhất (thời điểm, nhãn, mức)
        "canh_bao": du_lieu["canh_bao"][-10:],  # tối đa 10 cảnh báo gần nhất (thời điểm, mức, đã tiếp nhận chưa)
        "chu_de_goi_y": du_lieu["chu_de"],  # nhãn chủ đề do bộ từ khóa trên máy chủ gợi ý
        "diem_stress_dass21": du_lieu["diem_dass"],  # điểm stress các lần đo
        "hoat_dong_can_thiep_da_ghi": du_lieu["can_thiep_csv"],  # hoạt động can thiệp admin đã nhập trong file nghiên cứu
    }  # hết gói


def dau_van_tay(dau_vao):  # dấu vân tay dữ liệu: đổi dữ liệu thì phải phân tích lại
    return hashlib.sha256(json.dumps(dau_vao, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:20]  # 20 ký tự đầu


def ket_qua_theo_quy_tac(du_lieu):  # kết quả KHÔNG dùng AI (luôn đủ 5 ô, không trắng)
    muc = muc_cao_nhat(du_lieu["muc_cac_nguon"])  # mức cao nhất từ cảnh báo + cảm xúc
    chua_tiep_nhan = any(c.get("da_tiep_nhan") is False for c in du_lieu["canh_bao"])  # còn cảnh báo chưa tiếp nhận
    co_canh_bao = len(du_lieu["canh_bao"]) > 0  # có cảnh báo nào không
    if muc in ("High", "Critical") and (chua_tiep_nhan or not co_canh_bao):  # nặng mà chưa ai xử lý
        trang_thai = "Cần can thiệp gấp"  # cần xử lý ngay
    elif muc in ("High", "Critical", "Medium") or co_canh_bao:  # có dấu hiệu nhưng đã có người biết
        trang_thai = "Đang theo dõi"  # đang theo dõi
    else:  # không có dấu hiệu
        trang_thai = "Đã ổn định"  # ổn định
    nhan_bat_on = [e["nhan"] for e in du_lieu["cam_xuc"] if e["muc"] != "Low" and e["nhan"]]  # nhãn cảm xúc các lần không bình thường
    chu_de = du_lieu["chu_de_csv"] or (du_lieu["chu_de"][0] if du_lieu["chu_de"] else ("Cảm xúc: " + nhan_bat_on[-1] if nhan_bat_on else "Chưa xác định rõ"))  # ưu tiên: file nghiên cứu, rồi chủ đề từ khóa, rồi nhãn cảm xúc
    thoi_diem = du_lieu["thoi_diem_bat_on"] or "Không có"  # lần bất ổn gần nhất
    can_thiep = du_lieu["can_thiep_csv"] or ("Đã gửi cảnh báo cho đội hỗ trợ" if co_canh_bao else "Chưa ghi nhận can thiệp")  # hoạt động can thiệp
    return {"risk_level": muc, "pressure_cause": chu_de, "distress_timestamp": thoi_diem, "intervention_activity": can_thiep, "handling_status": trang_thai}  # 5 ô


def kiem_tra_ket_qua_ai(obj, du_lieu):  # kiểm tra JSON AI trả về; sai thì trả None để dùng quy tắc
    if not isinstance(obj, dict):  # không phải đối tượng
        return None  # bỏ
    muc = str(obj.get("risk_level", "")).strip().capitalize()  # mức AI đưa ra
    trang_thai = str(obj.get("handling_status", "")).strip()  # trạng thái AI đưa ra
    thoi_diem = str(obj.get("distress_timestamp", "")).strip()  # thời điểm AI đưa ra
    hop_le_thoi_diem = {str(c.get("luc")) for c in du_lieu["canh_bao"]} | {str(e.get("luc")) for e in du_lieu["cam_xuc"]} | {"Không có"}  # chỉ được dùng thời điểm có thật trong dữ liệu gửi đi
    if muc not in MUC_HOP_LE or trang_thai not in TRANG_THAI_HOP_LE or thoi_diem not in hop_le_thoi_diem:  # sai danh mục hoặc bịa thời điểm
        return None  # bỏ kết quả này
    bac = {"Low": 0, "Medium": 1, "High": 2, "Critical": 3}  # số càng lớn càng nặng
    if abs(bac[muc] - bac[muc_cao_nhat(du_lieu["muc_cac_nguon"])]) > 1:  # AI lệch quá 1 bậc so với dữ liệu thật (đánh giá thấp quá nguy hiểm, cao quá là bịa)
        return None  # bỏ, dùng kết quả theo quy tắc
    chu_de = re.sub(r"\s+", " ", str(obj.get("pressure_cause", "")).strip())[:80]  # chủ đề, cắt 80 ký tự
    can_thiep = re.sub(r"\s+", " ", str(obj.get("intervention_activity", "")).strip())[:160]  # hoạt động can thiệp, cắt 160 ký tự
    if not chu_de or not can_thiep:  # thiếu chữ
        return None  # bỏ
    return {"risk_level": muc, "pressure_cause": chu_de, "distress_timestamp": thoi_diem, "intervention_activity": can_thiep, "handling_status": trang_thai}  # kết quả hợp lệ


def doc_cache(duong_dan):  # đọc cache phân tích AI từ file
    try:  # file chưa có hoặc hỏng thì coi như rỗng
        du_lieu = json.loads(duong_dan.read_text(encoding="utf-8"))  # đọc JSON
        return du_lieu.get("items", {}) if isinstance(du_lieu, dict) else {}  # lấy phần items
    except Exception:  # lỗi đọc
        return {}  # cache rỗng


def ghi_cache(duong_dan, items):  # ghi cache xuống file (ghi file tạm rồi đổi tên cho an toàn)
    with _KHOA_CACHE:  # tránh hai yêu cầu ghi cùng lúc
        duong_dan.parent.mkdir(parents=True, exist_ok=True)  # tạo thư mục nếu thiếu
        tam = duong_dan.with_suffix(".tmp")  # file tạm
        tam.write_text(json.dumps({"version": 1, "items": items}, ensure_ascii=False), encoding="utf-8")  # ghi nội dung
        tam.replace(duong_dan)  # thay file cũ


def doc_su_kien_cam_xuc(duong_dan):  # đọc file cảm xúc, gom theo tên tài khoản (viết thường)
    ket_qua = {}  # tên -> danh sách sự kiện
    if duong_dan is None or not duong_dan.exists():  # chưa có file
        return ket_qua  # rỗng
    try:  # lỗi đọc thì bỏ qua
        dong_cuoi = duong_dan.read_text(encoding="utf-8").splitlines()[-20000:]  # chỉ lấy 20.000 dòng cuối
    except Exception:  # lỗi đọc
        return ket_qua  # rỗng
    for dong in dong_cuoi:  # duyệt từng dòng
        try:  # dòng hỏng thì bỏ qua
            ev = json.loads(dong)  # đọc JSON
        except ValueError:  # dòng hỏng
            continue  # bỏ qua
        ten = str((ev or {}).get("username", "")).strip().lower() if isinstance(ev, dict) else ""  # tên tài khoản
        if ten:  # có tên
            ket_qua.setdefault(ten, []).append({"luc": str(ev.get("at") or ev.get("created_at") or ""), "nhan": str(ev.get("label", ""))[:60], "muc": muc_4_bac_tu_cam_xuc(ev.get("level"))})  # chỉ giữ thời điểm, nhãn, mức
    return ket_qua  # trả kết quả


def gom_du_lieu_hoc_sinh(ds_tai_khoan, canh_bao_tho, canh_bao_da_gan_co, stress, khoa, ham_ma_hoa_id, ham_doc_dass, cam_xuc_theo_ten, ham_doc_hoi_thoai):  # gom dữ liệu từng học sinh, khóa theo mã ẩn danh
    ket_qua = {}  # mã ẩn danh -> dữ liệu
    for username, account in ds_tai_khoan.items():  # duyệt tài khoản
        ma = tao_ma_an_danh(username, khoa)  # mã ẩn danh của học sinh
        ma_canh_bao = hashlib.sha256(ham_ma_hoa_id(username).encode("utf-8")).hexdigest()[:16]  # mã cảnh báo (cách cũ)
        ds_canh_bao = []  # cảnh báo của học sinh (chỉ mức, thời điểm, trạng thái)
        thong_tin_goc = canh_bao_da_gan_co.get(ma_canh_bao) or [{"level": c.get("level"), "created_at": c.get("created_at"), "acknowledged": None, "excerpt": c.get("message_excerpt", "")} for c in canh_bao_tho.get(ma_canh_bao, [])]  # ưu tiên bản có cờ đã tiếp nhận
        chu_de = []  # nhãn chủ đề gợi ý
        for c in thong_tin_goc:  # duyệt từng cảnh báo
            ds_canh_bao.append({"luc": str(c.get("created_at") or ""), "muc": muc_4_bac_tu_canh_bao(c.get("level")), "da_tiep_nhan": c.get("acknowledged")})  # bản ghi gọn, không có nội dung
            if _nhom_chu_de is not None and c.get("excerpt"):  # có bộ nhóm chủ đề và có đoạn trích
                khoa_chu_de, nhan = _nhom_chu_de(c.get("excerpt"))  # nhóm bằng từ khóa trên máy chủ
                if khoa_chu_de != "other" and nhan not in chu_de:  # chủ đề rõ ràng và chưa có
                    chu_de.append(nhan)  # thêm nhãn (nội dung đoạn trích KHÔNG rời máy chủ)
        cam_xuc = list(cam_xuc_theo_ten.get(username.lower(), []))  # sự kiện cảm xúc trong file (file này có thể bị mất khi server khởi động lại)
        cam_xuc_gan_nhat = account.get("latest_emotion") if isinstance(account.get("latest_emotion"), dict) else {}  # cảm xúc gần nhất trong HỒ SƠ tài khoản (đây chính là dữ liệu tab Tài khoản đang hiện, được lưu bền trên Supabase)
        if cam_xuc_gan_nhat.get("level"):  # tài khoản có ghi cảm xúc gần nhất
            luc_gan_nhat = str(cam_xuc_gan_nhat.get("at") or "")  # thời điểm ghi
            nhan_gan_nhat = str(cam_xuc_gan_nhat.get("label", ""))[:60]  # nhãn cảm xúc
            if not any(e["luc"] == luc_gan_nhat and e["nhan"] == nhan_gan_nhat for e in cam_xuc):  # file sự kiện chưa có bản ghi này
                cam_xuc.append({"luc": luc_gan_nhat, "nhan": nhan_gan_nhat, "muc": muc_4_bac_tu_cam_xuc(cam_xuc_gan_nhat.get("level"))})  # thêm vào cuối (mới nhất)
        muc_cac_nguon = [c["muc"] for c in ds_canh_bao] + [e["muc"] for e in cam_xuc[-20:]] + ([muc_4_bac_tu_cam_xuc(cam_xuc_gan_nhat.get("level"))] if cam_xuc_gan_nhat.get("level") else [])  # mọi nguồn mức
        thoi_diem = None  # lần bất ổn gần nhất (từ Medium trở lên)
        for moc in [c["luc"] for c in ds_canh_bao] + [e["luc"] for e in cam_xuc if e["muc"] != "Low"] + ([str(cam_xuc_gan_nhat.get("at"))] if cam_xuc_gan_nhat.get("at") and muc_4_bac_tu_cam_xuc(cam_xuc_gan_nhat.get("level")) != "Low" else []):  # các mốc thời gian bất ổn
            if moc and (thoi_diem is None or moc > thoi_diem):  # mới hơn
                thoi_diem = moc  # giữ mốc mới hơn
        so_lieu = stress.get(username.lower(), {})  # dữ liệu file nghiên cứu
        try:  # đọc DASS-21 lỗi thì coi như chưa đo
            diem_dass = lay_so_dass(ham_doc_dass(username)) if ham_doc_dass else []  # điểm stress DASS-21
        except Exception:  # lỗi đọc
            diem_dass = []  # chưa đo
        muc_tai_khoan = muc_4_bac_tu_cam_xuc(cam_xuc_gan_nhat.get("level")) if cam_xuc_gan_nhat.get("level") else None  # mức cảm xúc đang hiện ở tab Tài khoản (để đối chiếu)
        ket_qua[ma] = {"muc_tai_khoan": muc_tai_khoan, "username": username, "so_phien": dem_so_phien(username, ham_doc_hoi_thoai), "canh_bao": ds_canh_bao, "cam_xuc": cam_xuc, "chu_de": chu_de[:3], "chu_de_csv": so_lieu.get("cause", ""), "can_thiep_csv": so_lieu.get("intervention", ""), "diem_dass": diem_dass, "csv": so_lieu, "muc_cac_nguon": muc_cac_nguon, "thoi_diem_bat_on": thoi_diem}  # dữ liệu của học sinh
    return ket_qua  # trả kết quả


def co_tin_hieu(du_lieu):  # Có dấu hiệu nào để phân tích không? (cảnh báo, cảm xúc từ mức Medium, chủ đề, dữ liệu nhập tay, điểm DASS-21)
    return bool(du_lieu["canh_bao"] or any(e["muc"] != "Low" for e in du_lieu["cam_xuc"]) or du_lieu["chu_de"] or du_lieu["chu_de_csv"] or du_lieu["can_thiep_csv"] or du_lieu["diem_dass"])  # True nếu có ít nhất một dấu hiệu


def hoan_thien_dong(dong, du_lieu, cache_items):  # điền đủ 12 ô cho một dòng, không để trắng
    dong["grade"] = dong.get("grade") or CHUA_CAP_NHAT  # khối lớp thiếu thì ghi "Chưa cập nhật"
    dien_stress(dong, len(du_lieu["diem_dass"]), du_lieu["diem_dass"], du_lieu["csv"])  # 3 cột stress
    so_phien = du_lieu["so_phien"]  # số phiên tương tác (None nếu không đọc được)
    if so_phien is None:  # không đọc được lịch sử
        dong["session_count"] = "Chưa xác định"  # không tự điền 0
    if so_phien == 0:  # chưa có phiên nào: KHÔNG gọi AI, điền sẵn theo yêu cầu
        dong.update({"risk_level": "Low", "pressure_cause": "Không có", "distress_timestamp": "Không có", "intervention_activity": "Chưa phát sinh tương tác", "handling_status": "Bình thường", "ai_status": "khong_can_ai"})  # 5 ô cố định
        return  # xong
    if so_phien is not None and not co_tin_hieu(du_lieu):  # có trò chuyện nhưng KHÔNG có dấu hiệu bất ổn nào được ghi nhận
        dong.update({"risk_level": "Low", "pressure_cause": "Không có", "distress_timestamp": "Không có", "intervention_activity": "Chưa ghi nhận can thiệp", "handling_status": "Đã ổn định", "ai_status": "khong_can_ai"})  # điền theo dữ liệu thật, KHÔNG nhờ AI (AI không có gì để phân tích, trước đây còn tự ghi "Đang theo dõi")
        return  # xong
    dau_vao = tao_dau_vao_ai("x", du_lieu)  # dữ liệu để tính dấu vân tay
    da_co = cache_items.get(dong["anon_student_id"])  # kết quả AI đã lưu
    if so_phien is not None and da_co and da_co.get("fp") == dau_van_tay(dau_vao):  # có cache và dữ liệu chưa đổi
        dong.update(da_co["result"])  # dùng kết quả AI đã lưu, không gọi lại
        dong["ai_status"] = "da_phan_tich_ai"  # đánh dấu đã phân tích bằng AI
        return  # xong
    dong.update(ket_qua_theo_quy_tac(du_lieu))  # chưa có AI thì dùng quy tắc (vẫn đủ ô)
    dong["ai_status"] = "cho_phan_tich_ai" if so_phien is not None else "quy_tac"  # còn chờ AI hay chỉ có quy tắc


# =====================================================================
# PHẦN 6: ROUTE (đường dẫn API) — gắn vào main.py
# =====================================================================

def tao_router_bao_cao(require_admin, read_auth, auth_lock, account_memory_id,
                       safe_account_view, is_admin_account, alert_file, stress_file,
                       doc_hoi_thoai=None,  # hàm đọc lịch sử chat của 1 học sinh (chỉ để ĐẾM số phiên)
                       doc_dass=None,  # MỚI: hàm đọc lịch sử DASS-21 của 1 học sinh theo tên tài khoản
                       emotion_events_file=None,  # MỚI: file sự kiện cảm xúc
                       ai_phan_tich=None,  # MỚI: hàm gọi AI (he_thong, nguoi_dung) -> chuỗi trả lời
                       ai_dang_bat=None,  # MỚI: hàm cho biết công tắc AI đang bật không
                       cache_file=None,  # MỚI: file cache kết quả AI
                       nguon_file=None):  # MỚI: các file dữ liệu để hiện tình trạng (tên -> đường dẫn)
    """
    Tạo router chứa API báo cáo. Các hàm/biến có sẵn của main.py được truyền vào
    qua tham số (cách này tránh lỗi "import vòng" giữa 2 file).
    """
    router = APIRouter()  # router mới
    duong_cache = cache_file or Path_cache_mac_dinh(alert_file)  # file cache

    def dung_bang():  # dựng bảng đã hoàn thiện + dữ liệu từng học sinh
        with auth_lock:  # khóa khi đọc tài khoản
            du_lieu = read_auth()  # đọc tài khoản
        ds_tai_khoan = du_lieu.get("users", {})  # danh sách tài khoản
        canh_bao = doc_canh_bao(alert_file)  # cảnh báo thô
        stress = doc_stress_csv(stress_file)  # file nghiên cứu
        khoa = lay_khoa_bi_mat()  # khóa bí mật
        cac_dong = tao_bang_bao_cao(ds_tai_khoan, canh_bao, stress, khoa, account_memory_id, safe_account_view, is_admin_account, doc_hoi_thoai)  # bảng gốc
        da_gan_co = {}  # mã cảnh báo -> cảnh báo kèm cờ đã tiếp nhận
        try:  # module xác nhận lỗi thì bỏ qua
            from canh_bao_admin_xac_nhan import recent_alerts  # dùng module sẵn có
            for a in recent_alerts(alert_file):  # 100 cảnh báo gần nhất
                da_gan_co.setdefault(a.get("client_id_hash"), []).append({"level": a.get("level"), "created_at": a.get("created_at"), "acknowledged": bool(a.get("acknowledged")), "excerpt": a.get("message_excerpt", "")})  # kèm cờ đã tiếp nhận
        except Exception:  # lỗi
            da_gan_co = {}  # bỏ qua
        theo_ma = gom_du_lieu_hoc_sinh({u: a for u, a in ds_tai_khoan.items() if not is_admin_account(u, a)}, canh_bao, da_gan_co, stress, khoa, account_memory_id, doc_dass, doc_su_kien_cam_xuc(emotion_events_file), doc_hoi_thoai)  # dữ liệu từng học sinh
        cache_items = doc_cache(duong_cache)  # kết quả AI đã lưu
        for dong in cac_dong:  # hoàn thiện từng dòng
            hoan_thien_dong(dong, theo_ma[dong["anon_student_id"]], cache_items)  # điền đủ ô
        return cac_dong, theo_ma, cache_items  # trả kết quả

    def nguon_du_lieu(cac_dong, theo_ma):  # đếm rõ: mỗi loại dữ liệu có bao nhiêu học sinh, và tình trạng các file
        tong = len(cac_dong)  # tổng học sinh trong bảng
        dem = {  # số học sinh có từng loại dữ liệu
            "tong_hoc_sinh": tong,  # tổng
            "co_khoi_lop": sum(1 for d in cac_dong if d["grade"] != CHUA_CAP_NHAT),  # có khối lớp
            "co_tro_chuyen": sum(1 for d in theo_ma.values() if (d["so_phien"] or 0) > 0),  # có ít nhất 1 cuộc trò chuyện
            "co_su_kien_cam_xuc": sum(1 for d in theo_ma.values() if d["cam_xuc"]),  # có sự kiện cảm xúc
            "co_canh_bao": sum(1 for d in theo_ma.values() if d["canh_bao"]),  # có cảnh báo
            "co_dass_1_lan": sum(1 for d in theo_ma.values() if len(d["diem_dass"]) >= 1),  # đã đo DASS-21 ít nhất 1 lần
            "co_dass_du_2_lan": sum(1 for d in theo_ma.values() if len(d["diem_dass"]) >= 2),  # đã đo DASS-21 từ 2 lần
            "tai_khoan_cam_xuc_tu_medium": sum(1 for d in theo_ma.values() if d["muc_tai_khoan"] in ("Medium", "High", "Critical")),  # số học sinh tab Tài khoản đang hiện cảm xúc từ Medium trở lên
            "bao_cao_muc_tu_medium": sum(1 for d in cac_dong if d["risk_level"] in ("Medium", "High", "Critical")),  # số dòng báo cáo có mức từ Medium trở lên (phải KHÔNG nhỏ hơn số ở trên)
        }  # hết bộ đếm
        files = []  # tình trạng từng file dữ liệu trên server
        for ten, duong_dan in (nguon_file or {}).items():  # từng file
            try:  # file có thể chưa tồn tại
                st = duong_dan.stat()  # thông tin file
                dong_so = sum(1 for _ in duong_dan.open("r", encoding="utf-8")) if duong_dan.suffix == ".jsonl" else None  # số dòng (file dạng dòng)
                files.append({"ten": ten, "ton_tai": True, "so_dong": dong_so, "kich_thuoc_byte": st.st_size, "sua_luc": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(timespec="seconds")})  # file còn
            except Exception:  # không có file
                files.append({"ten": ten, "ton_tai": False, "so_dong": 0, "kich_thuoc_byte": 0, "sua_luc": None})  # file không có
        return {"dem": dem, "files": files}  # kết quả

    def tom_tat(cac_dong):  # đếm trạng thái phân tích AI
        dem = {"khong_can_ai": 0, "da_phan_tich_ai": 0, "cho_phan_tich_ai": 0, "quy_tac": 0}  # bộ đếm
        for d in cac_dong:  # duyệt dòng
            dem[d.get("ai_status", "quy_tac")] = dem.get(d.get("ai_status", "quy_tac"), 0) + 1  # tăng bộ đếm
        dem["ai_dang_bat"] = bool(ai_dang_bat()) if ai_dang_bat else False  # công tắc AI
        return dem  # trả bộ đếm

    @router.get("/api/admin/research/report-table")
    def bang_bao_cao(
        x_admin_key: str | None = Header(default=None),
        authorization: str | None = Header(default=None),
    ):
        require_admin(x_admin_key, authorization)  # kiểm tra quyền admin
        cac_dong, theo_ma, _cache = dung_bang()  # dựng bảng (KHÔNG gọi AI ở đây nên tải rất nhanh)
        chan_doan = {  # Khối chẩn đoán: CHỈ là các con số đếm, không chứa tên hay mã học sinh nào.
            "so_hoc_sinh": len(cac_dong),  # số dòng trong bảng
            "so_dong_du_pre_post": sum(1 for d in cac_dong if isinstance(d["stress_pre"], (int, float)) and isinstance(d["stress_post"], (int, float))),  # dòng có đủ điểm trước và sau
            "so_dong_khong_doc_duoc_so_phien": sum(1 for d in cac_dong if d["session_count"] == "Chưa xác định"),  # dòng chưa biết số phiên
            "so_dong_phien_bang_0": sum(1 for d in cac_dong if d["session_count"] == 0),  # dòng có số phiên bằng 0
        }  # hết chẩn đoán
        return {"rows": cac_dong, "chan_doan": chan_doan, "ai_tom_tat": tom_tat(cac_dong), "nguon_du_lieu": nguon_du_lieu(cac_dong, theo_ma)}  # trả bảng kèm nguồn dữ liệu

    @router.post("/api/admin/research/report-table/ai-analyze")
    def phan_tich_bang_ai(
        x_admin_key: str | None = Header(default=None),
        authorization: str | None = Header(default=None),
    ):
        require_admin(x_admin_key, authorization)  # kiểm tra quyền admin
        if ai_phan_tich is None:  # main.py chưa nối AI
            raise HTTPException(status_code=503, detail="Chưa nối AI vào báo cáo nghiên cứu.")  # báo rõ
        if ai_dang_bat is not None and not ai_dang_bat():  # công tắc AI đang tắt
            raise HTTPException(status_code=423, detail="AI giám sát đang TẮT. Hãy bật ở tab AI Giám sát rồi thử lại.")  # chặn
        cac_dong, theo_ma, cache_items = dung_bang()  # dựng bảng hiện tại
        cho = [d["anon_student_id"] for d in cac_dong if d.get("ai_status") == "cho_phan_tich_ai"]  # học sinh cần phân tích
        da_xu_ly, loi = 0, None  # bộ đếm và lỗi
        for i in range(0, min(len(cho), SO_HS_MOI_LO * SO_LO_MOI_LAN_BAM), SO_HS_MOI_LO):  # từng lô
            lo = cho[i:i + SO_HS_MOI_LO]  # một lô học sinh
            dau_vao = [tao_dau_vao_ai(ma, theo_ma[ma]) for ma in lo]  # dữ liệu gửi AI
            he_thong = ("Bạn là trợ lý phân tích dữ liệu nghiên cứu tâm lý học đường (ẩn danh). Nhận danh sách học sinh (JSON) chỉ gồm mức, nhãn, thời điểm. "
                        "Trả về DUY NHẤT một mảng JSON, mỗi phần tử gồm các khóa: ma, risk_level (Low|Medium|High|Critical), pressure_cause (chủ đề bất ổn, tiếng Việt có dấu, tối đa 80 ký tự), "
                        "distress_timestamp (COPY NGUYÊN một thời điểm có trong dữ liệu, hoặc \"Không có\"), intervention_activity (tiếng Việt, dựa trên canh_bao và hoat_dong_can_thiep_da_ghi, không bịa), "
                        "handling_status (Đã ổn định|Đang theo dõi|Cần can thiệp gấp). Không thêm chữ nào ngoài JSON.")  # lời dặn cho AI
            try:  # gọi AI
                chu = ai_phan_tich(he_thong, json.dumps(dau_vao, ensure_ascii=False))  # trả lời dạng chuỗi
                chu = re.sub(r"^```(?:json)?|```$", "", chu.strip(), flags=re.M).strip()  # bỏ rào ```json
                mang = json.loads(chu)  # đọc JSON
            except Exception as e:  # AI lỗi hoặc trả sai định dạng
                loi = getattr(e, "detail", None) or type(e).__name__  # ghi lý do, không ghi nội dung
                break  # dừng, phần đã xử lý vẫn được giữ
            theo_ten = {str(x.get("ma")): x for x in mang if isinstance(x, dict)} if isinstance(mang, list) else {}  # tra theo mã
            for ma in lo:  # từng học sinh trong lô
                hop_le = kiem_tra_ket_qua_ai(theo_ten.get(ma), theo_ma[ma])  # kiểm tra kết quả AI
                if hop_le is None:  # không hợp lệ
                    continue  # giữ kết quả theo quy tắc, thử lại lần sau
                cache_items[ma] = {"fp": dau_van_tay(tao_dau_vao_ai("x", theo_ma[ma])), "result": hop_le, "at": datetime.now(timezone.utc).isoformat()}  # lưu cache
                da_xu_ly += 1  # đếm
        ghi_cache(duong_cache, cache_items)  # lưu cache xuống file
        cac_dong, _t, _c = dung_bang()  # dựng lại để lấy số liệu mới nhất
        return {"ok": loi is None, "da_phan_tich": da_xu_ly, "con_lai": sum(1 for d in cac_dong if d.get("ai_status") == "cho_phan_tich_ai"), "loi": loi, "ai_tom_tat": tom_tat(cac_dong)}  # kết quả

    return router  # trả router


def Path_cache_mac_dinh(alert_file):  # file cache mặc định nằm cạnh file cảnh báo
    return alert_file.with_name("research_ai_cache.json")  # tên file cache