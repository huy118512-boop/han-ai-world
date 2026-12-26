# ============================================================================
# CHẾ ĐỘ DỖ DÀNH CỦA HÂN AI  (1 file duy nhất, mỗi dòng code có chú thích)
# Việc của file này:
#   1) Nhận ra người dùng đang cần được dỗ (buồn, tủi, bị mắng, xin an ủi).
#   2) Nhận ra người dùng đang phàn nàn về chính câu trả lời của Hân.
#   3) Tạo hướng dẫn cho model, và hậu kiểm câu trả lời trước khi gửi đi.
#   4) Có sẵn phần kiểm thử ở cuối file: chạy  python che_do_do_danh.py
# Lưu ý: file này không import main.py nên không bị lỗi import vòng.
# ============================================================================
import unicodedata  # thư viện để chuẩn hoá chữ tiếng Việt
import os  # thư viện đọc biến môi trường (công tắc tắt/bật)
import logging  # thư viện ghi nhật ký lỗi để biết khi nào chế độ này bị lỗi
from difflib import SequenceMatcher  # thư viện so sánh hai câu có giống nhau không

nhat_ky = logging.getLogger("che_do_do_danh")  # nơi ghi nhật ký lỗi của module này
MUC_AN_TOAN = ["immediate", "high", "distress"]  # các mức nguy hiểm: file này nhường cho hệ thống an toàn

# ---------------------------------------------------------------- danh sách từ khoá
TEENCODE = {  # bảng đổi chữ gõ tắt sang chữ chuẩn
    "ko": "không",  # ko -> không
    "bt": "biết",  # bt -> biết
    "ngta": "người ta",  # ngta -> người ta
    "đc": "được",  # đc -> được
    "dc": "được",  # dc -> được
    "z": "vậy",  # z -> vậy
    "zậy": "vậy",  # zậy -> vậy
    "dz": "vậy",  # dz -> vậy
    "tht": "thật",  # tht -> thật
    "m": "mày",  # m -> mày (người dùng gọi Hân)
    "t": "tao",  # t -> tao (người dùng tự xưng)
}  # hết bảng teencode

CUM_MANH = [  # các cụm cho thấy người dùng đang buồn nhiều
    "huhu", "hu hu", "hic", "hix", "khóc", "tủi thân", "tủi",  # khóc, tủi
    "buồn quá", "buồn lắm", "buồn ghê", "buồn thật",  # buồn nhiều
    "mệt quá", "mệt lắm", "chán quá", "nản quá",  # mệt, chán nhiều
    "áp lực quá", "stress quá", "cô đơn", "bị bỏ rơi",  # áp lực, cô đơn
    "không ai hiểu", "thấy tệ", "tệ quá", "tổn thương",  # cảm giác tệ
    "thất vọng", "vô dụng", "ghét bản thân", "đau lòng",  # thất vọng, tự trách
]  # hết danh sách cụm mạnh
CUM_MANH_KHONG_DAU = ["huhu", "buon qua", "buon lam", "met qua", "khoc", "tui than", "co don"]  # cho người gõ không dấu
CUM_NHE = ["buồn", "mệt", "chán", "nản", "áp lực", "stress", "lo lắng", "không ổn", "hơi tệ"]  # buồn nhẹ

CUM_XIN_DO = [  # các cụm xin được dỗ trực tiếp
    "dỗ tớ", "dỗ mình", "dỗ tao", "dỗ em", "dỗ tui", "dỗ con", "dỗ đi", "dỗ tí", "dỗ chút",  # xin dỗ
    "an ủi tớ", "an ủi mình", "an ủi tao", "an ủi em", "an ủi tui", "an ủi đi",  # xin an ủi
    "vỗ về", "xoa dịu", "ôm tớ", "ôm mình", "ôm tao", "ôm em", "ôm tui", "ôm cái",  # xin ôm
    "cần người nghe", "cần ai đó nghe", "cần được dỗ", "cần được ôm",  # cần người nghe
]  # hết danh sách xin dỗ

CUM_TU_CHOI = [  # người dùng không muốn được dỗ / khuyên
    "đừng an ủi", "đừng dỗ", "đừng khuyên", "đừng có khuyên",  # đừng làm
    "khỏi an ủi", "khỏi dỗ", "không cần an ủi", "không cần dỗ", "không cần khuyên",  # khỏi cần
]  # hết danh sách từ chối

THANH_NGU_VUI = ["buồn cười", "tức cười", "chết cười", "cười chết", "cười xỉu", "mệt cười"]  # "buồn" mà là vui
PHU_DINH = [  # các cụm nói rằng mình đã ổn
    "không buồn", "chẳng buồn", "chả buồn", "hết buồn rồi", "đỡ buồn rồi", "đâu có buồn",  # hết buồn
    "hết mệt rồi", "đỡ mệt rồi", "không mệt", "không khóc", "không sao", "ổn rồi",  # hết mệt
]  # hết danh sách phủ định
DAU_CUOI = ["=))", "=)", ":))", ":)", "😂", "🤣", "😆", "😜", "haha", "kkk", "hihi", "lol"]  # dấu hiệu đang cười

GIA_DINH = ["mẹ", "bố", "ba", "má", "cha", "ba mẹ", "bố mẹ", "ông bà"]  # người thân
NGUOI_KHAC = ["thầy", "cô giáo", "sếp", "người yêu", "crush", "bạn thân"]  # người ngoài gia đình
TU_NANG = ["chửi", "mắng", "la", "quát", "đuổi", "chê", "bơ", "bỏ rơi", "nói xấu", "cằn nhằn"]  # hành động làm tổn thương
TU_BAO_LUC = ["đánh", "đập", "nhốt", "bỏ đói", "tát", "đòn", "roi"]  # hành động bạo lực thân thể
TU_XUNG_TU = ["tôi", "mình", "tớ", "tao", "tui", "em"]  # các cách người dùng tự xưng
CAC_VAI = ["mẹ", "bố", "ba", "má", "cha"]  # các vai làm cha mẹ
NGUOI_NOI = TU_XUNG_TU + ["con", "bị"]  # dấu hiệu người nói là người bị ảnh hưởng ("bị sếp chửi", "mẹ chửi con", "mẹ la tớ")

CUM_CHE_HAN = []  # các cụm chắc chắn là đang chê Hân (điền bên dưới)
for _w in TU_XUNG_TU + ["anh", "chị"]:  # duyệt từng cách xưng
    for _y in ["buồn hơn", "khó chịu", "tủi", "bực", "tệ hơn"]:  # duyệt từng cảm giác
        CUM_CHE_HAN.append("làm " + _w + " " + _y)  # ví dụ: "làm tao buồn hơn"
for _c in [  # thêm các cụm chê trực tiếp
    "không biết an ủi", "chẳng biết an ủi", "không biết dỗ", "vô tâm", "khô khan",  # chê khô khan
    "lạnh lùng", "máy móc", "nói chuyện kiểu gì", "trả lời kiểu gì", "nói chuyện như robot",  # chê giọng
]:  # hết danh sách thêm
    CUM_CHE_HAN.append(_c)  # thêm vào danh sách chính

CUM_CHE_CHUNG = [  # các cụm chê mà chưa biết chê ai
    "đáng ghét", "ác quá", "ác vậy", "ác thế", "sao chửi", "sao mắng",  # chê chung
    "sao nói vậy", "sao nói thế", "quá đáng", "tệ quá",  # chê chung (tiếp)
]  # hết danh sách chê chung
TU_GOI_HAN = ["mày", "cậu", "bạn", "hân", "bot"]  # các từ người dùng dùng để gọi Hân

CUM_HOI_CACH = [  # người dùng có hỏi cách xử lý
    "làm sao", "làm thế nào", "làm gì", "nên làm", "nên nói", "cách nào",  # hỏi cách
    "khuyên", "giải pháp", "xử lý sao", "xử lý thế nào", "chỉ tớ cách", "chỉ mình cách",  # xin lời khuyên
]  # hết danh sách hỏi cách
CUM_KIEN_THUC = ["nghĩa là gì", "là gì", "định nghĩa", "giải nghĩa", "khác nhau", "phân biệt"]  # câu hỏi kiến thức

# ---------------------------------------------------------------- hàm phụ nhỏ
def chuan_hoa(text):  # đưa câu về dạng dễ so sánh
    cau = unicodedata.normalize("NFC", str(text or "")).lower()  # chuẩn hoá NFC và viết thường
    for ky_tu in ".,!?;:()\"'…*_~":  # các dấu câu cần bỏ
        cau = cau.replace(ky_tu, " ")  # thay dấu câu bằng dấu cách
    moi = []  # danh sách từ sau khi đổi teencode
    for tu in cau.split():  # duyệt từng từ trong câu
        moi.append(TEENCODE.get(tu, tu))  # đổi teencode nếu có trong bảng
    return " ".join(moi)  # ghép lại thành một câu

def bo_dau(cau):  # bỏ dấu tiếng Việt
    cau = cau.replace("đ", "d")  # đ thành d
    phan_ra = unicodedata.normalize("NFD", cau)  # tách dấu ra khỏi chữ
    ket_qua = ""  # chuỗi kết quả
    for ky_tu in phan_ra:  # duyệt từng ký tự
        if unicodedata.category(ky_tu) != "Mn":  # nếu không phải ký tự dấu
            ket_qua += ky_tu  # giữ lại ký tự
    return ket_qua  # trả về câu không dấu

def co_cum(cau, cum):  # kiểm tra cụm có nằm trong câu không (khớp nguyên từ)
    return (" " + cum + " ") in (" " + cau + " ")  # thêm dấu cách hai đầu để khỏi khớp nhầm một phần từ

def co_mot_trong(cau, danh_sach):  # có ít nhất một cụm trong danh sách xuất hiện không
    for cum in danh_sach:  # duyệt từng cụm
        if co_cum(cau, cum):  # nếu cụm có trong câu
            return True  # tìm thấy rồi
    return False  # không thấy cụm nào

def tim_cum(cau, danh_sach):  # trả về cụm đầu tiên tìm thấy, không có thì trả chuỗi rỗng
    for cum in danh_sach:  # duyệt từng cụm
        if co_cum(cau, cum):  # nếu cụm có trong câu
            return cum  # trả về cụm đó
    return ""  # không thấy

def lay_loi_nguoi_dung(text):  # chỉ lấy lời thật của người dùng, bỏ ghi chú kỹ thuật của Live ("[LIVE SINGLE-FRAME]...", "[LIVE WORLD MODEL]...")
    van_ban = str(text or "")  # đảm bảo là chuỗi
    vi_tri = van_ban.find("[LIVE")  # tìm chỗ bắt đầu ghi chú kỹ thuật
    if vi_tri != -1:  # có ghi chú
        van_ban = van_ban[:vi_tri]  # cắt bỏ phần ghi chú
    return van_ban.strip()  # trả về lời người dùng

def lay_tin_nguoi_dung(recent, so_luong=3):  # lấy vài tin gần nhất của người dùng
    ket_qua = []  # danh sách kết quả
    for muc in list(recent or [])[-so_luong:]:  # duyệt vài lượt cuối
        if isinstance(muc, dict):  # lượt dạng dict
            tin = str(muc.get("user", "") or "")  # lấy phần người dùng
        else:  # lượt dạng chuỗi
            tin = str(muc or "")  # dùng luôn chuỗi
        if tin.strip():  # nếu tin không rỗng
            ket_qua.append(tin.strip())  # thêm vào danh sách
    return ket_qua  # trả về danh sách

def lay_cau_bot_truoc(recent):  # lấy câu trả lời gần nhất của Hân
    for muc in reversed(list(recent or [])):  # duyệt từ lượt mới nhất về cũ
        if isinstance(muc, dict):  # chỉ lượt dạng dict mới có câu của Hân
            tra_loi = str(muc.get("assistant", "") or "").strip()  # lấy câu của Hân
            if tra_loi:  # nếu không rỗng
                return tra_loi  # trả về câu đó
    return ""  # chưa có câu nào

def da_ke_chuyen(recent):  # người dùng đã kể chuyện trong các lượt gần đây chưa
    for tin in lay_tin_nguoi_dung(recent, 3)[:-1]:  # bỏ tin cuối (chính là tin phàn nàn)
        if len(tin) > 25:  # tin dài thì coi như đã kể chuyện
            return True  # đã kể
    return False  # chưa kể

def la_vai_da_khai(cau):  # người dùng đã nói rõ mình là mẹ/bố/con chưa
    for w in TU_XUNG_TU:  # duyệt cách xưng
        for vai in CAC_VAI:  # duyệt từng vai
            if co_cum(cau, w + " là " + vai):  # ví dụ "tôi là mẹ"
                return True  # đã khai vai
        if co_cum(cau, "con " + w):  # ví dụ "con tôi"
            return True  # đã khai vai
        if co_cum(cau, "gọi " + w + " là con"):  # ví dụ "gọi tôi là con"
            return True  # đã khai vai
    return False  # chưa khai vai

def vai_gia_dinh_mo_ho(question):  # câu nhắc mẹ/bố/con nhưng chưa rõ người nói là ai
    cau = chuan_hoa(lay_loi_nguoi_dung(question))  # bỏ ghi chú Live rồi chuẩn hoá câu
    co_nguoi_than = co_mot_trong(cau, GIA_DINH + ["con"])  # có nhắc người thân không
    return co_nguoi_than and not la_vai_da_khai(cau)  # có nhắc nhưng chưa khai vai

def viet_hoa_dau_cau(van_ban):  # viết hoa chữ cái đầu mỗi câu
    ket_qua = ""  # chuỗi kết quả
    can_hoa = True  # đang chờ chữ cái đầu câu
    for ky_tu in van_ban:  # duyệt từng ký tự
        if can_hoa and ky_tu.isalpha():  # gặp chữ cái đầu câu
            ket_qua += ky_tu.upper()  # viết hoa
            can_hoa = False  # xong, không chờ nữa
        else:  # ký tự khác
            ket_qua += ky_tu  # giữ nguyên
        if ky_tu in ".!?…":  # gặp dấu kết thúc câu
            can_hoa = True  # câu sau cần viết hoa
    return ket_qua  # trả về chuỗi đã viết hoa

# ---------------------------------------------------------------- 1. PHÁT HIỆN
def phat_hien_phan_nan(cau, co_cau_truoc):  # xem người dùng có đang phàn nàn không, và phàn nàn ai
    cum = tim_cum(cau, CUM_CHE_HAN)  # tìm cụm chê Hân rõ ràng
    if cum != "":  # nếu có
        return "han", cum  # chắc chắn đang nói về Hân
    cum = tim_cum(cau, CUM_CHE_CHUNG)  # tìm cụm chê chung chung
    if cum != "":  # nếu có
        if co_mot_trong(cau, TU_GOI_HAN):  # có gọi thẳng Hân
            return "han", cum  # đang chê Hân
        if co_cau_truoc:  # Hân vừa nói câu trước đó
            return "chua_ro", cum  # có thể chê câu trước, cũng có thể chê người khác
    return "khong", ""  # không phải phàn nàn

def phat_hien_nhu_cau_do_danh(question, recent=None, crisis_level="none"):  # hàm chính: lượt này có cần dỗ không
    kq = {  # kết quả mặc định: chưa cần dỗ
        "can_do": False, "muc": "khong", "xin_do": False, "hoi_cach": False,  # cần dỗ, mức, xin dỗ, hỏi cách
        "phan_nan": "khong", "cum_phan_nan": "", "nguoi_thu_ba": False,  # phàn nàn, cụm, người thứ ba
        "bao_luc": False, "mo_ho_vai": False, "ly_do": "", "dau_hieu": [],  # bạo lực, mơ hồ vai, lý do, dấu hiệu
    }  # hết kết quả mặc định
    if str(crisis_level or "none") in MUC_AN_TOAN:  # lượt nguy hiểm
        kq["ly_do"] = "an_toan_uu_tien"  # ghi lý do
        return kq  # nhường cho hệ thống an toàn
    question = lay_loi_nguoi_dung(question)  # bỏ ghi chú kỹ thuật của Live nếu có
    tho = str(question or "").lower()  # câu gốc (để tìm dấu cười)
    cau = chuan_hoa(question)  # câu đã chuẩn hoá
    if co_mot_trong(cau, CUM_TU_CHOI):  # người dùng không muốn được dỗ
        kq["ly_do"] = "nguoi_dung_tu_choi"  # ghi lý do
        return kq  # tôn trọng, không dỗ
    if co_mot_trong(cau, CUM_KIEN_THUC) and not co_mot_trong(cau, CUM_XIN_DO):  # câu hỏi kiến thức
        kq["ly_do"] = "cau_hoi_kien_thuc"  # ghi lý do
        return kq  # không dỗ
    sach = " " + cau + " "  # câu để xoá thành ngữ vui và phủ định
    for cum in THANH_NGU_VUI + PHU_DINH:  # duyệt từng cụm cần xoá
        sach = sach.replace(" " + cum + " ", " ")  # xoá cụm khỏi câu
    sach = sach.strip()  # bỏ dấu cách thừa
    muc = "khong"  # mức ban đầu
    if co_mot_trong(sach, CUM_XIN_DO):  # xin được dỗ
        kq["xin_do"] = True  # ghi nhận
        kq["dau_hieu"].append("xin_do")  # thêm dấu hiệu
        muc = "manh"  # mức mạnh
    if co_mot_trong(sach, CUM_MANH) or co_mot_trong(bo_dau(sach), CUM_MANH_KHONG_DAU):  # buồn nhiều
        kq["dau_hieu"].append("buon_nhieu")  # thêm dấu hiệu
        muc = "manh"  # mức mạnh
    elif co_mot_trong(sach, CUM_NHE) and muc == "khong":  # buồn nhẹ
        kq["dau_hieu"].append("buon_nhe")  # thêm dấu hiệu
        muc = "nhe"  # mức nhẹ
    co_nguoi_than = co_mot_trong(sach, GIA_DINH + ["con"])  # có nhắc người thân
    lien_quan = co_mot_trong(sach, NGUOI_NOI)  # người nói có liên quan không (tránh nhầm với chuyện kể về người khác)
    if lien_quan and co_mot_trong(sach, TU_NANG) and (co_mot_trong(sach, GIA_DINH) or co_mot_trong(sach, NGUOI_KHAC)):  # bị người khác nói nặng
        kq["nguoi_thu_ba"] = True  # ghi nhận
        kq["dau_hieu"].append("bi_noi_nang")  # thêm dấu hiệu
        muc = "manh"  # mức mạnh
    if lien_quan and co_mot_trong(sach, TU_BAO_LUC) and co_nguoi_than:  # có dấu hiệu bị đánh
        kq["bao_luc"] = True  # ghi nhận
        kq["nguoi_thu_ba"] = True  # cũng là người thứ ba
        kq["dau_hieu"].append("bao_luc")  # thêm dấu hiệu
        muc = "manh"  # mức mạnh
    co_cau_truoc = lay_cau_bot_truoc(recent) != ""  # Hân đã từng trả lời trong cuộc này chưa
    loai, cum_chua = phat_hien_phan_nan(cau, co_cau_truoc)  # kiểm tra phàn nàn
    if loai != "khong":  # có phàn nàn
        kq["phan_nan"] = loai  # ghi loại phàn nàn
        kq["cum_phan_nan"] = cum_chua  # ghi cụm phàn nàn
        kq["dau_hieu"].append("phan_nan_" + loai)  # thêm dấu hiệu
        if loai == "han":  # chắc chắn chê Hân
            muc = "manh"  # người dùng đang buồn, dỗ mạnh
        elif muc == "khong":  # chưa rõ thì chỉ cần mức nhẹ
            muc = "nhe"  # mức nhẹ
    if muc == "khong" and len(cau) <= 20:  # tin rất ngắn
        for tin in lay_tin_nguoi_dung(recent, 2):  # xem hai tin trước
            tin_chuan = chuan_hoa(tin)  # chuẩn hoá tin cũ
            if co_mot_trong(tin_chuan, CUM_MANH) or co_mot_trong(bo_dau(tin_chuan), CUM_MANH_KHONG_DAU):  # tin cũ đang buồn
                kq["dau_hieu"].append("noi_tiep")  # thêm dấu hiệu
                muc = "nhe"  # vẫn dỗ nhưng nhẹ
                break  # tìm thấy rồi thì dừng
    dang_cuoi = False  # có dấu cười không
    for dau in DAU_CUOI:  # duyệt các dấu cười
        if dau in tho:  # nếu câu có dấu cười
            dang_cuoi = True  # ghi nhận
    if dang_cuoi and not kq["xin_do"] and kq["phan_nan"] == "khong":  # đang đùa, không phải xin dỗ hay chê
        if muc == "manh" and not kq["nguoi_thu_ba"]:  # buồn mạnh mà có cười
            muc = "nhe"  # hạ xuống nhẹ, vì có thể là cười gượng
        elif muc == "nhe":  # buồn nhẹ mà có cười
            muc = "khong"  # coi là đùa
            kq["dau_hieu"].append("dang_dua")  # ghi dấu hiệu đùa
    kq["hoi_cach"] = co_mot_trong(cau, CUM_HOI_CACH)  # có hỏi cách xử lý không
    kq["mo_ho_vai"] = vai_gia_dinh_mo_ho(question)  # có mơ hồ vai gia đình không
    kq["muc"] = muc  # ghi mức cuối cùng
    kq["can_do"] = muc != "khong"  # có mức thì cần dỗ
    kq["ly_do"] = "ok" if kq["can_do"] else "khong_co_dau_hieu"  # ghi lý do
    return kq  # trả về kết quả

# ---------------------------------------------------------------- ghi nhớ lỗi trong ngữ cảnh hiện tại
def cap_nhat_ghi_chu_loi(ghi_chu_cu, tin_hieu, luot):  # ghi nhận Hân vừa bị phàn nàn để tránh lặp lại
    ghi_chu = []  # danh sách ghi chú mới
    for g in list(ghi_chu_cu or []):  # duyệt ghi chú cũ
        if isinstance(g, dict) and luot - int(g.get("luot", 0)) <= 4:  # chỉ giữ ghi chú trong 4 lượt gần nhất
            ghi_chu.append(g)  # giữ lại
    if tin_hieu.get("phan_nan") == "han":  # lượt này người dùng chê Hân
        ghi_chu.append({"luot": luot, "kieu": tin_hieu.get("cum_phan_nan", "")})  # ghi nhận lỗi mới
    return ghi_chu[-3:]  # chỉ giữ tối đa 3 ghi chú

# ---------------------------------------------------------------- 2. HƯỚNG DẪN CHO MODEL
def tao_huong_dan_do_danh(tin_hieu, ghi_chu=None, cau_truoc="", gan_day=None):  # tạo các dòng hướng dẫn cho lượt này
    dong = []  # danh sách dòng hướng dẫn
    if ghi_chu and tin_hieu.get("phan_nan") != "han":  # mấy lượt trước đã bị chê mà lượt này không chê lại
        kieu = ghi_chu[-1].get("kieu", "")  # lấy kiểu bị chê gần nhất
        dong.append("Mấy lượt gần đây người dùng đã phàn nàn về cách Hân trả lời (" + str(kieu) + "): tiếp tục tránh giọng khô khan, khuyên dạy hay trêu đùa.")  # nhắc tránh lặp lỗi
    if not tin_hieu.get("can_do"):  # lượt này không cần dỗ
        return dong  # chỉ trả về nhắc nhở (nếu có)
    manh = tin_hieu.get("muc") == "manh"  # mức mạnh hay nhẹ
    dong.append("CHẾ ĐỘ DỖ DÀNH: người dùng cần được dỗ trước, giải quyết sau.")  # dòng mở đầu
    if gan_day:  # có các tin gần đây
        tom_tat = " | ".join([t[:100] for t in gan_day[-3:]])  # ghép 3 tin gần nhất, mỗi tin cắt 100 ký tự
        dong.append("Chuyện đang diễn ra (từ các lượt gần nhất, KHÔNG bắt người dùng kể lại): " + tom_tat.replace("\n", " "))  # cho model biết bối cảnh
    dong.append("Câu đầu ghi nhận đúng cảm xúc cụ thể của họ, không lặp nguyên văn lời họ, không mở bằng 'mình hiểu cảm giác muốn...'.")  # quy tắc mở đầu
    dong.append("Dài " + ("3-4" if manh else "2-3") + " câu, giọng dịu. Không đùa, không '=)))', tối đa một emoji nhẹ như 🥺.")  # quy tắc độ dài và emoji
    dong.append("Giữ NGUYÊN cặp xưng hô hiện tại của người dùng, không tự đổi sang cách xưng khác.")  # quy tắc xưng hô
    dong.append("Giữ giọng riêng của tính cách hiện tại (chỉ bỏ phần đùa/slang quá đà), đừng chuyển sang giọng của tính cách khác.")  # giữ giọng persona
    dong.append("Không dùng câu sáo rỗng: 'vui lên đi', 'chuyện nhỏ mà', 'đừng nghĩ nữa', 'mọi chuyện sẽ ổn thôi', 'ít nhất thì'.")  # cấm sáo rỗng
    dong.append("Không kết bằng câu mời mọc khuôn mẫu ('nếu cần mình sẵn sàng lắng nghe'). Mỗi lượt tối đa MỘT câu hỏi ngắn, hoặc không hỏi.")  # cấm câu kết mẫu
    dong.append("Không đứng ra bênh hoặc kết tội người thứ ba, không nói giảm việc bị tổn thương.")  # trung lập với người thứ ba
    if tin_hieu.get("phan_nan") == "han":  # người dùng chê Hân
        dong.append("Người dùng đang nói chính câu trả lời trước của Hân làm họ khó chịu. KHÔNG cãi, KHÔNG hỏi vặn kiểu 'ác chỗ nào', KHÔNG cười hay trêu.")  # cấm cãi lại
        dong.append("Xin lỗi tự nhiên MỘT câu đúng vào lỗi vừa rồi, rồi dỗ tiếp ngay, đừng xin lỗi suông rồi đổi chủ đề.")  # xin lỗi đúng chỗ
        if cau_truoc:  # có câu trước của Hân
            dong.append("Câu trước của Hân (chỉ để TRÁNH lặp kiểu đó, không trích lại): " + cau_truoc[:160].replace("\n", " "))  # tránh lặp
    if tin_hieu.get("phan_nan") == "chua_ro":  # chưa rõ chê ai
        dong.append("Chưa rõ người dùng đang nói về Hân hay người khác: KHÔNG tự đoán. Hỏi lại nhẹ đúng MỘT câu, và nói rõ nếu là do Hân thì Hân xin lỗi.")  # hỏi lại nhẹ
    if tin_hieu.get("xin_do"):  # người dùng xin dỗ
        dong.append("Người dùng xin được dỗ: dỗ trực tiếp, ấm, theo cặp xưng hô hiện tại.")  # dỗ trực tiếp
    if tin_hieu.get("mo_ho_vai"):  # chưa rõ vai gia đình
        dong.append("Người dùng nhắc mẹ/bố/con mà chưa nói rõ mình là ai: không đoán vai, không gọi họ là 'mẹ ơi/con ơi'.")  # không đoán vai
    if tin_hieu.get("nguoi_thu_ba"):  # bị người khác nói nặng
        dong.append("Nếu họ hỏi trực tiếp (được không/đúng không), trả lời thật lòng và dịu: bị chửi mắng làm người ta đau là có thật.")  # trả lời thật lòng
    if tin_hieu.get("bao_luc"):  # có dấu hiệu bạo lực
        dong.append("Có dấu hiệu bị đánh: hỏi nhẹ xem họ có an toàn không và nhắc một lần là có thể nói với người lớn đáng tin. Quy tắc an toàn của hệ thống vẫn được ưu tiên.")  # an toàn trước
    if tin_hieu.get("hoi_cach"):  # có hỏi cách
        dong.append("Họ có hỏi cách xử lý: dỗ một câu trước, rồi gợi ý 2-3 ý bằng văn xuôi, không gạch đầu dòng, không bài tập thở.")  # cho lời khuyên có kiểm soát
    else:  # không hỏi cách
        dong.append("Họ CHƯA xin lời khuyên: không đưa giải pháp, danh sách việc cần làm hay bài tập thở.")  # cấm khuyên sớm
    return dong  # trả về danh sách dòng hướng dẫn

# ---------------------------------------------------------------- GIỌNG THEO 21 TÍNH CÁCH
# 21 tính cách được chia thành 5 nhóm giọng dựa trên chỉ số thật (ấm, trực tiếp, biểu cảm, slang).
# Tính cách lạ, rỗng hoặc bị lỗi sẽ rơi vào nhóm "chung" (mẫu câu trung tính ở cau_do_du_phong).
NHOM_TINH_CACH = {  # tên tính cách -> nhóm giọng
    "am_ap": "gan_gui", "hai_huoc": "gan_gui", "gen_z_nhe": "gan_gui", "ban_hoc": "gan_gui", "nang_luong": "gan_gui",  # thân, hơi teen
    "diem_tinh": "diu_cham", "cham_rai": "diu_cham", "thau_cam": "diu_cham",  # dịu, chậm, ít chữ
    "khich_le": "dong_vien", "mentor": "dong_vien", "gia_su": "dong_vien",  # ấm, khích lệ nhẹ
    "thang_than": "thang_dich", "ky_luat": "thang_dich", "thuc_te": "thang_dich",  # thẳng, ngắn
    "toi_gian": "thang_dich", "huong_giai_phap": "thang_dich", "co_van_du_an": "thang_dich",  # thẳng, ngắn (tiếp)
    "phan_tich": "tri_tue", "logic": "tri_tue", "to_mo": "tri_tue", "sang_tao": "tri_tue",  # tò mò, ít biểu cảm
}  # hết bảng nhóm
NHOM_KHONG_EMOJI = ["diu_cham", "thang_dich", "tri_tue"]  # các nhóm có biểu cảm gần bằng 0 nên không dùng emoji

CAU_THEO_NHOM = {  # mỗi nhóm có đủ các loại câu cần để ghép thành câu dự phòng
    "gan_gui": {  # nhóm thân thiết, ấm, hơi teen
        "xin_loi": "Ơ, {me} xin lỗi nha 🥺", "khong_cai": "Nãy {me} nói làm {you} buồn thêm rồi, {me} không cãi nữa đâu.",  # xin lỗi, không cãi
        "manh": "Nghe tủi thật á, {me} thương {you} ghê.", "nhe": "Ừm, nghe hơi nặng lòng nhỉ.",  # ghi nhận cảm xúc
        "moi_ke": "{you} kể {me} nghe chuyện vừa rồi được không?", "nghe_truoc": "{me} nghe {you} trước, chưa vội tìm cách đâu.",  # mời kể, nghe trước
        "hoi_lai": "Ơ, {you} đang nói về {me} hay chuyện khác vậy? Nếu là {me} thì {me} xin lỗi nha.",  # hỏi lại khi chưa rõ
        "noi_nang": "Bị nói nặng lời vậy thì buồn lắm luôn.", "o_day": "{me} ở đây nghe nè.",  # bị nói nặng, ở đây
    },  # hết nhóm gần gũi
    "diu_cham": {  # nhóm dịu, chậm, ít chữ
        "xin_loi": "{me} xin lỗi {you}.", "khong_cai": "Lúc nãy {me} nói chưa đủ dịu dàng, và {me} sẽ không cãi lại.",  # xin lỗi, không cãi
        "manh": "Chuyện này chắc nặng lòng lắm.", "nhe": "Nghe có vẻ {you} đang không thoải mái.",  # ghi nhận cảm xúc
        "moi_ke": "Khi nào muốn, {you} kể {me} nghe nhé?", "nghe_truoc": "{me} cứ ngồi nghe {you} trước đã.",  # mời kể, nghe trước
        "hoi_lai": "{you} đang nói về {me} hay về chuyện khác vậy? Nếu là {me} thì {me} xin lỗi.",  # hỏi lại khi chưa rõ
        "noi_nang": "Bị nói như vậy chắc đau lắm.", "o_day": "{me} ở đây với {you}.",  # bị nói nặng, ở đây
    },  # hết nhóm dịu chậm
    "dong_vien": {  # nhóm ấm, khích lệ nhẹ
        "xin_loi": "{me} xin lỗi {you} nhé.", "khong_cai": "Nãy {me} trả lời chưa đúng lúc, {me} nhận lỗi này.",  # xin lỗi, không cãi
        "manh": "Chuyện này làm {you} tổn thương thật, và cảm giác đó là có thật.", "nhe": "{you} đang gánh khá nhiều rồi đúng không.",  # ghi nhận cảm xúc
        "moi_ke": "{you} muốn kể {me} nghe chuyện vừa rồi không?", "nghe_truoc": "{me} nghe {you} trước, chưa cần vội giải quyết gì.",  # mời kể, nghe trước
        "hoi_lai": "{me} muốn chắc là hiểu đúng: {you} đang nói về cách {me} vừa trả lời hay về chuyện khác? Nếu là {me} thì {me} xin lỗi.",  # hỏi lại khi chưa rõ
        "noi_nang": "Bị nói nặng lời thì ai cũng đau, {you} không sai khi thấy buồn.", "o_day": "{me} ở bên cạnh {you} lúc này.",  # bị nói nặng, ở đây
    },  # hết nhóm khích lệ
    "thang_dich": {  # nhóm thẳng, ngắn gọn nhưng vẫn dịu
        "xin_loi": "{me} xin lỗi.", "khong_cai": "Nãy {me} nói chưa ổn, {me} không cãi.",  # xin lỗi, không cãi
        "manh": "Chuyện này nặng thật.", "nhe": "Nghe là biết {you} đang khó chịu.",  # ghi nhận cảm xúc
        "moi_ke": "{you} muốn kể chuyện gì xảy ra không?", "nghe_truoc": "{me} nghe {you} trước đã.",  # mời kể, nghe trước
        "hoi_lai": "{you} đang nói về {me} hay chuyện khác? Nếu là {me} thì {me} xin lỗi.",  # hỏi lại khi chưa rõ
        "noi_nang": "Bị nói nặng như vậy thì ai cũng đau.", "o_day": "{me} đang nghe.",  # bị nói nặng, ở đây
    },  # hết nhóm thẳng
    "tri_tue": {  # nhóm tò mò, ít biểu cảm
        "xin_loi": "{me} xin lỗi {you}.", "khong_cai": "Có vẻ cách {me} trả lời vừa rồi làm {you} thấy không được lắng nghe, và {me} không cãi lại.",  # xin lỗi, không cãi
        "manh": "Nghe như chuyện này đang làm {you} đau thật sự.", "nhe": "Có vẻ có điều gì đó đang làm {you} nặng lòng.",  # ghi nhận cảm xúc
        "moi_ke": "{you} muốn kể {me} nghe điều gì đã xảy ra không?", "nghe_truoc": "{me} nghe {you} trước, chưa phân tích gì vội.",  # mời kể, nghe trước
        "hoi_lai": "{me} chưa chắc {you} đang nói về cách {me} trả lời hay về chuyện khác, {you} nói rõ giúp {me} nhé? Nếu là {me} thì {me} xin lỗi.",  # hỏi lại khi chưa rõ
        "noi_nang": "Bị nói nặng lời như vậy thì thấy tổn thương là chuyện dễ hiểu.", "o_day": "{me} đang nghe {you}.",  # bị nói nặng, ở đây
    },  # hết nhóm trí tuệ
}  # hết bảng câu theo nhóm

def nhom_giong(persona_id):  # từ tên tính cách lấy ra nhóm giọng, không biết thì trả "chung"
    ten = str(persona_id or "").strip().lower()  # chuẩn hoá tên (số, None, chuỗi lạ đều xử lý được)
    return NHOM_TINH_CACH.get(ten, "chung")  # không có trong bảng thì dùng nhóm chung

def cau_theo_tinh_cach(tin_hieu, nhom, me, you, da_ke):  # ghép câu dự phòng theo giọng của nhóm
    mau = CAU_THEO_NHOM[nhom]  # lấy bộ câu của nhóm
    if tin_hieu.get("phan_nan") == "han" and da_ke:  # bị chê, người dùng đã kể chuyện
        cac_phan = [mau["xin_loi"], mau["khong_cai"], mau["nghe_truoc"]]  # xin lỗi, không cãi, nghe trước (không bắt kể lại)
    elif tin_hieu.get("phan_nan") == "han":  # bị chê, chưa biết chuyện
        cac_phan = [mau["xin_loi"], mau["khong_cai"], mau["moi_ke"], mau["nghe_truoc"]]  # xin lỗi, không cãi, mời kể, nghe trước
    elif tin_hieu.get("phan_nan") == "chua_ro":  # chưa rõ chê ai
        cac_phan = [mau["hoi_lai"]]  # chỉ hỏi lại một câu
    elif tin_hieu.get("nguoi_thu_ba"):  # bị người khác nói nặng
        cac_phan = [mau["noi_nang"], mau["moi_ke"]]  # ghi nhận rồi mời kể
    elif tin_hieu.get("muc") == "manh":  # buồn nhiều
        cac_phan = [mau["manh"], mau["o_day"]]  # ghi nhận rồi ở đây
    else:  # buồn nhẹ
        cac_phan = [mau["nhe"], mau["moi_ke"]]  # ghi nhận nhẹ rồi mời kể
    return viet_hoa_dau_cau(" ".join(cac_phan).format(me=me, you=you))  # điền xưng hô và viết hoa đầu câu

# ---------------------------------------------------------------- 3. HẬU KIỂM
CAU_SAO_ROT = [  # các cụm sáo rỗng hoặc câu kết khuôn mẫu cần bỏ
    "hiểu cảm giác muốn", "sẵn sàng lắng nghe", "mình sẵn sàng", "tớ sẵn sàng", "hân sẵn sàng",  # câu mẫu
    "nếu cần lời khuyên", "nếu bạn cần", "nếu cậu cần", "nếu cần mình", "nếu cần tớ",  # câu kết mẫu
    "vui lên đi", "chuyện nhỏ mà", "đừng nghĩ nữa", "đừng buồn nữa", "mọi chuyện sẽ ổn",  # sáo rỗng
    "ít nhất thì", "ai cũng từng", "ai cũng vậy", "nghĩ tích cực", "luôn ở đây",  # sáo rỗng (tiếp)
]  # hết danh sách sáo rỗng
CAU_CAI_LAI = ["ác chỗ nào", "đâu có ác", "có đâu", "làm gì mà", "đâu có làm gì", "có làm gì đâu", "mình có làm gì", "hân có làm gì"]  # các kiểu cãi lại người dùng
CAU_BAT_KE_LAI = ["kể lại", "kể từ đầu", "nói lại từ đầu", "chuyện gì đã xảy ra"]  # các kiểu bắt kể lại
CAU_BAI_TAP_THO = ["hít vào", "hít thở", "thở ra", "thở sâu", "bài tập thở", "grounding"]  # bài tập thở
DAU_CUOI_XOA = ["=)))", "=))", "=)", ":))", ":)", "😂", "🤣", "😆", "😜", "haha", "kkk"]  # dấu cười cần xoá (dài trước)
EMOJI_DUOC_GIU = ["🥺", "🫂", "💜", "🥹", "😢"]  # emoji nhẹ, chỉ giữ một cái
CAC_MO_DAU_GOI_NHAM = ["mẹ ơi", "bố ơi", "ba ơi", "má ơi", "cha ơi", "con ơi"]  # cách gọi dễ đoán nhầm vai

def tach_cau(van_ban):  # tách đoạn văn thành từng câu
    cac_cau = []  # danh sách câu
    hien_tai = ""  # câu đang ghép
    i = 0  # vị trí đang xét
    while i < len(van_ban):  # duyệt hết chuỗi
        if van_ban[i:i + 3] == "|||":  # ranh giới giữa các bong bóng chat
            if hien_tai.strip():  # câu đang ghép không rỗng
                cac_cau.append(hien_tai.strip())  # lưu câu
            hien_tai = ""  # bắt đầu câu mới
            i += 3  # nhảy qua dấu |||
            continue  # sang vòng lặp tiếp
        ky_tu = van_ban[i]  # lấy ký tự hiện tại
        hien_tai += ky_tu  # thêm vào câu đang ghép
        if ky_tu in ".!?…\n":  # gặp dấu kết thúc câu
            if hien_tai.strip():  # câu không rỗng
                cac_cau.append(hien_tai.strip())  # lưu câu
            hien_tai = ""  # bắt đầu câu mới
        i += 1  # sang ký tự tiếp
    if hien_tai.strip():  # còn câu dở cuối cùng
        cac_cau.append(hien_tai.strip())  # lưu lại
    return cac_cau  # trả về danh sách câu

def giu_toi_da_mot_emoji(van_ban):  # chỉ giữ emoji nhẹ đầu tiên, bỏ các cái sau
    ket_qua = ""  # chuỗi kết quả
    da_giu = False  # đã giữ một emoji chưa
    for ky_tu in van_ban:  # duyệt từng ký tự
        if ky_tu in EMOJI_DUOC_GIU:  # là emoji nhẹ
            if da_giu:  # đã giữ một cái rồi
                continue  # bỏ cái này
            da_giu = True  # ghi nhận đã giữ
        ket_qua += ky_tu  # thêm ký tự vào kết quả
    return ket_qua  # trả về chuỗi

def cau_do_du_phong(tin_hieu, question, me="Hân", you="cậu", cau_truoc="", da_ke=False, persona_id=None):  # câu dỗ dùng khi câu của model bị lọc hết
    nhom = nhom_giong(persona_id)  # xem tính cách này thuộc nhóm giọng nào
    if nhom != "chung":  # biết tính cách thì dùng câu theo giọng của nó
        try:  # thử ghép câu theo tính cách
            cau_rieng = cau_theo_tinh_cach(tin_hieu, nhom, me, you, da_ke)  # ghép câu theo giọng nhóm
            giong_truoc = cau_truoc != "" and SequenceMatcher(None, cau_rieng.lower(), cau_truoc.lower()).ratio() >= 0.85  # có giống câu trước không
            if not giong_truoc:  # không lặp câu trước
                return cau_rieng  # dùng câu theo tính cách
        except Exception:  # ghép bị lỗi (thiếu khoá, định dạng sai...)
            nhat_ky.warning("Lỗi ghép câu theo tính cách %s, dùng mẫu chung", persona_id, exc_info=True)  # ghi lỗi
    # từ đây trở xuống là MẪU CHUNG: dùng cho tính cách lạ/rỗng, hoặc khi câu theo tính cách bị lặp hay bị lỗi
    if tin_hieu.get("phan_nan") == "han" and da_ke:  # bị chê và người dùng đã kể chuyện rồi
        cac_mau = [  # các mẫu, không bắt kể lại
            "{me} xin lỗi nha, nãy {me} trả lời chưa làm {you} thấy được an ủi. {me} không cãi nữa đâu. Chuyện nãy nghe tủi thật, {me} ở đây với {you} nè.",  # mẫu 1
            "Xin lỗi {you} nha, nãy {me} nói chưa đúng lúc. {me} nghe {you} trước, chưa cần vội tìm cách gì hết.",  # mẫu 2
        ]  # hết mẫu
    elif tin_hieu.get("phan_nan") == "han":  # bị chê, chưa biết chuyện
        cac_mau = [  # các mẫu có mời kể
            "{me} xin lỗi nha. Hình như cách {me} vừa trả lời làm {you} thấy chưa được an ủi. {me} không cãi nữa đâu. {you} muốn kể {me} nghe chuyện gì xảy ra không? {me} nghe {you} trước, chưa vội tìm cách đâu.",  # mẫu 1
            "Ơ, {me} xin lỗi {you} nha. Nãy {me} nói làm {you} buồn thêm rồi. {me} nghe {you} nè, kể {me} nghe từ từ cũng được.",  # mẫu 2
        ]  # hết mẫu
    elif tin_hieu.get("phan_nan") == "chua_ro":  # chưa rõ chê ai
        cac_mau = [  # các mẫu hỏi lại nhẹ
            "{me} chưa chắc {you} đang nói về {me} hay về chuyện khác. {you} nói rõ giúp {me} được không? Nếu là do {me} thì {me} xin lỗi trước nha.",  # mẫu 1
            "Ơ, {you} đang nói về cách {me} vừa trả lời, hay về chuyện khác vậy? Nếu là {me} thì {me} xin lỗi nha.",  # mẫu 2
        ]  # hết mẫu
    elif tin_hieu.get("nguoi_thu_ba"):  # bị người khác nói nặng
        cac_mau = [  # các mẫu trung tính về vai
            "Nghe nặng nề thật. Chuyện vừa rồi sao vậy, cứ kể từ từ nha.",  # mẫu 1
            "Bị nói nặng lời như vậy thì ai cũng buồn. Cứ kể {me} nghe từ từ nha.",  # mẫu 2
        ]  # hết mẫu
    elif tin_hieu.get("muc") == "manh":  # buồn nhiều
        cac_mau = [  # các mẫu dỗ mạnh
            "Ôi, nghe tủi thật đó. {me} ở đây nghe nè, cứ kể từ từ cũng được.",  # mẫu 1
            "Nghe mà thương ghê. Cứ kể từ từ nha, {me} nghe hết nè.",  # mẫu 2
        ]  # hết mẫu
    else:  # buồn nhẹ
        cac_mau = [  # các mẫu dỗ nhẹ
            "Ừm, nghe có vẻ không dễ chịu chút nào. {me} nghe nè.",  # mẫu 1
            "Nghe hơi nặng lòng nhỉ. Kể {me} nghe thêm được không?",  # mẫu 2
        ]  # hết mẫu
    so = sum(ord(c) for c in str(question)) % len(cac_mau)  # chọn mẫu theo câu hỏi (cố định, không ngẫu nhiên)
    cau = viet_hoa_dau_cau(cac_mau[so].format(me=me, you=you))  # điền xưng hô và viết hoa đầu câu
    if cau_truoc and SequenceMatcher(None, cau.lower(), cau_truoc.lower()).ratio() >= 0.85:  # giống câu trước
        so = (so + 1) % len(cac_mau)  # đổi sang mẫu khác để khỏi lặp
        cau = viet_hoa_dau_cau(cac_mau[so].format(me=me, you=you))  # tạo lại câu
    return cau  # trả về câu dự phòng

def hau_kiem_do_danh(text, question, recent=None, crisis_level="none", me="Hân", you="cậu", persona_id=None):  # làm sạch câu trả lời trong lượt cần dỗ
    question = lay_loi_nguoi_dung(question)  # bỏ ghi chú kỹ thuật của Live nếu có
    tin_hieu = phat_hien_nhu_cau_do_danh(question, recent, crisis_level)  # xem lượt này có cần dỗ không
    if not tin_hieu["can_do"]:  # không cần dỗ (hoặc lượt an toàn)
        return text  # giữ nguyên câu của model
    van_ban = str(text or "")  # câu của model
    nhan = ""  # chỗ giữ marker [SKIN:...] ở cuối
    vi_tri = van_ban.rfind("[SKIN:")  # tìm marker
    if vi_tri != -1 and van_ban.rstrip().endswith("]"):  # có marker ở cuối câu
        nhan = van_ban[vi_tri:].strip()  # lưu marker
        van_ban = van_ban[:vi_tri]  # bỏ marker khỏi câu
    cau_truoc = lay_cau_bot_truoc(recent)  # câu trước của Hân
    if not la_vai_da_khai(chuan_hoa(question)):  # người dùng chưa khai vai
        thap = van_ban.lstrip().lower()  # câu viết thường để so sánh
        for mo_dau in CAC_MO_DAU_GOI_NHAM:  # duyệt từng cách gọi
            if thap.startswith(mo_dau):  # câu mở bằng cách gọi nhầm vai
                van_ban = van_ban.lstrip()[len(mo_dau):].lstrip(" ,!.:")  # cắt cụm đó đi
                break  # xong
    ke_roi = da_ke_chuyen(recent)  # người dùng đã kể chuyện chưa
    giu = []  # danh sách câu được giữ lại
    da_hoi = False  # đã có một câu hỏi chưa
    for cau in tach_cau(van_ban):  # duyệt từng câu
        thap = unicodedata.normalize("NFC", cau).lower()  # viết thường để so sánh
        if any(c in thap for c in CAU_SAO_ROT):  # câu sáo rỗng hoặc câu kết mẫu
            continue  # bỏ câu này
        if tin_hieu["nguoi_thu_ba"] and "điều chỉnh" in thap:  # nói giảm việc bị chửi mắng
            continue  # bỏ câu này
        if tin_hieu["phan_nan"] != "khong" and any(c in thap for c in CAU_CAI_LAI):  # cãi lại người dùng
            continue  # bỏ câu này
        if ke_roi and any(c in thap for c in CAU_BAT_KE_LAI):  # bắt người dùng kể lại
            continue  # bỏ câu này
        if not tin_hieu["hoi_cach"] and any(c in thap for c in CAU_BAI_TAP_THO):  # tự đưa bài tập thở
            continue  # bỏ câu này
        for dau in DAU_CUOI_XOA:  # duyệt dấu cười
            cau = cau.replace(dau, "")  # xoá dấu cười
        cau = cau.strip()  # bỏ dấu cách thừa
        if cau.startswith("-") or cau.startswith("*") or cau.startswith("•"):  # câu có gạch đầu dòng
            cau = cau[1:].strip()  # bỏ gạch đầu dòng
        if cau == "":  # câu rỗng sau khi xoá
            continue  # bỏ câu này
        if cau.endswith("?"):  # câu hỏi
            if da_hoi:  # đã có một câu hỏi rồi
                continue  # bỏ câu hỏi thứ hai
            da_hoi = True  # ghi nhận
        giu.append(cau)  # giữ câu này
    nhom = nhom_giong(persona_id)  # nhóm giọng của tính cách hiện tại
    toi_da = 7 if tin_hieu["hoi_cach"] else (4 if tin_hieu["muc"] == "manh" else 3)  # số câu tối đa
    if nhom == "thang_dich" and not tin_hieu["hoi_cach"]:  # nhóm thẳng thì nói ngắn hơn
        toi_da = min(toi_da, 3)  # tối đa 3 câu
    ket_qua = " ".join(giu[:toi_da])  # ghép các câu được giữ
    qua_ngan = tin_hieu["phan_nan"] == "han" and "xin lỗi" not in ket_qua.lower() and len(ket_qua) < 40  # bị chê mà model chỉ viết rất ngắn, không xin lỗi
    if tin_hieu["phan_nan"] == "han" and "xin lỗi" not in ket_qua.lower() and not qua_ngan and ket_qua != "":  # bị chê, câu đủ dài nhưng chưa xin lỗi
        ket_qua = viet_hoa_dau_cau(me + " xin lỗi nha.") + " " + ket_qua  # thêm câu xin lỗi ở đầu
    if tin_hieu["phan_nan"] == "chua_ro" and "?" not in ket_qua and ket_qua != "":  # chưa rõ chê ai mà chưa hỏi lại
        ket_qua = ket_qua + " " + viet_hoa_dau_cau(you + " đang nói về " + me + " hay chuyện khác vậy?")  # thêm câu hỏi lại nhẹ
    ket_qua = giu_toi_da_mot_emoji(ket_qua)  # chỉ giữ một emoji nhẹ
    if nhom in NHOM_KHONG_EMOJI:  # nhóm ít biểu cảm thì không dùng emoji
        for e in EMOJI_DUOC_GIU:  # duyệt từng emoji nhẹ
            ket_qua = ket_qua.replace(e, "").replace("  ", " ").strip()  # xoá emoji đó
    lap_lai = cau_truoc != "" and SequenceMatcher(None, ket_qua.lower(), cau_truoc.lower()).ratio() >= 0.85  # giống hệt câu trước
    if len(ket_qua) < 12 or lap_lai or qua_ngan:  # câu bị lọc hết, bị lặp, hoặc quá mỏng khi người dùng đang chê
        ket_qua = cau_do_du_phong(tin_hieu, question, me, you, cau_truoc, ke_roi, persona_id)  # dùng câu dự phòng theo tính cách
    for vui in ["laugh", "silly", "happy", "cute", "proud"]:  # các biểu cảm vui không hợp lúc đang dỗ
        nhan = nhan.replace("[SKIN:" + vui + "]", "[SKIN:sad]")  # đổi sang biểu cảm buồn
    return (ket_qua + " " + nhan).strip()  # ghép lại marker rồi trả về

# ---------------------------------------------------------------- PHƯƠNG ÁN DỰ PHÒNG
# Mục tiêu: lỡ chế độ dỗ dành bị lỗi thì Hân vẫn chat bình thường như trước khi có nó.
def tin_hieu_trong():  # tín hiệu "không cần dỗ" dùng làm kết quả mặc định khi có lỗi
    return {  # trả về dict giống hệt kết quả của phat_hien_nhu_cau_do_danh
        "can_do": False, "muc": "khong", "xin_do": False, "hoi_cach": False,  # không cần dỗ
        "phan_nan": "khong", "cum_phan_nan": "", "nguoi_thu_ba": False,  # không phàn nàn
        "bao_luc": False, "mo_ho_vai": False, "ly_do": "du_phong", "dau_hieu": [],  # lý do: đang dùng dự phòng
    }  # hết dict mặc định

def cong_tac_dang_bat():  # kiểm tra công tắc: đặt biến môi trường HAN_DO_DANH=off để tắt cả chế độ
    gia_tri = str(os.environ.get("HAN_DO_DANH", "on")).strip().lower()  # đọc biến môi trường, mặc định là bật
    return gia_tri not in ["off", "0", "false", "tat"]  # các giá trị này nghĩa là tắt

def boc_an_toan(ham, mac_dinh):  # bọc một hàm: lỗi gì cũng không làm hỏng luồng chat
    def ham_moi(*cac_doi_so, **doi_so_ten):  # hàm mới thay cho hàm cũ
        if not cong_tac_dang_bat():  # công tắc đang tắt
            return mac_dinh(*cac_doi_so, **doi_so_ten)  # trả về kết quả mặc định
        try:  # thử chạy hàm thật
            return ham(*cac_doi_so, **doi_so_ten)  # chạy bình thường
        except Exception:  # có lỗi bất kỳ
            nhat_ky.warning("Lỗi trong %s, dùng kết quả mặc định", ham.__name__, exc_info=True)  # ghi lỗi để còn biết mà sửa
            return mac_dinh(*cac_doi_so, **doi_so_ten)  # trả về kết quả mặc định
    ham_moi.__name__ = ham.__name__  # giữ nguyên tên hàm cho dễ đọc nhật ký
    return ham_moi  # trả về hàm đã bọc

phat_hien_nhu_cau_do_danh = boc_an_toan(phat_hien_nhu_cau_do_danh, lambda *a, **k: tin_hieu_trong())  # lỗi -> coi như không cần dỗ
tao_huong_dan_do_danh = boc_an_toan(tao_huong_dan_do_danh, lambda *a, **k: [])  # lỗi -> không thêm hướng dẫn
cap_nhat_ghi_chu_loi = boc_an_toan(cap_nhat_ghi_chu_loi, lambda *a, **k: [])  # lỗi -> không ghi chú
vai_gia_dinh_mo_ho = boc_an_toan(vai_gia_dinh_mo_ho, lambda *a, **k: False)  # lỗi -> coi như không mơ hồ
hau_kiem_do_danh = boc_an_toan(hau_kiem_do_danh, lambda *a, **k: a[0] if a else k.get("text", ""))  # lỗi -> giữ nguyên câu của model

# ---------------------------------------------------------------- 4. KIỂM THỬ (chạy: python che_do_do_danh.py)
def chay_kiem_thu():  # chạy tất cả các ca kiểm thử
    loi = []  # danh sách ca bị lỗi

    def kiem(ten, dieu_kien):  # ghi nhận một ca đạt hay không
        if dieu_kien:  # đạt
            print("  OK   " + ten)  # in ra đạt
        else:  # không đạt
            print("  LOI  " + ten)  # in ra lỗi
            loi.append(ten)  # lưu tên ca lỗi

    bot = [{"user": "mẹ chửi con đc ko", "assistant": "Nghe buồn thật. Cứ kể từ từ nha."}]  # lịch sử có câu Hân vừa trả lời
    print("--- Phát hiện: người dùng phàn nàn Hân")  # tiêu đề nhóm
    kiem("'Sao chửi nó ác z' (có câu Hân trước) -> chưa rõ chê ai", phat_hien_nhu_cau_do_danh("Sao chửi nó ác z", bot)["phan_nan"] == "chua_ro")  # ca 1
    kiem("'Sao chửi nó ác z' (chưa có câu Hân) -> không đoán", phat_hien_nhu_cau_do_danh("Sao chửi nó ác z")["phan_nan"] == "khong")  # ca 2
    kiem("'Đáng ghét thật sự' (có câu Hân trước) -> chưa rõ", phat_hien_nhu_cau_do_danh("Đáng ghét thật sự", bot)["phan_nan"] == "chua_ro")  # ca 3
    kiem("'Không biết an ủi người ta' -> chê Hân", phat_hien_nhu_cau_do_danh("Không biết an ủi người ta", bot)["phan_nan"] == "han")  # ca 4
    kiem("'Ko bt an ủi ngta' (teencode) -> chê Hân", phat_hien_nhu_cau_do_danh("Ko bt an ủi ngta", bot)["phan_nan"] == "han")  # ca 5
    kiem("'M nói chuyện làm t buồn hơn rồi' -> chê Hân", phat_hien_nhu_cau_do_danh("M nói chuyện làm t buồn hơn rồi", bot)["phan_nan"] == "han")  # ca 6
    kiem("'Sao chửi nó ác z 😂' vẫn không được cười lại", phat_hien_nhu_cau_do_danh("Sao chửi nó ác z 😂", bot)["can_do"])  # ca 7
    print("--- Phát hiện: cần dỗ")  # tiêu đề nhóm
    kiem("'huhu' -> dỗ mạnh", phat_hien_nhu_cau_do_danh("huhu")["muc"] == "manh")  # ca 8
    kiem("'tủi thân quá' -> dỗ mạnh", phat_hien_nhu_cau_do_danh("tủi thân quá")["muc"] == "manh")  # ca 9
    kiem("'dỗ tớ đi' -> xin dỗ", phat_hien_nhu_cau_do_danh("dỗ tớ đi")["xin_do"])  # ca 10
    kiem("'buon qua' (không dấu) -> dỗ", phat_hien_nhu_cau_do_danh("buon qua")["can_do"])  # ca 11
    kiem("'mẹ chửi con đc ko' -> người thứ ba + mơ hồ vai", phat_hien_nhu_cau_do_danh("mẹ chửi con đc ko")["nguoi_thu_ba"] and phat_hien_nhu_cau_do_danh("mẹ chửi con đc ko")["mo_ho_vai"])  # ca 12
    kiem("'làm sao để hết buồn' -> có hỏi cách", phat_hien_nhu_cau_do_danh("làm sao để hết buồn")["hoi_cach"])  # ca 13
    kiem("'huhu =)))' -> chỉ dỗ nhẹ (có thể cười gượng)", phat_hien_nhu_cau_do_danh("huhu =)))")["muc"] == "nhe")  # ca 14
    kiem("'ừ' sau lượt đang khóc -> dỗ nhẹ nối tiếp", phat_hien_nhu_cau_do_danh("ừ", [{"user": "tui khóc quá"}])["muc"] == "nhe")  # ca 15
    print("--- Phát hiện: KHÔNG được dỗ nhầm")  # tiêu đề nhóm
    kiem("'sếp la nhân viên mới' (chuyện người khác) -> không dỗ", not phat_hien_nhu_cau_do_danh("sếp la nhân viên mới")["can_do"])  # ca A
    kiem("'cô giáo la cả lớp haha' -> không dỗ", not phat_hien_nhu_cau_do_danh("cô giáo la cả lớp haha")["can_do"])  # ca B
    kiem("'mẹ làm sinh tố bơ ngon lắm' -> không dỗ", not phat_hien_nhu_cau_do_danh("mẹ làm sinh tố bơ ngon lắm")["can_do"])  # ca C
    kiem("'hôm nay bị sếp chửi' -> vẫn dỗ", phat_hien_nhu_cau_do_danh("hôm nay bị sếp chửi")["nguoi_thu_ba"])  # ca D
    kiem("'mẹ la tớ' -> vẫn dỗ", phat_hien_nhu_cau_do_danh("mẹ la tớ")["nguoi_thu_ba"])  # ca E
    kiem("'mẹ đánh con' -> vẫn báo bạo lực", phat_hien_nhu_cau_do_danh("mẹ đánh con")["bao_luc"])  # ca F
    kiem("'buồn cười quá haha' -> không dỗ", not phat_hien_nhu_cau_do_danh("buồn cười quá haha")["can_do"])  # ca 16
    kiem("'stress là gì' -> câu hỏi kiến thức", not phat_hien_nhu_cau_do_danh("stress là gì")["can_do"])  # ca 17
    kiem("'đừng an ủi tớ' -> tôn trọng", not phat_hien_nhu_cau_do_danh("đừng an ủi tớ")["can_do"])  # ca 18
    kiem("'tớ hết buồn rồi' -> không dỗ", not phat_hien_nhu_cau_do_danh("tớ hết buồn rồi")["can_do"])  # ca 19
    kiem("'huhu' + crisis high -> nhường an toàn", not phat_hien_nhu_cau_do_danh("huhu", None, "high")["can_do"])  # ca 20
    kiem("'hôm nay trời đẹp' -> không dỗ", not phat_hien_nhu_cau_do_danh("hôm nay trời đẹp")["can_do"])  # ca 21
    print("--- Hậu kiểm: câu bot trong ảnh chụp")  # tiêu đề nhóm
    xau = "mẹ ơi, mình hiểu cảm giác muốn 'điều chỉnh' nhưng nhớ luôn giữ ấm áp nhé. Nếu cần lời khuyên về cách nói chuyện thì mình sẵn sàng lắng nghe."  # đúng câu bot đã trả lời
    ra = hau_kiem_do_danh(xau, "mẹ chửi con đc ko")  # chạy hậu kiểm
    print("      ->", ra)  # in kết quả
    kiem("bỏ 'mẹ ơi', 'sẵn sàng', 'điều chỉnh'", "mẹ ơi" not in ra.lower() and "sẵn sàng" not in ra and "điều chỉnh" not in ra)  # ca 22
    tot = "Nghe tủi thật đó. Bị nói nặng lời thì ai cũng thấy đau. Chuyện vừa rồi là sao, kể mình nghe được không?"  # câu tốt
    kiem("câu tốt được giữ nguyên", hau_kiem_do_danh(tot, "mẹ chửi con đc ko") == tot)  # ca 23
    print("--- Hậu kiểm: không cãi, không cười, có xin lỗi")  # tiêu đề nhóm
    cai = "Ác chỗ nào? =))) Mình có làm gì đâu. Hít vào 4 giây rồi thở ra nhé. [SKIN:silly]"  # câu cãi lại
    ra = hau_kiem_do_danh(cai, "Không biết an ủi người ta", bot, me="Hân", you="cậu")  # chạy hậu kiểm
    print("      ->", ra)  # in kết quả
    kiem("bỏ 'ác chỗ nào', dấu cười, bài tập thở", "ác chỗ nào" not in ra.lower() and "=)" not in ra and "hít vào" not in ra.lower())  # ca 24
    kiem("có xin lỗi", "xin lỗi" in ra.lower())  # ca 25
    ra = hau_kiem_do_danh("Ác chỗ nào?", "Không biết an ủi người ta", bot, me="t", you="m")  # xưng hô kiểu t/m
    print("      ->", ra)  # in kết quả
    kiem("giữ xưng hô t/m của người dùng", "t xin lỗi m" in ra.lower() and "hân" not in ra.lower() and "cậu" not in ra.lower())  # ca 26
    ra = hau_kiem_do_danh("Hân hiểu rồi.", "Sao chửi nó ác z", bot)  # chưa rõ chê ai
    print("      ->", ra)  # in kết quả
    kiem("chưa rõ chê ai thì hỏi lại đúng một câu", ra.count("?") == 1)  # ca 27
    sau = [{"user": "tui bị mẹ mắng, nặng lắm luôn, tui buồn quá", "assistant": "Nghe tủi thật."}, {"user": "Ko bt an ủi ngta", "assistant": ""}]  # lịch sử: đã kể chuyện
    ra = hau_kiem_do_danh("Hân đây. Kể lại chuyện từ đầu cho Hân nghe đi?", "Ko bt an ủi ngta", sau)  # chạy hậu kiểm
    print("      ->", ra)  # in kết quả
    kiem("đã kể chuyện rồi thì không bắt kể lại", "kể lại" not in ra.lower())  # ca 28
    lap = "Ôi, nghe tủi thật đó. Hân ở đây nghe nè, cứ kể từ từ cũng được."  # câu Hân đã nói ở lượt trước
    ra = hau_kiem_do_danh(lap, "huhu", [{"user": "tủi quá", "assistant": lap}])  # model lặp lại câu cũ
    kiem("không lặp lại câu trả lời trước", ra != lap)  # ca 29
    ra = hau_kiem_do_danh("Nghe tủi thật đó. Cứ kể từ từ nha. [SKIN:silly]", "huhu")  # model gắn biểu cảm tinh nghịch
    kiem("biểu cảm 'silly' đổi thành 'sad' khi đang dỗ", ra.endswith("[SKIN:sad]"))  # ca 36
    print("--- Hậu kiểm: không đụng lượt thường / lượt an toàn")  # tiêu đề nhóm
    kiem("lượt thường giữ nguyên", hau_kiem_do_danh(xau, "hôm nay trời đẹp") == xau)  # ca 30
    kiem("lượt an toàn giữ nguyên", hau_kiem_do_danh(xau, "huhu", None, "high") == xau)  # ca 31
    kiem("đã khai là mẹ thì được gọi 'Mẹ ơi'", hau_kiem_do_danh("Mẹ ơi, nghe mệt thật.", "tôi là mẹ, con tôi chửi tôi huhu").startswith("Mẹ ơi"))  # ca 32
    print("--- Ghi nhận lỗi")  # tiêu đề nhóm
    ghi = cap_nhat_ghi_chu_loi([], phat_hien_nhu_cau_do_danh("Không biết an ủi người ta", bot), 3)  # ghi nhận lỗi ở lượt 3
    kiem("ghi nhận lỗi khi bị chê", len(ghi) == 1)  # ca 33
    kiem("lượt 5 vẫn còn nhắc tránh lỗi", any("phàn nàn" in d for d in tao_huong_dan_do_danh(phat_hien_nhu_cau_do_danh("ok"), cap_nhat_ghi_chu_loi(ghi, {}, 5))))  # ca 34
    kiem("lượt 9 ghi chú đã hết hạn", cap_nhat_ghi_chu_loi(ghi, {}, 9) == [])  # ca 35
    print("--- Dự phòng theo 21 tính cách")  # tiêu đề nhóm
    hai_muoi_mot = list(NHOM_TINH_CACH.keys())  # danh sách tên tính cách trong bảng
    kiem("bảng có đủ 21 tính cách", len(hai_muoi_mot) == 21)  # ca 37
    cac_nhom = set(NHOM_TINH_CACH.values())  # các nhóm giọng đang dùng
    kiem("mọi nhóm đều có đủ loại câu", all(set(CAU_THEO_NHOM[n].keys()) == set(CAU_THEO_NHOM["gan_gui"].keys()) for n in cac_nhom))  # ca 38
    chua_ke = {"phan_nan": "han", "muc": "manh"}  # tín hiệu: bị chê, chưa biết chuyện
    cac_loai = [chua_ke, {"phan_nan": "han", "muc": "manh"}, {"phan_nan": "chua_ro", "muc": "nhe"}, {"phan_nan": "khong", "nguoi_thu_ba": True, "muc": "manh"}, {"phan_nan": "khong", "muc": "manh"}, {"phan_nan": "khong", "muc": "nhe"}]  # đủ 6 loại tình huống
    loi_pid = []  # tính cách nào ghép câu lỗi
    for pid in hai_muoi_mot:  # duyệt 21 tính cách
        for i, tin in enumerate(cac_loai):  # duyệt từng loại tình huống
            cau = cau_do_du_phong(tin, "x", "t", "m", "", i == 1, pid)  # ghép câu với xưng hô t/m
            co_dau_hoi = cau.count("?") <= 1  # tối đa một câu hỏi
            khong_cuoi = "=)" not in cau and "😂" not in cau  # không có dấu cười
            dung_xung_ho = "Hân" not in cau and "cậu" not in cau  # không rơi về xưng hô mặc định
            khong_emoji = (pid not in [k for k, v in NHOM_TINH_CACH.items() if v in NHOM_KHONG_EMOJI]) or ("🥺" not in cau)  # nhóm ít biểu cảm không có emoji
            if not (co_dau_hoi and khong_cuoi and dung_xung_ho and khong_emoji and len(cau) > 10):  # có điều kiện nào sai
                loi_pid.append(pid + "#" + str(i))  # ghi lại ca lỗi
    kiem("21 tính cách x 6 tình huống: câu hợp lệ, đúng xưng hô t/m", loi_pid == [])  # ca 39
    cau_rieng_han = set(cau_do_du_phong({"phan_nan": "han", "muc": "manh"}, "x", "Hân", "cậu", "", False, pid) for pid in hai_muoi_mot)  # câu của 21 tính cách cho cùng tình huống
    kiem("giọng thật sự khác nhau giữa các nhóm (>= 5 kiểu câu)", len(cau_rieng_han) >= 5)  # ca 40
    for pid_la in [None, "", "khong_ton_tai", 123, ["x"]]:  # các tính cách lạ/hỏng
        cau = cau_do_du_phong({"phan_nan": "han", "muc": "manh"}, "x", "Hân", "cậu", "", False, pid_la)  # ghép với tính cách lạ
        kiem("tính cách lạ " + repr(pid_la) + " -> dùng mẫu chung, vẫn có xin lỗi", "xin lỗi" in cau.lower())  # ca 41-45
    logging.disable(logging.CRITICAL)  # tắt nhật ký cho đỡ rối màn hình test
    CAU_THEO_NHOM["tri_tue"]["hoi_lai"] = "{thieu_khoa}"  # cố ý làm hỏng một mẫu để thử lỗi
    cau = cau_do_du_phong({"phan_nan": "chua_ro", "muc": "nhe"}, "x", "Hân", "cậu", "", False, "logic")  # ghép với mẫu bị hỏng
    kiem("mẫu theo tính cách bị hỏng -> tự rơi về mẫu chung", "?" in cau and "{" not in cau)  # ca 46
    logging.disable(logging.NOTSET)  # bật lại nhật ký
    CAU_THEO_NHOM["tri_tue"]["hoi_lai"] = "{me} chưa chắc {you} đang nói về cách {me} trả lời hay về chuyện khác, {you} nói rõ giúp {me} nhé? Nếu là {me} thì {me} xin lỗi."  # trả mẫu về như cũ
    ra = hau_kiem_do_danh("Hân ơi 🥺 =)))", "Ko bt an ủi ngta", bot, persona_id="thang_than")  # nhóm thẳng: không emoji
    kiem("nhóm thẳng không có emoji, không có dấu cười", "🥺" not in ra and "=)" not in ra)  # ca 47
    print("--- Live: bỏ ghi chú kỹ thuật khỏi lời người dùng")  # tiêu đề nhóm
    ghi_chu_live = "\n[LIVE SINGLE-FRAME] Chỉ có đúng 1 ảnh snapshot. Không suy diễn từ frame khác. [LIVE WORLD MODEL] user mệt buồn khóc huhu"  # ghi chú kỹ thuật chứa toàn từ buồn
    kiem("Live: 'hôm nay trời đẹp' + ghi chú buồn -> KHÔNG dỗ", not phat_hien_nhu_cau_do_danh("hôm nay trời đẹp" + ghi_chu_live)["can_do"])  # ca L1
    kiem("Live: 'huhu' + ghi chú -> vẫn dỗ", phat_hien_nhu_cau_do_danh("huhu" + ghi_chu_live)["can_do"])  # ca L2
    kiem("Live: lay_loi_nguoi_dung chỉ giữ lời thật", lay_loi_nguoi_dung("xin chào" + ghi_chu_live) == "xin chào")  # ca L3
    ra = hau_kiem_do_danh(xau, "mẹ chửi con đc ko" + ghi_chu_live)  # hậu kiểm với câu có ghi chú Live
    kiem("Live: hậu kiểm vẫn lọc câu sáo rỗng", "sẵn sàng" not in ra and "mẹ ơi" not in ra.lower())  # ca L4
    print("--- Phương án dự phòng")  # tiêu đề nhóm
    logging.disable(logging.CRITICAL)  # tắt nhật ký tạm thời cho đỡ rối màn hình test
    kiem("đầu vào hỏng (recent là số) -> không văng lỗi, coi như không cần dỗ", phat_hien_nhu_cau_do_danh("huhu", 123)["can_do"] is False)  # ca 37
    kiem("hậu kiểm gặp lỗi -> giữ nguyên câu của model", hau_kiem_do_danh("câu gốc", "huhu", 123) == "câu gốc")  # ca 38
    kiem("tạo hướng dẫn gặp lỗi -> trả danh sách rỗng", tao_huong_dan_do_danh(None) == [])  # ca 39
    os.environ["HAN_DO_DANH"] = "off"  # bật công tắc tắt
    kiem("công tắc OFF -> không dỗ", phat_hien_nhu_cau_do_danh("huhu")["can_do"] is False)  # ca 40
    kiem("công tắc OFF -> giữ nguyên câu của model", hau_kiem_do_danh(xau, "huhu") == xau)  # ca 41
    os.environ.pop("HAN_DO_DANH", None)  # trả công tắc về mặc định
    logging.disable(logging.NOTSET)  # bật lại nhật ký
    kiem("công tắc bật lại -> dỗ bình thường", phat_hien_nhu_cau_do_danh("huhu")["can_do"])  # ca 42
    print("")  # dòng trống
    if loi:  # có ca lỗi
        print("CÓ " + str(len(loi)) + " CA LỖI: " + ", ".join(loi))  # in tóm tắt lỗi
        return False  # báo thất bại
    print("TẤT CẢ CA KIỂM THỬ ĐỀU ĐẠT")  # báo thành công
    return True  # báo thành công

if __name__ == "__main__":  # chỉ chạy khi gọi trực tiếp file này
    chay_kiem_thu()  # chạy kiểm thử