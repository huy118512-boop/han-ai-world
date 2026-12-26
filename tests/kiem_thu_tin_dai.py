"""kiem_thu_tin_dai.py — Kiểm thử bộ tiết kiệm token. Chạy: python kiem_thu_tin_dai.py
Không cần mạng, không cần API key, không cần cài các module khác của dự án (dùng bản giả "stub" cho phần phụ thuộc)."""
import ast  # Đọc main.py như một cây cú pháp để lấy danh sách cụm từ khó mà không chạy main.py.
import importlib.util  # Nạp một file .py theo đường dẫn.
import os  # Làm việc với đường dẫn file.
import sys  # Quản lý danh sách module đã nạp.
import types  # Tạo module giả.

THU_MUC = os.path.dirname(os.path.abspath(__file__))  # Thư mục chứa file test này.
GOC = os.environ.get("THU_MUC_GOC", "/mnt/user-data/uploads")  # Nơi có bản gốc để so "trước/sau".
PERF = os.path.join(THU_MUC, "toi_uu", "han_perf")  # Thư mục chứa module mới.

# --- Tạo module giả cho phần phụ thuộc mà môi trường test không có -------------------------
goi_toi_uu = types.ModuleType("toi_uu")  # Gói giả "toi_uu".
goi_toi_uu.__path__ = [os.path.join(THU_MUC, "toi_uu")]  # Chỉ vào thư mục thật để import module mới được.
goi_perf = types.ModuleType("toi_uu.han_perf")  # Gói giả "han_perf".
goi_perf.__path__ = [PERF]  # Chỉ vào thư mục thật.
on_dinh = types.ModuleType("toi_uu.han_perf.giu_on_dinh_ai")  # Module giả giu_on_dinh_ai.
for ten in ("AI_GUARD", "BoGiuOnDinhAI", "LoiAIChuaSanSang"):  # Các tên mà quan_ly_goi_ai.py import.
    setattr(on_dinh, ten, type(ten, (Exception,), {}))  # Gán lớp giả.
on_dinh.bat_dau_tra_loi = lambda: None  # Hàm giả.
on_dinh.LA_TAC_VU_NEN = types.SimpleNamespace(get=lambda: False)  # Biến ngữ cảnh giả.
dieu_hanh = types.ModuleType("toi_uu.han_perf.dieu_hanh_ai")  # Module giả dieu_hanh_ai.
dieu_hanh.DIEU_HANH = types.SimpleNamespace(gioi_han_lich_su=lambda n: n)  # Không giới hạn thêm.
for ten, mod in (("toi_uu", goi_toi_uu), ("toi_uu.han_perf", goi_perf),  # Hai gói giả đầu.
                 ("toi_uu.han_perf.giu_on_dinh_ai", on_dinh), ("toi_uu.han_perf.dieu_hanh_ai", dieu_hanh)):  # Đăng ký các module giả.
    sys.modules[ten] = mod  # Từ giờ "import" sẽ thấy các module giả này.


def nap(ten_module, duong_dan):  # Nạp một file .py thành module có tên riêng.
    spec = importlib.util.spec_from_file_location(ten_module, duong_dan)  # Tạo "bản mô tả" cách nạp.
    mod = importlib.util.module_from_spec(spec)  # Tạo module rỗng.
    sys.modules[ten_module] = mod  # Đăng ký để import chéo hoạt động.
    spec.loader.exec_module(mod)  # Chạy file để điền nội dung.
    return mod  # Trả module.


tk = nap("toi_uu.han_perf.tiet_kiem_token", os.path.join(PERF, "tiet_kiem_token.py"))  # Module mới.
ql_moi = nap("ql_moi", os.path.join(PERF, "quan_ly_goi_ai.py"))  # quan_ly_goi_ai SAU khi vá.
ql_cu = nap("ql_cu", os.path.join(GOC, "quan_ly_goi_ai.py"))  # quan_ly_goi_ai BẢN GỐC.
mh_moi = nap("mh_moi", os.path.join(THU_MUC, "mach_hoi_thoai.py"))  # mach_hoi_thoai SAU khi vá.
mh_cu = nap("mh_cu", os.path.join(GOC, "mach_hoi_thoai.py"))  # mach_hoi_thoai BẢN GỐC.


def lay_cum_tu_phuc_tap():  # Đọc _QWEN_COMPLEXITY_PHRASES từ main.py gốc (một nguồn sự thật duy nhất).
    cay = ast.parse(open(os.path.join(GOC, "main.py"), encoding="utf-8").read())  # Phân tích main.py.
    for nut in cay.body:  # Duyệt các câu lệnh cấp cao nhất.
        if isinstance(nut, ast.Assign) and any(getattr(t, "id", "") == "_QWEN_COMPLEXITY_PHRASES" for t in nut.targets):  # Tìm phép gán đúng tên.
            return tuple(ast.literal_eval(nut.value))  # Đổi thành tuple Python.
    raise RuntimeError("Không thấy _QWEN_COMPLEXITY_PHRASES")  # Báo lỗi rõ ràng nếu không thấy.


CUM = lay_cum_tu_phuc_tap()  # Danh sách cụm từ khó dùng cho mọi test.


def cu_goi_qwen(q):  # Quy tắc CŨ: gọi router khi dài >= 180 ký tự hoặc có cụm từ khó.
    v = " ".join(q.lower().split())  # Chuẩn hóa như code cũ.
    return len(v) >= 180 or any(c in v for c in CUM)  # Điều kiện cũ.


def cu_route(q):  # Quy tắc CŨ: dài >= 220 hoặc có cụm từ khó thì "deep".
    v = " ".join(q.lower().split())  # Chuẩn hóa như code cũ.
    return "deep" if len(v) >= 220 or any(c in v for c in CUM) else "simple"  # Điều kiện cũ.


def cu_fast_lane(q):  # Quy tắc CŨ: chỉ tin <= 180 ký tự mới đi fast lane.
    return len(q.strip()) <= 180  # Điều kiện cũ (giả định chế độ conversation).


def tao_tam_su(so_ky_tu):  # Tạo tin tâm sự dài, mỗi câu khác nhau (để không bị coi là câu lặp).
    cau, i = [], 0  # Danh sách câu và bộ đếm.
    while sum(len(c) + 1 for c in cau) < so_ky_tu:  # Thêm câu tới khi đủ dài.
        i += 1  # Tăng số thứ tự.
        cau.append(f"Hôm {i} tớ lại thấy hơi buồn vì chuyện với bạn Lan, tớ nghĩ mãi mà chưa biết nói sao.")  # Một câu tâm sự.
    return " ".join(cau)[:so_ky_tu]  # Cắt đúng độ dài.


TIN = {  # Bảy tình huống bắt buộc của đề bài.
    "1) ngắn 50 ký tự": "Hôm nay tớ hơi mệt vì vừa thi xong môn Toán nè.",  # Tin ngắn.
    "2) hội thoại dài 500": tao_tam_su(500),  # Tâm sự 500 ký tự.
    "3) dài 1.500": tao_tam_su(1500),  # Tâm sự 1.500 ký tự.
    "4) dài 4.500": tao_tam_su(4500),  # Tâm sự 4.500 ký tự.
    "5) học tập dài": ("Hãy giải thích kỹ cách ôn thi và so sánh hai phương pháp học Pomodoro với học theo chủ đề, "  # Yêu cầu học tập, phần 1.
                       "phân tích ưu nhược điểm của từng cách cho môn Văn lớp 12 để mình lập kế hoạch ôn cho cả tháng tới. ") * 2,  # Phần 2, nhân đôi cho dài.
    "6) toán nhiều bước": "Giải từng bước phương trình x^2 - 5x + 6 = 0 rồi so sánh hai nghiệm, sau đó phân tích dấu của tam thức.",  # Toán nhiều bước.
    "7) có dấu hiệu an toàn": tao_tam_su(1800) + " Dạo này tớ hay nghĩ muốn chết, không muốn sống nữa. " + tao_tam_su(1800),  # Câu an toàn nằm giữa.
}

soket = {"dat": 0, "hong": 0}  # Đếm số kiểm tra đạt/hỏng.


def kiem(ten, dieu_kien):  # Một phép kiểm tra: in kết quả và đếm.
    soket["dat" if dieu_kien else "hong"] += 1  # Tăng bộ đếm tương ứng.
    print(("  [ĐẠT] " if dieu_kien else "  [HỎNG] ") + ten)  # In kết quả.


print("A. Định tuyến model: TRƯỚC (cũ) và SAU (mới)")  # Tiêu đề phần A.
print(f"{'tình huống':26} {'dài':>5} | {'qwen cũ':>7} {'route cũ':>8} {'fast cũ':>7} | {'qwen mới':>8} {'route mới':>9} {'fast mới':>8}")  # Tiêu đề bảng.
bang = {}  # Lưu kết quả để kiểm tra bên dưới.
for ten, q in TIN.items():  # Chạy từng tình huống.
    loai = tk.phan_loai_do_phuc_tap(q, CUM)  # Phân loại mới.
    qwen_moi = loai == "mo_ho"  # Mới: chỉ hỏi Qwen khi mơ hồ.
    route_moi = "simple" if loai == "don_gian" else "deep"  # Mới: route.
    fast_moi = cu_fast_lane(q) or tk.nen_dung_fast_lane_dai(q, "conversation", CUM)  # Mới: fast lane (cũ HOẶC dài-đủ-điều-kiện).
    bang[ten] = (qwen_moi, route_moi, fast_moi)  # Lưu lại.
    print(f"{ten:26} {len(q):5} | {str(cu_goi_qwen(q)):>7} {cu_route(q):>8} {str(cu_fast_lane(q)):>7} | {str(qwen_moi):>8} {route_moi:>9} {str(fast_moi):>8}")  # In một dòng.

print("\nB. Kiểm tra hành vi định tuyến")  # Tiêu đề phần B.
kiem("tin ngắn: không gọi Qwen, route simple, fast lane", bang["1) ngắn 50 ký tự"] == (False, "simple", True))  # Ca 50 ký tự.
for ten in ("2) hội thoại dài 500", "3) dài 1.500", "4) dài 4.500", "7) có dấu hiệu an toàn"):  # Các ca tâm sự dài.
    kiem(f"{ten}: không gọi Qwen, model nhẹ, fast lane", bang[ten] == (False, "simple", True))  # Phải nhẹ và nhanh.
kiem("học tập dài: giữ model mạnh, không fast lane, không tốn lần gọi router", bang["5) học tập dài"] == (False, "deep", False))  # Ca học tập.
kiem("toán nhiều bước: giữ model mạnh", bang["6) toán nhiều bước"][1] == "deep" and bang["6) toán nhiều bước"][2])  # Ca toán (ngắn nên fast_cũ vẫn True).
kiem("tin 1 cụm từ khó + ngắn: vẫn hỏi Qwen như cũ", tk.phan_loai_do_phuc_tap("so sánh hai cách này giúp mình", CUM) == "mo_ho")  # Giữ hành vi cũ cho ca mơ hồ.
kiem("tin dài hỏi kiến thức (DASS là gì...): KHÔNG fast lane, vẫn tra cứu RAG", not tk.nen_dung_fast_lane_dai(tao_tam_su(600) + " DASS là gì vậy?", "conversation", CUM))  # Không bỏ RAG khi cần.
kiem("chế độ không phải conversation: không fast lane", not tk.nen_dung_fast_lane_dai(tao_tam_su(600), "learning", CUM))  # Học tập đi đường đầy đủ.

print("\nC. Bộ làm gọn tin dài (chỉ bản gửi model)")  # Tiêu đề phần C.
goc = TIN["7) có dấu hiệu an toàn"]  # Tin dài có câu an toàn ở giữa.
ds = [{"role": "system", "content": "persona"}, {"role": "user", "content": goc}]  # Gói tin giả.
ban_sao_truoc = [dict(m) for m in ds]  # Lưu để so sánh sau.
gon = tk.thu_gon_tin_cuoi(ds)  # Làm gọn.
kiem("làm gọn được tin 3.600+ ký tự", gon is not None and len(gon[-1]["content"]) < len(goc))  # Ngắn hơn bản gốc.
kiem("giữ câu có dấu hiệu an toàn trong bản gọn", gon is not None and "muốn chết" in gon[-1]["content"] and "không muốn sống" in gon[-1]["content"])  # Không mất tín hiệu.
kiem("bản gọn có ghi chú báo model là đã lược", gon is not None and gon[-1]["content"].startswith("[Tin nhắn gốc rất dài"))  # Ghi chú.
kiem("KHÔNG sửa danh sách gốc (dữ liệu gốc còn nguyên)", ds == ban_sao_truoc)  # Bất biến dữ liệu gốc.
kiem("system prompt không bị đụng", gon is not None and gon[0] == ds[0])  # Persona/an toàn giữ nguyên.
kiem("tin ngắn: không làm gọn", tk.thu_gon_tin_cuoi([{"role": "user", "content": "xin chào"}]) is None)  # Không đụng tin ngắn.
kiem("tin 2.500 ký tự (dưới ngưỡng 3.000): không làm gọn", tk.thu_gon_tin_cuoi([{"role": "user", "content": tao_tam_su(2500)}]) is None)  # Dưới ngưỡng.
kiem("nội dung không phải chữ (ảnh): giữ nguyên", tk.thu_gon_tin_cuoi([{"role": "user", "content": [{"type": "image"}]}]) is None)  # Đa phương thức.
kiem("không nhắm vào tin assistant", tk.thu_gon_tin_cuoi([{"role": "user", "content": "a"}, {"role": "assistant", "content": "b" * 5000}]) is None)  # Chỉ tin user.
kiem("tin cực dài không có dấu chấm vẫn gọn được (giữ đầu + cuối)", len(tk.thu_gon_van_ban("abc " * 2000, 1000)) <= 1000)  # Trường hợp xấu.
so = "Tớ có 3 bài kiểm tra vào lúc 7h30 ngày 12/11 và tớ không biết ôn kịp không. "  # Câu có số + phủ định.
tron = tao_tam_su(3500) + " " + so + tao_tam_su(1000)  # Chèn vào giữa.
g2 = tk.thu_gon_van_ban(tron, 1800)  # Làm gọn.
kiem("giữ câu có con số/thời gian và phủ định", "7h30" in g2 and "không biết ôn kịp" in g2)  # Chi tiết quan trọng.

print("\nD. quan_ly_goi_ai.py: TRƯỚC và SAU")  # Tiêu đề phần D.
he_thong = [{"role": "system", "content": "x" * 43000}]  # System prompt lớn (43KB) để tin 5.000 ký tự làm tổng vượt trần 48KB.
tin_nang = he_thong + [{"role": "user", "content": tao_tam_su(5000)}]  # Cộng tin 5.000 ký tự tiếng Việt (~9KB).
try:  # Bản cũ có báo lỗi không?
    ql_cu.bound_messages(tin_nang)  # Gọi bản cũ.
    cu_loi = False  # Không lỗi.
except ValueError:  # Lỗi "prompt_budget_exceeded".
    cu_loi = True  # Có lỗi.
try:  # Bản mới có báo lỗi không?
    ket = ql_moi.bound_messages(tin_nang)  # Gọi bản mới.
    moi_loi = False  # Không lỗi.
except ValueError:  # Vẫn quá nặng.
    moi_loi, ket = True, None  # Có lỗi.
print(f"  bound_messages với system 43KB + tin 5.000 ký tự: cũ báo lỗi={cu_loi} | mới báo lỗi={moi_loi}")  # Số liệu trước/sau.
kiem("bản cũ từ chối (gây fallback), bản mới gửi được", cu_loi and not moi_loi)  # Cải thiện.
kiem("danh sách đầu vào của bound_messages không bị sửa", tin_nang[1]["content"] == tao_tam_su(5000))  # Dữ liệu gốc nguyên vẹn.
mot_tin = he_thong + [{"role": "user", "content": tao_tam_su(5000)}]  # Hội thoại mới tinh, không có lịch sử để bỏ.
kiem("smaller_history_request CŨ: không có cách giảm (None) khi chưa có lịch sử", ql_cu.smaller_history_request(mot_tin) is None)  # Trước.
kiem("smaller_history_request MỚI: có cách giảm (làm gọn tin cuối)", ql_moi.smaller_history_request(mot_tin) is not None)  # Sau.
co_ls = he_thong + [{"role": "user", "content": "a"}, {"role": "assistant", "content": "b"}, {"role": "user", "content": "c"}, {"role": "assistant", "content": "d"}, {"role": "user", "content": "câu mới"}]  # Có lịch sử.
kiem("khi còn lịch sử: hành vi cũ giữ nguyên (bỏ lịch sử, không đụng tin mới)", ql_moi.smaller_history_request(co_ls) == ql_cu.smaller_history_request(co_ls))  # Tương thích ngược.
kiem("tin đa phương thức: vẫn trả None như cũ", ql_moi.smaller_history_request(he_thong + [{"role": "user", "content": [{"type": "image_url"}]}]) is None)  # Không phá payload ảnh.

print("\nE. mach_hoi_thoai.py: TRƯỚC và SAU")  # Tiêu đề phần E.
lich_su = []  # Danh sách tin giả.
for i in range(10):  # 10 lượt hội thoại.
    lich_su.append({"role": "user", "text": f"Lượt {i}: " + tao_tam_su(500)})  # Tin user dài vừa.
    lich_su.append({"role": "assistant", "text": f"Hân trả lời lượt {i}: " + tao_tam_su(600)})  # Tin Hân.


def tong(ctx):  # Tổng ký tự lịch sử gần + tóm tắt.
    return sum(len(t["user"]) + len(t["assistant"]) for t in ctx["recent"]) + len(ctx["summary"])  # Cộng lại.


tin_ngan, tin_dai = "tiếp nhé", tao_tam_su(2500)  # Hai tin hiện tại để so sánh.
cu_ngan = mh_cu.build_conversation_context(lich_su, scope="a", conversation_id="c1", current_question=tin_ngan)  # Cũ + tin ngắn.
moi_ngan = mh_moi.build_conversation_context(lich_su, scope="a", conversation_id="c1", current_question=tin_ngan)  # Mới + tin ngắn.
cu_dai = mh_cu.build_conversation_context(lich_su, scope="a", conversation_id="c1", current_question=tin_dai)  # Cũ + tin dài.
moi_dai = mh_moi.build_conversation_context(lich_su, scope="a", conversation_id="c1", current_question=tin_dai)  # Mới + tin dài.
print(f"  ký tự lịch sử gửi kèm — tin ngắn: cũ={tong(cu_ngan)} mới={tong(moi_ngan)} | tin dài 2.500: cũ={tong(cu_dai)} mới={tong(moi_dai)}")  # Số liệu.
kiem("tin hiện tại ngắn: kết quả giống hệt bản cũ", cu_ngan == moi_ngan)  # Không đổi hành vi thường ngày.
kiem("tin hiện tại rất dài: lịch sử gửi kèm nhỏ hơn bản cũ", tong(moi_dai) < tong(cu_dai))  # Tiết kiệm token.
kiem("tin hiện tại rất dài: lượt mới nhất vẫn giữ nguyên", moi_dai["recent"][-1] == cu_dai["recent"][-1])  # Không cắt lượt gần nhất.
kiem("vẫn đủ các khóa recent/summary/facts/total_turns", set(moi_dai) == {"recent", "summary", "facts", "total_turns"})  # Hợp đồng dữ liệu.
b = mh_moi.build_conversation_context(lich_su[:4], scope="tai_khoan_b", conversation_id="c1", current_question=tin_dai)  # Tài khoản khác, cùng id cuộc trò chuyện.
kiem("không trộn lịch sử giữa tài khoản (tóm tắt của B không dùng dữ liệu của A)", b["total_turns"] == 2)  # Chỉ có 2 lượt của B.

print(f"\nTỔNG KẾT: {soket['dat']} đạt, {soket['hong']} hỏng")  # In tổng kết.
sys.exit(1 if soket["hong"] else 0)  # Mã thoát khác 0 nếu có test hỏng.
