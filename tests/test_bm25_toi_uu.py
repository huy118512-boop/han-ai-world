"""So sánh BM25 mới với thuật toán mốc trước khi tối ưu.
Đầu vào: corpus/truy vấn tổng hợp, gồm từ lặp, từ lạ, đoạn rỗng và điểm bằng nhau.
Đầu ra: điểm/thứ tự phải giữ nguyên, RAM Python được kiểm tra theo đối tượng chứ không giả là RSS.
Chạy: python -m unittest discover -s tests -p test_bm25_toi_uu.py -v.
"""
import json  # ghi kho JSONL giả để kiểm tra đường truy xuất thật
import random  # dữ liệu ngẫu nhiên có seed, chạy lại được đúng cùng bộ mẫu
import sys  # tìm đúng module ở gốc gói hiện tại
import tempfile  # không chạm dữ liệu học sinh thật
import unittest  # không cần pytest cho những test mới này
from pathlib import Path  # xác định thư mục test và gốc dự án

GOC = Path(__file__).resolve().parents[1]  # thư mục chứa nap_tai_lieu_rag.py
sys.path.insert(0, str(GOC))  # không lấy nhầm module từ bản cài đặt khác
sys.path.insert(0, str(Path(__file__).resolve().parent))  # tìm phiên bản BM25 mốc đặt cạnh test
from nap_tai_lieu_rag import BM25Don, KhoTaiLieuRag, chuan_hoa_don_gian, tach_tu_kho  # chính các lớp/hàm đang dùng ở backend
from bm25_moc_so_sanh import BM25DonBanDau  # bản mốc giữ nguyên công thức Claude đã gửi
from toi_uu.han_perf.theo_doi_bo_nho import deep_size  # cùng bộ đo object Python của admin


class KiemThuBM25(unittest.TestCase):  # không thay đánh giá chất lượng bằng bộ câu hỏi thật
    def test_diem_khop_moc_ca_hai_che_do(self):  # phải đúng cả kho thưa lẫn kho dùng mục lục ngược
        rng = random.Random(2600)  # cố định các mẫu để so sánh chính xác
        tu_vung = [f"tu{i}" for i in range(80)]  # bộ từ nhỏ tạo nhiều lần xuất hiện giữa các đoạn
        day = [rng.choices(tu_vung, k=50) for _ in range(300)]  # đủ mật độ để chọn bảng ngược
        thua = [[f"rieng{i}_{j}" for j in range(30)] for i in range(30)]  # từ gần như chỉ có trong một đoạn
        cac_kho = [[], [[]], [[], ["ap", "luc", "ap"], ["thi"]], thua, day]  # gồm mọi biên rỗng/thưa/dày
        truy_van = [[], ["khong_co"], ["ap", "ap", "luc"], ["tu1", "tu2", "tu1"], ["rieng2_3"]]  # giữ cả từ lặp trong truy vấn như API get_scores cũ
        for corpus in cac_kho:  # mỗi corpus phải giữ đúng điểm mọi vị trí
            for k1, b in [(1.5, 0.75), (0.9, 0.25), (0.0, 1.0)]:  # không chỉ kiểm tra bộ tham số mặc định
                cu, moi = BM25DonBanDau(corpus, k1, b), BM25Don(corpus, k1, b)  # cùng đầu vào, khác cách lưu/tính
                self.assertEqual(moi.idf, cu.idf)  # không đổi trọng số từ hiếm
                for query in truy_van:  # thứ tự cộng cũng phải giữ nguyên với từ lặp
                    self.assertEqual(moi.get_scores(query), cu.get_scores(query))  # so bằng tuyệt đối, không nới sai số cho đẹp kết quả
        self.assertTrue(BM25Don(day).dung_bang_nguoc)  # test thực sự chạy nhánh tối ưu
        self.assertFalse(BM25Don(thua).dung_bang_nguoc)  # kho thưa giữ cách cũ để không tăng RAM đáng kể

    def test_bo_nho_day_giam_va_kho_thua_giu_cach_cu(self):  # tránh đổi vài ms lấy một index ngốn RAM hơn
        rng = random.Random(3000)  # corpus cố định, không kiểm tra bằng thời gian dễ nhiễu
        vocab = [f"tu{i}" for i in range(256)]  # bộ từ lặp nhiều giữa các tài liệu
        day = [rng.sample(vocab, 60) for _ in range(1500)]  # khoảng 90.000 cặp từ/đoạn
        cu, moi = BM25DonBanDau(day), BM25Don(day)  # không tính RAM của bộ tạo tải thành RAM của index
        cu_size, moi_size = deep_size(cu, limit=1_000_000), deep_size(moi, limit=1_000_000)  # tính cả buffer array theo getsizeof Python
        self.assertFalse(cu_size["truncated"] or moi_size["truncated"])  # phép đo bị cắt không đủ làm bằng chứng
        self.assertLess(moi_size["python_bytes"], cu_size["python_bytes"] * 0.85)  # guard tránh vô tình giữ cả TF cũ và bảng ngược
        self.assertIsNone(moi.tf)  # nhánh dày không được giữ thêm bản TF đầy đủ
        thua = [[f"doc{i}_tu{j}" for j in range(40)] for i in range(100)]  # từ gần như không chia sẻ giữa các đoạn
        cu, moi = BM25DonBanDau(thua), BM25Don(thua)  # đo thêm trường hợp bảng ngược không có lợi
        self.assertFalse(moi.dung_bang_nguoc)  # quyết định theo mật độ, không ép dùng cùng cách ở mọi kho
        self.assertEqual(moi.vi_tri_tan_suat, {})  # không cấp hàng nghìn array cho những từ chỉ xuất hiện một lần
        self.assertLessEqual(deep_size(moi)["python_bytes"], deep_size(cu)["python_bytes"] + 4096)  # cho phép metadata chế độ nhỏ, không cho tăng theo corpus

    def test_thu_tu_bang_diem_va_citation_giu_nguyen(self):  # cách lưu BM25 mới không được đảo các chunk ngang điểm
        with tempfile.TemporaryDirectory() as duong:  # toàn bộ file là dữ liệu tổng hợp
            tep = Path(duong) / "chunks.jsonl"  # một kho không có Chroma để tách riêng BM25
            noi_dung_chung = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon"  # các từ chung tạo mật độ đủ lớn
            for so_doan in (100, 1200):  # thử cùng quy tắc hòa điểm trên hai kích thước kho
                chunks = [{"id": f"td-{i}", "noi_dung": noi_dung_chung + f" item{i:04}", "file": "cbt/mau.docx", "ten_file": "mau.docx", "loai": "docx"} for i in range(so_doan)]  # cùng độ dài/tần suất, khác nội dung và ID
                tep.write_text("".join(json.dumps(c) + "\n" for c in chunks), encoding="utf-8")  # ghi kho mẫu đã chuẩn bị
                kho = KhoTaiLieuRag(tep)  # không cần API key, model hoặc Chroma thật
                kho.nap()  # phải chọn bảng ngược vì từ chung xuất hiện ở nhiều đoạn
                self.assertTrue(kho.bm25.dung_bang_nguoc)  # không để test chỉ vô tình chạy nhánh quét cũ
                for top_k in (1, 3, 5):  # cùng giới hạn truy xuất của main
                    kq = kho.tim("alpha beta", top_k)  # đi qua chọn ứng viên, kiểm tra độ phủ và tạo citation thật
                    self.assertEqual([d["chunk_id"] for d in kq], [f"td-{i}" for i in range(top_k)])  # hòa điểm phải giữ thứ tự chunk như sorted cũ
                    self.assertTrue(all(d["metadata"]["file"] == "cbt/mau.docx" for d in kq))  # tối ưu không được làm lệch nguồn

    def test_token_dung_chung_giam_ram_ma_khong_doi_noi_dung(self):  # đo cả tập từ kiểm tra độ phủ để không tính nhầm phần RAM vẫn còn nơi khác
        with tempfile.TemporaryDirectory() as duong:  # corpus và nguồn đều giả
            tep = Path(duong) / "chunks.jsonl"  # kho JSONL tạm
            chung = "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon "  # nhiều từ lặp giữa các đoạn
            chunks = [{"id": f"td-{i}", "noi_dung": chung * 3 + f"item{i:04}", "file": "cbt/mau.docx"} for i in range(500)]  # đủ số đoạn để phát hiện giữ chuỗi trùng
            tep.write_text("".join(json.dumps(c) + "\n" for c in chunks), encoding="utf-8")  # chỉ ghi dữ liệu tổng hợp
            kho = KhoTaiLieuRag(tep)  # dùng đường nạp thực tế, không chỉ gọi helper rồi tự coi là đã tích hợp
            kho.nap()  # gọi tach_tu_dung_chung trong pipeline thật
            cu_token = [tach_tu_kho(chuan_hoa_don_gian, c["noi_dung"]) for c in chunks]  # cách tạo từ trước tối ưu
            cu_bm25, cu_tap = BM25DonBanDau(cu_token), [set(t) for t in cu_token]  # snapshot mốc gồm BM25 và tập từ dùng kiểm tra độ phủ
            self.assertEqual(kho.tap_tu, cu_tap)  # không bỏ từ hoặc thay luật liên quan/độ phủ
            self.assertEqual(kho.bm25.get_scores(["alpha", "beta"]), cu_bm25.get_scores(["alpha", "beta"]))  # cùng tần suất và điểm chính xác
            cac_id = {id(next(t for t in tap if t == "alpha")) for tap in kho.tap_tu}  # đếm số chuỗi alpha đang bị giữ lại
            self.assertEqual(len(cac_id), 1)  # cùng một từ chỉ giữ một chuỗi trong snapshot, không phải một bản cho mỗi đoạn
            cu_size = deep_size([cu_bm25, cu_tap], limit=1_000_000)  # tránh cộng trùng các chuỗi được TF/tập từ cùng tham chiếu
            moi_size = deep_size([kho.bm25, kho.tap_tu], limit=1_000_000)  # đo cùng ranh giới đối tượng của snapshot mới
            self.assertFalse(cu_size["truncated"] or moi_size["truncated"])  # không kết luận từ phép đo bị cắt
            self.assertLess(moi_size["python_bytes"], cu_size["python_bytes"] * 0.85)  # giữ lợi ích chung, không chỉ chuyển RAM từ BM25 sang tập từ


if __name__ == "__main__":  # có thể chạy trực tiếp từ PowerShell
    unittest.main()  # báo lỗi thật nếu điểm, thứ tự hay ngân sách RAM thay đổi ngoài ý muốn
