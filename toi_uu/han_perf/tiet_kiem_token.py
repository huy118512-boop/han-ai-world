"""tiet_kiem_token.py — Bộ tiết kiệm token cho tin nhắn dài (viết đơn giản, nhẹ RAM).

Hai ý chính:
1. Phân biệt "DÀI" với "KHÓ": tin tâm sự dài không tự động cần model lớn hay router Qwen.
2. Khi gói tin gửi model quá nặng, chỉ làm gọn BẢN GỬI (không xóa câu lặp: câu lặp liền kề được ghi số lần lặp). Bản gốc của người dùng vẫn được dùng
   để kiểm tra an toàn, lưu lịch sử, trí nhớ và cảnh báo (module này không đụng tới chúng).
Không gọi mạng, không giữ cache toàn cục, chỉ dùng thư viện chuẩn của Python.
"""
import logging  # Ghi log kỹ thuật: chỉ ghi con số, tuyệt đối không ghi nội dung chat.
import re  # Tìm mẫu chữ bằng biểu thức chính quy (regex).
import unicodedata  # Bỏ dấu tiếng Việt để so khớp từ dễ hơn.

logger = logging.getLogger("han.performance")  # Dùng chung nhóm log hiệu năng đã có trong dự án.

NGUONG_TIN_DAI = 180  # Tin dài hơn mức này (ký tự) mới xét thêm điều kiện cho fast lane dài.
NGUONG_CO_CUM_TU_RAT_DAI = 600  # Tin có 1 cụm từ khó mà dài hơn mức này thì khỏi hỏi router Qwen.
NGUONG_THU_GON = 3000  # Chỉ làm gọn tin hiện tại khi dài hơn mức này (ký tự).
TI_LE_GIU_LAI = 0.6  # Làm gọn xuống còn khoảng 60% độ dài gốc.
MUC_TOI_THIEU = 1500  # Dù làm gọn cũng giữ tối thiểu chừng này ký tự.
GHI_CHU_THU_GON = (  # Dòng báo cho model biết tin này đã bị lược, để nó không đoán bừa phần thiếu.
    "[Tin nhắn gốc rất dài nên đã được lược bớt, chỉ giữ các câu quan trọng. "  # Nửa đầu của ghi chú.
    "Hãy trả lời theo phần còn lại và hỏi lại nếu thiếu chi tiết.]"  # Nửa sau của ghi chú.
)

_CAU_RX = re.compile(r"(?<=[.!?…])\s+|\n+")  # Cắt câu ở dấu . ! ? … hoặc khi xuống dòng.
_SO_RX = re.compile(r"\d")  # Câu có chữ số (con số, ngày, giờ) thì quan trọng.
_TEN_RIENG_RX = re.compile(r"(?<=\s)[A-ZÀ-Ỹ][a-zà-ỹ]+")  # Từ viết hoa giữa câu thường là tên riêng.
_PHU_DINH_RX = re.compile(r"\b(khong|chang|chua|dung|ko|k|dau co|khong he|chang he|chua tung|chua bao gio|chu khong)\b")  # Từ phủ định: bỏ đi sẽ đổi nghĩa cả câu.
_NOI_TIEP_RX = re.compile(r"^(nhung|tuy nhien|vay ma|the ma|con|ma|vi vay|do do|nen|cho nen|tai vi|boi vi)\b")  # Câu mở đầu bằng từ nối: nghĩa phụ thuộc câu đứng trước.
_CAM_XUC_RX = re.compile(  # Từ cảm xúc (đã bỏ dấu).
    r"\b(buon|so|lo|met|chan|tuc|khoc|dau|co don|ap luc|that vong|tui than|xau ho|hoi han|nho)\b"  # Danh sách từ cảm xúc.
)
_YEU_CAU_RX = re.compile(  # Từ cho biết người dùng đang nhờ/hỏi điều gì (đã bỏ dấu).
    r"\b(giup|muon|can|xin|hay|lam sao|co nen|tai sao|nhu the nao|the nao|lam gi|phai lam)\b"  # Danh sách từ nhờ/hỏi.
)
_AN_TOAN_RX = re.compile(  # Dấu hiệu an toàn: luôn giữ lại trong bản gọn (chỉ để KHÔNG làm mất chúng).
    r"\b(tu tu|tu sat|muon chet|chet di|khong muon song|bien mat|ket thuc tat ca|tu lam dau|"  # Dấu hiệu an toàn, phần 1.
    r"tu hai|cat tay|het hy vong|bo cuoc|khong con y nghia)\b"  # Dấu hiệu an toàn, phần 2.
)
_KIEN_THUC_RX = re.compile(  # Dấu hiệu đang hỏi kiến thức thật, cần tra cứu RAG (đã bỏ dấu).
    r"\b(la gi|nghia la gi|dinh nghia|khai niem|trieu chung|nguyen nhan|cach nao|lam sao de|"  # Dấu hiệu hỏi kiến thức, phần 1.
    r"lam the nao de|huong dan|ke hoach|lo trinh|dass|cbt|dbt)\b"  # Dấu hiệu hỏi kiến thức, phần 2.
)
_MUC_DANH_SO_RX = re.compile(r"(?m)^\s*\d+[.)]")  # Dòng bắt đầu bằng "1." hoặc "2)" tức là danh sách nhiều ý.


def _bo_dau(text):  # Đổi chữ thường, bỏ dấu: "Không" -> "khong".
    s = unicodedata.normalize("NFD", str(text or "").lower().replace("đ", "d"))  # Tách dấu ra khỏi chữ.
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")  # Bỏ các ký tự dấu.
    return re.sub(r"\s+", " ", s).strip()  # Gộp khoảng trắng thừa rồi trả kết quả.


def phan_loai_do_phuc_tap(cau_hoi, cum_tu_phuc_tap):  # Trả "don_gian", "mo_ho" hoặc "phuc_tap".
    goc = str(cau_hoi or "")  # Đảm bảo là chuỗi, tránh lỗi khi nhận None.
    gon = " ".join(goc.lower().split())  # Chữ thường, gộp khoảng trắng (giống code cũ).
    so_cum = sum(1 for cum in cum_tu_phuc_tap if cum in gon)  # Đếm cụm từ "khó" (phân tích, so sánh...).
    if so_cum >= 2:  # Có từ 2 dấu hiệu khó trở lên thì đã rõ ràng.
        return "phuc_tap"  # Dùng model mạnh, không cần hỏi router.
    if so_cum == 1:  # Chỉ có 1 dấu hiệu khó.
        return "phuc_tap" if len(gon) > NGUONG_CO_CUM_TU_RAT_DAI else "mo_ho"  # Tin ngắn thì hỏi router, tin dài coi là khó.
    so_y = gon.count("?") + len(_MUC_DANH_SO_RX.findall(goc))  # Đếm dấu hỏi và các mục đánh số.
    if len(gon) >= 220 and so_y >= 3:  # Tin dài mà nhiều câu hỏi/nhiều mục thì là yêu cầu nhiều bước.
        return "phuc_tap"  # Cần model mạnh.
    return "don_gian"  # Còn lại (kể cả tâm sự rất dài) là hội thoại thường.


def nen_dung_fast_lane_dai(cau_hoi, che_do, cum_tu_phuc_tap):  # Có nên cho tin DÀI đi fast lane không.
    if che_do != "conversation":  # Chỉ hội thoại thường mới được; học tập/toán... đi đường đầy đủ.
        return False  # Giữ nguyên đường cũ.
    gon = str(cau_hoi or "").strip()  # Bỏ khoảng trắng đầu/cuối.
    if len(gon) <= NGUONG_TIN_DAI:  # Tin ngắn đã được code cũ xử lý.
        return False  # Không quyết định ở đây.
    if phan_loai_do_phuc_tap(gon, cum_tu_phuc_tap) != "don_gian":  # Yêu cầu khó thì không đi đường tắt.
        return False  # Để đường đầy đủ lo.
    return _KIEN_THUC_RX.search(_bo_dau(gon)) is None  # Có hỏi kiến thức thật thì vẫn tra cứu RAG như cũ.


def co_dau_hieu_an_toan(text):  # True nếu tin có dấu hiệu cần cẩn trọng; CHỈ dùng để không tối ưu bớt, không thay assess_crisis.
    return _AN_TOAN_RX.search(_bo_dau(text)) is not None  # Tìm từ khóa an toàn trên bản không dấu.


def _diem_cau(cau, vi_tri, tong):  # Chấm điểm một câu: càng quan trọng điểm càng cao.
    t = _bo_dau(cau)  # Bản không dấu để so khớp từ.
    diem = 1  # Mọi câu đều có điểm cơ bản.
    if vi_tri < 2 or vi_tri >= tong - 2:  # Câu đầu và câu cuối thường chứa chủ đề và yêu cầu.
        diem += 4  # Cộng điểm vị trí.
    if _SO_RX.search(cau):  # Có con số/thời gian.
        diem += 3  # Cộng điểm.
    if _PHU_DINH_RX.search(t):  # Có phủ định.
        diem += 2  # Cộng điểm.
    if _CAM_XUC_RX.search(t):  # Có từ cảm xúc.
        diem += 3  # Cộng điểm.
    if _YEU_CAU_RX.search(t) or "?" in cau:  # Có lời nhờ hoặc câu hỏi.
        diem += 3  # Cộng điểm.
    if _TEN_RIENG_RX.search(cau):  # Có tên riêng.
        diem += 2  # Cộng điểm.
    if _AN_TOAN_RX.search(t):  # Có dấu hiệu an toàn.
        diem += 10  # Điểm rất cao để chắc chắn câu này được giữ.
    return diem  # Trả điểm của câu.


def _tach_muc(goc):  # Tách văn bản thành các "mục" (câu). KHÔNG xóa câu lặp: chỉ ghi lại số lần lặp.
    muc = []  # Mỗi mục là [văn bản, số lần lặp liên tiếp, khóa không dấu].
    for cau in _CAU_RX.split(goc):  # Duyệt từng câu theo đúng thứ tự gốc.
        cau = cau.strip()  # Bỏ khoảng trắng thừa hai đầu.
        if not cau:  # Bỏ câu rỗng.
            continue  # Sang câu kế tiếp.
        khoa = _bo_dau(cau)  # Bản không dấu để so sánh.
        if muc and muc[-1][2] == khoa:  # Giống hệt câu ngay trước đó (lặp liên tiếp, thường là nhấn mạnh cảm xúc).
            muc[-1][1] += 1  # Chỉ tăng số lần lặp, vẫn giữ lại thông tin "đã lặp".
        elif muc and muc[-1][1] == 1 and _NOI_TIEP_RX.search(khoa):  # Câu mở đầu bằng từ nối (nhưng, tuy nhiên, nên...).
            muc[-1][0] += " " + cau  # Gộp với câu trước để không tách rời ý đối lập hoặc nguyên nhân.
            muc[-1][2] += " " + khoa  # Cập nhật khóa tương ứng.
        else:  # Câu mới bình thường.
            muc.append([cau, 1, khoa])  # Thêm một mục mới.
    return muc  # Trả danh sách các mục theo thứ tự gốc.


def _van_ban_muc(m):  # Văn bản của một mục khi đưa vào bản gọn.
    if m[1] > 1:  # Mục này đã bị lặp liền kề nhiều lần.
        return m[0] + " (câu này lặp lại " + str(m[1]) + " lần liên tiếp)"  # Ghi rõ số lần lặp để không mất ý nhấn mạnh.
    return m[0]  # Không lặp thì giữ nguyên.


def _chon_muc(muc, muc_tieu):  # Chọn các mục quan trọng nhất cho vừa `muc_tieu` ký tự; trả None nếu không mục nào vừa.
    tong = len(muc)  # Số mục.
    dem = {}  # Đếm số mục có cùng nội dung (phát hiện lặp không liền kề).
    for m in muc:  # Duyệt các mục.
        dem[m[2]] = dem.get(m[2], 0) + 1  # Tăng bộ đếm của nội dung này.
    cap = []  # Danh sách cặp (điểm âm, vị trí) để sắp xếp.
    for i in range(tong):  # Chấm điểm từng mục.
        diem = _diem_cau(muc[i][0], i, tong)  # Điểm theo nội dung và vị trí.
        if muc[i][1] > 1:  # Lặp liền kề nhiều lần: dấu hiệu nhấn mạnh mạnh.
            diem += 5  # Cộng điểm.
        if dem[muc[i][2]] > 1:  # Nội dung này xuất hiện ở nhiều chỗ khác nhau (diễn biến hội thoại).
            diem += 2  # Cộng điểm để giữ lại các lần xuất hiện.
        cap.append((-diem, i))  # Điểm âm để sắp xếp tăng dần = điểm cao trước.
    cap.sort()  # Điểm cao trước, hòa điểm thì mục đứng trước.
    chon, dung = set(), 0  # Các mục được chọn và tổng độ dài đã dùng.
    for _, i in cap:  # Lấy từng mục theo độ quan trọng.
        do_dai = len(_van_ban_muc(muc[i])) + 1  # Độ dài mục cộng một khoảng trắng.
        if dung + do_dai <= muc_tieu:  # Còn chỗ thì lấy.
            chon.add(i)  # Chọn mục này.
            dung += do_dai  # Cộng vào tổng.
    if not chon:  # Không mục nào vừa.
        return None  # Báo để bên ngoài thử cách khác.
    ket_qua, truoc = [], -1  # Danh sách kết quả và vị trí mục trước đó.
    for i in sorted(chon):  # Xếp lại theo thứ tự gốc để diễn biến không bị đảo.
        if truoc != -1 and i != truoc + 1:  # Có khoảng bị lược giữa hai mục.
            ket_qua.append("…")  # Đánh dấu chỗ đã lược.
        ket_qua.append(_van_ban_muc(muc[i]))  # Thêm mục được chọn.
        truoc = i  # Cập nhật vị trí.
    return " ".join(ket_qua)  # Nối thành một đoạn.


def thu_gon_van_ban(text, muc_tieu):  # Giữ các câu quan trọng nhất cho vừa `muc_tieu` ký tự.
    goc = str(text or "")  # Đảm bảo là chuỗi.
    if len(goc) <= muc_tieu:  # Đã đủ ngắn thì không đụng vào.
        return goc  # Trả nguyên văn.
    ket = _chon_muc(_tach_muc(goc), muc_tieu)  # Cách 1: chọn theo câu.
    if ket is not None:  # Có kết quả thì dùng.
        return ket  # Trả bản gọn.
    menh_de = [[c.strip(), 1, _bo_dau(c)] for c in re.split(r"(?<=[,;:])\s+", goc) if c.strip()]  # Cách 2: câu quá dài thì cắt theo dấu phẩy, chấm phẩy, hai chấm.
    ket = _chon_muc(menh_de, muc_tieu)  # Chọn theo mệnh đề.
    if ket is not None:  # Có kết quả thì dùng.
        return ket  # Trả bản gọn.
    dau = int(muc_tieu * 0.6)  # Cách 3 (cuối cùng): giữ đầu 60%.
    cuoi = max(1, muc_tieu - dau - 3)  # Phần cuối giữ phần còn lại.
    return goc[:dau].rstrip() + " … " + goc[-cuoi:].lstrip()  # Giữ đầu và cuối, bỏ giữa.


def thu_gon_tin_cuoi(messages):  # Trả danh sách tin MỚI với tin user cuối đã gọn; None nếu không cần/không làm được.
    try:  # Bất kỳ lỗi nào cũng quay về bản gốc, không làm hỏng lượt chat.
        if not messages:  # Danh sách rỗng thì không có gì để làm.
            return None  # Giữ nguyên.
        ban_sao = [dict(m) for m in messages]  # Sao chép nông để không sửa danh sách gốc.
        vi_tri = next((i for i in range(len(ban_sao) - 1, -1, -1) if ban_sao[i].get("role") not in ("system", "developer")), None)  # Tìm tin cuối không phải system.
        if vi_tri is None:  # Chỉ có system.
            return None  # Giữ nguyên.
        tin = ban_sao[vi_tri]  # Tin cuối của hội thoại.
        noi_dung = tin.get("content")  # Nội dung của tin đó.
        if tin.get("role") != "user" or not isinstance(noi_dung, str):  # Chỉ làm gọn chữ của người dùng.
            return None  # Ảnh/âm thanh/assistant giữ nguyên.
        if len(noi_dung) <= NGUONG_THU_GON:  # Chưa đủ dài để đáng làm gọn.
            return None  # Giữ nguyên.
        muc_tieu = max(MUC_TOI_THIEU, int(len(noi_dung) * TI_LE_GIU_LAI))  # Độ dài mục tiêu.
        gon = thu_gon_van_ban(noi_dung, muc_tieu)  # Làm gọn theo câu quan trọng.
        if len(gon) >= len(noi_dung):  # Không nhỏ hơn thì vô ích.
            return None  # Giữ nguyên.
        tin["content"] = GHI_CHU_THU_GON + "\n" + gon  # Gắn ghi chú rồi thay bản gọn vào bản sao.
        logger.info("[TOKEN_OPT] condensed before_chars=%d after_chars=%d", len(noi_dung), len(gon))  # Log chỉ có con số.
        return ban_sao  # Trả danh sách mới; danh sách gốc không bị đổi.
    except Exception:  # Không để lỗi nhỏ làm hỏng lượt chat.
        logger.warning("[TOKEN_OPT] condense_failed fallback_original")  # Ghi nhận nhưng không ghi nội dung.
        return None  # Quay về nội dung gốc.